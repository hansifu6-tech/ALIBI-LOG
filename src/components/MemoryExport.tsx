import {useEffect,useRef,useState} from 'react'
import {Download,LoaderCircle,X} from 'lucide-react'
import base from './SharedMemories.css?inline'
import themes from './MemoryThemes.css?inline'
import moments from './MemoryMoments.css?inline'
import './MemoryExport.css'

const width=560
const styles=`
*{box-sizing:border-box;margin:0;padding:0;border:0 solid}
body,.memory-page{font:16px/1.5 system-ui,sans-serif}
button{font:inherit;color:inherit;background:none;appearance:none}
img,svg{display:block}
${base}
${themes}
${moments}
.memory-page{min-height:0;padding:0;overflow-wrap:anywhere}
.memory-body{padding:20px;grid-template-columns:minmax(0,1fr)}
.memory-geo{grid-template-columns:1fr}
.memory-ranks{max-height:none;overflow:visible}
.memory-heat{min-width:0;gap:2px;grid-template-rows:22px repeat(7,8px)}
.memory-heat-scroll{overflow:visible}
.memory-weekday{font-size:10px;line-height:1}
.memory-weekday:nth-of-type(even){visibility:hidden}
.memory-cell{border-radius:2px}
.memory-body footer{text-align:center;color:var(--memory-ink);font-size:12px;letter-spacing:3px;font-weight:700;padding:10px}
`

async function inlinePhoto(img:HTMLImageElement){
  const response=await fetch(img.src,{signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error()
  const photo=await createImageBitmap(await response.blob())
  const c=document.createElement('canvas')
  const ratio=Math.min(1,1000/Math.max(photo.width,photo.height))
  c.width=Math.max(1,Math.round(photo.width*ratio))
  c.height=Math.max(1,Math.round(photo.height*ratio))
  c.getContext('2d')!.drawImage(photo,0,0,c.width,c.height)
  photo.close()
  img.loading='eager'
  img.src=c.toDataURL('image/jpeg',.9)
}

export async function renderMemory(source:HTMLElement,member:string){
  const body=source.cloneNode(true) as HTMLElement
  body.querySelectorAll('.memory-controls,.memory-dates,.memory-warning,.theme-header-toggle,.memory-heat-heading button,.memory-map-wrap,.memory-map-empty,.moment-days>button>svg').forEach(el=>el.remove())
  const heat=body.querySelector<HTMLElement>('.memory-heat')
  if(heat)heat.style.gridTemplateColumns=heat.style.gridTemplateColumns.replace('10px','0px')
  if(member)body.querySelector('.memory-hero-caption')?.append(' · '+member)
  const footer=document.createElement('footer')
  footer.textContent='ALIBI LOG  ·  共同回忆'
  body.append(footer)
  let missing=0
  for(const img of body.querySelectorAll('img')){
    try{await inlinePhoto(img)}catch{missing++;img.closest('button')?.remove();img.remove()}
  }
  body.querySelectorAll('.theme-photos:empty').forEach(el=>el.remove())
  // Measure and rasterize with the same viewport, independent of device and scroll.
  const frame=document.createElement('iframe')
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:'+width+'px;height:1px;border:0;pointer-events:none'
  frame.setAttribute('aria-hidden','true')
  document.body.append(frame)
  try{
    const doc=frame.contentDocument!
    doc.open()
    doc.write('<!doctype html><html><body></body></html>')
    doc.close()
    doc.documentElement.style.overflow='hidden'
    const page=doc.createElement('main')
    page.className='memory-page'
    page.style.setProperty('--space',getComputedStyle(source).getPropertyValue('--memory-accent').trim()||'#cb527b')
    const style=doc.createElement('style')
    style.textContent=styles.replaceAll('@media(max-width:640px)','@media all')
    page.append(style,body)
    doc.body.append(page)
    await Promise.all(Array.from(doc.images,img=>img.decode()))
    await doc.fonts.ready
    const height=Math.ceil(page.getBoundingClientRect().height)+8
    page.style.height=height+'px'
    const scale=Math.min(2,15000/height,Math.sqrt(12000000/(width*height)))
    if(scale<1||!height)throw Error()
    const xml=new XMLSerializer().serializeToString(page)
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><foreignObject width="100%" height="100%">'+xml+'</foreignObject></svg>'
    const image=new Image()
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(width*scale)
    canvas.height=Math.ceil(height*scale)
    const ctx=canvas.getContext('2d')!
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    if(!ctx.getImageData(1,canvas.height-3,1,1).data[3])throw Error()
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject()))
    return {blob,missing}
  }finally{frame.remove()}
}

export function MemoryExport({member}:{member:string}){
  const [result,setResult]=useState<{url:string;note:string}>()
  const dialog=useRef<HTMLDialogElement>(null)
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    if(!result)return
    dialog.current?.showModal()
    return ()=>{if(result.url)URL.revokeObjectURL(result.url)}
  },[result])
  return <><button aria-label="保存长图" title="保存长图" disabled={busy} onClick={async e=>{
    const source=e.currentTarget.closest('main')!.querySelector<HTMLElement>('.memory-body')!
    setBusy(true)
    try{
      const {blob,missing}=await renderMemory(source,member)
      setResult({url:URL.createObjectURL(blob),note:(missing?missing+' 张照片加载失败，已略过。':'')+'足迹保留地点和城市排行。手机可长按图片保存。'})
    }catch{setResult({url:'',note:'生成失败，请尝试收起精选回忆、缩短日期范围或使用其他浏览器。'})}
    finally{setBusy(false)}
  }}>{busy?<LoaderCircle size={18} className="animate-spin"/>:<Download size={18}/>}</button>
  {result&&<dialog ref={dialog} className="memory-output" onClose={()=>setResult(undefined)} aria-label="长图预览">
    <div><strong>长图预览</strong>{result.url&&<a href={result.url} download="共同回忆.png">保存长图</a>}<button aria-label="关闭" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
    <p>{result.note}</p>{result.url&&<section><img src={result.url} alt="共同回忆长图" onClick={e=>e.currentTarget.classList.toggle('zoom')}/></section>}
  </dialog>}</>
}
