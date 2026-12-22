import { FUNCTION_MAP, type EventRecord, type RecordTag } from '../types'

// Only labels visible to this member in this particular space belong in this feed.
export type SpaceEvent = EventRecord & { globalTags?: string[] }
export const modes = ['普通模式','演出模式','美食模式','旅行模式']
export function spaceFilter(events: SpaceEvent[], hidden: string[], excluded: string[]) {
  const catalog = new Map<string, RecordTag>()
  const counts: Record<string,number> = {}
  const enabled = modes.filter(name => !hidden.includes(name))
  for (const name of enabled) {
    catalog.set(name,{id:name,name,tag_type:'function'})
    counts[name]=0
  }
  const rows = events.flatMap(event => {
    const mode = event.parent_tag || '普通模式'
    if(event.type !== 'special' || !enabled.includes(mode)) return []
    counts[mode]++
    function labels(names:string[],kind:string){
      return [...new Set(names.map(t=>t.trim()).filter(Boolean))].map(name=>{
        const id=kind+':'+name
        catalog.set(id,{id,name,tag_type:kind})
        counts[id]=(counts[id]||0)+1
        return id
      })
    }
    return [{event,mode,local:labels(event.tag_names||[],FUNCTION_MAP[mode]),global:labels(event.globalTags||[],'general')}]
  })
  const tags=[...catalog.values()]
  const shown=(id:string)=>!excluded.includes(id)
  const sub=tags.filter(t=>t.tag_type!=='function')
  const narrowed=new Set(sub.filter(t=>!shown(t.id)).map(t=>t.tag_type))
  const matches=(ids:string[],kind:string)=>!narrowed.has(kind)||ids.some(shown)
  const visibleEvents=rows.filter(r=>shown(r.mode)&&matches(r.local,FUNCTION_MAP[r.mode])&&matches(r.global,'general')).map(r=>r.event)
  return {visibleEvents,tags,counts,enabled,sub:sub.map(t=>t.id),filtered:tags.some(t=>!shown(t.id))}
}
