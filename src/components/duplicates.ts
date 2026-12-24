import {askUser} from './Feedback'
import type {EventRecord} from '../types'
import {norm} from './favoriteModel'

type Facts=Pick<EventRecord,'title'|'dateStr'|'parent_tag'|'extra_data'>
export function similar(a:Facts,b:Facts){
 if((a.parent_tag||'普通模式')!==(b.parent_tag||'普通模式'))return false
 const x=a.extra_data||{},y=b.extra_data||{}
 if(a.parent_tag==='旅行模式'){
   if((x.endDate||a.dateStr)<(y.startDate||b.dateStr)||(y.endDate||b.dateStr)<(x.startDate||a.dateStr))return false
   if(Array.isArray(x.destinations)&&x.destinations.some((v:string)=>y.destinations?.includes(v)))return true
 }else if(a.dateStr!==b.dateStr)return false
 const p=x.location||x,q=y.location||y
 if(p.poiId&&q.poiId&&p.poiId===q.poiId)return true
 const place=(v:any)=>norm(v.name||v.restaurant||v.theater||v.address)
 if(place(p)&&place(p)===place(q))return true
 const m=norm(a.title),n=norm(b.title)
 if(m&&m===n)return true
 const shorter=m.length<n.length?m:n,longer=m.length<n.length?n:m
 return shorter.length>=2&&(longer.includes(shorter)||[...shorter].some((_,i)=>i+3<=shorter.length&&longer.includes(shorter.slice(i,i+3))))
}
export function allowDuplicate(candidate?:Facts){
 return !candidate||askUser('可能已有相同记录「'+candidate.title+'」 '+candidate.dateStr+'。仍要单独保存吗？','单独保存')
}
