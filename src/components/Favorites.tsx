import {chooseFavorite} from './FavoriteChoice'
import {askUser} from './Feedback'
import {Shortcut} from './QuickShare'
import './QuickShare.css'
import {presetColors,getSafeColor} from '../utils/colors'
import {FloatingPanel} from './FloatingPanel'
import {EmojiPicker} from './EmojiPicker'
import {EditorFrame,editorBody,editorLabel,editorInput,editorDeleteButton} from './EditorFrame'
import {useSearchParams} from 'react-router-dom'
import {provinceData} from '../utils/cityData'
import {saveLabel} from './SharingPanel'
import {FavoriteMap} from './FavoriteMap'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Bookmark,
  Plus,
  X,
  ArrowLeft,
  MapPin,
  Pencil,
  RefreshCw,
  LocateFixed,
} from 'lucide-react'
import { supabase } from '../supabase'
import type { EventRecord } from '../types'
import type { Space } from './Spaces'
import type { SharedJournal } from './sharedJournal'
import {
  defaults,
  fromRecord,
  isMediaFavoriteCategory,
  norm,
  sameFavorite,
  type Place,
  type Favorite,
  type Category,
} from './favoriteModel'
import { MediaFavoritePicker } from './MediaFavoritePicker'
import { getCoverProxyUrl, getMediaCategoryMeta, localizeMediaCover } from './MediaFormSection'
import './Favorites.css'

type Props = {
  switchSpace:(button:HTMLButtonElement)=>void
  me: string
  space?: Space
  journal: SharedJournal
}
export const FavoriteContext = createContext<{
  open: (r: EventRecord) => void
  saved?: (record: EventRecord) => Favorite | undefined
  seed?: Favorite
  consume: () => void
}>({ open: () => {}, consume: () => {} })
export function FavoriteButton({ record }: { record: EventRecord }) {
  const { open, saved } = useContext(FavoriteContext)
  const active = !!saved?.(record)
  return (
    <button
      type="button"
      title={active ? "编辑已有收藏" : "加入收藏"}
      aria-label={active ? "编辑已有收藏" : "加入收藏"}
      className={`inline-flex p-1.5 rounded-lg align-middle hover:bg-amber-50 ${active ? "text-amber-500" : "text-gray-400"}`}
      onClick={(e) => {
        e.stopPropagation()
        open(record)
      }}
    >
      <Bookmark size={17} fill={active ? "currentColor" : "none"} />
    </button>
  )
}
export function Favorites({children,...props}:Props & {children:(open:()=>void)=>ReactNode}){
 const [params,setParams]=useSearchParams()
 const browsing=params.get('view')==='favorites'
 const [source,show]=useState<EventRecord>()
 const [seed,setSeed]=useState<Favorite>()
 const [feed,setFeed]=useState<Feed>()
 useEffect(()=>{
   let active=true
   async function refresh(){
     const {data,error}=await supabase.rpc('alibi_shelf',{action:'list',payload:{}})
     if(active&&!error&&data)setFeed(previous=>previous??data)
   }
   void refresh()
   return ()=>{active=false}
 },[props.me])
 const saved=(record:EventRecord)=>{
   const item={...fromRecord(record),space:null,spaces:[],hidden:false} as Favorite
   return feed?.rows.find(row=>(props.space?row.spaces.includes(props.space.id):!row.hidden)&&sameFavorite(row,item))
 }
 function navigate(open:boolean){
   const next=new URLSearchParams(params)
   if(open)next.set('view','favorites');else next.delete('view')
   setParams(next,{replace:!open})
   window.scrollTo(0,0)
 }
 return <FavoriteContext.Provider value={{open:show,saved,seed,consume:()=>setSeed(undefined)}}>
 {children(()=>navigate(true))}
 {(browsing||source)&&<Shelf key={props.space?.id||'personal'} {...props} source={source} existing={source&&saved(source)} feed={feed} set={setFeed}
   close={()=>source?show(undefined):navigate(false)} start={setSeed}/>}
 </FavoriteContext.Provider>
}
function Location({
  value,
  change,
}: {
  value: Place
  change: (p: Place) => void
}) {
  const input=useRef<HTMLInputElement>(null)
  const [expanded,expand]=useState(false)
  const [options, set] = useState<Place[]>([])
  const [message, say] = useState('')
  const [locating, setLocating] = useState(false)

  function ensureAMap(ready: () => void) {
    if ((window as any).AMap) { ready(); return }
    let script = document.getElementById('amap-js-sdk')
    if (!script) {
      const tag = document.createElement('script')
      tag.id = 'amap-js-sdk'
      tag.src = 'https://webapi.amap.com/maps?v=2.0&key=' + import.meta.env.VITE_AMAP_KEY
      document.head.appendChild(tag)
      script = tag
    }
    script.addEventListener('load', ready, { once: true })
  }

  function applyRegion(province?: string, city?: string) {
    const cleanProv = (province || '').replace(/省$|市$/, '')
    const matchedProv = provinceData.find((p) => p.name === cleanProv)?.name || cleanProv
    const matchedCity = city || (matchedProv ? provinceData.find((p) => p.name === matchedProv)?.cities[0] : '') || ''
    set([])
    say('')
    change({ ...value, province: matchedProv, city: matchedCity, poiId: undefined, lat: undefined, lng: undefined })
  }

  function locateCity() {
    if (locating) return
    setLocating(true)
    say('')
    const doIpFallback = () => {
      const AMap = (window as any).AMap
      if (!AMap) { setLocating(false); return }
      AMap.plugin('AMap.CitySearch', () => {
        const cs = new AMap.CitySearch()
        cs.getLocalCity((s: string, r: any) => {
          if (s === 'complete' && r.info === 'OK') {
            applyRegion(r.province, r.city)
          } else {
            say('定位失败，请手动选择省市')
          }
          setLocating(false)
        })
      })
    }
    ensureAMap(() => {
      if (!navigator.geolocation) { doIpFallback(); return }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const AMap = (window as any).AMap
          if (!AMap) { doIpFallback(); return }
          AMap.plugin('AMap.Geocoder', () => {
            const geocoder = new AMap.Geocoder()
            geocoder.getAddress([pos.coords.longitude, pos.coords.latitude], (s: string, r: any) => {
              if (s === 'complete' && r.regeocode) {
                const ac = r.regeocode.addressComponent
                applyRegion(ac.province, ac.city || ac.province)
              } else {
                doIpFallback()
                return
              }
              setLocating(false)
            })
          })
        },
        () => { doIpFallback() },
        { enableHighAccuracy: false, timeout: 5000 },
      )
    })
  }

  useEffect(() => {
    const key = value.name?.trim()
    if (!value.city || value.city==='全国' || !key || value.poiId) return
    let alive = true
    const timer = setTimeout(() => {
      function search() {
        const map = (window as any).AMap
        if (!alive || !map) return
        map.plugin('AMap.PlaceSearch', () =>
          new map.PlaceSearch({ pageSize: 5,city:value.city,citylimit:true }).search(
            key,
            (status: string, res: any) => {
              if (!alive) return
              if (status !== 'complete') {
                say('未找到地点，可直接保存输入内容')
                return
              }
              set(
                res.poiList.pois.map((p: any) => ({
                  name: p.name,
                  address: String(p.address || ''),
                  city: String(p.cityname||value.city),
                  province: String(p.pname||"").replace(/省$|市$/,""),
                  poiId: p.id,
                  lat: p.location?.lat,
                  lng: p.location?.lng,
                })),
              )
            },
          ),
        )
      }
      ensureAMap(search)
    }, 450)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [value])
  return (
    <>
      <div className="flex gap-2 mb-2">
        <select className={editorInput+' flex-1 min-w-0'} aria-label="省份" value={value.province?.replace(/省$|市$/,'')||''} onChange={e=>{set([]);say('');change({...value,province:e.target.value,city:'',poiId:undefined,lat:undefined,lng:undefined})}}>
          <option value="">选择省份</option>{provinceData.map(p=><option key={p.name}>{p.name}</option>)}
        </select>
        <select className={editorInput+' flex-1 min-w-0'} aria-label="城市" disabled={!value.province} value={value.city||''} onChange={e=>{set([]);say('');change({...value,province:value.province,city:e.target.value,poiId:undefined,lat:undefined,lng:undefined})}}>
          <option value="">选择城市</option>{provinceData.find(p=>p.name===value.province?.replace(/省$|市$/,''))?.cities.map(c=><option key={c}>{c}</option>)}
        </select>
        <button
          type="button"
          className="shrink-0 !px-3"
          title="自动定位当前省市"
          aria-label="自动定位当前省市"
          disabled={locating}
          onClick={locateCity}
        >
          <LocateFixed size={16} className={locating ? 'animate-pulse text-indigo-500' : 'text-indigo-500'} />
        </button>
      </div>
      <input className={editorInput} ref={input} onFocus={()=>expand(true)} onClick={()=>expand(true)}
        placeholder="选好省市后搜索，或直接手填地点"
        value={value.name || ''}
        onChange={(e) => {
          set([])
          say('')
          expand(true)
          change({ ...value, name: e.target.value, poiId: undefined, lat: undefined, lng: undefined })
        }}
      />
      <small className="block truncate h-5 leading-5 text-slate-500" title={value.address}>{value.address}</small>
      {expanded&&(options.length>0||message)&&<FloatingPanel kind="places" anchor={input.current} label="地点建议" dismiss={()=>expand(false)}>
      {message&&<p className="p-2 text-sm text-slate-500">{message}</p>}
      {options.map((p) => (
        <button
          className="flex w-full items-center gap-2 p-2 text-sm text-left hover:bg-indigo-50 rounded-xl"
          key={p.poiId}
          onClick={() => {
            expand(false)
            change({ ...p, note: value.note })
            set([])
          }}
        >
          {p.name}{' '}
          <small>
            {p.city} {p.address}
          </small>
        </button>
      ))}
      </FloatingPanel>}
    </>
  )
}
type Feed = { resolveFavorites?: boolean; rows: Favorite[]; cats: Record<string, Category[]> | null }
function Shelf({
  me,switchSpace,
  space,
  journal,
  source,
  close,
  start,
  existing,
  feed,
  set,
}: Props & {
  source?: EventRecord
  existing?: Favorite
  feed?: Feed
  set: (feed: Feed | undefined) => void
  close: () => void
  start: (f: Favorite) => void
}) {
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [q, query] = useState('')
  const [status, filter] = useState('')
  const [kind, select] = useState('')
  const [page, go] = useState<'list' | 'edit' | 'cats' | 'share'>(
    source ? 'edit' : 'list',
  )
  const blank = (s?: Space) => ({
    space: s?.id || null,
    spaces:s?[s.id]:[],hidden:false,
  })
  const [f, put] = useState<Favorite>(existing ?? {
    ...fromRecord(source),
    ...blank(space),
  })
  const update = (v: Partial<Favorite>) => put({ ...f, ...v })
  const [cat, paint] = useState<Category>({
    name: '',
    icon: '🌷',
    color: '#5264dd',
  })
  const [old, rename] = useState('')
  const group = space ||
    journal.spaces.find((s) => s.id === f.space)
  const categories = (id?: string | null) =>
    feed?.cats?.[id ? 's' + id : 'u' + me] || defaults
  const baseCats = categories(space?.id||f.space)
  const cats = baseCats.some((c) => c.name === '书影音')
    ? baseCats
    : [...baseCats.filter((c) => c.name !== '其他'), { name: '书影音', icon: '👓', color: '#f43f5e' }, ...baseCats.filter((c) => c.name === '其他')]
  const choices = cats.some((c) => c.name === f.category)
    ? cats
    : [...cats, { name: f.category, color: '#64748b', icon: '✨' }]
  const rows = feed?.rows || []
  const visible = rows.filter((r) => (space ? r.spaces.includes(space.id) : !r.hidden))
  const shown = visible.filter(
    (r) =>
      (!kind || r.category === kind) &&
      (!status || r.again === (status === 'again')) &&
      [r.name, r.place.name, r.place.address, r.place.city, r.place.note, r.place.mediaCreators, r.place.mediaGenres].some((v) =>
        norm(v).includes(norm(q)),
      ),
  )
  const duplicateOf=(item:Favorite)=>rows.find(x=>x.id!==item.id&&!x.hidden&&(sameFavorite(x,item)||!!item.origin_id&&item.origin_id===x.origin_id))
  const original=rows.find(x=>x.id===f.id)
  const match=original?.hidden&&!f.hidden&&original.spaces.some(id=>f.spaces.includes(id))?duplicateOf(f):undefined
  const dup=rows.find(r=>r.id!==f.id && r!==match && (sameFavorite(f,r)||!!f.origin_id&&f.origin_id===r.origin_id)
    && ((!f.hidden&&!r.hidden)||f.spaces.some(id=>r.spaces.includes(id))))
  const saving=useRef(false)
  async function saveFavorite(){
    if(dup||saving.current)return
    saving.current=true
    lock(true)
    try{
      let payload = f
      if (f.place.mediaCover && !f.place.mediaCover.includes('supabase.co/storage')) {
        const localized = await localizeMediaCover(f.place.mediaCover)
        if (localized && localized !== f.place.mediaCover) {
          payload = { ...f, place: { ...f.place, mediaCover: localized } }
          put(payload)
        }
      }
      if(match)await mergeFavorite(match,payload,true)
      else await run('save_v4',payload)
    }catch{warn('无法检查已有收藏，请重试')}
    finally{saving.current=false;lock(false)}
  }
  const [map,setMap]=useState(false)
  const destinations=(item:Favorite)=>journal.spaces.filter(s=>item.spaces.includes(s.id)).map(s=>s.icon+' '+s.name).join('、')

  const [draw,setDraw]=useState<{id:string;turn:number}>()
  const result=draw&&shown.find(item=>item.id===draw.id)
  function roll(){
    const pool=shown.length>1?shown.filter(item=>item.id!==draw?.id):shown
    const id=pool[Math.floor(Math.random()*pool.length)]?.id
    if(id)setDraw({id,turn:(draw?.turn||0)+1})
  }
  function pick(item:Favorite){
    setDraw(undefined)
    put(item)
    go('edit')
  }
  const [notice,notifyCard]=useState<{id?:string;text:string;error?:boolean}>()
  async function mergeFavorite(personal:Favorite,target:Favorite,editing=false){
    const prefer=await chooseFavorite(personal,target)
    if(!prefer)return
    await run('merge_favorite',{...(editing?target:{id:target.id,revision:target.revision,hidden:false}),
      personalId:personal.id,personalRevision:personal.revision,prefer})
  }
  useEffect(()=>{
    if(!notice||notice.error)return
    const timer=setTimeout(()=>notifyCard(undefined),3600)
    return ()=>clearTimeout(timer)
  },[notice])
  function listCard(r:Favorite){
    return <div className="favorite-actions" key={r.id}>
      {card(r,true)}
      {!!journal.spaces.length&&<Shortcut kind="favorite" shared={!!space}
        active={space?!r.hidden:!!r.spaces.length} disabled={busy} click={()=>{
          if(space){
            const existing=r.hidden&&duplicateOf(r)
            if(existing&&!feed?.resolveFavorites){void mergeFavorite(existing,r);return}
            notifyCard(undefined)
            void run('visibility',{id:r.id,revision:r.revision,hidden:!r.hidden,resolve:true})
          }else{warn('');put(r);go('share')}
        }}/>}
    </div>
  }
  function card(r:Favorite,inline=false){
    const c = categories(space?.id||r.space).find((c) => c.name === r.category)

    const hue=c?.color||'#64748b'
    const isMedia = isMediaFavoriteCategory(r.category) || !!r.place.mediaCategory || !!r.place.mediaCover
    const mediaMeta = isMedia ? getMediaCategoryMeta(r.place.mediaCategory as any) : undefined
    const mediaSub = [mediaMeta?.label, r.place.mediaCreators, r.place.mediaYear].filter(Boolean).join(' · ')
    const location=!isMedia ? ([r.place.city,r.place.name!==r.name?r.place.name:null,r.place.address]
      .filter(Boolean).join(' · ')||r.place.name||r.place.province) : ''
    return <button
      className="row favorite-card"
      key={r.id}
      style={{['--fav-hue' as string]:hue}}
      onClick={()=>pick(r)}
    >
      <span className="flex items-center justify-between gap-2 w-full">
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold min-w-0"
          style={{background:hue+'18',color:hue}}>
          {c?.icon||'✨'} <span className="truncate">{r.category}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className={`shelf-status-badge ${r.again?'is-again':'is-todo'}`}>
            {isMedia ? (r.again ? '💚 值得重温' : '✨ 想看/想读') : (r.again ? '💚 值得再来' : '✨ 待体验')}
          </span>
        </span>
      </span>
      <span className="flex items-start gap-3 w-full">
        {r.place.mediaCover && (
          <img
            src={getCoverProxyUrl(r.place.mediaCover)}
            alt={r.name}
            loading="lazy"
            className="w-12 h-16 rounded-lg object-cover shrink-0 shadow-xs border border-slate-200/70 bg-white"
          />
        )}
        <span className="flex-1 min-w-0 flex flex-col gap-1 text-left">
          <span className="text-[16px] leading-snug font-bold text-slate-800 break-words w-full">{r.name}</span>
          {mediaSub && <span className="text-xs text-rose-600/80 font-medium truncate w-full">{mediaSub}</span>}
          {r.place.note&&<span className="text-xs text-slate-500 font-normal line-clamp-2 w-full leading-relaxed">{r.place.note}</span>}
          {location&&<span className="shelf-location w-full">
            <MapPin size={14} className="shrink-0 mt-0.5 text-slate-400"/><span className="line-clamp-2">{location}</span>
          </span>}
        </span>
      </span>
      {inline&&notice&&notice.id===r.id&&<span role="status" className="rounded-xl bg-indigo-50 px-2.5 py-1.5 text-sm font-semibold text-indigo-700">{notice.error?'ⓘ':'✓'} {notice.text}</span>}
    </button>
  }
  async function remove(){
   if(await askUser('从你的所有空间删除这条收藏？其他成员的收藏会保留。','删除收藏',true))void run('delete',f)
  }
  async function run(action: string, payload: object = {}) {
    lock(true)
    warn('')
    const previousFeed=feed
    const toggle=payload as Favorite
    if(action==='visibility'&&previousFeed)set({...previousFeed,rows:previousFeed.rows.map(r=>r.id===toggle.id?{...r,hidden:toggle.hidden}:r)})
    try {
      const { data, error } = await supabase.rpc('alibi_shelf', {
        action,
        payload:action==='list'?payload:{...payload,op:crypto.randomUUID()},
      })
      if (error) {
        if(action==='visibility')set(previousFeed)
        if(action==='visibility'||action==='merge_favorite'){
          const message=error.message.includes('未知操作')||error.code==='PGRST202'
            ?'测试库尚未更新收藏合并脚本，请执行最新版 favorite_merge.sql'
            :error.message
          const text=message+' ('+(error.code||'请求失败')+')'
          if(page==='list')notifyCard({id:toggle.id,text,error:true})
          else warn(text)
          return
        }
        warn(
          error.code === 'PGRST202'
            ? '收藏尚未初始化，请在测试库执行 space_saving.sql'
            : error.message,
        )
        return
      }
      set(data)
      if(action==='visibility'&&data.matchId){
        const current=data.rows.find((x:Favorite)=>x.id===toggle.id)
        const existing=data.rows.find((x:Favorite)=>x.id===data.matchId)
        if(!existing||!current){notifyCard({id:toggle.id,text:'收藏已变化，请刷新后重试',error:true});return}
        await mergeFavorite(existing,current)
        return
      }
      if(action==='merge_favorite'||data.merged){
        notifyCard({id:toggle.id,text:'已与我的收藏合并'})
        if(page==='list')return
      }
      if(action==='visibility')return
      if (action === 'categories') {
        update({
          revision:data.rows.find((x:Favorite)=>x.id===f.id)?.revision,
          category:
            old === f.category ? (payload as any).replacement : f.category,
        })
        go('edit')
      } else if (action !== 'list') {
        if (source) close()
        else {
          go('list')
          query('')
          select('')
          filter('')
        }
      }
    } catch {
      if(action==='visibility')set(previousFeed)
      warn('连接失败，请重试')
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    void run('list')
  }, [])
  useEffect(()=>{
    if(source||busy||page!=='list'||!feed)return
    let active=true
    async function refresh(){
      if(document.hidden)return
      const {data,error}=await supabase.rpc('alibi_shelf',{action:'list',payload:{}})
      if(active&&!error&&data)set(data)
    }
    const timer=setInterval(refresh,15000)
    window.addEventListener('focus',refresh)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[source,busy,page,!!feed])
  function back() {
    warn('')
    if (page === 'cats') go('edit')
    else if (page === 'list' || source) close()
    else go('list')
  }
  function manage(c?: Category) {
    rename(c?.name || '')
    paint(c || { name: '', icon: '🌷', color: '#5264dd' })
    go('cats')
  }
  function saveCat(remove = false) {
    const next = { ...cat, name: cat.name.trim() }
    const items = old
      ? cats.flatMap((c) => (c.name !== old ? [c] : remove ? [] : [next]))
      : [...cats, next]
    void run('categories', {
      space: space?.id||f.space,
      category: old || null,
      replacement: remove ? '其他' : next.name,
      items,
    })
  }
  const title = {
    list: space ? '共同收藏' : '我的收藏',
    edit: f.id ? '编辑收藏' : '添加收藏',
    cats: '管理类别',
    share:'快捷分享',
  }[page]

  const listing=!source&&<main aria-label="收藏" className="alibi-shelf shelf-page"><section>
    <header><button aria-label="返回记录" onClick={close}><ArrowLeft size={19}/></button>
    <strong className="grow">{space?'共同收藏':'我的收藏'} · {visible.length}</strong>
    <button className="max-w-[40%]" aria-label="切换收藏空间" onClick={e=>switchSpace(e.currentTarget)}><span className="truncate">{space?space.icon+' '+space.name:'🏠 我的空间'} ⌄</span></button>
    <button aria-label="刷新" disabled={busy} onClick={()=>run('list')}><RefreshCw size={16}/></button></header>
    {page==='list'&&error&&<p role="alert" className="p-4 text-rose-600">{error}</p>}
    {!feed&&busy&&<p className="p-6">正在打开收藏…</p>}
    <fieldset disabled={busy}>
          {feed && (() => {
            const todoCount = visible.filter((r) => !r.again).length
            const againCount = visible.filter((r) => r.again).length
            const usedCategories = [...new Set(visible.map((r) => r.category))]
            return (
            <>
              <div className="flex gap-2 items-center">
                <input
                  className="shelf-search"
                  aria-label="搜索收藏"
                  placeholder="搜索名称、地点…"
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
                <button
                  className="primary shrink-0"
                  onClick={() => {
                    put({ ...fromRecord(), ...blank(space) })
                    go('edit')
                  }}
                >
                  <Plus size={17} />
                  收藏
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex gap-1.5 flex-wrap items-center">
                  {[
                    { key: '', label: '全部', count: visible.length, color: '#2563eb', bg: '#eff6ff', border: '#93c5fd' },
                    { key: 'todo', label: '待体验', count: todoCount, color: '#ea580c', bg: '#fff7ed', border: '#fdba74' },
                    { key: 'again', label: '值得再来', count: againCount, color: '#059669', bg: '#ecfdf5', border: '#6ee7b7' },
                  ].map((item) => {
                    const active = status === item.key
                    return (
                      <button
                        key={item.label}
                        className="shelf-status-pill"
                        aria-pressed={active}
                        style={active ? { backgroundColor: item.bg, color: item.color, borderColor: item.border } : undefined}
                        onClick={() => filter(item.key)}
                      >
                        <span>{item.label}</span>
                        <span
                          className="shelf-count"
                          style={active ? { backgroundColor: item.color + '1f', color: item.color } : undefined}
                        >
                          {item.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="shelf-segmented" role="group" aria-label="视图切换">
                  <button aria-pressed={!map} onClick={()=>setMap(false)}>☷ 列表</button>
                  <button aria-pressed={map} onClick={()=>setMap(true)}>🗺️ 地图</button>
                </div>
              </div>

              {usedCategories.length > 0 && (
                <div className="shelf-cat-strip" role="group" aria-label="筛选类别">
                  <button
                    className="shelf-cat-pill"
                    aria-pressed={!kind}
                    style={!kind ? { backgroundColor: '#eff6ff', color: '#2563eb', borderColor: '#93c5fd' } : undefined}
                    onClick={() => select('')}
                  >
                    全部类别
                  </button>
                  {usedCategories.map((name) => {
                    const c = cats.find((x) => x.name === name)
                    const hue = c?.color || '#64748b'
                    const active = kind === name
                    return (
                      <button
                        key={name}
                        className="shelf-cat-pill"
                        aria-pressed={active}
                        style={
                          active
                            ? { backgroundColor: hue, color: '#ffffff', borderColor: hue }
                            : { ['--cat-hue' as string]: hue }
                        }
                        onClick={() => select(active ? '' : name)}
                      >
                        <span>{c?.icon || '✨'}</span>
                        <span>{name}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {shown.length > 0 && (
                <div className="shelf-draw-banner">
                  <div className="min-w-0">
                    <div className="font-bold text-amber-900 text-sm">🎲 纠结今天去哪？</div>
                    <div className="text-xs text-amber-800/75 mt-0.5">从 {shown.length} 个收藏里帮你随机抽一个</div>
                  </div>
                  <button className="shelf-draw-btn shrink-0" onClick={roll}>抽一个</button>
                </div>
              )}

              {map&&!!shown.length&&<FavoriteMap rows={shown} pick={pick}/>}
              {!shown.length && (
                <div className="shelf-empty">
                  <div className="text-4xl mb-2" aria-hidden="true">{visible.length ? '🔍' : '✨'}</div>
                  <div className="font-bold text-slate-700 text-sm">
                    {visible.length ? '没有匹配的收藏' : '还没有收藏'}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    {visible.length ? '换个关键词或筛选条件试试吧' : '记下一个想去的地方、想看的演出或想吃的店'}
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      put({ ...fromRecord(), ...blank(space) })
                      go('edit')
                    }}
                  >
                    <Plus size={16} />
                    添加收藏
                  </button>
                </div>
              )}

              {!map&&shown.length>0&&<div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">

                {shown.map(listCard)}
              </div>}
            </>
            )
          })()}

    </fieldset></section></main>

  const editing=page==='edit'
  const content=<>
      {error && (
        <p role="alert" className="p-4 text-rose-600">
          {error}{' '}
          <button
            onClick={() => {
              go('list')
              run('list')
            }}
          >
            刷新
          </button>
        </p>
      )}
      {feed ? (

        <fieldset disabled={busy} key={page} className={editing?'space-y-4 min-w-0':''}>
          {(editing||page==='share') && (
            <>

              <details open={page==='share'||undefined} className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm text-slate-700">
               <summary className="font-bold text-indigo-700 cursor-pointer">保存到 · {[!f.hidden&&'🏠 我的空间',destinations(f)].filter(Boolean).join('、')||'请选择'}</summary>
               <div className="flex gap-2 flex-wrap my-2 shelf-options">
                <button aria-pressed={!f.hidden} onClick={()=>update({hidden:!f.hidden})}>🏠 我的空间</button>
                {journal.spaces.map(s=><button key={s.id} aria-pressed={f.spaces.includes(s.id)} onClick={()=>{
                  const ids=f.spaces.includes(s.id)?f.spaces.filter(x=>x!==s.id):[...f.spaces,s.id]
                  update({spaces:ids,space:ids[0]||null})
                }}>{s.icon} {s.name}</button>)}
               </div>
               <small>空间成员均可查看和编辑。取消共享并保留「我的空间」，即可留下个人副本。</small>
              </details>
              {page==='share'&&dup&&<button type="button" className="text-sm text-indigo-700" onClick={()=>pick(dup)}>已有「{dup.name}」，打开已有收藏</button>}
              {page==='share'?<div className="flex items-center justify-end gap-4 text-sm font-bold">
                <button onClick={back}>取消</button>
                <button className="primary" disabled={!!dup||!!f.hidden&&!f.spaces.length} onClick={saveFavorite}>保存</button>
              </div>:<>
              <div className="border-b border-gray-100 pb-4">
                <label className="block space-y-3">
                <span className={editorLabel}>📝 收藏名称</span>
                <input className={editorInput}
                  maxLength={150}
                  value={f.name}
                  placeholder="想去的地方、想看的电影…"
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              {dup && (
                <small role="status" className="mt-1.5 block text-sm font-semibold text-indigo-700">
                  已收藏「{dup.name}」。<button type="button" className="ml-1 underline" onClick={()=>{warn('');pick(dup)}}>编辑已有收藏</button>
                </small>
              )}
              </div>
              <div className="space-y-3">
                <div className={editorLabel}>🏷️ 收藏类别</div>
                <div className="flex flex-wrap gap-2 shelf-options shelf-categories">
                {choices.map((c) => (
                  <button
                    key={c.name}
                    aria-pressed={c.name === f.category}
                    style={{ color: c.color }}
                    onClick={() => update({ category: c.name })}
                  >
                    {c.icon} {c.name}
                  </button>
                ))}
                <button onClick={() => manage()}>
                  <Pencil size={14} />
                  管理类别
                </button>
              </div>

              </div>
              <div className="space-y-3">
                <div className={editorLabel}>💫 体验状态</div>
              <div className="flex gap-2 shelf-options experience">
                {(isMediaFavoriteCategory(f.category) ? ['🧡 想看 / 想读', '💚 值得重温'] : ['🧡 待体验', '💚 值得再来']).map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={f.again === !!i}
                    onClick={() => update({ again: !!i })}
                  >
                    {v}
                  </button>
                ))}
              </div>

              </div>
              {source &&
                [
                  ...(source.extra_data?.hotels || []),
                  ...(source.extra_data?.attractions || []),
                ].length > 0 && (
                  <div className="flex gap-2 flex-wrap shelf-options">
                    {['hotels', 'attractions'].flatMap((key) =>
                      (source.extra_data[key] || []).map(
                        (p: Place, i: number) =>
                          p.name && (
                            <button
                              key={key + i}
                              onClick={() =>
                                update({
                                  name: p.name,
                                  category: key === 'hotels' ? '住宿' : '游玩',
                                  place: {
                                    name: p.name,
                                    address: p.address,
                                    poiId: p.poiId,
                                    lat: p.lat,
                                    lng: p.lng,
                                  },
                                })
                              }
                            >
                              {p.name}
                            </button>
                          ),
                      ),
                    )}
                  </div>
                )}


              <div className="space-y-3 border-t border-gray-100 pt-4">
                {isMediaFavoriteCategory(f.category) ? (
                  <>
                    <div className={editorLabel}>👓 关联书影音作品 <small className="text-slate-400 font-normal">（自动拉取封面与信息）</small></div>
                    <MediaFavoritePicker
                      name={f.name}
                      place={f.place}
                      onSelect={(patch) => update({ name: patch.name ?? f.name, place: patch.place })}
                    />
                  </>
                ) : (
                  <>
                    <div className={editorLabel}>📍 添加地点 <small className="text-slate-400 font-normal">（可选）</small></div>
                    <Location
                      value={f.place}
                      change={(place) => update({place,name:f.name|| (place.poiId?place.name||"":"")})}
                    />
                  </>
                )}
                <label className="block space-y-2 pt-2">
                  <span className={editorLabel}>💬 备注 <small className="text-slate-400 font-normal">（可选）</small></span>
                  <textarea
                    className={editorInput + ' min-h-[76px] resize-none leading-relaxed'}
                    maxLength={500}
                    value={f.place.note || ''}
                    placeholder={isMediaFavoriteCategory(f.category) ? '比如：谁推荐的、为什么想看、周末一起看…' : '比如：谁推荐的、必点菜品、想坐的位置…'}
                    onChange={(e) => update({ place: { ...f.place, note: e.target.value } })}
                  />
                </label>

              {f.id&&<div className="grid grid-cols-2 gap-2 sm:gap-3 border-t border-gray-100 pt-4">
                <button className="inline-flex items-center justify-center gap-1 w-full py-3.5 border-2 border-indigo-100 rounded-xl text-sm font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors" onClick={()=>{
                  start(f)
                  close()
                  journal.open(new Date())
                }}><Plus size={16}/>添加到记录</button>
                <button className={editorDeleteButton} onClick={remove}>从我的所有空间删除</button>
              </div>}
              </div>
              </>}
            </>
          )}
          {page === 'cats' && (
            <>
              <div className="flex flex-wrap gap-2">
                {cats.map((c) => (
                  <button
                    key={c.name}
                    aria-pressed={old === c.name}
                    onClick={() => manage(c)}
                  >
                    {c.icon} {c.name}
                  </button>
                ))}
                <button onClick={() => manage()}>＋ 新类别</button>
              </div>
              <EmojiPicker key={old} label="类别图标" value={cat.icon} limit={24}
                choose={icon=>paint({...cat,icon})}>
                <input
                  aria-label="类别名称"
                  placeholder="类别名称"
                  maxLength={32}
                  disabled={old === '其他'}
                  value={cat.name}
                  onChange={(e) => paint({ ...cat, name: e.target.value })}
                />
              </EmojiPicker>
              <div>
                <strong className="text-sm text-slate-700">🎨 类别颜色</strong>
                <div className="grid grid-cols-9 sm:grid-cols-12 gap-1 mt-2">
                  {presetColors.map(({bg,text})=>{
                    const hex=getSafeColor(text)
                    const selected=cat.color===hex
                    return <button key={hex} type="button" aria-label={'选择颜色 '+hex}
                      aria-pressed={selected} className="aspect-square !rounded-full !p-0 !min-w-0"
                      style={{background:bg,color:text,borderColor:selected?text:'transparent',borderWidth:2}}
                      onClick={()=>paint({...cat,color:hex})}>{selected?'✓':''}</button>
                  })}
                </div>
              </div>
              <small>
                修改会应用到{group?.name || '个人空间'}
                的同类收藏，删除类别后归入「其他」。
              </small>
              <button
                className="primary"
                disabled={
                  !cat.name.trim() ||
                  !cat.icon.trim() ||
                  cats.some(
                    (c) => c.name !== old && norm(c.name) === norm(cat.name),
                  )
                }
                onClick={() => saveCat()}
              >
                保存类别
              </button>
              {old && old !== '其他' && (
                <button onClick={() => saveCat(true)}>删除类别</button>
              )}
              {source && <button onClick={back}>返回</button>}
            </>
          )}
        </fieldset>
      ) : (
        busy && <p className="p-6">正在打开收藏…</p>
      )}
    </>
  return <>{listing}
    {result&&draw&&<dialog className="alibi-shelf favorite-draw" aria-label="今天做什么？"
      ref={el=>{if(el&&!el.open)el.showModal()}}
      onCancel={()=>setDraw(undefined)} onClick={e=>{if(e.target===e.currentTarget)setDraw(undefined)}}>
      <div className="draw-stage">
        <div className="draw-flip" key={draw.turn}>
          <div className="draw-back" aria-hidden="true"><span>🎲</span>今天做什么？</div>
          {card(result)}
        </div>
        <div className="flex items-center justify-center gap-3 mt-5">
          <button onClick={()=>setDraw(undefined)}>收起</button>
          {shown.length>1&&<button className="primary" onClick={roll}>🎲 再抽一张</button>}
        </div>
      </div>
    </dialog>}
    {page!=='list'&&(

    <dialog key={page}
      className={editing?'shelf-editor':page==='share'?'alibi-shelf shelf-editor quick-favorite':'alibi-shelf'}
      aria-label={title}
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) back()
      }}
    >

      {editing?<EditorFrame title={title} onClose={back} busy={busy}
        action={busy?'保存中…':saveLabel(!f.hidden,f.spaces.length)}
        disabled={!feed||!!dup||!f.name.trim()||!!(f.hidden&&!f.spaces.length)} onSave={saveFavorite}>
        <div className={editorBody}>{content}</div>
      </EditorFrame>:<>
      <header>
        {!source ? (
          <button disabled={busy} onClick={back}>
            <ArrowLeft size={19} />
          </button>
        ) : (
          <Bookmark className="text-amber-500" fill="currentColor" size={21} />
        )}
        <strong className="grow">{title}</strong>
        <button aria-label="关闭" disabled={busy} onClick={()=>source?close():back()}><X size={19}/></button>
      </header>

        {content}
      </>}
    </dialog>
  )}</>
}
