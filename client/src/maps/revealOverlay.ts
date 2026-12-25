import type { Lang, LatLng } from '../../../shared/quiz'
import { layoutReveal, type Point, type Rect, type RevealLayout } from '../pages/screen/revealLayout'
import { pinElement } from './osm'
import { fitCamera, scaleBar, type Edges } from './revealCamera'
import { unwrapNear } from './provider'

// The big screen's reveal, drawn the same way on Google Maps and on MapLibre. Each map library only
// supplies a RevealEngine; the markers, the badge and card layout, the scale bar and the timing live here.
//
// Timing: a close-up on the answer and the closest guesses, then an ease out to everyone, so an
// 11 km miss reads as 11 km. Every guest's dot drops in as the view widens.

export interface RevealMapPin {
  guess: LatLng
  /** 1-based rank for a numbered top guess, null for a plain dot. */
  rank: number | null
}

export interface RevealMapArgs {
  lang: Lang
  answer: LatLng
  answerTitle: string
  answerLines: [string, string]
  /** Every pin, closest first. */
  pins: RevealMapPin[]
  /** The answer and the closest guesses: the opening close-up. */
  close: LatLng[]
  /** Everything worth showing (from `fitPoints`): the view it eases out to. */
  wide: LatLng[]
  /** Pixels per design pixel (the page is designed at 1920×1080). */
  unit: number
  /** Screen pixels, from each edge of the map, covered by overlay cards (plus a margin). */
  covered: Edges
}

export interface RevealEngine {
  size(): { w: number; h: number }
  /** Container pixels. */
  project(p: LatLng): Point
  metresPerPixel(): number
  /** Moves the camera to fit the points inside the padding over `ms` (0 jumps), resolving once it is there. */
  fit(points: LatLng[], padding: Edges, ms: number): Promise<void>
  /** Resolves once the current view has drawn (or has had long enough to), so pins drop onto a finished map. */
  drawn(): Promise<void>
  /** `z` orders overlapping markers: higher is on top. */
  addMarker(el: HTMLElement, at: LatLng, anchor: 'center' | 'bottom', z: number): void
  onMove(listener: () => void): void
}

/** The closest zoom either map may use, at Google's 256 px tiles (MapLibre's 14 at 512 px). */
export const MAX_ZOOM_256 = 15
const WIDE_AT_S = 3.2
const WIDE_EASE_MS = 1800
// A wide view less than this many zoom levels out from the close-up is not worth the move.
const MIN_ZOOM_OUT = 0.4
const DOT_COLORS = ['#e59bb0', '#ab97dc', '#86b4dd', '#e6bf5c', '#eea57f']
const ANSWER_PIN_SCALE = 1.9
// Design pixels. BADGE_SIZE matches .scr-mk--top in markers.css.
const BADGE_SIZE = 56
const CARD_GAP = 20
const SCALE_BAR_MAX = 300
const SCALE_BAR_SPACE = 90

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (window.clearTimeout(timer), reject(signal.reason)), { once: true })
  })

/**
 * Runs the whole reveal, with the scale bar in `layer` (an element over the map). Rejects with the abort
 * reason if `signal` aborts part way.
 */
export async function playReveal(
  engine: RevealEngine,
  args: RevealMapArgs,
  layer: HTMLElement,
  signal: AbortSignal,
): Promise<void> {
  const { answer, pins, unit } = args
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const covered = { ...args.covered, bottom: args.covered.bottom + SCALE_BAR_SPACE * unit }
  // Fit points are pin tips and badge centres, so leave room for what is drawn around them:
  // the answer pin stands a full pin height above its tip, a badge reaches half its size out.
  const pinW = 28 * ANSWER_PIN_SCALE * unit
  const pinH = 40 * ANSWER_PIN_SCALE * unit
  const halfBadge = (BADGE_SIZE / 2) * unit
  const padding: Edges = {
    top: covered.top + pinH,
    right: covered.right + halfBadge,
    bottom: covered.bottom + halfBadge,
    left: covered.left + halfBadge,
  }
  const size = engine.size()
  const zoomOut =
    fitCamera(args.close, size, padding, MAX_ZOOM_256, 256).zoom -
    fitCamera(args.wide, size, padding, MAX_ZOOM_256, 256).zoom
  const widens = zoomOut > MIN_ZOOM_OUT

  await engine.fit(args.close, padding, 0)
  await engine.drawn()
  signal.throwIfAborted()

  const scale = scaleBarElement(unit)
  layer.append(scale.el)
  const showScale = () => scale.update(engine.metresPerPixel())
  engine.onMove(showScale)
  showScale()

  const times = dropTimes(pins, widens)
  const dropAt = (el: HTMLElement, seconds: number) => {
    const timer = window.setTimeout(() => el.classList.add('scr-go'), seconds * 1000)
    signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
  }
  const answerMarker = answerElement(args, pinW, pinH)
  engine.addMarker(answerMarker.root, answer, 'bottom', 30)
  dropAt(answerMarker.root, times.answer)
  const badges: Badge[] = []
  pins.forEach((pin, i) => {
    const marker = pinMarker(pin, i)
    dropAt(marker.root, times.pins[i]!)
    if (marker.badge) badges.push({ guess: unwrapNear(pin.guess, answer), el: marker.badge })
    engine.addMarker(marker.root, unwrapNear(pin.guess, answer), 'center', pin.rank === null ? 1 : 10 - pin.rank)
  })

  const clear: Rect = {
    x: covered.left,
    y: covered.top,
    w: size.w - covered.left - covered.right,
    h: size.h - covered.top - covered.bottom,
  }
  // Measured on a copy in our own layer: Google adds marker content to the page only later.
  const probe = answerMarker.card.cloneNode(true)
  if (!(probe instanceof HTMLElement)) throw new Error('card copy is not an element')
  layer.append(probe)
  const cardSize = { w: probe.offsetWidth, h: probe.offsetHeight }
  probe.remove()
  const gap = CARD_GAP * unit
  const plan = (badgeArea: Rect): RevealLayout => {
    const tip = engine.project(answer)
    return layoutReveal({
      pin: { x: tip.x - pinW / 2, y: tip.y - pinH, w: pinW, h: pinH },
      spots: badges.map((b) => engine.project(b.guess)),
      badgeSize: BADGE_SIZE * unit,
      badgeArea,
      card: cardSize,
      cardArea: clear,
      gap,
    })
  }
  /** Lays out badges and the card for the current view, refitting with a card-only strip if pins crowd it out. */
  const arrange = async (points: LatLng[], refitMs: number) => {
    let layout = plan(clear)
    if (!layout.card) {
      const strip = cardSize.h + gap
      await engine.fit(points, { ...padding, bottom: padding.bottom + strip }, refitMs)
      signal.throwIfAborted()
      layout = plan({ ...clear, h: clear.h - strip })
    }
    badges.forEach((b, i) => placeBadge(b.el, engine.project(b.guess), layout.badges[i] ?? engine.project(b.guess)))
    if (layout.card) {
      // The card is positioned relative to the answer marker's top-left corner.
      const tip = engine.project(answer)
      answerMarker.card.style.left = `${layout.card.x - (tip.x - pinW / 2)}px`
      answerMarker.card.style.top = `${layout.card.y - (tip.y - pinH)}px`
    }
  }

  await arrange(args.close, 0)
  if (!widens) return
  await sleep(WIDE_AT_S * 1000, signal)
  await engine.fit(args.wide, padding, reduced ? 0 : WIDE_EASE_MS)
  signal.throwIfAborted()
  answerMarker.root.classList.add('scr-answer--moved')
  await arrange(args.wide, reduced ? 0 : 400)
}

interface Badge {
  guess: LatLng
  el: HTMLElement
}

/** Seconds after the map appears when each pin drops, and the answer. */
function dropTimes(pins: RevealMapPin[], widens: boolean): { pins: number[]; answer: number } {
  const n = pins.length
  if (!widens) {
    // Far pins land first and the closest last, then the answer, so the room's eyes end on the answer.
    const spread = Math.min(0.6 + n * 0.025, 2.2)
    return {
      pins: pins.map((_, i) => 0.3 + (n <= 1 ? 0 : ((n - 1 - i) / (n - 1)) * spread)),
      answer: 0.6 + spread,
    }
  }
  // The close-up shows the numbered guesses, third first, then the answer. The rest rain in, nearest
  // first, as the view widens.
  const others = pins.filter((p) => p.rank === null).length
  let k = 0
  return {
    pins: pins.map((p) =>
      p.rank !== null ? 0.3 + (3 - p.rank) * 0.3 : WIDE_AT_S + 0.2 + (others <= 1 ? 0 : (k++ / (others - 1)) * 1.4),
    ),
    answer: 1.3,
  }
}

function pinMarker(pin: RevealMapPin, i: number): { root: HTMLElement; badge: HTMLElement | null } {
  const root = document.createElement('div')
  root.className = pin.rank === null ? 'scr-mk' : 'scr-mk scr-mk--top'
  root.style.setProperty('--c', DOT_COLORS[i % DOT_COLORS.length]!)
  const drop = document.createElement('div')
  drop.className = 'scr-mk__drop'
  const dot = document.createElement('div')
  dot.className = 'scr-dot'
  if (pin.rank !== null) {
    dot.textContent = String(pin.rank)
    const line = document.createElement('div')
    line.className = 'scr-mk__leader'
    const truth = document.createElement('div')
    truth.className = 'scr-mk__spot'
    drop.append(line, truth)
  }
  drop.append(dot)
  root.append(drop)
  return { root, badge: pin.rank === null ? null : drop }
}

/** A badge moved off its guess gets a line back to a small dot on the true spot. */
function placeBadge(drop: HTMLElement, spot: Point, badge: Point) {
  const dx = badge.x - spot.x
  const dy = badge.y - spot.y
  const length = Math.hypot(dx, dy)
  drop.classList.toggle('scr-mk--nudged', length >= 1)
  drop.style.setProperty('--bx', `${dx}px`)
  drop.style.setProperty('--by', `${dy}px`)
  drop.style.setProperty('--len', `${length}px`)
  drop.style.setProperty('--angle', `${Math.atan2(dy, dx)}rad`)
}

function answerElement(args: RevealMapArgs, pinW: number, pinH: number) {
  const root = document.createElement('div')
  root.className = 'scr-answer'
  root.style.width = `${pinW}px`
  root.style.height = `${pinH}px`
  const scaler = document.createElement('div')
  scaler.className = 'scr-answer__pin'
  scaler.style.transform = `scale(${ANSWER_PIN_SCALE * args.unit})`
  scaler.append(pinElement('answer'))
  const card = answerCard(args.answerTitle, args.answerLines)
  root.append(scaler, card)
  return { root, card }
}

function answerCard(title: string, [first, second]: [string, string]): HTMLElement {
  const card = document.createElement('div')
  card.className = 'scr-tag'
  const inner = document.createElement('div')
  inner.className = 'scr-tag__card'
  for (const [className, text] of [
    ['scr-tag__kicker', title],
    ['scr-tag__title', first],
    ['scr-tag__detail', second],
  ] as const) {
    if (className === 'scr-tag__detail' && second === first) continue
    const line = document.createElement('div')
    line.className = className
    line.textContent = text
    inner.append(line)
  }
  card.append(inner)
  return card
}

/** A big, plain scale bar in the bottom-left corner. The libraries' own are too small to read across a hall. */
function scaleBarElement(unit: number) {
  const el = document.createElement('div')
  el.className = 'scr-scale'
  const label = document.createElement('div')
  label.className = 'scr-scale__label'
  const bar = document.createElement('div')
  bar.className = 'scr-scale__bar'
  el.append(label, bar)
  return {
    el,
    update(metresPerPx: number) {
      if (!Number.isFinite(metresPerPx) || metresPerPx <= 0) return
      const { px, label: text } = scaleBar(metresPerPx, SCALE_BAR_MAX * unit)
      bar.style.width = `${px}px`
      label.textContent = text
    },
  }
}
