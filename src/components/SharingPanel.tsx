import {useState} from 'react'
import {Users,LockKeyhole,ChevronDown,Check} from 'lucide-react'
import type {Groups,Sharing,Entry} from './sharedJournal'

const swap=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
const fields={tags:'标签',score:'评分',thought:'感想'}
export function useAudience(sharing:Sharing,id?:string){
 // Freeze the revision and image mapping while editing; never overwrite a newer draft.
 const [entry]=useState(()=>sharing.entries.find(e=>'shared:'+e.id===id))
 const [audience,setAudience]=useState<Groups>(()=>entry?.audience??(sharing.space?{[sharing.space.id]:sharing.space.members.map(m=>m.id)}:{}))
 const [visible,setVisible]=useState<Groups>(()=>entry?.mine.visible??(sharing.space?{[sharing.space.id]:['tags','score','thought']}:{}))
 const [original]=useState(()=>sharing.personal.find(e=>e.id===id)?.imageUrls||[])
 const selected=Object.keys(audience)
 const active=!!sharing.space||!!entry||!!selected.length||!!id?.startsWith('shared:')
 const saveError=active&&(sharing.error||(!selected.length?'请选择共享空间':null))
 return {entry,audience,visible,active,saveError,original,
   panel:(mode:string)=><SharingPanel sharing={sharing} mode={mode} {...{entry,audience,setAudience,visible,setVisible}}/>}
}

function SharingPanel({sharing,mode,entry,audience,setAudience,visible,setVisible}:{
 sharing:Sharing;mode:string;entry?:Entry;audience:Groups;visible:Groups;setAudience:(v:Groups)=>void;setVisible:(v:Groups)=>void
}){
 const [open,setOpen]=useState(false)
 const spaces=sharing.spaces.length?sharing.spaces:sharing.space?[sharing.space]:[]
 if(!spaces.length&&!sharing.error)return null
 const selected=spaces.filter(s=>audience[s.id])
 const count=new Set(Object.values(audience).flat()).size
 const chip='inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-semibold border-slate-100 bg-white text-slate-500 aria-pressed:border-indigo-200 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-700'
 return <section className="mb-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white text-slate-700">
   <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 p-3 text-sm font-bold" onClick={()=>setOpen(!open)}>
     {count?<Users size={17} className="text-indigo-500"/>:<LockKeyhole size={16}/>}
     <span className="truncate">{count?selected.map(s=>s.icon+' '+s.name).join('、'):'仅自己可见'}</span>
     <span className="ml-auto shrink-0 text-xs text-indigo-600">{count?count+' 人参与':'共享到空间'}</span><ChevronDown size={15}/>
   </button>
   {sharing.error&&<p className="px-3 pb-3 text-xs text-red-600">{sharing.error}</p>}
   {open&&<div className="px-3 pb-3 space-y-3">
     <div className="flex flex-wrap gap-2">{spaces.map(s=><button className={chip} key={s.id} aria-pressed={!!audience[s.id]}
       disabled={!!audience[s.id]&&(s.id===sharing.space?.id||!!entry&&selected.length===1)}
       onClick={()=>{
         const next={...audience}
         if(next[s.id]){delete next[s.id];setVisible({...visible,[s.id]:[]})}
         else {
           next[s.id]=s.members.map(m=>m.id)
           setVisible({...visible,[s.id]:['tags','score','thought']})
         }
         setAudience(next)
       }}>{audience[s.id]&&<Check size={14}/>}{s.icon} {s.name}</button>)}</div>
     {selected.map(s=><div key={s.id} className="space-y-2 text-xs">
       <strong>{s.name} · 参与者</strong>
       <div className="flex flex-wrap gap-2">{s.members.map(m=><button className={chip} key={m.id} disabled={m.id===sharing.me} aria-pressed={audience[s.id].includes(m.id)}
         onClick={()=>setAudience({...audience,[s.id]:swap(audience[s.id],m.id)})}>{m.avatar} {m.id===sharing.me?'我':m.nickname}</button>)}</div>
       <p>向这些参与者公开我的</p>
       <div className="flex flex-wrap gap-2">{Object.entries(fields).map(([k,label])=>k==='score'&&!['food','theatre'].includes(mode)?null:<button key={k} className={chip}
         aria-pressed={visible[s.id]?.includes(k)||false} onClick={()=>setVisible({...visible,[s.id]:swap(visible[s.id]||[],k)})}>{visible[s.id]?.includes(k)&&<Check size={14}/>}{label}</button>)}</div>
     </div>)}
     {!!count&&<p className="text-xs leading-5 text-slate-500">仅参与者可见并自动同步。所有参与者都能修改共同信息、调整范围或删除记录。照片、费用和行程共同可见，关联记录仅自己可见。</p>}
   </div>}
   {entry?.others.filter(o=>!sharing.space||sharing.space.id===o.space).map(o=>{
     const s=spaces.find(s=>s.id===o.space)
     const m=s?.members.find(m=>m.id===o.user)
     const value=o.field==='tags'?[...o.value.local,...o.value.global].join('、'):o.field==='score'?[o.value.overall,...Object.entries(o.value.dishes||{}).map(([k,v])=>k+' '+v)].filter(Boolean).join(' · '):o.value
     return value?<p key={o.space+o.user+o.field} className="px-3 pb-2 text-xs break-words">{m?.avatar} {m?.nickname} · {fields[o.field as keyof typeof fields]}　{String(value)}</p>:null
   })}
 </section>
}
