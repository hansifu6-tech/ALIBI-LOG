import {useLayoutEffect,useRef,type ReactNode} from 'react'
import './FloatingPanel.css'

type Props={
  anchor:HTMLElement|null
  label:string
  children:ReactNode
  dismiss:()=>void
  kind:'emoji'|'places'|'spaces'
}

export function FloatingPanel({anchor,label,children,dismiss,kind}:Props){
  const ref=useRef<HTMLDivElement>(null)
  const close=useRef(dismiss)
  useLayoutEffect(()=>{close.current=dismiss})
  useLayoutEffect(()=>{
    const panel=ref.current
    if(!anchor||!panel)return
    // A native popover can escape the scrolling dialog without leaving its focus scope.
    panel.showPopover?.()
    const previous=anchor.getAttribute('aria-expanded')
    anchor.setAttribute('aria-expanded','true')
    const viewport=window.visualViewport
    function position(){
      if(!anchor||!panel)return
      const box=anchor.getBoundingClientRect()
      const x=viewport?.offsetLeft||0,y=viewport?.offsetTop||0
      const width=viewport?.width||innerWidth,height=viewport?.height||innerHeight
      const roomBelow=y+height-box.bottom-18,roomAbove=box.top-y-18
      const above=roomBelow<Math.min(300,roomAbove)
      const w=Math.min(width-24,kind==='spaces'?310:kind==='emoji'?355:box.width)
      const left=Math.max(x+12,Math.min(box.left,x+width-w-12))
      const limit=Math.min(kind==='spaces'?460:kind==='emoji'?366:260,Math.max(96,above?roomAbove:roomBelow))
      panel.style.width=w+'px'
      panel.style.maxHeight=limit+'px'
      panel.style.left=left+'px'
      panel.style.top=Math.max(y+8,Math.min(y+height-panel.offsetHeight-8,above?box.top-panel.offsetHeight-6:box.bottom+6))+'px'
      panel.style.transformOrigin=above?'bottom':'top'
    }
    function outside(e:Event){
      const node=e.target as Node
      if(!panel?.contains(node)&&!anchor?.contains(node))close.current()
    }
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape'||e.isComposing)return
      e.preventDefault()
      e.stopPropagation()
      if(kind!=='places')anchor?.focus({preventScroll:true})
      close.current()
    }
    position()
    const resize=new ResizeObserver(position)
    resize.observe(panel)
    resize.observe(anchor)
    window.addEventListener('resize',position)
    document.addEventListener('scroll',position,true)
    viewport?.addEventListener('resize',position)
    viewport?.addEventListener('scroll',position)
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('focusin',outside,true)
    document.addEventListener('keydown',escape,true)
    if(kind==='spaces')panel.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({preventScroll:true})
    return ()=>{
      if(kind!=='emoji'){
        if(previous===null)anchor.removeAttribute('aria-expanded')
        else anchor.setAttribute('aria-expanded',previous)
      }
      resize.disconnect()
      window.removeEventListener('resize',position)
      document.removeEventListener('scroll',position,true)
      viewport?.removeEventListener('resize',position)
      viewport?.removeEventListener('scroll',position)
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('focusin',outside,true)
      document.removeEventListener('keydown',escape,true)
      if(typeof panel.hidePopover==='function'&&panel.matches(':popover-open'))panel.hidePopover()
    }
  },[anchor,kind])
  return <div ref={ref} popover="manual" role="group" aria-label={label}
    className={'alibi-floating floating-'+kind}>{children}</div>
}
