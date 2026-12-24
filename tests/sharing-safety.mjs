// Run with Node 22+ and @electric-sql/pglite installed. No network or project credentials.
const sql=name=>fs.readFileSync(new URL('../supabase/'+name+'.sql',import.meta.url),'utf8')
import {PGlite} from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const db=new PGlite()
const [a,b,c,s,t]=Array.from({length:5},()=>crypto.randomUUID())
try{
await db.exec(`create role authenticated;create role anon;create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('app.me')::uuid$$;create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}'),('${c}');create table public.records(id uuid,user_id text,type text, content text,mood text,extra_data jsonb, created_at timestamptz);create schema alibi;create table alibi.spaces(id uuid primary key);create table alibi.space_members(space_id uuid,user_id uuid,primary key(space_id,user_id));insert into alibi.spaces values ('${s}'),('${t}');insert into alibi.space_members values ('${s}','${a}'),('${s}','${b}'),('${t}','${a}'),('${t}','${c}');`)
await db.exec(['shared_events','shared_record_lifecycle','favorites','space_saving'].map(n=>sql(n).replace(/insert into storage.buckets[^]*$/,'commit;')).join('\n'))
async function call(user,action='list',payload={},name='alibi_shelf'){
 await db.exec(`set app.me='${user}'; set role authenticated`)
 let result=(await db.query('select public.'+name+'($1,$2) as x',[action,JSON.stringify(payload)])).rows[0].x
 return result.rows||result
}

const event=(u,x='list',p={})=>call(u,x,p,'alibi_events')
const draft={facts:{title:'day',dateStr:'2026-12-01',parent_tag:'普通模式',paths:[]},audience:{[s]:[a,b]},hidden:false,mine:{}}
const fav={spaces:[s],hidden:false,name:'Cafe',category:'美食',again:true,place:{poiId:'a'}}
await call(a,'save',{...fav,name:'Old',place:{}})
await db.exec("reset role")
await db.exec(sql('sharing_safety'))
await db.exec(sql('origin_choice'))
assert.equal((await call(b))[0].hidden,false)
const op=crypto.randomUUID()
let [e]=await event(a,'save_v3',{...draft,op})
assert.equal((await event(a,'save_v3',{...draft,op})).length,1)
assert.equal((await event(b))[0].hidden,true)
assert.equal((await event(c)).length,0)
await assert.rejects(event(c,'visibility',{id:e.id,hidden:false}))
await event(b,'visibility',{id:e.id,hidden:false})
let [solo]=await event(a,'save_v3',{...e,audience:{}})
assert.equal(solo.origin_id,e.origin_id)
let [shared]=await event(a,'save_v3',{...solo,audience:draft.audience})
assert.equal((await event(b)).filter(x=>!x.hidden).length,1)
await assert.rejects(event(b,'visibility',{id:shared.id,hidden:false}))
let original=(await event(b)).find(x=>x.id===e.id)
const resolution={id:e.id,revision:original.revision,choice:'both'}
const add={id:shared.id,revision:shared.revision,hidden:false,resolution}
await assert.rejects(event(b,'visibility',{...add,resolution:{...resolution,revision:0}}))
assert.equal((await event(b,'visibility',add)).filter(x=>!x.hidden).length,2)
await event(b,'visibility',{id:shared.id,hidden:true})
const merged=await event(b,'visibility',{...add,resolution:{...resolution,choice:'personal',mine:{publish:{thought:'secret'}}}})
assert.equal(merged.find(x=>x.id===shared.id).merged.source,e.id)
assert.equal((await event(a))[0].others.length,0)
await event(b,'undo',merged.find(x=>x.id===shared.id))
shared=(await event(a))[0]
const saved=(await event(b,'save_v4',{...shared,facts:{...shared.facts,title:'shared title'},resolution:{...resolution,choice:'shared',mine:{}}})).find(x=>x.id===shared.id)
assert.equal(saved.facts.title,'shared title')
assert.equal(saved.merged.source,e.id)
await event(b,'undo',saved)
shared=(await event(a))[0]
console.log('keep both, stale copy, private notes, edit and shortcut merge ok')
let joined=await event(b,'merge',{id:shared.id,revision:shared.revision,source_id:e.id,kind:'shared',sourceRevision:(await event(b)).find(x=>x.id===e.id).revision,mine:{publish:{thought:'secret'}}})
assert.equal((await event(a))[0].others.length,0)
let target=joined.find(x=>x.merged)
await event(b,'undo',{id:target.id,revision:target.revision})
assert.equal((await event(b)).filter(x=>!x.hidden).length,1)
console.log('events ok')
let f=(await call(a,'save',fav)).find(x=>x.name==='Cafe')
assert.equal((await call(b)).find(x=>x.id===f.id).hidden,true)
await assert.rejects(call(a,'save',{...fav,name:'alias'}))
await call(b,'visibility',{...f,hidden:false})
let fa=(await call(a,'save',{...f,spaces:[]})).find(x=>x.name==='Cafe')
assert.equal(fa.origin_id,f.origin_id)
await call(a,'save',{...fa,spaces:[s]})
assert.equal((await call(b)).filter(x=>x.name==='Cafe'&&!x.hidden).length,1)
await call(a,'delete',(await call(a)).find(x=>x.name==='Cafe'))
assert.equal((await call(b)).filter(x=>x.name==='Cafe').length,1)
console.log('shelf ok')
const raw=crypto.randomUUID()
await db.exec(`reset role; insert into public.records(id,user_id,type,content,mood,extra_data,created_at) values ('${raw}','${b}','special','old','2026-12-01','{}',now())`)
let another=(await event(a,'save_v3',{...draft,audience:{[s]:[a,b],[t]:[a,c]}})).find(x=>x.participant_count===3)
assert.equal((await event(c)).length,1)
const merge={id:another.id,revision:another.revision,source_id:raw,kind:'local',sourceVersion:1,title:'old',dateStr:'2026-12-01',extra:{},mine:{publish:{thought:'private'}}}
await assert.rejects(event(c,'merge',merge))
let current=(await event(b,'merge',merge)).find(x=>x.id===another.id)
await assert.rejects(event(a,'leave',another))
assert.deepEqual((await event(c))[0].others,[])
await event(a,'save_v3',{...current,mine:{},audience:{[s]:[a,b],[t]:[a,c]},facts:{...current.facts,title:'changed'}})
current=(await event(b)).find(x=>x.id===another.id)
assert.ok(current.merged.changed)
await event(b,'undo',current)
assert.equal((await event(b)).find(x=>x.id===another.id).mine.publish.thought,'private')
await db.exec(`reset role; delete from alibi.space_members where user_id='${b}'`)
assert.equal((await event(b)).filter(x=>x.participant_count>1).length,0)
assert.equal((await event(c))[0].participant_count,2)
assert.ok((await event(b)).some(x=>x.mine.publish?.thought==='private'))
await event(c,'leave',(await event(c))[0])
assert.equal((await event(c)).length,0)
console.log('membership, privacy, guarded undo ok')
const fresh={...draft,audience:{[t]:[a,c]},known:{},facts:{...draft.facts,title:'new item'}}
await event(a,'save_v4',fresh)
await assert.rejects(event(c,'save_v4',fresh))
await db.exec(`reset role; update public.records set content='later',user_id='${a}' where id='${raw}'`)
await assert.rejects(event(a,'save_v4',{...fresh,source_id:raw,sourceVersion:1}))
await event(a,'save_v4',{...fresh,known:undefined,source_id:raw,sourceVersion:2})
const show={...fav,category:'影视',name:'first movie',spaces:[t]}
await call(a,'save_v4',show)
await call(c,'save_v4',{...show,name:'second movie'})
await assert.rejects(call(c,'save_v4',show))
console.log('race guard, conversion and venue ok')
}catch(e){console.log(e.message,e.where,e.position,e.stack?.slice(0,300));process.exitCode=1}
await db.close()
