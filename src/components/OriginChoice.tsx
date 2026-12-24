import {createRoot} from 'react-dom/client'
import {Copy, GitMerge, X} from 'lucide-react'
import type {Entry} from './sharedJournal'

type Choice='personal'|'shared'|'both'
type Note=Entry['mine']
const union=<T,>(a:T[]=[],b:T[]=[])=>Array.from(new Set([...a,...b]))
function stable(value:unknown){
 return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
   ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function combine(a:Note,b:Note){
 const first=a.publish,second=b.publish
 return {ids:union(a.ids,b.ids),links:union(a.links,b.links),publish:{
   tags:{local:union(first?.tags?.local,second?.tags?.local),global:union(first?.tags?.global,second?.tags?.global)},
   thought:first?.thought||second?.thought,
   score:{overall:first?.score?.overall||second?.score?.overall,dishes:{...second?.score?.dishes,...first?.score?.dishes}}
 }}
}
function location(f:Entry['facts']){
 const d=f.extra_data||{}
 return d.location?.name||d.restaurant||d.theater||d.venue||d.address||d.location?.address||d.destinations?.join?.('、')||'未填写地点'
}
export function chooseOrigin(source:Entry,facts:Entry['facts'],mine:Note,
 options={same:true,left:'个人',right:'共享',shared:true}){
 const a=source.mine.publish,b=mine.publish
 const fields=[
   source.facts.title!==facts.title&&'名称',
   source.facts.dateStr!==facts.dateStr&&'日期',
   (source.facts.parent_tag!==facts.parent_tag||stable(source.facts.extra_data||{})!==stable(facts.extra_data||{}))&&'活动详情',
   a?.thought&&b?.thought&&a.thought!==b.thought&&'感想',
   ((a?.score?.overall&&b?.score?.overall&&a.score.overall!==b.score.overall)||
     Object.entries(a?.score?.dishes||{}).some(([k,v])=>b?.score?.dishes?.[k]&&b.score.dishes[k]!==v))&&'评分'
 ].filter(Boolean)
 const dialog=document.createElement('dialog')
 dialog.className='m-auto w-[min(90vw,390px)] rounded-3xl bg-white shadow-xl backdrop:bg-slate-900/30'
 dialog.setAttribute('aria-label',options.same?'合并同源记录':'合并相似记录')
 document.body.appendChild(dialog)
 const root=createRoot(dialog)
 return new Promise<{id:string;revision:number;choice:Choice;mine?:Note}|null>(resolve=>{
   function finish(choice?:Choice){
     dialog.close()
     root.unmount()
     dialog.remove()
     resolve(choice?{id:source.id,revision:source.revision,choice,
       mine:choice==='both'?undefined:choice==='personal'?combine(source.mine,mine):combine(mine,source.mine)}:null)
   }
   dialog.oncancel=e=>{e.preventDefault();finish()}
   function show(conflict=false){
     root.render(<div className="p-5 text-slate-700 text-sm leading-relaxed">
       <div className="mb-3 flex items-center gap-2 font-bold text-lg text-indigo-700"><GitMerge size={20}/>
        {conflict?'以哪条记录为准？':options.same?'我的日历已有同源记录':'发现可能重复的记录'}
        <button aria-label="取消" className="ml-auto p-2 text-slate-500" onClick={()=>finish()}><X size={18}/></button>
       </div>
       {conflict?<p>两条记录的{fields.join('、')}不同，请选择优先保留的版本。</p>:
        <div className="grid gap-2">{[source.facts,facts].map((item,i)=><div key={i} className="rounded-xl bg-white px-3 py-2 shadow-sm border border-indigo-100 break-words">
          <span className="mr-2 text-xs font-bold text-indigo-600">{i?options.right:options.left}</span>
          <strong>{item.title}</strong><div className="text-xs text-slate-500">{item.dateStr} · {location(item)}</div>
        </div>)}</div>}
       <p className="my-3 rounded-xl bg-indigo-50 p-3 text-indigo-800">{options.shared?'选定的名称、日期、活动详情及目标记录的照片会同步给参与者。合并后的个人信息仅自己可见，不会移除他人的记录。':'合并标签，保留优先版本的感想和评分。'}</p>
       <div className="grid gap-2 font-bold">
        {conflict?(['shared','personal'] as const).map(key=>{
          const item=key==='shared'?facts:source.facts
          const note=key==='shared'?b:a
          return <button key={key} className="rounded-2xl bg-indigo-50 p-3 text-left text-indigo-700 hover:bg-indigo-100" onClick={()=>finish(key)}>
            以{key==='shared'?options.right:options.left}记录为准
            <span className="block text-xs font-normal text-slate-600 break-words">{item.dateStr} · {item.title} · {location(item)} {note?.score?.overall?'★ '+note.score.overall:''} {note?.thought}</span>
          </button>
        }):<button className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-3 text-white" onClick={()=>fields.length?show(true):finish('shared')}>合并记录</button>}
        <button className="flex items-center justify-center gap-2 rounded-2xl p-3 text-indigo-700 hover:bg-indigo-50" onClick={()=>finish('both')}><Copy size={16}/>保留两条</button>
       </div>
     </div>)
   }
   show()
   dialog.showModal()
 })
}
