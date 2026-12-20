-- Run in the Supabase SQL editor for a new Calx project.
create extension if not exists pgcrypto;

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 100),
  serving text not null check (length(trim(serving)) between 1 and 80),
  calories numeric not null check (calories >= 0),
  protein numeric not null check (protein >= 0),
  created_at timestamptz not null default now()
);

-- Nutrition is copied into each entry so editing a food never rewrites history.
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 100),
  serving text not null check (length(trim(serving)) between 1 and 80),
  calories numeric not null check (calories >= 0),
  protein numeric not null check (protein >= 0),
  servings numeric not null check (servings > 0),
  date date not null,
  kind text not null check (kind in ('eaten', 'planned')),
  created_at timestamptz not null default now()
);

create table public.goals (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  calories numeric not null check (calories > 0),
  protein numeric not null check (protein > 0)
);

create index entries_user_date_idx on public.entries (user_id, date desc, id);
create index foods_user_name_idx on public.foods (user_id, name);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.foods, public.entries, public.goals to authenticated;

alter table public.foods enable row level security;
alter table public.entries enable row level security;
alter table public.goals enable row level security;

create policy "Users manage their own foods" on public.foods
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users manage their own entries" on public.entries
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users manage their own goals" on public.goals
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
