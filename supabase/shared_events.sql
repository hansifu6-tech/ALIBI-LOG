-- Run once after spaces.sql on DEV. No changes to personal records, tags or images.
begin;
create table alibi.events (
 id uuid primary key default gen_random_uuid(),
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 facts jsonb not null
);
create table alibi.attendance (
 event_id uuid references alibi.events on delete cascade,
 space_id uuid not null,
 user_id uuid not null,
 primary key(event_id,space_id,user_id),
 foreign key(space_id,user_id) references alibi.space_members on delete cascade
);
create index attendance_user on alibi.attendance(user_id,event_id);
create table alibi.notes (
 event_id uuid references alibi.events on delete cascade,
 user_id uuid references auth.users on delete cascade,
 details jsonb not null,
 primary key(event_id,user_id)
);
alter table alibi.events enable row level security;
alter table alibi.attendance enable row level security;
alter table alibi.notes enable row level security;
revoke all on alibi.events,alibi.attendance,alibi.notes from public,anon,authenticated;

-- Only return spaces in which the caller participates. Never return another user's private payload.
create function public.alibi_events(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 eid uuid:=(payload->>'id')::uuid;
 old_event alibi.events;
 facts jsonb:=payload->'facts';
 audience jsonb:=payload->'audience';
 section record;
begin
 if me is null then raise exception '请先登录'; end if;
 if action in ('save','delete') then
   if eid is not null then
     select * into old_event from alibi.events where id=eid for update;
     if not exists(select from alibi.attendance where event_id=eid and user_id=me) then
       raise exception '无权访问或记录已删除';
     end if;
     if old_event.revision is distinct from (payload->>'revision')::int then
       raise exception '记录已被其他人修改，请重新打开后再保存';
     end if;
   end if;
   if action='delete' then
     delete from alibi.events where id=eid;
   else
     if coalesce(btrim(facts->>'title'),'')='' or (facts->>'dateStr')::date is null
       or coalesce(facts->>'parent_tag','') not in ('普通模式','演出模式','美食模式','旅行模式')
       or coalesce(jsonb_typeof(audience),'')<>'object' or audience='{}'::jsonb
       then raise exception '请填写标题、日期和参与空间'; end if;
     if exists(select from jsonb_array_elements_text(facts->'paths') p(path)
       where split_part(p.path,'/',1)<>me::text and not coalesce((old_event.facts->'paths') ? p.path,false))
       then raise exception '无法添加其他人的图片'; end if;
     if eid is null then
       insert into alibi.events(facts) values(facts) returning id into eid;
     else
       update alibi.events set facts=payload->'facts',revision=revision+1 where id=eid;
       -- Replace only links visible to this editor. Preserve other spaces.
       delete from alibi.attendance where event_id=eid and space_id in
         (select space_id from alibi.attendance where event_id=eid and user_id=me);
     end if;
     for section in select * from jsonb_each(audience) loop
       if not (section.value ? me::text) or exists(select from alibi.attendance where event_id=eid and space_id=section.key::uuid)
         then raise exception '请保留自己，或检查空间是否已关联'; end if;
       insert into alibi.attendance(event_id,space_id,user_id)
         select eid,section.key::uuid,u::uuid from jsonb_array_elements_text(section.value) u;
     end loop;
     if not exists(select from alibi.attendance where event_id=eid and user_id=me)
       then raise exception '请选择参与者'; end if;
     insert into alibi.notes values(eid,me,payload->'mine')
       on conflict(event_id,user_id) do update set details=excluded.details;
   end if;
 elsif action is distinct from 'list' then raise exception '未知操作'; end if;
 return coalesce((
   with mine as (select * from alibi.attendance where user_id=me),
   peers as (select a.* from alibi.attendance a join mine using(event_id,space_id))
   select jsonb_agg(to_jsonb(e)||jsonb_build_object(
    'mine',coalesce(n.details,'{}'::jsonb),
    'audience',(select jsonb_object_agg(s.space_id,s.people) from
     (select space_id,jsonb_agg(user_id) people from peers where event_id=e.id group by space_id) s),
    'others',coalesce((select jsonb_agg(jsonb_build_object('user',p.user_id,'space',p.space_id,'field',f.key,'value',f.value))
      from peers p join alibi.notes o using(event_id,user_id)
      cross join lateral jsonb_each(o.details->'publish') f
      where p.event_id=e.id and p.user_id<>me and (o.details->'visible'->p.space_id::text) ? f.key
      and (o.details->'viewers'->p.space_id::text) ? me::text),'[]'::jsonb)
   )) from alibi.events e left join alibi.notes n on n.event_id=e.id and n.user_id=me
   where e.id in (select event_id from mine)
 ),'[]'::jsonb);
end $$;
revoke all on function public.alibi_events(text,jsonb) from public,anon,authenticated;
grant execute on function public.alibi_events(text,jsonb) to authenticated;

-- Shared images must not use the personal public bucket.
insert into storage.buckets(id,name,public) values('alibi-shared','alibi-shared',false);
create function public.alibi_photo_allowed(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from alibi.attendance a join alibi.events e on a.event_id=e.id
 where a.user_id=auth.uid() and (e.facts->'paths') ? path)
$$;
revoke all on function public.alibi_photo_allowed(text) from public,anon,authenticated;
grant execute on function public.alibi_photo_allowed(text) to authenticated;
create policy alibi_shared_insert on storage.objects for insert to authenticated
 with check(bucket_id='alibi-shared' and split_part(name,'/',1)=auth.uid()::text);
create policy alibi_shared_read on storage.objects for select to authenticated
 using(bucket_id='alibi-shared' and public.alibi_photo_allowed(name));
commit;
