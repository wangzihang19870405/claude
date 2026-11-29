// Generates PNG app icons (zero dependencies) from the same design as icon.svg.
// A "coin with a slot" mark on a teal gradient rounded square.
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(width, height, pixelAt) {
  const raw = Buffer.alloc((width * 3 + 1) * height) // no alpha channel, color type 2
  let o = 0
  for (let y = 0; y < height; y++) {
    raw[o++] = 0 // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelAt(x, y)
      raw[o++] = r; raw[o++] = g; raw[o++] = b
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: truecolor
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)

function design(size, { maskable }) {
  const half = size / 2
  const radius = size * (maskable ? 0.5 : 0.2188) // maskable: full bleed square
  const cx = half, cy = half
  const coinR = size * (maskable ? 0.21 : 0.25)
  const inset = (x, y, r) => {
    const dx = Math.max(Math.abs(x - cx) - (half - r), 0)
    const dy = Math.max(Math.abs(y - cy) - (half - r), 0)
    return dx * dx + dy * dy > r * r ? 0 : 1
  }
  return (x, y) => {
    const t = y / size
    // gradient #14b8a6 -> #0f766e
    let r = lerp(20, 15, t) | 0, g = lerp(184, 118, t) | 0, b = lerp(166, 110, t) | 0
    if (inset(x, y, radius)) {
      const d = Math.hypot(x - cx, y - cy)
      const edge = smooth(Math.min(Math.max((coinR - d) / 2 + 0.5, 0), 1))
      if (d <= coinR) {
        // white coin
        r = lerp(r, 255, edge); g = lerp(g, 255, edge); b = lerp(b, 255, edge)
        // horizontal slot
        const sx = Math.abs(x - cx) / (coinR * 0.47)
        const sy = Math.abs(y - cy) / (coinR * 0.13)
        if (sx * sx + sy * sy <= 1) { r = 15; g = 118; b = 110 }
      } else {
        const ring = Math.abs(d - coinR * 0.83) <= coinR * 0.05 ? 0.25 : 0
        r = lerp(r, 255, edge * 0); g = lerp(g, 255, ring); b = lerp(b, 255, ring)
        g = lerp(g, 118, edge * 0.25); b = lerp(b, 110, edge * 0.25)
      }
    }
    return [r, g, b]
  }
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
const out = (name, size, opts) =>
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), encodePng(size, size, design(size, opts)))

out('icon-192.png', 192, {})
out('icon-512.png', 512, {})
out('icon-maskable-512.png', 512, { maskable: true })
out('apple-touch-icon.png', 180, {})
console.log('icons generated')
