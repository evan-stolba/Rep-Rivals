-- Rep Rivals: Phase 4a database setup (accounts, friends, workout backup)
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Safe to run more than once.

-- ---------- Profiles: one per account ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);

-- ---------- Friendships: a request becomes a friendship once accepted ----------
create table if not exists public.friendships (
  id bigint generated always as identity primary key,
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester, addressee),
  check (requester <> addressee)
);

-- ---------- Workouts: backup of each finished workout (the app's own JSON) ----------
create table if not exists public.workouts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  id text not null,
  start_at timestamptz not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists workouts_user_start on public.workouts (user_id, start_at desc);

-- ---------- Helper: are two people friends? ----------
create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

-- ---------- Security rules (Row Level Security) ----------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.workouts enable row level security;

-- Profiles: any signed-in user can look people up by username; you can only create/edit your own
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Friendships: you see requests you're part of; you can send requests as yourself;
-- only the person who received a request can accept it; either side can remove it
drop policy if exists "friendships read" on public.friendships;
create policy "friendships read" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));
drop policy if exists "friendships send" on public.friendships;
create policy "friendships send" on public.friendships for insert to authenticated
  with check (requester = auth.uid() and status = 'pending');
drop policy if exists "friendships accept" on public.friendships;
create policy "friendships accept" on public.friendships for update to authenticated
  using (addressee = auth.uid()) with check (addressee = auth.uid() and status = 'accepted');
-- Accepting may only change the status column (so nobody can rewrite who a request is from/to)
revoke update on public.friendships from authenticated, anon;
grant update (status) on public.friendships to authenticated;
drop policy if exists "friendships remove" on public.friendships;
create policy "friendships remove" on public.friendships for delete to authenticated
  using (auth.uid() in (requester, addressee));

-- Workouts: you manage your own; friends can read yours (needed for competitions and tiers)
drop policy if exists "workouts read own or friends" on public.workouts;
create policy "workouts read own or friends" on public.workouts for select to authenticated
  using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id));
drop policy if exists "workouts write own" on public.workouts;
create policy "workouts write own" on public.workouts for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "workouts update own" on public.workouts;
create policy "workouts update own" on public.workouts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "workouts delete own" on public.workouts;
create policy "workouts delete own" on public.workouts for delete to authenticated using (user_id = auth.uid());
