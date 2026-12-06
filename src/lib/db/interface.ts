import type {
  CommitRecord,
  EncryptedTokenRecord,
  GitHubAccount,
  GitHubContributionDay,
  RepositoryRecord,
  SyncRunRecord,
  UserProfile,
} from "@/lib/types";

export interface UpsertGitHubAccountInput {
  userId: string;
  githubUserId: number;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  primaryEmail: string | null;
  verifiedEmails: string[];
  scopes: string[];
  includePrivate: boolean;
  accountCreatedAt: string | null;
}

export interface DevverseStore {
  readonly mode: "local" | "supabase";

  getProfile(userId: string): Promise<UserProfile | null>;
  upsertProfile(
    userId: string,
    patch: Partial<Pick<UserProfile, "email" | "displayName" | "timezone" | "privacyHidePrivateReposInShares">>
  ): Promise<UserProfile>;

  listGitHubAccounts(userId: string): Promise<GitHubAccount[]>;
  getGitHubAccount(userId: string, accountId: string): Promise<GitHubAccount | null>;
  upsertGitHubAccount(input: UpsertGitHubAccountInput): Promise<GitHubAccount>;
  updateGitHubAccount(
    userId: string,
    accountId: string,
    patch: Partial<
      Pick<
        GitHubAccount,
        | "isEnabled"
        | "includePrivate"
        | "customGitEmails"
        | "verifiedEmails"
        | "syncStatus"
        | "lastSyncedAt"
        | "lastSyncError"
        | "rateLimitRemaining"
        | "rateLimitResetAt"
        | "scopes"
      >
    >
  ): Promise<GitHubAccount>;
  deleteGitHubAccount(userId: string, accountId: string): Promise<void>;

  saveEncryptedToken(record: Omit<EncryptedTokenRecord, "updatedAt">): Promise<void>;
  getEncryptedToken(userId: string, accountId: string): Promise<EncryptedTokenRecord | null>;
  deleteEncryptedToken(userId: string, accountId: string): Promise<void>;

  upsertRepositories(
    userId: string,
    accountId: string,
    repos: Omit<RepositoryRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<RepositoryRecord[]>;
  listRepositories(userId: string, accountIds?: string[]): Promise<RepositoryRecord[]>;

  upsertCommits(
    userId: string,
    accountId: string,
    commits: Omit<CommitRecord, "id" | "userId" | "githubAccountId">[]
  ): Promise<{ insertedOrUpdated: number }>;
  listCommits(userId: string, accountIds?: string[]): Promise<CommitRecord[]>;
  getLatestCommitTimestamp(
    userId: string,
    accountId: string,
    repositoryId: string
  ): Promise<string | null>;

  upsertContributionDays(
    userId: string,
    accountId: string,
    days: Omit<GitHubContributionDay, "userId" | "githubAccountId">[]
  ): Promise<void>;
  listContributionDays(userId: string, accountIds?: string[]): Promise<GitHubContributionDay[]>;

  recomputeDailyAggregates(userId: string, accountId: string): Promise<void>;

  createSyncRun(run: Omit<SyncRunRecord, "id">): Promise<SyncRunRecord>;
  updateSyncRun(
    userId: string,
    runId: string,
    patch: Partial<SyncRunRecord>
  ): Promise<SyncRunRecord>;
  listSyncRuns(userId: string, limit?: number): Promise<SyncRunRecord[]>;

  getAnalyticsCache<T>(userId: string, cacheKey: string): Promise<T | null>;
  setAnalyticsCache(
    userId: string,
    cacheKey: string,
    payload: unknown,
    ttlSeconds: number
  ): Promise<void>;
  invalidateAnalyticsCache(userId: string): Promise<void>;
}
