import {showNotice,askUser} from './Feedback'
import {chooseOrigin} from './OriginChoice'
import {similar} from './duplicates'
import {useState,useCallback,useEffect,useMemo,useRef,type ReactNode} from 'react'
import {supabase} from '../supabase'
import type {CalendarRecord,EventRecord,RecordTag} from '../types'
import type {Space,Snapshot} from './Spaces'

export type Groups=Record<string,string[]>
type Note={ids?:string[];links?:string[];visible?:Groups;viewers?:Groups;publish?:{tags?:{local:string[];global:string[]};score?:{overall?:number;dishes?:Record<string,number>};thought?:string}}
export type Entry={origin_id?:string;merged?:{source:string;kind:string;changed:boolean};id:string;revision:number;created_at:string;participant_count?:number;hidden?:boolean;facts:Pick<EventRecord,'title'|'dateStr'|'parent_tag'|'color'|'extra_data'>&{paths:string[]};audience:Groups;mine:Note;others:{user:string;space:string;field:string;value:any}[]}
export const isJoint=(e:Entry)=> (e.participant_count??new Set(Object.values(e.audience).flat()).size)>1
type Feed={me:string;spaces:Space[];entries:Entry[];urls:Record<string,string>;error?:string}
const bucket=supabase.storage.from('alibi-shared')
const empty:Feed={me:'',spaces:[],entries:[],urls:{}}
const labels=(tags:RecordTag[],ids:string[],global:boolean)=>tags.filter(t=>ids.includes(t.id)&&t.tag_type!=='function'&&(t.tag_type==='general')===global).map(t=>t.name)

export function useSharedJournal(userId:string|null,tags:RecordTag[],local:CalendarRecord[]){
 const [snapshot,cache]=useState<Snapshot>()
 const [state,setState]=useState(empty)
 const pendingVisibility=useRef(new Map<string,boolean>())
 const sequence=useRef(0)
 const lastFeed=useRef<Feed>(empty)
 const signedAt=useRef(0)
 const feed=state.me===userId?state:empty
 const activeUser=useRef(userId)
 activeUser.current=userId
 const writes=useRef(0)
 const overlappingWrites=useRef(false)
 // The mutation RPC already returns the complete, permission-filtered event list.
 // Publish that authoritative result before resolving any new image URLs.
 const publish=useCallback((entries:Entry[],spaces:Space[],ticket:number,error?:string)=>{
   if(!userId||activeUser.current!==userId||ticket!==sequence.current)return
   const previous=lastFeed.current
   const paths=[...new Set(entries.flatMap(e=>e.facts.paths))]
   const reusable=previous.me===userId&&Date.now()-signedAt.current<300000
   const urls:Record<string,string>={}
   if(reusable)for(const path of paths)if(previous.urls[path])urls[path]=previous.urls[path]
   const next:Feed={me:userId,spaces,entries,urls,error}
   const install=(value:Feed)=>{
     lastFeed.current=value
     setState({...value,entries:value.entries.map(e=>pendingVisibility.current.has(e.id)?{...e,hidden:pendingVisibility.current.get(e.id)}:e)})
   }
   install(next)
   const missing=paths.filter(path=>!urls[path])
   if(!missing.length){if(!paths.length)signedAt.current=Date.now();return}
   const previousSignedAt=reusable?signedAt.current:0
   signedAt.current=Object.keys(urls).length?previousSignedAt:0
   void (async()=>{
     try{
       const signed=await bucket.createSignedUrls(missing,600)
       if(activeUser.current!==userId||ticket!==sequence.current)return
       const resolved={...urls}
       signed.data?.forEach(row=>{if(row.path&&row.signedUrl)resolved[row.path]=row.signedUrl})
       // Reused URLs may be older; never extend their local expiry.
       signedAt.current=Object.keys(urls).length?previousSignedAt:Date.now()
       install({...next,urls:resolved})
     }catch{/* Missing images can be retried by the next refresh. */}
   })()
 },[userId])
 const refresh=useCallback(async(known?:Snapshot)=>{
   if(!userId||activeUser.current!==userId||(!known&&writes.current))return
   const ticket=++sequence.current
   try{
     const [data,result]=await Promise.all([
       known?Promise.resolve(known):supabase.rpc('alibi_spaces',{action:'list'}).then(r=>r.data as Snapshot|undefined),
       supabase.rpc('alibi_events',{action:'list'})
     ])
     if(ticket!==sequence.current||activeUser.current!==userId)return
     if(data?.me!==userId)throw Error()
     cache(prev=>JSON.stringify(prev)===JSON.stringify(data)?prev:data)
     const entries:Entry[]=result.data||[]
     const previous=lastFeed.current
     if(!result.error&&previous.me===userId&&!previous.error&&JSON.stringify(previous.spaces)===JSON.stringify(data.spaces)&&JSON.stringify(previous.entries)===JSON.stringify(entries)&&Date.now()-signedAt.current<300000&&entries.every(e=>e.facts.paths.every(path=>!!previous.urls[path])))return
     publish(entries,data.spaces,ticket,result.error?'共同记录未连接，请检查测试库 shared_record_lifecycle.sql 是否已执行。':undefined)
   }catch{
     if(ticket===sequence.current&&activeUser.current===userId){
       // A transient background failure must not discard recently saved records.
       if(lastFeed.current.me===userId&&!lastFeed.current.error)return
       lastFeed.current={...empty,me:userId,error:'无法加载共享空间，请检查网络并刷新。'}
       setState(lastFeed.current)
     }
   }
 },[userId,publish])
 async function writeEvents(action:string,payload:Record<string,unknown>){
   if(!userId||activeUser.current!==userId)throw Error('请重新登录')
   if(++writes.current>1)overlappingWrites.current=true
   try{
     const {data,error}=await supabase.rpc('alibi_events',{action,payload})
     if(error)throw Error(error.message)
     if(activeUser.current!==userId)return
     // Do not allow a poll started before this commit to overwrite its result.
     const ticket=++sequence.current
     if(!overlappingWrites.current&&Array.isArray(data)&&lastFeed.current.me===userId){
       publish(data as Entry[],lastFeed.current.spaces,ticket)
     }else{
       // Concurrent responses can arrive out of order; fetch once after all writes settle.
       overlappingWrites.current=true
     }
   }finally{
     writes.current--
     if(!writes.current&&overlappingWrites.current){
       overlappingWrites.current=false
       if(activeUser.current===userId)void refresh()
     }
   }
 }
 useEffect(()=>{
   void refresh()
   const focus=()=>{if(!document.hidden)void refresh()}
   window.addEventListener('focus',focus)
   document.addEventListener('visibilitychange',focus)
   const timer=setInterval(focus,8000)
   return ()=>{sequence.current++;clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus)}
 },[refresh])
 const aliases=useMemo(()=>new Map(feed.entries.flatMap(e=>e.merged?[[ (e.merged.kind==='local'?'':'shared:')+e.merged.source,'shared:'+e.id] as const]:[])),[feed.entries])
 const allPersonal=useMemo(()=>feed.entries.map(e=>{
   const {paths,...facts}=e.facts
   const mine=e.mine
   const extra={...facts.extra_data}
   const thought=mine.publish?.thought
   const score=mine.publish?.score
   if(facts.parent_tag==='美食模式'){
     extra.comment=thought
     extra.rating=score?.overall
     extra.dishes=extra.dishes?.map((d:{name:string})=>({...d,rating:score?.dishes?.[d.name]}))
   }else{extra.thought=thought;extra.score=score?.overall}
   extra.linkedRecordIds=mine.links?.map(id=>aliases.get(id)??aliases.get('shared:'+id)??(feed.entries.some(e=>e.id===id)?'shared:'+id:id))
   const applied=tags.filter(t=>t.tag_type==='function'?t.name===facts.parent_tag:mine.ids?.includes(t.id))
   return {...facts,id:'shared:'+e.id,isJoint:isJoint(e),type:'special' as const,createdAt:Date.parse(e.created_at),extra_data:extra,
     reflection:thought,imageUrls:paths.map(path=>feed.urls[path]||'#unavailable-'+path),tagIds:applied.map(t=>t.id),tag_names:applied.map(t=>t.name)}
 }),[feed,tags,aliases])
 const personal=useMemo(()=>allPersonal.filter((r,i)=>!aliases.has(r.id)&&!feed.entries[i].hidden),[allPersonal,feed.entries,aliases])
 const originals=[...local.filter((r):r is EventRecord=>r.type==='special'&&!aliases.has(r.id)&&!feed.entries.some(e=>e.id===r.id)),...personal.filter(r=>!r.isJoint)]
 function origin(entry:Entry|undefined,hidden:boolean){
   if(hidden||!entry?.hidden||entry.merged||!entry.origin_id)return
   return feed.entries.find(e=>e.id!==entry.id&&e.origin_id===entry.origin_id&&!e.hidden&&!aliases.has('shared:'+e.id)&&!isJoint(e)&&!e.merged)
 }
 function describe(r:EventRecord):Entry{
   const {thought,comment,score,rating,dishes,linkedRecordIds,...extra}=r.extra_data||{}
   return {id:r.id,revision:r.editVersion??0,created_at:'',audience:{},others:[],
     facts:{title:r.title,dateStr:r.dateStr,parent_tag:r.parent_tag||'普通模式',color:r.color,paths:[],
       extra_data:{...extra,dishes:dishes?.map((d:{name:string})=>({name:d.name}))}},
     mine:{ids:r.tagIds,links:linkedRecordIds,publish:{
       thought:r.reflection||comment||thought,
       tags:{local:labels(tags,r.tagIds,false),global:labels(tags,r.tagIds,true)},
       score:{overall:rating??score,dishes:Object.fromEntries((dishes||[]).filter((d:{rating:number})=>d.rating).map((d:{name:string;rating:number})=>[d.name,d.rating]))}
     }}}
 }
 type Draft=Pick<Entry,'facts'|'mine'>
 async function match(draft:Draft,entry:Entry|undefined,audience:Groups,hidden:boolean,raw?:EventRecord,files:File[]=[]){
   const current=entry??(raw?.id?describe(raw):undefined)
   const ids=Object.keys(audience)
   const peer=feed.entries.find(e=>e.id!==current?.id&&!aliases.has('shared:'+e.id)&&ids.some(s=>e.audience[s])&&similar(draft.facts,e.facts))
   const own=hidden?undefined:personal.find(r=>r.id!=='shared:'+current?.id&&similar(draft.facts,r))
   const saved=peer??feed.entries.find(e=>'shared:'+e.id===own?.id)
   const localCopy=!saved&&!hidden?originals.find(r=>!r.id.startsWith('shared:')&&r.id!==current?.id&&similar(draft.facts,r)):undefined
   const candidate=saved??(localCopy?describe(localCopy):undefined)
   if(!candidate)return false
   const useCurrent=!!entry&&(!saved||(!isJoint(saved)&&isJoint(entry))||(!peer&&isJoint(entry)))
   const target=useCurrent?entry:candidate
   const source=useCurrent?candidate:current
   const targetRaw:EventRecord|undefined=useCurrent?undefined:localCopy
   const shared=!!ids.length||isJoint(target)
   const currentLabel=entry&&isJoint(entry)?'当前':raw?.id?'个人':'本次'
   const left=useCurrent?candidate:{...candidate,...draft}
   const right=useCurrent?draft:candidate
   const choice=await chooseOrigin(left,right.facts,right.mine,{
     same:!!current?.origin_id&&current.origin_id===candidate.origin_id,
     left:useCurrent?(isJoint(candidate)?'已有':'个人'):currentLabel,
     right:isJoint(target)?'共享':useCurrent?'当前':'已有',shared})
   if(!choice)throw new DOMException('取消','AbortError')
   if(choice.choice==='both')return false
   const chosen=choice.choice==='personal'?left:right
   const paths=[...target.facts.paths]
   async function upload(file:Blob){
     const path=feed.me+'/'+crypto.randomUUID()
     const {error}=await bucket.upload(path,file)
     if(error)throw Error('照片上传失败，未合并')
     paths.push(path)
   }
   for(const url of targetRaw?.imageUrls||[]){
     const res=await fetch(url)
     if(!res.ok)throw Error('原照片读取失败，未合并')
     await upload(await res.blob())
   }
   for(const file of files)await upload(file)
   const groups:Groups={...target.audience}
   for(const [sid,people] of Object.entries(audience))groups[sid]=[...new Set([...(groups[sid]||[]),...people])]
   await writeEvents('resolve_v1',{
     op:crypto.randomUUID(),id:targetRaw?undefined:target.id,revision:target.revision,
     source_id:targetRaw?.id,sourceVersion:targetRaw?.editVersion,priorMine:targetRaw?target.mine:undefined,
     match:source?{id:source.id,revision:source.revision,kind:(useCurrent?localCopy:!entry)?'local':'shared'}:{},
     facts:{...chosen.facts,paths},mine:choice.mine,audience:groups,hidden:hidden&&(useCurrent||!!target.hidden)
   })
   return true
 }
 async function matchPersonal(record:EventRecord,files:File[]){
   return match(describe(record),undefined,{},false,record,files)
 }
 function forSpace(space:string){
   return allPersonal.flatMap((record,i)=>{
     const e=feed.entries[i]
     if(!isJoint(e)||!e.audience[space]||feed.entries.some(t=>t.audience[space]&&t.merged?.source===e.id))return []
     const members=feed.spaces.find(s=>s.id===space)?.members||[]
     const others=e.others.filter(o=>o.space===space)
     const local=new Set<string>(),global=new Set<string>()
     const participants=members.filter(m=>e.audience[space].includes(m.id)).map(m=>{
       const self=m.id===feed.me
       const fields:Note['publish']=self?e.mine.publish:Object.fromEntries(
         others.filter(o=>o.user===m.id).map(o=>[o.field,o.value]))
       const own=self?{local:labels(tags,record.tagIds,false),global:labels(tags,record.tagIds,true)}:fields?.tags
       const localNames=own?.local||[], globalNames=own?.global||[]
       localNames.forEach(t=>local.add(t))
       globalNames.forEach(t=>global.add(t))
       const privateFields=self?['tags','score','thought'].filter(field=>!e.mine.visible?.[space]?.includes(field)||e.audience[space].some(id=>id!==feed.me&&!e.mine.viewers?.[space]?.includes(id))):[]
       return {id:m.id,name:self?m.nickname+'（我）':m.nickname,avatar:m.avatar,self,privateFields,tags:[...localNames,...globalNames],
         thought:fields?.thought,score:fields?.score?.overall,dishes:fields?.score?.dishes}
     }).sort((a,b)=>Number(b.self)-Number(a.self))
     return [{...record,participants,tag_names:[...local],globalTags:[...global]}]
   })
 }
 async function save(record:EventRecord,entry:Entry|undefined,audience:Groups,visible:Groups,files:File[],sourceId?:string,hidden=false){
   if(!feed.me||feed.error)throw Error(feed.error||'请等待空间加载完成')
   const source=origin(entry,hidden)
   if(!source&&await match(describe(record),entry,audience,hidden,sourceId?record:undefined,files))return
   const paths=[...record.imageUrls]
   for(let i=0;i<files.length;i+=3){
     const uploaded=await Promise.all(files.slice(i,i+3).map(async file=>{
       const path=feed.me+'/'+crypto.randomUUID()
       const {error}=await bucket.upload(path,file)
       if(error)throw Error('共同照片上传失败，请重试')
       return path
     }))
     paths.push(...uploaded)
   }
   const {thought,comment,score,rating,dishes,linkedRecordIds,...extra}=record.extra_data
   if(record.parent_tag==='演出模式'&&entry){
     const defaults=entry.facts.extra_data
     for(const key of ['unit','seat','club','type'])if(!(key in extra)&&defaults?.[key])extra[key]=defaults[key]
   }
   const facts={title:record.title,dateStr:record.dateStr,parent_tag:record.parent_tag,color:record.color,paths,
     extra_data:{...extra,dishes:dishes?.map((d:{name:string})=>({name:d.name}))}}
   const mine={ids:record.tagIds,links:linkedRecordIds,visible,viewers:audience,
    publish:{thought:record.reflection,tags:{local:labels(tags,record.tagIds,false),global:labels(tags,record.tagIds,true)},
     score:{overall:rating??score,dishes:Object.fromEntries((dishes||[]).filter((d:{rating:number})=>d.rating).map((d:{name:string;rating:number})=>[d.name,d.rating]))}}}
   const resolution=source?await chooseOrigin(source,facts,mine):undefined
   if(resolution===null)throw new DOMException('取消','AbortError')
   await writeEvents('save_v4',{resolution,sourceVersion:record.editVersion,known:Object.fromEntries(feed.entries.map(e=>[e.id,e.revision])),op:crypto.randomUUID(),hidden,id:entry?.id,source_id:entry?undefined:sourceId,revision:entry?.revision,facts,audience,mine})
 }
 async function setHidden(id:string,hidden:boolean){
   const entry=feed.entries.find(e=>'shared:'+e.id===id)
   if(!entry)throw Error('请刷新后重试')
   if(pendingVisibility.current.has(entry.id))return
   const source=origin(entry,hidden)
   const resolution=source?await chooseOrigin(source,entry.facts,entry.mine):undefined
   if(resolution===null)return
   if(!source&&!hidden&&!entry.merged){
     try{if(await match(entry,entry,{},false))return}
     catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;throw e}
   }
   const previous=!!entry.hidden
   pendingVisibility.current.set(entry.id,hidden)
   const patch=(value:boolean)=>{
     setState(current=>current.me!==userId?current:{...current,
       entries:current.entries.map(e=>e.id===entry.id?{...e,hidden:value}:e)})
   }
   if(!source)patch(hidden)
   try{
     await writeEvents('visibility',{resolution,op:crypto.randomUUID(),id:entry.id,revision:entry.revision,hidden})
     pendingVisibility.current.delete(entry.id)
   }catch(error){
     pendingVisibility.current.delete(entry.id)
     patch(previous)
     throw error
   }
 }
 async function remove(id:string){
   const entry=feed.entries.find(e=>'shared:'+e.id===id)
   if(!entry)return false
   if(!await askUser(isJoint(entry)?'退出后，你将不再看到这条共同记录及自己的评价，其他参与者不受影响。确定退出？':'确定删除自己的这条个人记录？',isJoint(entry)?'退出记录':'删除记录',true))return false
   try{await writeEvents('leave',{op:crypto.randomUUID(),id:entry.id,revision:entry.revision})}
   catch(error){showNotice(error instanceof Error?error.message:'删除失败，请重试');return false}
   return true
 }
 return {...feed,aliases,match,matchPersonal,originals,snapshot:snapshot?.me===userId?snapshot:undefined,personal,allPersonal,refresh,forSpace,save,remove,setHidden,writeEvents}
}
export type Sharing=ReturnType<typeof useSharedJournal>&{space?:Space}
export type SharedJournal=ReturnType<typeof useSharedJournal>&{
 open:(date:Date|null,edit?:{record:CalendarRecord;dateStr:string})=>void
 preview:(url:string)=>void
 modal:(space:Space|undefined,enabled:(name:string)=>boolean)=>ReactNode
}
