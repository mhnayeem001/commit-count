"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { toPng } from "html-to-image";
import {
  Download,
  Flame,
  GitBranch,
  Lock,
  Shield,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WrappedData } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { formatNumber } from "@/lib/utils";

export function WrappedView({
  wrapped,
  year,
  onYearChange,
  defaultHidePrivate,
}: {
  wrapped: WrappedData;
  year: number;
  onYearChange: (year: number) => void;
  defaultHidePrivate: boolean;
}) {
  const [hidePrivateNames, setHidePrivateNames] = useState(defaultHidePrivate);
  const [exporting, setExporting] = useState(false);
  const shareCardRef = useRef<HTMLDivElement | null>(null);

  const handleExport = async () => {
    if (!shareCardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(shareCardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#09090B",
      });
      const link = document.createElement("a");
      link.download = `devverse-wrapped-${year}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setExporting(false);
    }
  };

  const displayTopRepoName = wrapped.topRepository
    ? wrapped.topRepository.isPrivate && hidePrivateNames
      ? "Private Repository (Redacted)"
      : wrapped.topRepository.fullName
    : "No repository data";

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              DEVVERSE Wrapped {year}
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Your consolidated multi-account developer recap across public and private repositories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111114] p-1">
            {wrapped.availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onYearChange(yr)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                  yr === year
                    ? "bg-emerald-500 text-zinc-950 font-semibold"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3 py-1.5 text-xs text-zinc-300">
            <Shield className="h-3.5 w-3.5 text-violet-400" />
            <span>Mask private repo names</span>
            <Switch
              checked={hidePrivateNames}
              onCheckedChange={setHidePrivateNames}
            />
          </label>

          <Button
            variant="primary"
            size="sm"
            onClick={handleExport}
            disabled={exporting || !wrapped.hasData}
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Export Share Card"}
          </Button>
        </div>
      </div>

      {!wrapped.hasData ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-zinc-200">
            No synced commits found for {year}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Connect your GitHub accounts and run a historical sync in Sync Center to generate your {year} Wrapped story.
          </p>
        </Card>
      ) : (
        <>
          {/* 10 Spotlight Metrics Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Card className="h-full border-emerald-500/20 bg-gradient-to-b from-emerald-500/[0.08] to-[#111114]">
                <CardHeader className="pb-1">
                  <span className="text-[11px] uppercase tracking-wider text-emerald-300">
                    1. Total Commits
                  </span>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold tracking-tight tabular-nums text-zinc-100">
                    {formatNumber(wrapped.totalCommits)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Across {wrapped.totalCodingDays} active coding days
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.05 }}
            >
              <Card className="h-full">
                <CardHeader className="pb-1">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                    2. Most Productive Month
                  </span>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold tracking-tight text-zinc-100">
                    {wrapped.mostProductiveMonth?.label ?? "Data unavailable"}
                  </div>
                  <p className="mt-1 text-xs text-emerald-400 tabular-nums">
                    {wrapped.mostProductiveMonth
                      ? `${formatNumber(wrapped.mostProductiveMonth.commits)} commits`
                      : "No monthly peak"}
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.1 }}
            >
              <Card className="h-full">
                <CardHeader className="pb-1">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                    3. Longest Streak
                  </span>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2 text-2xl font-bold tracking-tight tabular-nums text-zinc-100">
                    <Flame className="h-5 w-5 text-amber-400" />
                    {wrapped.longestStreak} days
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    4. Busiest day:{" "}
                    <span className="text-zinc-200 font-mono">
                      {wrapped.busiestDay
                        ? `${wrapped.busiestDay.date} (${wrapped.busiestDay.commits})`
                        : "N/A"}
                    </span>
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.15 }}
            >
              <Card className="h-full">
                <CardHeader className="pb-1">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                    10. Year-over-Year Growth
                  </span>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2 text-2xl font-bold tracking-tight tabular-nums text-zinc-100">
                    <TrendingUp className="h-5 w-5 text-emerald-400" />
                    {wrapped.yearOverYearGrowthPct !== null
                      ? `${wrapped.yearOverYearGrowthPct >= 0 ? "+" : ""}${wrapped.yearOverYearGrowthPct}%`
                      : "N/A"}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {wrapped.previousYearCommits !== null
                      ? `vs ${formatNumber(wrapped.previousYearCommits)} in ${year - 1}`
                      : `No synced baseline for ${year - 1}`}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Top Repo, Public/Private, Account Contribution, Top Languages */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-xs uppercase tracking-wider text-zinc-400">
                  5 & 6. Top Repository & Visibility
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-white/[0.06] bg-zinc-950 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-medium text-zinc-100">
                      {displayTopRepoName}
                    </span>
                    {wrapped.topRepository?.isPrivate && (
                      <Badge variant="private">
                        <Lock className="h-2.5 w-2.5" /> Private
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {wrapped.topRepository
                      ? `${formatNumber(wrapped.topRepository.commits)} commits • ${wrapped.topRepository.primaryLanguage ?? "Mixed"}`
                      : "Data unavailable"}
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="text-emerald-400">
                      Public: {formatNumber(wrapped.publicCommits)}
                    </span>
                    <span className="text-violet-300">
                      Private: {formatNumber(wrapped.privateCommits)} ({wrapped.privatePercentage}%)
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${100 - wrapped.privatePercentage}%` }}
                    />
                    <div
                      className="bg-violet-500"
                      style={{ width: `${wrapped.privatePercentage}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xs uppercase tracking-wider text-zinc-400">
                  7. Account-Wise Contribution
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {wrapped.accountBreakdown.map((acc) => (
                  <div key={acc.login} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono text-zinc-200">@{acc.login}</span>
                      <span className="tabular-nums text-zinc-400">
                        {formatNumber(acc.commits)} ({acc.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${acc.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xs uppercase tracking-wider text-zinc-400">
                  8. Top Programming Languages
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {wrapped.topLanguages.length === 0 ? (
                  <p className="text-xs text-zinc-500">Language metadata unavailable</p>
                ) : (
                  wrapped.topLanguages.map((lang) => (
                    <div key={lang.language} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-200">{lang.language}</span>
                        <span className="font-mono tabular-nums text-zinc-400">
                          {lang.percentage}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full bg-violet-400"
                          style={{ width: `${lang.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* 9. Monthly Coding Journey */}
          <Card>
            <CardHeader>
              <CardTitle>9. Monthly Coding Journey ({year})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={wrapped.monthlyJourney}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <XAxis dataKey="month" tick={{ fill: "#71717a", fontSize: 11 }} />
                    <YAxis tick={{ fill: "#71717a", fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181b",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="privateCommits" name="Private" stackId="m" fill="#8b5cf6" />
                    <Bar
                      dataKey="publicCommits"
                      name="Public"
                      stackId="m"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Exportable Privacy-Safe Share Card */}
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Exportable Share Card Preview ({hidePrivateNames ? "Private Names Masked" : "Full Visibility"})
            </p>
            <div
              ref={shareCardRef}
              className="mx-auto max-w-2xl rounded-2xl border border-white/15 bg-gradient-to-br from-[#09090B] via-[#111116] to-[#13111C] p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-violet-500 text-zinc-950">
                    <GitBranch className="h-4 w-4 stroke-[2.5]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-zinc-100">
                      DEVVERSE WRAPPED • {year}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Every Commit. Every Account. Your Entire Coding Story.
                    </div>
                  </div>
                </div>
                <Badge variant="private">
                  {wrapped.privatePercentage}% Private Work
                </Badge>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Total Commits
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-zinc-100">
                    {formatNumber(wrapped.totalCommits)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Coding Days
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-emerald-400">
                    {formatNumber(wrapped.totalCodingDays)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Best Streak
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-amber-300">
                    {wrapped.longestStreak}d
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Accounts
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-violet-300">
                    {wrapped.accountBreakdown.length}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Top Repository
                  </div>
                  <div className="mt-1 truncate font-mono text-xs text-zinc-200">
                    {displayTopRepoName}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Top Languages
                  </div>
                  <div className="mt-1 text-xs text-zinc-200">
                    {wrapped.topLanguages
                      .slice(0, 3)
                      .map((l) => `${l.language} (${l.percentage}%)`)
                      .join(" • ") || "N/A"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
