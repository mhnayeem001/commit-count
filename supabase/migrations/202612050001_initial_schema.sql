-- ============================================================================
-- DEVVERSE PostgreSQL Schema (Supabase)
-- Migration: 202612050001_initial_schema.sql
--
-- Security & Performance Guarantees:
--   1. Every table in `public` has RLS enabled and forced.
--   2. Every RLS policy uses `TO authenticated` and `(select auth.uid())` caching.
--   3. Encrypted OAuth tokens live in `private_tokens.github_oauth_tokens`
--      (non-exposed schema) AND have all privileges revoked from anon/authenticated.
--   4. Every foreign key column is explicitly indexed.
--   5. Timestamps use `timestamptz`; high-volume commits use `bigint` identity PKs.
-- ============================================================================

create extension if not exists pgcrypto;

-- Non-exposed schema for privileged secrets (tokens never reachable via Data API)
create schema if not exists private_tokens;
revoke all on schema private_tokens from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. User Profiles (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  timezone text not null default 'UTC',
  privacy_hide_private_repos_in_shares boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ----------------------------------------------------------------------------
-- 2. Connected GitHub Accounts (multi-identity per DEVVERSE user)
-- ----------------------------------------------------------------------------
create table if not exists public.github_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  github_user_id bigint not null,
  login text not null,
  display_name text,
  avatar_url text,
  primary_email text,
  verified_emails jsonb not null default '[]'::jsonb,
  custom_git_emails jsonb not null default '[]'::jsonb,
  scopes text[] not null default '{}',
  include_private boolean not null default true,
  is_enabled boolean not null default true,
  account_created_at timestamptz,
  sync_status text not null default 'idle'
    check (sync_status in ('idle', 'syncing', 'completed', 'partial', 'error')),
  last_synced_at timestamptz,
  last_sync_error text,
  rate_limit_remaining integer,
  rate_limit_reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, github_user_id)
);

create index if not exists github_accounts_user_id_idx
  on public.github_accounts (user_id);
create index if not exists github_accounts_login_idx
  on public.github_accounts (user_id, lower(login));

alter table public.github_accounts enable row level security;
alter table public.github_accounts force row level security;

create policy github_accounts_select_own on public.github_accounts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy github_accounts_insert_own on public.github_accounts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy github_accounts_update_own on public.github_accounts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy github_accounts_delete_own on public.github_accounts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 3. Encrypted OAuth Tokens (private_tokens schema — server service_role ONLY)
-- ----------------------------------------------------------------------------
create table if not exists private_tokens.github_oauth_tokens (
  github_account_id uuid primary key references public.github_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  token_type text not null default 'bearer',
  expires_at timestamptz,
  key_version integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists github_oauth_tokens_user_id_idx
  on private_tokens.github_oauth_tokens (user_id);

alter table private_tokens.github_oauth_tokens enable row level security;
alter table private_tokens.github_oauth_tokens force row level security;

revoke all on table private_tokens.github_oauth_tokens from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Repositories (Public & Private, strictly tenant-isolated)
-- ----------------------------------------------------------------------------
create table if not exists public.repositories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  github_account_id uuid not null references public.github_accounts(id) on delete cascade,
  github_repo_id bigint not null,
  owner_login text not null,
  name text not null,
  full_name text not null,
  is_private boolean not null default false,
  visibility text not null default 'public'
    check (visibility in ('public', 'private', 'internal')),
  default_branch text not null default 'main',
  primary_language text,
  languages jsonb not null default '{}'::jsonb,
  branches jsonb not null default '[]'::jsonb,
  stars_count integer not null default 0,
  forks_count integer not null default 0,
  contributors_count integer,
  description text,
  html_url text,
  repo_created_at timestamptz,
  repo_updated_at timestamptz,
  pushed_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (github_account_id, github_repo_id)
);

create index if not exists repositories_user_id_idx
  on public.repositories (user_id);
create index if not exists repositories_account_id_idx
  on public.repositories (github_account_id);
create index if not exists repositories_visibility_idx
  on public.repositories (user_id, is_private, primary_language);

alter table public.repositories enable row level security;
alter table public.repositories force row level security;

create policy repositories_select_own on public.repositories
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy repositories_insert_own on public.repositories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy repositories_update_own on public.repositories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy repositories_delete_own on public.repositories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 5. Commits (Deduplicated per repository SHA, branch list stored in array)
-- ----------------------------------------------------------------------------
create table if not exists public.commits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  github_account_id uuid not null references public.github_accounts(id) on delete cascade,
  repository_id uuid not null references public.repositories(id) on delete cascade,
  sha text not null,
  branches text[] not null default '{}',
  message_headline text not null default '',
  authored_at timestamptz not null,
  committed_at timestamptz not null,
  author_name text,
  author_email text,
  author_github_login text,
  author_github_id bigint,
  committer_name text,
  committer_email text,
  committer_github_login text,
  committer_github_id bigint,
  is_merge boolean not null default false,
  parent_count integer not null default 1,
  additions integer,
  deletions integer,
  changed_files integer,
  attribution_status text not null default 'authored_by_me'
    check (attribution_status in (
      'authored_by_me',
      'alias_matched',
      'other_identity_committer',
      'external_author'
    )),
  is_private_repo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (repository_id, sha)
);

create index if not exists commits_user_authored_idx
  on public.commits (user_id, authored_at desc);
create index if not exists commits_user_sha_idx
  on public.commits (user_id, sha);
create index if not exists commits_account_idx
  on public.commits (github_account_id, authored_at desc);
create index if not exists commits_repo_idx
  on public.commits (repository_id, authored_at desc);
create index if not exists commits_attribution_idx
  on public.commits (user_id, attribution_status, is_private_repo);

alter table public.commits enable row level security;
alter table public.commits force row level security;

create policy commits_select_own on public.commits
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy commits_insert_own on public.commits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy commits_update_own on public.commits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy commits_delete_own on public.commits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 6. GitHub Official Contribution Calendar (GraphQL contributionCalendar)
-- ----------------------------------------------------------------------------
create table if not exists public.github_contribution_days (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  github_account_id uuid not null references public.github_accounts(id) on delete cascade,
  contribution_date date not null,
  total_count integer not null default 0,
  restricted_count integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (github_account_id, contribution_date)
);

create index if not exists github_contribution_days_user_date_idx
  on public.github_contribution_days (user_id, contribution_date);
create index if not exists github_contribution_days_account_idx
  on public.github_contribution_days (github_account_id);

alter table public.github_contribution_days enable row level security;
alter table public.github_contribution_days force row level security;

create policy github_contribution_days_select_own on public.github_contribution_days
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy github_contribution_days_insert_own on public.github_contribution_days
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy github_contribution_days_update_own on public.github_contribution_days
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy github_contribution_days_delete_own on public.github_contribution_days
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 7. Daily Aggregates Cache (Materialized daily per-account/repo stats)
-- ----------------------------------------------------------------------------
create table if not exists public.daily_aggregates (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  github_account_id uuid not null references public.github_accounts(id) on delete cascade,
  aggregate_date date not null,
  unique_authored_commits integer not null default 0,
  public_commits integer not null default 0,
  private_commits integer not null default 0,
  merge_commits integer not null default 0,
  additions integer not null default 0,
  deletions integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (github_account_id, aggregate_date)
);

create index if not exists daily_aggregates_user_date_idx
  on public.daily_aggregates (user_id, aggregate_date);
create index if not exists daily_aggregates_account_idx
  on public.daily_aggregates (github_account_id);

alter table public.daily_aggregates enable row level security;
alter table public.daily_aggregates force row level security;

create policy daily_aggregates_select_own on public.daily_aggregates
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy daily_aggregates_insert_own on public.daily_aggregates
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy daily_aggregates_update_own on public.daily_aggregates
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy daily_aggregates_delete_own on public.daily_aggregates
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 8. Sync History & Audit Logs
-- ----------------------------------------------------------------------------
create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  github_account_id uuid not null references public.github_accounts(id) on delete cascade,
  mode text not null check (mode in ('initial', 'incremental', 'manual', 'scheduled')),
  status text not null check (status in ('running', 'completed', 'partial', 'failed')),
  repos_scanned integer not null default 0,
  commits_ingested integer not null default 0,
  commits_deduplicated integer not null default 0,
  api_requests_made integer not null default 0,
  rate_limit_remaining integer,
  warnings jsonb not null default '[]'::jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists sync_runs_user_started_idx
  on public.sync_runs (user_id, started_at desc);
create index if not exists sync_runs_account_idx
  on public.sync_runs (github_account_id, started_at desc);

alter table public.sync_runs enable row level security;
alter table public.sync_runs force row level security;

create policy sync_runs_select_own on public.sync_runs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy sync_runs_insert_own on public.sync_runs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy sync_runs_update_own on public.sync_runs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 9. Analytics Snapshot Cache (Pre-computed JSON summaries per filter hash)
-- ----------------------------------------------------------------------------
create table if not exists public.analytics_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cache_key text not null,
  payload jsonb not null,
  computed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (user_id, cache_key)
);

create index if not exists analytics_cache_user_key_idx
  on public.analytics_cache (user_id, cache_key);

alter table public.analytics_cache enable row level security;
alter table public.analytics_cache force row level security;

create policy analytics_cache_select_own on public.analytics_cache
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy analytics_cache_insert_own on public.analytics_cache
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy analytics_cache_update_own on public.analytics_cache
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy analytics_cache_delete_own on public.analytics_cache
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 10. Automatic `updated_at` trigger
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger github_accounts_updated_at before update on public.github_accounts
  for each row execute function public.set_updated_at();
create trigger repositories_updated_at before update on public.repositories
  for each row execute function public.set_updated_at();
create trigger daily_aggregates_updated_at before update on public.daily_aggregates
  for each row execute function public.set_updated_at();
