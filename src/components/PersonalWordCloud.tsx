import {useMemo} from 'react'
import ReactECharts from 'echarts-for-react'
import 'echarts-wordcloud'
import type {EventRecord} from '../types'

const stopWords = new Set(['的','了','是','在','有','和','我','也','不','就','都','他','她','这','那','中','会','对','与','为','上','到','说','要','等','你','它','把','从','被','让','给','其','已','而','又','但','还','自','去','来','能','可','很','没','些','什么','怎么','如果','因为','一个','可以','没有','这个','那个','还是','然后','所以','比较','真的','觉得','非常','特别','一下','之后','之前','时候','喜欢','不错','挺好','好的'])
const palette=['#477ba5','#537658','#955895','#ad693b','#5c65a8','#387e7c']
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh-CN',{granularity:'word'}):undefined

export function PersonalWordCloud({rows,places,year}:{rows:EventRecord[];places:string[];year:number}){
 const option=useMemo(()=>{
   const frequency=new Map<string,number>()
   function add(value:unknown){
     if(typeof value!=='string')return
     const word=value.trim()
     if(word.length<2||word.length>32||stopWords.has(word)||/^\d+$/.test(word)||/^(普通|美食|旅行|演出|打卡)模式$/.test(word))return
     frequency.set(word,(frequency.get(word)||0)+1)
   }
   for(const place of places)add(place)
   for(const row of rows){
     const extra=row.extra_data||{}
     const fields=[row.title,...(row.tag_names||[]),extra.restaurant,extra.theater,extra.location?.name]
     if(Array.isArray(extra.destinations))fields.push(...extra.destinations)
     if(Array.isArray(extra.dishes))fields.push(...extra.dishes.map((d:{name?:string})=>d?.name))
     if(typeof extra.actors==='string')fields.push(...extra.actors.split(/[,，、；;|｜]+/))
     new Set(fields).forEach(add)
     for(const note of new Set([row.reflection,extra.thought,extra.comment])){
       if(typeof note!=='string'||!note.trim())continue
       if(segmenter){
         for(const token of segmenter.segment(note))if(token.isWordLike)add(token.segment)
       }else{
         for(const phrase of note.split(/[。！？，、；：,.!?;:\s]+/))if(phrase.length<=8)add(phrase)
       }
     }
   }
   const data=[...frequency].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN')).slice(0,60)
     .map(([name,value],index)=>({name,value,textStyle:{color:palette[index%palette.length]}}))
   return {tooltip:{show:true},series:[{type:'wordCloud',shape:'circle',sizeRange:[13,43],rotationRange:[-30,30],rotationStep:15,gridSize:8,drawOutOfBound:false,textStyle:{fontWeight:700,fontFamily:'system-ui, sans-serif'},data}]}
 },[rows,places])
 return <><p className="memory-muted">{year} 年 · 来自记录标题、标签、地点和感想</p>{option.series[0].data.length?<div className="personal-cloud-chart"><ReactECharts option={option} style={{height:290,width:'100%'}} /></div>:<p className="memory-muted personal-empty">暂无可统计的关键词。</p>}</>
}
