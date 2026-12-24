-- DEV only. Run after sharing_safety.sql. Safe to rerun for RPC updates. Keep originals private.
begin;
create table if not exists alibi.favorite_merge_history(
 person uuid references auth.users on delete cascade,
 merged_at timestamptz not null default now(),
 original jsonb not null, destination jsonb not null
);
alter table alibi.favorite_merge_history enable row level security;
revoke all on alibi.favorite_merge_history from public,anon,authenticated;
create or replace function public.alibi_shelf(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); scope_id uuid:=(payload->>'space')::uuid; fid uuid:=(payload->>'id')::uuid;
 src alibi.shelf; choice text:=payload->>'prefer';
 cur alibi.shelf; f alibi.shelf; targets uuid[]; previous uuid[]; scope_key text; cat text:=payload->>'category';
 personal boolean:=not coalesce((payload->>'hidden')::boolean,false);
begin
 if me is null then raise exception '请登录'; end if;
 if action<>'list' then
   perform pg_advisory_xact_lock(91704,2);
   if payload ? 'op' then
     insert into alibi.operations values(me,(payload->>'op')::uuid,'shelf') on conflict do nothing;
     if not found then action:='list'; choice:=null; end if;
   end if;
 end if;
 if action='merge_favorite' then
   if choice is null then raise exception '请选择合并版本'; end if;
   action:=case when payload ? 'spaces' then 'save' else 'visibility' end;
 elsif choice is not null then raise exception '请更新页面后重新合并';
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
 if choice is not null then
   if previous is null or not personal or me=any(f.enrolled) or choice not in ('auto','personal','shared')
      then raise exception '收藏状态已变化，请刷新'; end if;
   select * into src from alibi.shelf a where a.id=(payload->>'personalId')::uuid and a.id<>fid
     and a.revision=(payload->>'personalRevision')::int
     and (a.owner_id=me or (me=any(a.enrolled) and exists(select from alibi.shelf_access where item=a.id and person=me))) for update;
   if not found or not (src.origin_id=f.origin_id or alibi.matches(src,f)) then raise exception '个人收藏已变化，请刷新后核对'; end if;
 end if;
 if action='visibility' then
   if previous is null then raise exception '该收藏已经不在共享空间'; end if;
   -- Match against the caller's current personal shelf, never another member's.
   if personal and choice is null and payload->>'resolve'='true' and not (me=any(f.enrolled)) then
     select a.* into src from alibi.shelf a
       where a.id<>fid and (a.owner_id=me or (me=any(a.enrolled) and exists(
         select from alibi.shelf_access x where x.item=a.id and x.person=me)))
       and (a.origin_id=f.origin_id or alibi.matches(a,f))
       order by (a.origin_id=f.origin_id) desc, a.created, a.id limit 1 for update;
     if found then
       if (src.name,src.category,src.again,src.place) is distinct from (f.name,f.category,f.again,f.place) then
         return public.alibi_shelf('list','{}'::jsonb)||jsonb_build_object('matchId',src.id);
       end if;
       choice:='auto';
     end if;
   end if;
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
 if choice is not null then
   select * into cur from alibi.shelf where id=fid;
   if fid<>f.id or cur.owner_id is not null or not (src.origin_id=cur.origin_id or alibi.matches(src,cur))
     then raise exception '请先保存分享范围或地点变化'; end if;
   if choice='auto' and (src.name,src.category,src.again,src.place) is distinct from (cur.name,cur.category,cur.again,cur.place)
     then raise exception '两条收藏有差异，请选择保留的版本'; end if;
   insert into alibi.favorite_merge_history(person,original,destination) values(me,
     to_jsonb(src)-'enrolled'-'hidden'-'owner_id',to_jsonb(f)-'enrolled'-'hidden'-'owner_id');
   if choice='personal' then
     update alibi.shelf set name=src.name,category=src.category,again=src.again,place=src.place,
       revision=revision+1 where id=fid;
   end if;
   insert into alibi.shelf_links(person,item,record_id)
     select me,fid,l.record_id from alibi.shelf_links l where l.item=src.id and l.person=me on conflict do nothing;
   if src.owner_id=me then
     delete from alibi.shelf where id=src.id and owner_id=me;
   else
     -- If the personal entry comes from a different space, leave that space untouched.
     update alibi.shelf set enrolled=array_remove(enrolled,me) where id=src.id;
   end if;
   targets:=array(select sid from alibi.shelf_access where item=fid and person=me);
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
 return jsonb_build_object('resolveFavorites',true,'merged',choice is not null,'rows',coalesce((select jsonb_agg((to_jsonb(a)-'enrolled'-'hidden'-'owner_id')||
  jsonb_build_object('links',array(select record_id from alibi.shelf_links l where l.person=me and l.item=a.id),'hidden',not(me=any(a.enrolled)),'spaces',coalesce(b.ids,'{}'::uuid[]),'space',b.ids[1]) order by a.created desc)
  from alibi.shelf a left join (select item,array_agg(x.sid order by x.sid) ids from alibi.shelf_access x where person=me group by item) b on b.item=a.id
  where a.owner_id=me or b.ids is not null),'[]'),
 'cats',(select jsonb_object_agg(scope,items) from alibi.favorite_categories where scope='u'||me or scope in (select 's'||space_id from alibi.space_members where user_id=me)));
end $$;
revoke all on function public.alibi_shelf(text,jsonb) from public,anon;
grant execute on function public.alibi_shelf(text,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
