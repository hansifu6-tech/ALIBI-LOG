-- DEV only, run once after space_saving.sql. Transactional, no historical deduplication.
begin;
lock table alibi.space_members,alibi.events,alibi.shelf in share row exclusive mode;
alter table public.records add column edit_version bigint not null default 1;
create function alibi.bump_record() returns trigger language plpgsql set search_path='' as $bump$
begin
 new.edit_version:=old.edit_version+1;
 return new;
end $bump$;
create trigger record_version before update on public.records for each row execute function alibi.bump_record();
alter table alibi.events add column origin_id uuid not null default gen_random_uuid();
alter table alibi.shelf add column origin_id uuid not null default gen_random_uuid(), add column enrolled uuid[] not null default '{}';
create index events_origin on alibi.events(origin_id);
create index shelf_origin on alibi.shelf(origin_id);
update alibi.shelf f set enrolled=case when owner_id is not null then array[owner_id] else
 array(select distinct person from alibi.shelf_access where item=f.id and not(person=any(f.hidden))) end;
alter table alibi.event_people alter column hidden set default true;
create table alibi.operations(person uuid references auth.users on delete cascade, op uuid, kind text, primary key(person,op));
create table alibi.merges(person uuid references auth.users on delete cascade, target uuid, snapshot jsonb, primary key(person,target));
alter table alibi.operations enable row level security;
alter table alibi.merges enable row level security;
revoke all on alibi.operations,alibi.merges from public,anon,authenticated;

create function alibi.norm(v text) returns text language sql immutable set search_path='' as $$
 select regexp_replace(lower(normalize(coalesce(v,''),NFKC)),'[[:space:][:punct:]，。！、·]+','','g')
$$;
create function alibi.matches(x alibi.shelf,y alibi.shelf) returns boolean language sql immutable set search_path='' as $$
 select case
 when (x.category in ('影视','演出') or y.category in ('影视','演出')) and alibi.norm(x.name)<>alibi.norm(y.name) then false
 when nullif(x.place->>'poiId','') is not null and nullif(y.place->>'poiId','') is not null then x.place->>'poiId'=y.place->>'poiId'
 when regexp_replace(alibi.norm(x.place->>'city'),'市$','')<>regexp_replace(alibi.norm(y.place->>'city'),'市$','') then false
 when alibi.norm(x.place->>'address')<>alibi.norm(y.place->>'address') then false
 when alibi.norm(x.place->>'name')<>'' and alibi.norm(y.place->>'name')<>'' then alibi.norm(x.place->>'name')=alibi.norm(y.place->>'name')
 else alibi.norm(x.name)=alibi.norm(y.name) and x.category=y.category end
$$;

-- Never turn an untouched invitation into a personal entry.
create function alibi.reduce_event(k uuid) returns void language plpgsql set search_path='' as $$
declare p alibi.event_people; d jsonb;
begin
 if (select count(*) from alibi.event_people where event_id=k)>1 then return; end if;
 delete from alibi.attendance where event_id=k;
 select * into p from alibi.event_people where event_id=k;
 select details into d from alibi.notes where event_id=k and user_id=p.user_id;
 if p.user_id is null or (p.hidden and coalesce(d->'ids','[]')='[]' and coalesce(d->'links','[]')='[]'
    and coalesce(d#>>'{publish,thought}','')='' and coalesce(d#>>'{publish,score,overall}','0') in ('','0')
    and coalesce(d#>'{publish,score,dishes}','{}')='{}' and not exists(select from alibi.merges where target=k and person=p.user_id)) then
   delete from alibi.events where id=k;
 else
   -- Keep divergent personal versions intact; only group identical copies.
   insert into alibi.merges(person,target,snapshot)
     select p.user_id,k,jsonb_build_object('kind','shared','source',e.id)
     from alibi.events e join alibi.event_people u on u.event_id=e.id
     where u.user_id=p.user_id and not u.hidden and e.id<>k
     and (e.origin_id,e.facts)=(select origin_id,facts from alibi.events where id=k)
     and not exists(select from alibi.event_people where event_id=e.id and user_id<>p.user_id)
     and not exists(select from alibi.notes where event_id=e.id)
     and not exists(select from alibi.merges where person=p.user_id and (target=e.id or snapshot->>'source'=e.id::text))
     order by e.created_at limit 1 on conflict do nothing;
   update alibi.event_people set hidden=false where event_id=k;
   update alibi.notes set details=details||'{"visible":{},"viewers":{}}' where event_id=k;
 end if;
end $$;

-- When a space membership ends, keep personal work but revoke shared access.
create function alibi.depart_events() returns trigger language plpgsql security definer set search_path='' as $$
declare e alibi.events; k uuid;
begin
 for e in select a.* from alibi.events a join alibi.attendance b on b.event_id=a.id
 where b.user_id=old.user_id and b.space_id=old.space_id order by a.id for update of a loop
   delete from alibi.attendance where event_id=e.id and user_id=old.user_id and space_id=old.space_id;
   update alibi.events set revision=revision+1 where id=e.id;
   if not exists(select from alibi.attendance where event_id=e.id and user_id=old.user_id) then
     insert into alibi.events(facts,created_at,origin_id) values(e.facts,e.created_at,e.origin_id) returning id into k;
     update alibi.merges set target=k,snapshot=snapshot-'revision' where person=old.user_id and target=e.id;
     update alibi.event_people set event_id=k where event_id=e.id and user_id=old.user_id;
     update alibi.notes set event_id=k where event_id=e.id and user_id=old.user_id;
     perform alibi.reduce_event(k);
   end if;
   perform alibi.reduce_event(e.id);
 end loop;
 return old;
end $$;
create trigger before_event_departure before delete on alibi.space_members for each row execute function alibi.depart_events();


create or replace function alibi.reduce_shelf(fid uuid) returns void language plpgsql set search_path='' as $$
declare p uuid[];
begin
 select array_agg(distinct person) into p from alibi.shelf_access where item=fid;
 if p is null then delete from alibi.shelf where id=fid and owner_id is null;
 elsif cardinality(p)=1 then
   if not exists(select from alibi.shelf where id=fid and p[1]=any(enrolled)) then
     delete from alibi.shelf where id=fid; return;
   end if;
   delete from alibi.shelf_spaces where item=fid;
   update alibi.shelf set owner_id=p[1],hidden='{}',revision=revision+1 where id=fid;
 else
   update alibi.shelf set revision=revision+1 where id=fid;
 end if;
end $$;
revoke all on function alibi.reduce_shelf from public,anon,authenticated;

create or replace function alibi.on_shelf_departure() returns trigger language plpgsql security definer set search_path='' as $$
declare fid uuid;
begin
 for fid in select a.id from alibi.shelf a join alibi.shelf_spaces b on a.id=b.item
   where b.sid=old.space_id and not(old.user_id=any(b.excluded)) order by a.id for update of a loop
   if not exists(select from alibi.shelf_access where item=fid and person=old.user_id) then
     insert into alibi.shelf(owner_id,name,category,again,place,created,origin_id,enrolled)
      select old.user_id,name,category,again,place,created,origin_id,array[old.user_id] from alibi.shelf where id=fid and old.user_id=any(enrolled) and exists(select from auth.users where id=old.user_id);
   end if;
   if not exists(select from alibi.shelf_access where item=fid and person=old.user_id) then
     update alibi.shelf set enrolled=array_remove(enrolled,old.user_id) where id=fid;
   end if;
   perform alibi.reduce_shelf(fid);
 end loop;
 return old;
end $$;
create or replace function public.alibi_shelf(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); scope_id uuid:=(payload->>'space')::uuid; fid uuid:=(payload->>'id')::uuid;
 cur alibi.shelf; f alibi.shelf; targets uuid[]; previous uuid[]; scope_key text; cat text:=payload->>'category';
 personal boolean:=not coalesce((payload->>'hidden')::boolean,false);
begin
 if me is null then raise exception '请登录'; end if;
 if action<>'list' then
   perform pg_advisory_xact_lock(91704,2);
   if payload ? 'op' then
     insert into alibi.operations values(me,(payload->>'op')::uuid,'shelf') on conflict do nothing;
     if not found then action:='list'; end if;
   end if;
 end if;
 if action='save_v4' then action:='save'; end if;
 scope_key:=coalesce('s'||scope_id,'u'||me);
 if scope_id is not null then
 perform 1 from alibi.space_members where space_id=scope_id and user_id=me for key share;
 if not found then raise exception '无空间权限'; end if;
 end if;
 if action='categories' then
 if jsonb_typeof(payload->'items') is distinct from 'array' or length((payload->'items')::text)>16000
 or exists(select from jsonb_array_elements(payload->'items') c where jsonb_typeof(c->'name') is distinct from 'string'
 or jsonb_typeof(c->'icon') is distinct from 'string' or jsonb_typeof(c->'color') is distinct from 'string' or coalesce(length(trim(c->>'name')),0) not between 1 and 32
 or coalesce(length(c->>'icon'),0) not between 1 and 24 or coalesce(c->>'color','') !~ '^#[0-9a-fA-F]{6}$')
 or not exists(select from jsonb_array_elements(payload->'items') c where c->>'name'='其他')
 then raise exception '类别格式错误'; end if;
 insert into alibi.favorite_categories values(scope_key,payload->'items')
 on conflict(scope) do update set items=excluded.items;
 if cat is not null then
 if not exists(select from jsonb_array_elements(payload->'items') c where c->>'name'=payload->>'replacement') then raise exception '目标类别不存在'; end if;

 update alibi.shelf a set category=payload->>'replacement',revision=revision+1
 where category=cat and ((scope_id is null and owner_id=me) or exists(
 select from alibi.shelf_access b where b.item=a.id and b.sid=(payload->>'space')::uuid and b.person=me));
 end if;
 elsif action in ('save','delete','link','unlink','visibility') then
 if fid is not null then
   select * into f from alibi.shelf where id=fid for update;
   select array_agg(x.sid) into previous from alibi.shelf_access x where x.item=fid and person=me;
   if f.id is null or (f.owner_id is distinct from me and previous is null) or f.revision is distinct from (payload->>'revision')::int
   then raise exception '收藏已变化或无权访问，请刷新'; end if;
 end if;
 if action='visibility' then
   if previous is null then raise exception '该收藏已经不在共享空间'; end if;
   update alibi.shelf set enrolled=case when personal then array_append(array_remove(enrolled,me),me) else array_remove(enrolled,me) end where id=fid;
 elsif action in ('link','unlink') then
   if action='link' then
     insert into alibi.shelf_links values(me,fid,payload->>'record') on conflict do nothing;
   else
     delete from alibi.shelf_links where person=me and item=fid and record_id=payload->>'record';
   end if;
 elsif action='delete' then
   if fid is null then raise exception '请选择收藏'; end if;
   if f.owner_id=me then delete from alibi.shelf where id=fid;
   else
     update alibi.shelf_spaces x set excluded=array_append(x.excluded,me) where item=fid and x.sid=any(previous);
     update alibi.shelf set enrolled=array_remove(enrolled,me) where id=fid;
     perform alibi.reduce_shelf(fid);
   end if;
 else
   if exists(select from jsonb_each(payload->'place') e where
    (e.key in ('lat','lng') and jsonb_typeof(e.value) not in ('number','null')) or
    (e.key not in ('lat','lng') and jsonb_typeof(e.value) not in ('string','null'))) then raise exception '地点格式错误'; end if;
   targets:=array(select distinct value::uuid from jsonb_array_elements_text(payload->'spaces'));
   if not personal and cardinality(targets)=0 then raise exception '请选择保存位置'; end if;
   perform 1 from alibi.space_members m where m.space_id=any(targets) and m.user_id=me for key share;
   if exists(select from unnest(targets) t where not exists(select from alibi.space_members where space_id=t and user_id=me))
     then raise exception '无空间权限'; end if;
   if exists(select from alibi.shelf a join alibi.shelf_spaces ss on ss.item=a.id
     where ss.sid=any(targets) and a.id<>fid and a.origin_id=f.origin_id and
     exists(select from alibi.shelf_access where item=a.id and sid=ss.sid)) then
     raise exception '同源收藏仍在该空间，请勿重复分享';
   end if;
   if previous is not null then
     update alibi.shelf_spaces x set excluded=array_append(x.excluded,me)
       where item=fid and x.sid=any(previous) and not(x.sid=any(targets));
     if not(previous && targets) then
       update alibi.shelf set enrolled=array_remove(enrolled,me) where id=fid;
     perform alibi.reduce_shelf(fid);
       fid:=null;
     end if;
   end if;
   if fid is null then
    insert into alibi.shelf(name,category,again,place,owner_id)
    values(trim(payload->>'name'),cat,(payload->>'again')::boolean,payload->'place',me) returning id into fid;
   else
    update alibi.shelf set name=trim(payload->>'name'),category=cat,again=(payload->>'again')::boolean,
      place=payload->'place',revision=revision+1 where id=fid;
   end if;
   if f.id is not null and f.id<>fid then
     update alibi.shelf set origin_id=f.origin_id,created=f.created where id=fid;
   end if;
   insert into alibi.shelf_spaces as x(item,sid) select fid,t from unnest(targets) t
     on conflict(item,sid) do update set excluded=array_remove(x.excluded,me);
   update alibi.shelf set owner_id=case when cardinality(targets)=0 then me end,
     enrolled=case when personal then array_append(array_remove(enrolled,me),me) else array_remove(enrolled,me) end where id=fid;
 end if;
 if action in ('save','visibility') then
   select * into cur from alibi.shelf where id=fid;
   if exists(select from alibi.shelf a where a.id<>fid and (a.origin_id=cur.origin_id or alibi.matches(a,cur))
    and ((personal and (a.owner_id=me or (me=any(a.enrolled) and exists(select from alibi.shelf_access where item=a.id and person=me))))
     or exists(select from alibi.shelf_access x where x.item=a.id and x.person=me and x.sid=any(targets)))) then
     raise exception '目标空间已有相同收藏，请使用已有条目。';
   end if;
 end if;
 elsif action is distinct from 'list' then raise exception '未知操作'; end if;
 return jsonb_build_object('rows',coalesce((select jsonb_agg((to_jsonb(a)-'enrolled'-'hidden'-'owner_id')||
  jsonb_build_object('links',array(select record_id from alibi.shelf_links l where l.person=me and l.item=a.id),'hidden',not(me=any(a.enrolled)),'spaces',coalesce(b.ids,'{}'::uuid[]),'space',b.ids[1]) order by a.created desc)
  from alibi.shelf a left join (select item,array_agg(x.sid order by x.sid) ids from alibi.shelf_access x where person=me group by item) b on b.item=a.id
  where a.owner_id=me or b.ids is not null),'[]'),
 'cats',(select jsonb_object_agg(scope,items) from alibi.favorite_categories where scope='u'||me or scope in (select 's'||space_id from alibi.space_members where user_id=me)));
end $$;
revoke all on function public.alibi_shelf(text,jsonb) from public,anon;
grant execute on function public.alibi_shelf(text,jsonb) to authenticated;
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
 if action='save_v4' then action:='save_v3'; end if;
 if action in ('save','save_v2') then raise exception '请刷新后重试'; end if;
 if action in ('merge','undo','save_v3','leave','visibility','delete') then
   if eid is not null then
     select * into old_event from alibi.events where id=eid for update;
     if not exists(select 1 from alibi.event_people where event_id=eid and user_id=me)
       then raise exception '无权访问或记录已删除'; end if;
     if (action<>'visibility' or payload ? 'revision') and old_event.revision is distinct from (payload->>'revision')::int
       then raise exception '记录已被修改，请重新打开后再操作'; end if;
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
       or coalesce(facts->>'parent_tag','') not in ('普通模式','演出模式','美食模式','旅行模式')
       or coalesce(jsonb_typeof(audience),'')<>'object'
       or (eid is null and audience='{}'::jsonb)
       or coalesce(jsonb_typeof(facts->'paths'),'')<>'array'
       or coalesce(jsonb_typeof(payload->'mine'),'')<>'object'
       then raise exception '请填写标题、日期并选择空间'; end if;
     if exists(select 1 from jsonb_array_elements_text(facts->'paths') p(path)
       where split_part(p.path,'/',1)<>me::text and not coalesce((old_event.facts->'paths') ? p.path,false))
       then raise exception '无法添加其他人的图片'; end if;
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
     if source_id is not null and old_event.id is null then
       if exists(select from alibi.merges where person=me and snapshot->>'source'=source_id::text) then raise exception '请先撤销合并'; end if;
       delete from public.records where id=source_id and user_id=me::text and type='special';
     end if;
   end if;
   if action in ('save_v3','visibility','merge') then
     if exists(select from alibi.events e join alibi.events twin on twin.origin_id=e.origin_id and twin.id<>eid
       join alibi.event_people mine on mine.event_id=eid and mine.user_id=me
       join alibi.event_people other on other.event_id=twin.id and other.user_id=me
       where e.id=eid and ((not mine.hidden and not other.hidden and not exists(select from alibi.merges where person=me and target=eid and snapshot->>'source'=twin.id::text))
       or exists(select from alibi.attendance a join alibi.attendance b using(space_id,user_id) where a.event_id=eid and b.event_id=twin.id and a.user_id=me)))
       then raise exception '已有同源记录，请在共同记录编辑页合并个人原件'; end if;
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

