import type { AttributionStatus, CommitRecord, GitHubAccount } from "@/lib/types";

export interface IdentityMatcher {
  githubUserIds: Set<number>;
  verifiedEmails: Set<string>;
  customGitEmails: Set<string>;
}

export function buildIdentityMatcher(accounts: GitHubAccount[]): IdentityMatcher {
  const githubUserIds = new Set<number>();
  const verifiedEmails = new Set<string>();
  const customGitEmails = new Set<string>();

  for (const acc of accounts) {
    githubUserIds.add(acc.githubUserId);

    const loginLower = acc.login.toLowerCase();
    verifiedEmails.add(`${acc.githubUserId}+${loginLower}@users.noreply.github.com`);
    verifiedEmails.add(`${loginLower}@users.noreply.github.com`);

    if (acc.primaryEmail) {
      verifiedEmails.add(acc.primaryEmail.trim().toLowerCase());
    }
    for (const email of acc.verifiedEmails) {
      if (email) verifiedEmails.add(email.trim().toLowerCase());
    }
    for (const alias of acc.customGitEmails) {
      if (alias) customGitEmails.add(alias.trim().toLowerCase());
    }
  }

  return { githubUserIds, verifiedEmails, customGitEmails };
}

export function classifyCommitAttribution(
  commit: {
    authorGithubId: number | null;
    authorEmail: string | null;
    committerGithubId: number | null;
    committerEmail: string | null;
  },
  matcher: IdentityMatcher
): AttributionStatus {
  const authorEmailLower = commit.authorEmail?.trim().toLowerCase() ?? null;
  const committerEmailLower = commit.committerEmail?.trim().toLowerCase() ?? null;

  if (
    (commit.authorGithubId !== null && matcher.githubUserIds.has(commit.authorGithubId)) ||
    (authorEmailLower !== null && matcher.verifiedEmails.has(authorEmailLower))
  ) {
    return "authored_by_me";
  }

  if (authorEmailLower !== null && matcher.customGitEmails.has(authorEmailLower)) {
    return "alias_matched";
  }

  if (
    (commit.committerGithubId !== null && matcher.githubUserIds.has(commit.committerGithubId)) ||
    (committerEmailLower !== null &&
      (matcher.verifiedEmails.has(committerEmailLower) ||
        matcher.customGitEmails.has(committerEmailLower)))
  ) {
    return "other_identity_committer";
  }

  return "external_author";
}

/**
 * Deduplicates commits globally by SHA across repositories, forks, mirrors, and branches.
 * Priority when two commit records share a SHA:
 *   1. Direct `authored_by_me` over `alias_matched` over `other_identity_committer`
 *   2. Commit with richer diff stats (`additions !== null`)
 *   3. Earlier/canonical repository ownership
 */
const ATTRIBUTION_PRIORITY: Record<AttributionStatus, number> = {
  authored_by_me: 3,
  alias_matched: 2,
  other_identity_committer: 1,
  external_author: 0,
};

export function deduplicateCommitsBySha(commits: CommitRecord[]): {
  uniqueCommits: CommitRecord[];
  duplicateObjectsCollapsed: number;
} {
  const bySha = new Map<string, CommitRecord>();
  let totalIncluded = 0;

  for (const commit of commits) {
    if (commit.attributionStatus === "external_author") continue;
    totalIncluded += 1;

    const existing = bySha.get(commit.sha);
    if (!existing) {
      bySha.set(commit.sha, commit);
      continue;
    }

    const existingScore =
      ATTRIBUTION_PRIORITY[existing.attributionStatus] * 10 +
      (existing.additions !== null ? 2 : 0) +
      (existing.isPrivateRepo ? 0 : 1);
    const candidateScore =
      ATTRIBUTION_PRIORITY[commit.attributionStatus] * 10 +
      (commit.additions !== null ? 2 : 0) +
      (commit.isPrivateRepo ? 0 : 1);

    if (candidateScore > existingScore) {
      bySha.set(commit.sha, {
        ...commit,
        branches: Array.from(new Set([...existing.branches, ...commit.branches])),
      });
    } else {
      bySha.set(commit.sha, {
        ...existing,
        branches: Array.from(new Set([...existing.branches, ...commit.branches])),
      });
    }
  }

  const uniqueCommits = Array.from(bySha.values());
  return {
    uniqueCommits,
    duplicateObjectsCollapsed: Math.max(0, totalIncluded - uniqueCommits.length),
  };
}
