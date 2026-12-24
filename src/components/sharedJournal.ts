import {showNotice,askUser} from './Feedback'
import {chooseOrigin} from './OriginChoice'
import {similar,allowDuplicate} from './duplicates'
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
 const refresh=useCallback(async(known?:Snapshot)=>{
   if(!userId)return
   const ticket=++sequence.current
   try{
     const data:Snapshot|undefined=known??(await supabase.rpc('alibi_spaces',{action:'list'})).data
     if(ticket!==sequence.current)return
     if(data?.me!==userId)throw Error()
     cache(prev=>JSON.stringify(prev)===JSON.stringify(data)?prev:data)
     const spaces:Space[]=data.spaces
     const result=await supabase.rpc('alibi_events',{action:'list'})
     const entries:Entry[]=result.data||[]
     const previous=lastFeed.current
     if(!result.error&&previous.me===userId&&!previous.error&&JSON.stringify(previous.spaces)===JSON.stringify(spaces)&&JSON.stringify(previous.entries)===JSON.stringify(entries)&&Date.now()-signedAt.current<300000)return
     const paths=[...new Set(entries.flatMap(e=>e.facts.paths))]
     const urls:Record<string,string>={}
     if(paths.length){
       const signed=await bucket.createSignedUrls(paths,600)
       signed.data?.forEach(row=>{if(row.path&&row.signedUrl)urls[row.path]=row.signedUrl})
     }
     if(ticket===sequence.current){
       const next={me:userId,spaces,entries,urls,error:result.error?'共同记录未连接，请检查测试库 shared_record_lifecycle.sql 是否已执行。':undefined}
       lastFeed.current=next
       signedAt.current=paths.every(path=>!!urls[path])?Date.now():0
       setState({...next,entries:next.entries.map(e=>pendingVisibility.current.has(e.id)?{...e,hidden:pendingVisibility.current.get(e.id)}:e)})
     }
   }catch{
     if(ticket===sequence.current){lastFeed.current={...empty,me:userId,error:'无法加载共享空间，请检查网络并刷新。'};setState(lastFeed.current)}
   }
 },[userId])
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
 function check(facts:Entry['facts']|EventRecord,entry:Entry|undefined,audience:Groups,hidden:boolean,source?:string){
   if(entry?.merged&&Object.keys(audience).length===0&&hidden)return true
   const peer=feed.entries.find(e=>e.id!==entry?.id&&Object.keys(audience).some(s=>e.audience[s])&&similar(facts,e.facts))
   const own=hidden?undefined:[...originals,...personal].find(r=>r.id!==source&&r.id!=='shared:'+entry?.id&&similar(facts,r))
   return allowDuplicate(peer?.facts||own)
 }
 function forSpace(space:string){
   return allPersonal.flatMap((record,i)=>{
     const e=feed.entries[i]
     if(!isJoint(e)||!e.audience[space])return []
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
   if(!source&&!await check(record,entry,audience,hidden,sourceId))throw new DOMException('取消','AbortError')
   const paths=[...record.imageUrls]
   for(const file of files){
     const path=feed.me+'/'+crypto.randomUUID()
     const {error}=await bucket.upload(path,file)
     if(error)throw Error('共同照片上传失败，请重试')
     paths.push(path)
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
   const {error}=await supabase.rpc('alibi_events',{action:'save_v4',payload:{resolution,sourceVersion:record.editVersion,known:Object.fromEntries(feed.entries.map(e=>[e.id,e.revision])),op:crypto.randomUUID(),hidden,id:entry?.id,source_id:entry?undefined:sourceId,revision:entry?.revision,facts,audience,mine}})
   if(error)throw Error(error.message)
   await refresh()
 }
 async function setHidden(id:string,hidden:boolean){
   const entry=feed.entries.find(e=>'shared:'+e.id===id)
   if(!entry)throw Error('请刷新后重试')
   if(pendingVisibility.current.has(entry.id))return
   const source=origin(entry,hidden)
   const resolution=source?await chooseOrigin(source,entry.facts,entry.mine):undefined
   if(resolution===null)return
   if(!source&&!hidden&&!entry.merged&&!await check(entry.facts,entry,{},false))return
   const previous=!!entry.hidden
   pendingVisibility.current.set(entry.id,hidden)
   const patch=(value:boolean)=>{
     setState(current=>current.me!==userId?current:{...current,
       entries:current.entries.map(e=>e.id===entry.id?{...e,hidden:value}:e)})
   }
   if(!source)patch(hidden)
   try{
     const {error}=await supabase.rpc('alibi_events',{action:'visibility',payload:{resolution,op:crypto.randomUUID(),id:entry.id,revision:entry.revision,hidden}})
     if(error)throw Error(error.message)
     // Invalidate older reads and refresh in the background.
     sequence.current++
     pendingVisibility.current.delete(entry.id)
     if(source)await refresh()
     else void refresh()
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
   const {error}=await supabase.rpc('alibi_events',{action:'leave',payload:{op:crypto.randomUUID(),id:entry.id,revision:entry.revision}})
   if(error){showNotice(error.message);return false}
   await refresh()
   return true
 }
 return {...feed,aliases,check,originals,snapshot:snapshot?.me===userId?snapshot:undefined,personal,allPersonal,refresh,forSpace,save,remove,setHidden}
}
export type Sharing=ReturnType<typeof useSharedJournal>&{space?:Space}
export type SharedJournal=ReturnType<typeof useSharedJournal>&{
 open:(date:Date|null,edit?:{record:CalendarRecord;dateStr:string})=>void
 preview:(url:string)=>void
 modal:(space:Space|undefined,enabled:(name:string)=>boolean)=>ReactNode
}
