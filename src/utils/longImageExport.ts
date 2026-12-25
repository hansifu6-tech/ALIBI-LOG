export const EXPORT_WIDTH = 560

export const EXPORT_CARD_NORMALIZE_CSS = `
  html, body { font-size: 16px !important; -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; }
  body { margin: 0; background: #FDFCF9; color: #0f172a; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; }
  [class*="shadow-"] {
    box-shadow: 0 3px 12px rgba(51, 65, 85, 0.03) !important;
  }
  [class*="blur-["] {
    display: none !important;
  }
  .border-gray-100, .border-slate-100 {
    border-color: rgba(100, 116, 139, 0.14) !important;
  }
`

export function prependExportHeader(
  root: HTMLElement,
  title: string,
  subtitle: string,
  accent: string
) {
  const header = document.createElement('div')
  header.style.cssText = 'display:flex;flex-direction:column;gap:4px;padding:2px 2px 4px;'
  const h1 = document.createElement('h1')
  h1.textContent = title
  h1.style.cssText =
    'margin:0;font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-0.01em;'
  const p = document.createElement('p')
  p.textContent = subtitle
  p.style.cssText = `margin:0;font-size:12px;font-weight:700;color:${accent};`
  header.append(h1, p)
  root.prepend(header)
}

export function snapshotECharts(
  root: HTMLElement,
  charts: Array<{ selector: string; instance: any; alt: string }>
) {
  for (const { selector, instance, alt } of charts) {
    const container = root.querySelector<HTMLElement>(selector)
    if (!container || !instance?.getDataURL) continue
    const dataUrl = instance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: '#ffffff',
    })
    container.innerHTML = ''
    container.style.minHeight = '0'
    const img = document.createElement('img')
    img.src = dataUrl
    img.alt = alt
    img.style.cssText = 'width:100%;height:auto;display:block;'
    container.appendChild(img)
  }
}

export function collectDocumentStyles(): string {
  const chunks: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules
      if (!rules) continue
      for (const rule of Array.from(rules)) {
        chunks.push(rule.cssText)
      }
    } catch {
      // Ignore cross-origin stylesheets that cannot be read.
    }
  }
  return chunks.join('\n')
}

export async function rasterizeElementToPng({
  width = EXPORT_WIDTH,
  createPage,
}: {
  width?: number
  createPage: (doc: Document) => HTMLElement
}): Promise<Blob> {
  const frame = document.createElement('iframe')
  frame.style.cssText =
    'position:fixed;left:-10000px;top:0;width:' +
    width +
    'px;height:1px;border:0;pointer-events:none'
  frame.setAttribute('aria-hidden', 'true')
  document.body.append(frame)

  try {
    const doc = frame.contentDocument!
    doc.open()
    doc.write('<!doctype html><html><body></body></html>')
    doc.close()
    doc.documentElement.style.overflow = 'hidden'

    const page = createPage(doc)
    doc.body.append(page)

    await Promise.all(Array.from(doc.images, (img) => img.decode().catch(() => {})))
    await doc.fonts.ready

    const height = Math.ceil(page.getBoundingClientRect().height) + 8
    page.style.height = height + 'px'
    const scale = Math.min(2, 15000 / height, Math.sqrt(12000000 / (width * height)))
    if (scale < 1 || !height) throw Error('Image dimensions out of bounds')

    const xml = new XMLSerializer().serializeToString(page)
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      height +
      '"><foreignObject width="100%" height="100%">' +
      xml +
      '</foreignObject></svg>'

    const image = new Image()
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    await image.decode()

    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(width * scale)
    canvas.height = Math.ceil(height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    if (!ctx.getImageData(1, canvas.height - 3, 1, 1).data[3]) {
      throw Error('Empty rendered canvas')
    }

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('toBlob failed'))))
    )
  } finally {
    frame.remove()
  }
}
