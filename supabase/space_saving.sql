-- Run once on dev after favorites.sql and shared_record_lifecycle.sql.
-- Existing shared favorites become visible to all current and future space members.
begin;
lock table alibi.space_members,alibi.favorites in share row exclusive mode;
revoke execute on function public.alibi_favorites(text,jsonb) from authenticated,anon,public;
drop trigger leave_favorites on alibi.space_members;
-- Preserve the original table as a read-only snapshot for migration review.
create table alibi.shelf (
 id uuid primary key default gen_random_uuid(), created timestamptz default now(), revision int not null default 1,
 owner_id uuid references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 150),
 category text not null check(length(trim(category)) between 1 and 32),
 again boolean not null, place jsonb not null check(jsonb_typeof(place)='object' and octet_length(place::text)<8192),
 hidden uuid[] not null default '{}'
);
create table alibi.shelf_spaces(
 item uuid references alibi.shelf on delete cascade,
 sid uuid references alibi.spaces on delete cascade,
 excluded uuid[] not null default '{}', primary key(item,sid)
);
create index shelf_by_space on alibi.shelf_spaces(sid);
alter table alibi.shelf enable row level security;
alter table alibi.shelf_spaces enable row level security;
revoke all on alibi.shelf,alibi.shelf_spaces from public,anon,authenticated;
insert into alibi.shelf(id,created,revision,owner_id,name,category,again,place,hidden)
 select id,created,revision,case when space is null then people[1] end,name,category,again,place,hidden from alibi.favorites;
insert into alibi.shelf_spaces(item,sid) select id,space from alibi.favorites where space is not null;

create view alibi.shelf_access as
 select s.item,s.sid,m.user_id as person from alibi.shelf_spaces s
 join alibi.space_members m on m.space_id=s.sid where not (m.user_id=any(s.excluded));
revoke all on alibi.shelf_access from public,anon,authenticated;

create function alibi.reduce_shelf(fid uuid) returns void language plpgsql set search_path='' as $$
declare p uuid[];
begin
 select array_agg(distinct person) into p from alibi.shelf_access where item=fid;
 if p is null then delete from alibi.shelf where id=fid and owner_id is null;
 elsif cardinality(p)=1 then
   delete from alibi.shelf_spaces where item=fid;
   update alibi.shelf set owner_id=p[1],hidden='{}',revision=revision+1 where id=fid;
 else
   update alibi.shelf set revision=revision+1 where id=fid;
 end if;
end $$;
revoke all on function alibi.reduce_shelf from public,anon,authenticated;

create function alibi.on_shelf_departure() returns trigger language plpgsql security definer set search_path='' as $$
declare fid uuid;
begin
 for fid in select a.id from alibi.shelf a join alibi.shelf_spaces b on a.id=b.item
   where b.sid=old.space_id and not(old.user_id=any(b.excluded)) order by a.id for update of a loop
   if not exists(select from alibi.shelf_access where item=fid and person=old.user_id) then
     insert into alibi.shelf(owner_id,name,category,again,place,created)
      select old.user_id,name,category,again,place,created from alibi.shelf where id=fid and exists(select from auth.users where id=old.user_id);
   end if;
   perform alibi.reduce_shelf(fid);
 end loop;
 return old;
end $$;
create trigger shelf_member_left after delete on alibi.space_members for each row execute function alibi.on_shelf_departure();

-- Personal links are scoped to the viewer. The client intersects IDs with its authorized feed.
create table alibi.shelf_links(
 person uuid references auth.users on delete cascade,item uuid references alibi.shelf on delete cascade,
 record_id text check(length(record_id) between 1 and 80),primary key(person,item,record_id)
);
alter table alibi.shelf_links enable row level security;
revoke all on alibi.shelf_links from public,anon,authenticated;

create function public.alibi_shelf(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); scope_id uuid:=(payload->>'space')::uuid; fid uuid:=(payload->>'id')::uuid;
 f alibi.shelf; targets uuid[]; previous uuid[]; scope_key text; cat text:=payload->>'category';
 personal boolean:=not coalesce((payload->>'hidden')::boolean,false);
begin
 if me is null then raise exception '请登录'; end if;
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
 elsif action in ('save','delete','link','unlink') then
 if fid is not null then
   select * into f from alibi.shelf where id=fid for update;
   select array_agg(x.sid) into previous from alibi.shelf_access x where x.item=fid and person=me;
   if f.id is null or (f.owner_id is distinct from me and previous is null) or f.revision is distinct from (payload->>'revision')::int
   then raise exception '收藏已变化或无权访问，请刷新'; end if;
 end if;
 if action in ('link','unlink') then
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
   if previous is not null then
     update alibi.shelf_spaces x set excluded=array_append(x.excluded,me)
       where item=fid and x.sid=any(previous) and not(x.sid=any(targets));
     if not(previous && targets) then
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
   insert into alibi.shelf_spaces as x(item,sid) select fid,t from unnest(targets) t
     on conflict(item,sid) do update set excluded=array_remove(x.excluded,me);
   update alibi.shelf set owner_id=case when cardinality(targets)=0 then me end,
     hidden=case when personal then array_remove(hidden,me) else array_append(array_remove(hidden,me),me) end where id=fid;
 end if;
 elsif action is distinct from 'list' then raise exception '未知操作'; end if;
 return jsonb_build_object('rows',coalesce((select jsonb_agg((to_jsonb(a)-'hidden'-'owner_id')||
  jsonb_build_object('links',array(select record_id from alibi.shelf_links l where l.person=me and l.item=a.id),'hidden',me=any(a.hidden),'spaces',coalesce(b.ids,'{}'::uuid[]),'space',b.ids[1]) order by a.created desc)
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
 prior uuid;
begin
 if me is null then raise exception '请先登录'; end if;
 if action in ('save','save_v2','save_v3','leave','visibility','delete') then
   if eid is not null then
     select * into old_event from alibi.events where id=eid for update;
     if not exists(select 1 from alibi.event_people where event_id=eid and user_id=me)
       then raise exception '无权访问或记录已删除'; end if;
     if action<>'visibility' and old_event.revision is distinct from (payload->>'revision')::int
       then raise exception '记录已被修改，请重新打开后再操作'; end if;
     select count(*) into remaining from alibi.event_people where event_id=eid;
   elsif action not in ('save','save_v2','save_v3') then raise exception '缺少记录 ID'; end if;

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
             delete from alibi.attendance where event_id=prior;
             update alibi.event_people set hidden=false where event_id=prior;
           end if;
           insert into alibi.events(facts,created_at) values(facts,old_event.created_at) returning id into eid;
           insert into alibi.event_people(event_id,user_id) values(eid,me);
           remaining:=1;
         end if;
       end if;
     end if;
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
     if action='save_v3' then
       update alibi.event_people set hidden=coalesce((payload->>'hidden')::boolean,false) where event_id=eid and user_id=me;
     end if;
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


notify pgrst,'reload schema';
commit;
