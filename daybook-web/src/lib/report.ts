import type { Category } from '../types'
import { formatAmount } from './money'

export interface ReportCardData {
  monthLabel: string
  totalCents: number
  currency: string
  lang: string
  daysWithEntries: number
  entryCount: number
  topCats: { cat: Category; cents: number; pct: number }[]
}

/** PRD FR-6.5: shareable monthly report card, drawn on a canvas (web equivalent of the native share image). */
export async function renderReportCard(data: ReportCardData): Promise<Blob> {
  const W = 750
  const H = 1000
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#0d9488')
  bg.addColorStop(1, '#115e59')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // soft decorative circles
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.beginPath()
  ctx.arc(W - 90, 130, 170, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(60, H - 120, 220, 0, Math.PI * 2)
  ctx.fill()

  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.font = '600 26px system-ui, -apple-system, sans-serif'
  ctx.fillText('🪙 Daybook', 56, 88)

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 44px system-ui, -apple-system, sans-serif'
  ctx.fillText(data.monthLabel, 56, 170)

  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = '400 24px system-ui, -apple-system, sans-serif'
  const daysLine =
    data.lang === 'zh-CN'
      ? `${data.entryCount} 笔 · ${data.daysWithEntries} 天有记录`
      : `${data.entryCount} entries · ${data.daysWithEntries} active days`
  ctx.fillText(daysLine, 56, 212)

  // total
  const total = formatAmount(data.totalCents, data.currency, data.lang)
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 96px system-ui, -apple-system, sans-serif'
  ctx.fillText(total, 54, 330)

  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = '500 26px system-ui, -apple-system, sans-serif'
  ctx.fillText(data.lang === 'zh-CN' ? '本月支出' : 'Total spent', 56, 380)

  // top categories
  const cats = data.topCats.slice(0, 5)
  let y = 470
  const label = data.lang === 'zh-CN' ? '花哪儿了' : 'Where it went'
  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = '600 26px system-ui, -apple-system, sans-serif'
  ctx.fillText(label, 56, y - 36)

  for (const { cat, cents, pct } of cats) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    roundRect(ctx, 56, y, W - 112, 64, 16)
    ctx.fill()

    // fill proportional to pct
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    roundRect(ctx, 56, y, Math.max(64, (W - 112) * pct), 64, 16)
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.font = '600 28px system-ui, -apple-system, sans-serif'
    ctx.fillText(`${cat.icon} ${cat.name}`, 76, y + 41)

    const amt = formatAmount(cents, data.currency, data.lang)
    ctx.font = '700 28px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(amt, W - 76, y + 41)
    ctx.textAlign = 'left'
    y += 84
  }

  // footer
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = '400 22px system-ui, -apple-system, sans-serif'
  ctx.fillText(data.lang === 'zh-CN' ? '本地优先 · 数据只在你手里' : 'Local-first · your data stays yours', 56, H - 56)

  return new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** try native share (with the image) on mobile, fall back to a plain download.
 * Desktop and automated contexts expose navigator.share without a real share
 * sheet — the call can hang forever, so we only attempt it on mobile UAs
 * outside automation (navigator.webdriver). */
export async function shareOrDownload(blob: Blob, filename: string, shareText: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const canTryShare =
    !navigator.webdriver && /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) && !!nav.share
  if (canTryShare && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: shareText })
      return 'shared'
    } catch {
      /* user cancelled or share failed — fall through to download */
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'downloaded'
}
