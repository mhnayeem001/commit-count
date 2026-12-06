"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  GitBranch,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { TARGET_INITIAL_ACCOUNTS } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatNumber, formatRelativeTime } from "@/lib/utils";

function AccountsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const connectedBanner = searchParams.get("connected");
  const errorBanner = searchParams.get("error");

  const {
    analytics,
    loading,
    githubOAuthConfigured,
    refreshAnalytics,
    triggerSyncAll,
    syncing,
  } = useDevverse();

  const [includePrivateOAuth, setIncludePrivateOAuth] = useState(true);
  const [patValue, setPatValue] = useState("");
  const [patPrivate, setPatPrivate] = useState(true);
  const [connectingPat, setConnectingPat] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [targetHint, setTargetHint] = useState<string | null>(null);
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>({});
  const patInputRef = useRef<HTMLInputElement | null>(null);

  const promptTokenForHandle = (handle?: string) => {
    setTargetHint(
      handle
        ? `OAuth App is not configured in .env.local yet. Sign into github.com as @${handle}, generate a token (repo, read:user, user:email), and paste it below:`
        : "OAuth App is not configured in .env.local yet. Paste a GitHub Personal Access Token below or set GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET."
    );
    patInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => patInputRef.current?.focus(), 200);
  };

  const accountSummaries = analytics?.accounts ?? [];
  const anySyncing =
    syncing || accountSummaries.some((a) => a.account.syncStatus === "syncing");

  useEffect(() => {
    if (!anySyncing) return;
    const id = setInterval(() => {
      void refreshAnalytics();
    }, 3500);
    return () => clearInterval(id);
  }, [anySyncing, refreshAnalytics]);
  const connectedLogins = new Set(
    accountSummaries.map((a) => a.account.login.toLowerCase())
  );

  const handleToggleEnabled = async (accountId: string, nextEnabled: boolean) => {
    setActionError(null);
    const res = await fetch(`/api/github/accounts/${accountId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: nextEnabled }),
    });
    if (!res.ok) {
      setActionError("Failed to toggle account status.");
      return;
    }
    await refreshAnalytics();
  };

  const handleAddAlias = async (accountId: string, existingAliases: string[]) => {
    const draft = (aliasDrafts[accountId] || "").trim().toLowerCase();
    if (!draft) return;
    setActionError(null);
    const nextAliases = Array.from(new Set([...existingAliases, draft]));
    const res = await fetch(`/api/github/accounts/${accountId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customGitEmails: nextAliases }),
    });
    if (!res.ok) {
      setActionError("Enter a valid Git author email address.");
      return;
    }
    setAliasDrafts((prev) => ({ ...prev, [accountId]: "" }));
    await refreshAnalytics();
  };

  const handleRemoveAlias = async (
    accountId: string,
    existingAliases: string[],
    target: string
  ) => {
    const res = await fetch(`/api/github/accounts/${accountId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customGitEmails: existingAliases.filter((e) => e !== target),
      }),
    });
    if (res.ok) await refreshAnalytics();
  };

  const handleDisconnect = async (accountId: string, login: string) => {
    if (!confirm(`Disconnect @${login} and delete its stored data and tokens?`)) return;
    setActionError(null);
    const res = await fetch(`/api/github/accounts/${accountId}`, { method: "DELETE" });
    if (!res.ok) {
      setActionError(`Failed to disconnect @${login}.`);
      return;
    }
    await refreshAnalytics();
  };

  const handleConnectPat = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectingPat(true);
    setActionError(null);
    try {
      const res = await fetch("/api/github/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personalAccessToken: patValue,
          includePrivate: patPrivate,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(json.error || "Token verification failed.");
        return;
      }
      setPatValue("");
      await refreshAnalytics();
    } finally {
      setConnectingPat(false);
    }
  };

  // Monthly comparison series across connected accounts
  const monthlyComparisonData = (() => {
    if (accountSummaries.length === 0) return [];
    const months = accountSummaries[0].monthlySeries.map((m) => m.month);
    return months.map((month, idx) => {
      const row: Record<string, string | number> = { month: month.slice(2) };
      for (const acc of accountSummaries) {
        row[acc.account.login] = acc.monthlySeries[idx]?.commits ?? 0;
      }
      return row;
    });
  })();

  const ACCOUNT_COLORS = ["#10b981", "#8b5cf6", "#38bdf8", "#f59e0b"];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Multi-Account GitHub Connections
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Independently authorize each GitHub identity via OAuth. Enable or disable accounts
            anytime without deleting historical commit data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3 py-1.5 text-xs text-zinc-300">
            <Lock className="h-3.5 w-3.5 text-violet-400" />
            <span>Authorize Private Repos</span>
            <Switch
              checked={includePrivateOAuth}
              onCheckedChange={setIncludePrivateOAuth}
            />
          </label>
          {githubOAuthConfigured ? (
            <a href={`/api/github/oauth/start?includePrivate=${includePrivateOAuth}`}>
              <Button variant="accent" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Connect GitHub Account (OAuth)
              </Button>
            </a>
          ) : (
            <Button
              variant="accent"
              size="sm"
              onClick={() => promptTokenForHandle()}
            >
              <Plus className="h-3.5 w-3.5" />
              Connect GitHub Account (Token)
            </Button>
          )}
        </div>
      </div>

      {/* Banners */}
      {connectedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          Successfully connected <strong className="font-mono">@{connectedBanner}</strong>! Click
          Sync Now to pull repositories and commit history.
        </div>
      )}
      {(errorBanner || actionError) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              {actionError ||
                (errorBanner === "github_oauth_not_configured"
                  ? "GitHub OAuth App (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET) is not configured in .env.local yet. Use 'Connect via Token' / Direct Token Connection below, or configure a GitHub OAuth App."
                  : errorBanner)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              if (errorBanner) {
                router.replace("/accounts");
              }
            }}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Target Identities Checklist */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" />
            Primary GitHub Identities Checklist
          </CardTitle>
          <CardDescription>
            Connect each separate identity independently. If you are currently signed into another
            account on github.com, sign out or use an incognito window during OAuth so GitHub
            prompts for the target identity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {TARGET_INITIAL_ACCOUNTS.map((handle) => {
              const connected = accountSummaries.find(
                (a) => a.account.login.toLowerCase() === handle.toLowerCase()
              );
              return (
                <div
                  key={handle}
                  className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-zinc-950/70 p-3.5"
                >
                  <div>
                    <div className="font-mono text-sm font-medium text-zinc-100">@{handle}</div>
                    <div className="mt-1 text-[11px] text-zinc-400">
                      {connected
                        ? `${formatNumber(connected.uniqueCommits)} commits • ${connected.totalRepositories} repos`
                        : "Not connected yet"}
                    </div>
                  </div>
                  {connected ? (
                    <Badge variant="public">Connected</Badge>
                  ) : githubOAuthConfigured ? (
                    <a
                      href={`/api/github/oauth/start?includePrivate=${includePrivateOAuth}&login=${handle}`}
                    >
                      <Button variant="secondary" size="sm">
                        Connect
                      </Button>
                    </a>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => promptTokenForHandle(handle)}
                    >
                      Connect via Token
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Connected Account Cards & Per-Account Analytics */}
      {accountSummaries.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {accountSummaries.map((summary) => {
            const { account } = summary;
            return (
              <Card key={account.id} className={!account.isEnabled ? "opacity-65" : ""}>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {account.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={account.avatarUrl}
                        alt={account.login}
                        className="h-10 w-10 rounded-full border border-white/10"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800">
                        <GitBranch className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-zinc-100">
                          @{account.login}
                        </span>
                        <Badge variant={account.includePrivate ? "private" : "public"}>
                          {account.includePrivate ? "Public + Private" : "Public Only"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        {account.primaryEmail || "No public email"} • Last sync:{" "}
                        {formatRelativeTime(account.lastSyncedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Switch
                      checked={account.isEnabled}
                      onCheckedChange={(val) => handleToggleEnabled(account.id, val)}
                      aria-label={`Enable ${account.login}`}
                    />
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-4 gap-2 rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3 text-center">
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Commits</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
                        {formatNumber(summary.uniqueCommits)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Private</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-violet-300">
                        {formatNumber(summary.privateCommits)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Public</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-400">
                        {formatNumber(summary.publicCommits)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Share</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-200">
                        {summary.sharePercentage}%
                      </div>
                    </div>
                  </div>

                  {/* Custom Git Author Aliases */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-zinc-400">
                      Additional Git Author Email Aliases (for unlinked commit attribution)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {account.verifiedEmails.map((email) => (
                        <Badge key={email} variant="public">
                          {email} (verified)
                        </Badge>
                      ))}
                      {account.customGitEmails.map((alias) => (
                        <button
                          key={alias}
                          type="button"
                          onClick={() =>
                            handleRemoveAlias(account.id, account.customGitEmails, alias)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                          title="Click to remove alias"
                        >
                          {alias} ×
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Add secondary git email (e.g. work@company.com)"
                        value={aliasDrafts[account.id] ?? ""}
                        onChange={(e) =>
                          setAliasDrafts((prev) => ({
                            ...prev,
                            [account.id]: e.target.value,
                          }))
                        }
                        className="h-8 text-xs"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAddAlias(account.id, account.customGitEmails)}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={syncing || account.syncStatus === "syncing"}
                      onClick={() => triggerSyncAll(account.id)}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          syncing || account.syncStatus === "syncing" ? "animate-spin" : ""
                        }`}
                      />
                      {syncing || account.syncStatus === "syncing"
                        ? `Syncing @${account.login}...`
                        : `Sync @${account.login}`}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDisconnect(account.id, account.login)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Disconnect & Revoke
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Account Comparison Chart */}
      {accountSummaries.length > 0 && monthlyComparisonData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Monthly Account-by-Account Comparison</CardTitle>
            <CardDescription>
              Unique authored commits per month across each connected identity (
              {Array.from(connectedLogins).map((l) => `@${l}`).join(", ")}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyComparisonData} margin={{ top: 8, right: 8, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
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
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {accountSummaries.map((acc, idx) => (
                    <Bar
                      key={acc.account.id}
                      dataKey={acc.account.login}
                      name={`@${acc.account.login}`}
                      fill={ACCOUNT_COLORS[idx % ACCOUNT_COLORS.length]}
                      radius={[3, 3, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Optional Fine-Grained Token Connection (when OAuth App callback isn't set up yet) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <KeyRound className="h-4 w-4 text-zinc-400" />
            Direct Token Connection (Encrypted Server-Side Vault)
          </CardTitle>
          <CardDescription>
            {githubOAuthConfigured
              ? "GitHub OAuth is configured above. You can also connect an account using a scoped Personal Access Token stored encrypted in the server vault."
              : "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are not set in .env.local yet. Configure your GitHub OAuth App for one-click OAuth, or connect a real GitHub account directly using a Personal Access Token (never exposed to browser JS)."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {targetHint && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {targetHint}
            </div>
          )}
          <form onSubmit={handleConnectPat} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              ref={patInputRef}
              type="password"
              required
              placeholder="ghp_... or github_pat_..."
              value={patValue}
              onChange={(e) => setPatValue(e.target.value)}
              className="flex-1 font-mono text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <Switch checked={patPrivate} onCheckedChange={setPatPrivate} />
              <span>Include Private</span>
            </label>
            <Button type="submit" variant="secondary" size="sm" disabled={connectingPat || loading}>
              {connectingPat ? "Verifying..." : "Verify & Connect"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AccountsPage() {
  return (
    <AppShell showFilters={false}>
      <Suspense fallback={<div className="text-xs text-zinc-400">Loading accounts...</div>}>
        <AccountsContent />
      </Suspense>
    </AppShell>
  );
}
