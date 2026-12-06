"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitFork,
  Globe,
  Lock,
  Search,
  Star,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { formatNumber, formatRelativeTime } from "@/lib/utils";

type SortKey = "commits" | "updated" | "name";

export default function RepositoriesPage() {
  const { analytics, loading } = useDevverse();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("commits");
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");

  const repos = useMemo(() => analytics?.repositories ?? [], [analytics]);

  const filteredRepos = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = repos.filter((r) => {
      if (!q) return true;
      return (
        r.repository.fullName.toLowerCase().includes(q) ||
        (r.repository.primaryLanguage ?? "").toLowerCase().includes(q) ||
        r.accountLogin.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "commits") return b.commitsInPeriod - a.commitsInPeriod;
      if (sortBy === "name") return a.repository.fullName.localeCompare(b.repository.fullName);
      return (b.latestCommitAt ?? "").localeCompare(a.latestCommitAt ?? "");
    });
  }, [repos, search, sortBy]);

  const mostActive = repos[0] ?? null;
  const leastActive =
    repos.length > 0 ? repos[repos.length - 1] : null;

  const repoA = repos.find((r) => r.repository.id === compareA) ?? repos[0];
  const repoB = repos.find((r) => r.repository.id === compareB) ?? repos[1];

  return (
    <AppShell>
      {loading ? (
        <DashboardSkeleton />
      ) : !analytics || repos.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No Repositories Found"
          description="Connect your GitHub accounts and sync repositories, or broaden your active visibility/language filters."
          actionLabel="Go to Accounts"
          actionHref="/accounts"
        />
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              Repository Intelligence Explorer
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Private repository names and metadata are strictly scoped to your authenticated session and never exposed publicly.
            </p>
          </div>

          {/* Most & Least Active Highlights */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Most Active Repository</CardDescription>
                <CardTitle className="flex items-center justify-between font-mono text-sm">
                  <span className="truncate">{mostActive?.repository.fullName ?? "—"}</span>
                  {mostActive && (
                    <Badge variant={mostActive.repository.isPrivate ? "private" : "public"}>
                      {mostActive.repository.isPrivate ? "Private" : "Public"}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-zinc-400">
                {mostActive
                  ? `${formatNumber(mostActive.commitsInPeriod)} commits • ${mostActive.repository.primaryLanguage ?? "Mixed"} • @${mostActive.accountLogin}`
                  : "Data unavailable"}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Least Active Repository</CardDescription>
                <CardTitle className="flex items-center justify-between font-mono text-sm">
                  <span className="truncate">{leastActive?.repository.fullName ?? "—"}</span>
                  {leastActive && (
                    <Badge variant={leastActive.repository.isPrivate ? "private" : "public"}>
                      {leastActive.repository.isPrivate ? "Private" : "Public"}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-zinc-400">
                {leastActive
                  ? `${formatNumber(leastActive.commitsInPeriod)} commits • Last activity: ${formatRelativeTime(leastActive.latestCommitAt)}`
                  : "Data unavailable"}
              </CardContent>
            </Card>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <Input
                placeholder="Search by repository, owner, or language..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <ArrowUpDown className="h-3.5 w-3.5 text-zinc-500" />
              <span className="text-zinc-400">Sort:</span>
              {(["commits", "updated", "name"] as SortKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={`rounded-md px-2.5 py-1 capitalize cursor-pointer ${
                    sortBy === key
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          {/* Repository Table */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] bg-zinc-950/60 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Repository</th>
                    <th className="px-4 py-3 font-medium">Account</th>
                    <th className="px-4 py-3 font-medium">Visibility</th>
                    <th className="px-4 py-3 font-medium">Language</th>
                    <th className="px-4 py-3 font-medium text-right">Commits</th>
                    <th className="px-4 py-3 font-medium text-right">Contributors</th>
                    <th className="px-4 py-3 font-medium">Branches</th>
                    <th className="px-4 py-3 font-medium">Latest Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredRepos.map((item) => {
                    const r = item.repository;
                    return (
                      <tr key={r.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {r.isPrivate ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                            ) : (
                              <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            )}
                            <span className="font-mono font-medium text-zinc-100">
                              {r.fullName}
                            </span>
                            {!r.isPrivate && r.htmlUrl && (
                              <a
                                href={r.htmlUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-zinc-500 hover:text-zinc-200"
                                aria-label={`Open ${r.fullName}`}
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-3 text-[11px] text-zinc-500">
                            <span>Created {r.repoCreatedAt?.slice(0, 10) ?? "—"}</span>
                            {!r.isPrivate && (
                              <>
                                <span className="inline-flex items-center gap-1">
                                  <Star className="h-3 w-3" /> {r.starsCount}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <GitFork className="h-3 w-3" /> {r.forksCount}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">
                          @{item.accountLogin}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={r.isPrivate ? "private" : "public"}>
                            {r.visibility}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-zinc-300">
                          {r.primaryLanguage ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-zinc-100">
                          {formatNumber(item.commitsInPeriod)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-400">
                          {r.contributorsCount !== null ? r.contributorsCount : "N/A"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                            <GitBranch className="h-3 w-3" />
                            {r.defaultBranch}
                            {r.branches.length > 1 && ` (+${r.branches.length - 1})`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-zinc-400">
                          {formatRelativeTime(item.latestCommitAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Side-by-Side Repository Comparison */}
          {repos.length >= 2 && repoA && repoB && (
            <Card>
              <CardHeader>
                <CardTitle>Repository Side-by-Side Comparison</CardTitle>
                <CardDescription>
                  Compare commit activity, diff volume, and branch surface across two repositories.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    aria-label="Compare repository A"
                    value={repoA.repository.id}
                    onChange={(e) => setCompareA(e.target.value)}
                    className="h-9 rounded-lg border border-white/10 bg-zinc-950 px-3 text-xs text-zinc-200"
                  >
                    {repos.map((r) => (
                      <option key={r.repository.id} value={r.repository.id}>
                        {r.repository.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Compare repository B"
                    value={repoB.repository.id}
                    onChange={(e) => setCompareB(e.target.value)}
                    className="h-9 rounded-lg border border-white/10 bg-zinc-950 px-3 text-xs text-zinc-200"
                  >
                    {repos.map((r) => (
                      <option key={r.repository.id} value={r.repository.id}>
                        {r.repository.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4 rounded-xl border border-white/[0.06] bg-zinc-950/60 p-4 text-xs">
                  {[repoA, repoB].map((item) => (
                    <div key={item.repository.id} className="space-y-2">
                      <div className="font-mono font-semibold text-zinc-100">
                        {item.repository.fullName}
                      </div>
                      <div className="text-zinc-400">
                        Commits: <strong className="text-zinc-100">{formatNumber(item.commitsInPeriod)}</strong>
                      </div>
                      <div className="text-zinc-400">
                        Diff: <span className="text-emerald-400">+{formatNumber(item.additions)}</span>{" "}
                        <span className="text-rose-400">-{formatNumber(item.deletions)}</span>
                      </div>
                      <div className="text-zinc-400">
                        Branches: <span className="text-zinc-200">{item.repository.branches.length}</span>
                      </div>
                      <div className="text-zinc-400">
                        Language: <span className="text-zinc-200">{item.repository.primaryLanguage ?? "Mixed"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
