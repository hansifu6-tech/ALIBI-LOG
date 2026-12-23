-- Run once on the DEV database after shared_events.sql.
-- Converts a personal record atomically, retaining its UUID.
begin;

create or replace function public.alibi_events(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 eid uuid:=(payload->>'id')::uuid;
 source_id uuid:=(payload->>'source_id')::uuid;
 old_event alibi.events;
 facts jsonb:=payload->'facts';
 audience jsonb:=payload->'audience';
 section record;
 converting boolean:=false;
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
       then raise exception '请填写标题、日期并选择空间'; end if;
     if exists(select from jsonb_array_elements_text(facts->'paths') p(path)
       where split_part(p.path,'/',1)<>me::text and not coalesce((old_event.facts->'paths') ? p.path,false))
       then raise exception '无法添加其他人的图片'; end if;
     if eid is null then
       if source_id is not null then
         perform 1 from public.records where id=source_id and user_id=me::text and type='special' for update;
         if not found then raise exception '原个人记录不存在或无权转换'; end if;
         if exists(select from alibi.events where id=source_id) then raise exception '该记录已经共享'; end if;
         eid:=source_id;
         converting:=true;
         insert into alibi.events(id,facts) values(eid,facts);
       else
         insert into alibi.events(facts) values(facts) returning id into eid;
       end if;
     else
       update alibi.events set facts=payload->'facts',revision=revision+1 where id=eid;
       delete from alibi.attendance where event_id=eid and space_id in
         (select space_id from alibi.attendance where event_id=eid and user_id=me);
     end if;
     for section in select * from jsonb_each(audience) loop
       if not (section.value ? me::text) or exists(select from alibi.attendance where event_id=eid and space_id=section.key::uuid)
         then raise exception '请保证自己属于空间且未重复共享'; end if;
       insert into alibi.attendance(event_id,space_id,user_id)
         select eid,section.key::uuid,u::uuid from jsonb_array_elements_text(section.value) u;
     end loop;
     if not exists(select from alibi.attendance where event_id=eid and user_id=me)
       then raise exception '请选择参与者'; end if;
     insert into alibi.notes values(eid,me,payload->'mine')
       on conflict(event_id,user_id) do update set details=excluded.details;
     if converting then
       delete from public.records where id=source_id and user_id=me::text and type='special';
     end if;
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
commit;
