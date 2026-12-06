import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  decryptToken,
  encryptToken,
  signHmacPayload,
  verifyHmacPayload,
} from "@/lib/crypto";
import { LocalEncryptedStore } from "@/lib/db/local-store";
import { GitHubClient, parseLinkHeaderNext } from "@/lib/github/client";

describe("Security, Encryption, Pagination & Database Isolation", () => {
  it("encrypts and decrypts OAuth tokens via AES-256-GCM and rejects tampered ciphertext", () => {
    const rawToken = "gho_secret_oauth_token_1234567890abcdef";
    const encrypted = encryptToken(rawToken);
    expect(encrypted).not.toContain(rawToken);
    expect(decryptToken(encrypted)).toBe(rawToken);

    const tampered = encrypted.slice(0, -2) + "xx";
    expect(() => decryptToken(tampered)).toThrow();
  });

  it("signs and verifies HMAC OAuth state payloads and rejects tampered state", () => {
    const signed = signHmacPayload({ userId: "u-1", nonce: "abc", exp: Date.now() + 60000 });
    const verified = verifyHmacPayload<{ userId: string; nonce: string }>(signed);
    expect(verified?.userId).toBe("u-1");

    const [_, sig] = signed.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ userId: "u-2", nonce: "abc", exp: Date.now() + 60000 })
    ).toString("base64url");
    const forged = `${forgedPayload}.${sig}`;
    expect(verifyHmacPayload(forged)).toBeNull();
  });

  it("parses GitHub Link headers and paginates multi-page REST responses", async () => {
    expect(
      parseLinkHeaderNext(
        '<https://api.github.com/user/repos?page=2>; rel="next", <https://api.github.com/user/repos?page=5>; rel="last"'
      )
    ).toBe("https://api.github.com/user/repos?page=2");
    expect(parseLinkHeaderNext('<https://api.github.com/user/repos?page=1>; rel="prev"')).toBeNull();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 1 }, { id: 2 }]), {
          status: 200,
          headers: {
            link: '<https://api.github.com/user/repos?page=2>; rel="next"',
            "x-ratelimit-remaining": "4999",
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 3 }]), {
          status: 200,
          headers: {
            "x-ratelimit-remaining": "4998",
          },
        })
      );

    vi.stubGlobal("fetch", fetchMock);
    const client = new GitHubClient("gho_test");
    const items = await client.paginateRest<{ id: number }>("/user/repos?page=1");
    expect(items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(client.rateLimit.remaining).toBe(4998);
    vi.unstubAllGlobals();
  });

  it("isolates tenant data across users and cascades account deletion cleanly", async () => {
    const tmpFile = path.join(os.tmpdir(), `devverse-test-${Date.now()}.json`);
    const store = new LocalEncryptedStore(tmpFile);

    const accA = await store.upsertGitHubAccount({
      userId: "user-A",
      githubUserId: 111,
      login: "mhnayeem001",
      displayName: "A",
      avatarUrl: null,
      primaryEmail: "a@test.dev",
      verifiedEmails: ["a@test.dev"],
      scopes: ["repo"],
      includePrivate: true,
      accountCreatedAt: null,
    });
    const accB = await store.upsertGitHubAccount({
      userId: "user-B",
      githubUserId: 222,
      login: "other",
      displayName: "B",
      avatarUrl: null,
      primaryEmail: "b@test.dev",
      verifiedEmails: ["b@test.dev"],
      scopes: ["read:user"],
      includePrivate: false,
      accountCreatedAt: null,
    });

    await store.saveEncryptedToken({
      githubAccountId: accA.id,
      userId: "user-A",
      encryptedAccessToken: encryptToken("tok-A"),
      encryptedRefreshToken: null,
      tokenType: "bearer",
      expiresAt: null,
      keyVersion: 1,
    });

    // User B cannot see User A's accounts or tokens
    expect(await store.listGitHubAccounts("user-B")).toHaveLength(1);
    expect(await store.getGitHubAccount("user-B", accA.id)).toBeNull();
    expect(await store.getEncryptedToken("user-B", accA.id)).toBeNull();

    // Deleting User A's account removes account & encrypted token without touching User B
    await store.deleteGitHubAccount("user-A", accA.id);
    expect(await store.listGitHubAccounts("user-A")).toHaveLength(0);
    expect(await store.getEncryptedToken("user-A", accA.id)).toBeNull();
    expect(await store.getGitHubAccount("user-B", accB.id)).not.toBeNull();

    await fs.rm(tmpFile, { force: true });
    await fs.rm(`${tmpFile}.bak`, { force: true });
  });

  it("handles UTF-8 BOM safely and refuses to silently wipe a corrupted store", async () => {
    const tmpFile = path.join(os.tmpdir(), `devverse-bom-${Date.now()}.json`);
    const store = new LocalEncryptedStore(tmpFile);
    await store.upsertGitHubAccount({
      userId: "user-bom",
      githubUserId: 999,
      login: "mhnayeem001",
      displayName: "BOM Test",
      avatarUrl: null,
      primaryEmail: null,
      verifiedEmails: [],
      scopes: ["repo"],
      includePrivate: true,
      accountCreatedAt: null,
    });

    const existing = await fs.readFile(tmpFile, "utf8");
    await fs.writeFile(tmpFile, `\uFEFF${existing}`, "utf8");
    const accountsAfterBom = await store.listGitHubAccounts("user-bom");
    expect(accountsAfterBom).toHaveLength(1);

    await fs.writeFile(tmpFile, "{broken json", "utf8");
    await expect(store.listGitHubAccounts("user-bom")).rejects.toThrow();

    await fs.rm(tmpFile, { force: true });
    await fs.rm(`${tmpFile}.bak`, { force: true });
  });

  it("enforces forced RLS, private_tokens isolation, and (select auth.uid()) in Supabase SQL migration", async () => {
    const sql = await fs.readFile(
      path.join(process.cwd(), "supabase/migrations/202612050001_initial_schema.sql"),
      "utf8"
    );
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("force row level security");
    expect(sql).toContain("revoke all on table private_tokens.github_oauth_tokens from public, anon, authenticated");
    expect(sql).toContain("(select auth.uid())");
    expect(sql).not.toContain("auth.role()");
  });
});
