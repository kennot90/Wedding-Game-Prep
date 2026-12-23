// Checks that run inside a guest's page (passed to page.evaluate, so each function is self-contained).
// measureScreen returns { issues, warnings, metrics }: an issue is something a guest would see as broken.

/** Waits for web fonts and two frames, so the fit hooks have settled. Returns which fonts loaded. */
export async function settle() {
  await document.fonts.ready
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  return { nunito: [...document.fonts].some((f) => f.family.includes('Nunito') && f.status === 'loaded') }
}

/**
 * Everything on screen fits: no sideways scroll, no box whose content is taller or wider than the box,
 * and every line of visible text inside the window and inside every box that clips it.
 * `kind` is 'question' | 'reveal' | 'card'; `minPromptPx` is the smallest readable question type.
 */
export function measureScreen({ kind, minPromptPx }) {
  const W = window.innerWidth
  const H = window.innerHeight
  const issues = []
  const warnings = []
  const metrics = { window: `${W}x${H}` }
  /** What a guest must see without scrolling: their own standing, a prize, and every podium place revealed so far. */
  const KEY_CONTENT = [
    '.play-title',
    '.play-me',
    '.play-win',
    '.play-standing',
    '.play-practice__points',
    '.play-podium__place:not(.play-podium__place--hidden)',
    '.play-lobby__name',
    '.play-count',
    '.play-lang',
  ].join(', ')
  const short = (text) => JSON.stringify(text.trim().replace(/\s+/g, ' ').slice(0, 40))
  const name = (el) =>
    el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : el.tagName
  const px = (n) => Math.round(n)
  const inside = (r, box, tol = 1) =>
    r.left >= box.left - tol && r.right <= box.right + tol && r.top >= box.top - tol && r.bottom <= box.bottom + tol
  const view = { left: 0, top: 0, right: W, bottom: H }
  const visible = (el) =>
    el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length > 0
  /** A text node's line boxes. A glyph box can be taller than a tight line-height without being cut, so trim to it. */
  const lineRects = (node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const lh = parseFloat(getComputedStyle(node.parentElement).lineHeight)
    return [...range.getClientRects()]
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => {
        const trim = lh > 0 ? Math.max(0, (r.height - lh) / 2) : 0
        return { left: r.left, right: r.right, top: r.top + trim, bottom: r.bottom - trim, width: r.width }
      })
  }

  const doc = document.documentElement
  if (doc.scrollWidth > W + 1) issues.push(`(c) page scrolls sideways: ${doc.scrollWidth}px wide, window ${W}px`)

  // html, body and .screen clip at the window height, so "too tall" shows up as a box overflowing, not a scrollbar.
  // A card screen (.play__body) may scroll by design; that is a warning, and its key content must still be in view.
  for (const sel of ['.screen', '.round', '.clue', '.choices', '.map-area', '.action-bar', '.play__body']) {
    for (const el of document.querySelectorAll(sel)) {
      if (!visible(el)) continue
      if (el.scrollHeight > el.clientHeight + 1) {
        if (sel === '.play__body') warnings.push(`card scrolls (${el.scrollHeight}px in ${el.clientHeight}px)`)
        else issues.push(`(c) ${sel} content is taller than its box (${el.scrollHeight}px in ${el.clientHeight}px)`)
      }
      if (el.scrollWidth > el.clientWidth + 1)
        issues.push(`(c) ${sel} content is wider than its box (${el.scrollWidth}px in ${el.clientWidth}px)`)
      const r = el.getBoundingClientRect()
      if (!inside(r, view)) issues.push(`(c) ${sel} reaches outside the window (${px(r.top)}–${px(r.bottom)}px)`)
    }
  }
  // Fixed-height bars centre their content, so an over-tall result spills over the map instead of overflowing.
  for (const bar of document.querySelectorAll('.action-bar')) {
    const box = bar.getBoundingClientRect()
    for (const el of bar.querySelectorAll(':scope > *, .result'))
      if (visible(el) && !inside(el.getBoundingClientRect(), box))
        issues.push(`(c) ${name(el)} sticks out of the button bar under the answers or map`)
  }
  const body = document.querySelector('.play__body')
  for (const el of document.querySelectorAll(KEY_CONTENT)) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect()
    if (!inside(r, view) || (body && !inside(r, body.getBoundingClientRect())))
      issues.push(
        `(g) ${name(el)} ${short(el.textContent)} is below the fold (${px(r.top)}–${px(r.bottom)}px of ${H}px)`,
      )
  }

  // Every line of text: inside each ancestor that clips it (ellipsis and line-clamp count) and inside the window.
  const root = document.querySelector('.screen') ?? document.body
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const seen = new Set()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue
    const el = node.parentElement
    if (!el || el.closest('.map') || !visible(el)) continue
    let problem = null
    for (const r of lineRects(node)) {
      for (let a = el; a && a !== document.body && !problem; a = a.parentElement) {
        const style = getComputedStyle(a)
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
        if (inside(r, a.getBoundingClientRect())) continue
        // Text further down a card that scrolls is reachable: covered by the warning and the key-content check.
        if (a === body && /auto|scroll/.test(style.overflowY)) break
        problem = `cut off by ${name(a)}`
      }
      if (!problem && !inside(r, view) && !(body && body.contains(el)))
        problem = `outside the window (${px(r.left)},${px(r.top)}–${px(r.right)},${px(r.bottom)})`
      if (problem) break
    }
    if (!problem && getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1)
      problem = 'shortened with an ellipsis'
    const key = `${name(el)}:${problem}`
    if (problem && !seen.has(key)) {
      seen.add(key)
      issues.push(`(${kind === 'card' ? 'g' : 'c'}) text ${short(node.textContent)} in ${name(el)} is ${problem}`)
    }
  }

  if (kind === 'question' || kind === 'reveal') {
    const prompt = document.querySelector('.clue__prompt')
    if (!prompt) issues.push('(a) no question on screen')
    else {
      const size = parseFloat(getComputedStyle(prompt).fontSize)
      metrics.promptPx = Math.round(size * 10) / 10
      if (size < minPromptPx - 0.05) issues.push(`(a) question type is ${metrics.promptPx}px, under ${minPromptPx}px`)
      if (prompt.scrollHeight > prompt.clientHeight + 1)
        issues.push(`(a) question scrolls: needs ${prompt.scrollHeight}px, has ${prompt.clientHeight}px`)
      if (prompt.scrollWidth > prompt.clientWidth + 1) issues.push('(a) question is wider than its box')
    }
  }

  // Answer tiles: the letter, the answer text and any reveal tags all inside the tile, measured from the text
  // itself rather than trusting the fit hook.
  const tiles = [...document.querySelectorAll('.choice')]
  if (tiles.length) {
    metrics.tilePx = Math.min(...tiles.map((t) => parseFloat(getComputedStyle(t).fontSize)))
    metrics.tilePx = Math.round(metrics.tilePx * 10) / 10
    const grid = document.querySelector('.choices').getBoundingClientRect()
    for (const [i, tile] of tiles.entries()) {
      const box = tile.getBoundingClientRect()
      const letter = 'ABCD'[i]
      if (!inside(box, grid) || !inside(box, view)) issues.push(`(b) tile ${letter} is outside the answer area`)
      const parts = [...tile.querySelectorAll('*')].map((e) => e.getBoundingClientRect())
      const texts = []
      const tw = document.createTreeWalker(tile, NodeFilter.SHOW_TEXT)
      for (let n = tw.nextNode(); n; n = tw.nextNode()) texts.push(...lineRects(n))
      if ([...parts, ...texts].some((r) => r.width > 0 && !inside(r, box)))
        issues.push(`(b) tile ${letter} text spills out of its tile (${px(box.width)}x${px(box.height)}px)`)
      if (tile.scrollHeight > tile.clientHeight + 1 || tile.scrollWidth > tile.clientWidth + 1)
        issues.push(
          `(b) tile ${letter} content overflows (${tile.scrollWidth}x${tile.scrollHeight} in ${tile.clientWidth}x${tile.clientHeight})`,
        )
      if (box.height < 44) issues.push(`(b) tile ${letter} is only ${px(box.height)}px tall`)
    }
  }

  // The photo's zoom badge belongs on the photo; beside it, the thumbnail's box is wider than its picture.
  const photo = document.querySelector('.clue__photo img')
  const zoom = document.querySelector('.clue__zoom')
  if (photo && zoom && !inside(zoom.getBoundingClientRect(), photo.getBoundingClientRect()))
    issues.push('(c) the photo zoom badge sits outside the photo')

  const map = document.querySelector('.map-area')
  if (map) {
    const r = map.getBoundingClientRect()
    metrics.mapShare = Math.round((r.height / H) * 100)
    if (metrics.mapShare < 40) issues.push(`(d) map takes ${metrics.mapShare}% of the window height, under 40%`)
    if (document.querySelector('.map__error')) issues.push('(d) map shows "map unavailable"')
  }
  return { issues, warnings, metrics }
}

/** A control can be tapped: fully inside the window, not covered, and big enough for a thumb. */
export function tappable({ selector, label, minHeight }) {
  const el = document.querySelector(selector)
  if (!el) return `(d) no ${label} on screen`
  const r = el.getBoundingClientRect()
  if (r.top < -1 || r.left < -1 || r.bottom > window.innerHeight + 1 || r.right > window.innerWidth + 1)
    return `(d) ${label} reaches outside the window`
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  if (!hit || !(el === hit || el.contains(hit))) return `(d) ${label} is covered by ${hit?.className || hit?.tagName}`
  if (r.height < minHeight) return `(d) ${label} is only ${Math.round(r.height)}px tall`
  return null
}

/** Mean brightness 0–255 of a PNG screenshot, decoded in the page (no image library needed). */
export async function brightness(base64) {
  const img = new Image()
  img.src = `data:image/png;base64,${base64}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, img.width, img.height)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  return Math.round(sum / (data.length / 4))
}
