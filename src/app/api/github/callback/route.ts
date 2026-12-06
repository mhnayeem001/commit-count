import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedUser, OAUTH_STATE_COOKIE } from "@/lib/auth";
import { encryptToken, verifyHmacPayload } from "@/lib/crypto";
import { getStore } from "@/lib/db";
import { GitHubClient } from "@/lib/github/client";
import { reclassifyUserCommits } from "@/lib/github/sync";

interface OAuthStatePayload {
  userId: string;
  nonce: string;
  includePrivate: boolean;
  exp: number;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    return NextResponse.redirect(
      new URL(`/accounts?error=${encodeURIComponent(errorParam)}`, req.url)
    );
  }

  if (!code || !stateParam) {
    return NextResponse.redirect(new URL("/accounts?error=missing_oauth_params", req.url));
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login?next=/accounts", req.url));
  }

  const cookieStore = await cookies();
  const storedNonce = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  const parsedState = verifyHmacPayload<OAuthStatePayload>(stateParam);

  if (
    !parsedState ||
    !storedNonce ||
    parsedState.nonce !== storedNonce ||
    parsedState.userId !== user.id ||
    parsedState.exp < Date.now()
  ) {
    return NextResponse.redirect(new URL("/accounts?error=invalid_oauth_state", req.url));
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL("/accounts?error=github_oauth_not_configured", req.url)
    );
  }

  try {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || url.origin).replace(/\/$/, "");
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${appUrl}/api/github/callback`,
      }),
    });

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      token_type?: string;
      scope?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      const msg = tokenJson.error_description || tokenJson.error || "token_exchange_failed";
      return NextResponse.redirect(
        new URL(`/accounts?error=${encodeURIComponent(msg)}`, req.url)
      );
    }

    const ghClient = new GitHubClient(tokenJson.access_token);
    const { profile, scopes } = await ghClient.getAuthenticatedUser();
    const verifiedEmails = await ghClient.getVerifiedEmails();
    const resolvedScopes =
      scopes.length > 0
        ? scopes
        : (tokenJson.scope ?? "")
            .split(/[,\s]+/)
            .map((s) => s.trim())
            .filter(Boolean);

    const store = getStore();
    const account = await store.upsertGitHubAccount({
      userId: user.id,
      githubUserId: profile.id,
      login: profile.login,
      displayName: profile.name,
      avatarUrl: profile.avatar_url,
      primaryEmail: profile.email ?? verifiedEmails[0] ?? null,
      verifiedEmails,
      scopes: resolvedScopes,
      includePrivate: parsedState.includePrivate,
      accountCreatedAt: profile.created_at,
    });

    await store.saveEncryptedToken({
      githubAccountId: account.id,
      userId: user.id,
      encryptedAccessToken: encryptToken(tokenJson.access_token),
      encryptedRefreshToken: tokenJson.refresh_token
        ? encryptToken(tokenJson.refresh_token)
        : null,
      tokenType: tokenJson.token_type ?? "bearer",
      expiresAt: tokenJson.expires_in
        ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
        : null,
      keyVersion: 1,
    });

    await reclassifyUserCommits(user.id);
    await store.invalidateAnalyticsCache(user.id);

    const response = NextResponse.redirect(
      new URL(`/accounts?connected=${encodeURIComponent(profile.login)}`, req.url)
    );
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "oauth_callback_error";
    return NextResponse.redirect(
      new URL(`/accounts?error=${encodeURIComponent(message)}`, req.url)
    );
  }
}
