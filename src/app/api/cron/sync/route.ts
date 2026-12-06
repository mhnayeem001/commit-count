import { NextResponse } from "next/server";
import { getStore, resolveStorageMode } from "@/lib/db";
import { syncGitHubAccount } from "@/lib/github/sync";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }

  if (resolveStorageMode() !== "supabase") {
    return NextResponse.json({
      ok: true,
      note: "Scheduled cron sync is active when DEVVERSE_STORAGE_MODE=supabase.",
    });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: accounts, error } = await admin
      .from("github_accounts")
      .select("id, user_id")
      .eq("is_enabled", true);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const runs = [];
    const store = getStore();
    for (const acc of accounts ?? []) {
      const existing = await store.getGitHubAccount(String(acc.user_id), String(acc.id));
      if (!existing) continue;
      const run = await syncGitHubAccount({
        userId: String(acc.user_id),
        accountId: String(acc.id),
        mode: "scheduled",
      });
      runs.push({ accountId: acc.id, status: run.status });
    }

    return NextResponse.json({ ok: true, syncedCount: runs.length, runs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron sync error" },
      { status: 500 }
    );
  }
}
