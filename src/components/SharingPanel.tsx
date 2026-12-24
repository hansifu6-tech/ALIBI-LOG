import {useState} from 'react'
import {Users,LockKeyhole,ChevronDown,Check} from 'lucide-react'
import type {Groups,Sharing,Entry} from './sharedJournal'

const swap=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
const fields={tags:'标签',score:'评分',thought:'感想'}
export function useAudience(sharing:Sharing,id?:string,initialPeople?:string[]){
 // Freeze the revision and image mapping while editing; never overwrite a newer draft.
 const [entry]=useState(()=>sharing.entries.find(e=>'shared:'+e.id===id))
 const [audience,setAudience]=useState<Groups>(()=>entry?.audience??(sharing.space?{[sharing.space.id]:initialPeople??sharing.space.members.map(m=>m.id)}:{}))
 const [visible,setVisible]=useState<Groups>(()=>entry?.mine.visible??(sharing.space?{[sharing.space.id]:['tags','score','thought']}:{}))
 const [original]=useState(()=>sharing.allPersonal.find(e=>e.id===id)?.imageUrls||[])
 const [personal,setPersonal]=useState(!entry?.hidden)
 const selected=Object.keys(audience)
 const active=!!entry||!!selected.length||!!id?.startsWith('shared:')
 const saveError=!personal&&!selected.length?"请至少选择一个保存位置":selected.some(id=>audience[id].length<2&&!entry?.audience[id])?"请为每个空间选择同伴":active&&(sharing.error||(id?.startsWith('shared:')&&!entry?'请刷新后重新打开记录':!entry&&!selected.length?'请选择共享空间':null))
 return {personal,label:saveLabel(personal,selected.length),entry,audience,visible,active,saveError,original,
   panel:(mode:string,expanded=false)=><SharingPanel expanded={expanded} sharing={sharing} mode={mode} {...{personal,setPersonal,entry,audience,setAudience,visible,setVisible}}/>}
}

function SharingPanel({expanded,sharing,mode,personal,setPersonal,entry,audience,setAudience,visible,setVisible}:{
 expanded:boolean;personal:boolean;setPersonal:(v:boolean)=>void;sharing:Sharing;mode:string;entry?:Entry;audience:Groups;visible:Groups;setAudience:(v:Groups)=>void;setVisible:(v:Groups)=>void
}){
 const [open,setOpen]=useState(expanded)
 const spaces=sharing.spaces.length?sharing.spaces:sharing.space?[sharing.space]:[]
 if(!spaces.length&&!sharing.error)return null
 const selected=spaces.filter(s=>audience[s.id])
 const count=new Set(Object.values(audience).flat()).size
 const chip='inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-semibold border-slate-100 bg-white text-slate-500 aria-pressed:border-indigo-200 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-700'
 return <section className="mb-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white text-slate-700">
   <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 p-3 text-sm font-bold" onClick={()=>setOpen(!open)}>
     {count?<Users size={17} className="text-indigo-500"/>:<LockKeyhole size={16}/>}
     <span className="truncate">保存到 · {selected.length>1?(personal?'我的空间和':'')+selected.length+' 个共享空间':[...(personal?['🏠 我的空间']:[]),...selected.map(s=>s.icon+' '+s.name)].join('、')||'请选择'}</span>
     <span className="ml-auto shrink-0 text-xs text-indigo-600">{count?count+' 人参与':'共享到空间'}</span><ChevronDown size={15}/>
   </button>
   {sharing.error&&<p className="px-3 pb-3 text-xs text-red-600">{sharing.error}</p>}
   {open&&<div className="px-3 pb-3 space-y-3">
     <div className="flex flex-wrap gap-2"><button className={chip} aria-pressed={personal} onClick={()=>setPersonal(!personal)}>{personal&&<Check size={14}/>}🏠 我的空间</button>{spaces.map(s=><button className={chip} key={s.id} aria-pressed={!!audience[s.id]}
       
       onClick={()=>{
         const next={...audience}
         if(next[s.id]){delete next[s.id];setVisible({...visible,[s.id]:[]})}
         else {
           next[s.id]=entry?.audience[s.id]||s.members.map(m=>m.id)
           setVisible({...visible,[s.id]:entry?.mine.visible?.[s.id]||['tags','score','thought']})
         }
         setAudience(next)
       }}>{audience[s.id]&&<Check size={14}/>}{s.icon} {s.name}</button>)}</div>
     {selected.map(s=><div key={s.id} className="space-y-2.5 rounded-2xl border bg-white p-3 text-xs shadow-sm" style={{borderColor:s.color+'38',background:'linear-gradient(125deg,'+s.color+'20,'+s.color+'0a),#fff'}}>
       <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg text-base" style={{background:s.color+'24'}}>{s.icon}</span><strong className="text-sm break-all">{s.name}</strong><span className="ml-auto shrink-0 text-slate-500">{audience[s.id].length} 人参与</span></div>
       <div className="flex flex-wrap gap-2">{s.members.map(m=><button className={chip} key={m.id} disabled={m.id===sharing.me||!!entry?.audience[s.id]?.includes(m.id)} aria-pressed={audience[s.id].includes(m.id)}
         onClick={()=>setAudience({...audience,[s.id]:swap(audience[s.id],m.id)})}>{m.avatar} {m.id===sharing.me?'我':m.nickname}</button>)}</div>
       <p className="border-t pt-2 text-slate-600" style={{borderColor:s.color+'24'}}>向这些参与者公开我的</p>
       <div className="flex flex-wrap gap-2">{Object.entries(fields).map(([k,label])=>k==='score'&&!['food','theatre'].includes(mode)?null:<button key={k} className={chip}
         aria-pressed={visible[s.id]?.includes(k)||false} onClick={()=>setVisible({...visible,[s.id]:swap(visible[s.id]||[],k)})}>{visible[s.id]?.includes(k)&&<Check size={14}/>}{label}</button>)}</div>
     </div>)}
     {entry&&Object.keys(entry.audience).length>0&&!Object.keys(entry.audience).some(id=>audience[id])&&<p className="rounded-xl bg-indigo-100/80 px-3 py-2 text-sm font-semibold text-indigo-800">ⓘ 保存后你将退出原共享，保留独立副本。</p>}
     {!!count&&<p className="text-xs leading-5 text-slate-500">仅参与者可见，其他人可自行加入个人日历。已加入的参与者可自行退出，不能替他人移除记录。照片、费用和行程共同可见，关联记录仅自己可见。</p>}
   </div>}
 </section>
}

export function saveLabel(personal:boolean,count:number){
 const n=Number(personal)+count
 return n>1?'保存到'+n+'个空间':personal?'保存到个人':count?'保存到共享':'选择位置'
}
