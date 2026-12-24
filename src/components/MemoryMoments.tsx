import type {EventRecord} from '../types'
import {HeartHandshake,Bookmark,ChevronRight,Star} from 'lucide-react'
import {publicPeople,average} from './MemoryThemes'
import {eventSpan,summarizeMemories} from './memoryModel'
import './MemoryMoments.css'
export function buildMoments(rows:EventRecord[],start:string,end:string,today:string){
 const rated=rows.map(record=>({record,people:publicPeople(record).filter(p=>typeof p.score==='number'&&p.score>0)})).filter(x=>x.people.length>=2)
 const praise=[...rated].filter(x=>x.people.every(p=>p.score!>=4)).sort((a,b)=>(average(b.record)||0)-(average(a.record)||0)||b.record.dateStr.localeCompare(a.record.dateStr))[0]
 const difference=[...rated].filter(x=>Math.max(...x.people.map(p=>p.score!))-Math.min(...x.people.map(p=>p.score!))>=1).sort((a,b)=>(Math.max(...b.people.map(p=>p.score!))-Math.min(...b.people.map(p=>p.score!)))-(Math.max(...a.people.map(p=>p.score!))-Math.min(...a.people.map(p=>p.score!))))[0]
 const tags=new Map<string,Set<string>>()
 for(const r of rows)for(const p of publicPeople(r))for(const tag of p.tags){const people=tags.get(tag)||new Set<string>();people.add(p.id);tags.set(tag,people)}
 const common=[...tags].filter(([,people])=>people.size>=2).sort((a,b)=>b[1].size-a[1].size||a[0].localeCompare(b[0],'zh-CN')).slice(0,6)
 const stats=summarizeMemories(rows,start,end,today)
 const days=[...stats.days].sort((a,b)=>b[1].length-a[1].length||b[0].localeCompare(a[0]))
 const highlights:{title:string;date:string;description:string;records:EventRecord[]}[]=[]
 if(days[0]?.[1].length>=2)highlights.push({title:'丰富的一天',date:days[0][0],description:days[0][1].length+' 条共同记录',records:days[0][1]})
 const varied=[...days].sort((a,b)=>new Set(b[1].map(r=>r.parent_tag)).size-new Set(a[1].map(r=>r.parent_tag)).size)[0]
 if(varied&&new Set(varied[1].map(r=>r.parent_tag)).size>=2&&varied[0]!==days[0]?.[0])highlights.push({title:'多姿多彩的一天',date:varied[0],description:new Set(varied[1].map(r=>r.parent_tag)).size+' 种活动',records:varied[1]})
 let revisit:{gap:number;date:string;name:string;records:EventRecord[]}|undefined
 for(const place of stats.places){const dates=[...new Set(place.records.map(r=>eventSpan(r)?.start).filter((d):d is string=>!!d))].sort();for(let i=1;i<dates.length;i++){const gap=(Date.parse(dates[i])-Date.parse(dates[i-1]))/86400000;if(gap>=30&&(!revisit||gap>revisit.gap))revisit={gap,date:dates[i],name:place.name,records:place.records}}}
 if(revisit)highlights.push({title:'又回到老地方',date:revisit.date,description:'时隔 '+revisit.gap+' 天，再访 '+revisit.name,records:revisit.records})
 const months=new Map<string,EventRecord[]>()
 for(const r of rows){const d=eventSpan(r)?.start;if(d&&d>=start&&d<=end){const key=d.slice(0,7);months.set(key,[...(months.get(key)||[]),r])}}
 const month=[...months].sort((a,b)=>b[1].length-a[1].length||b[0].localeCompare(a[0]))[0]
 if(month&&month[1].length>=2)highlights.push({title:'热闹的月份',date:month[0],description:month[1].length+' 条共同记录',records:month[1]})
 return {praise,difference,common,highlights:highlights.slice(0,4)}
}
export function MemoryMoments({rows,start,end,today,open,choose}:{rows:EventRecord[];start:string;end:string;today:string;open:(r:EventRecord)=>void;choose:(d:{title:string;records:EventRecord[]})=>void}){
 const m=buildMoments(rows,start,end,today)
 return <>{(m.praise||m.difference||m.common.length>0)&&<section className="memory-card memory-moments"><h2><HeartHandshake size={22}/>默契时刻</h2><p className="memory-muted">只统计向当前空间公开的评分、标签和感想</p><div className="moment-grid">{[{item:m.praise,label:'一致好评'},{item:m.difference,label:'各有所爱'}].map(({item,label})=>item&&<article className="moment-card" key={label}><span className="moment-kind">{label}</span><button className="moment-title" onClick={()=>open(item.record)}><b>{item.record.title}</b><ChevronRight size={17}/></button>{item.people.map(p=><div className="moment-person" key={p.id}><span className="theme-avatar">{p.avatar}</span><div><b>{p.name}</b><span className="theme-stars">{Array.from({length:5},(_,i)=><Star key={i} size={12} fill={i<Math.round(p.score!)?'currentColor':'none'}/>)} {p.score!.toFixed(1)}</span>{p.thought?.trim()&&<p className="moment-thought">{p.thought}</p>}</div></div>)}</article>)}</div>{m.common.length>0&&<div className="moment-common"><b>共同偏好</b>{m.common.map(([tag,people])=><span key={tag}>{tag}<small>{people.size} 人</small></span>)}</div>}</section>}{m.highlights.length>0&&<section className="memory-card memory-days"><h2><Bookmark size={22}/>值得翻看的日子</h2><div className="moment-days">{m.highlights.map(d=><button key={d.title} onClick={()=>choose({title:d.title+' · '+d.date,records:d.records})}><span className="moment-date"><b>{d.date.slice(5).replace('-',' / ')}</b><small>{d.date.slice(0,4)}</small></span><span className="moment-day-text"><b>{d.title}</b><small>{d.description}</small></span><ChevronRight size={18}/></button>)}</div></section>}</>
}
