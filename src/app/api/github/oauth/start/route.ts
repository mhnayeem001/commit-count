import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUser, OAUTH_STATE_COOKIE } from "@/lib/auth";
import { signHmacPayload } from "@/lib/crypto";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login?next=/accounts", req.url));
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (
    !clientId ||
    !clientSecret ||
    clientId.includes("your_github") ||
    clientSecret.includes("your_github")
  ) {
    return NextResponse.redirect(
      new URL("/accounts?error=github_oauth_not_configured", req.url)
    );
  }

  const url = new URL(req.url);
  const includePrivate = url.searchParams.get("includePrivate") !== "false";
  const suggestedLogin = url.searchParams.get("login")?.trim() || undefined;
  const nonce = crypto.randomBytes(16).toString("hex");

  const state = signHmacPayload({
    userId: user.id,
    nonce,
    includePrivate,
    exp: Date.now() + 1000 * 60 * 10, // 10 min
  });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  const redirectUri = `${appUrl}/api/github/callback`;
  const scopes = includePrivate ? "read:user user:email repo" : "read:user user:email";

  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", scopes);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("allow_signup", "false");
  if (suggestedLogin) {
    authUrl.searchParams.set("login", suggestedLogin);
  }

  const isHttps =
    req.url.startsWith("https://") ||
    req.headers.get("x-forwarded-proto") === "https";

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 600,
  });
  return response;
}
