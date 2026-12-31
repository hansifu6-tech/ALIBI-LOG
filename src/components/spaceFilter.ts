import { FUNCTION_MAP, type EventRecord, type RecordTag } from '../types'

// Only labels visible to this member in this particular space belong in this feed.
export type SpaceEvent = EventRecord & { globalTags?: string[] }
export const modes = ['普通模式','演出模式','美食模式','旅行模式','书影音模式']
export function spaceFilter(events: SpaceEvent[], hidden: string[], picked: string[]) {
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
  const sub=tags.filter(t=>t.tag_type!=='function')
  const selection=makeSelection(tags,picked)
  const visibleEvents=rows.filter(r=>selection.matches(r.mode,id=>r.local.includes(id)||r.global.includes(id))).map(r=>r.event)
  return {visibleEvents,tags,counts,enabled,sub:sub.map(t=>t.id),filtered:selection.filtered}
}

// Only count options actually shown in the dialog. Full and empty are neutral.
export function makeSelection(tags:RecordTag[],ids:string[]){
  const checked=new Set(ids)
  const picked=tags.filter(t=>checked.has(t.id))
  const filtered=picked.length>0&&picked.length<tags.length
  const parents=new Set(picked.filter(t=>t.tag_type==='function').map(t=>t.name))
  const global=picked.filter(t=>t.tag_type==='general')
  const local=picked.filter(t=>t.tag_type!=='function'&&t.tag_type!=='general')
  const allModes=parents.size===tags.filter(t=>t.tag_type==='function').length
  const allLocal=local.length===tags.filter(t=>t.tag_type!=='general'&&t.tag_type!=='function').length
  const allGlobal=global.length===tags.filter(t=>t.tag_type==='general').length
  const requireGlobal=global.length>0&&(!allGlobal||!local.length)
  const requireLocal=local.length>0&&!(allModes&&allLocal&&global.length>0)
  function matches(mode:string,has:(id:string,name:string)=>boolean){
    if(!filtered)return true
    if(parents.size&&!parents.has(mode))return false
    if(requireGlobal&&!global.some(t=>has(t.id,t.name)))return false
    if(!requireLocal)return true
    return local.some(t=>t.tag_type===FUNCTION_MAP[mode]&&has(t.id,t.name))
  }
  return {filtered,matches}
}
