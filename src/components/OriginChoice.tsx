import {createRoot} from 'react-dom/client'
import {ArrowLeft, ChevronRight, Copy, GitMerge, X} from 'lucide-react'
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
 dialog.className='m-auto max-h-[88dvh] overflow-y-auto w-[min(92vw,420px)] rounded-3xl bg-white shadow-xl backdrop:bg-slate-900/30'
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
   function show(conflict=false,index?:number){
     const items=[source.facts,facts],names=[options.left,options.right],notes=[a,b]
     const back=()=>index!==undefined?show(conflict):conflict?show():finish()
     dialog.oncancel=e=>{e.preventDefault();back()}
     const item=index===undefined?undefined:items[index]
     const note=index===undefined?undefined:notes[index]
     const d=item?.extra_data||{}
     const details=[
       ['日期',item?.dateStr],['地点',item&&location(item)],['地址',d.address||d.location?.address],
       ['行程',d.endDate],['演出单位',d.unit],['座位',d.seat],['演员',d.cast],
       ['费用',d.price??d.totalCost],['菜品',d.dishes?.map?.((x:{name:string})=>x.name+(note?.score?.dishes?.[x.name]?' ★'+note?.score?.dishes?.[x.name]:'')).join('、')],
       ['我的标签',union(note?.tags?.local,note?.tags?.global).join('、')],['我的评分',note?.score?.overall],['我的感想',note?.thought],
       ['照片',item?.paths.length?item.paths.length+' 张':null]
     ]
     root.render(<div className="bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 p-5 text-sm text-slate-700">
       <div className="mb-4 flex items-center gap-2 text-lg font-bold text-indigo-700">
        {item||conflict?<button aria-label="返回" onClick={back} className="rounded-full p-1 hover:bg-indigo-100"><ArrowLeft size={19}/></button>:<GitMerge size={20}/>}
        {item?names[index!]+'记录详情':conflict?'以哪条记录为准？':options.same?'发现同源记录':'发现可能重复的记录'}
        <button aria-label="取消" className="ml-auto rounded-full p-2 text-slate-500 hover:bg-indigo-50" onClick={()=>finish()}><X size={18}/></button>
       </div>
       {item?<div className="space-y-3 break-words">
         <strong className="text-base text-slate-800">{item.title}</strong>
         {details.map(([key,value])=>value!=null&&value!==''&&<div key={key} className="grid grid-cols-[5em_1fr] gap-2 whitespace-pre-wrap"><span className="text-slate-500">{key}</span><span>{String(value)}</span></div>)}
         <button className="w-full rounded-xl bg-indigo-50 py-3 font-bold text-indigo-700" onClick={back}>返回对比</button>
       </div>:<>
       {conflict&&<p className="mb-3 text-sm">{fields.join('、')}不同，点击卡片选择优先版本。</p>}
       <div className="grid gap-2.5">{items.map((row,i)=>
         <div key={i} className="flex items-center rounded-2xl border border-indigo-100 bg-white shadow-sm hover:border-indigo-300">
           <button className="flex min-w-0 flex-1 items-center gap-2 py-3.5 pl-3 text-left" onClick={()=>conflict?finish(i?'shared':'personal'):show(false,i)}>
             <span className={'shrink-0 rounded-full px-2 py-1 text-xs font-bold '+(i?'bg-violet-50 text-violet-700':'bg-blue-50 text-blue-700')}>{names[i]}</span>
             <strong className="min-w-0 flex-1 break-words text-slate-800">{row.title}</strong>
             <span className="shrink-0 text-xs tabular-nums text-slate-500">{row.dateStr}</span>
           </button>
           <button aria-label={'查看'+names[i]+'记录详情'} className="p-2 text-indigo-500" onClick={()=>show(conflict,i)}><ChevronRight size={16}/></button>
         </div>)}</div>
       <p className="my-3 rounded-xl bg-indigo-50 px-3 py-2 text-xs leading-5 text-indigo-800">{options.shared?'活动信息和照片共享，感想、评分和标签仅自己可见。':'合并标签，感想和评分以所选版本为准。'}</p>
       {!conflict&&<button className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-3 font-bold text-white" onClick={()=>fields.length?show(true):finish('shared')}>合并记录</button>}
       <button className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl p-3 font-bold text-indigo-700 hover:bg-indigo-50" onClick={()=>finish('both')}><Copy size={16}/>保留两条</button>
       </>}
     </div>)
   }
   show()
   dialog.showModal()
 })
}
