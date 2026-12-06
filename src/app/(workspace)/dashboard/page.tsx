"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  GitBranch,
  Lightbulb,
  RefreshCw,
  Users,
} from "lucide-react";
import { ActivityTimelineChart, CadenceCharts } from "@/components/analytics/activity-charts";
import { ActivityHeatmap } from "@/components/analytics/activity-heatmap";
import { ExecutiveKpis } from "@/components/analytics/executive-kpis";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";

export default function DashboardPage() {
  const { analytics, loading, error, triggerSyncAll, syncing } = useDevverse();

  return (
    <AppShell>
      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <Card className="border-red-500/30 bg-red-500/5 p-6">
          <p className="text-sm font-medium text-red-300">Failed to load analytics</p>
          <p className="mt-1 text-xs text-red-200/80">{error}</p>
        </Card>
      ) : !analytics || !analytics.hasConnectedAccounts ? (
        <div className="space-y-6">
          <EmptyState
            icon={Users}
            title="Connect Your GitHub Accounts to Start"
            description="Connect mhnayeem001, sokriobi, mahadinayeem, or any other GitHub identity via OAuth to ingest your complete public and private repository history."
            actionLabel="Connect GitHub Accounts"
            actionHref="/accounts"
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Warnings & Sync Readiness Banner */}
          {analytics.dataWarnings.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="space-y-1 text-xs text-amber-200">
                  {analytics.dataWarnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => triggerSyncAll()}
                disabled={syncing}
                className="shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Now
              </Button>
            </div>
          )}

          {/* A. Executive Overview + Metric Accounting */}
          <ExecutiveKpis data={analytics} />

          {/* B. Coding Activity Heatmap */}
          <ActivityHeatmap days={analytics.heatmap} />

          {/* C. Activity Timeline */}
          <ActivityTimelineChart data={analytics} />

          {/* D. Productivity Insights & Real-Data Observations */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Productivity & Consistency Metrics</CardTitle>
                <CardDescription>
                  Commit cadence metrics measure repository activity, not code quality or working hours.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Most Productive Day</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {analytics.productivity.mostProductiveDay
                        ? analytics.productivity.mostProductiveDay.date
                        : "Data unavailable"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-400">
                      {analytics.productivity.mostProductiveDay
                        ? `${analytics.productivity.mostProductiveDay.commits} commits`
                        : "—"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Most Productive Month</div>
                    <div className="mt-1 text-sm font-semibold text-zinc-100">
                      {analytics.productivity.mostProductiveMonth
                        ? analytics.productivity.mostProductiveMonth.label
                        : "Data unavailable"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-400">
                      {analytics.productivity.mostProductiveMonth
                        ? `${formatNumber(analytics.productivity.mostProductiveMonth.commits)} commits`
                        : "—"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Most Active Weekday</div>
                    <div className="mt-1 text-sm font-semibold text-zinc-100">
                      {analytics.productivity.mostActiveWeekday
                        ? analytics.productivity.mostActiveWeekday.weekday
                        : "Data unavailable"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      {analytics.productivity.mostActiveWeekday
                        ? `${analytics.productivity.mostActiveWeekday.percentage}% of commits`
                        : "—"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Consistency Score</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-emerald-400">
                      {analytics.productivity.consistencyScore} / 100
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      {analytics.productivity.averageWeeklyCommits}/wk avg
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Avg / Active Day</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {analytics.productivity.averageCommitsPerActiveDay}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Longest Inactive Gap</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {analytics.productivity.longestInactivePeriod
                        ? `${analytics.productivity.longestInactivePeriod.days} days`
                        : "0 days"}
                    </div>
                    {analytics.productivity.longestInactivePeriod && (
                      <div className="mt-0.5 text-[10px] text-zinc-500">
                        {analytics.productivity.longestInactivePeriod.startDate} →{" "}
                        {analytics.productivity.longestInactivePeriod.endDate}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Monthly Growth</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {analytics.monthlyGrowthPct !== null
                        ? `${analytics.monthlyGrowthPct >= 0 ? "+" : ""}${analytics.monthlyGrowthPct}%`
                        : "Data unavailable"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3">
                    <div className="text-[11px] text-zinc-400">Active Streak</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {analytics.productivity.currentStreak}d / {analytics.productivity.longestStreak}d
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-500">Current / Best</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-amber-400" />
                    Intelligence Feed
                  </CardTitle>
                  <CardDescription>Computed from synced data</CardDescription>
                </div>
                <Link
                  href="/insights"
                  className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                >
                  Deep dive <ArrowUpRight className="h-3 w-3" />
                </Link>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {analytics.insights.slice(0, 5).map((obs) => (
                  <div
                    key={obs.id}
                    className="rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-100">{obs.title}</span>
                      {obs.metricValue && (
                        <Badge
                          variant={
                            obs.severity === "positive"
                              ? "public"
                              : obs.severity === "warning"
                              ? "warning"
                              : "neutral"
                          }
                        >
                          {obs.metricValue}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{obs.detail}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Working-Hour & Weekday Breakdown */}
          <CadenceCharts data={analytics} />

          {/* Quick Account & Top Repositories Strip */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Connected Account Contributions</CardTitle>
                <Link href="/accounts" className="text-xs text-emerald-400 hover:underline">
                  Manage accounts
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {analytics.accounts.map((acc) => (
                  <div
                    key={acc.account.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-zinc-950/60 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      {acc.account.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={acc.account.avatarUrl}
                          alt={acc.account.login}
                          className="h-7 w-7 rounded-full border border-white/10"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-800 text-xs">
                          <GitBranch className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-zinc-100">
                            @{acc.account.login}
                          </span>
                          {!acc.account.isEnabled && <Badge variant="warning">Disabled</Badge>}
                        </div>
                        <p className="text-[11px] text-zinc-500">
                          {acc.totalRepositories} repos • {acc.publicCommits} pub /{" "}
                          {acc.privateCommits} priv
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-xs font-semibold text-zinc-100">
                        {formatNumber(acc.uniqueCommits)}
                      </div>
                      <div className="text-[10px] text-zinc-500">{acc.sharePercentage}%</div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Top Repositories in Filter Scope</CardTitle>
                <Link href="/repositories" className="text-xs text-emerald-400 hover:underline">
                  Explore all
                </Link>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {analytics.repositories.slice(0, 5).map((r) => (
                  <div
                    key={r.repository.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-zinc-950/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs text-zinc-100">
                          {r.repository.fullName}
                        </span>
                        <Badge variant={r.repository.isPrivate ? "private" : "public"}>
                          {r.repository.isPrivate ? "Private" : "Public"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        @{r.accountLogin} • {r.repository.primaryLanguage ?? "Mixed"}
                      </p>
                    </div>
                    <div className="shrink-0 font-mono text-xs font-semibold text-zinc-200">
                      {formatNumber(r.commitsInPeriod)} commits
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
