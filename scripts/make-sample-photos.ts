// Draws the sample slideshow photos in content/slideshow/ from SVG, so a fresh clone has a working slideshow
// without anyone's real photos. They are flat illustrations, made here, free to use under the project licence.
// Usage: npx tsx scripts/make-sample-photos.ts

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'content', 'slideshow')

/** A fixed seed, so running the script again draws the same pictures. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const sky = (id: string, stops: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops
    .map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`)
    .join('')}</linearGradient>`

const svg = (w: number, h: number, defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`

/** A ridge line across the picture from seeded bumps. */
function ridge(w: number, h: number, base: number, height: number, bumps: number, seed: number): string {
  const r = random(seed)
  const points = Array.from({ length: bumps + 1 }, (_, i) => `${(i * w) / bumps},${base - r() * height}`)
  return `M0,${h} L${points.join(' L')} L${w},${h} Z`
}

function sunsetSea(): string {
  const [w, h] = [1600, 1200]
  const waves = Array.from(
    { length: 14 },
    (_, i) =>
      `<rect x="${620 - i * 18}" y="${730 + i * 32}" width="${360 + i * 36}" height="6" rx="3" fill="#ffd27a" opacity="${0.75 - i * 0.045}"/>`,
  ).join('')
  return svg(
    w,
    h,
    sky('s', ['#3b2a6b', '#b8478a', '#f08a5d', '#ffd27a']) + sky('sea', ['#5b3a7a', '#1f2550']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="800" cy="700" r="150" fill="#fff1c1" opacity="0.95"/>` +
      `<rect y="700" width="${w}" height="500" fill="url(#sea)"/>${waves}`,
  )
}

function mountains(): string {
  const [w, h] = [1600, 1200]
  return svg(
    w,
    h,
    sky('s', ['#cfe3f5', '#f5d9c8']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="1180" cy="330" r="70" fill="#fff6e0"/>` +
      `<path d="${ridge(w, h, 620, 300, 6, 3)}" fill="#9db4d1"/>` +
      `<path d="${ridge(w, h, 780, 260, 8, 7)}" fill="#6f8db5"/>` +
      `<path d="${ridge(w, h, 940, 220, 10, 11)}" fill="#46628d"/>` +
      `<path d="${ridge(w, h, 1080, 120, 14, 13)}" fill="#2c3f61"/>`,
  )
}

function lakeForest(): string {
  const [w, h] = [1600, 1200]
  const r = random(21)
  const trees = Array.from({ length: 26 }, (_, i) => {
    const x = i * 64 + r() * 30
    const top = 520 - r() * 160
    return `<polygon points="${x},${top} ${x - 38},680 ${x + 38},680" fill="#1f4a3d"/>`
  }).join('')
  const mirrored = trees.replace(/fill="#1f4a3d"/g, 'fill="#2e6b5a" opacity="0.45"')
  return svg(
    w,
    h,
    sky('s', ['#8fd3cf', '#e9f4e4']) + sky('lake', ['#5fa8a8', '#2f6f73']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><rect y="680" width="${w}" height="520" fill="url(#lake)"/>` +
      `${trees}<g transform="translate(0 1360) scale(1 -1)">${mirrored}</g>`,
  )
}

function dunes(): string {
  const [w, h] = [1600, 1200]
  return svg(
    w,
    h,
    sky('s', ['#f6c79b', '#fbe6c8']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="420" cy="360" r="110" fill="#fff4dc"/>` +
      `<path d="M0,760 C300,620 600,700 900,640 C1200,580 1400,700 1600,660 L1600,1200 L0,1200 Z" fill="#e8a56b"/>` +
      `<path d="M0,900 C260,820 560,940 860,840 C1160,740 1360,880 1600,820 L1600,1200 L0,1200 Z" fill="#d08350"/>` +
      `<path d="M0,1040 C400,960 700,1080 1000,1000 C1260,930 1460,1020 1600,990 L1600,1200 L0,1200 Z" fill="#b5653a"/>`,
  )
}

function starryHills(): string {
  const [w, h] = [1200, 1600]
  const r = random(5)
  const stars = Array.from(
    { length: 160 },
    () => `<circle cx="${r() * w}" cy="${r() * 1000}" r="${1 + r() * 2.5}" fill="#fff" opacity="${0.4 + r() * 0.6}"/>`,
  ).join('')
  return svg(
    w,
    h,
    sky('s', ['#0c1433', '#27306b', '#6a5a9e']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/>${stars}<circle cx="860" cy="360" r="90" fill="#f4f1d9"/>` +
      `<path d="${ridge(w, h, 1180, 200, 5, 17)}" fill="#2a2a5a"/><path d="${ridge(w, h, 1360, 140, 7, 19)}" fill="#171a3d"/>`,
  )
}

function skyline(): string {
  const [w, h] = [1600, 1200]
  const r = random(42)
  let x = 0
  let body = ''
  while (x < w) {
    const bw = 70 + r() * 110
    const bh = 220 + r() * 480
    const top = 1000 - bh
    body += `<rect x="${x}" y="${top}" width="${bw}" height="${bh + 200}" fill="#1c1f3a"/>`
    for (let wy = top + 24; wy < 980; wy += 34)
      for (let wx = x + 12; wx < x + bw - 16; wx += 26)
        if (r() > 0.55) body += `<rect x="${wx}" y="${wy}" width="12" height="16" fill="#ffd98a" opacity="0.9"/>`
    x += bw + 6
  }
  return svg(
    w,
    h,
    sky('s', ['#2b2f6b', '#a2558f', '#f2a66b']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/>${body}<rect y="1000" width="${w}" height="200" fill="#12142a"/>`,
  )
}

function bridge(): string {
  const [w, h] = [1600, 1200]
  const cables = Array.from({ length: 15 }, (_, i) => {
    const x = 260 + i * 77
    const y = 420 + Math.pow((x - 800) / 540, 2) * 260
    return `<line x1="${x}" y1="${y}" x2="${x}" y2="760" stroke="#f7c873" stroke-width="3" opacity="0.8"/>`
  }).join('')
  const lights = Array.from(
    { length: 30 },
    (_, i) => `<circle cx="${30 + i * 53}" cy="760" r="5" fill="#ffe7a8"/>`,
  ).join('')
  return svg(
    w,
    h,
    sky('s', ['#0f1d3d', '#29447a', '#4f6fa6']) + sky('river', ['#1a2b52', '#0a1226']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><rect y="790" width="${w}" height="410" fill="url(#river)"/>` +
      `<rect x="240" y="300" width="40" height="500" fill="#0b1328"/><rect x="1320" y="300" width="40" height="500" fill="#0b1328"/>` +
      `<path d="M260,420 Q800,940 1340,420" stroke="#f7c873" stroke-width="6" fill="none"/>${cables}` +
      `<rect y="752" width="${w}" height="18" fill="#0b1328"/>${lights}`,
  )
}

function lighthouse(): string {
  const [w, h] = [1200, 1600]
  return svg(
    w,
    h,
    sky('s', ['#f7b267', '#f4845f', '#7b3f72']) + sky('sea', ['#4a2f63', '#1d1838']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="300" cy="980" r="120" fill="#ffe0a3" opacity="0.9"/>` +
      `<rect y="1060" width="${w}" height="540" fill="url(#sea)"/>` +
      `<path d="M560,1120 L640,1120 L626,560 L574,560 Z" fill="#2a1d3a"/><rect x="560" y="500" width="80" height="60" fill="#ffe8a8"/>` +
      `<polygon points="540,500 660,500 600,440" fill="#2a1d3a"/>` +
      `<polygon points="640,520 1200,380 1200,660" fill="#fff3c4" opacity="0.25"/>` +
      `<path d="M380,1160 C480,1100 760,1100 860,1160 L860,1200 L380,1200 Z" fill="#1d1430"/>`,
  )
}

function ferrisWheel(): string {
  const [w, h] = [1600, 1200]
  const spokes = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8
    const [x, y] = [800 + Math.cos(a) * 330, 520 + Math.sin(a) * 330]
    return `<line x1="800" y1="520" x2="${x}" y2="${y}" stroke="#2d1f45" stroke-width="5"/><circle cx="${x}" cy="${y}" r="18" fill="#ffcf7d"/>`
  }).join('')
  return svg(
    w,
    h,
    sky('s', ['#5a3d8c', '#d96c8a', '#ffc58a']),
    `<rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="800" cy="520" r="330" stroke="#2d1f45" stroke-width="10" fill="none"/>` +
      `${spokes}<polygon points="800,520 640,1000 680,1000 800,600 920,1000 960,1000" fill="#2d1f45"/>` +
      `<rect y="1000" width="${w}" height="200" fill="#241836"/>`,
  )
}

const ALBUMS: Record<string, Record<string, () => string>> = {
  '01-places': {
    '01-sunset-sea': sunsetSea,
    '02-mountains': mountains,
    '03-lake-forest': lakeForest,
  },
  '02-road-trip': {
    '04-starry-hills': starryHills,
    '05-dunes': dunes,
  },
  '03-city-lights': {
    '01-skyline': skyline,
    '02-bridge': bridge,
  },
  '04-date-nights': {
    '03-lighthouse': lighthouse,
    '04-ferris-wheel': ferrisWheel,
  },
}

for (const [album, pictures] of Object.entries(ALBUMS)) {
  const dir = path.join(OUT, album)
  await mkdir(dir, { recursive: true })
  for (const [name, draw] of Object.entries(pictures)) {
    const jpeg = await sharp(Buffer.from(draw())).jpeg({ quality: 84 }).toBuffer()
    const file = path.join(dir, `${name}.jpg`)
    await writeFile(file, jpeg)
    console.info(`${path.relative(ROOT, file)} (${Math.round(jpeg.length / 1024)} KB)`)
  }
}
