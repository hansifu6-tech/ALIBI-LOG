import {createMarkerContent} from './mapMarker'
import {useEffect,useRef,useState} from 'react'
import type {Favorite} from './favoriteModel'

export function FavoriteMap({rows,pick}:{rows:Favorite[],pick:(f:Favorite)=>void}){
 const node=useRef<HTMLDivElement>(null)
 const [error,setError]=useState(false)
 const points=rows.filter(r=>Number.isFinite(r.place.lng)&&Number.isFinite(r.place.lat))
 const signature=JSON.stringify(points.map(r=>[r.id,r.revision]))
 useEffect(()=>{
   if(!points.length)return
   let alive=true,map:any
   const timeout=setTimeout(()=>{if(alive&&!map)setError(true)},10000)
   function draw(){
     if(!alive||!node.current)return
     try{
       const api=(window as any).AMap
       map=new api.Map(node.current,{zoom:13,mapStyle:'amap://styles/whitesmoke',resizeEnable:true})
       const markers=points.map(item=>{
         const marker=new api.Marker({position:[item.place.lng,item.place.lat],title:item.name,content:createMarkerContent(item.name),anchor:'bottom-center'})
         marker.on('click',()=>pick(item))
         return marker
       })
       map.add(markers)
       map.setFitView(markers,false,[48,48,48,48],16)
       setError(false)
     }catch{setError(true)}
   }
   if((window as any).AMap)draw()
   else{
     let tag=document.getElementById('amap-js-sdk')
     if(!tag){
       const script=document.createElement('script')
       script.id='amap-js-sdk'
       script.src='https://webapi.amap.com/maps?v=2.0&key='+import.meta.env.VITE_AMAP_KEY
       document.head.appendChild(script)
       tag=script
     }
     tag.addEventListener('load',draw,{once:true})
   }
   return ()=>{alive=false;clearTimeout(timeout);map?.destroy()}
 },[signature])
 return <><small>{error?'��ͼ����ʧ�ܣ����л����б�':points.length+' ���Ѷ�λ �� �����ǲ鿴����'}{rows.length>points.length?' �� '+(rows.length-points.length)+' ����������':''}</small>
 {!!points.length&&<div ref={node} className="rounded-2xl overflow-hidden h-[58dvh]"/>}</>
}
