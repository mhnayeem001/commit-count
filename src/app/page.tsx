import Link from "next/link";
import {
  ArrowRight,
  GitBranch,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { TARGET_INITIAL_ACCOUNTS } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-violet-500 text-zinc-950">
              <GitBranch className="h-4 w-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-semibold tracking-tight">DEVVERSE</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="accent" size="sm">
                Open Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <div className="max-w-3xl">
          <Badge variant="private" className="mb-5">
            <Lock className="h-3 w-3" />
            Public + Private Repository Intelligence
          </Badge>

          <h1 className="text-4xl font-semibold tracking-tight text-zinc-100 sm:text-5xl lg:text-6xl">
            Every Commit. Every Account.{" "}
            <span className="bg-gradient-to-r from-emerald-400 to-violet-400 bg-clip-text text-transparent">
              Your Entire Coding Story.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-400">
            DEVVERSE consolidates your complete engineering footprint across multiple GitHub
            identities — combining authorized private repositories, public OSS work, multi-branch
            commit history, and official contribution calendars without double-counting or
            fabricated stats.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/accounts">
              <Button variant="accent" size="lg">
                Connect GitHub Accounts
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="secondary" size="lg">
                View Analytics Workspace
              </Button>
            </Link>
          </div>

          {/* Initial Target Identities Preview */}
          <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>Ready for multi-identity consolidation:</span>
            {TARGET_INITIAL_ACCOUNTS.map((handle) => (
              <span
                key={handle}
                className="rounded-full border border-white/10 bg-[#111114] px-2.5 py-1 font-mono text-zinc-300"
              >
                @{handle}
              </span>
            ))}
          </div>
        </div>

        {/* Architecture Pillars */}
        <div className="mt-20 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
            <Users className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-sm font-medium text-zinc-100">
              Independent OAuth Identities
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Authorize each GitHub account separately with least-privilege scopes and zero
              shared-email assumptions.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
            <Layers className="h-5 w-5 text-violet-400" />
            <h2 className="mt-3 text-sm font-medium text-zinc-100">
              True SHA Deduplication
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Distinguishes GitHub calendar counts, unique authored commits, total objects, and
              secondary Git author aliases.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-sm font-medium text-zinc-100">
              Server-Side Token Vault
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Tokens are AES-256-GCM encrypted in an isolated database schema with forced Row
              Level Security.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-5">
            <Sparkles className="h-5 w-5 text-amber-400" />
            <h2 className="mt-3 text-sm font-medium text-zinc-100">
              Yearly Wrapped & Insights
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Cinematic annual developer recaps with privacy-safe share cards that mask private
              repository names.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
