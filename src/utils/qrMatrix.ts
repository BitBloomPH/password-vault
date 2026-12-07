import qrcode from 'qrcode-generator'

/**
 * The QR code for `text` as rows of dark (true) / light (false) modules, with no quiet zone.
 * Medium error correction tolerates some smudging on a printed page. Runs offline.
 */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M') // 0 = smallest version that fits
  qr.addData(text, 'Byte')
  qr.make()
  const size = qr.getModuleCount()
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)))
}

/** An SVG path drawing each dark module as a 1×1 square, for a viewBox of the matrix size. */
export function qrSvgPath(matrix: boolean[][]): string {
  const squares: string[] = []
  matrix.forEach((row, y) => row.forEach((dark, x) => dark && squares.push(`M${x} ${y}h1v1h-1z`)))
  return squares.join(' ')
}
