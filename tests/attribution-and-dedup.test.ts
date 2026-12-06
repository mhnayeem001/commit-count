import { describe, expect, it } from "vitest";
import {
  buildIdentityMatcher,
  classifyCommitAttribution,
  deduplicateCommitsBySha,
} from "@/lib/github/attribution";
import type { CommitRecord, GitHubAccount } from "@/lib/types";

function makeAccount(overrides: Partial<GitHubAccount>): GitHubAccount {
  return {
    id: "acc-1",
    userId: "user-1",
    githubUserId: 1001,
    login: "mhnayeem001",
    displayName: "Mahadi",
    avatarUrl: null,
    primaryEmail: "mhnayeem001@example.com",
    verifiedEmails: ["mhnayeem001@example.com"],
    customGitEmails: [],
    scopes: ["read:user", "user:email", "repo"],
    includePrivate: true,
    isEnabled: true,
    accountCreatedAt: "2021-01-01T00:00:00Z",
    syncStatus: "completed",
    lastSyncedAt: "2026-12-05T00:00:00Z",
    lastSyncError: null,
    rateLimitRemaining: 4900,
    rateLimitResetAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCommit(overrides: Partial<CommitRecord>): CommitRecord {
  return {
    id: "c-1",
    userId: "user-1",
    githubAccountId: "acc-1",
    repositoryId: "repo-1",
    sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    branches: ["main"],
    messageHeadline: "feat: initial commit",
    authoredAt: "2026-06-15T10:00:00Z",
    committedAt: "2026-06-15T10:00:00Z",
    authorName: "Mahadi",
    authorEmail: "mhnayeem001@example.com",
    authorGithubLogin: "mhnayeem001",
    authorGithubId: 1001,
    committerName: "Mahadi",
    committerEmail: "mhnayeem001@example.com",
    committerGithubLogin: "mhnayeem001",
    committerGithubId: 1001,
    isMerge: false,
    parentCount: 1,
    additions: 25,
    deletions: 4,
    changedFiles: 2,
    attributionStatus: "authored_by_me",
    isPrivateRepo: true,
    ...overrides,
  };
}

describe("Multi-account identity attribution & SHA deduplication", () => {
  const accounts: GitHubAccount[] = [
    makeAccount({
      id: "acc-1",
      githubUserId: 1001,
      login: "mhnayeem001",
      primaryEmail: "mhnayeem001@example.com",
      verifiedEmails: ["mhnayeem001@example.com"],
    }),
    makeAccount({
      id: "acc-2",
      githubUserId: 2002,
      login: "sokriobi",
      primaryEmail: "sokriobi@work.dev",
      verifiedEmails: ["sokriobi@work.dev"],
      customGitEmails: ["git-alias@company.internal"],
    }),
    makeAccount({
      id: "acc-3",
      githubUserId: 3003,
      login: "mahadinayeem",
      primaryEmail: "mahadi@personal.org",
      verifiedEmails: ["mahadi@personal.org"],
    }),
  ];

  it("attributes commits across 3 independent GitHub accounts and email aliases", () => {
    const matcher = buildIdentityMatcher(accounts);

    expect(
      classifyCommitAttribution(
        {
          authorGithubId: 2002,
          authorEmail: "unknown@other.com",
          committerGithubId: null,
          committerEmail: null,
        },
        matcher
      )
    ).toBe("authored_by_me");

    expect(
      classifyCommitAttribution(
        {
          authorGithubId: null,
          authorEmail: "3003+mahadinayeem@users.noreply.github.com",
          committerGithubId: null,
          committerEmail: null,
        },
        matcher
      )
    ).toBe("authored_by_me");

    expect(
      classifyCommitAttribution(
        {
          authorGithubId: null,
          authorEmail: "git-alias@company.internal",
          committerGithubId: null,
          committerEmail: null,
        },
        matcher
      )
    ).toBe("alias_matched");

    expect(
      classifyCommitAttribution(
        {
          authorGithubId: null,
          authorEmail: "teammate@company.com",
          committerGithubId: 1001,
          committerEmail: "mhnayeem001@example.com",
        },
        matcher
      )
    ).toBe("other_identity_committer");

    expect(
      classifyCommitAttribution(
        {
          authorGithubId: 9999,
          authorEmail: "stranger@oss.dev",
          committerGithubId: 9999,
          committerEmail: "stranger@oss.dev",
        },
        matcher
      )
    ).toBe("external_author");
  });

  it("deduplicates identical commit SHAs across repositories/forks and merges branches without double-counting", () => {
    const sharedSha = "1234567890abcdef1234567890abcdef12345678";
    const commits: CommitRecord[] = [
      makeCommit({
        id: "1",
        repositoryId: "repo-origin",
        githubAccountId: "acc-1",
        sha: sharedSha,
        branches: ["main"],
        additions: null,
        deletions: null,
        attributionStatus: "alias_matched",
      }),
      makeCommit({
        id: "2",
        repositoryId: "repo-fork",
        githubAccountId: "acc-2",
        sha: sharedSha,
        branches: ["feature/auth"],
        additions: 42,
        deletions: 7,
        attributionStatus: "authored_by_me",
      }),
      makeCommit({
        id: "3",
        repositoryId: "repo-origin",
        githubAccountId: "acc-1",
        sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        attributionStatus: "external_author",
      }),
    ];

    const { uniqueCommits, duplicateObjectsCollapsed } = deduplicateCommitsBySha(commits);
    expect(uniqueCommits).toHaveLength(1);
    expect(duplicateObjectsCollapsed).toBe(1);
    expect(uniqueCommits[0].attributionStatus).toBe("authored_by_me");
    expect(uniqueCommits[0].additions).toBe(42);
    expect(uniqueCommits[0].branches.sort()).toEqual(["feature/auth", "main"]);
  });
});
