import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  CommitRecord,
  EncryptedTokenRecord,
  GitHubAccount,
  GitHubContributionDay,
  RepositoryRecord,
  SyncRunRecord,
  UserProfile,
} from "@/lib/types";
import type { DevverseStore, UpsertGitHubAccountInput } from "./interface";

interface LocalStoreData {
  profiles: Record<string, UserProfile>;
  accounts: GitHubAccount[];
  tokens: EncryptedTokenRecord[];
  repositories: RepositoryRecord[];
  commits: CommitRecord[];
  contributionDays: GitHubContributionDay[];
  syncRuns: SyncRunRecord[];
  cache: Record<string, { payload: unknown; expiresAt: number }>;
}

const DEFAULT_DATA: LocalStoreData = {
  profiles: {},
  accounts: [],
  tokens: [],
  repositories: [],
  commits: [],
  contributionDays: [],
  syncRuns: [],
  cache: {},
};

function resolveStoreFilePath(): string {
  const custom = process.env.DEVVERSE_LOCAL_STORE_PATH;
  if (custom) return custom;
  return path.join(process.cwd(), ".devverse-local", "store.json");
}

const globalStoreQueues =
  (globalThis as unknown as { __devverseStoreQueues?: Map<string, Promise<unknown>> })
    .__devverseStoreQueues ?? new Map<string, Promise<unknown>>();
(
  globalThis as unknown as { __devverseStoreQueues?: Map<string, Promise<unknown>> }
).__devverseStoreQueues = globalStoreQueues;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class LocalEncryptedStore implements DevverseStore {
  readonly mode = "local" as const;
  private readonly filePath: string;

  constructor(customPath?: string) {
    this.filePath = customPath ?? resolveStoreFilePath();
  }

  private parseStoreJson(raw: string): LocalStoreData {
    const clean = raw.replace(/^\uFEFF/, "");
    const parsed = JSON.parse(clean) as Partial<LocalStoreData>;
    return {
      profiles: parsed.profiles ?? {},
      accounts: parsed.accounts ?? [],
      tokens: parsed.tokens ?? [],
      repositories: parsed.repositories ?? [],
      commits: parsed.commits ?? [],
      contributionDays: parsed.contributionDays ?? [],
      syncRuns: parsed.syncRuns ?? [],
      cache: parsed.cache ?? {},
    };
  }

  private async readData(): Promise<LocalStoreData> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      if (!raw.trim()) {
        return structuredClone(DEFAULT_DATA);
      }
      return this.parseStoreJson(raw);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        return structuredClone(DEFAULT_DATA);
      }
      // Try rolling backup if primary file was partially damaged; never silently wipe existing store
      try {
        const backupRaw = await fs.readFile(`${this.filePath}.bak`, "utf8");
        return this.parseStoreJson(backupRaw);
      } catch {
        throw err;
      }
    }
  }

  private async writeData(data: LocalStoreData): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    if (data.accounts.length > 0 || data.commits.length > 0) {
      await fs.copyFile(this.filePath, `${this.filePath}.bak`).catch(() => undefined);
    }
    const serialized = JSON.stringify(data, null, 2);
    const tmpPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, serialized, "utf8");

    const delays = [25, 60, 120, 250];
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        await fs.rename(tmpPath, this.filePath);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if ((code === "EPERM" || code === "EBUSY" || code === "EACCES") && attempt < delays.length) {
          await sleep(delays[attempt]);
          continue;
        }
        // Fallback on persistent Windows antivirus/indexer file lock on rename
        if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
          await fs.writeFile(this.filePath, serialized, "utf8");
          await fs.rm(tmpPath, { force: true }).catch(() => undefined);
          return;
        }
        await fs.rm(tmpPath, { force: true }).catch(() => undefined);
        throw err;
      }
    }
  }

  private async withLock<T>(fn: (data: LocalStoreData) => Promise<{ result: T; dirty: boolean }>): Promise<T> {
    const prevQueue = globalStoreQueues.get(this.filePath) ?? Promise.resolve();
    const run = prevQueue.then(async () => {
      const data = await this.readData();
      const { result, dirty } = await fn(data);
      if (dirty) {
        await this.writeData(data);
      }
      return result;
    });
    globalStoreQueues.set(
      this.filePath,
      run.catch(() => undefined)
    );
    return run;
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const data = await this.readData();
    return data.profiles[userId] ?? null;
  }

  async upsertProfile(
    userId: string,
    patch: Partial<Pick<UserProfile, "email" | "displayName" | "timezone" | "privacyHidePrivateReposInShares">>
  ): Promise<UserProfile> {
    return this.withLock(async (data) => {
      const now = new Date().toISOString();
      const existing = data.profiles[userId];
      const next: UserProfile = {
        id: userId,
        email: patch.email !== undefined ? patch.email : (existing?.email ?? null),
        displayName:
          patch.displayName !== undefined ? patch.displayName : (existing?.displayName ?? null),
        timezone: patch.timezone ?? existing?.timezone ?? "UTC",
        privacyHidePrivateReposInShares:
          patch.privacyHidePrivateReposInShares ??
          existing?.privacyHidePrivateReposInShares ??
          true,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      data.profiles[userId] = next;
      return { result: next, dirty: true };
    });
  }

  async listGitHubAccounts(userId: string): Promise<GitHubAccount[]> {
    const data = await this.readData();
    return data.accounts.filter((a) => a.userId === userId);
  }

  async getGitHubAccount(userId: string, accountId: string): Promise<GitHubAccount | null> {
    const data = await this.readData();
    return data.accounts.find((a) => a.userId === userId && a.id === accountId) ?? null;
  }

  async upsertGitHubAccount(input: UpsertGitHubAccountInput): Promise<GitHubAccount> {
    return this.withLock(async (data) => {
      const now = new Date().toISOString();
      const idx = data.accounts.findIndex(
        (a) => a.userId === input.userId && a.githubUserId === input.githubUserId
      );
      if (idx >= 0) {
        const prev = data.accounts[idx];
        const updated: GitHubAccount = {
          ...prev,
          login: input.login,
          displayName: input.displayName,
          avatarUrl: input.avatarUrl,
          primaryEmail: input.primaryEmail,
          verifiedEmails: Array.from(
            new Set([...prev.verifiedEmails, ...input.verifiedEmails].map((e) => e.toLowerCase()))
          ),
          scopes: input.scopes,
          includePrivate: input.includePrivate,
          accountCreatedAt: input.accountCreatedAt ?? prev.accountCreatedAt,
          updatedAt: now,
        };
        data.accounts[idx] = updated;
        return { result: updated, dirty: true };
      }

      const created: GitHubAccount = {
        id: crypto.randomUUID(),
        userId: input.userId,
        githubUserId: input.githubUserId,
        login: input.login,
        displayName: input.displayName,
        avatarUrl: input.avatarUrl,
        primaryEmail: input.primaryEmail,
        verifiedEmails: Array.from(new Set(input.verifiedEmails.map((e) => e.toLowerCase()))),
        customGitEmails: [],
        scopes: input.scopes,
        includePrivate: input.includePrivate,
        isEnabled: true,
        accountCreatedAt: input.accountCreatedAt,
        syncStatus: "idle",
        lastSyncedAt: null,
        lastSyncError: null,
        rateLimitRemaining: null,
        rateLimitResetAt: null,
        createdAt: now,
        updatedAt: now,
      };
      data.accounts.push(created);
      return { result: created, dirty: true };
    });
  }

  async updateGitHubAccount(
    userId: string,
    accountId: string,
    patch: Partial<GitHubAccount>
  ): Promise<GitHubAccount> {
    return this.withLock(async (data) => {
      const idx = data.accounts.findIndex((a) => a.userId === userId && a.id === accountId);
      if (idx < 0) {
        throw new Error("GitHub account not found.");
      }
      const updated: GitHubAccount = {
        ...data.accounts[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      data.accounts[idx] = updated;
      return { result: updated, dirty: true };
    });
  }

  async deleteGitHubAccount(userId: string, accountId: string): Promise<void> {
    await this.withLock(async (data) => {
      data.accounts = data.accounts.filter((a) => !(a.userId === userId && a.id === accountId));
      data.tokens = data.tokens.filter(
        (t) => !(t.userId === userId && t.githubAccountId === accountId)
      );
      data.repositories = data.repositories.filter(
        (r) => !(r.userId === userId && r.githubAccountId === accountId)
      );
      data.commits = data.commits.filter(
        (c) => !(c.userId === userId && c.githubAccountId === accountId)
      );
      data.contributionDays = data.contributionDays.filter(
        (d) => !(d.userId === userId && d.githubAccountId === accountId)
      );
      data.syncRuns = data.syncRuns.filter(
        (s) => !(s.userId === userId && s.githubAccountId === accountId)
      );
      return { result: undefined, dirty: true };
    });
  }

  async saveEncryptedToken(record: Omit<EncryptedTokenRecord, "updatedAt">): Promise<void> {
    await this.withLock(async (data) => {
      const now = new Date().toISOString();
      const idx = data.tokens.findIndex(
        (t) => t.userId === record.userId && t.githubAccountId === record.githubAccountId
      );
      const next: EncryptedTokenRecord = { ...record, updatedAt: now };
      if (idx >= 0) {
        data.tokens[idx] = next;
      } else {
        data.tokens.push(next);
      }
      return { result: undefined, dirty: true };
    });
  }

  async getEncryptedToken(userId: string, accountId: string): Promise<EncryptedTokenRecord | null> {
    const data = await this.readData();
    return (
      data.tokens.find((t) => t.userId === userId && t.githubAccountId === accountId) ?? null
    );
  }

  async deleteEncryptedToken(userId: string, accountId: string): Promise<void> {
    await this.withLock(async (data) => {
      data.tokens = data.tokens.filter(
        (t) => !(t.userId === userId && t.githubAccountId === accountId)
      );
      return { result: undefined, dirty: true };
    });
  }

  async upsertRepositories(
    userId: string,
    accountId: string,
    repos: Omit<RepositoryRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<RepositoryRecord[]> {
    return this.withLock(async (data) => {
      const saved: RepositoryRecord[] = [];
      for (const repo of repos) {
        const idx = data.repositories.findIndex(
          (r) => r.githubAccountId === accountId && r.githubRepoId === repo.githubRepoId
        );
        if (idx >= 0) {
          const updated: RepositoryRecord = {
            ...data.repositories[idx],
            ...repo,
            userId,
            githubAccountId: accountId,
          };
          data.repositories[idx] = updated;
          saved.push(updated);
        } else {
          const created: RepositoryRecord = {
            ...repo,
            id: crypto.randomUUID(),
            userId,
            githubAccountId: accountId,
          };
          data.repositories.push(created);
          saved.push(created);
        }
      }
      return { result: saved, dirty: true };
    });
  }

  async listRepositories(userId: string, accountIds?: string[]): Promise<RepositoryRecord[]> {
    const data = await this.readData();
    return data.repositories.filter(
      (r) =>
        r.userId === userId &&
        (!accountIds || accountIds.length === 0 || accountIds.includes(r.githubAccountId))
    );
  }

  async upsertCommits(
    userId: string,
    accountId: string,
    commits: Omit<CommitRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<{ insertedOrUpdated: number }> {
    return this.withLock(async (data) => {
      const indexByKey = new Map<string, number>();
      data.commits.forEach((c, idx) => {
        indexByKey.set(`${c.repositoryId}:${c.sha}`, idx);
      });

      let count = 0;
      for (const commit of commits) {
        const key = `${commit.repositoryId}:${commit.sha}`;
        const existingIdx = indexByKey.get(key);
        if (existingIdx !== undefined) {
          const prev = data.commits[existingIdx];
          const mergedBranches = Array.from(new Set([...prev.branches, ...commit.branches]));
          data.commits[existingIdx] = {
            ...prev,
            ...commit,
            branches: mergedBranches,
            additions: commit.additions ?? prev.additions,
            deletions: commit.deletions ?? prev.deletions,
            changedFiles: commit.changedFiles ?? prev.changedFiles,
          };
        } else {
          const created: CommitRecord = {
            ...commit,
            id: crypto.randomUUID(),
            userId,
            githubAccountId: accountId,
          };
          indexByKey.set(key, data.commits.length);
          data.commits.push(created);
        }
        count += 1;
      }

      return { result: { insertedOrUpdated: count }, dirty: true };
    });
  }

  async listCommits(userId: string, accountIds?: string[]): Promise<CommitRecord[]> {
    const data = await this.readData();
    return data.commits.filter(
      (c) =>
        c.userId === userId &&
        (!accountIds || accountIds.length === 0 || accountIds.includes(c.githubAccountId))
    );
  }

  async getLatestCommitTimestamp(
    userId: string,
    accountId: string,
    repositoryId: string
  ): Promise<string | null> {
    const data = await this.readData();
    let latest: string | null = null;
    for (const c of data.commits) {
      if (
        c.userId === userId &&
        c.githubAccountId === accountId &&
        c.repositoryId === repositoryId
      ) {
        if (!latest || c.committedAt > latest) {
          latest = c.committedAt;
        }
      }
    }
    return latest;
  }

  async upsertContributionDays(
    userId: string,
    accountId: string,
    days: Omit<GitHubContributionDay, "userId" | "githubAccountId">[]
  ): Promise<void> {
    await this.withLock(async (data) => {
      const idxMap = new Map<string, number>();
      data.contributionDays.forEach((d, idx) => {
        idxMap.set(`${d.githubAccountId}:${d.date}`, idx);
      });

      for (const day of days) {
        const key = `${accountId}:${day.date}`;
        const existingIdx = idxMap.get(key);
        const record: GitHubContributionDay = {
          userId,
          githubAccountId: accountId,
          date: day.date,
          totalCount: day.totalCount,
          restrictedCount: day.restrictedCount,
        };
        if (existingIdx !== undefined) {
          data.contributionDays[existingIdx] = record;
        } else {
          idxMap.set(key, data.contributionDays.length);
          data.contributionDays.push(record);
        }
      }
      return { result: undefined, dirty: true };
    });
  }

  async listContributionDays(
    userId: string,
    accountIds?: string[]
  ): Promise<GitHubContributionDay[]> {
    const data = await this.readData();
    return data.contributionDays.filter(
      (d) =>
        d.userId === userId &&
        (!accountIds || accountIds.length === 0 || accountIds.includes(d.githubAccountId))
    );
  }

  async recomputeDailyAggregates(): Promise<void> {
    // Local store aggregates dynamically with fast in-memory computation
  }

  async createSyncRun(run: Omit<SyncRunRecord, "id">): Promise<SyncRunRecord> {
    return this.withLock(async (data) => {
      const created: SyncRunRecord = {
        ...run,
        id: crypto.randomUUID(),
      };
      data.syncRuns.unshift(created);
      if (data.syncRuns.length > 200) {
        data.syncRuns = data.syncRuns.slice(0, 200);
      }
      return { result: created, dirty: true };
    });
  }

  async updateSyncRun(
    userId: string,
    runId: string,
    patch: Partial<SyncRunRecord>
  ): Promise<SyncRunRecord> {
    return this.withLock(async (data) => {
      const idx = data.syncRuns.findIndex((r) => r.userId === userId && r.id === runId);
      if (idx < 0) throw new Error("Sync run not found.");
      const updated: SyncRunRecord = { ...data.syncRuns[idx], ...patch };
      data.syncRuns[idx] = updated;
      return { result: updated, dirty: true };
    });
  }

  async listSyncRuns(userId: string, limit = 30): Promise<SyncRunRecord[]> {
    const data = await this.readData();
    return data.syncRuns
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  }

  async getAnalyticsCache<T>(userId: string, cacheKey: string): Promise<T | null> {
    const data = await this.readData();
    const entry = data.cache[`${userId}:${cacheKey}`];
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    return entry.payload as T;
  }

  async setAnalyticsCache(
    userId: string,
    cacheKey: string,
    payload: unknown,
    ttlSeconds: number
  ): Promise<void> {
    await this.withLock(async (data) => {
      data.cache[`${userId}:${cacheKey}`] = {
        payload,
        expiresAt: Date.now() + ttlSeconds * 1000,
      };
      return { result: undefined, dirty: true };
    });
  }

  async invalidateAnalyticsCache(userId: string): Promise<void> {
    await this.withLock(async (data) => {
      const prefix = `${userId}:`;
      for (const k of Object.keys(data.cache)) {
        if (k.startsWith(prefix)) {
          delete data.cache[k];
        }
      }
      return { result: undefined, dirty: true };
    });
  }
}
