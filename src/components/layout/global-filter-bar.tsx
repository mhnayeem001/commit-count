"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useDevverse } from "@/components/providers/filter-provider";
import type { VisibilityFilter } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function GlobalFilterBar() {
  const { filters, setFilters, resetFilters, analytics } = useDevverse();

  const availableYears = analytics?.availableYears ?? [2026, 2025, 2024, 2023];
  const accounts = analytics?.accounts ?? [];
  const languages = analytics?.availableLanguages ?? [];
  const branches = analytics?.availableBranches ?? [];
  const repositories = analytics?.repositories ?? [];

  const toggleAccount = (accountId: string) => {
    setFilters((prev) => {
      const exists = prev.accountIds.includes(accountId);
      const next = exists
        ? prev.accountIds.filter((id) => id !== accountId)
        : [...prev.accountIds, accountId];
      return { ...prev, accountIds: next };
    });
  };

  return (
    <div className="sticky top-14 z-20 border-b border-white/[0.08] bg-[#09090B]/85 px-4 py-2.5 backdrop-blur-md lg:px-6">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 pr-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Filters</span>
        </div>

        {/* Year */}
        <select
          aria-label="Filter by year"
          value={String(filters.year)}
          onChange={(e) => {
            const val = e.target.value;
            setFilters((prev) => ({
              ...prev,
              year: val === "all" ? "all" : Number(val),
            }));
          }}
          className="h-8 rounded-lg border border-white/10 bg-[#111114] px-2.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
        >
          <option value="all">All Years</option>
          {availableYears.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        {/* Visibility */}
        <div className="inline-flex rounded-lg border border-white/10 bg-[#111114] p-0.5">
          {(["all", "public", "private"] as VisibilityFilter[]).map((vis) => (
            <button
              key={vis}
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, visibility: vis }))}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer",
                filters.visibility === vis
                  ? vis === "private"
                    ? "bg-violet-500/20 text-violet-200"
                    : vis === "public"
                    ? "bg-emerald-500/20 text-emerald-200"
                    : "bg-zinc-800 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              {vis}
            </button>
          ))}
        </div>

        {/* Account Multi-select Chips */}
        {accounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {accounts.map((acc) => {
              const active =
                filters.accountIds.length === 0 ||
                filters.accountIds.includes(acc.account.id);
              return (
                <button
                  key={acc.account.id}
                  type="button"
                  onClick={() => toggleAccount(acc.account.id)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-all cursor-pointer",
                    active
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                      : "border-white/10 bg-[#111114] text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  @{acc.account.login}
                </button>
              );
            })}
          </div>
        )}

        {/* Repository */}
        {repositories.length > 0 && (
          <select
            aria-label="Filter by repository"
            value={filters.repositoryId ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                repositoryId: e.target.value || undefined,
              }))
            }
            className="h-8 max-w-[180px] rounded-lg border border-white/10 bg-[#111114] px-2.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Repositories</option>
            {repositories.map((r) => (
              <option key={r.repository.id} value={r.repository.id}>
                {r.repository.fullName} {r.repository.isPrivate ? "(Private)" : ""}
              </option>
            ))}
          </select>
        )}

        {/* Language */}
        {languages.length > 0 && (
          <select
            aria-label="Filter by language"
            value={filters.language ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                language: e.target.value || undefined,
              }))
            }
            className="h-8 rounded-lg border border-white/10 bg-[#111114] px-2.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Languages</option>
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        )}

        {/* Branch */}
        {branches.length > 0 && (
          <select
            aria-label="Filter by branch"
            value={filters.branch ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                branch: e.target.value || undefined,
              }))
            }
            className="h-8 max-w-[140px] rounded-lg border border-white/10 bg-[#111114] px-2.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Branches</option>
            {branches.slice(0, 40).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        )}

        {/* Date Range */}
        <div className="hidden xl:flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Date from"
            value={filters.dateFrom ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, dateFrom: e.target.value || undefined }))
            }
            className="h-8 rounded-lg border border-white/10 bg-[#111114] px-2 text-xs text-zinc-300 focus:border-emerald-500/60 focus:outline-none"
          />
          <span className="text-xs text-zinc-600">→</span>
          <input
            type="date"
            aria-label="Date to"
            value={filters.dateTo ?? ""}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, dateTo: e.target.value || undefined }))
            }
            className="h-8 rounded-lg border border-white/10 bg-[#111114] px-2 text-xs text-zinc-300 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        {/* Include Merge Commits */}
        <button
          type="button"
          onClick={() =>
            setFilters((prev) => ({ ...prev, includeMerges: !prev.includeMerges }))
          }
          className={cn(
            "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer",
            filters.includeMerges
              ? "border-white/10 bg-[#111114] text-zinc-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          )}
        >
          {filters.includeMerges ? "Merges: Included" : "Merges: Excluded"}
        </button>

        <Button
          variant="ghost"
          size="sm"
          onClick={resetFilters}
          className="ml-auto h-8 px-2.5 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      </div>
    </div>
  );
}
