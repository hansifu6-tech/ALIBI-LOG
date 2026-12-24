import {FloatingPanel} from './FloatingPanel'
import { useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import './EmojiPicker.css'

const common = [
  '☕','🍰','🍜','🍣','🍺','🍷','🍔','🥐',
  '🏨','🏡','🏕️','🏖️','🌳','⛰️','🌷','🐈',
  '🎬','🎭','🎵','🎤','📚','🎨','🎮','📷',
  '🛍️','👗','💄','💍','🎁','🛒','🎡','💌',
  '🏋️','🏊','🚴','🧗','✈️','🚗','🚄','✨',
]
type Props = {
  label: string
  value: string
  choose: (icon: string) => void
  presets?: string[]
  limit?: number
  children?: ReactNode
}

export function EmojiPicker({label,value,choose,presets=[],limit=12,children}:Props){
  const [open,setOpen]=useState(false)
  const [custom,setCustom]=useState('')
  const trigger=useRef<HTMLButtonElement>(null)
  const id=useId()
  const icons=[...new Set([...presets,...common])]
  const icon=custom.trim()
  const single=typeof Intl.Segmenter!=='function' ||
    Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(icon)).length===1
  const valid=single && [...icon].length<=limit &&
    /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(icon)

  function finish(next?:string){
    if(next)choose(next)
    setCustom('')
    setOpen(false)
    trigger.current?.focus()
  }

  return <div className="emoji-control" onKeyDown={event=>{
    if(open&&event.key==='Escape'&&!event.nativeEvent.isComposing){
      event.preventDefault()
      event.stopPropagation()
      finish()
    }
  }}>
    <div className="emoji-line">
      <button ref={trigger} type="button" className="emoji-trigger" aria-label={label+' '+value}
        aria-expanded={open} aria-controls={open?id:undefined}
        onClick={()=>open?finish():setOpen(true)}>
        <span>{value}</span><ChevronDown size={15}/>
      </button>
      {children}
    </div>
    {open&&<FloatingPanel kind="emoji" anchor={trigger.current} label={label} dismiss={()=>{setOpen(false);setCustom('')}}><div id={id} className="emoji-panel" role="group" aria-label={label}>
      <div className="emoji-grid">
        {icons.map(item=><button key={item} type="button" aria-pressed={value===item}
          onClick={()=>finish(item)}>{item}</button>)}
      </div>
      <div className="emoji-line">
        <input aria-label="自定义 Emoji" placeholder="输入或粘贴一个 Emoji" value={custom}
          onChange={event=>setCustom(event.target.value)}
          onKeyDown={event=>{
            if(event.key==='Enter'&&!event.nativeEvent.isComposing){
              event.preventDefault()
              if(valid)finish(icon)
            }
          }}/>
        <button type="button" className="emoji-apply" disabled={!valid} onClick={()=>finish(icon)}>使用</button>
      </div>
      {icon&&!valid&&<small role="status">请只输入一个 Emoji，或从上方选择</small>}
    </div></FloatingPanel>}
  </div>
}
