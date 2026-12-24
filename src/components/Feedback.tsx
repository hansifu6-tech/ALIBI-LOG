import {createRoot} from 'react-dom/client'
import {CircleAlert, CircleHelp, X} from 'lucide-react'

let dismiss: (()=>void)|undefined

// A manual popover stays above an open editor without taking keyboard focus.
export function showNotice(message:string){
  dismiss?.()
  const host=document.createElement('div')
  const top=document.activeElement?.closest('dialog[open]')??document.querySelector('dialog[open]')
  host.className='fixed inset-x-0 top-0 bottom-auto z-[99999] mx-auto w-fit max-w-[94vw] border-0 bg-transparent p-3 pointer-events-none'
  host.style.paddingTop='max(1rem, env(safe-area-inset-top))'
  const layered=typeof host.showPopover==='function'
  if(layered)host.setAttribute('popover','manual')
  ;(top??document.body).appendChild(host)
  const root=createRoot(host)
  let timer=window.setTimeout(close,6000)
  function close(){
    if(dismiss!==close)return
    dismiss=undefined
    window.clearTimeout(timer)
    top?.removeEventListener('close',close)
    root.unmount()
    host.remove()
  }
  dismiss=close
  top?.addEventListener('close',close)
  root.render(<div role="alert" onMouseEnter={()=>clearTimeout(timer)} onMouseLeave={()=>{timer=window.setTimeout(close,3500)}}
    className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl border border-indigo-100 bg-white px-4 py-3 text-sm font-semibold text-indigo-900 shadow-lg">
    <CircleAlert size={19} className="shrink-0 text-indigo-600"/>
    <span className="max-h-[35vh] overflow-auto whitespace-pre-line break-words [overflow-wrap:anywhere]">{message}</span>
    <button type="button" aria-label="关闭提示" className="shrink-0 rounded-full p-1.5 hover:bg-indigo-50" onClick={close}><X size={16}/></button>
  </div>)
  if(layered)host.showPopover()
}

let asking=false
export function askUser(message:string,label:string,danger=false):Promise<boolean>{
  if(asking)return Promise.resolve(false)
  asking=true
  dismiss?.()
  const dialog=document.createElement('dialog')
  dialog.className='m-auto w-[min(90vw,380px)] rounded-3xl border-0 bg-white p-0 shadow-2xl backdrop:bg-slate-900/30'
  dialog.setAttribute('aria-label',label)
  document.body.appendChild(dialog)
  const root=createRoot(dialog)
  return new Promise(resolve=>{
    function finish(accepted=false){
      dialog.onclose=null
      if(dialog.open)dialog.close()
      asking=false
      root.unmount()
      dialog.remove()
      resolve(accepted)
    }
    dialog.onclose=()=>finish()
    dialog.oncancel=e=>{e.preventDefault();finish()}
    dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()}
    root.render(<div className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5 text-slate-800">
      <div className="flex items-center gap-2 text-lg font-bold">
        <span className={'rounded-xl p-2 '+(danger?'bg-rose-100 text-rose-600':'bg-indigo-100 text-indigo-600')}>
          {danger?<CircleAlert size={20}/>:<CircleHelp size={20}/>}
        </span>
        {label}
      </div>
      <p className="my-4 max-h-[45vh] overflow-auto whitespace-pre-line break-words text-sm leading-6 text-slate-700">{message}</p>
      <div className="grid grid-cols-2 gap-3 text-sm font-bold">
        <button autoFocus type="button" className="rounded-2xl border border-slate-200 bg-white py-3 text-slate-600" onClick={()=>finish()}>取消</button>
        <button type="button" className={'rounded-2xl py-3 '+(danger?'bg-rose-100 text-rose-700 hover:bg-rose-200':'bg-gradient-to-r from-blue-600 to-indigo-600 text-white')} onClick={()=>finish(true)}>{label}</button>
      </div>
    </div>)
    dialog.showModal()
  })
}
