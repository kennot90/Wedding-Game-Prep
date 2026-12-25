import { useEffect, useReducer } from 'react'

export type SeatingView = 'seating' | 'room'
type HostView = 'host' | 'quiz' | 'slideshow' | 'photos' | SeatingView
type Preview = 'guest' | 'screen' | 'seat'
type Navigation = {
  view: 'host' | Preview
  host: HostView
  seating: SeatingView
}

const initial: Navigation = { view: 'host', host: 'host', seating: 'seating' }

// Remember the host's last workspace while previewing another role in the same tab.
function readHash(previous: Navigation, hash: string): Navigation {
  switch (hash) {
    case '#guest':
      return { ...previous, view: 'guest' }
    case '#screen':
      return { ...previous, view: 'screen' }
    case '#seat':
      return { ...previous, view: 'seat' }
    case '#quiz':
    case '#browser-quiz':
      return { ...previous, view: 'host', host: 'quiz' }
    case '#photos':
      return { ...previous, view: 'host', host: 'photos' }
    case '#slideshow':
      return { ...previous, view: 'host', host: 'slideshow' }
    case '#seating':
      return { view: 'host', host: 'seating', seating: 'seating' }
    case '#room':
      return { view: 'host', host: 'room', seating: 'room' }
    case '#guide':
    case '#setup':
    case '#phones':
      return previous
    default:
      return { ...previous, view: 'host', host: 'host' }
  }
}

export function useNavigation() {
  const [navigation, updateHash] = useReducer(readHash, location.hash, (hash) => readHash(initial, hash))
  useEffect(() => {
    const sync = () => updateHash(location.hash)
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return navigation
}

export function navigate(destination: HostView | Preview) {
  location.hash = destination
}
