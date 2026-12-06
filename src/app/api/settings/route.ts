import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getStore } from "@/lib/db";

const updateSettingsSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  timezone: z.string().min(1).max(64).optional(),
  privacyHidePrivateReposInShares: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const profile = await getStore().getProfile(user.id);
    return NextResponse.json({ profile });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load settings." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Validate timezone string
    if (parsed.data.timezone) {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: parsed.data.timezone });
      } catch {
        return NextResponse.json({ error: "Invalid IANA timezone." }, { status: 400 });
      }
    }

    const store = getStore();
    const profile = await store.upsertProfile(user.id, parsed.data);
    await store.invalidateAnalyticsCache(user.id);
    return NextResponse.json({ profile });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to update settings." }, { status: 500 });
  }
}
