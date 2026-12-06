"use client";

import React, { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardAnalyticsResponse } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Granularity = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";

export function ActivityTimelineChart({ data }: { data: DashboardAnalyticsResponse }) {
  const [granularity, setGranularity] = useState<Granularity>("monthly");

  const chartData =
    granularity === "daily"
      ? data.dailyTimeline.slice(-90).map((d) => ({
          label: d.label,
          publicCommits: d.publicCommits,
          privateCommits: d.privateCommits,
          totalCommits: d.totalCommits,
        }))
      : granularity === "weekly"
      ? data.weeklyTimeline.map((w) => ({
          label: w.label,
          publicCommits: w.publicCommits,
          privateCommits: w.privateCommits,
          totalCommits: w.totalCommits,
        }))
      : granularity === "monthly"
      ? data.monthlyTimeline.map((m) => ({
          label: m.label,
          publicCommits: m.publicCommits,
          privateCommits: m.privateCommits,
          totalCommits: m.totalCommits,
        }))
      : granularity === "quarterly"
      ? data.quarterlyTimeline.map((q) => ({
          label: q.label,
          publicCommits: q.publicCommits,
          privateCommits: q.privateCommits,
          totalCommits: q.totalCommits,
        }))
      : data.yearlyComparison.map((y) => ({
          label: String(y.year),
          publicCommits: y.publicCommits,
          privateCommits: y.privateCommits,
          totalCommits: y.totalCommits,
        }));

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Activity Timeline & Visibility Split</CardTitle>
          <CardDescription>
            Stacked public (emerald) and private (violet) deduplicated commits over time.
          </CardDescription>
        </div>

        <div className="inline-flex rounded-lg border border-white/10 bg-zinc-950 p-0.5">
          {(["daily", "weekly", "monthly", "quarterly", "yearly"] as Granularity[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGranularity(g)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer",
                granularity === g
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {g === "yearly" ? "YoY" : g}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {granularity === "daily" ? (
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="privGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pubGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="label" tick={{ fill: "#71717a", fontSize: 11 }} minTickGap={24} />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="privateCommits"
                  name="Private"
                  stackId="1"
                  stroke="#8b5cf6"
                  fill="url(#privGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="publicCommits"
                  name="Public"
                  stackId="1"
                  stroke="#10b981"
                  fill="url(#pubGrad)"
                />
              </AreaChart>
            ) : (
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="label" tick={{ fill: "#71717a", fontSize: 11 }} />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="privateCommits"
                  name="Private"
                  stackId="a"
                  fill="#8b5cf6"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="publicCommits"
                  name="Public"
                  stackId="a"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

export function CadenceCharts({ data }: { data: DashboardAnalyticsResponse }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Working-Hour Distribution</CardTitle>
          <CardDescription>
            Commit timestamps grouped by hour of day ({data.filters.timezone}).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.hourlyDistribution}
                margin={{ top: 6, right: 8, left: -22, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  interval={2}
                />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="privateCommits" name="Private" stackId="h" fill="#8b5cf6" />
                <Bar
                  dataKey="publicCommits"
                  name="Public"
                  stackId="h"
                  fill="#10b981"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Weekday vs Weekend Cadence</CardTitle>
          <CardDescription>
            Weekday: {data.productivity.weekdayCommits.toLocaleString()} commits • Weekend:{" "}
            {data.productivity.weekendCommits.toLocaleString()} commits
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.weekdayDistribution}
                margin={{ top: 6, right: 8, left: -22, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="weekday"
                  tickFormatter={(v: string) => v.slice(0, 3)}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="privateCommits" name="Private" stackId="w" fill="#8b5cf6" />
                <Bar
                  dataKey="publicCommits"
                  name="Public"
                  stackId="w"
                  fill="#10b981"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
