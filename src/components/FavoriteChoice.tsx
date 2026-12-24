import {createRoot} from 'react-dom/client'
import {BookmarkCheck,X} from 'lucide-react'
import type {Favorite} from './favoriteModel'

export function chooseFavorite(personal:Favorite,shared:Favorite){
  const place=(item:Favorite)=>JSON.stringify(item.place,Object.keys(item.place).sort())
  if(personal.name===shared.name&&personal.category===shared.category&&personal.again===shared.again&&place(personal)===place(shared))
    return Promise.resolve('auto' as const)
  const dialog=document.createElement('dialog')
  dialog.setAttribute('aria-label','合并收藏')
  dialog.className='m-auto max-h-[90dvh] w-[min(92vw,400px)] overflow-y-auto rounded-3xl bg-white shadow-xl backdrop:bg-slate-900/30'
  document.body.appendChild(dialog)
  const root=createRoot(dialog)
  return new Promise<'personal'|'shared'|null>(resolve=>{
    function finish(value:'personal'|'shared'|null){
      dialog.close()
      root.unmount()
      dialog.remove()
      resolve(value)
    }
    dialog.oncancel=e=>{e.preventDefault();finish(null)}
    root.render(<div className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5 text-sm text-slate-700">
      <div className="mb-2 flex items-center gap-2 text-lg font-bold text-indigo-700"><BookmarkCheck size={20}/>以哪条收藏为准？
        <button aria-label="取消" className="ml-auto p-2 text-slate-500" onClick={()=>finish(null)}><X size={18}/></button>
      </div>
      <p className="mb-3">选中的版本会同步给共同收藏的所有成员。</p>
      {[personal,shared].map((item,i)=><button key={i} className="mb-2 grid w-full gap-1 rounded-2xl border border-indigo-100 bg-white p-3 text-left shadow-sm hover:border-indigo-400"
        onClick={()=>finish(i?'shared':'personal')}>
        <span className="flex items-center gap-2"><span className="shrink-0 rounded-full bg-indigo-50 px-2 py-1 text-xs font-bold text-indigo-700">{i?'共同':'个人'}</span><strong className="break-words">{item.name}</strong></span>
        <span>{item.category} · {item.again?'值得再来':'待体验'}</span>
        <span className="text-xs text-slate-500">{[item.place.province,item.place.city,item.place.name,item.place.address].filter(Boolean).join(' · ')||'未填写地点'}</span>
      </button>)}
      <button className="w-full p-2 font-bold text-indigo-600" onClick={()=>finish(null)}>取消</button>
    </div>)
    dialog.showModal()
  })
}
