-- ALIBI LOG · Cross-device sync for Summary Private Awards (私人颁奖台)
-- Safe to run once in Supabase SQL Editor (DEV first, then PROD when releasing).
begin;

create table if not exists public.summary_awards (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null,
  period_key text not null,
  awards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, scope, period_key)
);

alter table public.summary_awards enable row level security;

drop policy if exists "summary_awards_select_own" on public.summary_awards;
create policy "summary_awards_select_own"
  on public.summary_awards for select
  using (auth.uid() = user_id);

drop policy if exists "summary_awards_insert_own" on public.summary_awards;
create policy "summary_awards_insert_own"
  on public.summary_awards for insert
  with check (auth.uid() = user_id);

drop policy if exists "summary_awards_update_own" on public.summary_awards;
create policy "summary_awards_update_own"
  on public.summary_awards for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "summary_awards_delete_own" on public.summary_awards;
create policy "summary_awards_delete_own"
  on public.summary_awards for delete
  using (auth.uid() = user_id);

notify pgrst, 'reload schema';
commit;
