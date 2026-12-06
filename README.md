# DEVVERSE

**Every Commit. Every Account. Your Entire Coding Story.**

DEVVERSE is a multi-account GitHub intelligence and developer analytics platform designed to consolidate **public + private** coding activity across separate GitHub identities (`mhnayeem001`, `sokriobi`, `mahadinayeem`, plus any future accounts) into a single, accurate, privacy-first SaaS workspace.

---

## Key Capabilities

- **Multi-Account GitHub OAuth**: Independently connect multiple GitHub identities without assuming shared emails. Toggle accounts on/off without deleting historical data, configure custom Git author email aliases, or revoke access at any time.
- **Public + Private Repository Ingestion**: Combines GitHub REST API (`/user`, `/user/emails`, `/user/repos`, `/languages`, `/branches`, `/contributors`) and GitHub GraphQL API (`contributionsCollection` + bulk commit `history` with additions/deletions/parent counts).
- **Accurate Commit Accounting**: Clearly distinguishes:
  1. Official GitHub Contribution Calendar counts (`+ restricted private counts`)
  2. Unique Authored Commits (SHA-deduplicated across repos & branches)
  3. Total Commit Objects
  4. Directly Verified Authored Commits
  5. Secondary Identity / Alias Attributed Commits
- **Executive Dashboard & Interactive Heatmap**: Full-year calendar heatmap with public/private indicators, click-a-day commit drilldown drawer, Daily/Weekly/Monthly/Quarterly/YoY timelines, streaks, consistency score, and global reactive filtering.
- **Repository Intelligence**: Search, filter, rank, and compare public & private repositories side-by-side.
- **Developer Intelligence Engine**: Working-hour distribution, weekday vs weekend cadence, language breakdown, commit message intent categorization, Z-score anomaly detection, and data-driven natural-language insights.
- **Yearly Wrapped (2023–2026+)**: Cinematic annual recap with exportable PNG share card and built-in private-repo name redaction.
- **Sync Center & Audit Logs**: Initial full historical sync, incremental `since` syncs, Vercel Cron automation, and GitHub API rate-limit tracking.

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Framer Motion, Lucide Icons, Radix UI primitives, `html-to-image`
- **Backend**: Next.js Route Handlers, Zod validation, AES-256-GCM token encryption, HMAC-SHA256 OAuth state signing
- **Database**: Supabase PostgreSQL with forced Row Level Security (plus zero-config encrypted local store mode for local development & automated testing)
- **Testing**: Vitest

---

## 1. Environment Setup

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Generate cryptographic keys:

```bash
node -e "console.log('TOKEN_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('AUTH_SESSION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('CRON_SECRET=' + require('crypto').randomBytes(24).toString('hex'))"
```

---

## 2. Creating a GitHub OAuth App

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set:
   - **Application name**: `DEVVERSE`
   - **Homepage URL**: `http://localhost:3000` (or your Vercel production URL)
   - **Authorization callback URL**: `http://localhost:3000/api/github/callback`
     *(For production on Vercel, add `https://your-domain.vercel.app/api/github/callback` — or create a separate prod OAuth App.)*
3. Copy **Client ID** and generate a **Client Secret**, then set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env.local`.

### Connecting Multiple Accounts (`mhnayeem001`, `sokriobi`, `mahadinayeem`)
Because GitHub OAuth reuses your browser's active `github.com` session cookie:
- Connect your first account (`mhnayeem001`) normally.
- To connect `sokriobi` and `mahadinayeem`, either switch accounts on `github.com` (or use GitHub's account switcher / an Incognito browser session logged into DEVVERSE) before clicking **Connect** on the Accounts page.

---

## 3. Supabase Setup & Database Migration

1. Create a free Supabase project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard (or use Supabase CLI `supabase db push`) and run:
   - [`supabase/migrations/202612050001_initial_schema.sql`](supabase/migrations/202612050001_initial_schema.sql)
3. Enable **Email Auth** in **Authentication → Providers → Email**.
4. In **Project Settings → API**, copy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (keep strictly server-side!)
5. Set `DEVVERSE_STORAGE_MODE=supabase` in `.env.local`.

*(If `DEVVERSE_STORAGE_MODE=local`, DEVVERSE runs offline-friendly against `.devverse-local/store.json` with the same AES-256-GCM token encryption while still querying real GitHub APIs.)*

---

## 4. Running Locally & Testing

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Open `http://localhost:3000`.

---

## 5. Deploying to Vercel

1. Push the repository to GitHub (`.env.local` and `.devverse-local/` are gitignored).
2. Import the project in **Vercel**.
3. Configure all environment variables from `.env.example` in Vercel Project Settings (`DEVVERSE_STORAGE_MODE=supabase`, `NEXT_PUBLIC_APP_URL=https://your-app.vercel.app`, Supabase keys, GitHub OAuth keys, `TOKEN_ENCRYPTION_KEY`, `AUTH_SESSION_SECRET`, `CRON_SECRET`).
4. Update your GitHub OAuth App callback URL to `https://your-app.vercel.app/api/github/callback`.
5. Deploy! `vercel.json` automatically schedules `/api/cron/sync` every 6 hours.

---

## Documentation

- [Metric Definitions & Methodology](docs/METRICS.md)
- [Security & Privacy Architecture](docs/SECURITY.md)
- [Database Migration Script](supabase/migrations/202612050001_initial_schema.sql)
