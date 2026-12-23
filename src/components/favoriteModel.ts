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
  people: string[]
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
  s?.normalize('NFKC').toLowerCase().replace(/\s/g, '') || ''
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
export function matches(f: Favorite, r: EventRecord) {
  const d = r.extra_data || {}
  const places = [
    fromRecord(r).place,
    ...(d.hotels || []),
    ...(d.attractions || []),
  ]
  if (f.place.poiId && places.some((p) => p.poiId === f.place.poiId))
    return true
  const words = [
    r.title,
    r.reflection,
    d.thought,
    d.comment,
    ...(d.destinations || []),
    ...places.flatMap((p) => [p.name, p.address]),
    ...(r.participants || []).map((p) => p.thought),
  ]
  return [f.name, f.place.name].some(
    (k) =>
      norm(k) &&
      words.some((w) => typeof w === 'string' && norm(w).includes(norm(k))),
  )
}
