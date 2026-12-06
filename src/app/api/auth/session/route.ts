import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createLocalSessionCookieValue,
  getAuthenticatedUser,
  LOCAL_SESSION_COOKIE,
} from "@/lib/auth";
import { getStore, resolveStorageMode } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const authSchema = z.object({
  mode: z.enum(["signin", "signup", "local"]).default("local"),
  email: z.string().email().max(255),
  password: z.string().min(6).max(128).optional(),
  displayName: z.string().min(1).max(100).optional(),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  return NextResponse.json({
    user,
    storageMode: resolveStorageMode(),
    githubOAuthConfigured: Boolean(
      process.env.GITHUB_CLIENT_ID &&
        process.env.GITHUB_CLIENT_SECRET &&
        !process.env.GITHUB_CLIENT_ID.includes("your_github")
    ),
  });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") ?? "local";
  const rl = checkRateLimit(`auth:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many authentication attempts." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = authSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { mode, email, password, displayName } = parsed.data;
  const storageMode = resolveStorageMode();

  if (storageMode === "supabase") {
    if (!password) {
      return NextResponse.json({ error: "Password is required." }, { status: 400 });
    }
    const supabase = await createSupabaseServerClient();
    const res =
      mode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { full_name: displayName ?? email.split("@")[0] } },
          })
        : await supabase.auth.signInWithPassword({ email, password });

    if (res.error) {
      return NextResponse.json({ error: res.error.message }, { status: 401 });
    }
    if (res.data.user) {
      await getStore().upsertProfile(res.data.user.id, {
        email: res.data.user.email ?? email,
        displayName: displayName ?? email.split("@")[0],
      });
    }
    return NextResponse.json({
      user: res.data.user
        ? {
            id: res.data.user.id,
            email: res.data.user.email,
            displayName: displayName ?? email.split("@")[0],
          }
        : null,
      requiresEmailConfirmation: mode === "signup" && !res.data.session,
    });
  }

  // Local encrypted storage mode: deterministic UUID per normalized email
  const hash = crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  const userId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  const resolvedName = displayName?.trim() || email.split("@")[0];

  await getStore().upsertProfile(userId, {
    email: email.trim().toLowerCase(),
    displayName: resolvedName,
  });

  const cookieVal = createLocalSessionCookieValue({
    userId,
    email: email.trim().toLowerCase(),
    displayName: resolvedName,
  });

  const isHttps =
    req.url.startsWith("https://") ||
    req.headers.get("x-forwarded-proto") === "https";

  const response = NextResponse.json({
    user: { id: userId, email: email.trim().toLowerCase(), displayName: resolvedName },
  });
  response.cookies.set(LOCAL_SESSION_COOKIE, cookieVal, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

export async function DELETE() {
  if (resolveStorageMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(LOCAL_SESSION_COOKIE);
  return response;
}
