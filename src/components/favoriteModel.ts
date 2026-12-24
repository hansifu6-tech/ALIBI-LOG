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


/** A venue can host several distinct films or shows. Keep those separate. */
export function sameFavorite(a:Favorite,b:Favorite){
  const x=a.place,y=b.place
  const title=norm(a.name)
  const sameTitle=!!title&&title===norm(b.name)
  const program=(item:Favorite)=>['影视','演出'].includes(item.category)
  if((program(a)||program(b))&&!sameTitle)return false
  if(x.poiId&&y.poiId)return x.poiId===y.poiId
  const city=(p:Place)=>norm(p.city).replace(/市$/,'')
  if(city(x)&&city(y)&&city(x)!==city(y))return false
  if(x.address&&y.address&&norm(x.address)!==norm(y.address))return false
  if(x.name&&y.name)return !!norm(x.name)&&norm(x.name)===norm(y.name)
  return sameTitle && a.category===b.category
}
