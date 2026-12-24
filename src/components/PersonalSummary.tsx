import {useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft, CalendarDays, ChartNoAxesCombined, CheckCircle2, Sparkles} from 'lucide-react'
import type {CalendarRecord, EventRecord} from '../types'
import {MemoryDate} from './MemoryDate'
import {dayKey, eventSpan, stepDay, summarizeMemories, validDay, weekday} from './memoryModel'
import './SharedMemories.css'

const modes=['普通模式','美食模式','演出模式','旅行模式']
const card='rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7'
function daysBetween(start:string,end:string){
  return Math.floor((Date.parse(end)-Date.parse(start))/86400000)+1
}

export function PersonalSummary({records,enabled}:{records:CalendarRecord[];enabled:(mode:string)=>boolean}){
  const navigate=useNavigate()
  const today=dayKey(new Date())
  const [range,setRange]=useState('recent')
  const [from,setFrom]=useState(stepDay(today,-29))
  const [to,setTo]=useState(today)
  const [month,setMonth]=useState('')
  const [selected,select]=useState('')
  const events=records.filter((r):r is EventRecord=>r.type==='special'&&enabled(r.parent_tag||'普通模式'))
  const habits=records.filter(r=>r.type==='daily')
  const habitStart=(h:typeof habits[number])=>validDay(h.startDate)?h.startDate:[dayKey(new Date(h.createdAt)),...(h.completedDates||[]).filter(validDay)].sort()[0]
  const earliest=[today,...events.map(r=>eventSpan(r)?.start).filter(validDay),...habits.map(habitStart).filter(validDay)].sort()[0]
  const start=range==='custom'?from:range==='year'?today.slice(0,4)+'-01-01':range==='all'?earliest:stepDay(today,-29)
  const end=range==='custom'?to:today
  const valid=validDay(start)&&validDay(end)&&start<=end&&end<=today
  const rows=valid?events.filter(r=>{const span=eventSpan(r);return span&&span.start<=end&&span.end>=start}):[]
  const diary=new Map<string,typeof rows>()
  const checks=new Map<string,string[]>()
  for(const r of rows){
    const span=eventSpan(r)!
    const date=span.start<start?start:span.start
    diary.set(date,[...(diary.get(date)||[]),r])
  }
  const progress=valid?habits.map(h=>{
    const first=[habitStart(h),start].sort()[1]
    const last=[validDay(h.endDate)?h.endDate:end,end].sort()[0]
    const days=first<=last?daysBetween(first,last):0
    const repeat=h.repeatDays??[0,1,2,3,4,5,6]
    let planned=Math.floor(days/7)*repeat.length
    for(let i=0;i<days%7;i++)if(repeat.includes((weekday(first)+i)%7))planned++
    let scheduledChecks=0
    let total=0
    for(const d of new Set(h.completedDates||[])){
      if(!validDay(d)||d<start||d>end)continue
      total++
      checks.set(d,[...(checks.get(d)||[]),h.content])
      if(d>=first&&d<=last&&repeat.includes(weekday(d)))scheduledChecks++
    }
    return {id:h.id,name:h.content,planned,scheduledChecks,total}
  }).filter(h=>h.planned||h.total):[]
  const totalChecks=progress.reduce((sum,h)=>sum+h.total,0)
  const activeDays=new Set([...diary.keys(),...checks.keys()]).size
  const months:string[]=[]
  if(valid)for(let y=Number(start.slice(0,4)),m=Number(start.slice(5,7));;){
    const key=y+'-'+String(m).padStart(2,'0')
    if(key>end.slice(0,7))break
    months.push(key)
    if(++m===13){y++;m=1}
  }
  const activeMonth=months.includes(month)?month:months[months.length-1]
  const firstDay=activeMonth&&activeMonth+'-01'
  const monthDays:string[]=[]
  if(firstDay)for(let d=firstDay;d.startsWith(activeMonth!);d=stepDay(d,1))monthDays.push(d)
  const day=selected&&selected.startsWith(activeMonth||'')&&selected>=start&&selected<=end?selected:''
  const highlights=[...diary].filter(([,items])=>items.length>=2).sort((a,b)=>b[1].length-a[1].length||b[0].localeCompare(a[0])).slice(0,3)
  const highlightsToShow=highlights.length?highlights:[...diary].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,3)
  return <main className="min-h-screen bg-gradient-to-br from-indigo-50 via-stone-50 to-rose-50 text-slate-800">
    <div className="mx-auto grid max-w-4xl gap-5 px-4 py-6 sm:py-10">
      <header className="flex items-center gap-3"><button type="button" aria-label="返回主页" onClick={()=>navigate('/')} className="rounded-xl bg-white p-3"><ArrowLeft size={20}/></button><h1 className="text-2xl font-black">个人总结</h1></header>
      <section className={card}>
        <div className="flex flex-wrap gap-2">{[['recent','最近 30 天'],['year','今年'],['all','全部'],['custom','自定义']].map(([key,label])=><button key={key} type="button" aria-pressed={range===key} onClick={()=>{setRange(key);select('');setMonth('')}} className={'rounded-full px-4 py-2 text-sm font-semibold '+(range===key?'bg-indigo-600 text-white':'bg-indigo-50 text-indigo-800')}>{label}</button>)}</div>
        {range==='custom'&&<div className="memory-dates mt-4"><MemoryDate label="开始" value={from} max={today} onChange={setFrom}/><MemoryDate label="结束" value={to} max={today} onChange={setTo}/></div>}
        {valid?<p className="mt-4 text-sm text-slate-500">{start} 至 {end}</p>:<p role="alert" className="mt-4 text-rose-700">请选择有效的日期范围。</p>}
        {valid&&<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{[[rows.length,'条事件记录'],[activeDays,'天留下记录'],...(enabled('打卡模式')?[[totalChecks,'次打卡']]:[])].map(([n,label])=><div key={label} className="rounded-2xl bg-indigo-50 px-3 py-4"><strong className="block text-3xl text-indigo-700">{n}</strong><span className="text-sm text-slate-600">{label}</span></div>)}</div>}
      </section>
      {valid&&<>
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays size={20} className="text-indigo-600"/>记录热力图</h2>
          <select aria-label="热力图月份" value={activeMonth||''} onChange={e=>{setMonth(e.target.value);select('')}} className="rounded-xl bg-slate-100 px-3 py-2">{months.map(m=><option key={m}>{m}</option>)}</select></div>
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs sm:max-w-md">
            {['一','二','三','四','五','六','日'].map(d=><span key={d} className="text-slate-500">{d}</span>)}
            {firstDay&&Array.from({length:(weekday(firstDay)+6)%7},(_,i)=><span key={i}/>)}
            {monthDays.map(d=>{
              const count=(diary.get(d)?.length||0)+(checks.get(d)?.length||0)
              const tone=diary.has(d)&&checks.has(d)?'bg-violet-700 text-white':diary.has(d)?'bg-indigo-100 text-indigo-900':checks.has(d)?'bg-emerald-100 text-emerald-900':'bg-slate-50 text-slate-500'
              return <button key={d} type="button" disabled={d<start||d>end||!count} aria-pressed={day===d} aria-label={d+'，'+count+' 项记录与打卡'} onClick={()=>select(d)} className={'aspect-square rounded-lg font-semibold disabled:opacity-50 '+tone+(day===d?' ring-2 ring-violet-500 ring-offset-1':'')}>{Number(d.slice(-2))}</button>
            })}
          </div>
          <p className="mt-3 text-sm text-slate-600"><span className="text-indigo-700">● 事件</span>　<span className="text-emerald-700">● 打卡</span>　<span className="text-violet-700">● 两者都有</span></p>
          {day&&<div className="mt-4 rounded-xl bg-slate-50 p-4"><b>{day}</b><ul className="mt-2 grid gap-1">{diary.get(day)?.map(r=><li key={r.id}>{r.title}</li>)}{checks.get(day)?.map((h,i)=><li className="text-emerald-700" key={i}>✓ {h}</li>)}</ul></div>}
        </section>
        <section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-bold"><ChartNoAxesCombined size={20} className="text-orange-600"/>生活切片</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{modes.filter(enabled).map(mode=>{
            const group=rows.filter(r=>mode==='普通模式'?!modes.slice(1).includes(r.parent_tag||''):r.parent_tag===mode)
            const places=summarizeMemories(group,start,end,today)
            const top=[...places.places].sort((a,b)=>b.records.length-a.records.length)[0]
            const name=mode.replace('模式','')
            return <div key={mode} className="rounded-2xl bg-orange-50 p-4"><b>{name} · {group.length} 条</b>
              {mode==='旅行模式'&&places.cities.length>0&&<p className="mt-1 text-sm">到访 {places.cities.length} 座城市 · {places.cities.slice(0,3).map(c=>c.name).join('、')}</p>}
              {mode!=='旅行模式'&&places.places.length>0&&<p className="mt-1 text-sm">{places.places.length} 处地点{top&&top.records.length>1?' · '+top.name+' '+top.records.length+' 次':''}</p>}
            </div>
          })}</div>
        </section>
        {enabled('打卡模式')&&<section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-bold"><CheckCircle2 size={20} className="text-emerald-600"/>习惯养成</h2>
          {progress.length?<ul className="mt-4 grid gap-3">{progress.sort((a,b)=>b.total-a.total).map(h=><li key={h.id} className="rounded-2xl bg-emerald-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-1"><b>{h.name}</b><span className="text-sm text-emerald-900">{h.planned? h.scheduledChecks+'/'+h.planned+' 个计划日 · '+Math.round(h.scheduledChecks/h.planned*100)+'%':'这段时间无计划日'} · 打卡 {h.total} 次</span></div>
            {h.planned>0&&<progress aria-label={h.name+'完成率'} className="mt-2 h-2 w-full accent-emerald-600" value={h.scheduledChecks} max={h.planned}/>}
          </li>)}</ul>:<p className="mt-4 text-sm text-slate-500">所选时间内没有打卡或计划日。</p>}
        </section>}
        <section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={20} className="text-blue-600"/>值得翻看的日子</h2>
          {highlightsToShow.length?<div className="mt-4 grid gap-3">{highlightsToShow.map(([date,items])=><details key={date} className="rounded-2xl bg-blue-50 px-4 py-3"><summary className="cursor-pointer font-semibold">{date} · {items.length} 条记录{new Set(items.map(r=>r.parent_tag||'普通模式')).size>1?' · 做了好几种事':''}</summary><ul className="mt-3 space-y-2">{items.map(r=><li key={r.id}><b>{r.title}</b>{r.extra_data?.thought&&typeof r.extra_data.thought==='string'&&<p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{r.extra_data.thought}</p>}</li>)}</ul></details>)}</div>:<p className="mt-4 text-sm text-slate-500">所选时间内没有事件记录。</p>}
        </section>
      </>}
    </div>
  </main>
}
