import './JournalNav.css'
import { House, LayoutGrid, List, Table2, Plus, Filter, ChevronDown, Settings, CalendarCheck, Bookmark, ChartNoAxesCombined } from 'lucide-react'

type View = 'calendar'|'timeline'|'table'
type Props = {
  viewMode: View
  setViewMode: (view:View)=>void
  switchSpace: (button:HTMLButtonElement)=>void
  tools: ()=>void
  filtered?: boolean
  add: ()=>void
  panel: (page:'collection'|'reports'|'account')=>void
  space?: {icon:string;name:string}
}
export function JournalNav({viewMode,setViewMode,switchSpace,tools,filtered=false,add,panel,space}:Props){
  const toolLabel='筛选'
  return <>
    <header className="journal-header fixed inset-x-0 top-0 z-[55] flex h-18 md:h-18 items-center justify-between px-3 md:px-7 bg-[var(--bg-color)] border-b border-slate-400/10">
      <div className="flex items-center gap-3 min-w-0 md:max-w-[25vw] lg:max-w-[29vw]">
        <span className="hidden lg:block text-xs tracking-[.18em] font-black text-indigo-500">ALIBI LOG</span>
        <button className="flex items-center gap-1.5 font-bold text-base min-w-0" onClick={e=>switchSpace(e.currentTarget)}>
          {space?<span>{space.icon}</span>:<House className="text-indigo-500 shrink-0" size={19}/>}
          <span className="truncate">{space?.name||'我的空间'}</span><ChevronDown className="shrink-0" size={14}/>
        </button>
      </div>
      <div className="view-tabs shrink-0 ml-auto flex items-center gap-1 md:p-1 md:rounded-2xl md:bg-slate-100/80 md:absolute md:left-[36%] lg:left-[44%] xl:left-1/2 md:-translate-x-1/2">
        {([['calendar','日历',LayoutGrid],['timeline','时间轴',List],['table','表格',Table2]] as const).map(([id,label,Icon]) =>
          <button key={id} title={label} aria-label={label} aria-pressed={viewMode===id}
            onClick={() => setViewMode(id)}
            className="flex items-center justify-center gap-2 size-9 lg:w-auto lg:px-4 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-700 transition-all aria-pressed:bg-gradient-to-r aria-pressed:from-blue-600 aria-pressed:to-indigo-500 aria-pressed:text-white aria-pressed:shadow-sm">
            <Icon size={17}/><span className="hidden lg:inline">{label}</span>
          </button>)}
      </div>
      <button aria-label={toolLabel} className="md:hidden shrink-0 size-9 ml-1 grid place-items-center rounded-xl text-slate-500  aria-pressed:bg-indigo-100 aria-pressed:text-indigo-600" onClick={()=>tools()}
        aria-pressed={filtered}><Filter size={18}/></button>
    </header>
    <nav aria-label="常用操作" className="journal-nav fixed z-[56] bottom-0 inset-x-0 flex items-center justify-around border-t border-slate-400/15 bg-[var(--bg-color)] pt-1 pb-[max(6px,env(safe-area-inset-bottom))] md:inset-auto md:top-0 md:right-5 md:h-18 md:p-0 md:gap-0 xl:gap-3 md:border-none">
      <button className="md:hidden flex flex-col items-center gap-0.5 md:gap-1.5 text-sm md:text-base px-2 py-1.5 text-indigo-500" onClick={() => {window.scrollTo({top:0,behavior:'smooth'})}}>
        <CalendarCheck size={20}/>主页
      </button>
      <button aria-label="添加记录" className="size-12 md:size-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white grid place-items-center shadow-md active:scale-95" onClick={() => add()}><Plus size={23}/><span className="hidden md:inline">添加记录</span></button>
      <button title={toolLabel} aria-label={toolLabel} className="hidden md:flex flex-col md:flex-row items-center gap-0.5 md:gap-1.5 text-sm md:text-base px-2 py-1.5 aria-pressed:text-indigo-500" onClick={() => tools()}
        aria-pressed={filtered}><Filter size={19}/>{toolLabel}</button>
      <button className="flex flex-col md:flex-row items-center gap-0.5 md:gap-1.5 text-sm md:text-base px-2 py-1.5" onClick={()=>panel('collection')}><Bookmark size={20}/>收藏</button>

      <button className="flex flex-col md:flex-row items-center gap-0.5 md:gap-1.5 text-sm md:text-base px-2 py-1.5" onClick={() => panel('reports')}><ChartNoAxesCombined size={20}/>回忆</button>
      <button className="flex flex-col md:flex-row items-center gap-0.5 md:gap-1.5 text-sm md:text-base px-2 py-1.5" onClick={() => panel('account')}><Settings size={20}/>设置</button>
    </nav>
  </>
}
