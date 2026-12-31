-- ALIBI LOG · Allow 书影音模式 in shared space events (public.alibi_events)
-- Safe to run once in Supabase SQL Editor (DEV first, then PROD when releasing).
-- Run after origin_choice.sql on DEV. No changes to existing rows.
begin;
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
 decision jsonb:=payload->'resolution';
 twin_id uuid:=(decision->>'id')::uuid;
 original alibi.events;
 was_visible boolean:=false;
 match jsonb:=payload->'match';
 match_id uuid:=(match->>'id')::uuid;
 prior uuid; snap jsonb;
begin
 if me is null then raise exception '请先登录'; end if;
 if action<>'list' then
   perform pg_advisory_xact_lock(91704,1);
   if payload ? 'op' then
     insert into alibi.operations values(me,(payload->>'op')::uuid,'event') on conflict do nothing;
     if not found then action:='list'; end if;
   end if;
 end if;
 if action='resolve_v1' then
   if jsonb_typeof(match) is distinct from 'object' or (eid is null and source_id is null)
     then raise exception '请重新选择要合并的记录'; end if;
   action:='save_v3';
 else
   match:=null;
 end if;
 if action='save_v4' then action:='save_v3'; end if;
 if action in ('save','save_v2') then raise exception '请刷新后重试'; end if;
 if action in ('merge','undo','save_v3','leave','visibility','delete') then
   if eid is not null then
     select * into old_event from alibi.events where id=eid for update;
     if not exists(select 1 from alibi.event_people where event_id=eid and user_id=me)
       then raise exception '无权访问或记录已删除'; end if;
     if (action<>'visibility' or payload ? 'revision') and old_event.revision is distinct from (payload->>'revision')::int
       then raise exception '记录已被修改，请重新打开后再操作'; end if;
     select not hidden into was_visible from alibi.event_people where event_id=eid and user_id=me;
     select count(*) into remaining from alibi.event_people where event_id=eid;
   elsif action not in ('save','save_v2','save_v3') then raise exception '缺少记录 ID'; end if;

   if exists(select from alibi.merges where person=me and snapshot->>'source'=eid::text) then raise exception '原件已合并，请先撤销合并'; end if;
   if action='merge' then
     if source_id is null or source_id=eid or remaining<2 then raise exception '请选择个人原件和共同记录'; end if;
     if exists(select from alibi.merges where person=me and (target=eid or snapshot->>'source'=source_id::text)) then raise exception '已有合并，请先撤销'; end if;
     if payload->>'kind'='local' then
       select * into source_row from public.records where id=source_id and user_id=me::text and type='special' for update;
       if not found or source_row.edit_version is distinct from (payload->>'sourceVersion')::bigint or source_row.content is distinct from payload->>'title' or source_row.mood is distinct from payload->>'dateStr'
       or source_row.extra_data is distinct from nullif(payload->'extra','null') and not (source_row.extra_data='{}' and payload->'extra'='{}')
       then raise exception '个人原件已变化，请刷新'; end if;
     else
       if not exists(select from alibi.events e join alibi.event_people p on e.id=p.event_id
         where e.id=source_id and p.user_id=me and not p.hidden and e.revision=(payload->>'sourceRevision')::int
         and not exists(select from alibi.event_people where event_id=e.id and user_id<>me) for update of e)
         then raise exception '只能合并自己的独立记录'; end if;
     end if;
     if jsonb_typeof(payload->'mine') is distinct from 'object' then raise exception '缺少合并信息'; end if;
     insert into alibi.merges values(me,eid,jsonb_build_object('kind',payload->>'kind','source',source_id,
       'before',(select details from alibi.notes where user_id=me and event_id=eid),
       'hidden',(select hidden from alibi.event_people where user_id=me and event_id=eid),
       'revision',old_event.revision+1));
     insert into alibi.notes(event_id,user_id,details) values(eid,me,(payload->'mine')||'{"visible":{},"viewers":{}}')
       on conflict(event_id,user_id) do update set details=excluded.details;
     update alibi.event_people set hidden=false where event_id=eid and user_id=me;
     update alibi.events set revision=revision+1 where id=eid;
   elsif action='undo' then
     select snapshot into snap from alibi.merges where person=me and target=eid;
     if snap is null then raise exception '找不到合并原件'; end if;
     if old_event.revision=(snap->>'revision')::int then
       update alibi.notes set details=coalesce(nullif(snap->'before','null'),'{}') where event_id=eid and user_id=me;
       update alibi.event_people set hidden=remaining>1 and (snap->>'hidden')::boolean where event_id=eid and user_id=me;
     end if;
     delete from alibi.merges where person=me and target=eid;
   elsif action='delete' then
     -- Reject stale clients instead of allowing any participant to erase others' data.
     raise exception '请刷新网站，使用退出共同记录按钮';
   elsif action='visibility' then
     update alibi.event_people set hidden=(remaining>1 and coalesce((payload->>'hidden')::boolean,false))
       where event_id=eid and user_id=me;
   elsif action='leave' then
     delete from alibi.merges where person=me and target=eid;
     delete from alibi.attendance where event_id=eid and user_id=me;
     delete from alibi.notes where event_id=eid and user_id=me;
     delete from alibi.event_people where event_id=eid and user_id=me;
     if remaining=1 then
       -- Only the last owner can erase their own personal record.
       delete from alibi.events where id=eid;
     else
       update alibi.events set revision=revision+1 where id=eid;
       if remaining=2 then
         perform alibi.reduce_event(eid);
       end if;
     end if;
   else
     if coalesce(btrim(facts->>'title'),'')='' or (facts->>'dateStr')::date is null
       or coalesce(facts->>'parent_tag','') not in ('普通模式','演出模式','美食模式','旅行模式','书影音模式')
       or coalesce(jsonb_typeof(audience),'')<>'object'
       or (eid is null and audience='{}'::jsonb and match is null)
       or coalesce(jsonb_typeof(facts->'paths'),'')<>'array'
       or coalesce(jsonb_typeof(payload->'mine'),'')<>'object'
       then raise exception '请填写标题、日期并选择空间'; end if;
     if exists(select 1 from jsonb_array_elements_text(facts->'paths') p(path)
       where split_part(p.path,'/',1)<>me::text and not coalesce((old_event.facts->'paths') ? p.path,false))
       then raise exception '无法添加其他人的图片'; end if;
     if match is not null then
       if decision is not null or coalesce(eid,source_id)=match_id then raise exception '无效的合并请求'; end if;
       if eid is not null and exists(select from alibi.attendance a where a.event_id=eid and a.user_id=me and not(audience ? a.space_id::text))
         then raise exception '请先单独保存分享范围变化'; end if;
       if match_id is not null then
         if exists(select from alibi.merges where person=me and (target in (eid,match_id) or snapshot->>'source'=match_id::text))
           then raise exception '已有合并，请先撤销'; end if;
         if match->>'kind'='local' then
           perform 1 from public.records r where r.id=match_id and r.user_id=me::text and r.type='special'
             and r.edit_version=(match->>'revision')::bigint for update;
         elsif match->>'kind'='shared' then
           perform 1 from alibi.events e join alibi.event_people p on e.id=p.event_id
             where e.id=match_id and p.user_id=me and e.revision=(match->>'revision')::int for update of e;
         else raise exception '无效的原件类型';
         end if;
         if not found then raise exception '原件已变化或不可见，请刷新后重试'; end if;
         select jsonb_build_object('source',match_id,'kind',match->>'kind',
           'before',(select details from alibi.notes where event_id=eid and user_id=me),
           'hidden',eid is not null and not was_visible) into snap;
         if eid is null then
           snap:=snap||jsonb_build_object('before',coalesce(payload->'priorMine','{}')||'{"visible":{},"viewers":{}}');
         end if;
       end if;
       payload:=jsonb_set(payload,'{mine}',(payload->'mine')||'{"visible":{},"viewers":{}}');
     end if;
     if action='save_v3' then
       if audience='{}'::jsonb and (payload->>'hidden')::boolean then raise exception '请选择保存位置'; end if;
       if exists(select from jsonb_each(audience) a where not exists(select from jsonb_array_elements_text(a.value) v where v<>me::text) and not exists(select from alibi.attendance att where att.event_id=eid and att.space_id=a.key::uuid and att.user_id=me and remaining>1)) then raise exception '请为每个空间选择同伴'; end if;
       if eid is not null then
         delete from alibi.attendance where event_id=eid and user_id=me and not(audience ? space_id::text);
         if remaining>1 and not exists(select from alibi.attendance where event_id=eid and user_id=me) then
           prior:=eid;
           delete from alibi.notes where event_id=prior and user_id=me;
           delete from alibi.event_people where event_id=prior and user_id=me;
           update alibi.events set revision=revision+1 where id=prior;
           if remaining=2 then
             perform alibi.reduce_event(prior);
           end if;
           insert into alibi.events(facts,created_at,origin_id) values(facts,old_event.created_at,old_event.origin_id) returning id into eid;
           update alibi.merges set target=eid,snapshot=snapshot-'revision' where target=prior and person=me;
           insert into alibi.event_people(event_id,user_id) values(eid,me);
           remaining:=1;
         end if;
       end if;
     end if;
     if eid is null then
       if source_id is not null then
         select * into source_row from public.records where id=source_id and user_id=me::text and type='special' for update;
         if not found then raise exception '原个人记录不存在或无权转换'; end if;
         if source_row.edit_version is distinct from (payload->>'sourceVersion')::bigint then raise exception '原记录已变化，请刷新后再分享'; end if;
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
     if exists(select from alibi.events x join alibi.attendance a on a.event_id=x.id
       where x.id<>eid and x.origin_id=(select origin_id from alibi.events where id=eid)
       and audience ? a.space_id::text and (audience->a.space_id::text) ? a.user_id::text) then
       raise exception '同源记录仍在目标空间，请勿重复分享';
     end if;
     -- Check for a concurrent insertion missed by the editor's local candidate list.
     if payload ? 'known' and exists(
       select from alibi.events x join alibi.attendance a on a.event_id=x.id
       where a.user_id=me and audience ? a.space_id::text and x.id<>eid
         and not (payload->'known' @> jsonb_build_object(x.id::text,x.revision))
         and x.facts->>'dateStr'=(payload->'facts')->>'dateStr' and x.facts->>'parent_tag'=(payload->'facts')->>'parent_tag'
         and (alibi.norm(x.facts->>'title')=alibi.norm((payload->'facts')->>'title')
          or nullif(x.facts#>>'{extra_data,location,poiId}','')=(payload->'facts')#>>'{extra_data,location,poiId}'
          or nullif(x.facts#>>'{extra_data,poiId}','')=(payload->'facts')#>>'{extra_data,poiId}'))
       then raise exception '空间里刚刚新增或修改了相似记录，请刷新后核对'; end if;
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
     if action='save_v3' then
       update alibi.event_people set hidden=coalesce((payload->>'hidden')::boolean,false) where event_id=eid and user_id=me;
     end if;
     insert into alibi.notes(event_id,user_id,details) values(eid,me,payload->'mine')
       on conflict(event_id,user_id) do update set details=excluded.details;
     if match is not null and match_id is not null then
       if source_row.id is not null then snap:=snap||jsonb_build_object('priorLocal',to_jsonb(source_row)); end if;
       insert into alibi.merges values(me,eid,snap||jsonb_build_object('revision',(select revision from alibi.events where id=eid)));
     end if;
     if source_id is not null and old_event.id is null then
       if exists(select from alibi.merges where person=me and snapshot->>'source'=source_id::text) then raise exception '请先撤销合并'; end if;
       delete from public.records where id=source_id and user_id=me::text and type='special';
     end if;
   end if;
   if decision is not null and action in ('save_v3','visibility') then
     if was_visible or remaining is distinct from (select count(*)::int from alibi.event_people where event_id=eid)
        or remaining<2 or eid is distinct from old_event.id or twin_id=eid
        or not exists(select from alibi.event_people where event_id=eid and user_id=me and not hidden)
        then raise exception '记录状态已变化，请刷新'; end if;
     select e.* into original from alibi.events e join alibi.event_people p on p.event_id=e.id
       where e.id=twin_id and e.origin_id=old_event.origin_id and e.revision=(decision->>'revision')::int
         and p.user_id=me and not p.hidden for update of e;
     if not found or exists(select from alibi.merges where person=me and snapshot->>'source'=twin_id::text)
       then raise exception '同源记录已变化，请刷新'; end if;
     if decision->>'choice' in ('personal','shared') then
       if exists(select from alibi.event_people where event_id=twin_id and user_id<>me)
          or exists(select from alibi.merges where person=me and target in (eid,twin_id))
          or jsonb_typeof(decision->'mine') is distinct from 'object'
          then raise exception '只能合并未关联的独立个人记录'; end if;
       insert into alibi.merges values(me,eid,jsonb_build_object('kind','shared','source',twin_id,
         'before',(select details from alibi.notes where user_id=me and event_id=eid),
         'hidden',true,'revision',(select revision+1 from alibi.events where id=eid)));
       insert into alibi.notes(event_id,user_id,details) values(eid,me,(decision->'mine')||'{"visible":{},"viewers":{}}')
         on conflict(event_id,user_id) do update set details=excluded.details;
       -- Only common facts can change. Never expose private photos or another person's note.
       update alibi.events e set revision=e.revision+1,
         facts=case when decision->>'choice'='personal' then jsonb_set(original.facts,'{paths}',e.facts->'paths') else e.facts end
         where e.id=eid;
     elsif decision->>'choice' is distinct from 'both' then raise exception '请选择合并或保留两条'; end if;
   end if;
   if action in ('save_v3','visibility','merge') then
     if exists(select from alibi.events e join alibi.events twin on twin.origin_id=e.origin_id and twin.id<>eid
       join alibi.event_people mine on mine.event_id=eid and mine.user_id=me
       join alibi.event_people other on other.event_id=twin.id and other.user_id=me
       where e.id=eid and ((not mine.hidden and not other.hidden
         and not (was_visible and eid=old_event.id)
         and not coalesce(decision->>'choice'='both' and twin.id=twin_id,false)
         and not exists(select from alibi.merges where person=me and snapshot->>'source'=twin.id::text))
       or exists(select from alibi.attendance a join alibi.attendance b using(space_id,user_id) where a.event_id=eid and b.event_id=twin.id and a.user_id=me)))
       then raise exception '已有同源记录，请刷新后重新加入日历'; end if;
   end if;
 elsif action is distinct from 'list' then raise exception '未知操作'; end if;
 return coalesce((
   with mine as (select * from alibi.event_people where user_id=me),
   peers as (select a.* from alibi.attendance a join alibi.attendance self
     on self.event_id=a.event_id and self.space_id=a.space_id and self.user_id=me)
   select jsonb_agg(to_jsonb(e)||jsonb_build_object(
    'participant_count',(select count(*) from alibi.event_people p where p.event_id=e.id),
    'hidden',m.hidden,
    'merged',(select jsonb_build_object('source',snapshot->>'source','kind',snapshot->>'kind','changed',e.revision is distinct from (snapshot->>'revision')::int) from alibi.merges where person=me and target=e.id),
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


notify pgrst,'reload schema';
commit;

