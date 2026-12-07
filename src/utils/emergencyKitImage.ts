import type { EmergencyKit } from './emergencyKit'

const WIDTH = 1080
const MARGIN = 80
const TEXT_WIDTH = WIDTH - 2 * MARGIN
const QR_SIZE = 480
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'

/** Splits `text` into lines that fit `maxWidth` with the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Draws the emergency kit as a PNG (white page, key, QR code, instructions) for the share
 * sheet. Browser only. The image holds the recovery key: it is handed straight to the user.
 */
export async function renderEmergencyKitPng(kit: EmergencyKit, qr: boolean[][]): Promise<Blob> {
  // Measure first on a scratch canvas so the page height fits the wrapped text.
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `36px ${MONO}`
  const keyLines = wrap(measure, kit.groupedKey, TEXT_WIDTH)
  measure.font = `30px ${SANS}`
  const steps = kit.instructions.map((step) => wrap(measure, step, TEXT_WIDTH - 50))
  const stepsHeight = steps.reduce((sum, lines) => sum + lines.length * 42 + 24, 0)
  const height = 300 + keyLines.length * 52 + 60 + QR_SIZE + 80 + stepsHeight + MARGIN

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#0f172a'
  ctx.textBaseline = 'top'

  let y = MARGIN
  ctx.font = `bold 52px ${SANS}`
  ctx.fillText('Local Vault · Emergency kit', MARGIN, y)
  y += 76
  ctx.font = `28px ${SANS}`
  ctx.fillStyle = '#475569'
  ctx.fillText(`Made on ${kit.madeOn}`, MARGIN, y)
  y += 74

  ctx.fillStyle = '#0f172a'
  ctx.font = `bold 30px ${SANS}`
  ctx.fillText('Recovery key', MARGIN, y)
  y += 50
  ctx.font = `36px ${MONO}`
  for (const line of keyLines) {
    ctx.fillText(line, MARGIN, y)
    y += 52
  }
  y += 40

  // QR code, centred, with each module drawn as a filled square.
  const cell = Math.floor(QR_SIZE / qr.length)
  const qrLeft = Math.floor((WIDTH - cell * qr.length) / 2)
  qr.forEach((row, r) =>
    row.forEach((dark, c) => dark && ctx.fillRect(qrLeft + c * cell, y + r * cell, cell, cell)),
  )
  y += QR_SIZE + 60

  ctx.font = `30px ${SANS}`
  kit.instructions.forEach((_, i) => {
    ctx.font = `bold 30px ${SANS}`
    ctx.fillText(`${i + 1}.`, MARGIN, y)
    ctx.font = `30px ${SANS}`
    for (const line of steps[i]) {
      ctx.fillText(line, MARGIN + 50, y)
      y += 42
    }
    y += 24
  })

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Unable to create the image.'))), 'image/png'),
  )
}
