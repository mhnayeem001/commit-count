"use client";

import React, { useMemo, useState } from "react";
import { Calendar, GitCommitHorizontal, Lock, Globe, X } from "lucide-react";
import { buildAnalyticsQuery, useDevverse } from "@/components/providers/filter-provider";
import type { HeatmapDay } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DayCommitDetail {
  sha: string;
  messageHeadline: string;
  authoredAt: string;
  repositoryFullName: string;
  isPrivate: boolean;
  accountLogin: string;
  branches: string[];
  isMerge: boolean;
  additions: number | null;
  deletions: number | null;
  attributionStatus: string;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-zinc-900 border-white/[0.04]",
  1: "bg-emerald-950/90 border-emerald-800/40",
  2: "bg-emerald-700/70 border-emerald-500/40",
  3: "bg-emerald-500/85 border-emerald-400/50",
  4: "bg-emerald-400 border-emerald-300/60",
};

export function ActivityHeatmap({ days }: { days: HeatmapDay[] }) {
  const { filters, setFilters, analytics } = useDevverse();
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [dayCommits, setDayCommits] = useState<DayCommitDetail[]>([]);
  const [loadingDay, setLoadingDay] = useState(false);

  const weeks = useMemo(() => {
    if (days.length === 0) return [];
    const firstDate = new Date(`${days[0].date}T00:00:00Z`);
    const leadingBlanks = firstDate.getUTCDay(); // 0=Sun..6=Sat
    const padded: (HeatmapDay | null)[] = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...days,
    ];
    const cols: (HeatmapDay | null)[][] = [];
    for (let i = 0; i < padded.length; i += 7) {
      cols.push(padded.slice(i, i + 7));
    }
    return cols;
  }, [days]);

  const handleDayClick = async (day: HeatmapDay) => {
    setSelectedDay(day.date);
    setLoadingDay(true);
    try {
      const qs = buildAnalyticsQuery(filters);
      const res = await fetch(`/api/analytics/day?date=${day.date}&${qs}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { commits: DayCommitDetail[] };
        setDayCommits(json.commits);
      } else {
        setDayCommits([]);
      }
    } finally {
      setLoadingDay(false);
    }
  };

  const availableYears = analytics?.availableYears ?? [2026, 2025, 2024, 2023];

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-400" />
            Coding Activity Heatmap
          </CardTitle>
          <CardDescription>
            Click any day to inspect public and private commits in that date window ({filters.timezone}).
          </CardDescription>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-950 p-0.5">
            {availableYears.slice(0, 5).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setFilters((p) => ({ ...p, year: yr }))}
                className={cn(
                  "rounded-md px-2 py-1 text-xs font-mono transition-colors cursor-pointer",
                  filters.year === yr
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-300"
                )}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="overflow-x-auto pb-2">
          <div className="inline-flex gap-[3px]">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-[3px]">
                {week.map((day, dIdx) =>
                  day ? (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHovered(day)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => handleDayClick(day)}
                      aria-label={`${day.date}: ${day.totalCommits} commits`}
                      className={cn(
                        "h-[11px] w-[11px] rounded-[2px] border transition-transform hover:scale-125 focus:outline-none cursor-pointer",
                        LEVEL_CLASSES[day.level],
                        day.privateCommits > 0 &&
                          day.publicCommits === 0 &&
                          day.level > 0 &&
                          "ring-1 ring-violet-400/50",
                        selectedDay === day.date && "ring-2 ring-white"
                      )}
                    />
                  ) : (
                    <div key={`blank-${wIdx}-${dIdx}`} className="h-[11px] w-[11px]" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Hover Summary Bar & Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
          <div className="min-h-[20px] text-zinc-400">
            {hovered ? (
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="text-zinc-100 font-semibold">{hovered.date}</span>
                <span>•</span>
                <span className="text-zinc-200">{hovered.totalCommits} unique commits</span>
                <span className="text-emerald-400">({hovered.publicCommits} public</span>
                <span className="text-violet-300">/ {hovered.privateCommits} private)</span>
                <span className="text-zinc-500">
                  • GitHub calendar: {hovered.githubCalendarCount}
                </span>
              </div>
            ) : (
              <span>Hover a cell for breakdown or click to explore commits.</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={cn("h-2.5 w-2.5 rounded-[2px] border", LEVEL_CLASSES[lvl])}
              />
            ))}
            <span>More</span>
            <span className="ml-2 inline-flex items-center gap-1 text-violet-300">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-700/70 ring-1 ring-violet-400/60" />
              Private-only day
            </span>
          </div>
        </div>

        {/* Selected Day Drilldown Drawer */}
        {selectedDay && (
          <div className="mt-3 rounded-xl border border-white/10 bg-zinc-950/90 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitCommitHorizontal className="h-4 w-4 text-emerald-400" />
                <h4 className="font-mono text-xs font-semibold text-zinc-100">
                  Commits on {selectedDay}
                </h4>
                <Badge variant="neutral">{dayCommits.length}</Badge>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-zinc-100 cursor-pointer"
                aria-label="Close day detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingDay ? (
              <p className="text-xs text-zinc-400">Loading commits for {selectedDay}...</p>
            ) : dayCommits.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No deduplicated authored commits recorded on {selectedDay} under current filters.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {dayCommits.map((c) => (
                  <div
                    key={c.sha}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111114] px-3 py-2 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {c.isPrivate ? (
                          <Lock className="h-3 w-3 shrink-0 text-violet-400" />
                        ) : (
                          <Globe className="h-3 w-3 shrink-0 text-emerald-400" />
                        )}
                        <span className="truncate text-xs font-medium text-zinc-100">
                          {c.messageHeadline || "(No commit message)"}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-500">
                        <span className="text-zinc-300">{c.repositoryFullName}</span>
                        <span>•</span>
                        <span>@{c.accountLogin}</span>
                        <span>•</span>
                        <span>{c.sha.slice(0, 7)}</span>
                        {c.branches.length > 0 && (
                          <span>• {c.branches.slice(0, 2).join(", ")}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                      {c.additions !== null && c.deletions !== null && (
                        <span>
                          <span className="text-emerald-400">+{c.additions}</span>{" "}
                          <span className="text-rose-400">-{c.deletions}</span>
                        </span>
                      )}
                      <Badge variant={c.isPrivate ? "private" : "public"}>
                        {c.isPrivate ? "Private" : "Public"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
