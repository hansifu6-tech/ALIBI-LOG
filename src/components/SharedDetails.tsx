import type {ParticipantView,EventRecord,FoodMetadata,NormalLocationData,TheaterMetadata,TravelMetadata,MediaMetadata} from '../types'
import {Star,LockKeyhole,MapPin,Ticket,Utensils,TrainFront,Plane,Hotel,Landmark,CalendarDays,ChevronDown,Info,Glasses} from 'lucide-react'
import {getMediaCategoryMeta,creatorNamesText} from './MediaFormSection'

const expenses={transport:'交通',accommodation:'住宿',tickets:'门票',food:'饮食',souvenirs:'纪念品',other:'其他'}
const join=(...items:(string|undefined)[])=>items.filter(Boolean).join(' · ')
const place=(p:{name:string;address?:string})=>join(p.name,p.address)
export function sharedFacts(record:EventRecord){
  const d:Partial<TheaterMetadata & FoodMetadata & TravelMetadata & MediaMetadata & {location:NormalLocationData}>=record.extra_data||{}
  const city=d.location?.city||d.city
  const mediaMeta=record.parent_tag==='书影音模式'?getMediaCategoryMeta(d.category):undefined
  const rows:[string,string|undefined][]=[
    ['日期',d.endDate&&d.endDate!==record.dateStr?record.dateStr+' 至 '+d.endDate:record.dateStr],
    ...(record.parent_tag==='书影音模式'?[
      ['作品类型',mediaMeta?.label] as [string,string|undefined],
      [mediaMeta?.creatorLabel||'创作者',creatorNamesText(d.creators)||undefined] as [string,string|undefined],
      ['年份',d.year?String(d.year):undefined] as [string,string|undefined],
      ['国家/地区',d.regions?.join(' / ')||undefined] as [string,string|undefined],
      ['语言',[d.originalLanguage,d.category==='book'&&d.readingLanguage?`阅读:${d.readingLanguage}`:''].filter(Boolean).join(' · ')||undefined] as [string,string|undefined],
      ['题材',d.genres?.join(' / ')||undefined] as [string,string|undefined],
      ['观看方式',d.category==='movie'&&d.watchMode?(d.watchMode==='cinema'?'影院看':'家里看'):undefined] as [string,string|undefined],
    ]:[]),
    ['城市',Array.isArray(city)?city.join(' '):city],
    ['地点',d.location?.name||d.theater||d.poiName],['地址',d.location?.address||d.address],
    ['演出单位',d.unit],['俱乐部',d.club],['类型',d.type],['卡司',d.actors],['座位',d.seat],
    [record.parent_tag==='美食模式'?'餐费':'票价',d.price!=null?'¥'+d.price:undefined],
    ['菜品',d.dishes?.map(i=>i.name).join('、')],
    ['目的地',join(d.destType==='overseas'?'境外':d.destType==='domestic'?'境内':undefined,d.destinations?.join('、'))],
    ['景点',d.attractions?.map(place).join('；')],
    ['火车',d.railways?.map(i=>join(i.trainNo,i.seat)).join('；')],
    ['航班',d.flights?.map(i=>join(i.airline,i.flightNo,[i.departAirport,i.arriveAirport].filter(Boolean).join(' → '))).join('；')],
    ['酒店',d.hotels?.map(place).join('；')],
    ['总支出',d.totalSpend!=null?'¥'+d.totalSpend:undefined]
  ]
  for(const k of Object.keys(expenses) as (keyof typeof expenses)[]){
    const items=d.expenses?.[k]
    if(items?.length)rows.push([expenses[k]+'支出',items.map(i=>i.name+' ¥'+i.amount).join('、')])
  }
  return rows.filter(([,value])=>value)
}

export const hasNotes=(p:ParticipantView)=>!!(p.tags.length||p.thought?.trim()||p.score!=null||Object.keys(p.dishes||{}).length)
export const visibleParticipants=(r:EventRecord)=>(r.participants||[]).filter(p=>p.self||hasNotes(p))
export function PrivateLock({person,field}:{person:ParticipantView;field:string}){
 return person.self&&person.privateFields?.includes(field)?<span title="未向当前全部参与者公开" aria-label="含私有信息" className="inline-flex text-slate-400 align-middle"><LockKeyhole size={12}/></span>:null
}
export function Rating({person}:{person:ParticipantView}){
 return person.score!=null?<span className="inline-flex shrink-0 items-center gap-1 leading-none text-amber-600 font-bold tabular-nums" aria-label={'评分 '+person.score}>
   <span className="inline-flex items-center gap-px">{[1,2,3,4,5].map(n=><Star key={n} size={13} className={n<=Math.round(person.score!)?'fill-amber-400 text-amber-400':'text-slate-300'}/>)}</span>{person.score.toFixed(1)} <PrivateLock person={person} field="score"/>
 </span>:null
}
export function MemberTags({person}:{person:ParticipantView}){
 if(!person.tags.length)return null
 return <span className="inline-flex flex-wrap items-center gap-1">{person.tags.map(t=><span key={t} className="rounded-full px-2 py-0.5 bg-white/85 border border-slate-200/70 text-slate-600 text-[11px] leading-4">{t}</span>)}{!!person.tags.length&&<PrivateLock person={person} field="tags"/>}</span>
}
export function MemberThought({person,compact=false}:{person:ParticipantView;compact?:boolean}){
 const dishes=Object.entries(person.dishes||{})
 if(!person.thought&&!dishes.length)return null
 return <div className="space-y-1 min-w-0">
 {person.thought&& (compact&&person.thought.length>40?<details className="group"><summary className="cursor-pointer list-none"><span className="group-open:hidden">{person.thought.slice(0,40)}…</span><span className="hidden group-open:inline">收起感想</span> <ChevronDown size={12} className="inline group-open:rotate-180"/> <PrivateLock person={person} field="thought"/></summary><p className="whitespace-pre-wrap break-words mt-1">{person.thought}</p></details>:<p className="whitespace-pre-wrap break-words">{person.thought} <PrivateLock person={person} field="thought"/></p>)}
 {!!dishes.length&&<div><div className="text-xs text-slate-500 flex items-center gap-1">菜品评分（{dishes.length}） <PrivateLock person={person} field="score"/></div><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs mt-1">{dishes.map(([name,rating])=><span key={name} className="inline-flex flex-wrap items-center gap-1.5"><span>{name}</span><span className="inline-flex items-center gap-px shrink-0" aria-label={rating+' / 5'}>{Array.from({length:5},(_,i)=><span key={i} style={{fontSize:'10px',color:i<rating?'#f59e0b':'#e5e7eb',lineHeight:1}}>★</span>)}</span></span>)}</div></div>}
 </div>
}
export function SharedFacts({record,preview,photos=true}:{record:EventRecord;preview?:(url:string)=>void;photos?:boolean}){
 const theme=record.parent_tag==='旅行模式'?'bg-emerald-50/60 text-emerald-800':record.parent_tag==='演出模式'?'bg-purple-50/60 text-purple-800':record.parent_tag==='美食模式'?'bg-orange-50/60 text-orange-800':record.parent_tag==='书影音模式'?'bg-rose-50/60 text-rose-800':'bg-slate-50 text-slate-600'
 const iconFor=(k:string)=>k==='日期'?CalendarDays:k==='作品类型'?Glasses:k==='菜品'?Utensils:k==='航班'?Plane:k==='火车'?TrainFront:k==='酒店'?Hotel:k==='景点'?Landmark:k.includes('支出')||k==='餐费'||k==='票价'?Ticket:['城市','地点','地址','目的地'].includes(k)?MapPin:Info
 const boxStyle=record.color?.bg?{backgroundColor:`color-mix(in srgb, ${record.color.bg} 32%, white)`,borderColor:`color-mix(in srgb, ${record.color.bg} 70%, transparent)`,color:record.color.text||'#475569'}:undefined
 return <div className="mt-3 space-y-2 text-xs leading-5 break-words">
 <div className={theme+' rounded-xl border border-transparent p-3 space-y-1.5'} style={boxStyle}>{sharedFacts(record).map(([key,value])=>{const Icon=iconFor(key);return <div key={key} className="flex items-start gap-2"><Icon size={14} className="shrink-0 mt-0.5 opacity-70"/><span className="shrink-0 opacity-70">{key}</span><span className="min-w-0">{value}</span></div>})}</div>
 {photos&&!!record.imageUrls.length&&<div className="flex flex-wrap gap-2">{record.imageUrls.map((url,i)=><button key={i} type="button" onClick={()=>preview?.(url)}><img className="size-16 object-cover rounded-xl" loading="lazy" src={url} alt={'共同照片 '+(i+1)}/></button>)}</div>}
 </div>
}
export function MemberNotes({record,compact=false}:{record:EventRecord;edit:()=>void;compact?:boolean}){
 const people=visibleParticipants(record).filter(hasNotes)
 if(!people.length)return null
 return <div className="mt-4 border-t border-slate-100 pt-3 space-y-3 text-slate-700">
   {people.map(p=>compact?
   <details key={p.id} className="group rounded-xl bg-slate-50 px-3 py-2 text-xs">
     <summary className="list-none flex items-center gap-2 cursor-pointer flex-wrap"><span className="text-lg">{p.avatar}</span><strong>{p.name}</strong><Rating person={p}/><MemberTags person={p}/><ChevronDown size={14} className="ml-auto shrink-0 group-open:rotate-180"/></summary>
     <div className="pt-2 text-sm"><MemberThought person={p}/></div>
   </details>:<div key={p.id} className={'flex items-start gap-2 '+(p.self?'flex-row-reverse':'')}>
     <div className="shrink-0 size-9 grid place-items-center rounded-full bg-slate-100 text-xl">{p.avatar}</div>
     <div className={'min-w-0 max-w-[84%] flex flex-col '+(p.self?'items-end':'items-start')}>
       <div className="text-xs font-medium text-slate-500 mb-1 px-1">{p.name}</div>
       <div className={'rounded-2xl px-3 py-2.5 space-y-2 text-sm leading-relaxed break-words min-w-0 max-w-full border '+(p.self?'rounded-tr-sm bg-white border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)]':'rounded-tl-sm bg-slate-50/90 border-slate-200/60')} style={p.self&&record.color?.bg?{borderColor:record.color.bg}:undefined}>
         {(p.score!=null||p.tags.length>0)&&<div className="flex flex-wrap items-center gap-x-2 gap-y-1"><Rating person={p}/><MemberTags person={p}/></div>}<MemberThought person={p}/>
       </div>
     </div>
   </div>)}
 </div>
}
