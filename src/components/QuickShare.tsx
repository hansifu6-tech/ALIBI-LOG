import {showNotice,askUser} from './Feedback'
import {createContext,useContext,useState,type ReactNode} from 'react'
import {HousePlus,UserRoundPlus,UserRoundCheck} from 'lucide-react'
import type {CalendarRecord,EventRecord} from '../types'
import type {Sharing,SharedJournal} from './sharedJournal'
import type {Space} from './Spaces'
import {useAudience} from './SharingPanel'
import {supabase} from '../supabase'
import {Undo2} from 'lucide-react'

type Props={journal:SharedJournal;space?:Space;converted:()=>Promise<void>}
const Context=createContext<(Props&{show:(r:EventRecord)=>void})|null>(null)

export function QuickActions({children,...props}:Props&{children:ReactNode}){
 const [record,show]=useState<EventRecord>()
 return <Context.Provider value={{...props,show}}>
   {children}
   {record&&<ShareSheet record={record} sharing={{...props.journal,space:props.space}} converted={props.converted} close={()=>show(undefined)}/>}
 </Context.Provider>
}

export function Shortcut({kind,shared,active,click,disabled=false}:{kind:'record'|'favorite';shared:boolean;active:boolean;click:()=>void;disabled?:boolean}){
 const favorite=kind==='favorite'
 const Icon=!shared?HousePlus:active?UserRoundCheck:UserRoundPlus
 const target=favorite?'我的收藏':'我的日历'
 const label=shared?(active?'从'+target+'移除':'加入'+target):active?'管理共享空间':'分享到共同空间'
 return <button type="button" title={label} aria-label={label} disabled={disabled}
   className={'quick-action inline-flex items-center justify-center p-2 rounded-full transition-colors hover:bg-indigo-50 hover:text-indigo-600 '+(active?'text-indigo-600':'text-slate-400')}
   onClick={event=>{event.stopPropagation();click()}}><Icon size={18} fill={shared&&active?"currentColor":"none"} fillOpacity={shared&&active?0.18:0} /></button>
}

export function RecordShortcut({record}:{record:CalendarRecord}){
 const ctx=useContext(Context)
 const [busy,setBusy]=useState(false)
 if(!ctx||record.type!=='special'||!ctx.journal.spaces.length)return null
 const {journal,space,show}=ctx
 const entry=journal.entries.find(e=>'shared:'+e.id===record.id)
 async function click(){
   if(record.type!=='special')return
   if(!space)return show(record)
   if(!entry)return
   setBusy(true)
   try{await journal.setHidden(record.id,!entry.hidden)}
   catch(e){showNotice(e instanceof Error?e.message:'请刷新后重试')}
   finally{setBusy(false)}
 }
 async function undo(){
   if(!entry?.merged||busy)return
   if(!await askUser(entry.merged.changed?'记录已有新修改。恢复个人原件并保留当前记录？':'恢复个人原件和合并前的个人信息？不会回退共同事实。','撤销合并'))return
   setBusy(true)
   try{
     const {error}=await supabase.rpc('alibi_events',{action:'undo',payload:{id:entry.id,revision:entry.revision,op:crypto.randomUUID()}})
     if(error)throw Error(error.message)
     await journal.refresh()
   }catch(e){showNotice(e instanceof Error?e.message:'请刷新后重试')}
   finally{setBusy(false)}
 }
 return <><Shortcut kind="record" shared={!!space} disabled={busy||!!space&&!entry}
   active={space?!!entry&&!entry.hidden:!!entry&&Object.keys(entry.audience).length>0} click={click}/>
   {entry?.merged&&<button type="button" title="撤销合并" aria-label="撤销合并" className="inline-flex rounded-full p-2 text-indigo-500 hover:bg-indigo-50" disabled={busy} onClick={e=>{e.stopPropagation();void undo()}}><Undo2 size={17}/></button>}</>
}

function ShareSheet({sharing,record,converted,close}:{sharing:Sharing;record:EventRecord;converted:Props['converted'];close:()=>void}){
 const scope=useAudience(sharing,record.id)
 const [busy,setBusy]=useState(false)
 const [error,warn]=useState('')
 const mode=record.parent_tag==='美食模式'?'food':record.parent_tag==='演出模式'?'theatre':'general'
 async function save(){
   if(busy||scope.saveError)return
   setBusy(true)
   try{
     const {entry,audience,visible,personal}=scope
     if(entry){
       if(await sharing.match(entry,entry,audience,!personal)){close();return}
       const {error}=await supabase.rpc('alibi_events',{action:'save_v4',payload:{known:Object.fromEntries(sharing.entries.map(e=>[e.id,e.revision])),
         op:crypto.randomUUID(),id:entry.id,revision:entry.revision,facts:entry.facts,audience,hidden:!personal,
         mine:{...entry.mine,visible,viewers:audience}
       }})
       if(error)throw Error(error.message)
       await sharing.refresh()
     }else if(scope.active){
       const files=await Promise.all(record.imageUrls.map(async(url,i)=>{
         const res=await fetch(url)
         if(!res.ok)throw Error('照片读取失败，请稍后重试')
         const blob=await res.blob()
         return new File([blob],'photo-'+i+'.'+(blob.type.split('/')[1]||'jpg'),{type:blob.type||'image/jpeg'})
       }))
       const extra=record.extra_data||{}
       await sharing.save({...record,parent_tag:record.parent_tag||'普通模式',extra_data:extra,
         imageUrls:[],reflection:record.reflection||extra.comment||extra.thought},undefined,audience,visible,files,record.id,!personal)
       await converted()
     }
     close()
   }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))warn(e instanceof Error?e.message:'保存失败，请重试')}
   finally{setBusy(false)}
 }
 return <dialog className="quick-sheet" aria-label="快捷分享" ref={el=>{if(el&&!el.open)el.showModal()}}
   onCancel={e=>{e.preventDefault();if(!busy)close()}}>
   <fieldset disabled={busy} className="min-w-0">
     <h2 className="font-bold truncate mb-3">{record.title}</h2>
     {scope.panel(mode,true)}
     {(scope.saveError||error)&&<p role="alert" className="mb-3 text-sm text-rose-600">{scope.saveError||error}</p>}
     <div className="flex justify-end items-center gap-5 text-sm font-bold">
       <button onClick={close}>取消</button>
       <button className="rounded-xl px-6 py-2 bg-indigo-600 text-white disabled:opacity-40" disabled={!!scope.saveError} onClick={save}>{busy?'保存中…':'保存'}</button>
     </div>
   </fieldset>
 </dialog>
}
