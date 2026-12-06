"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useDevverse } from "@/components/providers/filter-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GlobalFilterBar } from "./global-filter-bar";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/accounts", label: "GitHub Accounts", icon: Users },
  { href: "/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/insights", label: "Intelligence", icon: Activity },
  { href: "/wrapped", label: "Yearly Wrapped", icon: Sparkles },
  { href: "/sync", label: "Sync Center", icon: RefreshCw },
  { href: "/settings", label: "Settings & Privacy", icon: Settings },
];

export function AppShell({
  children,
  showFilters = true,
}: {
  children: React.ReactNode;
  showFilters?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, syncing, triggerSyncAll, analytics, loading } = useDevverse();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  };

  const connectedCount = analytics?.executive.connectedAccountsCount ?? 0;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center gap-2.5 border-b border-white/[0.08] px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-violet-500 text-zinc-950 shadow-sm">
              <GitBranch className="h-4 w-4 stroke-[2.4]" />
            </div>
            <div className="leading-none">
              <span className="text-sm font-semibold tracking-tight text-zinc-100">
                DEVVERSE
              </span>
              <span className="block text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                Intelligence
              </span>
            </div>
          </Link>
        </div>

        <nav className="space-y-1 px-2.5 py-4">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-white/[0.08] text-zinc-100"
                    : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      active ? "text-emerald-400" : "text-zinc-500"
                    )}
                  />
                  {item.label}
                </span>
                {item.href === "/accounts" && connectedCount > 0 && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    {connectedCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/[0.08] p-3 space-y-2.5">
        {user ? (
          <>
            <div className="rounded-lg border border-white/[0.06] bg-zinc-900/60 px-3 py-2">
              <p className="truncate text-xs font-medium text-zinc-200">
                {user.displayName || user.email}
              </p>
              <p className="truncate text-[11px] text-zinc-500">{user.email}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-zinc-400"
              onClick={handleSignOut}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          </>
        ) : (
          <Link href="/login">
            <Button variant="accent" size="sm" className="w-full">
              Sign in to Workspace
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-white/[0.08] bg-[#0B0B0E] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-white/10 bg-[#0B0B0E]">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 rounded-md p-1 text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#09090B]/90 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-zinc-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs text-zinc-400">
              <span className="font-mono text-zinc-500">DEVVERSE / </span>
              <span className="font-medium text-zinc-200 capitalize">
                {pathname.replace("/", "") || "overview"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => triggerSyncAll()}
                disabled={syncing || loading}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
                {syncing ? "Syncing..." : "Sync Accounts"}
              </Button>
            )}
          </div>
        </header>

        {showFilters && user && <GlobalFilterBar />}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-6">
          {!loading && !user ? (
            <div className="mx-auto max-w-md rounded-xl border border-white/10 bg-[#111114] p-6 text-center">
              <h2 className="text-base font-semibold text-zinc-100">
                Authentication Required
              </h2>
              <p className="mt-1.5 text-xs text-zinc-400">
                Sign in to access your private and public multi-account GitHub intelligence workspace.
              </p>
              <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="mt-4 inline-block">
                <Button variant="accent" size="sm">
                  Continue to Sign In
                </Button>
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
