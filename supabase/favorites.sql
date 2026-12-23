-- DEV only. Run once after spaces.sql.
begin;
create table alibi.favorites(
 id uuid primary key default gen_random_uuid(),
 space uuid references alibi.spaces on delete restrict,
 people uuid[] not null check(cardinality(people)>0),
 hidden uuid[] not null default '{}',
 name text not null check(length(trim(name)) between 1 and 150),
 category text not null check(length(category) between 1 and 32),
 again boolean not null,
 place jsonb not null check(jsonb_typeof(place)='object' and octet_length(place::text)<8192),
 revision int not null default 1,
 created timestamptz default now(),
 check((space is null)=(cardinality(people)=1))
);
create index favorites_people on alibi.favorites using gin(people);
create table alibi.favorite_categories(
 scope text primary key, items jsonb not null
);
alter table alibi.favorites enable row level security;
alter table alibi.favorite_categories enable row level security;
revoke all on alibi.favorites,alibi.favorite_categories from public,anon,authenticated;

create function alibi.quit_favorite(fid uuid, who uuid) returns void
language plpgsql security definer set search_path='' as $$
declare p uuid[];
begin
 select array_remove(people,who) into p from alibi.favorites where id=fid and space is not null and who=any(people) for update;
 if found then
 update alibi.favorites set people=p,revision=revision+1,
 space=case when cardinality(p)>1 then space end,
 hidden=case when cardinality(p)=1 then '{}'::uuid[] else array_remove(hidden,who) end where id=fid;
 end if;
end $$;
revoke all on function alibi.quit_favorite from public,anon,authenticated;
create function alibi.leave_favorites() returns trigger language plpgsql security definer set search_path='' as $$
declare fid uuid;
begin
 for fid in select id from alibi.favorites where space=old.space_id and old.user_id=any(people) order by id loop
 perform alibi.quit_favorite(fid,old.user_id);
 end loop;
 return old;
end $$;
create trigger leave_favorites after delete on alibi.space_members for each row execute function alibi.leave_favorites();

create function public.alibi_favorites(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); sid uuid:=(payload->>'space')::uuid; fid uuid:=(payload->>'id')::uuid;
 f alibi.favorites; p uuid[]; scope_key text; cat text:=payload->>'category';
begin
 if me is null then raise exception '请登录'; end if;
 scope_key:=coalesce('s'||sid,'u'||me);
 if sid is not null then
 perform 1 from alibi.space_members where space_id=sid and user_id=me for key share;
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
 update alibi.favorites set category=payload->>'replacement',revision=revision+1
 where category=cat and space is not distinct from sid and (sid is not null or people=array[me]);
 end if;
 elsif action<>'list' then
 if sid is not null and action='save' then
 perform 1 from alibi.space_members where space_id=sid for key share;
 end if;
 if fid is not null then
 select * into f from alibi.favorites where id=fid and me=any(people) for update;
 if not found or f.revision is distinct from (payload->>'revision')::int then raise exception '收藏已变动，请刷新'; end if;
 elsif action<>'save' then raise exception '请选择收藏'; end if;
 if action='save' then
 if exists(select from jsonb_each(payload->'place') e where
 (e.key in ('lat','lng') and jsonb_typeof(e.value) not in ('number','null')) or
 (e.key not in ('lat','lng') and jsonb_typeof(e.value) not in ('string','null'))) then raise exception '地点格式错误'; end if;
 select array_agg(distinct x) into p from (select me x union select value::uuid from jsonb_array_elements_text(payload->'people')) q;
 if sid is not null and (cardinality(p)<2 or exists(select from unnest(p) u where not exists(select from alibi.space_members where space_id=sid and user_id=u)))
 then raise exception '请至少选择一名同伴'; end if;
 if sid is null then p:=array[me]; end if;
 if fid is null then
 insert into alibi.favorites(space,people,name,category,again,place) values(sid,p,trim(payload->>'name'),cat,(payload->>'again')::boolean,payload->'place');
 else
 if f.space is not null and (sid is distinct from f.space or not (p @> f.people)) then raise exception '不能移除其他参与者'; end if;
 update alibi.favorites set space=sid,people=p,name=trim(payload->>'name'),category=cat,again=(payload->>'again')::boolean,place=payload->'place',revision=revision+1 where id=fid;
 end if;
 elsif action='hide' and f.space is not null then
 update alibi.favorites set hidden=case when me=any(hidden) then array_remove(hidden,me) else array_append(hidden,me) end where id=fid;
 elsif action='leave' and f.space is not null then perform alibi.quit_favorite(fid,me);
 elsif action='delete' and f.space is null then delete from alibi.favorites where id=fid;
 else raise exception '无权操作'; end if;
 end if;
 return jsonb_build_object('rows',coalesce((select jsonb_agg((to_jsonb(a)-'hidden')||jsonb_build_object('hidden',me=any(a.hidden)) order by created desc)
 from alibi.favorites a where a.people @> array[me] and (a.space is null or exists(select from alibi.space_members where space_id=a.space and user_id=me))),'[]'),
 'cats',(select jsonb_object_agg(scope,items) from alibi.favorite_categories where scope='u'||me or scope in (select 's'||space_id from alibi.space_members where user_id=me)));
end $$;
revoke all on function public.alibi_favorites from public,anon;
grant execute on function public.alibi_favorites to authenticated;
commit;
