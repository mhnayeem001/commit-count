import { describe, expect, it } from "vitest";
import { computeDashboardAnalytics, computeWrappedData } from "@/lib/analytics/engine";
import type {
  CommitRecord,
  GitHubAccount,
  GitHubContributionDay,
  RepositoryRecord,
} from "@/lib/types";

const accounts: GitHubAccount[] = [
  {
    id: "acc-1",
    userId: "u1",
    githubUserId: 1001,
    login: "mhnayeem001",
    displayName: "mhnayeem001",
    avatarUrl: null,
    primaryEmail: "a@example.com",
    verifiedEmails: ["a@example.com"],
    customGitEmails: [],
    scopes: ["read:user", "repo"],
    includePrivate: true,
    isEnabled: true,
    accountCreatedAt: "2022-01-01T00:00:00Z",
    syncStatus: "completed",
    lastSyncedAt: "2026-12-05T00:00:00Z",
    lastSyncError: null,
    rateLimitRemaining: 4800,
    rateLimitResetAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "acc-2",
    userId: "u1",
    githubUserId: 2002,
    login: "sokriobi",
    displayName: "sokriobi",
    avatarUrl: null,
    primaryEmail: "b@example.com",
    verifiedEmails: ["b@example.com"],
    customGitEmails: [],
    scopes: ["read:user", "repo"],
    includePrivate: true,
    isEnabled: true,
    accountCreatedAt: "2022-01-01T00:00:00Z",
    syncStatus: "completed",
    lastSyncedAt: "2026-12-05T00:00:00Z",
    lastSyncError: null,
    rateLimitRemaining: 4800,
    rateLimitResetAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

const repositories: RepositoryRecord[] = [
  {
    id: "repo-pub",
    userId: "u1",
    githubAccountId: "acc-1",
    githubRepoId: 501,
    ownerLogin: "mhnayeem001",
    name: "open-tool",
    fullName: "mhnayeem001/open-tool",
    isPrivate: false,
    visibility: "public",
    defaultBranch: "main",
    primaryLanguage: "TypeScript",
    languages: { TypeScript: 8000, CSS: 2000 },
    branches: [{ name: "main", isDefault: true }],
    starsCount: 12,
    forksCount: 3,
    contributorsCount: 2,
    description: null,
    htmlUrl: "https://github.com/mhnayeem001/open-tool",
    repoCreatedAt: "2024-01-10T00:00:00Z",
    repoUpdatedAt: "2026-06-01T00:00:00Z",
    pushedAt: "2026-06-01T00:00:00Z",
    lastSyncedAt: "2026-12-05T00:00:00Z",
  },
  {
    id: "repo-priv",
    userId: "u1",
    githubAccountId: "acc-2",
    githubRepoId: 502,
    ownerLogin: "sokriobi",
    name: "core-saas",
    fullName: "sokriobi/core-saas",
    isPrivate: true,
    visibility: "private",
    defaultBranch: "main",
    primaryLanguage: "Python",
    languages: { Python: 15000 },
    branches: [
      { name: "main", isDefault: true },
      { name: "develop", isDefault: false },
    ],
    starsCount: 0,
    forksCount: 0,
    contributorsCount: 4,
    description: null,
    htmlUrl: null,
    repoCreatedAt: "2025-01-10T00:00:00Z",
    repoUpdatedAt: "2026-06-01T00:00:00Z",
    pushedAt: "2026-06-01T00:00:00Z",
    lastSyncedAt: "2026-12-05T00:00:00Z",
  },
];

const commits: CommitRecord[] = [
  // 2025 commit for YoY growth check
  {
    id: "c-2025",
    userId: "u1",
    githubAccountId: "acc-1",
    repositoryId: "repo-pub",
    sha: "sha2025",
    branches: ["main"],
    messageHeadline: "feat: v1 launch",
    authoredAt: "2025-05-10T12:00:00Z",
    committedAt: "2025-05-10T12:00:00Z",
    authorName: "mhnayeem001",
    authorEmail: "a@example.com",
    authorGithubLogin: "mhnayeem001",
    authorGithubId: 1001,
    committerName: "mhnayeem001",
    committerEmail: "a@example.com",
    committerGithubLogin: "mhnayeem001",
    committerGithubId: 1001,
    isMerge: false,
    parentCount: 1,
    additions: 100,
    deletions: 10,
    changedFiles: 3,
    attributionStatus: "authored_by_me",
    isPrivateRepo: false,
  },
  // 2026 UTC 20:00 on Jan 1 -> Jan 2 02:00 in Asia/Dhaka (+06:00)!
  {
    id: "c-tz",
    userId: "u1",
    githubAccountId: "acc-2",
    repositoryId: "repo-priv",
    sha: "shatz01",
    branches: ["develop"],
    messageHeadline: "fix: billing edge case",
    authoredAt: "2026-01-01T20:00:00Z",
    committedAt: "2026-01-01T20:00:00Z",
    authorName: "sokriobi",
    authorEmail: "b@example.com",
    authorGithubLogin: "sokriobi",
    authorGithubId: 2002,
    committerName: "sokriobi",
    committerEmail: "b@example.com",
    committerGithubLogin: "sokriobi",
    committerGithubId: 2002,
    isMerge: false,
    parentCount: 1,
    additions: 40,
    deletions: 5,
    changedFiles: 1,
    attributionStatus: "authored_by_me",
    isPrivateRepo: true,
  },
  // 2026 Merge commit on Feb 14
  {
    id: "c-merge",
    userId: "u1",
    githubAccountId: "acc-2",
    repositoryId: "repo-priv",
    sha: "shamerge",
    branches: ["main", "develop"],
    messageHeadline: "Merge pull request #42",
    authoredAt: "2026-02-14T09:00:00Z",
    committedAt: "2026-02-14T09:00:00Z",
    authorName: "sokriobi",
    authorEmail: "b@example.com",
    authorGithubLogin: "sokriobi",
    authorGithubId: 2002,
    committerName: "sokriobi",
    committerEmail: "b@example.com",
    committerGithubLogin: "sokriobi",
    committerGithubId: 2002,
    isMerge: true,
    parentCount: 2,
    additions: 10,
    deletions: 2,
    changedFiles: 1,
    attributionStatus: "authored_by_me",
    isPrivateRepo: true,
  },
];

const contributionDays: GitHubContributionDay[] = [
  { userId: "u1", githubAccountId: "acc-2", date: "2026-01-01", totalCount: 5, restrictedCount: 5 },
];

describe("Analytics Engine: Timezones, Visibility, Branches, Aggregations & Wrapped", () => {
  it("converts UTC timestamps into Asia/Dhaka date boundaries accurately", () => {
    const utcResult = computeDashboardAnalytics({
      accounts,
      repositories,
      commits,
      contributionDays,
      filters: {
        year: 2026,
        accountIds: [],
        visibility: "all",
        includeMerges: true,
        timezone: "UTC",
      },
      now: new Date("2026-03-01T00:00:00Z"),
    });

    const dhakaResult = computeDashboardAnalytics({
      accounts,
      repositories,
      commits,
      contributionDays,
      filters: {
        year: 2026,
        accountIds: [],
        visibility: "all",
        includeMerges: true,
        timezone: "Asia/Dhaka",
      },
      now: new Date("2026-03-01T00:00:00Z"),
    });

    expect(utcResult.heatmap.find((d) => d.date === "2026-01-01")?.totalCommits).toBe(1);
    expect(dhakaResult.heatmap.find((d) => d.date === "2026-01-01")?.totalCommits).toBe(0);
    expect(dhakaResult.heatmap.find((d) => d.date === "2026-01-02")?.totalCommits).toBe(1);
  });

  it("filters by account, visibility, branch, and merge commits consistently", () => {
    const noMerges = computeDashboardAnalytics({
      accounts,
      repositories,
      commits,
      contributionDays,
      filters: {
        year: 2026,
        accountIds: ["acc-2"],
        visibility: "private",
        branch: "develop",
        includeMerges: false,
        timezone: "UTC",
      },
      now: new Date("2026-03-01T00:00:00Z"),
    });

    expect(noMerges.executive.totalCommits).toBe(1);
    expect(noMerges.executive.privateCommits).toBe(1);
    expect(noMerges.executive.publicCommits).toBe(0);
    expect(noMerges.metrics.githubContributionCount).toBe(5);
    expect(noMerges.metrics.uniqueAuthoredCommits).toBe(1);
  });

  it("computes monthly growth, yearly comparison, and Yearly Wrapped YoY growth", () => {
    const wrapped2026 = computeWrappedData({
      accounts,
      repositories,
      commits,
      contributionDays,
      year: 2026,
      timezone: "UTC",
    });

    expect(wrapped2026.totalCommits).toBe(2);
    expect(wrapped2026.previousYearCommits).toBe(1);
    expect(wrapped2026.yearOverYearGrowthPct).toBe(100);
    expect(wrapped2026.topRepository?.fullName).toBe("sokriobi/core-saas");
    expect(wrapped2026.topRepository?.isPrivate).toBe(true);
    expect(wrapped2026.privatePercentage).toBe(100);
  });

  it("returns null diff totals instead of fabricating numbers when diff stats are unavailable", () => {
    const commitsNoDiff = commits.map((c) => ({ ...c, additions: null, deletions: null }));
    const res = computeDashboardAnalytics({
      accounts,
      repositories,
      commits: commitsNoDiff,
      contributionDays,
      filters: {
        year: 2026,
        accountIds: [],
        visibility: "all",
        includeMerges: true,
        timezone: "UTC",
      },
      now: new Date("2026-03-01T00:00:00Z"),
    });

    expect(res.executive.totalAdditions).toBeNull();
    expect(res.executive.totalDeletions).toBeNull();
  });
});
