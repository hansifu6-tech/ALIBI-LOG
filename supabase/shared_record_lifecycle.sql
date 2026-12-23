-- DEV only. Run after shared_events.sql. Also includes the personal conversion RPC upgrade.
-- Membership in an event is independent of membership in a space.
begin;
create table if not exists alibi.event_people (
 event_id uuid references alibi.events on delete cascade,
 user_id uuid references auth.users on delete cascade,
 hidden boolean not null default false,
 primary key(event_id,user_id)
);
alter table alibi.event_people enable row level security;
revoke all on alibi.event_people from public,anon,authenticated;
create index if not exists event_people_user on alibi.event_people(user_id,event_id);
insert into alibi.event_people(event_id,user_id)
 select distinct event_id,user_id from alibi.attendance
 on conflict do nothing;

create or replace function public.alibi_events(action text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 eid uuid:=(payload->>'id')::uuid;
 source_id uuid:=(payload->>'source_id')::uuid;
 old_event alibi.events;
 source_row public.records;
 facts jsonb:=payload->'facts';
 audience jsonb:=payload->'audience';
 section record;
 remaining int;
begin
 if me is null then raise exception '请先登录'; end if;
 if action in ('save','save_v2','leave','visibility','delete') then
   if eid is not null then
     select * into old_event from alibi.events where id=eid for update;
     if not exists(select 1 from alibi.event_people where event_id=eid and user_id=me)
       then raise exception '无权访问或记录已删除'; end if;
     if action<>'visibility' and old_event.revision is distinct from (payload->>'revision')::int
       then raise exception '记录已被修改，请重新打开后再操作'; end if;
     select count(*) into remaining from alibi.event_people where event_id=eid;
   elsif action not in ('save','save_v2') then raise exception '缺少记录 ID'; end if;

   if action='delete' then
     -- Reject stale clients instead of allowing any participant to erase others' data.
     raise exception '请刷新网站，使用退出共同记录按钮';
   elsif action='visibility' then
     update alibi.event_people set hidden=(remaining>1 and coalesce((payload->>'hidden')::boolean,false))
       where event_id=eid and user_id=me;
   elsif action='leave' then
     delete from alibi.attendance where event_id=eid and user_id=me;
     delete from alibi.notes where event_id=eid and user_id=me;
     delete from alibi.event_people where event_id=eid and user_id=me;
     if remaining=1 then
       -- Only the last owner can erase their own personal record.
       delete from alibi.events where id=eid;
     else
       update alibi.events set revision=revision+1 where id=eid;
       if remaining=2 then
         delete from alibi.attendance where event_id=eid;
         update alibi.event_people set hidden=false where event_id=eid;
       end if;
     end if;
   else
     if coalesce(btrim(facts->>'title'),'')='' or (facts->>'dateStr')::date is null
       or coalesce(facts->>'parent_tag','') not in ('普通模式','演出模式','美食模式','旅行模式')
       or coalesce(jsonb_typeof(audience),'')<>'object'
       or (eid is null and audience='{}'::jsonb)
       or coalesce(jsonb_typeof(facts->'paths'),'')<>'array'
       or coalesce(jsonb_typeof(payload->'mine'),'')<>'object'
       then raise exception '请填写标题、日期并选择空间'; end if;
     if exists(select 1 from jsonb_array_elements_text(facts->'paths') p(path)
       where split_part(p.path,'/',1)<>me::text and not coalesce((old_event.facts->'paths') ? p.path,false))
       then raise exception '无法添加其他人的图片'; end if;
     if eid is null then
       if source_id is not null then
         select * into source_row from public.records where id=source_id and user_id=me::text and type='special' for update;
         if not found then raise exception '原个人记录不存在或无权转换'; end if;
         if exists(select 1 from alibi.events where id=source_id) then raise exception '该记录已经共享'; end if;
         eid:=source_id;
         insert into alibi.events(id,facts,created_at) values(eid,facts,coalesce(source_row.created_at,now()));
       else
         insert into alibi.events(facts) values(facts) returning id into eid;
       end if;
       insert into alibi.event_people(event_id,user_id) values(eid,me);
     else
       update alibi.events set facts=payload->'facts',revision=revision+1 where id=eid;
       if remaining=1 then delete from alibi.attendance where event_id=eid; end if;
     end if;
     -- Existing participants cannot be removed by another person's edit.
     -- Space/member foreign keys validate every added attendance row.
     for section in select * from jsonb_each(audience) loop
       if jsonb_typeof(section.value)<>'array' or not (section.value ? me::text)
         then raise exception '请选择自己作为参与者'; end if;
       insert into alibi.attendance(event_id,space_id,user_id)
         select eid,section.key::uuid,u::uuid from jsonb_array_elements_text(section.value) u
         on conflict do nothing;
       insert into alibi.event_people(event_id,user_id)
         select eid,u::uuid from jsonb_array_elements_text(section.value) u
         on conflict do nothing;
     end loop;
     insert into alibi.notes(event_id,user_id,details) values(eid,me,payload->'mine')
       on conflict(event_id,user_id) do update set details=excluded.details;
     if source_id is not null and old_event.id is null then
       delete from public.records where id=source_id and user_id=me::text and type='special';
     end if;
   end if;
 elsif action is distinct from 'list' then raise exception '未知操作'; end if;
 return coalesce((
   with mine as (select * from alibi.event_people where user_id=me),
   peers as (select a.* from alibi.attendance a join alibi.attendance self
     on self.event_id=a.event_id and self.space_id=a.space_id and self.user_id=me)
   select jsonb_agg(to_jsonb(e)||jsonb_build_object(
    'participant_count',(select count(*) from alibi.event_people p where p.event_id=e.id),
    'hidden',m.hidden,
    'mine',coalesce(n.details,'{}'::jsonb),
    'audience',case when (select count(*) from alibi.event_people p where p.event_id=e.id)>1 then coalesce(
     (select jsonb_object_agg(s.space_id,s.people) from
       (select space_id,jsonb_agg(user_id) people from peers where event_id=e.id group by space_id) s),'{}'::jsonb) else '{}'::jsonb end,
    'others',coalesce((select jsonb_agg(jsonb_build_object('user',p.user_id,'space',p.space_id,'field',f.key,'value',f.value))
      from peers p join alibi.notes o using(event_id,user_id)
      cross join lateral jsonb_each(o.details->'publish') f
      where p.event_id=e.id and p.user_id<>me and (o.details->'visible'->p.space_id::text) ? f.key
      and (o.details->'viewers'->p.space_id::text) ? me::text),'[]'::jsonb)
   )) from alibi.events e join mine m on m.event_id=e.id
       left join alibi.notes n on n.event_id=e.id and n.user_id=me
 ),'[]'::jsonb);
end $$;
revoke all on function public.alibi_events(text,jsonb) from public,anon,authenticated;
grant execute on function public.alibi_events(text,jsonb) to authenticated;

-- The remaining personal owner can still read photos after all space links are gone.
create or replace function public.alibi_photo_allowed(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from alibi.event_people p join alibi.events e on p.event_id=e.id
 where p.user_id=auth.uid() and (e.facts->'paths') ? path)
$$;
revoke all on function public.alibi_photo_allowed(text) from public,anon,authenticated;
grant execute on function public.alibi_photo_allowed(text) to authenticated;
notify pgrst,'reload schema';
commit;
