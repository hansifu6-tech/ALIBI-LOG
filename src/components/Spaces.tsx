import {useState,useEffect,useCallback,useRef} from 'react'
import type {ReactNode,CSSProperties} from 'react'
import {House,ChevronDown,Plus,Link2,Settings,X,ArrowLeft,Check,Copy,RefreshCw} from 'lucide-react'
import {JournalNav} from './JournalNav'
import {TimelineView} from './TimelineView'
import {TableView} from './TableView'
import {Calendar} from './Calendar'
import {supabase} from '../supabase'
import './Spaces.css'

type Person={id:string;nickname:string;avatar:string}
type Details={name:string;icon:string;color:string;anniversary:string|null}
type Space=Details & {id:string;owner:string;members:Person[];invite:{code:string;expires_at:string}|null}
type Snapshot={me:string;profile:Person|null;spaces:Space[];id:string|null}
type Page='switch'|'create'|'edit'|'profile'|'join'|'members'
const titles={switch:'切换空间',create:'创建共享空间',edit:'空间设置',profile:'个人资料',join:'加入空间',members:'空间成员'}
const icons=['🌷','🏡','🌿','🏔️','🌊','☕','🐾','🎭','🎒','🏋️','🍜','🪐']
const avatars=['🌱','🐈','🐕','🐰','🦊','🐼','🐧','🐳','🦌','🐿️','🌻','🍑']
const colors=['#cb527b','#c77430','#429476','#367fbd','#7957c4','#5264dd']
const blank:Details={name:'',icon:icons[0],color:colors[0],anniversary:''}
function Anniversary({value,onChange}:{value:string|null;onChange:(v:string)=>void}){
 const current = new Date()
 const [year,month,day] = value ? value.split('-').map(Number) :
   [current.getFullYear(),current.getMonth()+1,current.getDate()]
 const days=(y:number,m:number)=>new Date(y,m,0).getDate()
 const update=(y:number,m:number,d:number)=>{
   onChange([y,m,Math.min(d,days(y,m))].map(n=>String(n).padStart(2,'0')).join('-'))
 }
 const max=Math.max(current.getFullYear()+10,year)
 const fields=[
   {unit:'年',chosen:year,count:max-Math.min(1900,year)+1,change:(n:number)=>update(n,month,day)},
   {unit:'月',chosen:month,count:12,change:(n:number)=>update(year,n,day)},
   {unit:'日',chosen:day,count:days(year,month),change:(n:number)=>update(year,month,n)}
 ]
 return <div>
   <div className="flex items-center justify-between mb-2">📅 纪念日期（选填）
     {value&&<button type="button" className="text-xs text-slate-500" onClick={()=>onChange('')}>清空</button>}
   </div>
   <div className="anniversary">
     {fields.map(({unit,chosen,count,change})=><label key={unit}>
       <select aria-label={'纪念日'+unit} value={value?chosen:''} onChange={e=>change(Number(e.target.value))}>
         <option disabled value="">{unit}</option>
         {Array.from({length:count},(_,i)=>unit==='年'?max-i:i+1).map(n=><option key={n} value={n}>{n}{unit}</option>)}
       </select><ChevronDown size={14}/>
     </label>)}
   </div>
 </div>
}
function Picker({values,value,choose}:{values:string[];value:string;choose:(item:string)=>void}){
  return <div className="space-picker">{values.map(v=><button type="button" key={v} aria-pressed={v===value} onClick={()=>choose(v)}>{v}</button>)}</div>
}
export function Spaces({userId,children}:{userId:string;children:(open:(page:'switch'|'profile')=>void)=>ReactNode}){
 const [data,setData]=useState<Snapshot>()
 const [view,setView]=useState<'calendar'|'timeline'|'table'>('calendar')
 const [message,setMessage]=useState('')
 useEffect(()=>{
   if(!message)return
   const timer=setTimeout(()=>setMessage(''),2600)
   return ()=>clearTimeout(timer)
 },[message])
 const upcoming=()=>setMessage('共同记录将在下一阶段开放')
 const [selected,setSelected]=useState('')
 const [page,setPage]=useState<Page|null>(null)
 const [draft,setDraft]=useState(blank)
 const [avatar,setAvatar]=useState(avatars[0])
 const [nickname,setNickname]=useState('')
 const [code,setCode]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [note,setNote]=useState('')
 const running=useRef(false)
 const space=data?.spaces.find(s=>s.id===selected)
 const owner=space?.owner===userId
 const run=useCallback(async(action:string,payload:object={})=>{
   if(running.current)return
   running.current=true
   setBusy(true);setError('');setNote('')
   try{
     const {data:result,error:failure}=await supabase.rpc('alibi_spaces',{action,payload})
     if(failure){
       setError(failure.code==='PGRST202'?'尚未安装空间数据表，请先在测试库运行 spaces.sql。':/[一-龥]/.test(failure.message)?failure.message:'操作未完成，请检查网络或输入内容后重试。')
       return
     }
     const next=result as Snapshot
     if(next.me!==userId)throw Error()
     setData(next)
     return next
   }catch{setError('连接失败，请重试。')}
   finally{running.current=false;setBusy(false)}
 },[userId])
 const go=(next:Page|null)=>{setNote('');setError('');setPage(next)}
 const open=async(next:'switch'|'profile'|'members')=>{
   go(next)
   const updated=await run('list')
   if(!updated)return
   if(next==='profile'){
     setAvatar(updated.profile?.avatar||avatars[0])
     setNickname(updated.profile?.nickname||'')
   }
   if(selected&&!updated.spaces.some(s=>s.id===selected)){
     setSelected('');go('switch');setNote('你已不在原空间中。')
   }
 }
 useEffect(()=>{
   if(!selected||page)return
   const refresh=async()=>{
     const updated=await run('list')
     if(updated&&!updated.spaces.some(s=>s.id===selected)){
       setSelected('');setPage('switch');setNote('你已不在原空间中。')
     }
   }
   window.addEventListener('focus',refresh)
   return ()=>window.removeEventListener('focus',refresh)
 },[selected,page,run])
 const select=(id:string)=>{setMessage('');setView('calendar');setSelected(id);go(null);window.scrollTo(0,0)}
 async function save(){
   if(page==='profile'){
     if(await run('profile',{nickname:nickname.trim(),avatar}))go(null)
   }else if(page==='create'||page==='edit'){
     const next=await run(page,{...draft,id:page==='edit'?selected:undefined})
     if(next?.id){setSelected(next.id);go('members');window.scrollTo(0,0)}
   }else if(page==='join'){
     if(!/^[a-f0-9]{32}$/i.test(code.replaceAll('-',''))){setError('请输入完整的空间邀请码');return}
     const next=await run('join',{code:code.replaceAll('-','')})
     if(next?.id)select(next.id)
   }
 }
 async function manage(action:string,question?:string,target?:string){
   if(question&&!window.confirm(question))return
   const next=await run(action,{id:selected,target})
   if(!next)return
   if(action==='leave')select('')
   else if(!next.spaces.some(s=>s.id===selected)){setSelected('');go('switch')}
 }
 const invite=space?.invite
 const tone=page==='create'||page==='edit'?draft.color:space?.color||colors[5]
 return <div className="space-shell" style={{'--space':tone} as CSSProperties}>
   {!space?children(open):<div className="shared-journal min-h-screen bg-[var(--bg-color)]">
     <JournalNav viewMode={view} setViewMode={setView} space={space}
       switchSpace={()=>open('switch')} tools={()=>open('members')} add={upcoming}
       panel={item=>item==='account'?open('profile'):setMessage(item==='collection'?'共同收藏正在开发中':'共同回忆正在开发中')}/>
     <main className="pt-14 md:pt-18 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
       {view==='calendar'?<Calendar key={space.id} records={[]} tags={[]} onOpenModal={upcoming} onUpdateRecord={()=>{}} hideAllSpecialEvents={false} showRainbowBorder={false} isHabitMode={false}/>
       :view==='timeline'?<TimelineView records={[]} onEditRecord={upcoming} onPreviewImage={()=>{}} hideAllSpecialEvents={false} isTheaterMode={false}/>
       :<TableView records={[]} isTheaterMode={false} isFoodMode={false} isTravelMode={false} onEditRecord={upcoming} onDeleteRecord={()=>{}}/>}
     </main>
     {(message||error)&&!page&&<div role="status" className="fixed z-[58] bottom-28 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-slate-800 text-white shadow-lg text-sm px-4 py-3">{message||error}</div>}
   </div>}
   {page&&<dialog key={page} ref={d=>{if(d&&!d.open)d.showModal()}} className="space-dialog" aria-label={titles[page]}
     onCancel={e=>{e.preventDefault();if(!busy)go(null)}} onClick={e=>{if(e.target===e.currentTarget&&!busy)go(null)}}>
     <div className="p-5 sm:p-6">
       <header className="flex items-center gap-2 mb-4">
        {['create','join','edit'].includes(page)&&<button aria-label="返回" disabled={busy} onClick={()=>go(page==='edit'?'members':'switch')}><ArrowLeft size={19}/></button>}
        <strong className="text-lg">{titles[page]}</strong>
        {['switch','members'].includes(page)&&<button disabled={busy} aria-label="刷新" onClick={()=>open(page==='switch'?'switch':'members')}><RefreshCw size={15} className={busy?'animate-spin':''}/></button>}
        <button className="ml-auto" disabled={busy} aria-label="关闭" onClick={()=>go(null)}><X size={19}/></button>
       </header>
       {error&&<p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
       {note&&<p role="status" className="mb-3 text-sm text-indigo-600">{note}</p>}
       {busy&&!data&&<p>正在读取空间…</p>}
       {!data&&error&&<button className="space-row" onClick={()=>open(page==='profile'?'profile':'switch')}>重试</button>}
       <fieldset disabled={busy} className="grid gap-3 min-w-0">
       {page==='switch'&&<>
         <button className="space-row" onClick={()=>select('')}><House size={19}/>我的空间{!space&&<Check size={18} className="ml-auto"/>}</button>
         {data?.spaces.map(s=><button key={s.id} className="space-row" onClick={()=>select(s.id)} style={{'--space':s.color} as CSSProperties}>
           <span className="text-xl">{s.icon}</span><span className="truncate">{s.name}</span><small className="ml-auto whitespace-nowrap">{s.members.length} 人</small>{s.id===selected&&<Check size={16}/>}
         </button>)}
         {data&&<><hr className="border-slate-100"/><button className="space-row" onClick={()=>{setDraft(blank);go('create')}}><Plus size={18}/>创建共享空间</button>
          <button className="space-row" onClick={()=>{setCode('');go('join')}}><Link2 size={18}/>加入已有空间</button></>}
       </>}
       {page==='profile'&&data&&!busy&&<>
        <label>昵称<input maxLength={24} value={nickname} placeholder="其他成员看到的名字" onChange={e=>setNickname(e.target.value)}/></label>
        <Picker values={avatars} value={avatar} choose={setAvatar}/>
        <small>用户 ID · {userId}</small>
        <small>所有共同空间使用同一昵称与头像。成员看不到你的邮箱。</small>
        <button className="space-primary" disabled={!nickname.trim()} onClick={save}>保存资料</button>
       </>}
       {(page==='create'||page==='edit')&&<>
        <label>空间名称<input maxLength={32} placeholder="例如，我们的生活" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <Picker values={icons} value={draft.icon} choose={icon=>setDraft({...draft,icon})}/>
        <strong>主题色</strong>
        <div className="space-picker">{colors.map(color=><button key={color} aria-label={color} style={{background:color,color:'white'}} onClick={()=>setDraft({...draft,color})}>{draft.color===color&&<Check size={18}/>}</button>)}</div>
        <Anniversary value={draft.anniversary} onChange={anniversary=>setDraft({...draft,anniversary})}/>
        <button className="space-primary" disabled={!draft.name.trim()} onClick={save}>{page==='create'?'创建空间':'保存设置'}</button>
       </>}
       {page==='join'&&<>
        <label>空间邀请码<input value={code} autoCapitalize="none" placeholder="粘贴对方发来的邀请码" onChange={e=>setCode(e.target.value.trim())}/></label>
        <small>加入后，成员可以看到你的昵称和头像。私人日历不会共享。</small>
        <button disabled={!code} className="space-primary" onClick={save}>加入空间</button>
       </>}
       {page==='members'&&space&&<>
         <strong className="break-all">{space.icon} {space.name}</strong>
         {space.anniversary&&<small>纪念日 · {space.anniversary}</small>}
         {space.members.map(m=><div key={m.id} className="space-row">
           <span>{m.avatar}</span><span className="break-all">{m.nickname}{m.id===userId?'（我）':''}</span>
           {m.id===space.owner?<small className="ml-auto shrink-0">负责人</small>:owner&&<div className="ml-auto shrink-0 text-xs">
            <button onClick={()=>manage('transfer','将管理权限转交给 '+m.nickname+'？当前邀请码将失效。',m.id)}>转交</button>
            <button className="text-rose-600 ml-3" onClick={()=>manage('remove','移除 '+m.nickname+' 并撤销现有邀请码？',m.id)}>移除</button>
           </div>}
         </div>)}
         {owner&&<>
           <button className="space-row" onClick={()=>{const {icon,name,color,anniversary}=space;setDraft({icon,name,color,anniversary});go('edit')}}><Settings size={17}/>空间设置</button>
           {invite?<><code className="select-all break-all">{invite.code}</code>
           <small>仅可使用一次 · 有效至 {new Date(invite.expires_at).toLocaleString()}</small>
           <button className="space-primary" onClick={async()=>{try{await navigator.clipboard.writeText(invite.code);setNote('已复制邀请码')}catch{setNote('请长按上方邀请码复制')}}}><Copy size={16}/>复制邀请码</button>
           <button onClick={()=>manage('revoke','撤销此邀请码？')}>撤销邀请码</button></>:<button className="space-primary" onClick={()=>manage('invite')}>生成一次性邀请码 · 24 小时</button>}
         </>}
         <button className="text-rose-600 py-2" onClick={()=>manage('leave',owner&&space.members.length===1?'退出后空间将归档，无法自行重新进入。确定退出？':'确定退出此空间？')}>退出空间</button>
       </>}
       </fieldset>
     </div>
   </dialog>}
 </div>
}
