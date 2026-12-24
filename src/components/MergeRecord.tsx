import {useState} from 'react'
import {supabase} from '../supabase'
import type {EventRecord,RecordTag} from '../types'
import type {Sharing,Entry} from './sharedJournal'
import {isJoint} from './sharedJournal'
import {similar} from './duplicates'

export function MergeRecord({sharing,entry,tags,close}:{sharing:Sharing;entry:Entry;tags:RecordTag[];close:()=>void}){
 const [query,search]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,warn]=useState('')
 const [selected,select]=useState<EventRecord>()
 const [preferSource,prefer]=useState(false)
 if(!entry.origin_id||(!isJoint(entry)&&!entry.merged))return null
 const choices=sharing.originals.filter(r=>r.id!=='shared:'+entry.id&&
   (r.parent_tag||'普通模式')===entry.facts.parent_tag&&
   (r.title+' '+r.dateStr).toLowerCase().includes(query.trim().toLowerCase()))
   .sort((a,b)=>Number(similar(b,entry.facts))-Number(similar(a,entry.facts)))
 const d=selected?.extra_data||{}
 const prev=entry.mine.publish
 const score=d.rating||d.score
 async function apply(){
   if(busy)return
   setBusy(true)
   try{
     const source=sharing.entries.find(e=>'shared:'+e.id===selected?.id)
     const ids=[...new Set([...(entry.mine.ids||[]),...(selected?.tagIds||[])])]
     const names=(global:boolean)=>tags.filter(t=>ids.includes(t.id)&&t.tag_type!=='function'&&(t.tag_type==='general')===global).map(t=>t.name)
     const dishes=Object.fromEntries((d.dishes||[]).filter((x:any)=>x.rating).map((x:any)=>[x.name,x.rating]))
     const current=prev?.score?.dishes
     const mine={ids,links:[...new Set([...(entry.mine.links||[]),...(d.linkedRecordIds||[])])],
       publish:{tags:{local:names(false),global:names(true)},
         thought:[...new Set([prev?.thought,selected?.reflection||d.comment||d.thought].filter(Boolean))].join('\n\n'),
         score:{overall:preferSource?score||prev?.score?.overall:prev?.score?.overall||score,
           dishes:preferSource?{...current,...dishes}:{...dishes,...current}}}}
     const {error}=await supabase.rpc('alibi_events',{action:entry.merged?'undo':'merge',payload:{
       op:crypto.randomUUID(),id:entry.id,revision:entry.revision,source_id:source?.id||selected?.id,
       sourceVersion:selected?.editVersion,sourceRevision:source?.revision,kind:source?'shared':'local',title:selected?.title,dateStr:selected?.dateStr,extra:selected?.extra_data,mine}})
     if(error){warn(error.message);return}
     await sharing.refresh()
     close()
   }catch{warn('操作失败，请刷新后核对')}
   finally{setBusy(false)}
 }
 return <details className="mb-3 rounded-2xl bg-indigo-50 p-3 text-sm text-indigo-900">
   <summary className="cursor-pointer font-bold">{entry.merged?'已合并个人记录':'合并个人记录'}</summary>
   <div className="mt-2 grid gap-2">
    <p>仅处理已保存内容，当前编辑不会一并保存。</p>
    {entry.merged?<p>{entry.merged.changed?'合并后有新修改，撤销只恢复个人原件的显示，保留当前记录。':'撤销后恢复个人原件及合并前的个人信息。'}</p>:<>
     <input className="rounded-xl bg-white p-2" placeholder="搜索同类个人记录的名称或日期" value={query} onChange={e=>{search(e.target.value);select(undefined)}}/>
     <div className="grid max-h-36 gap-1 overflow-auto">
      {!choices.length&&'暂无匹配的个人记录'}
      {choices.map(r=><button type="button" key={r.id} onClick={()=>select(r)} className={'rounded-lg p-2 text-left '+(selected?.id===r.id?'bg-indigo-200':'bg-white')}>{r.dateStr} · {r.title}</button>)}
     </div>
     {selected&&<><p>将「{selected.title}」合入「{entry.facts.title}」。沿用共同事实，个人原件和照片保留并隐藏。标签、感想与关联记录合并，个人信息全部重设为仅自己可见。</p>
       <label><input type="checkbox" checked={preferSource} onChange={e=>prefer(e.target.checked)}/> 评分冲突时优先采用个人原件的评分</label></>}
    </>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" disabled={busy||(!entry.merged&&!selected)} className="rounded-xl bg-indigo-600 p-2 text-white disabled:opacity-40" onClick={apply}>{entry.merged?'撤销合并':'合并并加入我的日历'}</button>
   </div>
 </details>
}
