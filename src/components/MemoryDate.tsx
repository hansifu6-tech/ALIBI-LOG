import {ChevronDown} from 'lucide-react'
export function MemoryDate({label,value,max,onChange}:{label:string;value:string;max:string;onChange:(value:string)=>void}){
 const [year,month,day]=value.split('-').map(Number)
 const maxYear=Number(max.slice(0,4)),minYear=Math.min(1900,year)
 const update=(y:number,m:number,d:number)=>{
  const next=[y,m,Math.min(d,new Date(y,m,0).getDate())].map(n=>String(n).padStart(2,'0')).join('-')
  onChange(next>max?max:next)
 }
 const fields=[{unit:'年',value:year,values:Array.from({length:maxYear-minYear+1},(_,i)=>maxYear-i),change:(n:number)=>update(n,month,day)},
 {unit:'月',value:month,values:Array.from({length:12},(_,i)=>i+1),change:(n:number)=>update(year,n,day)},
 {unit:'日',value:day,values:Array.from({length:new Date(year,month,0).getDate()},(_,i)=>i+1),change:(n:number)=>update(year,month,n)}]
 return <div className="memory-date-field"><span>{label}</span><div className="anniversary">{fields.map(f=><label key={f.unit}><select aria-label={label+f.unit} value={f.value} onChange={e=>f.change(Number(e.target.value))}>{f.values.map(n=><option key={n} value={n}>{n}{f.unit}</option>)}</select><ChevronDown size={14}/></label>)}</div></div>
}