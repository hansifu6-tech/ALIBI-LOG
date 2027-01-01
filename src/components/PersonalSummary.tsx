import {MemoryExport} from './MemoryExport'
import {SummaryFilter} from './SummaryFilter'
import {useState,type CSSProperties} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft, CalendarDays, CheckCircle2, Sparkles, Footprints, Hash, Heart, Bookmark, ChevronRight} from 'lucide-react'
import type {CalendarRecord, EventRecord} from '../types'
import {PastYearSelect,SummaryDateRange,SummaryFilterPanel,summaryPresetsWithAll} from './SummaryDateRange'
import {dayKey, eventSpan, stepDay, summarizeMemories, validDay} from './memoryModel'
import {computeHabitProgress, getHabitStart} from './habitStats'
import {MemoryDetail,Card,FootprintMap,Heatmap,Stat} from './SharedMemories'
import {MemoryThemes} from './MemoryThemes'
import {SummaryEpilogue} from './SummaryEpilogue'
import {PersonalWordCloud} from './PersonalWordCloud'
import './MemoryMoments.css'
import './PersonalSummary.css'

const modes=['普通模式','美食模式','演出模式','旅行模式','书影音模式']
const colors=['#5577ad','#c57938','#9061ae','#378b72','#f43f5e']
const tone=(mode?:string)=>colors[Math.max(0,modes.indexOf(mode||''))]

export function PersonalSummary({records,enabled}:{records:CalendarRecord[];enabled:(mode:string)=>boolean}){
  const navigate=useNavigate()
  const today=dayKey(new Date())
  const [detail,setDetail]=useState<{title:string;records:EventRecord[]}>()
  const [filtersOpen,setFiltersOpen]=useState(false)
  const [photo,setPhoto]=useState<string>()
  const [range,setRange]=useState<string>('30d')
  const [from,setFrom]=useState(stepDay(today,-29))
  const [to,setTo]=useState(today)
  const [year,setYear]=useState('')
  const [place,setPlace]=useState('')
  const [selected,select]=useState('')
  const events=records.filter((r):r is EventRecord=>r.type==='special'&&enabled(r.parent_tag||'普通模式'))
  const habits=records.filter(r=>r.type==='daily')
  const earliest=[today,...events.map(r=>eventSpan(r)?.start).filter(validDay),...habits.map(getHabitStart).filter(validDay)].sort()[0]
  const thisYear=Number(today.slice(0,4)),firstYear=Number(earliest.slice(0,4))
  const years=Array.from({length:thisYear-firstYear+1},(_,i)=>thisYear-i)
  const start=range==='custom'?from:range==='year'?today.slice(0,4)+'-01-01':range==='all'?earliest:range==='month'?today.slice(0,7)+'-01':range==='30d'?stepDay(today,-29):range+'-01-01'
  const end=[range==='custom'?to:/^\d{4}$/.test(range)?range+'-12-31':today,today].sort()[0]
  const valid=validDay(start)&&validDay(end)&&start<=end&&end<=today
  const rows=valid?events.filter(r=>{const span=eventSpan(r);return span&&span.start<=end&&span.end>=start}):[]
  const diary=new Map<string,typeof rows>()
  for(const r of rows){
    const span=eventSpan(r)!
    const date=span.start<start?start:span.start
    diary.set(date,[...(diary.get(date)||[]),r])
  }
  const {progress,checkDates:checks}=valid?computeHabitProgress(habits,start,end,today):{progress:[],checkDates:new Map<string,string[]>()}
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
    <header className="memory-top"><button type="button" aria-label="返回主页" onClick={()=>navigate('/')}><ArrowLeft size={21}/></button><h1>个人总结</h1><div className="summary-toolbar"><SummaryFilter open={filtersOpen} toggle={()=>setFiltersOpen(!filtersOpen)}/>{valid&&<MemoryExport personal/>}</div></header>
    <div className="memory-body">
      {filtersOpen&&<SummaryFilterPanel range={<SummaryDateRange presets={summaryPresetsWithAll} preset={range}
        onPreset={key=>{setRange(key);select('');setYear(/^\d{4}$/.test(key)?key:'');setPlace('')}}
        start={from} end={to} maxStart={today} maxEnd={today}
        onStart={v=>{setFrom(v);select('');setPlace('')}} onEnd={v=>{setTo(v);select('');setPlace('')}}
        label={start.replaceAll('-','.')+' - '+end.replaceAll('-','.')}
        extra={<PastYearSelect years={years} thisYear={thisYear} range={range} onChange={key=>{setRange(key);select('');setYear(key);setPlace('')}}/>}/>}/>}
      {!valid?<p role="alert" className="memory-warning">请选择有效的日期范围。</p>:<>
        <section className="memory-hero personal-hero">
          <div className="memory-hero-main"><div><span className="memory-hero-caption">{start} 至 {end}</span><h2>日子里的小事<span>在 <strong>{activeDays}</strong> 天里都有迹可循</span></h2></div><div className="memory-heart" aria-hidden="true"><Sparkles size={39}/><Heart size={24}/></div></div>
          <div className="memory-stats"><Stat number={rows.length} label="条事件记录"/><Stat number={stats.places.length} label="处地点"/><Stat number={stats.cities.length} label="座城市"/>{enabled('打卡模式')&&<Stat number={totalChecks} label="次习惯打卡"/>}</div>
        </section>
        <SummaryEpilogue
          mode="personal"
          rangeLabel={`${start} 至 ${end}`}
          rows={rows}
          cities={stats.cities.map(c=>c.name)}
          habits={enabled('打卡模式')?progress.map(h=>({name:h.name,total:h.total,longest:h.longest})):[]}
        />
        <Card title="留下记录的日子" icon={<CalendarDays size={22}/>}>
          <div className="memory-heat-heading"><span className="memory-muted">每格一天，颜色越深，事件与打卡越多</span><select aria-label="热力图年份" value={activeYear} onChange={e=>{setYear(e.target.value);select('')}}>{Array.from({length:Number(end.slice(0,4))-Number(start.slice(0,4))+1},(_,i)=>Number(end.slice(0,4))-i).map(y=><option key={y} value={y}>{y} 年</option>)}</select></div>
          <Heatmap year={activeYear} start={start} end={end} days={diary} checks={checks} choose={()=>{}} onDay={select}/>
          {selectedDay&&<div className="personal-detail"><b>{selectedDay}</b><ul>{diary.get(selectedDay)?.map(r=><li key={r.id}>{r.title}</li>)}{checks.get(selectedDay)?.map((h,i)=><li key={i}>✓ {h}</li>)}</ul></div>}
        </Card>
        <div className="personal-columns">
        <Card title="生活足迹" icon={<Footprints size={22}/>} tone="green">
          <div className="personal-map-key">{modes.filter(mode=>enabled(mode)&&mapPoints.some(p=>(p.records[0]?.parent_tag||'普通模式')===mode)).map(mode=><span key={mode} style={{color:tone(mode)}}>● {mode.replace('模式','')}</span>)}</div>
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
        <MemoryThemes rows={rows} enabled={enabled} start={start} end={end} preview={setPhoto} personal/>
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
    {photo&&<dialog className="memory-output" aria-label="照片预览" ref={node=>{if(node&&!node.open)node.showModal()}} onClose={()=>setPhoto(undefined)} onClick={event=>{if(event.target===event.currentTarget)setPhoto(undefined)}}>
      <div><strong>照片预览</strong><button type="button" aria-label="关闭" onClick={()=>setPhoto(undefined)}>×</button></div>
      <section><img src={photo} alt="记录照片"/></section>
    </dialog>}
    {detail&&<MemoryDetail detail={detail} close={()=>setDetail(undefined)}/>}
  </main>
}
