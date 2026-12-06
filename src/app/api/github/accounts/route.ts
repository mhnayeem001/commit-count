import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth";
import { encryptToken } from "@/lib/crypto";
import { getStore } from "@/lib/db";
import { GitHubClient } from "@/lib/github/client";
import { reclassifyUserCommits } from "@/lib/github/sync";
import { checkRateLimit } from "@/lib/rate-limit";

const connectTokenSchema = z.object({
  personalAccessToken: z.string().min(20).max(300),
  includePrivate: z.boolean().default(true),
});

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const accounts = await getStore().listGitHubAccounts(user.id);
    return NextResponse.json({ accounts });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load accounts." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const rl = checkRateLimit(`connect-pat:${user.id}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    }

    const body = await req.json();
    const parsed = connectTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid token payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const client = new GitHubClient(parsed.data.personalAccessToken.trim());
    const { profile, scopes } = await client.getAuthenticatedUser();
    const verifiedEmails = await client.getVerifiedEmails();

    const store = getStore();
    const account = await store.upsertGitHubAccount({
      userId: user.id,
      githubUserId: profile.id,
      login: profile.login,
      displayName: profile.name,
      avatarUrl: profile.avatar_url,
      primaryEmail: profile.email ?? verifiedEmails[0] ?? null,
      verifiedEmails,
      scopes,
      includePrivate: parsed.data.includePrivate,
      accountCreatedAt: profile.created_at,
    });

    await store.saveEncryptedToken({
      githubAccountId: account.id,
      userId: user.id,
      encryptedAccessToken: encryptToken(parsed.data.personalAccessToken.trim()),
      encryptedRefreshToken: null,
      tokenType: "bearer",
      expiresAt: null,
      keyVersion: 1,
    });

    await reclassifyUserCommits(user.id);
    await store.invalidateAnalyticsCache(user.id);
    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const msg = err instanceof Error ? err.message : "Failed to verify GitHub credentials.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
