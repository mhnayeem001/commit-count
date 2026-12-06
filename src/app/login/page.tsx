"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GitBranch, Lock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";

  const [storageMode, setStorageMode] = useState<"local" | "supabase">("local");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d: { user: unknown; storageMode: "local" | "supabase" }) => {
        setStorageMode(d.storageMode);
        if (d.user) {
          router.replace(nextPath);
        }
      })
      .catch(() => undefined);
  }, [nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: storageMode === "supabase" ? mode : "local",
          email,
          password: storageMode === "supabase" ? password : password || undefined,
          displayName: displayName || undefined,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        requiresEmailConfirmation?: boolean;
      };
      if (!res.ok) {
        setError(json.error || "Authentication failed.");
        return;
      }
      if (json.requiresEmailConfirmation) {
        setMessage("Check your inbox to confirm your Supabase email, then sign in.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090B] px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-violet-500 text-zinc-950">
              <GitBranch className="h-4 w-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              DEVVERSE
            </span>
          </Link>
          <Badge variant={storageMode === "supabase" ? "public" : "neutral"}>
            {storageMode === "supabase" ? "Supabase Auth" : "Encrypted Local Workspace"}
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {storageMode === "supabase"
                ? mode === "signin"
                  ? "Sign in to DEVVERSE"
                  : "Create DEVVERSE Account"
                : "Open Your DEVVERSE Workspace"}
            </CardTitle>
            <CardDescription>
              {storageMode === "supabase"
                ? "Your GitHub OAuth credentials and private repository metrics are isolated via Supabase Row Level Security."
                : "Running in local encrypted storage mode. Sign in with your workspace email to connect real GitHub accounts via OAuth or token."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {storageMode === "supabase" && (
                <div className="grid grid-cols-2 rounded-lg border border-white/10 bg-zinc-950 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("signin")}
                    className={`rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                      mode === "signin" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("signup")}
                    className={`rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                      mode === "signup" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300" htmlFor="email">
                  Workspace Email
                </label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {(storageMode === "supabase" || mode === "signup") && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300" htmlFor="password">
                    Password
                  </label>
                  <Input
                    id="password"
                    type="password"
                    required={storageMode === "supabase"}
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300" htmlFor="displayName">
                  Display Name (optional)
                </label>
                <Input
                  id="displayName"
                  type="text"
                  placeholder="Mahadi Nayeem"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </div>
              )}
              {message && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {message}
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                className="w-full"
                disabled={loading}
              >
                <Lock className="h-3.5 w-3.5" />
                {loading
                  ? "Authenticating..."
                  : storageMode === "supabase" && mode === "signup"
                  ? "Create Secure Account"
                  : "Continue to Workspace"}
              </Button>
            </form>

            <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                GitHub OAuth tokens are never stored in localStorage or sent to browser JavaScript.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#09090B]" />}>
      <LoginForm />
    </Suspense>
  );
}
