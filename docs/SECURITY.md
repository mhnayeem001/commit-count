# DEVVERSE — Security & Privacy Architecture

## 1. Credential & OAuth Token Isolation
- **Server-Side Encryption at Rest**: GitHub OAuth `access_token` and `refresh_token` values are encrypted using **AES-256-GCM** (`src/lib/crypto.ts`) with a 32-byte `TOKEN_ENCRYPTION_KEY` and unique 96-bit IVs before persistence.
- **Isolated Database Schema**: In Supabase mode, encrypted tokens reside in `private_tokens.github_oauth_tokens`. All privileges on `private_tokens` are revoked from `PUBLIC`, `anon`, and `authenticated` roles. Only server-side API routes using `SUPABASE_SERVICE_ROLE_KEY` can access tokens.
- **Zero Client Exposure**: Tokens are never stored in `localStorage`, `sessionStorage`, `NEXT_PUBLIC_*` variables, or returned in any API JSON response.

## 2. OAuth CSRF & Session Integrity
- **OAuth State Verification**: `/api/github/oauth/start` generates a cryptographic nonce stored in an `httpOnly`, `SameSite=Lax` cookie alongside an HMAC-SHA256 signed `state` payload bound to the authenticated `userId` and a 10-minute expiry. `/api/github/callback` verifies both before exchanging the authorization code.
- **Least-Privilege Scopes**: Requests `read:user user:email` for public-only mode, adding `repo` only when the user explicitly enables private repository access.
- **Account Disconnection & Revocation**: `DELETE /api/github/accounts/[accountId]` calls GitHub's `DELETE /applications/{client_id}/grant` endpoint (when OAuth app credentials are configured) and cascades deletion across tokens, repositories, commits, contribution days, and sync runs.

## 3. Database & Tenant Isolation (Supabase RLS)
- Every table in `public` has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
- Every policy explicitly targets `TO authenticated` and uses `(select auth.uid()) = user_id` (plus `WITH CHECK` on `INSERT`/`UPDATE`) to prevent cross-tenant access and BOLA/IDOR vulnerabilities.

## 4. Private Repository Privacy Controls
- Private repository names, commit messages, and metadata are only ever returned to the owning authenticated user.
- **Yearly Wrapped Share Card Export** defaults `privacyHidePrivateReposInShares = true`, redacting private repository names before rendering the downloadable PNG image.
