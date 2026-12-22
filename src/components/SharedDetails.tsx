import type {EventRecord,FoodMetadata,NormalLocationData,TheaterMetadata,TravelMetadata} from '../types'
import {Star} from 'lucide-react'

const expenses={transport:'交通',accommodation:'住宿',tickets:'门票',food:'饮食',souvenirs:'纪念品',other:'其他'}
const join=(...items:(string|undefined)[])=>items.filter(Boolean).join(' · ')
const place=(p:{name:string;address?:string})=>join(p.name,p.address)
function facts(record:EventRecord){
  const d:Partial<TheaterMetadata & FoodMetadata & TravelMetadata & {location:NormalLocationData}>=record.extra_data||{}
  const city=d.location?.city||d.city
  const rows:[string,string|undefined][]=[
    ['日期',d.endDate&&d.endDate!==record.dateStr?record.dateStr+' 至 '+d.endDate:record.dateStr],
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

export function SharedDetails({record,part,preview}:{record:EventRecord;part?:'facts'|'notes';preview?:(url:string)=>void}){
  return <div className="mt-2 space-y-2 text-xs leading-5 text-slate-700 break-words text-left">
    {part!=='notes'&&<>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-xl bg-slate-50/80 p-3">
        {facts(record).filter(([key])=>!part||key!=='日期').map(([key,value])=><div className="contents" key={key}><dt className="text-slate-500">{key}</dt><dd>{value}</dd></div>)}
      </dl>
      {!!record.imageUrls.length&&<div className="flex flex-wrap gap-2">{record.imageUrls.map((url,i)=>
        <button key={url} type="button" onClick={()=>preview?.(url)}><img className="size-16 object-cover rounded-xl" loading="lazy" src={url} alt={'共同照片 '+(i+1)}/></button>)}</div>}
    </>}
    {part!=='facts'&&record.participants?.map(p=><div key={p.id} className={p.self?'rounded-xl p-3 bg-indigo-50/70':'rounded-xl p-3 bg-orange-50/70'}>
      <div className="flex flex-wrap items-center gap-2"><strong>{p.avatar} {p.name}</strong>
        {p.score!=null&&<span className="inline-flex items-center gap-1 text-amber-700 font-bold"><Star size={13} fill="currentColor"/>{p.score}</span>}
        {p.tags.map((tag,i)=><span key={i} className="px-2 rounded-lg bg-white text-slate-600">{tag}</span>)}
      </div>
      {Object.entries(p.dishes||{}).map(([name,rating])=><span key={name} className="mr-3 inline-block">{name} <span className="text-amber-700">★ {rating}</span></span>)}
      {p.thought&&<p className="mt-1 whitespace-pre-wrap text-sm">{p.thought}</p>}
    </div>)}
  </div>
}
