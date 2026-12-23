import {useSearchParams} from 'react-router-dom'
import {provinceData} from '../utils/cityData'
import {saveLabel} from './SharingPanel'
import {FavoriteMap} from './FavoriteMap'
import {
  createContext,
  useContext,
  useEffect,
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
  Search,
  RefreshCw,
} from 'lucide-react'
import { supabase } from '../supabase'
import type { EventRecord, CalendarRecord } from '../types'
import type { Space } from './Spaces'
import type { SharedJournal } from './sharedJournal'
import {
  defaults,
  fromRecord,
  norm,
  matchKind,
  type Place,
  type Favorite,
  type Category,
} from './favoriteModel'
import './Favorites.css'

type Props = {
  switchSpace:()=>void
  me: string
  space?: Space
  journal: SharedJournal
  records: CalendarRecord[]
}
export const FavoriteContext = createContext<{
  open: (r: EventRecord) => void
  seed?: Favorite
  consume: () => void
}>({ open: () => {}, consume: () => {} })
export function FavoriteButton({ record }: { record: EventRecord }) {
  const { open } = useContext(FavoriteContext)
  return (
    <button
      type="button"
      title="加入收藏"
      className="p-2 text-amber-500 hover:bg-amber-50 rounded-full align-middle"
      onClick={(e) => {
        e.stopPropagation()
        open(record)
      }}
    >
      <Bookmark size={17} />
    </button>
  )
}
export function Favorites({children,...props}:Props & {children:(open:()=>void)=>ReactNode}){
 const [params,setParams]=useSearchParams()
 const browsing=params.get('view')==='favorites'
 const [source,show]=useState<EventRecord>()
 const [seed,setSeed]=useState<Favorite>()
 function navigate(open:boolean){
   const next=new URLSearchParams(params)
   if(open)next.set('view','favorites');else next.delete('view')
   setParams(next,{replace:!open})
   window.scrollTo(0,0)
 }
 return <FavoriteContext.Provider value={{open:show,seed,consume:()=>setSeed(undefined)}}>
 {children(()=>navigate(true))}
 {(browsing||source)&&<Shelf key={props.space?.id||'personal'} {...props} source={source}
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
  const [options, set] = useState<Place[]>([])
  const [message, say] = useState('')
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
      if ((window as any).AMap) return search()
      let script = document.getElementById('amap-js-sdk')
      if (!script) {
        const tag = document.createElement('script')
        tag.id = 'amap-js-sdk'
        tag.src =
          'https://webapi.amap.com/maps?v=2.0&key=' +
          import.meta.env.VITE_AMAP_KEY
        document.head.appendChild(tag)
        script = tag
      }
      script.addEventListener('load', search, { once: true })
    }, 450)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [value])
  return (
    <>
      <div className="flex gap-2 mb-2">
        <select className="flex-1" aria-label="省份" value={value.province?.replace(/省$|市$/,'')||''} onChange={e=>{set([]);say('');change({province:e.target.value,name:value.name})}}>
          <option value="">选择省份</option>{provinceData.map(p=><option key={p.name}>{p.name}</option>)}
        </select>
        <select className="flex-1" aria-label="城市" disabled={!value.province} value={value.city||''} onChange={e=>{set([]);say('');change({province:value.province,city:e.target.value,name:value.name})}}>
          <option value="">选择城市</option>{provinceData.find(p=>p.name===value.province?.replace(/省$|市$/,''))?.cities.map(c=><option key={c}>{c}</option>)}
        </select>
      </div>
      <input
        placeholder="选好省市后搜索，或直接手填地点"
        value={value.name || ''}
        onChange={(e) => {
          set([])
          say('')
          change({ name: e.target.value,city:value.city,province:value.province })
        }}
      />
      <small>{value.address || message}</small>
      {options.map((p) => (
        <button
          className="row"
          key={p.poiId}
          onClick={() => {
            change(p)
            set([])
          }}
        >
          {p.name}{' '}
          <small>
            {p.city} {p.address}
          </small>
        </button>
      ))}
    </>
  )
}
type Feed = { rows: Favorite[]; cats: Record<string, Category[]> | null }
function Shelf({
  me,switchSpace,
  space,
  journal,
  records,
  source,
  close,
  start,
}: Props & {
  source?: EventRecord
  close: () => void
  start: (f: Favorite) => void
}) {
  const [feed, set] = useState<Feed>()
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const [q, query] = useState('')
  const [status, filter] = useState('')
  const [kind, select] = useState('')
  const [page, go] = useState<'list' | 'detail' | 'edit' | 'cats'>(
    source ? 'edit' : 'list',
  )
  const blank = (s?: Space) => ({
    space: s?.id || null,
    spaces:s?[s.id]:[],hidden:false,
  })
  const [f, put] = useState<Favorite>({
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
  const cats = categories(space?.id||f.space)
  const choices = cats.some((c) => c.name === f.category)
    ? cats
    : [...cats, { name: f.category, color: '#64748b', icon: '✨' }]
  const rows = feed?.rows || []
  const visible = rows.filter((r) => (space ? r.spaces.includes(space.id) : !r.hidden))
  const shown = visible.filter(
    (r) =>
      (!kind || r.category === kind) &&
      (!status || r.again === (status === 'again')) &&
      [r.name, r.place.name, r.place.address, r.place.city].some((v) =>
        norm(v).includes(norm(q)),
      ),
  )
  const dup = rows.find(
    (r) =>
      r.id !== f.id &&
      
      ((norm(f.name) && norm(r.name) === norm(f.name)) ||
        (f.place.poiId && r.place.poiId === f.place.poiId)),
  )

  const [map,setMap]=useState(false)
  const [linkText,setLinkText]=useState('')
  const events=records.filter((r):r is EventRecord=>r.type==='special').sort((a,b)=>(b.dateStr||'').localeCompare(a.dateStr||''))
  const linked=(item:Favorite,r:EventRecord)=>item.links?.includes(r.id.replace(/^shared:/,''))
  const visits=(item:Favorite)=>events.filter(r=>linked(item,r)||matchKind(item,r)==='visit')
  const related=page==='detail'?visits(f):[]
  const mentions=page==='detail'?events.filter(r=>!linked(f,r)&&matchKind(f,r)==='mention'):[]
  const scores=related.flatMap(r=>r.participants?r.participants.map(p=>p.score):[r.extra_data?.rating||r.extra_data?.score]).filter(n=>typeof n==='number'&&n>0)
  const destinations=(item:Favorite)=>journal.spaces.filter(s=>item.spaces.includes(s.id)).map(s=>s.icon+' '+s.name).join('、')
  function pick(item:Favorite){put(item);setLinkText('');go('detail')}
  function remove(){
   if(confirm('从你的所有空间删除这条收藏？其他成员的收藏会保留。'))void run('delete',f)
  }
  async function run(action: string, payload: object = {}) {
    lock(true)
    warn('')
    try {
      const { data, error } = await supabase.rpc('alibi_shelf', {
        action,
        payload,
      })
      if (error) {
        warn(
          error.code === 'PGRST202'
            ? '收藏尚未初始化，请在测试库执行 space_saving.sql'
            : error.message,
        )
        return
      }
      set(data)
      if(action==='link'||action==='unlink'){pick(data.rows.find((x:Favorite)=>x.id===f.id));return}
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
    detail: '收藏详情',
    cats: '管理类别',
  }[page]

  const listing=!source&&<main aria-label="收藏" className="alibi-shelf shelf-page"><section>
    <header><button aria-label="返回记录" onClick={close}><ArrowLeft size={19}/></button>
    <strong className="grow">{space?'共同收藏':'我的收藏'} · {visible.length}</strong>
    <button className="max-w-[40%]" onClick={switchSpace}><span className="truncate">{space?space.icon+' '+space.name:'🏠 我的空间'} ⌄</span></button>
    <button aria-label="刷新" disabled={busy} onClick={()=>run('list')}><RefreshCw size={16}/></button></header>
    {page==='list'&&error&&<p role="alert" className="p-4 text-rose-600">{error}</p>}
    {!feed&&busy&&<p className="p-6">正在打开收藏…</p>}
    <fieldset disabled={busy}>
          {feed && (
            <>
              <div className="flex gap-2">
                <input
                  aria-label="搜索收藏"
                  placeholder="搜索名称、地点…"
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
                <button
                  className="primary"
                  onClick={() => {
                    put({ ...fromRecord(), ...blank(space) })
                    go('edit')
                  }}
                >
                  <Plus size={17} />
                  收藏
                </button>
              </div>
              <div className="flex gap-2">
                {['全部', '待体验', '值得再来'].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={status === ['', 'todo', 'again'][i]}
                    onClick={() => filter(['', 'todo', 'again'][i])}
                  >
                    {v}
                  </button>
                ))}
                <select
                  aria-label="筛选类别"
                  value={kind}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">所有类别</option>
                  {[...new Set(visible.map((r) => r.category))].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 flex-wrap">
               <button aria-pressed={!map} onClick={()=>setMap(false)}>☷ 列表</button>
               <button aria-pressed={map} onClick={()=>setMap(true)}>🗺️ 地图</button>
               <button className="ml-auto !bg-amber-50 !text-amber-800" disabled={!shown.length} onClick={()=>pick(shown[Math.floor(Math.random()*shown.length)])}>🎲 今天做什么？</button>
              </div>
              {map&&!!shown.length&&<FavoriteMap rows={shown} pick={pick}/>}
              {!shown.length && (
                <p className="text-center text-slate-500 py-10">
                  {visible.length
                    ? '没有匹配的收藏'
                    : '还没有收藏，记下一个想去的地方吧'}
                </p>
              )}

              {!map&&<div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shown.map((r) => {
                const history=visits(r)
                const c = categories(space?.id||r.space).find((c) => c.name === r.category)
                return (
                  <button
                    key={r.id}
                    className="row"
                    onClick={() => {
                      pick(r)
                    }}
                  >
                    <span
                      className="rounded-xl p-2 text-xl"
                      style={{ background: (c?.color || '#64748b') + '18' }}
                    >
                      {c?.icon || '✨'}
                    </span>
                    <span className="grow min-w-0 truncate">
                      {r.name}
                      <small className="block truncate">
                        {[
                          r.category,
                          r.place.city,
                          r.place.name === r.name
                            ? r.place.address
                            : r.place.name,
                          !space &&
                            destinations(r),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                      <small className="block truncate">{history.length?'体验 '+history.length+' 次 · 最近 '+history[0].dateStr:'暂无相关记录'}</small>
                    </span>
                    <small style={{ color: r.again ? '#0d9488' : '#c77430' }}>
                      {r.again ? '值得再来' : '待体验'}
                    </small>
                  </button>
                )
              })}
              </div>}
            </>
          )}

    </fieldset></section></main>
  const body=<>
      <header>
        {page !== 'list' && !source ? (
          <button disabled={busy} onClick={back}>
            <ArrowLeft size={19} />
          </button>
        ) : (
          <Bookmark className="text-amber-500" fill="currentColor" size={21} />
        )}
        <strong className="grow">{title}</strong>
        <button aria-label="关闭" disabled={busy} onClick={()=>source?close():back()}><X size={19}/></button>
      </header>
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
        <fieldset disabled={busy} key={page}>
          {page === 'edit' && (
            <>

              <details className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3">
               <summary className="font-bold text-indigo-700 cursor-pointer">保存到 · {[!f.hidden&&'🏠 我的空间',destinations(f)].filter(Boolean).join('、')||'请选择'}</summary>
               <div className="flex gap-2 flex-wrap my-2">
                <button aria-pressed={!f.hidden} onClick={()=>update({hidden:!f.hidden})}>🏠 我的空间</button>
                {journal.spaces.map(s=><button key={s.id} aria-pressed={f.spaces.includes(s.id)} onClick={()=>{
                  const ids=f.spaces.includes(s.id)?f.spaces.filter(x=>x!==s.id):[...f.spaces,s.id]
                  update({spaces:ids,space:ids[0]||null})
                }}>{s.icon} {s.name}</button>)}
               </div>
               <small>所选共享空间全员可查看和编辑。取消所有原共享空间后将保留独立副本。</small>
              </details>
              <label>
                📝 收藏名称
                <input
                  maxLength={150}
                  value={f.name}
                  placeholder="想去的地方、想看的电影…"
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              {dup && (
                <small className="text-amber-700">
                  已收藏「{dup.name}」，仍可继续保存。
                </small>
              )}
              <strong>🏷️ 收藏类别</strong>
              <div className="flex flex-wrap gap-2">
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

              <strong>💫 体验状态</strong>
              <div className="flex gap-2 experience">
                {['🧡 待体验', '💚 值得再来'].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={f.again === !!i}
                    onClick={() => update({ again: !!i })}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {source &&
                [
                  ...(source.extra_data?.hotels || []),
                  ...(source.extra_data?.attractions || []),
                ].length > 0 && (
                  <div className="flex gap-2 flex-wrap">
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

              <strong>📍 添加地点 <small>（可选）</small></strong>
              <div>
                <Location
                  value={f.place}
                  change={(place) => update({place,name:f.name|| (place.poiId?place.name||"":"")})}
                />
              </div>
              <button
                className="primary"
                disabled={!f.name.trim() || (f.hidden && !f.spaces.length)}
                onClick={() => run('save', f)}
              >
                {saveLabel(!f.hidden,f.spaces.length)}
              </button>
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
              <div className="flex gap-2">
                <input
                  aria-label="图标"
                  style={{ width: 65 }}
                  maxLength={24}
                  value={cat.icon}
                  onChange={(e) => paint({ ...cat, icon: e.target.value })}
                />
                <input
                  aria-label="类别名称"
                  placeholder="类别名称"
                  maxLength={32}
                  disabled={old === '其他'}
                  value={cat.name}
                  onChange={(e) => paint({ ...cat, name: e.target.value })}
                />
                <input
                  aria-label="颜色"
                  type="color"
                  style={{ width: 70, height: 44 }}
                  value={cat.color}
                  onChange={(e) => paint({ ...cat, color: e.target.value })}
                />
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
          {page === 'detail' && (
            <>
              <h3 className="text-xl font-bold break-words">{f.name}</h3>
              <small>
                {f.category} · {f.again ? '值得再来' : '待体验'} ·{' '}
                {destinations(f)||'个人收藏'}
              </small>
              {f.place.name && (
                <p>
                  <MapPin size={16} className="inline" />{' '}
                  {[f.place.name, f.place.city, f.place.address]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  className="primary"
                  onClick={() => {
                    start(f)
                    close()
                    journal.open(new Date())
                  }}
                >
                  <Plus size={17} />
                  添加记录
                </button>
                <button onClick={() => go('edit')}>
                  <Pencil size={15} />
                  编辑
                </button>
              </div>
              <strong>
                <Search size={16} className="inline" /> 相关记录 ·{' '}
                {related.length}
              </strong>

              {!!related.length&&<small>首次 {related[related.length-1].dateStr} · 最近 {related[0].dateStr} {scores.length?' · 平均 ★ '+(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1):''}</small>}
              <details><summary className="cursor-pointer text-indigo-600">＋ 手动关联记录（仅自己可见）</summary>
              <input placeholder="搜索记录标题" value={linkText} onChange={e=>setLinkText(e.target.value)}/>
              {events.filter(r=>linked(f,r)||(!related.includes(r)&&norm(r.title).includes(norm(linkText)))).map(r=><button key={r.id} className="row" onClick={()=>run(linked(f,r)?'unlink':'link',{id:f.id,revision:f.revision,record:r.id.replace(/^shared:/,'')})}>{linked(f,r)?'取消关联':'＋'} {r.dateStr} {r.title}</button>)}
              </details>
              {related.map((r) => (
                <button
                  key={r.id}
                  className="row flex-col !items-start"
                  onClick={() => {
                    close()
                    journal.open(new Date(r.dateStr + 'T12:00:00'), {
                      record: r,
                      dateStr: r.dateStr,
                    })
                  }}
                >
                  <small>{r.dateStr}</small>
                  {r.title}
                  {(
                    r.participants || [
                      {
                        id: me,
                        name: '我',
                        score: r.extra_data?.rating || r.extra_data?.score,
                        thought:
                          r.reflection ||
                          r.extra_data?.thought ||
                          r.extra_data?.comment,
                      },
                    ]
                  ).map((p) =>
                    p.score || p.thought ? (
                      <small key={p.id} className="text-left bg-indigo-50 px-3 py-2 rounded-xl">
                        {'avatar' in p?String(p.avatar):'🌱'} {p.name} {p.score ? '★ ' + p.score : ''} {p.thought}
                      </small>
                    ) : null,
                  )}
                </button>
              ))}

              {!!mentions.length&&<strong>其他提及 · {mentions.length}</strong>}
              {mentions.map(r=><button className="row" key={r.id} onClick={()=>{close();journal.open(null,{record:r,dateStr:r.dateStr})}}>{r.dateStr} {r.title}</button>)}
              <button className="!text-rose-600" onClick={remove}>从我的所有空间删除</button>
            </>
          )}
        </fieldset>
      ) : (
        busy && <p className="p-6">正在打开收藏…</p>
      )}
    </>
  return <>{listing}{page!=='list'&&(
    <dialog
      className="alibi-shelf"
      aria-label={title}
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) back()
      }}
    >
      {body}
    </dialog>
  )}</>
}
