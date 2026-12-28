import { PaperProvider, PaperToggle } from './Paper'
import {askUser} from './Feedback'
import {QuickActions} from './QuickShare'
import {FloatingPanel} from './FloatingPanel'
import {EmojiPicker} from './EmojiPicker'
import {Favorites} from './Favorites'
import {SharedMemories} from './SharedMemories'
import type {SharedJournal} from './sharedJournal'
import {useState,useEffect,useLayoutEffect,useCallback,useRef} from 'react'
import {spaceFilter,modes} from './spaceFilter'
import {FunctionHub} from './FunctionHub'
import {GlobalFilter} from './GlobalFilter'
import type {SetStateAction} from 'react'
import type {ReactNode,CSSProperties} from 'react'
import {ChevronDown,Plus,Link2,Settings,X,ArrowLeft,Check,Copy,RefreshCw,Users,UserRound,SlidersHorizontal,Layers,Palette,Sparkles} from 'lucide-react'
import {JournalNav} from './JournalNav'
import {TimelineView} from './TimelineView'
import {TableView} from './TableView'
import {Calendar} from './Calendar'
import {supabase} from '../supabase'
import './Spaces.css'

type Person={id:string;nickname:string;avatar:string}
type Details={name:string;icon:string;color:string;anniversary:string|null}
export type Space=Details & {id:string;owner:string;members:Person[];invite:{code:string;expires_at:string}|null}
export type Snapshot={me:string;profile:Person|null;spaces:Space[];id:string|null}
type Page='switch'|'create'|'edit'|'profile'|'join'|'members'|'settings'|'filter'|'modes'
const titles={settings:'设置',filter:'筛选记录',modes:'记录类型',switch:'切换空间',create:'创建共享空间',edit:'空间设置',profile:'个人资料',join:'加入空间',members:'空间成员'}
function readHidden(key:string):string[]{
  try{
    const hidden=JSON.parse(localStorage.getItem(key)||'[]')
    return modes.slice(1).filter(name=>Array.isArray(hidden)&&hidden.includes(name))
  }catch{return []}
}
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
export function Spaces({converted,userId,children,journal,view,setView}:{converted:()=>Promise<void>;journal:SharedJournal;userId:string;children:(open:(page:'switch'|'profile',button?:HTMLButtonElement)=>void, favorites:()=>void)=>ReactNode;view:'calendar'|'timeline'|'table';setView:(view:'calendar'|'timeline'|'table')=>void}){
 const data=journal.snapshot
 const [anchor,setAnchor]=useState<HTMLButtonElement|null>(null)
 const [message,setMessage]=useState('')
 useEffect(()=>{
   if(!message)return
   const timer=setTimeout(()=>setMessage(''),2600)
   return ()=>clearTimeout(timer)
 },[message])
 const [selected,setSelected]=useState('')
 const [memories,setMemories]=useState(false)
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
     void journal.refresh(next)
     return next
   }catch{setError('连接失败，请重试。')}
   finally{running.current=false;setBusy(false)}
 },[userId,journal.refresh])
 const go=(next:Page|null)=>{setNote('');setError('');setPage(next)}
 const open=(next:'switch'|'profile'|'members',button?:HTMLButtonElement)=>{
   if(button){
     setAnchor(button)
     if(page==='switch'){go(null);return}
   }
   go(next)
   if(!data&&journal.error)void journal.refresh()
 }
 const profileReady=page==='profile'&&!!data
 useLayoutEffect(()=>{
   if(!profileReady)return
   setAvatar(data?.profile?.avatar||avatars[0])
   setNickname(data?.profile?.nickname||'')
 },[profileReady])
 useEffect(()=>{
   if(selected&&data&&!data.spaces.some(s=>s.id===selected)){
     setSelected('')
     setMemories(false)
     setPage(null)
     setMessage('你已不在原空间中。')
   }
 },[data,selected])
 const select=(id:string)=>{setMessage('');setSelected(id);if(!id)setMemories(false);go(null);window.scrollTo(0,0)}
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
   if(question&&!await askUser(question,({transfer:'转交管理权',remove:'移除成员',revoke:'撤销邀请码',leave:'退出空间'} as Record<string,string>)[action]||'确认操作',true))return
   const next=await run(action,{id:selected,target})
   if(!next)return
   if(action==='leave')select('')
   else if(!next.spaces.some(s=>s.id===selected))select('')
 }
 const prefKey='alibi.space.modes.'+userId+'.'+selected
 const [prefs,setPrefs]=useState<Record<string,string[]>>({})
 const [filters,setFilters]=useState<Record<string,string[]>>({})
 const hidden=prefs[prefKey]??readHidden(prefKey)
 const picked=filters[selected]??[]
 const enabled=(name:string)=>!hidden.includes(name)
 const shown=(name:string)=>enabled(name)&&picked.includes(name)
 const spaceEvents=journal.forSpace(selected)
 const {visibleEvents,tags,counts,filtered,enabled:parents,sub}=spaceFilter(spaceEvents,hidden,picked)
 const updateSelection=(ids:string[])=>(action:SetStateAction<string[]>)=>{
   setFilters(prev=>{
     const old=prev[selected]??[]
     const next=typeof action==='function'?action(ids.filter(id=>old.includes(id))):action
     return {...prev,[selected]:[...old.filter(id=>!ids.includes(id)),...ids.filter(id=>next.includes(id))]}
   })
 }
 const toggleMode=(name:string)=>(on:boolean)=>{
   const next=on?hidden.filter(n=>n!==name):[...hidden,name]
   try{localStorage.setItem(prefKey,JSON.stringify(next))}catch{setError('本次修改仅在当前页面生效。')}
   setPrefs({...prefs,[prefKey]:next})
   setFilters({...filters,[selected]:picked.filter(n=>n!==name)})
 }
 const editSpace=()=>{
   if(!space||!owner)return
   const {icon,name,color,anniversary}=space
   setDraft({icon,name,color,anniversary});go('edit')
 }
 const invite=space?.invite
 const tone=page==='create'||page==='edit'?draft.color:space?.color||colors[5]
 return <Favorites switchSpace={button=>open('switch',button)} me={userId} journal={journal} space={space}>{openFavorites=><PaperProvider key={space?.id ?? "personal"} user={userId} space={space?.id}><div className="space-shell" style={{'--space':tone} as CSSProperties}>
   <QuickActions journal={journal} space={space} converted={converted}>
   {journal.modal(space,enabled)}
   {!space?children(open,openFavorites):memories?<SharedMemories key={space.id} space={space} events={spaceEvents} enabled={enabled}
      close={()=>{setMemories(false);window.scrollTo(0,0)}}
      preview={journal.preview} error={journal.error}/>:<div className="shared-journal min-h-screen bg-[var(--bg-color)]">
     <JournalNav viewMode={view} setViewMode={setView} space={space}
       switchSpace={button=>open('switch',button)} tools={()=>go('filter')} filtered={filtered} add={()=>journal.open(new Date())}
       panel={item=>item==='account'?go('settings'):item==='collection'?openFavorites():(setMemories(true),window.scrollTo(0,0))}/>
     <main className="pt-18 md:pt-18 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
       {journal.error&&<p className="text-center text-sm text-rose-600 p-3">{journal.error}</p>}
       {view==='calendar'?<Calendar key={space.id} records={visibleEvents} tags={[]} onOpenModal={journal.open} onUpdateRecord={()=>{}} hideAllSpecialEvents={false} showRainbowBorder={false} isHabitMode={false}/>
       :view==='timeline'?<TimelineView records={visibleEvents} onEditRecord={(record,dateStr)=>journal.open(null,{record,dateStr})} onPreviewImage={journal.preview} hideAllSpecialEvents={false} isTheaterMode={enabled('演出模式')}/>
       :<TableView preview={journal.preview} records={visibleEvents} isTheaterMode={enabled('演出模式')} isFoodMode={enabled('美食模式')} isTravelMode={enabled('旅行模式')} onEditRecord={(record,dateStr)=>journal.open(null,{record,dateStr})}/>}
     </main>
     {(message||error)&&!page&&<div role="status" className="fixed z-[58] bottom-28 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-slate-800 text-white shadow-lg text-sm px-4 py-3">{message||error}</div>}
   </div>}
   {space&&page==='filter'&&<GlobalFilter isOpen onClose={()=>go(null)} tags={tags} counts={counts}
      selectedFunctionIds={parents.filter(shown)} setSelectedFunctionIds={updateSelection(parents)}
      selectedSubTagIds={sub.filter(id=>picked.includes(id))} setSelectedSubTagIds={updateSelection(sub)}
      isHabitMode={false} isTheaterMode={enabled('演出模式')} isFoodMode={enabled('美食模式')} isTravelMode={enabled('旅行模式')}/>}
   {space&&page==='modes'&&<FunctionHub shared onClose={()=>go('settings')} isHabitMode={false} setIsHabitMode={()=>{}}
      isTheaterMode={enabled('演出模式')} setIsTheaterMode={toggleMode('演出模式')}
      isFoodMode={enabled('美食模式')} setIsFoodMode={toggleMode('美食模式')}
      isTravelMode={enabled('旅行模式')} setIsTravelMode={toggleMode('旅行模式')}/>}
   {page==='switch'&&anchor&&<FloatingPanel kind="spaces" label="切换空间" anchor={anchor} dismiss={()=>go(null)}>
     <div className="grid gap-2 text-sm font-semibold">
       <div className="flex items-center gap-2 px-2 py-1 text-slate-600"><Layers size={16}/>切换空间
         <button className="ml-auto p-1" aria-label="刷新空间" onClick={()=>journal.refresh()}><RefreshCw size={15}/></button>
       </div>
       {!data&&<small className="px-2">{journal.error||'正在读取空间…'}</small>}

         <button aria-pressed={!space} className="space-row" onClick={()=>select('')}><span className="space-emoji" aria-hidden="true">🏠</span><span className="truncate">我的空间</span>{!space&&<Check size={18} className="ml-auto"/>}</button>
         {data?.spaces.map(s=><button key={s.id} aria-pressed={s.id===selected} className="space-row" onClick={()=>select(s.id)} style={{'--space':s.color} as CSSProperties}>
           <span className="space-emoji">{s.icon}</span><span className="truncate">{s.name}</span><small className="ml-auto whitespace-nowrap">{s.members.length} 人</small>{s.id===selected&&<Check size={16}/>}
         </button>)}
         {data&&<><hr className="border-slate-100"/><button className="space-row" onClick={()=>{setDraft(blank);go('create')}}><Plus size={18}/>创建共享空间</button>
          <button className="space-row" onClick={()=>{setCode('');go('join')}}><Link2 size={18}/>加入已有空间</button></>}
       
     </div>
   </FloatingPanel>}
   {page&&page!=='switch'&&page!=='filter'&&page!=='modes'&&<dialog key={page} ref={d=>{if(d&&!d.open)d.showModal()}} className="space-dialog" data-page={page} aria-label={titles[page]}
     onCancel={e=>{e.preventDefault();if(!busy)go(null)}} onClick={e=>{if(e.target===e.currentTarget&&!busy)go(null)}}>
     <div className="p-5 sm:p-6">
       <header className="flex items-center gap-2 mb-4">
        {(['create','join','edit','modes','members'].includes(page)||(page==='profile'&&space))&&<button aria-label="返回" disabled={busy} onClick={()=>go(page==='create'||page==='join'?'switch':'settings')}><ArrowLeft size={19}/></button>}
        <span className="space-symbol">{page==='profile'?<UserRound/>:page==='create'?<Sparkles/>:<Settings/>}</span>
        <strong className="text-xl font-black">{titles[page]}</strong>
        {page==='members'&&<button disabled={busy} aria-label="刷新" onClick={()=>journal.refresh()}><RefreshCw size={15} className={busy?'animate-spin':''}/></button>}
        <button className="ml-auto" disabled={busy} aria-label="关闭" onClick={()=>go(null)}><X size={19}/></button>
       </header>
       {error&&<p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
       {note&&<p role="status" className="mb-3 text-sm text-indigo-600">{note}</p>}
       {!data&&!journal.error&&<p>正在读取空间…</p>}
       {!data&&journal.error&&<button className="space-row" onClick={()=>journal.refresh()}>重试</button>}
       <fieldset disabled={busy} className="grid gap-3 min-w-0">
       {page==='settings'&&space&&<>
       <PaperToggle/>
         <div className="flex items-center gap-2 text-sm min-w-0"><span>{space.icon}</span><strong className="truncate">{space.name}</strong><small className="ml-auto shrink-0">{space.members.length} 人</small></div>
         <div className="journal-options grid gap-2.5">
           {owner&&<button data-tone="rose" onClick={editSpace}><Settings/>空间设置</button>}
           <button data-tone="green" onClick={()=>open('members')}><Users/>{owner?'成员与邀请':'成员与退出'}</button>
           <button data-tone="blue" onClick={()=>go('modes')}><SlidersHorizontal/>记录模式与设置</button>
           <button data-tone="purple" onClick={()=>open('profile')}><UserRound/>个人资料</button>
         </div>
       </>}
       {page==='profile'&&data&&<>
        <EmojiPicker label="选择头像" presets={avatars} value={avatar} choose={setAvatar}><strong className="truncate">{nickname.trim()||'我的昵称'}</strong></EmojiPicker>
        <label>昵称<input maxLength={24} value={nickname} placeholder="其他成员看到的名字" onChange={e=>setNickname(e.target.value)}/></label>

        <details className="text-xs text-slate-500"><summary className="cursor-pointer">查看用户 ID</summary><code className="break-all">{userId}</code></details>
        <small>所有共同空间使用同一昵称与头像。成员看不到你的邮箱。</small>
        <button className="space-primary" disabled={!nickname.trim()} onClick={save}>保存资料</button>
       </>}
       {(page==='create'||page==='edit')&&<>
        <EmojiPicker label="空间图标" presets={icons} value={draft.icon} choose={icon=>setDraft({...draft,icon})}><strong className="truncate">{draft.name.trim()||'我的新空间'}</strong></EmojiPicker>
        <label>空间名称<input maxLength={32} placeholder="例如，我们的生活" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>

        <strong className="flex items-center gap-2"><Palette size={16}/>主题色</strong>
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
   </QuickActions>
 </div>
</PaperProvider>}</Favorites>
}
