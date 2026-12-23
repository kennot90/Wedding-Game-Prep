import { eventInfo, EventFileSchema } from '../../../shared/event'
import type { ScreenContent } from '../pages/screen/useScreenContent'

// Restrict the Pages build to the two illustrated albums distributed with the project.
const photos = import.meta.glob<string>(
  [
    '../../../content/slideshow/01-places/01-sunset-sea.jpg',
    '../../../content/slideshow/01-places/02-mountains.jpg',
    '../../../content/slideshow/01-places/03-lake-forest.jpg',
    '../../../content/slideshow/01-places/04-starry-hills.jpg',
    '../../../content/slideshow/01-places/05-dunes.jpg',
    '../../../content/slideshow/02-city-lights/01-skyline.jpg',
    '../../../content/slideshow/02-city-lights/02-bridge.jpg',
    '../../../content/slideshow/02-city-lights/03-lighthouse.jpg',
    '../../../content/slideshow/02-city-lights/04-ferris-wheel.jpg',
  ],
  { eager: true, query: '?url', import: 'default' },
)
const file = EventFileSchema.parse(
  Object.values(import.meta.glob('../../../content/event.example.json', { eager: true, import: 'default' }))[0],
)
export const content: ScreenContent = {
  event: eventInfo(file),
  albums: Object.entries(file.albums).map(([id, album]) => ({
    id,
    title: album.title ?? file.title,
    perPage: album.perPage,
    prints: Object.entries(photos)
      .filter(([path]) => path.includes('/' + id + '/'))
      .map(([, url]) => ({ url, aspect: 1.5 })),
  })),
  drop: () => {},
}
