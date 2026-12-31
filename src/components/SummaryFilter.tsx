import { useEffect, useRef } from 'react'
import { Filter, LoaderCircle, Share2, X } from 'lucide-react'
import './MemoryExport.css'

export function SummaryFilter({ open, toggle }: { open: boolean; toggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className="summary-filter flex items-center gap-2 px-5 py-2 rounded-lg text-base font-bold transition-all shadow-sm hover:shadow-md border"
      style={
        open
          ? {
              backgroundColor: 'var(--space, #2563eb)',
              borderColor: 'var(--space, #2563eb)',
              color: '#ffffff',
            }
          : {
              backgroundColor: '#ffffff',
              borderColor: 'color-mix(in srgb, var(--space, #2563eb) 24%, transparent)',
              color: 'var(--space, #2563eb)',
            }
      }
    >
      <Filter size={20} />
      <span>筛选记录</span>
    </button>
  )
}

export function SummaryExportButton({
  busy,
  disabled,
  onClick,
}: {
  busy: boolean
  disabled?: boolean
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      className="summary-filter flex items-center gap-2 px-4 py-2 text-white rounded-xl transition-all active:scale-95 disabled:opacity-50"
      style={{
        background:
          'linear-gradient(135deg, var(--space, #2563eb), color-mix(in srgb, var(--space, #2563eb) 80%, #1e1b4b))',
        boxShadow: '0 6px 16px color-mix(in srgb, var(--space, #2563eb) 26%, transparent)',
      }}
      aria-label="导出海报"
      title="导出海报"
      disabled={busy || disabled}
      onClick={onClick}
    >
      {busy ? <LoaderCircle size={18} className="animate-spin" /> : <Share2 size={18} />}
      <span className="text-sm font-bold">{busy ? '生成中…' : '导出海报'}</span>
    </button>
  )
}

export function SummaryPreviewDialog({
  result,
  filename,
  alt,
  accent,
  onClose,
}: {
  result?: { url: string; note: string }
  filename: string
  alt: string
  accent?: string
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!result) return
    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal()
    }
    return () => {
      if (result.url) URL.revokeObjectURL(result.url)
    }
  }, [result])

  if (!result) return null

  return (
    <dialog
      ref={dialogRef}
      className="memory-output"
      style={accent ? { ['--memory-ink' as string]: accent } : undefined}
      onClose={onClose}
      aria-label="长图预览"
    >
      <div>
        <strong>长图预览</strong>
        {result.url && (
          <a href={result.url} download={filename}>
            保存长图
          </a>
        )}
        <button type="button" aria-label="关闭" onClick={() => dialogRef.current?.close()}>
          <X size={18} />
        </button>
      </div>
      <p>{result.note}</p>
      {result.url && (
        <section>
          <img
            src={result.url}
            alt={alt}
            onClick={(e) => e.currentTarget.classList.toggle('zoom')}
          />
        </section>
      )}
    </dialog>
  )
}
