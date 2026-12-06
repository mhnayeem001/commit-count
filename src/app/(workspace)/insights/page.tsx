"use client";

import React from "react";
import { Activity, AlertCircle, Code2, Cpu, MessageSquareText } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { CadenceCharts } from "@/components/analytics/activity-charts";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";

const PIE_COLORS = ["#10b981", "#8b5cf6", "#38bdf8", "#f59e0b", "#ec4899", "#64748b"];

export default function InsightsPage() {
  const { analytics, loading } = useDevverse();

  const totalCommits = analytics?.executive.totalCommits ?? 0;
  const top3Repos = (analytics?.repositories ?? []).slice(0, 3);
  const top3Commits = top3Repos.reduce((s, r) => s + r.commitsInPeriod, 0);
  const concentrationPct =
    totalCommits > 0 ? Math.round((top3Commits / totalCommits) * 100) : 0;

  return (
    <AppShell>
      {loading ? (
        <DashboardSkeleton />
      ) : !analytics || !analytics.hasSyncedData ? (
        <EmptyState
          icon={Activity}
          title="No Intelligence Signals Yet"
          description="Sync at least one GitHub account to unlock working-hour analysis, commit message categorization, language distribution, and anomaly detection."
          actionLabel="Go to Sync Center"
          actionHref="/sync"
        />
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              Developer Intelligence Engine
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Deep behavioral signals, concentration ratios, message intent breakdown, and anomaly
              detection derived solely from verified commits.
            </p>
          </div>

          {/* Generated Natural-Language Insights */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {analytics.insights.map((ins) => (
              <Card key={ins.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                      {ins.category.replace("_", " ")}
                    </span>
                    {ins.metricValue && (
                      <Badge
                        variant={
                          ins.severity === "positive"
                            ? "public"
                            : ins.severity === "warning"
                            ? "warning"
                            : "neutral"
                        }
                      >
                        {ins.metricValue}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-sm">{ins.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-zinc-400">{ins.detail}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Language Distribution & Commit Message Analysis */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-violet-400" />
                  Language Distribution
                </CardTitle>
                <CardDescription>
                  Weighted by repository language bytes across filtered repositories.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.languageDistribution.slice(0, 6)}
                        dataKey="bytes"
                        nameKey="language"
                        innerRadius={45}
                        outerRadius={78}
                        paddingAngle={2}
                      >
                        {analytics.languageDistribution.slice(0, 6).map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#18181b",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {analytics.languageDistribution.slice(0, 6).map((lang, i) => (
                    <div key={lang.language} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-zinc-200">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                        {lang.language}
                      </span>
                      <span className="font-mono text-zinc-400">
                        {lang.percentage}% ({lang.repoCount})
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquareText className="h-4 w-4 text-emerald-400" />
                  Commit Message Intent Analysis
                </CardTitle>
                <CardDescription>
                  Heuristic classification of commit headlines (features, fixes, refactoring, merges).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {analytics.commitMessageAnalysis.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-200">{cat.category}</span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {formatNumber(cat.count)} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${cat.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Working-Hour & Weekday Distributions */}
          <CadenceCharts data={analytics} />

          {/* Repository Concentration & Anomaly Detection */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-emerald-400" />
                  Repository Activity Concentration
                </CardTitle>
                <CardDescription>
                  Top 3 repositories account for {concentrationPct}% of commits in the selected window.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {top3Repos.map((repo) => {
                  const pct =
                    totalCommits > 0 ? Math.round((repo.commitsInPeriod / totalCommits) * 100) : 0;
                  return (
                    <div key={repo.repository.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-mono text-zinc-200">{repo.repository.fullName}</span>
                        <span className="font-mono text-zinc-400">
                          {formatNumber(repo.commitsInPeriod)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div className="h-full bg-violet-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-400" />
                  Activity Anomaly Detection
                </CardTitle>
                <CardDescription>
                  Days exceeding 2.0 standard deviations above your active daily baseline.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {analytics.anomalies.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    No statistical spikes detected (requires ≥10 active coding days with Z ≥ 2.0).
                  </p>
                ) : (
                  analytics.anomalies.map((ev) => (
                    <div
                      key={ev.date}
                      className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/[0.05] px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-200">{ev.summary}</span>
                      <Badge variant="warning">Z={ev.zScore}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
