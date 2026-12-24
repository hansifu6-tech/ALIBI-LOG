import {createMarkerContent} from './mapMarker'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,MapPin,Footprints,Heart,RefreshCw,Users} from 'lucide-react'
import type {EventRecord} from '../types'
import type {Space} from './Spaces'
import {dayKey,eventSpan,filterMemories,stepDay,summarizeMemories,weekday,type Footprint} from './memoryModel'
import './SharedMemories.css'

type Detail={title:string;records:EventRecord[]}
type Props={space:Space;events:EventRecord[];enabled:(name:string)=>boolean;close:()=>void;switchSpace:(button:HTMLButtonElement)=>void;open:(record:EventRecord)=>void;error?:string;refresh:()=>void}
const fmt=(date:string)=>date.replaceAll('-','.')
function Stat({number,label}:{number:number;label:string}){return <div className="memory-stat"><strong>{number.toLocaleString()}</strong><span>{label}</span></div>}
function Card({title,icon,children,tone='theme'}:{title:string;icon:ReactNode;children:ReactNode;tone?:string}){
  return <section className="memory-card" data-tone={tone}><h2>{icon}{title}</h2>{children}</section>
}
function Ranked({rows,choose,empty}:{rows:{name:string;records:EventRecord[]}[];choose:(detail:Detail)=>void;empty:string}){
  if(!rows.length)return <p className="memory-muted">{empty}</p>
  return <div className="memory-ranks">{rows.map((row,i)=><button key={row.name+'-'+i} onClick={()=>choose({title:row.name,records:row.records})}>
    <span className="memory-rank">{i+1}</span><span className="memory-rank-name"><b>{row.name}</b><span className="memory-bar"><i style={{width:100*row.records.length/rows[0].records.length+'%'}}/></span></span><span>{row.records.length} ��</span>
  </button>)}</div>
}
function FootprintMap({places,pick}:{places:Footprint[];pick:(place:Footprint)=>void}){
  const host=useRef<HTMLDivElement>(null)
  const click=useRef(pick)
  click.current=pick
  const points=places.filter(p=>p.lat!==undefined&&p.lng!==undefined)
  const signature=JSON.stringify(points.map(p=>[p.key,p.name,p.lat,p.lng,p.records.map(r=>r.id)]))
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
        const markers=current.current.map(p=>{
          const marker=new api.Marker({position:[p.lng,p.lat],title:p.name,content:createMarkerContent(p.name),anchor:'bottom-center'})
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
  if(!points.length)return <div className="memory-map-empty"><MapPin size={33}/><b>���޿ɶ�λ���㼣</b><span>�Կɴӵص����лؿ���¼</span></div>
  return <div className="memory-map-wrap"><div ref={host} className="memory-map"/>{status!=='ready'&&<div className="memory-map-status">{status==='error'?'��ͼ��ʱ�޷����أ��Կɲ鿴�ص�����':'���ڼ��ص�ͼ��'}</div>}<small>�Ѷ�λ {points.length} ��{places.length>points.length?' �� '+(places.length-points.length)+' ��������':''} �� �����ǲ鿴��¼</small></div>
}
function Heatmap({year,start,end,days,choose}:{year:number;start:string;end:string;days:Map<string,EventRecord[]>;choose:(d:Detail)=>void}){
  const first=year+'-01-01',last=year+'-12-31'
  const offset=(weekday(first)+6)%7
  const cells:Array<{date:string;row:number;column:number;count:number}>=[]
  const months:Array<{label:string;column:number}>=[]
  for(let d=first,i=offset;d<=last;d=stepDay(d,1),i++){
    const column=Math.floor(i/7)+2
    if(d.endsWith('-01'))months.push({label:Number(d.slice(5,7))+'��',column})
    cells.push({date:d,row:i%7+2,column,count:days.get(d)?.length||0})
  }
  const max=Math.max(1,...cells.map(c=>c.count))
  return <><div className="memory-heat-scroll"><div className="memory-heat" style={{gridTemplateColumns:'30px repeat('+Math.max(...cells.map(c=>c.column-1))+', minmax(10px,1fr))'}}>
    {months.map(m=><span className="memory-month" key={m.label} style={{gridColumn:m.column,gridRow:1}}>{m.label}</span>)}
    {['��һ','�ܶ�','����','����','����','����','����'].map((day,i)=><span key={day} className="memory-weekday" style={{gridRow:i+2,gridColumn:1}}>{day}</span>)}
    {cells.map(cell=>{
      const outside=cell.date<start||cell.date>end
      const level=cell.count?Math.max(1,Math.ceil(cell.count/max*4)):0
      const label=cell.date+' �� '+cell.count+' ����¼'
      return <button key={cell.date} className="memory-cell" data-level={outside?-1:level} style={{gridColumn:cell.column,gridRow:cell.row}} title={label} aria-label={label} disabled={outside||!cell.count} onClick={()=>choose({title:fmt(cell.date),records:days.get(cell.date)||[]})}/>
    })}
  </div></div><div className="memory-legend">��{[0,1,2,3,4].map(level=><i key={level} className="memory-cell" data-level={level}/>)}��</div></>
}
export function SharedMemories({space,events,enabled,close,switchSpace,open,error,refresh}:Props){
  const today=dayKey(new Date()),thisYear=Number(today.slice(0,4))
  const [range,setRange]=useState('all')
  const [from,setFrom]=useState(thisYear+'-01-01')
  const [to,setTo]=useState(today)
  const [member,setMember]=useState('')
  const [heatYear,setHeatYear]=useState(thisYear)
  const [detail,setDetail]=useState<Detail>()
  const eligible=events.filter(e=>enabled(e.parent_tag||'��ͨģʽ'))
  const firstDates=eligible.map(eventSpan).filter((s):s is NonNullable<typeof s>=>!!s&&s.start<=today).map(s=>s.start).sort()
  const earliest=firstDates[0]||thisYear+'-01-01'
  const firstYear=Number(earliest.slice(0,4))
  const years=Array.from({length:thisYear-firstYear+1},(_,i)=>thisYear-i)
  const start=range==='all'?earliest:range==='custom'?from:range+'-01-01'
  const end=[range==='all'?today:range==='custom'?to:range+'-12-31',today].sort()[0]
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
  return <main className="memory-page" aria-label="��ͬ����">
    <header className="memory-top"><button onClick={close} aria-label="����"><ArrowLeft size={21}/></button><h1>��ͬ����</h1><button className="memory-space" onClick={e=>switchSpace(e.currentTarget)}><span>{space.icon}</span><b>{space.name}</b><ChevronDown size={16}/></button><button onClick={refresh} aria-label="ˢ�¼�¼"><RefreshCw size={18}/></button></header>
    <div className="memory-body">
      <div className="memory-controls"><div className="memory-ranges">
        <button aria-pressed={range==='all'} onClick={()=>changeRange('all')}>ȫ��</button>
        <select aria-label="ѡ�����" value={/^\d{4}$/.test(range)?range:''} onChange={e=>changeRange(e.target.value)} data-active={/^\d{4}$/.test(range)}><option value="" disabled>���</option>{years.map(y=><option key={y} value={y}>{y}��</option>)}</select>
        <button aria-pressed={range==='custom'} onClick={()=>changeRange('custom')}>�Զ���</button>
      </div><details className="memory-member-menu"><summary><span className="memory-member-avatar">{space.members.find(m=>m.id===member)?.avatar||<Users size={18}/>}</span><b>{space.members.find(m=>m.id===member)?.nickname||'ȫ����Ա'}</b><ChevronDown size={16}/></summary><div className="memory-member-options">{[{id:'',nickname:'ȫ����Ա',avatar:'??'},...space.members].map(m=><button key={m.id} type="button" aria-pressed={member===m.id} onClick={e=>{setMember(m.id);setDetail(undefined);e.currentTarget.closest('details')?.removeAttribute('open')}}><span className="memory-member-avatar">{m.avatar}</span><span>{m.nickname}</span><span className="memory-member-check">{member===m.id?'?':''}</span></button>)}</div></details></div>
      {range==='custom'&&<div className="memory-dates"><label>��ʼ<input type="date" value={from} max={today} onChange={e=>{if(e.target.value){setFrom(e.target.value);setDetail(undefined)}}}/></label><label>����<input type="date" value={to} max={today} onChange={e=>{if(e.target.value){setTo(e.target.value);setDetail(undefined)}}}/></label></div>}
      {error&&<p role="alert" className="memory-warning">{error}</p>}
      {!valid?<p role="alert" className="memory-warning">��ѡ����Ч�����ڷ�Χ</p>:<>
      <section className="memory-hero"><div className="memory-hero-main"><div><span className="memory-hero-caption">{space.icon} {space.name} �� {range==='all'?'���л���':range==='custom'?fmt(start)+' �C '+fmt(end):range+'��'}</span><h2>һ���߹������ӣ�<span>������ <strong>{rows.length}</strong> ����¼</span></h2></div><div className="memory-heart" aria-hidden="true"><Heart size={45}/><span>{space.icon}</span><Heart size={25}/></div></div>
        <div className="memory-stats"><Stat number={stats.days.size} label="���й�ͬ��¼"/><Stat number={stats.cities.length} label="����ʶ�����"/><Stat number={stats.places.length} label="���ص�"/>{enabled('����ģʽ')&&<Stat number={stats.trips} label="������"/>}</div>
      </section>
      <Card title="��۵�����" icon={<CalendarDays size={22}/>}>
        <div className="memory-heat-heading"><span className="memory-muted">��ɫԽ���¼Խ�ḻ</span><div><button aria-label="��һ��" disabled={year<=minY} onClick={()=>{setHeatYear(year-1);setDetail(undefined)}}><ChevronLeft size={18}/></button><b>{year}��</b><button aria-label="��һ��" disabled={year>=maxY} onClick={()=>{setHeatYear(year+1);setDetail(undefined)}}><ChevronRight size={18}/></button></div></div>
        <Heatmap year={year} start={start} end={end} days={stats.days} choose={setDetail}/>
      </Card>
      <Card title="��ͬ�㼣" icon={<Footprints size={22}/>} tone="green">
        <div className="memory-geo"><FootprintMap places={stats.places} pick={p=>setDetail({title:p.name,records:p.records})}/><div><h3><MapPin size={18}/>��ȥ�ĵط�</h3><Ranked rows={stats.places.slice(0,5)} choose={setDetail} empty="��û�еص��¼"/><h3 className="memory-cities-title">���ó���</h3><Ranked rows={stats.cities} choose={setDetail} empty="��û�п�ʶ��ĳ���"/></div></div>
      </Card>
      {!rows.length&&<div className="memory-empty"><Heart size={24}/><b>���ﻹû�й�ͬ����</b><span>�ڵ�ǰ���ںͳ�Ա��Χ�����޷��������ļ�¼��</span></div>}
      </>}
    </div>
    {selectedDetail&&<dialog ref={d=>{if(d&&!d.open)d.showModal()}} className="memory-detail" aria-label={selectedDetail.title} onCancel={e=>{e.preventDefault();setDetail(undefined)}} onClick={e=>{if(e.target===e.currentTarget)setDetail(undefined)}}>
      <div className="memory-detail-inner"><header><h2>{selectedDetail.title}</h2><button onClick={()=>setDetail(undefined)}>�ر�</button></header><p className="memory-muted">{selectedDetail.records.length} ����ͬ��¼</p>
        {selectedDetail.records.map(r=><button className="memory-record" key={r.id} onClick={()=>{setDetail(undefined);open(r)}}><span><b>{r.title}</b><small>{eventSpan(r)?.start} �� {r.parent_tag||'��ͨģʽ'}</small></span><ChevronRight size={18}/></button>)}
      </div>
    </dialog>}
  </main>
}
