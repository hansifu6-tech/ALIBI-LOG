import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { Stamp } from 'lucide-react'
import './paper.css'

const motifs = {quill:'羽毛笔', wheat:'麦穗', theater:'剧场面具', compass:'指南针', laurel:'月桂'}
type Motif = keyof typeof motifs
type StampKind = Motif | 'auto' | 'none'
const positions = {bottom:'右下', middle:'右侧居中', top:'右上', left:'左下'} as const
type StampPosition = keyof typeof positions
export type StampChoice = StampKind | `${StampKind}:${StampPosition}`
const choices: Record<StampKind, string> = {auto:'自动匹配', ...motifs, none:'不盖章'}
const PaperContext = createContext({
  enabled: false,
  toggle: () => {},
  get: (_key: string): StampChoice => 'auto',
  set: (_key: string, _value: StampChoice) => {},
})

function read<T,>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback }
  catch { return fallback }
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Keep the in-memory preference. */ }
}

export function PaperProvider({ user, space, children }: { user: string; space?: string; children: ReactNode }) {
  const skinKey = 'alibi.skin.v1.' + user
  const scope = 'alibi.stamps.v1.' + user + '.' + (space ?? 'personal')
  const [enabled, setEnabled] = useState(() => read<boolean>(skinKey, false) === true)
  const [overrides, setOverrides] = useState<Record<string, StampChoice>>(() => read(scope, {}))
  return <PaperContext.Provider value={{
    enabled,
    toggle: () => { write(skinKey, !enabled); setEnabled(!enabled) },
    get: key => overrides[key] ?? 'auto',
    set: (key, value) => {
      const next = {...read<Record<string, StampChoice>>(scope, {}), ...overrides, [key]:value}
      write(scope, next)
      setOverrides(next)
    },
  }}>{children}</PaperContext.Provider>
}

export const usePaper = () => useContext(PaperContext)
export const recordStampKey = (id: string) => 'record:' + id

export function PaperToggle() {
  const { enabled, toggle } = usePaper()
  return <button type="button" aria-pressed={enabled} onClick={toggle}>
    <Stamp size={18}/> 不在场证明 · {enabled ? '已开启' : '已关闭'}
  </button>
}

function resolveMotif(type?: string): Motif {
  switch (type) {
    case 'food': case '美食模式': return 'wheat'
    case 'theater': case '演出模式': return 'theater'
    case 'travel': case '旅行模式': return 'compass'
    case 'habit': return 'laurel'
    default: return 'quill'
  }
}

export function PaperMark({ preference, type, surface }: {
  preference?: string; type?: string; surface: 'day' | 'record' | 'table' | 'event'
}) {
  const { enabled, get } = usePaper()
  const choice = preference ? get(preference) : 'auto'
  const [kind, position = 'bottom'] = choice.split(':')
  if (!enabled || kind === 'none') return null
  const motif = Object.hasOwn(motifs, kind) ? kind : resolveMotif(type)
  return <span aria-hidden="true" className={'paper-ink paper-ink-' + surface} data-position={position}>
    <img alt="" draggable={false} src={import.meta.env.BASE_URL + 'skins/alibi/' + motif + '.webp'}/>
  </span>
}

export function StampSelect({ value, onChange }: { value: StampChoice; onChange: (value: StampChoice) => void }) {
  const [kind, position = 'bottom'] = value.split(':') as [StampKind, StampPosition?]
  return <div className="paper-choice">
    <label>图案 <select className="paper-select" value={kind}
      onChange={e=>onChange(`${e.target.value as StampKind}:${position}`)}>
      {Object.entries(choices).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    <label>位置 <select className="paper-select" value={position} disabled={kind==='none'}
      onChange={e=>onChange(`${kind}:${e.target.value as StampPosition}`)}>
      {Object.entries(positions).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
  </div>
}

export function DayStamp({ date, type, hasContent }: { date: string; type?: string; hasContent: boolean }) {
  const { enabled, get, set } = usePaper()
  const dialog = useRef<HTMLDialogElement>(null)
  if (!enabled) return null
  const key = 'day:' + date
  const choice = get(key)
  return <>
    {(hasContent || choice !== 'auto') && <PaperMark preference={key} type={type} surface="day"/>}
    <button type="button" className="paper-day-button" aria-label={date + ' 选章'} aria-haspopup="dialog"
      onClick={e=>{e.stopPropagation();dialog.current?.showModal()}}>
      <Stamp size={14} aria-hidden="true"/>
    </button>
    <dialog ref={dialog} className="paper-picker" aria-label={date + ' 选章'}
      onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
      <h2>{date} · 月历压印</h2>
      <StampSelect value={choice} onChange={value=>set(key,value)}/>
      <button type="button" onClick={()=>dialog.current?.close()}>完成</button>
    </dialog>
  </>
}
