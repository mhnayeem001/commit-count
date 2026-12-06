"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Globe, Lock, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Dhaka",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
];

export default function SettingsPage() {
  const { user, storageMode, setFilters, refreshAnalytics } = useDevverse();
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [hidePrivateShares, setHidePrivateShares] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then(
        (d: {
          profile?: {
            displayName?: string | null;
            timezone?: string;
            privacyHidePrivateReposInShares?: boolean;
          };
        }) => {
          if (d.profile) {
            setDisplayName(d.profile.displayName ?? "");
            setTimezone(d.profile.timezone ?? "UTC");
            setHidePrivateShares(d.profile.privacyHidePrivateReposInShares ?? true);
          }
        }
      )
      .catch(() => undefined);
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim() || undefined,
          timezone,
          privacyHidePrivateReposInShares: hidePrivateShares,
        }),
      });
      if (res.ok) {
        setFilters((prev) => ({ ...prev, timezone }));
        setSavedBanner(true);
        await refreshAnalytics();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell showFilters={false}>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Settings & Privacy Controls
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Configure timezone boundaries for streak/heatmap calculations and enforce share-card
            redaction rules.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-emerald-400" />
              Profile & Timezone Preferences
            </CardTitle>
            <CardDescription>
              All commit timestamps are normalized from UTC into your chosen IANA timezone before
              computing daily heatmaps, streaks, and working-hour charts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300" htmlFor="settings-name">
                  Display Name
                </label>
                <Input
                  id="settings-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Mahadi Nayeem"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300" htmlFor="settings-tz">
                  Analytics Timezone
                </label>
                <select
                  id="settings-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="h-9 w-full rounded-lg border border-white/10 bg-[#09090B] px-3 text-sm text-zinc-100"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-zinc-950/60 p-3.5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                    <Lock className="h-3.5 w-3.5 text-violet-400" />
                    Mask private repository names in Wrapped share cards
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Prevents private company/client repository names from appearing in exported PNG
                    cards.
                  </p>
                </div>
                <Switch checked={hidePrivateShares} onCheckedChange={setHidePrivateShares} />
              </div>

              {savedBanner && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Settings saved and analytics cache refreshed.
                </div>
              )}

              <Button type="submit" variant="accent" size="sm" disabled={saving}>
                {saving ? "Saving..." : "Save Settings"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Security Posture Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-zinc-400">
            <p>
              • Active Storage Mode: <strong className="text-zinc-200 uppercase">{storageMode}</strong>
            </p>
            <p>
              • GitHub OAuth Tokens: Encrypted at rest with AES-256-GCM inside{" "}
              <code className="text-zinc-200">private_tokens.github_oauth_tokens</code> (server-only,
              never returned to browser).
            </p>
            <p>
              • Row Level Security: Enforced and forced across all tenant-scoped Supabase tables
              using <code className="text-zinc-200">(select auth.uid()) = user_id</code>.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
