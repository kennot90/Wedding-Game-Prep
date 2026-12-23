import { useLayoutEffect, type RefObject } from 'react'

// Phones come in every height, and Android's text-size setting makes type larger still. The question must
// always show in full without pushing the map or the answers off the screen, so its type shrinks until the
// text fits the room the layout gives it (a max-height in the stylesheet).

/** The smallest the question's type may shrink to, as a share of its normal size. */
export const MIN_PROMPT_FIT = 0.6

/**
 * The largest scale in [min, 1] at which `fits` holds, by halving the gap 7 times (within 0.4% of the
 * true value). `fits` must be true for smaller scales whenever it is true for a larger one.
 */
export function largestFit(fits: (scale: number) => boolean, min = MIN_PROMPT_FIT): number {
  if (fits(1)) return 1
  let good = min
  let bad = 1
  for (let i = 0; i < 7; i++) {
    const mid = (good + bad) / 2
    if (fits(mid)) good = mid
    else bad = mid
  }
  return good
}

/** Sets `--fit` on the element so its text fits its max-height; refits on resize, rotation and font load. */
export function useFitPrompt(el: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    const refit = () => {
      const fits = (scale: number) => {
        node.style.setProperty('--fit', scale.toFixed(3))
        return node.scrollHeight <= node.clientHeight + 1
      }
      node.style.setProperty('--fit', largestFit(fits).toFixed(3))
    }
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

/** Sets `--fit` on a grid of answer tiles so every tile's text fits inside its tile. */
export function useFitTiles(grid: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const node = grid.current
    if (!node) return
    const refit = () => {
      const fits = (scale: number) => {
        node.style.setProperty('--fit', scale.toFixed(3))
        return [...node.children].every(
          (tile) => tile.scrollHeight <= tile.clientHeight + 1 && tile.scrollWidth <= tile.clientWidth + 1,
        )
      }
      node.style.setProperty('--fit', largestFit(fits, 0.5).toFixed(3))
    }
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
