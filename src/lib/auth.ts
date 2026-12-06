import { cookies } from "next/headers";
import { resolveStorageMode, getStore } from "@/lib/db";
import { signHmacPayload, verifyHmacPayload } from "@/lib/crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const LOCAL_SESSION_COOKIE = "devverse_session";
export const OAUTH_STATE_COOKIE = "devverse_github_oauth_state";

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  displayName: string | null;
}

interface LocalSessionPayload {
  userId: string;
  email: string;
  displayName: string;
  exp: number;
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  if (resolveStorageMode() === "supabase") {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) return null;
      return {
        id: user.id,
        email: user.email ?? null,
        displayName:
          (user.user_metadata?.full_name as string | undefined) ??
          (user.user_metadata?.name as string | undefined) ??
          user.email?.split("@")[0] ??
          null,
      };
    } catch {
      return null;
    }
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  if (!raw) return null;

  const payload = verifyHmacPayload<LocalSessionPayload>(raw);
  if (!payload || payload.exp < Date.now()) {
    return null;
  }

  return {
    id: payload.userId,
    email: payload.email,
    displayName: payload.displayName,
  };
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  const store = getStore();
  const profile = await store.getProfile(user.id);
  if (!profile) {
    await store.upsertProfile(user.id, {
      email: user.email,
      displayName: user.displayName,
    });
  }
  return user;
}

export function createLocalSessionCookieValue(input: {
  userId: string;
  email: string;
  displayName: string;
}): string {
  const payload: LocalSessionPayload = {
    userId: input.userId,
    email: input.email,
    displayName: input.displayName,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  return signHmacPayload(payload);
}
