import type {ReactNode} from 'react'

export const editorDeleteButton='w-full py-3.5 bg-transparent border-2 border-red-50 text-red-500 rounded-xl font-bold text-sm hover:bg-red-50 transition-colors'
export const editorBody='flex-1 overflow-y-auto scrollbar-v px-4 sm:px-6 pt-4 pb-[max(24px,env(safe-area-inset-bottom))]'
export const editorInput='w-full p-3 rounded-xl border border-gray-200 bg-white shadow-sm focus:ring-2 focus:ring-indigo-300 outline-none transition-all placeholder:text-gray-400 text-sm text-slate-900'
export const editorLabel='text-sm font-bold text-gray-700'

type Props={
  title:string
  cancel?:string
  onClose:()=>void
  action?:string
  onSave?:()=>void
  disabled?:boolean
  busy?:boolean
  extra?:ReactNode
  children:ReactNode
}

export function EditorFrame({title,cancel='取消',onClose,action,onSave,disabled,busy,extra,children}:Props){
  return <div className="bg-white sm:rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden transition-all duration-200 flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90dvh]" onClick={e=>e.stopPropagation()}>
    <div className="grid grid-cols-[1fr_auto_1fr] items-center px-3 sm:px-4 py-3.5 border-b border-gray-100 shrink-0">
      <button type="button" disabled={busy} onClick={onClose} className="justify-self-start text-sm py-2">{cancel}</button>
      <h2 className="text-lg font-black bg-gradient-to-r from-blue-600 to-violet-500 bg-clip-text text-transparent">{title}</h2>
      <div className="justify-self-end flex items-center sm:gap-1">
        {extra}
        {action&&<button type="button" onClick={onSave} disabled={disabled||busy}
          className="whitespace-nowrap px-2 py-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-500 text-white shadow-sm font-bold text-xs sm:text-sm disabled:opacity-40">
          {action}
        </button>}
      </div>
    </div>
    {children}
  </div>
}
