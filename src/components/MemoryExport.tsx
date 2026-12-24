import {useEffect,useRef,useState} from 'react'
import {LoaderCircle,Share2,X} from 'lucide-react'
import {EXPORT_WIDTH,rasterizeElementToPng} from '../utils/longImageExport'
import base from './SharedMemories.css?inline'
import themes from './MemoryThemes.css?inline'
import moments from './MemoryMoments.css?inline'
import personalStyles from './PersonalSummary.css?inline'
import './MemoryExport.css'

const width=EXPORT_WIDTH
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

export async function renderMemory(source:HTMLElement,member:string,personal=false){
  const body=source.cloneNode(true) as HTMLElement
  body.querySelectorAll('.export-hide,.summary-options,.memory-controls,.memory-dates,.memory-warning,.theme-header-toggle,.memory-heat-heading button,.memory-map-wrap,.memory-map-empty,.moment-days>button>svg').forEach(el=>el.remove())
  if(personal){
    const canvas=source.querySelector<HTMLCanvasElement>('.personal-cloud-chart canvas')
    const chart=body.querySelector('.personal-cloud-chart')
    if(canvas?.width&&canvas.height&&chart){
      const image=document.createElement('img')
      image.src=canvas.toDataURL('image/png')
      image.alt='关键词词云'
      image.style.cssText='width:100%;max-width:500px;margin:auto'
      chart.replaceChildren(image)
    }
    const year=source.querySelector<HTMLSelectElement>('.memory-heat-heading select')
    const clonedYear=body.querySelector('.memory-heat-heading select')
    if(year&&clonedYear){
      const label=document.createElement('b')
      label.textContent=year.selectedOptions[0]?.textContent||year.value
      clonedYear.replaceWith(label)
    }
    body.querySelectorAll('.personal-slice-toggle').forEach(el=>el.remove())
    body.querySelector('.personal-map-key')?.closest('section')?.remove()
  }
  const heat=body.querySelector<HTMLElement>('.memory-heat')
  if(heat)heat.style.gridTemplateColumns=heat.style.gridTemplateColumns.replace('10px','0px')
  if(member)body.querySelector('.memory-hero-caption')?.append(' · '+member)
  const footer=document.createElement('footer')
  footer.textContent='ALIBI LOG  ·  '+(personal?'个人总结':'共同回忆')
  body.append(footer)
  let missing=0
  for(const img of body.querySelectorAll('img')){
    if(img.src.startsWith('data:'))continue
    try{await inlinePhoto(img)}catch{missing++;img.closest('button')?.remove();img.remove()}
  }
  body.querySelectorAll('.theme-photos:empty').forEach(el=>el.remove())
  const accent=getComputedStyle(source).getPropertyValue('--memory-accent').trim()||'#cb527b'
  const blob=await rasterizeElementToPng({
    width,
    createPage:(doc)=>{
      const page=doc.createElement('main')
      page.className=personal?'memory-page personal-memory':'memory-page'
      page.style.setProperty('--space',accent)
      const style=doc.createElement('style')
      style.textContent=(styles+(personal?personalStyles+'\n.personal-memory .personal-columns,.personal-memory .personal-slices{grid-template-columns:minmax(0,1fr)}.personal-memory .personal-slices>.memory-theme{grid-column:auto}.personal-memory .personal-habits{max-height:none;overflow:visible}':'')).replaceAll('@media(max-width:640px)','@media all')
      page.append(style,body)
      return page
    },
  })
  return {blob,missing}
}

export function MemoryExport({member="",personal=false}:{member?:string;personal?:boolean}){
  const [result,setResult]=useState<{url:string;note:string}>()
  const dialog=useRef<HTMLDialogElement>(null)
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    if(!result)return
    dialog.current?.showModal()
    return ()=>{if(result.url)URL.revokeObjectURL(result.url)}
  },[result])
  return <><button type="button" className="summary-filter flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-95 disabled:opacity-50" aria-label="导出海报" title="导出海报" disabled={busy} onClick={async e=>{
    const source=e.currentTarget.closest('main')!.querySelector<HTMLElement>('.memory-body')!
    setBusy(true)
    try{
      const {blob,missing}=await renderMemory(source,member,personal)
      setResult({url:URL.createObjectURL(blob),note:(missing?missing+' 张照片加载失败，已略过。':'')+(personal?'海报略过交互地图。':'足迹保留地点和城市排行。')+'手机可长按图片保存。'})
    }catch{setResult({url:'',note:'生成失败，请尝试收起精选回忆、缩短日期范围或使用其他浏览器。'})}
    finally{setBusy(false)}
  }}>{busy?<LoaderCircle size={18} className="animate-spin"/>:<Share2 size={18}/>} <span className="text-sm font-bold">{busy?'生成中…':'导出海报'}</span></button>
  {result&&<dialog ref={dialog} className="memory-output" onClose={()=>setResult(undefined)} aria-label="长图预览">
    <div><strong>长图预览</strong>{result.url&&<a href={result.url} download={personal?"个人总结.png":"共同回忆.png"}>保存长图</a>}<button aria-label="关闭" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
    <p>{result.note}</p>{result.url&&<section><img src={result.url} alt={personal?"个人总结长图":"共同回忆长图"} onClick={e=>e.currentTarget.classList.toggle('zoom')}/></section>}
  </dialog>}</>
}
