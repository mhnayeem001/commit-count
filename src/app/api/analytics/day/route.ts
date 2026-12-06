import { NextResponse } from "next/server";
import { parseFiltersFromUrl } from "@/lib/analytics/filters";
import { getLocalDateParts } from "@/lib/analytics/timezone";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { deduplicateCommitsBySha } from "@/lib/github/attribution";

export async function GET(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const date = url.searchParams.get("date");
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Valid YYYY-MM-DD date is required." }, { status: 400 });
    }

    const store = getStore();
    const profile = await store.getProfile(user.id);
    const filters = parseFiltersFromUrl(url, profile?.timezone ?? "UTC");

    const [accounts, repositories, commits] = await Promise.all([
      store.listGitHubAccounts(user.id),
      store.listRepositories(user.id),
      store.listCommits(user.id),
    ]);

    const enabledIds = new Set(
      (filters.accountIds.length > 0
        ? accounts.filter((a) => filters.accountIds.includes(a.id))
        : accounts.filter((a) => a.isEnabled)
      ).map((a) => a.id)
    );
    const repoMap = new Map(repositories.map((r) => [r.id, r]));
    const accountMap = new Map(accounts.map((a) => [a.id, a]));

    const filtered = commits.filter((c) => {
      if (!enabledIds.has(c.githubAccountId)) return false;
      if (c.attributionStatus === "external_author") return false;
      const repo = repoMap.get(c.repositoryId);
      if (!repo) return false;
      if (filters.visibility === "public" && repo.isPrivate) return false;
      if (filters.visibility === "private" && !repo.isPrivate) return false;
      if (filters.repositoryId && repo.id !== filters.repositoryId) return false;
      if (filters.language && repo.primaryLanguage !== filters.language) return false;
      if (filters.branch && !c.branches.includes(filters.branch)) return false;
      if (!filters.includeMerges && c.isMerge) return false;
      return getLocalDateParts(c.authoredAt, filters.timezone).dateKey === date;
    });

    const { uniqueCommits } = deduplicateCommitsBySha(filtered);
    uniqueCommits.sort((a, b) => b.authoredAt.localeCompare(a.authoredAt));

    return NextResponse.json({
      date,
      commits: uniqueCommits.map((c) => {
        const repo = repoMap.get(c.repositoryId);
        const acc = accountMap.get(c.githubAccountId);
        return {
          sha: c.sha,
          messageHeadline: c.messageHeadline,
          authoredAt: c.authoredAt,
          repositoryFullName: repo?.fullName ?? "unknown",
          isPrivate: c.isPrivateRepo,
          accountLogin: acc?.login ?? "unknown",
          branches: c.branches,
          isMerge: c.isMerge,
          additions: c.additions,
          deletions: c.deletions,
          attributionStatus: c.attributionStatus,
        };
      }),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load day commits." }, { status: 500 });
  }
}
