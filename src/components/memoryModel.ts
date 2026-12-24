import type { EventRecord } from '../types'
import { provinceData } from '../utils/cityData'

const DAY=86400000
export const dayKey=(d:Date)=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
export function validDay(value:unknown):value is string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false
  const ms=Date.parse(value+'T00:00:00Z')
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value
}
export const stepDay=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10)
export const weekday=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()
export function eventSpan(record:EventRecord){
  const extra=record.extra_data||{}
  const travel=record.parent_tag==='旅行模式'
  const start=travel&&validDay(extra.startDate)?extra.startDate:record.dateStr
  if(!validDay(start))return null
  return {start,end:travel&&validDay(extra.endDate)&&extra.endDate>=start?extra.endDate:start}
}
function tidy(value:unknown){return typeof value==='string'?value.trim():''}
function normal(value:string){return value.normalize('NFKC').toLowerCase().replace(/\s+/g,'')}
const cityIndex=new Map<string,string>()
for(const province of provinceData)for(const city of province.cities){
  cityIndex.set(normal(city),city)
  cityIndex.set(normal(city.replace(/市$/,'')),city)
}
function cityName(value:unknown,explicit=false){
  const text=tidy(value)
  if(!text)return ''
  return cityIndex.get(normal(text))||(explicit?text:'')
}
function cityFrom(value:unknown){
  if(Array.isArray(value)){
    // The form stores [province, city]. Province alone is not a city.
    return cityName(value[1],true)||cityName(value[0])
  }
  return cityName(value,true)
}
type PlaceInput={name?:unknown;address?:unknown;poiId?:unknown;lat?:unknown;lng?:unknown}
export type Footprint={key:string;name:string;address:string;city:string;lat?:number;lng?:number;records:EventRecord[]}
function placeOf(input:PlaceInput,city=''){
  const name=tidy(input.name),address=tidy(input.address),poi=tidy(input.poiId)
  if(!name&&!address)return null
  const lat=typeof input.lat==='number'&&Number.isFinite(input.lat)&&Math.abs(input.lat)<=90?input.lat:undefined
  const lng=typeof input.lng==='number'&&Number.isFinite(input.lng)&&Math.abs(input.lng)<=180?input.lng:undefined
  // Prefer name + known locality for older rows without a POI identifier.
  const base=normal([name||address,city,address].join('|'))
  return {key:poi?'poi:'+poi:'text:'+base,base,name:name||address,address,city,lat,lng}
}
function locations(record:EventRecord){
  const x=record.extra_data||{}, city=cityFrom(x.city)
  const cities=new Set<string>()
  const places:NonNullable<ReturnType<typeof placeOf>>[]=[]
  const add=(input:PlaceInput,locality=city)=>{
    const p=placeOf(input,locality)
    if(p)places.push(p)
    if(locality)cities.add(locality)
  }
  if(record.parent_tag==='旅行模式'){
    for(const dest of Array.isArray(x.destinations)?x.destinations:[]){
      const name=cityName(dest)
      if(name)cities.add(name)
    }
    for(const spot of Array.isArray(x.attractions)?x.attractions:[])if(spot&&typeof spot==='object')add(spot,'')
    for(const hotel of Array.isArray(x.hotels)?x.hotels:[])if(hotel&&typeof hotel==='object')add(hotel,'')
  }else if(record.parent_tag==='美食模式'){
    add({...x,name:x.restaurant||record.title})
  }else if(record.parent_tag==='演出模式'){
    add({...x,name:x.poiName||x.theater})
  }else if(x.location&&typeof x.location==='object'){
    add(x.location,cityFrom(x.location.city))
  }
  return {cities,places}
}
export function filterMemories(records:EventRecord[],member:string,start:string,end:string,enabled:(name:string)=>boolean,today:string){
  const seen=new Set<string>()
  if(start>end)return []
  return records.filter(record=>{
    if(seen.has(record.id)||record.type!=='special'||!enabled(record.parent_tag||'普通模式'))return false
    if(member&&!record.participants?.some(p=>p.id===member))return false
    const span=eventSpan(record)
    if(!span||span.start>today||span.start>end||span.end<start)return false
    seen.add(record.id)
    return true
  })
}
export function summarizeMemories(records:EventRecord[],start:string,end:string,today:string){
  const days=new Map<string,EventRecord[]>(),cities=new Map<string,EventRecord[]>(),places=new Map<string,Footprint>()
  const byText=new Map<string,string>()
  for(const record of records){
    const span=eventSpan(record)
    if(!span)continue
    const first=span.start>start?span.start:start
    const last=[span.end,end,today].sort()[0]
    for(let day=first;day<=last;day=stepDay(day,1)){
      const list=days.get(day)||[]
      list.push(record);days.set(day,list)
    }
    const loc=locations(record)
    for(const city of loc.cities){
      const list=cities.get(city)||[];list.push(record);cities.set(city,list)
    }
    for(const spot of loc.places){
      const prior=byText.get(spot.base)
      // Coalesce a name/address match when either side lacks a POI ID.
      let key=spot.key
      if(prior&&(prior.startsWith('text:')||key.startsWith('text:')))key=prior
      const row=places.get(key)||{...spot,key,records:[]}
      if(!row.records.some(r=>r.id===record.id))row.records.push(record)
      if(row.lat===undefined&&spot.lat!==undefined)row.lat=spot.lat
      if(row.lng===undefined&&spot.lng!==undefined)row.lng=spot.lng
      places.set(key,row);byText.set(spot.base,key)
    }
  }
  const sortedPlaces=[...places.values()].sort((a,b)=>b.records.length-a.records.length||a.name.localeCompare(b.name,'zh-CN'))
  const sortedCities=[...cities].map(([name,rows])=>({name,records:rows})).sort((a,b)=>b.records.length-a.records.length||a.name.localeCompare(b.name,'zh-CN'))
  return {days,cities:sortedCities,places:sortedPlaces,trips:records.filter(r=>r.parent_tag==='旅行模式').length}
}
