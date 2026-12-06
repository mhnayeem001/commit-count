import { createSupabaseAdminClient } from "@/lib/supabase/server";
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

function mapProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    email: (row.email as string | null) ?? null,
    displayName: (row.display_name as string | null) ?? null,
    timezone: String(row.timezone ?? "UTC"),
    privacyHidePrivateReposInShares: Boolean(row.privacy_hide_private_repos_in_shares ?? true),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAccount(row: Record<string, unknown>): GitHubAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    githubUserId: Number(row.github_user_id),
    login: String(row.login),
    displayName: (row.display_name as string | null) ?? null,
    avatarUrl: (row.avatar_url as string | null) ?? null,
    primaryEmail: (row.primary_email as string | null) ?? null,
    verifiedEmails: Array.isArray(row.verified_emails) ? (row.verified_emails as string[]) : [],
    customGitEmails: Array.isArray(row.custom_git_emails)
      ? (row.custom_git_emails as string[])
      : [],
    scopes: Array.isArray(row.scopes) ? (row.scopes as string[]) : [],
    includePrivate: Boolean(row.include_private),
    isEnabled: Boolean(row.is_enabled),
    accountCreatedAt: (row.account_created_at as string | null) ?? null,
    syncStatus: (row.sync_status as GitHubAccount["syncStatus"]) ?? "idle",
    lastSyncedAt: (row.last_synced_at as string | null) ?? null,
    lastSyncError: (row.last_sync_error as string | null) ?? null,
    rateLimitRemaining:
      typeof row.rate_limit_remaining === "number" ? row.rate_limit_remaining : null,
    rateLimitResetAt: (row.rate_limit_reset_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapRepo(row: Record<string, unknown>): RepositoryRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    githubAccountId: String(row.github_account_id),
    githubRepoId: Number(row.github_repo_id),
    ownerLogin: String(row.owner_login),
    name: String(row.name),
    fullName: String(row.full_name),
    isPrivate: Boolean(row.is_private),
    visibility: (row.visibility as RepositoryRecord["visibility"]) ?? "public",
    defaultBranch: String(row.default_branch ?? "main"),
    primaryLanguage: (row.primary_language as string | null) ?? null,
    languages: (row.languages as Record<string, number>) ?? {},
    branches: Array.isArray(row.branches) ? (row.branches as RepositoryRecord["branches"]) : [],
    starsCount: Number(row.stars_count ?? 0),
    forksCount: Number(row.forks_count ?? 0),
    contributorsCount:
      typeof row.contributors_count === "number" ? row.contributors_count : null,
    description: (row.description as string | null) ?? null,
    htmlUrl: (row.html_url as string | null) ?? null,
    repoCreatedAt: (row.repo_created_at as string | null) ?? null,
    repoUpdatedAt: (row.repo_updated_at as string | null) ?? null,
    pushedAt: (row.pushed_at as string | null) ?? null,
    lastSyncedAt: (row.last_synced_at as string | null) ?? null,
  };
}

function mapCommit(row: Record<string, unknown>): CommitRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    githubAccountId: String(row.github_account_id),
    repositoryId: String(row.repository_id),
    sha: String(row.sha),
    branches: Array.isArray(row.branches) ? (row.branches as string[]) : [],
    messageHeadline: String(row.message_headline ?? ""),
    authoredAt: String(row.authored_at),
    committedAt: String(row.committed_at),
    authorName: (row.author_name as string | null) ?? null,
    authorEmail: (row.author_email as string | null) ?? null,
    authorGithubLogin: (row.author_github_login as string | null) ?? null,
    authorGithubId: typeof row.author_github_id === "number" ? row.author_github_id : null,
    committerName: (row.committer_name as string | null) ?? null,
    committerEmail: (row.committer_email as string | null) ?? null,
    committerGithubLogin: (row.committer_github_login as string | null) ?? null,
    committerGithubId:
      typeof row.committer_github_id === "number" ? row.committer_github_id : null,
    isMerge: Boolean(row.is_merge),
    parentCount: Number(row.parent_count ?? 1),
    additions: typeof row.additions === "number" ? row.additions : null,
    deletions: typeof row.deletions === "number" ? row.deletions : null,
    changedFiles: typeof row.changed_files === "number" ? row.changed_files : null,
    attributionStatus: row.attribution_status as CommitRecord["attributionStatus"],
    isPrivateRepo: Boolean(row.is_private_repo),
  };
}

function mapSyncRun(row: Record<string, unknown>): SyncRunRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    githubAccountId: String(row.github_account_id),
    mode: row.mode as SyncRunRecord["mode"],
    status: row.status as SyncRunRecord["status"],
    reposScanned: Number(row.repos_scanned ?? 0),
    commitsIngested: Number(row.commits_ingested ?? 0),
    commitsDeduplicated: Number(row.commits_deduplicated ?? 0),
    apiRequestsMade: Number(row.api_requests_made ?? 0),
    rateLimitRemaining:
      typeof row.rate_limit_remaining === "number" ? row.rate_limit_remaining : null,
    warnings: Array.isArray(row.warnings) ? (row.warnings as string[]) : [],
    errorMessage: (row.error_message as string | null) ?? null,
    startedAt: String(row.started_at),
    finishedAt: (row.finished_at as string | null) ?? null,
  };
}

export class SupabaseStore implements DevverseStore {
  readonly mode = "supabase" as const;

  private db() {
    return createSupabaseAdminClient();
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await this.db()
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfile(data) : null;
  }

  async upsertProfile(
    userId: string,
    patch: Partial<
      Pick<UserProfile, "email" | "displayName" | "timezone" | "privacyHidePrivateReposInShares">
    >
  ): Promise<UserProfile> {
    const payload: Record<string, unknown> = { id: userId };
    if (patch.email !== undefined) payload.email = patch.email;
    if (patch.displayName !== undefined) payload.display_name = patch.displayName;
    if (patch.timezone !== undefined) payload.timezone = patch.timezone;
    if (patch.privacyHidePrivateReposInShares !== undefined) {
      payload.privacy_hide_private_repos_in_shares = patch.privacyHidePrivateReposInShares;
    }
    const { data, error } = await this.db()
      .from("profiles")
      .upsert(payload, { onConflict: "id" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return mapProfile(data);
  }

  async listGitHubAccounts(userId: string): Promise<GitHubAccount[]> {
    const { data, error } = await this.db()
      .from("github_accounts")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapAccount);
  }

  async getGitHubAccount(userId: string, accountId: string): Promise<GitHubAccount | null> {
    const { data, error } = await this.db()
      .from("github_accounts")
      .select("*")
      .eq("user_id", userId)
      .eq("id", accountId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAccount(data) : null;
  }

  async upsertGitHubAccount(input: UpsertGitHubAccountInput): Promise<GitHubAccount> {
    const existing = await this.db()
      .from("github_accounts")
      .select("verified_emails")
      .eq("user_id", input.userId)
      .eq("github_user_id", input.githubUserId)
      .maybeSingle();

    const prevEmails = Array.isArray(existing.data?.verified_emails)
      ? (existing.data.verified_emails as string[])
      : [];
    const mergedEmails = Array.from(
      new Set([...prevEmails, ...input.verifiedEmails].map((e) => e.toLowerCase()))
    );

    const { data, error } = await this.db()
      .from("github_accounts")
      .upsert(
        {
          user_id: input.userId,
          github_user_id: input.githubUserId,
          login: input.login,
          display_name: input.displayName,
          avatar_url: input.avatarUrl,
          primary_email: input.primaryEmail,
          verified_emails: mergedEmails,
          scopes: input.scopes,
          include_private: input.includePrivate,
          account_created_at: input.accountCreatedAt,
        },
        { onConflict: "user_id,github_user_id" }
      )
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data);
  }

  async updateGitHubAccount(
    userId: string,
    accountId: string,
    patch: Partial<GitHubAccount>
  ): Promise<GitHubAccount> {
    const payload: Record<string, unknown> = {};
    if (patch.isEnabled !== undefined) payload.is_enabled = patch.isEnabled;
    if (patch.includePrivate !== undefined) payload.include_private = patch.includePrivate;
    if (patch.customGitEmails !== undefined) payload.custom_git_emails = patch.customGitEmails;
    if (patch.verifiedEmails !== undefined) payload.verified_emails = patch.verifiedEmails;
    if (patch.syncStatus !== undefined) payload.sync_status = patch.syncStatus;
    if (patch.lastSyncedAt !== undefined) payload.last_synced_at = patch.lastSyncedAt;
    if (patch.lastSyncError !== undefined) payload.last_sync_error = patch.lastSyncError;
    if (patch.rateLimitRemaining !== undefined)
      payload.rate_limit_remaining = patch.rateLimitRemaining;
    if (patch.rateLimitResetAt !== undefined) payload.rate_limit_reset_at = patch.rateLimitResetAt;
    if (patch.scopes !== undefined) payload.scopes = patch.scopes;

    const { data, error } = await this.db()
      .from("github_accounts")
      .update(payload)
      .eq("user_id", userId)
      .eq("id", accountId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data);
  }

  async deleteGitHubAccount(userId: string, accountId: string): Promise<void> {
    const { error } = await this.db()
      .from("github_accounts")
      .delete()
      .eq("user_id", userId)
      .eq("id", accountId);
    if (error) throw new Error(error.message);
  }

  async saveEncryptedToken(record: Omit<EncryptedTokenRecord, "updatedAt">): Promise<void> {
    const { error } = await this.db()
      .schema("private_tokens")
      .from("github_oauth_tokens")
      .upsert(
        {
          github_account_id: record.githubAccountId,
          user_id: record.userId,
          encrypted_access_token: record.encryptedAccessToken,
          encrypted_refresh_token: record.encryptedRefreshToken,
          token_type: record.tokenType,
          expires_at: record.expiresAt,
          key_version: record.keyVersion,
        },
        { onConflict: "github_account_id" }
      );
    if (error) throw new Error(error.message);
  }

  async getEncryptedToken(userId: string, accountId: string): Promise<EncryptedTokenRecord | null> {
    const { data, error } = await this.db()
      .schema("private_tokens")
      .from("github_oauth_tokens")
      .select("*")
      .eq("user_id", userId)
      .eq("github_account_id", accountId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      githubAccountId: String(data.github_account_id),
      userId: String(data.user_id),
      encryptedAccessToken: String(data.encrypted_access_token),
      encryptedRefreshToken: (data.encrypted_refresh_token as string | null) ?? null,
      tokenType: String(data.token_type),
      expiresAt: (data.expires_at as string | null) ?? null,
      keyVersion: Number(data.key_version ?? 1),
      updatedAt: String(data.updated_at),
    };
  }

  async deleteEncryptedToken(userId: string, accountId: string): Promise<void> {
    const { error } = await this.db()
      .schema("private_tokens")
      .from("github_oauth_tokens")
      .delete()
      .eq("user_id", userId)
      .eq("github_account_id", accountId);
    if (error) throw new Error(error.message);
  }

  async upsertRepositories(
    userId: string,
    accountId: string,
    repos: Omit<RepositoryRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<RepositoryRecord[]> {
    if (repos.length === 0) return [];
    const rows = repos.map((r) => ({
      user_id: userId,
      github_account_id: accountId,
      github_repo_id: r.githubRepoId,
      owner_login: r.ownerLogin,
      name: r.name,
      full_name: r.fullName,
      is_private: r.isPrivate,
      visibility: r.visibility,
      default_branch: r.defaultBranch,
      primary_language: r.primaryLanguage,
      languages: r.languages,
      branches: r.branches,
      stars_count: r.starsCount,
      forks_count: r.forksCount,
      contributors_count: r.contributorsCount,
      description: r.description,
      html_url: r.htmlUrl,
      repo_created_at: r.repoCreatedAt,
      repo_updated_at: r.repoUpdatedAt,
      pushed_at: r.pushedAt,
      last_synced_at: r.lastSyncedAt,
    }));

    const { data, error } = await this.db()
      .from("repositories")
      .upsert(rows, { onConflict: "github_account_id,github_repo_id" })
      .select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapRepo);
  }

  async listRepositories(userId: string, accountIds?: string[]): Promise<RepositoryRecord[]> {
    let query = this.db().from("repositories").select("*").eq("user_id", userId);
    if (accountIds && accountIds.length > 0) {
      query = query.in("github_account_id", accountIds);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapRepo);
  }

  async upsertCommits(
    userId: string,
    accountId: string,
    commits: Omit<CommitRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<{ insertedOrUpdated: number }> {
    if (commits.length === 0) return { insertedOrUpdated: 0 };

    const BATCH_SIZE = 500;
    let total = 0;
    for (let i = 0; i < commits.length; i += BATCH_SIZE) {
      const batch = commits.slice(i, i + BATCH_SIZE).map((c) => ({
        user_id: userId,
        github_account_id: accountId,
        repository_id: c.repositoryId,
        sha: c.sha,
        branches: c.branches,
        message_headline: c.messageHeadline,
        authored_at: c.authoredAt,
        committed_at: c.committedAt,
        author_name: c.authorName,
        author_email: c.authorEmail,
        author_github_login: c.authorGithubLogin,
        author_github_id: c.authorGithubId,
        committer_name: c.committerName,
        committer_email: c.committerEmail,
        committer_github_login: c.committerGithubLogin,
        committer_github_id: c.committerGithubId,
        is_merge: c.isMerge,
        parent_count: c.parentCount,
        additions: c.additions,
        deletions: c.deletions,
        changed_files: c.changedFiles,
        attribution_status: c.attributionStatus,
        is_private_repo: c.isPrivateRepo,
      }));
      const { error } = await this.db()
        .from("commits")
        .upsert(batch, { onConflict: "repository_id,sha" });
      if (error) throw new Error(error.message);
      total += batch.length;
    }
    return { insertedOrUpdated: total };
  }

  async listCommits(userId: string, accountIds?: string[]): Promise<CommitRecord[]> {
    const all: CommitRecord[] = [];
    const PAGE = 1000;
    let from = 0;
    while (true) {
      let query = this.db()
        .from("commits")
        .select("*")
        .eq("user_id", userId)
        .order("authored_at", { ascending: false })
        .range(from, from + PAGE - 1);
      if (accountIds && accountIds.length > 0) {
        query = query.in("github_account_id", accountIds);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      all.push(...rows.map(mapCommit));
      if (rows.length < PAGE) break;
      from += PAGE;
    }
    return all;
  }

  async getLatestCommitTimestamp(
    userId: string,
    accountId: string,
    repositoryId: string
  ): Promise<string | null> {
    const { data, error } = await this.db()
      .from("commits")
      .select("committed_at")
      .eq("user_id", userId)
      .eq("github_account_id", accountId)
      .eq("repository_id", repositoryId)
      .order("committed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? String(data.committed_at) : null;
  }

  async upsertContributionDays(
    userId: string,
    accountId: string,
    days: Omit<GitHubContributionDay, "userId" | "githubAccountId">[]
  ): Promise<void> {
    if (days.length === 0) return;
    const BATCH_SIZE = 500;
    for (let i = 0; i < days.length; i += BATCH_SIZE) {
      const batch = days.slice(i, i + BATCH_SIZE).map((d) => ({
        user_id: userId,
        github_account_id: accountId,
        contribution_date: d.date,
        total_count: d.totalCount,
        restricted_count: d.restrictedCount,
      }));
      const { error } = await this.db()
        .from("github_contribution_days")
        .upsert(batch, { onConflict: "github_account_id,contribution_date" });
      if (error) throw new Error(error.message);
    }
  }

  async listContributionDays(
    userId: string,
    accountIds?: string[]
  ): Promise<GitHubContributionDay[]> {
    let query = this.db()
      .from("github_contribution_days")
      .select("*")
      .eq("user_id", userId)
      .order("contribution_date", { ascending: true });
    if (accountIds && accountIds.length > 0) {
      query = query.in("github_account_id", accountIds);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      userId: String(row.user_id),
      githubAccountId: String(row.github_account_id),
      date: String(row.contribution_date),
      totalCount: Number(row.total_count ?? 0),
      restrictedCount: Number(row.restricted_count ?? 0),
    }));
  }

  async recomputeDailyAggregates(userId: string, accountId: string): Promise<void> {
    const commits = await this.listCommits(userId, [accountId]);
    const byDay = new Map<
      string,
      {
        uniqueShas: Set<string>;
        publicCount: number;
        privateCount: number;
        mergeCount: number;
        additions: number;
        deletions: number;
      }
    >();

    for (const c of commits) {
      if (c.attributionStatus === "external_author") continue;
      const dateKey = c.authoredAt.slice(0, 10);
      const entry = byDay.get(dateKey) ?? {
        uniqueShas: new Set<string>(),
        publicCount: 0,
        privateCount: 0,
        mergeCount: 0,
        additions: 0,
        deletions: 0,
      };
      if (!entry.uniqueShas.has(c.sha)) {
        entry.uniqueShas.add(c.sha);
        if (c.isPrivateRepo) entry.privateCount += 1;
        else entry.publicCount += 1;
        if (c.isMerge) entry.mergeCount += 1;
        entry.additions += c.additions ?? 0;
        entry.deletions += c.deletions ?? 0;
      }
      byDay.set(dateKey, entry);
    }

    const rows = Array.from(byDay.entries()).map(([date, agg]) => ({
      user_id: userId,
      github_account_id: accountId,
      aggregate_date: date,
      unique_authored_commits: agg.uniqueShas.size,
      public_commits: agg.publicCount,
      private_commits: agg.privateCount,
      merge_commits: agg.mergeCount,
      additions: agg.additions,
      deletions: agg.deletions,
    }));

    if (rows.length > 0) {
      const { error } = await this.db()
        .from("daily_aggregates")
        .upsert(rows, { onConflict: "github_account_id,aggregate_date" });
      if (error) throw new Error(error.message);
    }
  }

  async createSyncRun(run: Omit<SyncRunRecord, "id">): Promise<SyncRunRecord> {
    const { data, error } = await this.db()
      .from("sync_runs")
      .insert({
        user_id: run.userId,
        github_account_id: run.githubAccountId,
        mode: run.mode,
        status: run.status,
        repos_scanned: run.reposScanned,
        commits_ingested: run.commitsIngested,
        commits_deduplicated: run.commitsDeduplicated,
        api_requests_made: run.apiRequestsMade,
        rate_limit_remaining: run.rateLimitRemaining,
        warnings: run.warnings,
        error_message: run.errorMessage,
        started_at: run.startedAt,
        finished_at: run.finishedAt,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return mapSyncRun(data);
  }

  async updateSyncRun(
    userId: string,
    runId: string,
    patch: Partial<SyncRunRecord>
  ): Promise<SyncRunRecord> {
    const payload: Record<string, unknown> = {};
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.reposScanned !== undefined) payload.repos_scanned = patch.reposScanned;
    if (patch.commitsIngested !== undefined) payload.commits_ingested = patch.commitsIngested;
    if (patch.commitsDeduplicated !== undefined)
      payload.commits_deduplicated = patch.commitsDeduplicated;
    if (patch.apiRequestsMade !== undefined) payload.api_requests_made = patch.apiRequestsMade;
    if (patch.rateLimitRemaining !== undefined)
      payload.rate_limit_remaining = patch.rateLimitRemaining;
    if (patch.warnings !== undefined) payload.warnings = patch.warnings;
    if (patch.errorMessage !== undefined) payload.error_message = patch.errorMessage;
    if (patch.finishedAt !== undefined) payload.finished_at = patch.finishedAt;

    const { data, error } = await this.db()
      .from("sync_runs")
      .update(payload)
      .eq("user_id", userId)
      .eq("id", runId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return mapSyncRun(data);
  }

  async listSyncRuns(userId: string, limit = 30): Promise<SyncRunRecord[]> {
    const { data, error } = await this.db()
      .from("sync_runs")
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapSyncRun);
  }

  async getAnalyticsCache<T>(userId: string, cacheKey: string): Promise<T | null> {
    const { data, error } = await this.db()
      .from("analytics_cache")
      .select("payload, expires_at")
      .eq("user_id", userId)
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (error || !data) return null;
    if (new Date(String(data.expires_at)).getTime() < Date.now()) return null;
    return data.payload as T;
  }

  async setAnalyticsCache(
    userId: string,
    cacheKey: string,
    payload: unknown,
    ttlSeconds: number
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    await this.db().from("analytics_cache").upsert(
      {
        user_id: userId,
        cache_key: cacheKey,
        payload,
        computed_at: new Date().toISOString(),
        expires_at: expiresAt,
      },
      { onConflict: "user_id,cache_key" }
    );
  }

  async invalidateAnalyticsCache(userId: string): Promise<void> {
    await this.db().from("analytics_cache").delete().eq("user_id", userId);
  }
}
