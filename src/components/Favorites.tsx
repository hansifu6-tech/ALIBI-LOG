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
  matches,
  type Place,
  type Favorite,
  type Category,
} from './favoriteModel'
import './Favorites.css'

type Props = {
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
export function Favorites({
  children,
  ...props
}: Props & { children: (open: () => void) => ReactNode }) {
  const [source, show] = useState<EventRecord | null>()
  const [seed, setSeed] = useState<Favorite>()
  return (
    <FavoriteContext.Provider
      value={{ open: show, seed, consume: () => setSeed(undefined) }}
    >
      {children(() => show(null))}
      {source !== undefined && (
        <Shelf
          key={props.space?.id || 'personal'}
          {...props}
          source={source || undefined}
          close={() => show(undefined)}
          start={setSeed}
        />
      )}
    </FavoriteContext.Provider>
  )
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
    if (!key || value.poiId) return
    let alive = true
    const timer = setTimeout(() => {
      function search() {
        const map = (window as any).AMap
        if (!alive || !map) return
        map.plugin('AMap.PlaceSearch', () =>
          new map.PlaceSearch({ pageSize: 5 }).search(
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
                  city: p.cityname,
                  province: p.pname,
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
      <input
        placeholder="搜索地点或手动填写（可选）"
        value={value.name || ''}
        onChange={(e) => {
          set([])
          say('')
          change({ name: e.target.value })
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
  me,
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
    people: s ? s.members.map((m) => m.id) : [me],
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
  const group =
    journal.spaces.find((s) => s.id === f.space) ||
    (space?.id === f.space ? space : undefined)
  const categories = (id?: string | null) =>
    feed?.cats?.[id ? 's' + id : 'u' + me] || defaults
  const cats = categories(f.space)
  const choices = cats.some((c) => c.name === f.category)
    ? cats
    : [...cats, { name: f.category, color: '#64748b', icon: '✨' }]
  const rows = feed?.rows || []
  const visible = rows.filter((r) => (space ? r.space === space.id : !r.hidden))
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
      r.space === f.space &&
      ((norm(f.name) && norm(r.name) === norm(f.name)) ||
        (f.place.poiId && r.place.poiId === f.place.poiId)),
  )
  const related =
    page === 'detail'
      ? records
          .filter(
            (r): r is EventRecord => r.type === 'special' && matches(f, r),
          )
          .sort((a, b) => b.dateStr.localeCompare(a.dateStr))
      : []
  async function run(action: string, payload: object = {}) {
    lock(true)
    warn('')
    try {
      const { data, error } = await supabase.rpc('alibi_favorites', {
        action,
        payload,
      })
      if (error) {
        warn(
          error.code === 'PGRST202'
            ? '收藏尚未初始化，请在测试库执行 favorites.sql'
            : error.message,
        )
        return
      }
      set(data)
      if (action === 'categories') {
        update({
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
      space: f.space,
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
  return (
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
      <header>
        {page !== 'list' && !source ? (
          <button disabled={busy} onClick={back}>
            <ArrowLeft size={19} />
          </button>
        ) : (
          <Bookmark className="text-amber-500" fill="currentColor" size={21} />
        )}
        <strong className="grow">{title}</strong>
        {page === 'list' && (
          <button aria-label="刷新" disabled={busy} onClick={() => run('list')}>
            <RefreshCw size={16} />
          </button>
        )}
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <X size={19} />
        </button>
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
          {page === 'list' && (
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
              {!shown.length && (
                <p className="text-center text-slate-500 py-10">
                  {visible.length
                    ? '没有匹配的收藏'
                    : '还没有收藏，记下一个想去的地方吧'}
                </p>
              )}
              {shown.map((r) => {
                const c = categories(r.space).find((c) => c.name === r.category)
                return (
                  <button
                    key={r.id}
                    className="row"
                    onClick={() => {
                      put(r)
                      go('detail')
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
                            journal.spaces.find((s) => s.id === r.space)?.name,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                    <small style={{ color: r.again ? '#0d9488' : '#c77430' }}>
                      {r.again ? '值得再来' : '待体验'}
                    </small>
                  </button>
                )
              })}
            </>
          )}
          {page === 'edit' && (
            <>
              <label>
                名称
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
                  类别
                </button>
              </div>
              <div className="flex gap-2">
                {['待体验', '值得再来'].map((v, i) => (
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
              <div>
                <Location
                  value={f.place}
                  change={(place) => update({ place })}
                />
              </div>
              <select
                aria-label="收藏到"
                disabled={!!(f.id && f.space)}
                value={f.space || ''}
                onChange={(e) =>
                  update(
                    blank(journal.spaces.find((s) => s.id === e.target.value)),
                  )
                }
              >
                <option value="">🏠 仅自己</option>
                {journal.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </option>
                ))}
              </select>
              {group && (
                <div className="flex flex-wrap gap-2">
                  {group.members.map((m) => {
                    const checked = f.people.includes(m.id)
                    return (
                      <button
                        key={m.id}
                        disabled={
                          m.id === me ||
                          !!(
                            f.id &&
                            rows
                              .find((r) => r.id === f.id)
                              ?.people.includes(m.id)
                          )
                        }
                        aria-pressed={checked}
                        onClick={() =>
                          update({
                            people: checked
                              ? f.people.filter((id) => id !== m.id)
                              : [...f.people, m.id],
                          })
                        }
                      >
                        {m.avatar} {m.nickname}
                      </button>
                    )
                  })}
                  <small className="w-full">
                    所选成员都能查看和编辑这四项信息
                  </small>
                </div>
              )}
              <button
                className="primary"
                disabled={!f.name.trim() || (!!f.space && f.people.length < 2)}
                onClick={() => run('save', f)}
              >
                保存收藏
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
                {group?.name || '个人收藏'}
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
                      <small key={p.id} className="line-clamp-3">
                        {p.name} {p.score ? '★ ' + p.score : ''} {p.thought}
                      </small>
                    ) : null,
                  )}
                </button>
              ))}
              {f.space ? (
                <>
                  <button onClick={() => run('hide', f)}>
                    {f.hidden ? '添加到我的收藏' : '从我的收藏隐藏'}
                  </button>
                  <button
                    onClick={() => {
                      put({
                        ...f,
                        ...blank(),
                        id: undefined,
                        revision: undefined,
                      })
                      go('edit')
                    }}
                  >
                    另存为个人收藏
                  </button>
                  <button
                    className="!text-rose-600"
                    onClick={() => run('leave', f)}
                  >
                    退出共同收藏
                  </button>
                </>
              ) : (
                <button
                  className="!text-rose-600"
                  onClick={() => run('delete', f)}
                >
                  取消收藏
                </button>
              )}
            </>
          )}
        </fieldset>
      ) : (
        busy && <p className="p-6">正在打开收藏…</p>
      )}
    </dialog>
  )
}
