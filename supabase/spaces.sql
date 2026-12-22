-- ALIBI LOG · Phase 2 · run once in the DEV project SQL Editor.
-- Only new objects. A second run stops at CREATE SCHEMA.
begin;
create schema alibi;
revoke all on schema alibi from public, anon, authenticated;

create table alibi.profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null check (length(nickname) between 1 and 24),
  avatar text not null check (length(avatar) between 1 and 12)
);
create table alibi.spaces (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users on delete set null,
  name text not null check (length(name) between 1 and 32),
  icon text not null check (length(icon) between 1 and 12),
  color text not null check (color ~ '^#[a-fA-F0-9]{6}$'),
  anniversary date,
  created_at timestamptz default now()
);
create table alibi.space_members (
  space_id uuid references alibi.spaces on delete cascade,
  user_id uuid references auth.users on delete cascade,
  joined_at timestamptz default now(),
  primary key(space_id,user_id)
);
create index member_lookup on alibi.space_members(user_id);
create table alibi.space_invitations (
  space_id uuid primary key references alibi.spaces on delete cascade,
  code uuid unique not null default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table alibi.profiles enable row level security;
alter table alibi.spaces enable row level security;
alter table alibi.space_members enable row level security;
alter table alibi.space_invitations enable row level security;
revoke all on all tables in schema alibi from public, anon, authenticated;

-- One transaction per action. Only the authenticated caller's memberships are returned.
create function public.alibi_spaces(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sid uuid := (payload->>'id')::uuid;
  target uuid := (payload->>'target')::uuid;
  host uuid;
  token uuid;
  title text := btrim(payload->>'name');
begin
  if me is null then raise exception '请重新登录'; end if;
  if action = 'profile' then
    insert into alibi.profiles values(me,btrim(payload->>'nickname'),payload->>'avatar')
    on conflict(id) do update set nickname=excluded.nickname,avatar=excluded.avatar;
  elsif action = 'create' then
    insert into alibi.spaces(owner,name,icon,color,anniversary)
      values(me,title,payload->>'icon',payload->>'color',nullif(payload->>'anniversary','')::date)
      returning id into sid;
    insert into alibi.space_members(space_id,user_id) values(sid,me);
  elsif action = 'join' then
    token := (payload->>'code')::uuid;
    select space_id into sid from alibi.space_invitations where code=token;
    select owner into host from alibi.spaces where id=sid for update;
    if host is null or not exists(select 1 from alibi.space_invitations
      where code=token and space_id=sid and expires_at>clock_timestamp())
      then raise exception '邀请码无效、已使用或已过期'; end if;
    if exists(select 1 from alibi.space_members where space_id=sid and user_id=me)
      then raise exception '你已经在这个空间里了'; end if;
    delete from alibi.space_invitations where space_id=sid;
    insert into alibi.space_members(space_id,user_id) values(sid,me);
  elsif action in ('edit','invite','revoke','remove','transfer','leave') then
    select owner into host from alibi.spaces where id=sid for update;
    if not exists(select 1 from alibi.space_members where space_id=sid and user_id=me)
      then raise exception '你已不在此空间'; end if;
    if action='leave' then
      if host=me then
        if exists(select 1 from alibi.space_members where space_id=sid and user_id<>me)
          then raise exception '请先把空间转交给其他成员'; end if;
        update alibi.spaces set owner=null where id=sid;
        delete from alibi.space_invitations where space_id=sid;
      end if;
      delete from alibi.space_members where space_id=sid and user_id=me;
    elsif host is distinct from me then raise exception '仅空间创建者或接任者可操作';
    elsif action='edit' then
      update alibi.spaces set name=title,icon=payload->>'icon',color=payload->>'color',
        anniversary=nullif(payload->>'anniversary','')::date where id=sid;
    elsif action in ('invite','revoke') then
      delete from alibi.space_invitations where space_id=sid;
      if action='invite' then insert into alibi.space_invitations(space_id) values(sid); end if;
    else
      if target=me or not exists(select 1 from alibi.space_members where user_id=target and space_id=sid)
        then raise exception '请选择其他成员'; end if;
      delete from alibi.space_invitations where space_id=sid;
      if action='transfer' then update alibi.spaces set owner=target where id=sid;
      else delete from alibi.space_members where user_id=target and space_id=sid; end if;
    end if;
  elsif action is distinct from 'list' then raise exception '未知操作'; end if;
  return jsonb_build_object(
    'id',sid,'me',me,
    'profile',(select to_jsonb(p) from alibi.profiles p where p.id=me),
    'spaces',coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object(
      'invite',(select to_jsonb(i) from alibi.space_invitations i
        where s.owner=me and i.space_id=s.id and i.expires_at>now()),
      'members',(select jsonb_agg(jsonb_build_object(
         'id',m.user_id,'nickname',coalesce(p.nickname,'成员 '||left(m.user_id::text,6)),
         'avatar',coalesce(p.avatar,'🌱')) order by m.joined_at)
         from alibi.space_members m left join alibi.profiles p on p.id=m.user_id where m.space_id=s.id)
      ) order by s.created_at)
      from alibi.spaces s join alibi.space_members mine on mine.space_id=s.id where mine.user_id=me),'[]'::jsonb)
  );
end $$;
revoke all on function public.alibi_spaces(text,jsonb) from public,anon,authenticated;
grant execute on function public.alibi_spaces(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
