"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { DashboardAnalyticsResponse, GlobalFilters } from "@/lib/types";

interface SessionUser {
  id: string;
  email: string | null;
  displayName: string | null;
}

interface FilterContextValue {
  user: SessionUser | null;
  storageMode: "local" | "supabase";
  githubOAuthConfigured: boolean;
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  resetFilters: () => void;
  analytics: DashboardAnalyticsResponse | null;
  loading: boolean;
  error: string | null;
  syncing: boolean;
  refreshAnalytics: () => Promise<void>;
  triggerSyncAll: (accountId?: string) => Promise<void>;
}

const DEFAULT_FILTERS: GlobalFilters = {
  year: new Date().getUTCFullYear(),
  accountIds: [],
  visibility: "all",
  includeMerges: true,
  timezone:
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC",
};

const FilterContext = createContext<FilterContextValue | null>(null);

export function buildAnalyticsQuery(filters: GlobalFilters): string {
  const params = new URLSearchParams();
  params.set("year", String(filters.year));
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.accountIds.length > 0) params.set("accounts", filters.accountIds.join(","));
  if (filters.repositoryId) params.set("repositoryId", filters.repositoryId);
  params.set("visibility", filters.visibility);
  if (filters.language) params.set("language", filters.language);
  if (filters.branch) params.set("branch", filters.branch);
  params.set("includeMerges", String(filters.includeMerges));
  params.set("timezone", filters.timezone || "UTC");
  return params.toString();
}

export function FilterProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [storageMode, setStorageMode] = useState<"local" | "supabase">("local");
  const [githubOAuthConfigured, setGithubOAuthConfigured] = useState(false);
  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_FILTERS);
  const [analytics, setAnalytics] = useState<DashboardAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadSessionAndAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionJson = (await sessionRes.json()) as {
        user: SessionUser | null;
        storageMode: "local" | "supabase";
        githubOAuthConfigured: boolean;
      };
      setUser(sessionJson.user);
      setStorageMode(sessionJson.storageMode);
      setGithubOAuthConfigured(sessionJson.githubOAuthConfigured);

      if (!sessionJson.user) {
        setAnalytics(null);
        setLoading(false);
        return;
      }

      const qs = buildAnalyticsQuery(filters);
      const res = await fetch(`/api/analytics?${qs}`, { cache: "no-store" });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Analytics error (${res.status})`);
      }
      const data = (await res.json()) as DashboardAnalyticsResponse;
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void loadSessionAndAnalytics();
  }, [loadSessionAndAnalytics]);

  const resetFilters = useCallback(() => {
    setFilters({
      ...DEFAULT_FILTERS,
      timezone:
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
          : "UTC",
    });
  }, []);

  const triggerSyncAll = useCallback(
    async (accountId?: string) => {
      setSyncing(true);
      setError(null);
      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId, mode: "manual" }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || "Sync failed");
        }
        await loadSessionAndAnalytics();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Synchronization failed");
      } finally {
        setSyncing(false);
      }
    },
    [loadSessionAndAnalytics]
  );

  return (
    <FilterContext.Provider
      value={{
        user,
        storageMode,
        githubOAuthConfigured,
        filters,
        setFilters,
        resetFilters,
        analytics,
        loading,
        error,
        syncing,
        refreshAnalytics: loadSessionAndAnalytics,
        triggerSyncAll,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
}

export function useDevverse() {
  const ctx = useContext(FilterContext);
  if (!ctx) {
    throw new Error("useDevverse must be used inside FilterProvider.");
  }
  return ctx;
}
