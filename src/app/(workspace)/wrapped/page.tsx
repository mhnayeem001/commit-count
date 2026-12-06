"use client";

import React, { useCallback, useEffect, useState } from "react";
import { WrappedView } from "@/components/analytics/wrapped-view";
import { AppShell } from "@/components/layout/app-shell";
import { useDevverse } from "@/components/providers/filter-provider";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import type { WrappedData } from "@/lib/types";

export default function WrappedPage() {
  const { user, filters } = useDevverse();
  const [year, setYear] = useState<number>(new Date().getUTCFullYear());
  const [wrapped, setWrapped] = useState<WrappedData | null>(null);
  const [hidePrivateDefault, setHidePrivateDefault] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadWrapped = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/wrapped?year=${year}&timezone=${encodeURIComponent(filters.timezone || "UTC")}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          wrapped: WrappedData;
          privacyHidePrivateReposInShares: boolean;
        };
        setWrapped(json.wrapped);
        setHidePrivateDefault(json.privacyHidePrivateReposInShares);
      }
    } finally {
      setLoading(false);
    }
  }, [user, year, filters.timezone]);

  useEffect(() => {
    void loadWrapped();
  }, [loadWrapped]);

  return (
    <AppShell showFilters={false}>
      {loading || !wrapped ? (
        <DashboardSkeleton />
      ) : (
        <WrappedView
          wrapped={wrapped}
          year={year}
          onYearChange={setYear}
          defaultHidePrivate={hidePrivateDefault}
        />
      )}
    </AppShell>
  );
}
