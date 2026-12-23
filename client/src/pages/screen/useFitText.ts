import { useLayoutEffect, type RefObject } from 'react'

const MIN_FIT = 0.5

/**
 * Shrinks text until nothing pokes out of `box`, by lowering the `--fit` CSS variable on it from 1
 * towards MIN_FIT. The stylesheet decides what --fit scales. The box needs a size of its own (from
 * the layout or a max-height), not one that grows with its content.
 * Refits when `key` changes, when the window resizes and once web fonts load (they move line breaks).
 */
export function useFitText(box: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const refit = () => fit(el)
    refit()
    let live = true
    void document.fonts.ready.then(() => live && refit())
    window.addEventListener('resize', refit)
    return () => {
      live = false
      window.removeEventListener('resize', refit)
    }
  }, [key])
}

function fit(box: HTMLElement) {
  box.style.setProperty('--fit', '1')
  if (!overflows(box)) return
  // Binary search for the largest scale that fits; `fits` ends as the best one found.
  let fits = MIN_FIT
  let tooBig = 1
  for (let i = 0; i < 7; i++) {
    const mid = (fits + tooBig) / 2
    box.style.setProperty('--fit', mid.toFixed(3))
    if (overflows(box)) tooBig = mid
    else fits = mid
  }
  box.style.setProperty('--fit', fits.toFixed(3))
}

/**
 * Every element must sit inside its parent's content box. Comparing rects, rather than scrollHeight,
 * also catches centred content spilling above a box and option text squeezed into its card's padding.
 */
function overflows(box: HTMLElement): boolean {
  for (const el of box.querySelectorAll('*')) {
    const parent = el.parentElement
    if (!(el instanceof HTMLElement) || !parent || getComputedStyle(el).position === 'absolute') continue
    const r = el.getBoundingClientRect()
    const p = contentRect(parent)
    if (r.top < p.top - 1 || r.bottom > p.bottom + 1 || r.left < p.left - 1 || r.right > p.right + 1) return true
  }
  return false
}

function contentRect(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const s = getComputedStyle(el)
  const px = (v: string) => parseFloat(v) || 0
  return {
    top: r.top + px(s.borderTopWidth) + px(s.paddingTop),
    bottom: r.bottom - px(s.borderBottomWidth) - px(s.paddingBottom),
    left: r.left + px(s.borderLeftWidth) + px(s.paddingLeft),
    right: r.right - px(s.borderRightWidth) - px(s.paddingRight),
  }
}
