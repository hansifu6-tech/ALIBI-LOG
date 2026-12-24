import {SummaryFilter} from './SummaryFilter'
import {MemoryExport} from './MemoryExport'
import {MemoryMoments} from './MemoryMoments'
import {MemoryThemes} from './MemoryThemes'
import {SummaryDateRange,SummaryFilterPanel,summaryPresets} from './SummaryDateRange'
import {createMarkerContent} from './mapMarker'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,MapPin,Footprints,Heart,RefreshCw,Users,X,Utensils,Ticket,Plane} from 'lucide-react'
import type {EventRecord} from '../types'
import type {Space} from './Spaces'
import {dayKey,eventSpan,filterMemories,stepDay,summarizeMemories,weekday,type Footprint} from './memoryModel'
import './SharedMemories.css'

type Detail={title:string;records:EventRecord[]}
type Props={space:Space;events:EventRecord[];enabled:(name:string)=>boolean;close:()=>void;switchSpace:(button:HTMLButtonElement)=>void;error?:string;refresh:()=>void;preview:(url:string)=>void}
const fmt=(date:string)=>date.replaceAll('-','.')
export function Stat({number,label}:{number:number;label:string}){return <div className="memory-stat"><strong>{number.toLocaleString()}</strong><span>{label}</span></div>}
export function Card({title,icon,children,tone='theme'}:{title:string;icon:ReactNode;children:ReactNode;tone?:string}){
  return <section className="memory-card" data-tone={tone}><h2>{icon}{title}</h2>{children}</section>
}
function Ranked({rows,choose,empty}:{rows:{name:string;records:EventRecord[]}[];choose:(detail:Detail)=>void;empty:string}){
  if(!rows.length)return <p className="memory-muted">{empty}</p>
  return <div className="memory-ranks">{rows.slice(0,3).map((row,i)=><button key={row.name+'-'+i} onClick={()=>choose({title:row.name,records:row.records})}>
    <span className="memory-rank">{i+1}</span><span className="memory-rank-name"><b>{row.name}</b><span className="memory-bar"><i style={{width:100*row.records.length/rows[0].records.length+'%'}}/></span></span><span>{row.records.length} 次</span>
  </button>)}</div>
}
export function FootprintMap({places,pick,color}:{places:Footprint[];pick:(place:Footprint)=>void;color?:(place:Footprint)=>string}){
  const host=useRef<HTMLDivElement>(null)
  const click=useRef(pick)
  click.current=pick
  const points=places.filter(p=>p.lat!==undefined&&p.lng!==undefined)
  const signature=JSON.stringify(points.map(p=>[p.key,p.name,p.lat,p.lng,color?.(p),p.records.map(r=>r.id)]))
  const markerColor=useRef(color)
  markerColor.current=color
  const current=useRef(points)
  current.current=points
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading')
  useEffect(()=>{
    if(!current.current.length)return
    let active=true,map:any
    setStatus('loading')
    const begin=Date.now()
    function draw(){
      if(!active||!host.current||map)return
      const api=(window as any).AMap
      if(!api){if(Date.now()-begin>10000)setStatus('error');return}
      try{
        map=new api.Map(host.current,{zoom:5,resizeEnable:true,mapStyle:'amap://styles/whitesmoke'})
        const positions=new Map<string,number>()
        const markers=current.current.map(p=>{
          const positionKey=p.lng+":"+p.lat
          const stack=positions.get(positionKey)||0
          positions.set(positionKey,stack+1)
          const marker=new api.Marker({position:[p.lng,p.lat],title:p.name,content:createMarkerContent(p.name,undefined,markerColor.current?.(p)),anchor:'bottom-center',...(stack&&markerColor.current?{offset:new api.Pixel(0,-stack*30)}:{})})
          marker.on('click',()=>{const latest=current.current.find(item=>item.key===p.key);if(latest)click.current(latest)})
          return marker
        })
        map.add(markers)
        map.setFitView(markers,false,[36,36,36,36],15)
        setStatus('ready')
      }catch{setStatus('error')}
    }
    if(!(window as any).AMap&&!document.getElementById('amap-js-sdk')&&import.meta.env.VITE_AMAP_KEY){
      ;(window as any)._AMapSecurityConfig={securityJsCode:import.meta.env.VITE_AMAP_SECURITY_CODE||''}
      const script=document.createElement('script')
      script.id='amap-js-sdk';script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(import.meta.env.VITE_AMAP_KEY)
      script.async=true;document.head.appendChild(script)
    }
    draw()
    const timer=window.setInterval(()=>{draw();if(map||Date.now()-begin>10000)window.clearInterval(timer)},160)
    return ()=>{active=false;window.clearInterval(timer);map?.destroy()}
  },[signature])
  if(!points.length)return <div className="memory-map-empty"><MapPin size={33}/><b>暂无可定位的足迹</b><span>仍可从地点排行回看记录</span></div>
  return <div className="memory-map-wrap"><div ref={host} className="memory-map"/>{status!=='ready'&&<div className="memory-map-status">{status==='error'?'地图暂时无法加载，仍可查看地点排行':'正在加载地图…'}</div>}<small>已定位 {points.length} 处{places.length>points.length?' · '+(places.length-points.length)+' 处无坐标':''} · 点击标记查看记录</small></div>
}
export function Heatmap({year,start,end,days,choose,checks,onDay}:{year:number;start:string;end:string;days:Map<string,EventRecord[]>;choose:(d:Detail)=>void;checks?:Map<string,string[]>;onDay?:(day:string)=>void}){
  const first=year+'-01-01',last=year+'-12-31'
  const offset=(weekday(first)+6)%7
  const cells:Array<{date:string;row:number;column:number;count:number}>=[]
  const months:Array<{label:string;column:number}>=[]
  for(let d=first,i=offset;d<=last;d=stepDay(d,1),i++){
    const column=Math.floor(i/7)+2
    if(d.endsWith('-01'))months.push({label:Number(d.slice(5,7))+'月',column})
    cells.push({date:d,row:i%7+2,column,count:(days.get(d)?.length||0)+(checks?.get(d)?.length||0)})
  }
  const max=Math.max(1,...cells.map(c=>c.count))
  return <><div className="memory-heat-scroll"><div className="memory-heat" style={{gridTemplateColumns:'30px repeat('+Math.max(...cells.map(c=>c.column-1))+', minmax(10px,1fr))'}}>
    {months.map(m=><span className="memory-month" key={m.label} style={{gridColumn:m.column,gridRow:1}}>{m.label}</span>)}
    {['周一','周二','周三','周四','周五','周六','周日'].map((day,i)=><span key={day} className="memory-weekday" style={{gridRow:i+2,gridColumn:1}}>{day}</span>)}
    {cells.map(cell=>{
      const outside=cell.date<start||cell.date>end
      const level=cell.count?Math.max(1,Math.ceil(cell.count/max*4)):0
      const label=cell.date+' · '+cell.count+(checks?' 项记录与打卡':' 条记录')
      return <button key={cell.date} className="memory-cell" data-level={outside?-1:level} style={{gridColumn:cell.column,gridRow:cell.row}} title={label} aria-label={label} disabled={outside||!cell.count} onClick={()=>onDay?onDay(cell.date):choose({title:fmt(cell.date),records:days.get(cell.date)||[]})}/>
    })}
  </div></div><div className="memory-legend">少{[0,1,2,3,4].map(level=><i key={level} className="memory-cell" data-level={level}/>)}多</div></>
}
export function SharedMemories({space,events,enabled,close,switchSpace,error,refresh,preview}:Props){
  const today=dayKey(new Date()),thisYear=Number(today.slice(0,4))
  const [filtersOpen,setFiltersOpen]=useState(false)
  const [range,setRange]=useState('all')
  const [from,setFrom]=useState(thisYear+'-01-01')
  const [to,setTo]=useState(today)
  const [member,setMember]=useState('')
  const [heatYear,setHeatYear]=useState(thisYear)
  const [detail,setDetail]=useState<Detail>()
  const eligible=events.filter(e=>enabled(e.parent_tag||'普通模式'))
  const firstDates=eligible.map(eventSpan).filter((s):s is NonNullable<typeof s>=>!!s&&s.start<=today).map(s=>s.start).sort()
  const earliest=firstDates[0]||thisYear+'-01-01'
  const firstYear=Number(earliest.slice(0,4))
  const years=Array.from({length:thisYear-firstYear+1},(_,i)=>thisYear-i)
  const start=range==='all'?earliest:range==='custom'?from:range==='month'?today.slice(0,7)+'-01':range==='30d'?stepDay(today,-29):range==='year'?thisYear+'-01-01':range+'-01-01'
  const end=[range==='custom'?to:/^\d{4}$/.test(range)?range+'-12-31':today,today].sort()[0]
  const valid=start<=end&&!!start&&!!end
  const rows=valid?filterMemories(eligible,member,start,end,enabled,today):[]
  const stats=summarizeMemories(rows,start,end,today)
  const minY=valid?Number(start.slice(0,4)):thisYear,maxY=valid?Number(end.slice(0,4)):thisYear
  const year=Math.min(maxY,Math.max(minY,heatYear))
  function changeRange(value:string){
    setRange(value);setDetail(undefined)
    if(/^\d{4}$/.test(value))setHeatYear(Number(value))
    else setHeatYear(thisYear)
  }
  const selectedDetail=detail&&{...detail,records:detail.records.flatMap(record=>{const fresh=rows.find(r=>r.id===record.id);return fresh?[fresh]:[]})}
  return <main className="memory-page" aria-label="共同回忆">
    <header className="memory-top"><button onClick={close} aria-label="返回"><ArrowLeft size={21}/></button><h1>共同回忆</h1><button className="memory-space" onClick={e=>switchSpace(e.currentTarget)}><span>{space.icon}</span><b>{space.name}</b><ChevronDown size={16}/></button><SummaryFilter open={filtersOpen} toggle={()=>setFiltersOpen(!filtersOpen)}/>{valid&&rows.length>0&&!error&&<MemoryExport key={space.id} member={space.members.find(m=>m.id===member)?.nickname||''}/>}<button onClick={refresh} aria-label="刷新记录"><RefreshCw size={18}/></button></header>
    <div className="memory-body">
      {filtersOpen&&<SummaryFilterPanel range={<SummaryDateRange presets={[...summaryPresets,['all','全部']]} preset={range} onPreset={changeRange}
        start={from} end={to} maxStart={today} maxEnd={today}
        onStart={v=>{setFrom(v);setDetail(undefined)}} onEnd={v=>{setTo(v);setDetail(undefined)}}
        label={fmt(start)+' - '+fmt(end)}
        extra={firstYear<thisYear&&<select aria-label="往年" value={/^\d{4}$/.test(range)?range:''} onChange={e=>changeRange(e.target.value)} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-600"><option value="" disabled>往年</option>{years.filter(y=>y<thisYear).map(y=><option key={y} value={y}>{y} 年</option>)}</select>}/>}>
        <div className="memory-controls space-y-4" style={{display:'block'}}>
          <h4 className="flex items-center gap-2 text-sm font-black tracking-widest text-gray-800"><Users size={14} className="text-blue-500"/>成员</h4>
          <details className="memory-member-menu"><summary><span className="memory-member-avatar">{space.members.find(m=>m.id===member)?.avatar||<Users size={18}/>}</span><b>{space.members.find(m=>m.id===member)?.nickname||'全部成员'}</b><ChevronDown size={16}/></summary><div className="memory-member-options">{[{id:'',nickname:'全部成员',avatar:'👥'},...space.members].map(m=><button key={m.id} type="button" aria-pressed={member===m.id} onClick={e=>{setMember(m.id);setDetail(undefined);e.currentTarget.closest('details')?.removeAttribute('open')}}><span className="memory-member-avatar">{m.avatar}</span><span>{m.nickname}</span><span className="memory-member-check">{member===m.id?'✓':''}</span></button>)}</div></details>
        </div>
      </SummaryFilterPanel>}
      {error&&<p role="alert" className="memory-warning">{error}</p>}
      {!valid?<p role="alert" className="memory-warning">请选择有效的日期范围</p>:<>
      <section className="memory-hero"><div className="memory-hero-main"><div><span className="memory-hero-caption">{space.icon} {space.name} · {range==='all'?'所有回忆':fmt(start)+' – '+fmt(end)}</span><h2>一起走过的日子，<span>留下了 <strong>{rows.length}</strong> 条记录</span></h2></div><div className="memory-heart" aria-hidden="true"><Heart size={45}/><span>{space.icon}</span><Heart size={25}/></div></div>
        <div className="memory-stats"><Stat number={stats.days.size} label="天有共同记录"/><Stat number={stats.cities.length} label="座已识别城市"/><Stat number={stats.places.length} label="个地点"/>{enabled('旅行模式')&&<Stat number={stats.trips} label="次旅行"/>}</div>
      </section>
      <Card title="相聚的日子" icon={<CalendarDays size={22}/>}>
        <div className="memory-heat-heading"><span className="memory-muted">颜色越深，记录越丰富</span><div><button aria-label="上一年" disabled={year<=minY} onClick={()=>{setHeatYear(year-1);setDetail(undefined)}}><ChevronLeft size={18}/></button><b>{year}年</b><button aria-label="下一年" disabled={year>=maxY} onClick={()=>{setHeatYear(year+1);setDetail(undefined)}}><ChevronRight size={18}/></button></div></div>
        <Heatmap year={year} start={start} end={end} days={stats.days} choose={setDetail}/>
      </Card>
      <Card title="共同足迹" icon={<Footprints size={22}/>} tone="green">
        <div className="memory-geo"><FootprintMap places={stats.places} pick={p=>setDetail({title:p.name,records:p.records})}/><div><h3><MapPin size={18}/>常去的地方</h3><Ranked rows={stats.places.slice(0,5)} choose={setDetail} empty="还没有地点记录"/><h3 className="memory-cities-title">到访城市</h3><Ranked rows={stats.cities} choose={setDetail} empty="还没有可识别的城市"/></div></div>
      </Card>
      <MemoryThemes rows={rows} enabled={enabled} start={start} end={end} preview={preview}/>
      <MemoryMoments rows={rows} start={start} end={end} today={today} choose={setDetail}/>
      {!rows.length&&<div className="memory-empty"><Heart size={24}/><b>这里还没有共同回忆</b><span>在当前日期和成员范围内暂无符合条件的记录。</span></div>}
      </>}
    </div>
    {selectedDetail&&<MemoryDetail detail={selectedDetail} close={()=>setDetail(undefined)} shared/>}
  </main>
}

export function MemoryDetail({detail,close,shared=false}:{detail:Detail;close:()=>void;shared?:boolean}){
  return <dialog ref={d=>{if(d&&!d.open)d.showModal()}} className="memory-detail" aria-label={detail.title} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <div className="memory-detail-inner"><header><span className="memory-detail-emblem"><CalendarDays size={24}/></span><div className="memory-detail-heading"><h2>{detail.title}</h2><p>{detail.records.length} 条{shared?'共同':''}记录</p></div><button aria-label="关闭" onClick={()=>close()}><X size={19}/></button></header>
        {detail.records.map(r=><div className="memory-record" key={r.id}><span className="memory-record-icon" data-mode={r.parent_tag}>{r.parent_tag==='美食模式'?<Utensils size={19}/>:r.parent_tag==='演出模式'?<Ticket size={19}/>:r.parent_tag==='旅行模式'?<Plane size={19}/>:<CalendarDays size={19}/>}</span><span className="memory-record-copy"><b>{r.title}</b><small>{fmt(eventSpan(r)?.start||r.dateStr)}</small></span></div>)}      </div>
    </dialog>
}
