import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { syncGitHubAccount } from "@/lib/github/sync";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const syncRequestSchema = z.object({
  accountId: z.string().optional(),
  mode: z.enum(["initial", "incremental", "manual"]).default("manual"),
});

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const store = getStore();
    const [accounts, runs] = await Promise.all([
      store.listGitHubAccounts(user.id),
      store.listSyncRuns(user.id, 40),
    ]);
    return NextResponse.json({ accounts, runs });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load sync status." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const rl = checkRateLimit(`sync:${user.id}`, 8, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Sync rate limit reached. Wait a minute before retrying." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = syncRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid sync request." }, { status: 400 });
    }

    const store = getStore();
    const accounts = await store.listGitHubAccounts(user.id);
    const targets = parsed.data.accountId
      ? accounts.filter((a) => a.id === parsed.data.accountId)
      : accounts.filter((a) => a.isEnabled);

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "No enabled GitHub accounts found to synchronize." },
        { status: 400 }
      );
    }

    const results = [];
    for (const acc of targets) {
      const effectiveMode =
        parsed.data.mode === "manual"
          ? acc.lastSyncedAt
            ? "incremental"
            : "initial"
          : parsed.data.mode;
      const run = await syncGitHubAccount({
        userId: user.id,
        accountId: acc.id,
        mode: effectiveMode,
      });
      results.push(run);
    }

    return NextResponse.json({ runs: results });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const msg = err instanceof Error ? err.message : "Synchronization failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
