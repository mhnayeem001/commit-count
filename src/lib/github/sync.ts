import { decryptToken } from "@/lib/crypto";
import { getStore } from "@/lib/db";
import type { CommitRecord, GitHubAccount, SyncRunRecord } from "@/lib/types";
import { buildIdentityMatcher, classifyCommitAttribution } from "./attribution";
import { GitHubApiError, GitHubClient, type GitHubGraphQLCommitNode } from "./client";

export interface SyncAccountOptions {
  userId: string;
  accountId: string;
  mode: SyncRunRecord["mode"];
}

export async function syncGitHubAccount(options: SyncAccountOptions): Promise<SyncRunRecord> {
  const store = getStore();
  const account = await store.getGitHubAccount(options.userId, options.accountId);
  if (!account) {
    throw new Error("Connected GitHub account not found.");
  }

  const tokenRecord = await store.getEncryptedToken(options.userId, options.accountId);
  if (!tokenRecord) {
    throw new Error(`No encrypted OAuth token stored for ${account.login}. Reconnect the account.`);
  }

  const accessToken = decryptToken(tokenRecord.encryptedAccessToken);
  const client = new GitHubClient(accessToken);

  const syncRun = await store.createSyncRun({
    userId: options.userId,
    githubAccountId: account.id,
    mode: options.mode,
    status: "running",
    reposScanned: 0,
    commitsIngested: 0,
    commitsDeduplicated: 0,
    apiRequestsMade: 0,
    rateLimitRemaining: null,
    warnings: [],
    errorMessage: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  });

  await store.updateGitHubAccount(options.userId, account.id, {
    syncStatus: "syncing",
    lastSyncError: null,
  });

  const warnings: string[] = [];
  let reposScanned = 0;
  let commitsIngested = 0;
  let commitsDeduplicated = 0;

  try {
    // 1. Refresh verified emails & scopes
    const { profile, scopes } = await client.getAuthenticatedUser();
    const verifiedEmails = await client.getVerifiedEmails();
    const allUserAccounts = await store.listGitHubAccounts(options.userId);
    const updatedSelf: GitHubAccount = {
      ...account,
      login: profile.login,
      verifiedEmails: Array.from(new Set([...account.verifiedEmails, ...verifiedEmails])),
    };
    const mergedAccounts = allUserAccounts.map((a) => (a.id === account.id ? updatedSelf : a));
    const matcher = buildIdentityMatcher(mergedAccounts);

    const hasPrivateScope =
      scopes.includes("repo") || scopes.length === 0 /* fine-grained PAT or GitHub App */;
    if (account.includePrivate && !hasPrivateScope) {
      warnings.push(
        `OAuth token for @${profile.login} lacks 'repo' scope; private repositories cannot be retrieved until re-authorized with private repository access.`
      );
    }

    // 2. Sync GitHub GraphQL contribution calendar (yearly windows)
    const startYear = profile.created_at
      ? Math.max(2020, new Date(profile.created_at).getUTCFullYear())
      : 2023;
    const currentYear = new Date().getUTCFullYear();
    const yearsToFetch =
      options.mode === "incremental" && account.lastSyncedAt
        ? [currentYear - 1, currentYear].filter((y) => y >= startYear)
        : Array.from({ length: currentYear - startYear + 1 }, (_, i) => startYear + i);

    const calendarDays: { date: string; totalCount: number; restrictedCount: number }[] = [];
    for (const year of yearsToFetch) {
      try {
        const fromIso = `${year}-01-01T00:00:00Z`;
        const toIso = `${year}-12-31T23:59:59Z`;
        const window = await client.getContributionCalendarWindow(profile.login, fromIso, toIso);
        const totalSum = window.days.reduce((s, d) => s + d.contributionCount, 0);
        for (const d of window.days) {
          // Distribute restrictedCount proportionally only as metadata; raw totalCount is exact
          const approxRestricted =
            totalSum > 0 && window.restrictedContributionsCount > 0
              ? Math.round((d.contributionCount / totalSum) * window.restrictedContributionsCount)
              : 0;
          calendarDays.push({
            date: d.date,
            totalCount: d.contributionCount,
            restrictedCount: approxRestricted,
          });
        }
      } catch (err) {
        warnings.push(
          `Contribution calendar unavailable for ${year}: ${err instanceof Error ? err.message : "unknown error"}`
        );
      }
    }
    if (calendarDays.length > 0) {
      await store.upsertContributionDays(options.userId, account.id, calendarDays);
    }

    // 3. List all accessible public + private repositories
    const rawRepos = await client.listAccessibleRepositories(account.includePrivate);
    const repoMetadataInputs = await Promise.all(
      rawRepos.map(async (r) => {
        const [languages, branchesApi, contributorsCount] = await Promise.all([
          client.getRepoLanguages(r.owner.login, r.name),
          client.getRepoBranches(r.owner.login, r.name),
          client.getContributorsCount(r.owner.login, r.name),
        ]);

        const branches =
          branchesApi.length > 0
            ? branchesApi.map((b) => ({
                name: b.name,
                isDefault: b.name === r.default_branch,
                protected: b.protected,
              }))
            : [{ name: r.default_branch || "main", isDefault: true }];

        return {
          githubRepoId: r.id,
          ownerLogin: r.owner.login,
          name: r.name,
          fullName: r.full_name,
          isPrivate: r.private,
          visibility: r.visibility ?? (r.private ? "private" : "public"),
          defaultBranch: r.default_branch || "main",
          primaryLanguage: r.language,
          languages,
          branches,
          starsCount: r.stargazers_count,
          forksCount: r.forks_count,
          contributorsCount,
          description: r.description,
          htmlUrl: r.html_url,
          repoCreatedAt: r.created_at,
          repoUpdatedAt: r.updated_at,
          pushedAt: r.pushed_at,
          lastSyncedAt: new Date().toISOString(),
        };
      })
    );

    const savedRepos = await store.upsertRepositories(
      options.userId,
      account.id,
      repoMetadataInputs
    );

    // 4. Sync commits across repositories & branches (deduplicated per repo SHA)
    for (const repo of savedRepos) {
      reposScanned += 1;

      if (client.rateLimit.remaining !== null && client.rateLimit.remaining < 30) {
        warnings.push(
          `Paused commit ingestion at repository ${repo.fullName} to preserve GitHub API rate limit (${client.rateLimit.remaining} remaining).`
        );
        break;
      }

      const latestTimestamp =
        options.mode === "incremental"
          ? await store.getLatestCommitTimestamp(options.userId, account.id, repo.id)
          : null;

      // Safety overlap window of 24 hours on incremental syncs to catch rebased/amended timestamps
      const sinceIso = latestTimestamp
        ? new Date(new Date(latestTimestamp).getTime() - 24 * 60 * 60 * 1000).toISOString()
        : null;

      // Skip repos whose pushed_at predates sinceIso by > 24h
      if (sinceIso && repo.pushedAt && repo.pushedAt < sinceIso) {
        continue;
      }

      // Prioritize default branch + up to 5 active branches to balance completeness & rate limits
      const branchNames = Array.from(
        new Set([
          repo.defaultBranch,
          ...repo.branches.filter((b) => !b.isDefault).slice(0, 5).map((b) => b.name),
        ])
      );

      const repoCommitsBySha = new Map<
        string,
        Omit<CommitRecord, "id" | "userId" | "githubAccountId">
      >();

      for (const branch of branchNames) {
        let nodes: GitHubGraphQLCommitNode[] = [];
        try {
          nodes = await client.fetchBranchCommitsGraphQL({
            owner: repo.ownerLogin,
            name: repo.name,
            branch,
            sinceIso,
          });
        } catch (err) {
          // Graceful fallback to REST commits if GraphQL returns error on a branch/repo
          if (err instanceof GitHubApiError && (err.status === 403 || err.status === 429)) {
            throw err;
          }
          try {
            nodes = await client.fetchBranchCommitsRestFallback({
              owner: repo.ownerLogin,
              name: repo.name,
              branch,
              sinceIso,
            });
          } catch (restErr) {
            warnings.push(
              `Skipped ${repo.fullName}@${branch}: ${restErr instanceof Error ? restErr.message : "unavailable"}`
            );
            continue;
          }
        }

        for (const node of nodes) {
          const existing = repoCommitsBySha.get(node.oid);
          if (existing) {
            if (!existing.branches.includes(branch)) {
              existing.branches.push(branch);
            }
            commitsDeduplicated += 1;
            continue;
          }

          const authorGithubId = node.author?.user?.databaseId ?? null;
          const authorEmail = node.author?.email ?? null;
          const committerGithubId = node.committer?.user?.databaseId ?? null;
          const committerEmail = node.committer?.email ?? null;

          const attributionStatus = classifyCommitAttribution(
            {
              authorGithubId,
              authorEmail,
              committerGithubId,
              committerEmail,
            },
            matcher
          );

          repoCommitsBySha.set(node.oid, {
            repositoryId: repo.id,
            sha: node.oid,
            branches: [branch],
            messageHeadline: node.messageHeadline,
            authoredAt: node.authoredDate,
            committedAt: node.committedDate,
            authorName: node.author?.name ?? null,
            authorEmail,
            authorGithubLogin: node.author?.user?.login ?? null,
            authorGithubId,
            committerName: node.committer?.name ?? null,
            committerEmail,
            committerGithubLogin: node.committer?.user?.login ?? null,
            committerGithubId,
            isMerge: node.parents.totalCount > 1,
            parentCount: node.parents.totalCount,
            additions: node.additions,
            deletions: node.deletions,
            changedFiles: node.changedFilesIfAvailable,
            attributionStatus,
            isPrivateRepo: repo.isPrivate,
          });
        }
      }

      const batch = Array.from(repoCommitsBySha.values());
      if (batch.length > 0) {
        const res = await store.upsertCommits(options.userId, account.id, batch);
        commitsIngested += res.insertedOrUpdated;
        await store.invalidateAnalyticsCache(options.userId);
      }

      await store.updateSyncRun(options.userId, syncRun.id, {
        reposScanned,
        commitsIngested,
        commitsDeduplicated,
        apiRequestsMade: client.rateLimit.requestsMade,
        rateLimitRemaining: client.rateLimit.remaining,
      });
    }

    await store.recomputeDailyAggregates(options.userId, account.id);
    await store.invalidateAnalyticsCache(options.userId);

    const status = warnings.length > 0 ? "partial" : "completed";
    await store.updateGitHubAccount(options.userId, account.id, {
      syncStatus: status,
      lastSyncedAt: new Date().toISOString(),
      lastSyncError: warnings.length > 0 ? warnings[0] : null,
      verifiedEmails: updatedSelf.verifiedEmails,
      scopes,
      rateLimitRemaining: client.rateLimit.remaining,
      rateLimitResetAt: client.rateLimit.resetAt,
    });

    return await store.updateSyncRun(options.userId, syncRun.id, {
      status,
      reposScanned,
      commitsIngested,
      commitsDeduplicated,
      apiRequestsMade: client.rateLimit.requestsMade,
      rateLimitRemaining: client.rateLimit.remaining,
      warnings,
      finishedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown synchronization failure";
    await store.updateGitHubAccount(options.userId, account.id, {
      syncStatus: "error",
      lastSyncError: message,
      rateLimitRemaining: client.rateLimit.remaining,
      rateLimitResetAt: client.rateLimit.resetAt,
    });

    return await store.updateSyncRun(options.userId, syncRun.id, {
      status: "failed",
      reposScanned,
      commitsIngested,
      commitsDeduplicated,
      apiRequestsMade: client.rateLimit.requestsMade,
      rateLimitRemaining: client.rateLimit.remaining,
      warnings,
      errorMessage: message,
      finishedAt: new Date().toISOString(),
    });
  }
}

/**
 * Re-evaluates commit author attribution across all stored commits for a user
 * after connecting another GitHub account or adding custom Git author email aliases.
 */
export async function reclassifyUserCommits(userId: string): Promise<number> {
  const store = getStore();
  const [accounts, commits] = await Promise.all([
    store.listGitHubAccounts(userId),
    store.listCommits(userId),
  ]);
  if (accounts.length === 0 || commits.length === 0) return 0;

  const matcher = buildIdentityMatcher(accounts);
  const byAccount = new Map<string, Omit<CommitRecord, "id" | "userId" | "githubAccountId">[]>();
  let updatedCount = 0;

  for (const commit of commits) {
    const nextStatus = classifyCommitAttribution(
      {
        authorGithubId: commit.authorGithubId,
        authorEmail: commit.authorEmail,
        committerGithubId: commit.committerGithubId,
        committerEmail: commit.committerEmail,
      },
      matcher
    );
    if (nextStatus !== commit.attributionStatus) {
      updatedCount += 1;
      const list = byAccount.get(commit.githubAccountId) ?? [];
      const { id: _id, userId: _u, githubAccountId: _a, ...rest } = commit;
      list.push({ ...rest, attributionStatus: nextStatus });
      byAccount.set(commit.githubAccountId, list);
    }
  }

  for (const [accountId, batch] of byAccount.entries()) {
    await store.upsertCommits(userId, accountId, batch);
    await store.recomputeDailyAggregates(userId, accountId);
  }
  if (updatedCount > 0) {
    await store.invalidateAnalyticsCache(userId);
  }
  return updatedCount;
}
