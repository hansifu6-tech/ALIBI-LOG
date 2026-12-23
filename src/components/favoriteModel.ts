import type { EventRecord } from '../types'

export type Place = {
  name?: string
  address?: string
  city?: string
  province?: string
  lat?: number
  lng?: number
  poiId?: string
}
export type Favorite = {
  name: string
  category: string
  place: Place
  again: boolean
  space: string | null
  spaces: string[]
  links?:string[]
  hidden?: boolean
  id?: string
  revision?: number
}
export type Category = { name: string; color: string; icon: string }
export const defaults = [
  ['美食', '🍜', '#d97706'],
  ['住宿', '🏡', '#0d9488'],
  ['购物', '🛍️', '#db5783'],
  ['游玩', '🌿', '#429476'],
  ['影视', '🎬', '#5264dd'],
  ['演出', '🎭', '#8855ce'],
  ['其他', '✨', '#64748b'],
].map(([name, icon, color]) => ({ name, icon, color }))
export const norm = (s?: string) =>
  typeof s==='string'?s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,''):''
export function fromRecord(r?: EventRecord) {
  const d = r?.extra_data || {}
  const l = d.location || d
  const [province, city] = Array.isArray(l.city) ? l.city : ['', l.city]
  const place: Place = {
    name: l.name || d.restaurant || d.poiName || d.theater,
    address: l.address,
    poiId: l.poiId,
    lat: l.lat,
    lng: l.lng,
    province,
    city,
  }
  const category = d.restaurant
    ? '美食'
    : r?.parent_tag === '演出模式' || d.theater
      ? '演出'
      : d.destinations
        ? '游玩'
        : r?.title.startsWith('电影')
          ? '影视'
          : '其他'
  return { name: d.restaurant || r?.title || '', category, again: !!r, place }
}

export function matchKind(f:Favorite,r:EventRecord){
 const d=r.extra_data||{}
 const places:Place[]=[fromRecord(r).place,...(d.hotels||[]),...(d.attractions||[])]
 const key=norm(f.name)
 const city=(x?:string)=>norm(x).replace(/市$/,'')
 const name=norm(f.place.name)
 const contains=(x?:string)=>!!key&&norm(x).includes(key)
 if(f.place.poiId&&places.some(p=>p.poiId===f.place.poiId))return 'visit'
 const compatible=places.filter(p=>!city(f.place.city)||!city(p.city)||city(f.place.city)===city(p.city))
 if(compatible.some(p=>contains(p.name)||contains(p.address)||!!name&&norm(p.name)===name))return 'visit'
 if((compatible.length&&contains(r.title))||d.destinations?.some(contains))return 'visit'
 if([r.reflection,d.thought,d.comment,...(r.participants||[]).map(p=>p.thought)].some(x=>contains(x)||!!name&&norm(x).includes(name)))return 'mention'
}
