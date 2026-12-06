import { NextResponse } from "next/server";
import { computeWrappedData } from "@/lib/analytics/engine";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getStore } from "@/lib/db";

export async function GET(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const store = getStore();
    const profile = await store.getProfile(user.id);
    const url = new URL(req.url);
    const yearParam = Number(url.searchParams.get("year") ?? new Date().getUTCFullYear());
    const year = Number.isNaN(yearParam) ? new Date().getUTCFullYear() : yearParam;
    const timezone = url.searchParams.get("timezone") || profile?.timezone || "UTC";

    const [accounts, repositories, commits, contributionDays] = await Promise.all([
      store.listGitHubAccounts(user.id),
      store.listRepositories(user.id),
      store.listCommits(user.id),
      store.listContributionDays(user.id),
    ]);

    const wrapped = computeWrappedData({
      accounts,
      repositories,
      commits,
      contributionDays,
      year,
      timezone,
    });

    return NextResponse.json({
      wrapped,
      privacyHidePrivateReposInShares: profile?.privacyHidePrivateReposInShares ?? true,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to compute Yearly Wrapped." }, { status: 500 });
  }
}
