import { createGoogleRevealMap } from './googleScreenMap'
import { watchMaps } from './mapConfig'
import type { RevealMapArgs } from './revealOverlay'
import { createRevealMap } from './screenMap'

export function showRevealMap(host: HTMLElement, args: RevealMapArgs): () => void {
  let destroy = () => {}
  const stop = watchMaps(args.lang, (config) => {
    destroy()
    destroy = config.provider === 'osm' ? createRevealMap(host, args) : createGoogleRevealMap(host, args, config)
  })
  return () => {
    stop()
    destroy()
  }
}
