import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { computeDashboardAnalytics } from "@/lib/analytics/engine";
import { parseFiltersFromUrl } from "@/lib/analytics/filters";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getStore } from "@/lib/db";
import type { DashboardAnalyticsResponse } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const store = getStore();
    const profile = await store.getProfile(user.id);
    const filters = parseFiltersFromUrl(new URL(req.url), profile?.timezone ?? "UTC");

    const cacheKey = crypto
      .createHash("sha256")
      .update(JSON.stringify(filters))
      .digest("hex");

    const cached = await store.getAnalyticsCache<DashboardAnalyticsResponse>(user.id, cacheKey);
    if (cached) {
      return NextResponse.json(cached);
    }

    const [accounts, repositories, commits, contributionDays] = await Promise.all([
      store.listGitHubAccounts(user.id),
      store.listRepositories(user.id),
      store.listCommits(user.id),
      store.listContributionDays(user.id),
    ]);

    const result = computeDashboardAnalytics({
      accounts,
      repositories,
      commits,
      contributionDays,
      filters,
    });

    await store.setAnalyticsCache(user.id, cacheKey, result, 120);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Analytics calculation failed." },
      { status: 500 }
    );
  }
}
