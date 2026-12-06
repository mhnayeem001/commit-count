"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import type { GitHubAccount, SyncRunRecord } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber, formatRelativeTime } from "@/lib/utils";

export default function SyncCenterPage() {
  const { user, refreshAnalytics } = useDevverse();
  const [accounts, setAccounts] = useState<GitHubAccount[]>([]);
  const [runs, setRuns] = useState<SyncRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSyncData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/sync", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as {
          accounts: GitHubAccount[];
          runs: SyncRunRecord[];
        };
        setAccounts(json.accounts);
        setRuns(json.runs);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSyncData();
  }, [loadSyncData]);

  const handleSync = async (mode: "initial" | "incremental", accountId?: string) => {
    setSyncingId(accountId ?? "all");
    setError(null);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, mode }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errJson.error || "Sync request failed.");
      }
      await loadSyncData();
      await refreshAnalytics();
    } finally {
      setSyncingId(null);
    }
  };

  const accountLoginMap = new Map(accounts.map((a) => [a.id, a.login]));

  return (
    <AppShell showFilters={false}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              Synchronization Engine & Audit Center
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Incremental syncs use `since` timestamps with a 24h overlap safety window. GitHub
              GraphQL & REST rate limits are monitored per identity.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={syncingId !== null || accounts.length === 0}
              onClick={() => handleSync("initial")}
            >
              <History className="h-3.5 w-3.5" />
              Full Historical Resync
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={syncingId !== null || accounts.length === 0}
              onClick={() => handleSync("incremental")}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingId === "all" ? "animate-spin" : ""}`}
              />
              Incremental Sync All
            </Button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            {error}
          </div>
        )}

        {/* Per-Account Status */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="font-mono text-sm">@{acc.login}</CardTitle>
                <Badge
                  variant={
                    acc.syncStatus === "completed"
                      ? "public"
                      : acc.syncStatus === "error"
                      ? "danger"
                      : acc.syncStatus === "partial"
                      ? "warning"
                      : "neutral"
                  }
                >
                  {acc.syncStatus}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="space-y-1 text-zinc-400">
                  <div className="flex justify-between">
                    <span>Last Sync:</span>
                    <span className="text-zinc-200">{formatRelativeTime(acc.lastSyncedAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>API Rate Remaining:</span>
                    <span className="font-mono text-zinc-200">
                      {acc.rateLimitRemaining !== null ? formatNumber(acc.rateLimitRemaining) : "N/A"}
                    </span>
                  </div>
                </div>
                {acc.lastSyncError && (
                  <p className="rounded bg-amber-500/10 p-2 text-[11px] text-amber-200">
                    {acc.lastSyncError}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    disabled={syncingId !== null}
                    onClick={() => handleSync("incremental", acc.id)}
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${syncingId === acc.id ? "animate-spin" : ""}`}
                    />
                    Incremental
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={syncingId !== null}
                    onClick={() => handleSync("initial", acc.id)}
                  >
                    Full
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Limitations Notice */}
        <Card className="border-white/[0.08] bg-zinc-950/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-zinc-300">
              API & Historical Availability Notes
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-zinc-400 space-y-1">
            <p>
              • GitHub REST/GraphQL tokens only return repositories your authenticated identity has
              read access to (and private repositories require the <code className="text-zinc-200">repo</code> scope).
            </p>
            <p>
              • Rebased or force-pushed branches that overwrite historical SHAs are no longer
              reachable via GitHub APIs; DEVVERSE preserves previously synced SHAs until re-synced.
            </p>
          </CardContent>
        </Card>

        {/* Sync Runs Log */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Sync Runs</CardTitle>
            <CardDescription>
              {loading ? "Loading sync history..." : `${runs.length} recorded synchronization runs`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <p className="text-xs text-zinc-500">No synchronization runs executed yet.</p>
            ) : (
              <div className="space-y-2">
                {runs.map((run) => (
                  <div
                    key={run.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-white/[0.06] bg-zinc-950/60 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {run.status === "completed" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : run.status === "failed" ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                        ) : run.status === "partial" ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-zinc-400" />
                        )}
                        <span className="font-mono font-medium text-zinc-100">
                          @{accountLoginMap.get(run.githubAccountId) ?? "account"}
                        </span>
                        <Badge variant="neutral">{run.mode}</Badge>
                        <span className="text-zinc-500">{formatRelativeTime(run.startedAt)}</span>
                      </div>
                      {run.errorMessage && (
                        <p className="text-[11px] text-red-300">{run.errorMessage}</p>
                      )}
                      {run.warnings.length > 0 && (
                        <p className="text-[11px] text-amber-300">{run.warnings[0]}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
                      <span>{run.reposScanned} repos</span>
                      <span>{run.commitsIngested} commits</span>
                      <span>{run.commitsDeduplicated} branch-dups collapsed</span>
                      <span>{run.apiRequestsMade} API calls</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
