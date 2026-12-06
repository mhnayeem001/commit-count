export type VisibilityFilter = "all" | "public" | "private";

export type AttributionStatus =
  | "authored_by_me"
  | "alias_matched"
  | "other_identity_committer"
  | "external_author";

export type SyncStatus = "idle" | "syncing" | "completed" | "partial" | "error";

export interface UserProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  timezone: string;
  privacyHidePrivateReposInShares: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GitHubAccount {
  id: string;
  userId: string;
  githubUserId: number;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  primaryEmail: string | null;
  verifiedEmails: string[];
  customGitEmails: string[];
  scopes: string[];
  includePrivate: boolean;
  isEnabled: boolean;
  accountCreatedAt: string | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedTokenRecord {
  githubAccountId: string;
  userId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  tokenType: string;
  expiresAt: string | null;
  keyVersion: number;
  updatedAt: string;
}

export interface RepoBranchInfo {
  name: string;
  isDefault: boolean;
  protected?: boolean;
}

export interface RepositoryRecord {
  id: string;
  userId: string;
  githubAccountId: string;
  githubRepoId: number;
  ownerLogin: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  visibility: "public" | "private" | "internal";
  defaultBranch: string;
  primaryLanguage: string | null;
  languages: Record<string, number>;
  branches: RepoBranchInfo[];
  starsCount: number;
  forksCount: number;
  contributorsCount: number | null;
  description: string | null;
  htmlUrl: string | null;
  repoCreatedAt: string | null;
  repoUpdatedAt: string | null;
  pushedAt: string | null;
  lastSyncedAt: string | null;
}

export interface CommitRecord {
  id: string;
  userId: string;
  githubAccountId: string;
  repositoryId: string;
  sha: string;
  branches: string[];
  messageHeadline: string;
  authoredAt: string;
  committedAt: string;
  authorName: string | null;
  authorEmail: string | null;
  authorGithubLogin: string | null;
  authorGithubId: number | null;
  committerName: string | null;
  committerEmail: string | null;
  committerGithubLogin: string | null;
  committerGithubId: number | null;
  isMerge: boolean;
  parentCount: number;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
  attributionStatus: AttributionStatus;
  isPrivateRepo: boolean;
}

export interface GitHubContributionDay {
  userId: string;
  githubAccountId: string;
  date: string; // YYYY-MM-DD
  totalCount: number;
  restrictedCount: number;
}

export interface SyncRunRecord {
  id: string;
  userId: string;
  githubAccountId: string;
  mode: "initial" | "incremental" | "manual" | "scheduled";
  status: "running" | "completed" | "partial" | "failed";
  reposScanned: number;
  commitsIngested: number;
  commitsDeduplicated: number;
  apiRequestsMade: number;
  rateLimitRemaining: number | null;
  warnings: string[];
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface GlobalFilters {
  year: number | "all";
  dateFrom?: string;
  dateTo?: string;
  accountIds: string[]; // empty = all enabled accounts
  repositoryId?: string;
  visibility: VisibilityFilter;
  language?: string;
  branch?: string;
  includeMerges: boolean;
  timezone: string;
}

export interface MetricBreakdown {
  /** Official GitHub GraphQL contributionCalendar sum */
  githubContributionCount: number;
  /** Official GitHub restricted (private) contribution count */
  githubRestrictedContributionCount: number;
  /** Deduplicated globally by SHA across all repos & branches for user's identities */
  uniqueAuthoredCommits: number;
  /** Total (repoId, sha) commit objects across synced repositories before cross-repo SHA deduplication */
  totalCommitObjects: number;
  /** Commits directly matching verified GitHub account ID or verified email */
  commitsAuthoredByMe: number;
  /** Commits matched via custom Git author alias / committer identity */
  commitsAttributedToOtherIdentity: number;
  /** Duplicate commit occurrences across forks/mirrors/branches collapsed by deduplication */
  deduplicatedDuplicatesCount: number;
}

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  totalCommits: number;
  publicCommits: number;
  privateCommits: number;
  githubCalendarCount: number;
  additions: number;
  deletions: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface TimelineBucket {
  key: string;
  label: string;
  totalCommits: number;
  publicCommits: number;
  privateCommits: number;
  additions: number;
  deletions: number;
}

export interface AccountSummary {
  account: GitHubAccount;
  uniqueCommits: number;
  publicCommits: number;
  privateCommits: number;
  totalRepositories: number;
  activeRepositories: number;
  sharePercentage: number;
  githubCalendarTotal: number;
  additions: number;
  deletions: number;
  monthlySeries: { month: string; commits: number; publicCommits: number; privateCommits: number }[];
}

export interface RepositoryAnalytics {
  repository: RepositoryRecord;
  accountLogin: string;
  commitsInPeriod: number;
  publicOrPrivate: "public" | "private";
  latestCommitAt: string | null;
  additions: number;
  deletions: number;
}

export interface ProductivityInsights {
  mostProductiveDay: { date: string; commits: number } | null;
  mostProductiveMonth: { month: string; label: string; commits: number } | null;
  mostActiveWeekday: { weekday: string; index: number; commits: number; percentage: number } | null;
  averageCommitsPerActiveDay: number;
  averageWeeklyCommits: number;
  longestInactivePeriod: { days: number; startDate: string; endDate: string } | null;
  currentStreak: number;
  longestStreak: number;
  consistencyScore: number; // 0 - 100
  weekdayCommits: number;
  weekendCommits: number;
}

export interface HourlyDistribution {
  hour: number; // 0..23
  label: string;
  commits: number;
  publicCommits: number;
  privateCommits: number;
}

export interface CommitMessageCategory {
  category: string;
  count: number;
  percentage: number;
}

export interface AnomalyEvent {
  date: string;
  commits: number;
  baselineAverage: number;
  zScore: number;
  kind: "spike" | "drop";
  summary: string;
}

export interface InsightObservation {
  id: string;
  category: "growth" | "repository" | "visibility" | "cadence" | "attribution" | "data_gap";
  severity: "positive" | "neutral" | "warning";
  title: string;
  detail: string;
  metricValue?: string;
}

export interface WrappedData {
  year: number;
  availableYears: number[];
  hasData: boolean;
  totalCommits: number;
  publicCommits: number;
  privateCommits: number;
  privatePercentage: number;
  mostProductiveMonth: { label: string; commits: number } | null;
  longestStreak: number;
  busiestDay: { date: string; commits: number } | null;
  topRepository: {
    id: string;
    fullName: string;
    isPrivate: boolean;
    commits: number;
    primaryLanguage: string | null;
  } | null;
  accountBreakdown: {
    login: string;
    commits: number;
    percentage: number;
    avatarUrl: string | null;
  }[];
  topLanguages: { language: string; bytes: number; percentage: number }[];
  monthlyJourney: { month: string; commits: number; publicCommits: number; privateCommits: number }[];
  yearOverYearGrowthPct: number | null;
  previousYearCommits: number | null;
  totalAdditions: number;
  totalDeletions: number;
  totalCodingDays: number;
}

export interface DashboardAnalyticsResponse {
  filters: GlobalFilters;
  hasConnectedAccounts: boolean;
  hasSyncedData: boolean;
  dataWarnings: string[];
  metrics: MetricBreakdown;
  executive: {
    totalCommits: number;
    publicCommits: number;
    privateCommits: number;
    totalRepositories: number;
    activeRepositories: number;
    totalCodingDays: number;
    currentStreak: number;
    longestStreak: number;
    totalAdditions: number | null;
    totalDeletions: number | null;
    connectedAccountsCount: number;
    enabledAccountsCount: number;
  };
  heatmap: HeatmapDay[];
  dailyTimeline: TimelineBucket[];
  weeklyTimeline: TimelineBucket[];
  monthlyTimeline: TimelineBucket[];
  quarterlyTimeline: TimelineBucket[];
  yearlyComparison: { year: number; totalCommits: number; publicCommits: number; privateCommits: number }[];
  productivity: ProductivityInsights;
  hourlyDistribution: HourlyDistribution[];
  weekdayDistribution: { weekday: string; commits: number; publicCommits: number; privateCommits: number }[];
  languageDistribution: { language: string; bytes: number; percentage: number; repoCount: number }[];
  commitMessageAnalysis: CommitMessageCategory[];
  anomalies: AnomalyEvent[];
  monthlyGrowthPct: number | null;
  insights: InsightObservation[];
  accounts: AccountSummary[];
  repositories: RepositoryAnalytics[];
  availableLanguages: string[];
  availableBranches: string[];
  availableYears: number[];
}

export const TARGET_INITIAL_ACCOUNTS = [
  "mhnayeem001",
  "sokriobi",
  "mahadinayeem",
] as const;
