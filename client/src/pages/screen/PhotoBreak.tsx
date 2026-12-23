import { useEffect, useMemo, useState } from 'react'
import type { ScreenStage } from '../../../../shared/protocol'
import { useNow } from '../../live/socket'
import { Bi } from './Bi'
import { PhotoSlide } from './PhotoSlide'
import type { ScreenContent } from './useScreenContent'
import { breakSlide, slidesFrom, type Slide } from './welcomeScenes'
import './welcome.css'
import './photoBreak.css'

// A pause between rounds: the slideshow photos full screen, crossfading with a slow pan, while the emcee talks.

type BreakStage = Extract<ScreenStage, { name: 'break' }>
type At = { n: number; slide: Slide }

/**
 * Which photo is up follows the server clock (`offset`), not when this mounted, so a reloaded screen picks up
 * mid-break. Mount it keyed by the break, so a snapshot arriving mid-break never restarts the pan.
 */
export function PhotoBreak({ stage, offset, content }: { stage: BreakStage; offset: number; content: ScreenContent }) {
  const now = useNow(true, 500)
  const slides = useMemo(() => slidesFrom(content.albums ?? []), [content.albums])
  const at = breakSlide(slides, stage.nth, now + offset - stage.since, stage.slideMs)
  const [showing, setShowing] = useState<{ current: At; leaving: At | null } | null>(null)
  const turn = at ? `${at.n}:${at.slide.url}` : null

  useEffect(() => {
    if (!at) return
    setShowing((s) =>
      s && s.current.n === at.n && s.current.slide.url === at.slide.url
        ? s
        : { current: at, leaving: s?.current ?? null },
    )
    // `turn` names the photo, so the twice-a-second clock and new snapshots with the same photo change nothing.
  }, [turn])

  return (
    <div className="scr-welcome scr-break">
      {showing?.leaving && (
        <PhotoSlide key={showing.leaving.n} slide={showing.leaving.slide} state="is-leaving" onBroken={content.drop} />
      )}
      {showing && (
        <PhotoSlide key={showing.current.n} slide={showing.current.slide} state="is-active" onBroken={content.drop} />
      )}
      <Bi k="photoBreak" className="scr-break__caption" layout="inline" />
    </div>
  )
}
