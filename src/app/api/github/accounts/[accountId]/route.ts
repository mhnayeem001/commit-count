import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { getStore } from "@/lib/db";
import { reclassifyUserCommits } from "@/lib/github/sync";

const patchAccountSchema = z.object({
  isEnabled: z.boolean().optional(),
  includePrivate: z.boolean().optional(),
  customGitEmails: z.array(z.string().email()).max(20).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser();
    const { accountId } = await context.params;
    const body = await req.json();
    const parsed = patchAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const store = getStore();
    const existing = await store.getGitHubAccount(user.id, accountId);
    if (!existing) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const updated = await store.updateGitHubAccount(user.id, accountId, {
      ...parsed.data,
      customGitEmails: parsed.data.customGitEmails?.map((e) => e.trim().toLowerCase()),
    });
    if (parsed.data.customGitEmails !== undefined) {
      await reclassifyUserCommits(user.id);
    }
    await store.invalidateAnalyticsCache(user.id);
    return NextResponse.json({ account: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to update account." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser();
    const { accountId } = await context.params;
    const store = getStore();
    const existing = await store.getGitHubAccount(user.id, accountId);
    if (!existing) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    // Attempt OAuth grant revocation on GitHub when OAuth app credentials exist
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (clientId && clientSecret && !clientId.includes("your_github")) {
      try {
        const tokenRecord = await store.getEncryptedToken(user.id, accountId);
        if (tokenRecord) {
          const accessToken = decryptToken(tokenRecord.encryptedAccessToken);
          const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
          await fetch(`https://api.github.com/applications/${clientId}/grant`, {
            method: "DELETE",
            headers: {
              Authorization: `Basic ${basic}`,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ access_token: accessToken }),
          });
        }
      } catch {
        // Proceed with local deletion even if token already expired/revoked on GitHub
      }
    }

    await store.deleteGitHubAccount(user.id, accountId);
    await store.invalidateAnalyticsCache(user.id);
    return NextResponse.json({ deleted: true, accountId });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to disconnect account." }, { status: 500 });
  }
}
