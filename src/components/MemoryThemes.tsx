import {useEffect,useRef,useState} from 'react'
import type {EventRecord,ParticipantView} from '../types'
import {Utensils,Ticket,Plane,MapPin,Star,ChevronRight,BookOpen,Layers,Glasses} from 'lucide-react'
import {creatorNamesText,getMediaCategoryMeta} from './MediaFormSection'
import {eventSpan,stepDay,summarizeMemories} from './memoryModel'
import './MemoryThemes.css'
const text=(v:unknown)=>typeof v==='string'?v.trim():''
const unique=(values:string[])=>[...new Set(values.filter(Boolean))]
export const publicPeople=(r:EventRecord)=> (r.participants||[]).map(p=>({...p,score:p.privateFields?.includes('score')?undefined:p.score,dishes:p.privateFields?.includes('score')?undefined:p.dishes,thought:p.privateFields?.includes('thought')?undefined:p.thought,tags:p.privateFields?.includes('tags')?[]:p.tags}))
export const average=(r:EventRecord)=>{const scores=publicPeople(r).map(p=>p.score).filter((n):n is number=>typeof n==='number'&&n>0);return scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:undefined}
function top(values:string[]){const counts=new Map<string,number>();for(const v of values.filter(Boolean))counts.set(v,(counts.get(v)||0)+1);return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN')).slice(0,3)}
export function themeStats(rows:EventRecord[],mode:string,start:string,end:string){
 const data=rows.filter(r=>r.parent_tag===mode), extras=data.map(r=>r.extra_data||{})
 const titles=unique(data.map(r=>text(r.title)))
 const days=new Set<string>()
 if(mode==='旅行模式')for(const r of data){const span=eventSpan(r);if(span)for(let d=span.start<start?start:span.start;d<=span.end&&d<=end;d=stepDay(d,1))days.add(d)}
 const rank=mode==='美食模式'?top(extras.map((x,i)=>text(x.restaurant)||data[i].title)):mode==='演出模式'?top(extras.map(x=>text(x.theater)||text(x.poiName))):mode==='书影音模式'?top(extras.flatMap(x=>Array.isArray(x.genres)?x.genres.filter((g:unknown)=>typeof g==='string'):[])):top(extras.flatMap(x=>Array.isArray(x.destinations)?x.destinations.filter((d:unknown)=>typeof d==='string'):[]))
 const metrics=mode==='美食模式'?[[data.length,'次用餐'],[unique(extras.map((x,i)=>text(x.restaurant)||data[i].title)).length,'家餐厅'],[unique(extras.flatMap(x=>(x.dishes||[]).map((d:{name:string})=>text(d.name)))).length,'道菜品']]:mode==='演出模式'?[[data.length,'场演出'],[titles.length,'部剧目'],[unique(extras.map(x=>text(x.theater)||text(x.poiName))).length,'座剧场']]:mode==='书影音模式'?[[data.length,'部作品'],[unique(extras.flatMap(x=>Array.isArray(x.regions)?x.regions.filter((g:unknown)=>typeof g==='string'):[])).length,'个国家/地区'],[unique(extras.map(x=>text(x.originalLanguage)).filter(Boolean)).length,'种语言']]:[[data.length,'次旅行'],[days.size,'天旅途'],[unique(extras.flatMap(x=>Array.isArray(x.destinations)?x.destinations.filter((d:unknown)=>typeof d==='string'):[])).length,'个目的地']]
 const selected=[...data].sort((a,b)=>(average(b)??-1)-(average(a)??-1)||b.dateStr.localeCompare(a.dateStr)).slice(0,2)
 return {data,rank,metrics,selected}
}
function Stars({score}:{score:number}){return <span className="theme-stars" aria-label={score+'分'}>{Array.from({length:5},(_,i)=><Star key={i} size={13} fill={i<Math.round(score)?'currentColor':'none'}/>)}<b>{score.toFixed(1)}</b></span>}
function Bubble({p}:{p:ParticipantView}){if(!p.thought?.trim()&&p.score==null&&!p.tags.length&&!Object.keys(p.dishes||{}).length)return null;return <div className="theme-person"><span className="theme-avatar">{p.avatar}</span><div><b className="theme-person-name">{p.name}</b><div className="theme-bubble">{p.score!=null&&<Stars score={p.score}/>} {!!p.tags.length&&<div className="theme-tags">{p.tags.map(t=><span key={t}>{t}</span>)}</div>}{p.thought?.trim()&&<p>{p.thought}</p>}{!!Object.keys(p.dishes||{}).length&&<div className="theme-dishes">{Object.entries(p.dishes||{}).map(([name,n])=><span key={name}>{name}<Stars score={n}/></span>)}</div>}</div></div></div>}
function personalScore(record:EventRecord){
 const score=Number(record.extra_data?.rating??record.extra_data?.score??average(record))
 return Number.isFinite(score)&&score>0?score:undefined
}
export function MemoryThemes({rows,enabled,start,end,personal=false}:{rows:EventRecord[];enabled:(mode:string)=>boolean;start:string;end:string;preview?:(url:string)=>void;personal?:boolean}){
 const [collapsed,setCollapsed]=useState<Record<string,boolean>>({})
 const sections=[{mode:'美食模式',title:personal?'美食记录':'一起吃过的美食',Icon:Utensils,tone:'food',rank:'常去的餐厅'},{mode:'演出模式',title:personal?'演出记录':'一起看过的演出',Icon:Ticket,tone:'theatre',rank:'常去的剧场'},{mode:'旅行模式',title:personal?'旅行记录':'一起走过的旅途',Icon:Plane,tone:'travel',rank:'到访目的地'},{mode:'书影音模式',title:personal?'书影音记录':'一起看过的书影音',Icon:Glasses,tone:'media',rank:'常看题材'}]
 if(personal)sections.unshift({mode:'普通模式',title:'普通记录',Icon:BookOpen,tone:'normal',rank:'常用标签'})
 const hasSelections=sections.some(({mode})=>enabled(mode)&&rows.some(r=>mode==='普通模式'?!sections.slice(1).some(s=>s.mode===r.parent_tag):r.parent_tag===mode))
 const allCollapsed=sections.every(({mode})=>!enabled(mode)||collapsed[mode]||!rows.some(r=>mode==='普通模式'?!sections.slice(1).some(s=>s.mode===r.parent_tag):r.parent_tag===mode))
 const cards=sections.map(({mode,title,Icon,tone,rank})=>{
 if(!enabled(mode))return null
 const regular=rows.filter(r=>!['美食模式','演出模式','旅行模式','书影音模式'].includes(r.parent_tag||''))
 const regularStats=mode==='普通模式'?summarizeMemories(regular,start,end,end):undefined
 const uuidRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
 const stats=mode==='普通模式'
   ? {data:regular,metrics:[[regular.length,'条记录'],[regularStats?.days.size||0,'天有记录'],[regularStats?.places.length||0,'个地点']],rank:top(regular.flatMap(r=>unique(r.tag_names||[]).filter(tag=>!uuidRe.test(tag)&&!sections.some(section=>section.mode===tag)))),selected:regular.slice(0,2)}
   : themeStats(rows,mode,start,end)
 if(personal)stats.selected=[...stats.data].sort((a,b)=>(personalScore(b)||0)-(personalScore(a)||0)||b.dateStr.localeCompare(a.dateStr)).slice(0,2)
 if(!stats.data.length&&!personal)return null
 return <section key={mode} className={'memory-card memory-theme '+tone}><h2>{personal?<span className="personal-theme-icon"><Icon size={19}/></span>:<Icon size={22}/> }{title}{!!stats.selected.length&&<button type="button" className="theme-header-toggle" aria-expanded={!collapsed[mode]} aria-label={collapsed[mode]?'展开精选回忆':'收起精选回忆'} onClick={()=>setCollapsed(v=>({...v,[mode]:!v[mode]}))}><ChevronRight size={17} style={{transform:collapsed[mode]?undefined:'rotate(90deg)'}}/></button>}</h2><div className="theme-metrics">{stats.metrics.map(([n,label])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>{!!stats.rank.length&&<div className="theme-ranking"><b>{rank}</b>{stats.rank.map(([name,n])=><span key={name}>{name}<small>{n} 次</small></span>)}</div>}{!stats.selected.length&&<p className="memory-muted">所选时间内没有此类记录。</p>}{!!stats.selected.length&&!collapsed[mode]&&<div className="theme-selection-toggle"><div className="theme-selection-heading">精选回忆{!personal&&<span>优先展示已公开的高分记录</span>}</div><div className="theme-selections">{stats.selected.map(r=>{const x=r.extra_data||{},score=personal?personalScore(r):average(r),thought=text(x.thought)||text(x.comment)||text(r.reflection);return <article key={r.id} className="theme-experience"><div className="theme-record-title"><span><b>{r.title}</b><small>{eventSpan(r)?.start}{mode==='旅行模式'&&eventSpan(r)?.end!==eventSpan(r)?.start?' — '+eventSpan(r)?.end:''}</small></span></div>{score!=null&&<Stars score={score}/>} {(x.theater||x.address||x.destinations?.length)&&<div className="theme-location"><MapPin size={14}/>{mode==='旅行模式'?(x.destinations||[]).join(' · '):x.theater||x.address}</div>}{(mode==='书影音模式'&&(x.category||x.creators?.length))&&<div className="theme-location"><Glasses size={14}/>{[getMediaCategoryMeta(x.category).label,creatorNamesText(x.creators),x.year].filter(Boolean).join(' · ')}</div>}{mode==='美食模式'&&x.dishes?.length>0&&<div className="theme-tags">{x.dishes.map((d:{name:string},i:number)=><span key={i}>{d.name}</span>)}</div>}<div className="theme-people">{personal?(thought&&<PersonalThought text={thought}/>):publicPeople(r).map(p=><Bubble key={p.id} p={p}/>)}</div></article>})}</div></div>}</section>
 })
 if(!personal){
   const visible=cards.filter(Boolean)
   if(!visible.length)return null
   return <>
     <div className="personal-slices-banner">
       <h2><span><Layers size={19}/></span>共同切片</h2>
       {hasSelections&&<button type="button" className="export-hide" onClick={()=>setCollapsed(Object.fromEntries(sections.map(({mode})=>[mode,!allCollapsed])))}>{allCollapsed?'全部展开':'全部收起'}</button>}
     </div>
     <div className="personal-slices">
       <div className="personal-slice-column">{visible.filter((_,i)=>i%2===0)}</div>
       <div className="personal-slice-column">{visible.filter((_,i)=>i%2===1)}</div>
     </div>
   </>
 }
 return <>
   <div className="personal-slices-banner">
     <h2><span><Layers size={19}/></span>生活切片</h2>
     {hasSelections&&<button type="button" className="export-hide" onClick={()=>setCollapsed(Object.fromEntries(sections.map(({mode})=>[mode,!allCollapsed])))}>{allCollapsed?'全部展开':'全部收起'}</button>}
   </div>
   <div className="personal-slices">
     <div className="personal-slice-column">{cards[0]}{cards[2]}</div>
     <div className="personal-slice-column">{cards[1]}{cards[3]}{cards[4]}</div>
   </div>
 </>
}

function PersonalThought({text}:{text:string}){
 const [expanded,setExpanded]=useState(false)
 const [overflow,setOverflow]=useState(false)
 const paragraph=useRef<HTMLParagraphElement>(null)
 useEffect(()=>{
   const node=paragraph.current
   if(!node||expanded)return
   const measure=()=>setOverflow(node.scrollHeight>node.clientHeight+1)
   measure()
   const observer=new ResizeObserver(measure)
   observer.observe(node)
   return ()=>observer.disconnect()
 },[expanded,text])
 return <div>
   <p ref={paragraph} className={'personal-theme-thought'+(expanded?'':' personal-theme-thought-clamped')}>{text}</p>
   {(overflow||expanded)&&<button type="button" className="personal-thought-toggle export-hide" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起':'展开全文'}</button>}
 </div>
}
