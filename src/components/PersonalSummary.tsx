import {MemoryExport} from './MemoryExport'
import {SummaryFilter} from './SummaryFilter'
import {useState,type CSSProperties} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft, CalendarDays, ChartNoAxesCombined, CheckCircle2, Sparkles, Footprints, Hash, Heart, Utensils, Ticket, Plane, BookOpen, Bookmark, ChevronRight, Star} from 'lucide-react'
import type {CalendarRecord, EventRecord} from '../types'
import {SummaryDateRange,SummaryFilterPanel,summaryPresets} from './SummaryDateRange'
import {dayKey, eventSpan, stepDay, summarizeMemories, validDay, weekday} from './memoryModel'
import {MemoryDetail,Card,FootprintMap,Heatmap,Stat} from './SharedMemories'
import {average,themeStats} from './MemoryThemes'
import {PersonalWordCloud} from './PersonalWordCloud'
import './MemoryMoments.css'
import './PersonalSummary.css'

const modes=['普通模式','美食模式','演出模式','旅行模式']
const colors=['#5577ad','#c57938','#9061ae','#378b72']
const icons=[BookOpen,Utensils,Ticket,Plane]
const tone=(mode?:string)=>colors[Math.max(0,modes.indexOf(mode||''))]
const score=(r:EventRecord)=>{
  const value=Number(r.extra_data?.rating??r.extra_data?.score??average(r))
  return Number.isFinite(value)&&value>0?value:0
}
function daysBetween(start:string,end:string){
  return Math.floor((Date.parse(end)-Date.parse(start))/86400000)+1
}

export function PersonalSummary({records,enabled}:{records:CalendarRecord[];enabled:(mode:string)=>boolean}){
  const navigate=useNavigate()
  const today=dayKey(new Date())
  const [detail,setDetail]=useState<{title:string;records:EventRecord[]}>()
  const [filtersOpen,setFiltersOpen]=useState(false)
  const [collapsed,setCollapsed]=useState<Record<string,boolean>>({})
  const [range,setRange]=useState<string>('30d')
  const [from,setFrom]=useState(stepDay(today,-29))
  const [to,setTo]=useState(today)
  const [year,setYear]=useState('')
  const [place,setPlace]=useState('')
  const [selected,select]=useState('')
  const events=records.filter((r):r is EventRecord=>r.type==='special'&&enabled(r.parent_tag||'普通模式'))
  const habits=records.filter(r=>r.type==='daily')
  const habitStart=(h:typeof habits[number])=>validDay(h.startDate)?h.startDate:[dayKey(new Date(h.createdAt)),...(h.completedDates||[]).filter(validDay)].sort()[0]
  const earliest=[today,...events.map(r=>eventSpan(r)?.start).filter(validDay),...habits.map(habitStart).filter(validDay)].sort()[0]
  const start=range==='custom'?from:range==='year'?today.slice(0,4)+'-01-01':range==='all'?earliest:range==='month'?today.slice(0,7)+'-01':stepDay(today,-29)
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
    const done:string[]=[]
    for(const d of new Set(h.completedDates||[])){
      if(!validDay(d)||d<start||d>end)continue
      total++
      done.push(d)
      checks.set(d,[...(checks.get(d)||[]),h.content])
      if(d>=first&&d<=last&&repeat.includes(weekday(d)))scheduledChecks++
    }
    let streak=0,longest=0,previous=''
    for(const d of done.sort()){
      streak=previous&&stepDay(previous,1)===d?streak+1:1
      longest=Math.max(longest,streak)
      previous=d
    }
    return {id:h.id,name:h.content,color:h.color?.bg,planned,scheduledChecks,total,longest}
  }).filter(h=>h.planned||h.total):[]
  const totalChecks=progress.reduce((sum,h)=>sum+h.total,0)
  const activeDays=new Set([...diary.keys(),...checks.keys()]).size
  const activeYear=year&&year>=start.slice(0,4)&&year<=end.slice(0,4)?Number(year):Number(end.slice(0,4))
  const stats=summarizeMemories(rows,start,end,today)
  const mapPoints=stats.places.flatMap(p=>modes.flatMap((mode,i)=>{
    const records=p.records.filter(r=>(modes.includes(r.parent_tag||'')?r.parent_tag:'普通模式')===mode)
    return records.length?[{...p,key:p.key+':'+i,records}]:[]
  }))
  const activePlace=mapPoints.find(p=>p.key===place)
  const selectedDay=selected>=start&&selected<=end?selected:''
  const best=[...progress].sort((a,b)=>b.longest-a.longest||b.total-a.total)[0]
  const cloudStart=activeYear+'-01-01'
  const cloudEnd=[activeYear+'-12-31',today].sort()[0]
  const cloudRows=events.filter(r=>{const span=eventSpan(r);return span&&span.start<=cloudEnd&&span.end>=cloudStart})
  const cloudPlaces=summarizeMemories(cloudRows,cloudStart,cloudEnd,today).places.map(p=>p.name)
  const highlights=[...diary].filter(([,items])=>items.length>1).sort((a,b)=>b[1].length-a[1].length).slice(0,3)
  return <main className="memory-page personal-memory">
    <header className="memory-top"><button type="button" aria-label="返回主页" onClick={()=>navigate('/')}><ArrowLeft size={21}/></button><h1>个人总结</h1><SummaryFilter open={filtersOpen} toggle={()=>setFiltersOpen(!filtersOpen)}/>{valid&&<MemoryExport personal/>}</header>
    <div className="memory-body">
      {filtersOpen&&<SummaryFilterPanel range={<SummaryDateRange presets={[...summaryPresets,['all','全部']]} preset={range}
        onPreset={key=>{setRange(key);select('');setYear('');setPlace('')}}
        start={from} end={to} maxStart={today} maxEnd={today}
        onStart={v=>{setFrom(v);select('');setPlace('')}} onEnd={v=>{setTo(v);select('');setPlace('')}}
        label={start.replaceAll('-','.')+' - '+end.replaceAll('-','.')}/>}/>}
      {!valid?<p role="alert" className="memory-warning">请选择有效的日期范围。</p>:<>
        <section className="memory-hero personal-hero">
          <div className="memory-hero-main"><div><span className="memory-hero-caption">{start} 至 {end}</span><h2>日子里的小事<span>在 <strong>{activeDays}</strong> 天里留下了记录</span></h2></div><div className="memory-heart" aria-hidden="true"><Sparkles size={39}/><Heart size={24}/></div></div>
          <div className="memory-stats"><Stat number={rows.length} label="条事件记录"/><Stat number={stats.places.length} label="处地点"/><Stat number={stats.cities.length} label="座城市"/>{enabled('打卡模式')&&<Stat number={totalChecks} label="次习惯打卡"/>}</div>
        </section>
        <Card title="留下记录的日子" icon={<CalendarDays size={22}/>}>
          <div className="memory-heat-heading"><span className="memory-muted">每格一天，颜色越深，事件与打卡越多</span><select aria-label="热力图年份" value={activeYear} onChange={e=>{setYear(e.target.value);select('')}}>{Array.from({length:Number(end.slice(0,4))-Number(start.slice(0,4))+1},(_,i)=>Number(end.slice(0,4))-i).map(y=><option key={y} value={y}>{y} 年</option>)}</select></div>
          <Heatmap year={activeYear} start={start} end={end} days={diary} checks={checks} choose={()=>{}} onDay={select}/>
          {selectedDay&&<div className="personal-detail"><b>{selectedDay}</b><ul>{diary.get(selectedDay)?.map(r=><li key={r.id}>{r.title}</li>)}{checks.get(selectedDay)?.map((h,i)=><li key={i}>✓ {h}</li>)}</ul></div>}
        </Card>
        <div className="personal-columns">
        <Card title="生活足迹" icon={<Footprints size={22}/>} tone="green">
          <div className="personal-map-key">{modes.filter(enabled).map(mode=><span key={mode} style={{color:tone(mode)}}>● {mode.replace('模式','')}</span>)}</div>
          <FootprintMap places={mapPoints} pick={p=>setPlace(p.key)} color={p=>tone(p.records[0]?.parent_tag)}/>
          {activePlace&&<div className="personal-detail"><b>{activePlace.name}</b><ul>{activePlace.records.map(r=><li key={r.id}>{r.title} · {eventSpan(r)?.start}</li>)}</ul></div>}
        </Card>
        {enabled('打卡模式')&&<Card title="习惯养成" icon={<CheckCircle2 size={22}/>} tone="habit">
          <div className="personal-metrics"><Stat number={totalChecks} label="次打卡"/><Stat number={checks.size} label="天有打卡"/><Stat number={best?.longest||0} label="天最长连续打卡"/></div>
          {!!best?.longest&&<p className="personal-insight">「{best.name}」最长连续打卡 {best.longest} 天。</p>}
          {progress.length?<ul className="personal-habits">{[...progress].sort((a,b)=>b.total-a.total).map(h=><li key={h.id}>
            <div className="habit-card-heading">
              <span className="habit-card-icon" style={{'--habit-color':h.color||'#93c5fd'} as CSSProperties}><CheckCircle2 size={17}/></span>
              <b>{h.name}</b>
              {h.planned>0&&<strong>{Math.round(h.scheduledChecks/h.planned*100)}%</strong>}
            </div>
            {h.planned>0&&<progress aria-label={h.name+'完成率'} value={h.scheduledChecks} max={h.planned}/>}
            <div className="habit-card-caption"><small>{h.planned?h.scheduledChecks+' / '+h.planned+' 个计划日':'无计划日'}</small><small>打卡 {h.total} 次{h.longest>0?' · 最长连续 '+h.longest+' 天':''}</small></div>
          </li>)}</ul>:<p className="memory-muted">所选时间内没有打卡或计划日。</p>}
        </Card>}
        </div>
        <Card title="生活切片" icon={<ChartNoAxesCombined size={22}/>}>
          <div className="personal-slices">{modes.filter(enabled).map(mode=>{
            const group=rows.filter(r=>mode==='普通模式'?!modes.slice(1).includes(r.parent_tag||''):r.parent_tag===mode)
            const Icon=icons[modes.indexOf(mode)]
            const metrics=mode==='普通模式'?[[group.length,'条事件']]:themeStats(group,mode,start,end).metrics
            const picks=[...group].sort((a,b)=>score(b)-score(a)||(eventSpan(b)?.start||'').localeCompare(eventSpan(a)?.start||'')).slice(0,2)
            return <article className="personal-slice" key={mode} style={{'--slice-color':tone(mode)} as CSSProperties}>
              <h3><Icon size={19}/>{mode.replace('模式','')}{!!picks.length&&<button type="button" className="personal-slice-toggle" aria-expanded={!collapsed[mode]} aria-label={collapsed[mode]?'展开精选回忆':'收起精选回忆'} onClick={()=>setCollapsed(prev=>({...prev,[mode]:!prev[mode]}))}><ChevronRight size={17}/></button>}</h3>
              <div className="personal-metrics">{metrics.map(([n,label])=><Stat key={label} number={Number(n)} label={String(label)}/>)}</div>
              {!!picks.length&&!collapsed[mode]&&<div className="theme-selection-heading personal-selection">精选回忆</div>}
              {!collapsed[mode]&&picks.map(r=>{
                const photo=r.imageUrls?.find(url=>/^https?:\/\//.test(url))
                const thought=r.extra_data?.thought??r.extra_data?.comment??r.reflection
                const rating=score(r)
                return <article className="theme-experience personal-experience" key={r.id}>
                  <div className="theme-record-title"><span><small>{eventSpan(r)?.start}</small><b>{r.title}</b></span>
                    {rating>0&&<span className="personal-rating"><Star size={13} fill="currentColor"/> {rating.toFixed(1)}</span>}
                  </div>
                  {photo&&<img src={photo} alt="" loading="lazy" className="personal-experience-photo"/>}
                  {typeof thought==='string'&&thought.trim()&&<div className="personal-quote"><p>{thought}</p></div>}
                </article>
              })}
              {!picks.length&&<p className="memory-muted">这段时间没有此类记录。</p>}
            </article>
          })}</div>
        </Card>
        <div className="personal-columns">
          <section className="memory-card memory-days">
            <h2><Bookmark size={22}/>值得翻看的日子</h2>
            <div className="moment-days personal-moment-days">{highlights.map(([date,items])=><button type="button" key={date} onClick={()=>setDetail({title:date,records:items})}><span className="moment-date"><b>{date.slice(5).replace('-',' / ')}</b><small>{date.slice(0,4)}</small></span><span className="moment-day-text"><b>{new Set(items.map(r=>r.parent_tag||'普通模式')).size>1?'活动多样的一天':'记录丰富的一天'}</b><small>{items.length} 条记录</small></span><ChevronRight size={18}/></button>)}</div>
            {!highlights.length&&<p className="memory-muted personal-empty">所选时间内暂无单日多条记录。</p>}
          </section>
          <Card title="关键词" icon={<Hash size={22}/>}>
            <PersonalWordCloud rows={cloudRows} places={cloudPlaces}/>
          </Card>
        </div>
      </>}
    </div>
    {detail&&<MemoryDetail detail={detail} close={()=>setDetail(undefined)}/>}
  </main>
}
