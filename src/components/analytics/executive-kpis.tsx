"use client";

import React from "react";
import {
  CalendarCheck,
  Flame,
  FolderGit2,
  GitCommitHorizontal,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { DashboardAnalyticsResponse } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTooltip } from "@/components/ui/tooltip";
import { formatNumber } from "@/lib/utils";

export function ExecutiveKpis({ data }: { data: DashboardAnalyticsResponse }) {
  const { executive, metrics } = data;
  const privatePct =
    executive.totalCommits > 0
      ? Math.round((executive.privateCommits / executive.totalCommits) * 100)
      : 0;
  const publicPct = executive.totalCommits > 0 ? 100 - privatePct : 0;

  return (
    <div className="space-y-4">
      {/* Primary Executive Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="hover:border-white/15">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Unique Authored Commits
              </span>
              <GitCommitHorizontal className="h-4 w-4 text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-100">
              {formatNumber(executive.totalCommits)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[11px]">
              <span className="text-emerald-400 tabular-nums">
                {formatNumber(executive.publicCommits)} public ({publicPct}%)
              </span>
              <span className="text-zinc-600">•</span>
              <span className="text-violet-300 tabular-nums">
                {formatNumber(executive.privateCommits)} private ({privatePct}%)
              </span>
            </div>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${publicPct}%` }}
              />
              <div
                className="bg-violet-500 transition-all"
                style={{ width: `${privatePct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="hover:border-white/15">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Repositories
              </span>
              <FolderGit2 className="h-4 w-4 text-zinc-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-100">
              {formatNumber(executive.totalRepositories)}
            </div>
            <p className="mt-2 text-xs text-zinc-400 tabular-nums">
              <span className="text-zinc-200 font-medium">
                {formatNumber(executive.activeRepositories)}
              </span>{" "}
              active in selected window
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-white/15">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Coding Days & Streaks
              </span>
              <Flame className="h-4 w-4 text-amber-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-100">
              {formatNumber(executive.totalCodingDays)}{" "}
              <span className="text-xs font-normal text-zinc-400">days</span>
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs text-zinc-400 tabular-nums">
              <span>
                Current: <strong className="text-zinc-200">{executive.currentStreak}d</strong>
              </span>
              <span>
                Best: <strong className="text-emerald-400">{executive.longestStreak}d</strong>
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="hover:border-white/15">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Lines Changed
              </span>
              <CalendarCheck className="h-4 w-4 text-zinc-400" />
            </div>
          </CardHeader>
          <CardContent>
            {executive.totalAdditions !== null && executive.totalDeletions !== null ? (
              <>
                <div className="flex items-baseline gap-2 text-lg font-semibold tracking-tight tabular-nums">
                  <span className="text-emerald-400">
                    +{formatNumber(executive.totalAdditions)}
                  </span>
                  <span className="text-rose-400">
                    -{formatNumber(executive.totalDeletions)}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-zinc-400">
                  Across synced GraphQL commit diffs
                </p>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-zinc-400">Data unavailable</div>
                <p className="mt-2 text-[11px] text-zinc-500">
                  Diff line stats require synced commit detail
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="hover:border-white/15">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Connected Identities
              </span>
              <Users className="h-4 w-4 text-violet-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-100">
              {executive.connectedAccountsCount}
            </div>
            <p className="mt-2 text-xs text-zinc-400 tabular-nums">
              {executive.enabledAccountsCount} active in filter scope
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Explicit Metric Distinction Bar (Section 2 requirement) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <CardTitle className="text-xs uppercase tracking-wider text-zinc-300">
              Commit Accounting & Attribution Breakdown
            </CardTitle>
            <InfoTooltip text="DEVVERSE separates GitHub's official contribution calendar from actual deduplicated commits across all branches, forks, and private repositories so commits are never silently double-counted." />
          </div>
          <Badge variant="neutral">Zero double-counting</Badge>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                GitHub Calendar
                <InfoTooltip text="Official GitHub GraphQL contributionCalendar total (excludes non-default branches and unlinked commit emails)." />
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-zinc-100">
                {formatNumber(metrics.githubContributionCount)}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] text-violet-300">
                <Lock className="h-2.5 w-2.5" />
                {formatNumber(metrics.githubRestrictedContributionCount)} private reported
              </div>
            </div>

            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                Unique Authored
                <InfoTooltip text="Deduplicated globally by commit SHA across all synced repositories and branches for your identities." />
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-200">
                {formatNumber(metrics.uniqueAuthoredCommits)}
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-400">
                {formatNumber(metrics.deduplicatedDuplicatesCount)} duplicates collapsed
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                Total Commit Objects
                <InfoTooltip text="Raw (repository, sha) commit occurrences across synced repositories before cross-repo SHA deduplication." />
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-zinc-100">
                {formatNumber(metrics.totalCommitObjects)}
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-500">Across all repos & forks</div>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                Authored by Me
                <InfoTooltip text="Commits directly verified via connected GitHub user ID or verified GitHub email addresses." />
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-zinc-100">
                {formatNumber(metrics.commitsAuthoredByMe)}
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-500">Verified GitHub identity</div>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                Secondary Identity
                <InfoTooltip text="Commits matched via configured custom Git author email aliases or committer identity where author email was unlinked." />
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-300">
                {formatNumber(metrics.commitsAttributedToOtherIdentity)}
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-500">Alias / committer matched</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
