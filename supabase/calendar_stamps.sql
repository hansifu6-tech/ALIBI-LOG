-- ALIBI LOG · Calendar day stamps cross-device sync
-- Safe to run once in Supabase SQL Editor (DEV first, then PROD when releasing).
begin;

create table if not exists alibi.calendar_stamps (
  scope text not null,
  date_str text not null check (date_str ~ '^\d{4}-\d{2}-\d{2}$'),
  stamp_id text not null check (length(stamp_id) between 1 and 64),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (scope, date_str)
);

alter table alibi.calendar_stamps enable row level security;
revoke all on alibi.calendar_stamps from public, anon, authenticated;

create or replace function public.alibi_calendar_stamps(
  action text,
  payload jsonb default '{}'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  raw_space text := nullif(btrim(coalesce(payload->>'space', '')), '');
  sid uuid;
  scope_key text;
  d text;
  s text;
begin
  if me is null then
    raise exception '请登录';
  end if;

  if raw_space is not null and raw_space <> 'personal' then
    sid := raw_space::uuid;
    perform 1 from alibi.space_members where space_id = sid and user_id = me;
    if not found then
      raise exception '无空间权限';
    end if;
    scope_key := 's' || sid::text;
  else
    scope_key := 'u' || me::text;
  end if;

  if action = 'set' then
    d := payload->>'date';
    if d is null or d !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception '日期格式错误';
    end if;
    s := nullif(btrim(coalesce(payload->>'stamp', '')), '');
    if s is null then
      delete from alibi.calendar_stamps where scope = scope_key and date_str = d;
    else
      if length(s) > 64 then
        raise exception '印章标识过长';
      end if;
      insert into alibi.calendar_stamps (scope, date_str, stamp_id, updated_by, updated_at)
      values (scope_key, d, s, me, now())
      on conflict (scope, date_str) do update
        set stamp_id = excluded.stamp_id,
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at;
    end if;
  elsif action = 'merge' then
    if jsonb_typeof(payload->'stamps') = 'object' then
      insert into alibi.calendar_stamps (scope, date_str, stamp_id, updated_by, updated_at)
      select
        scope_key,
        e.key,
        btrim(e.value),
        me,
        now()
      from jsonb_each_text(payload->'stamps') as e
      where e.key ~ '^\d{4}-\d{2}-\d{2}$'
        and length(btrim(e.value)) between 1 and 64
      on conflict (scope, date_str) do nothing;
    end if;
  elsif action <> 'list' then
    raise exception '未知操作';
  end if;

  return jsonb_build_object(
    'stamps',
    coalesce(
      (select jsonb_object_agg(date_str, stamp_id)
       from alibi.calendar_stamps
       where scope = scope_key),
      '{}'::jsonb
    )
  );
end;
$$;

revoke all on function public.alibi_calendar_stamps(text, jsonb) from public, anon;
grant execute on function public.alibi_calendar_stamps(text, jsonb) to authenticated;

commit;
