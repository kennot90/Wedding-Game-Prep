import { eventInfo, EventFileSchema } from '../../../shared/event'
import { defaultTiming, type Presentation } from '../../../shared/event'

// Restrict the Pages build to the four illustrated albums distributed with the project.
const photos = import.meta.glob<string>(
  [
    '../../../content/slideshow/01-places/01-sunset-sea.jpg',
    '../../../content/slideshow/01-places/02-mountains.jpg',
    '../../../content/slideshow/01-places/03-lake-forest.jpg',
    '../../../content/slideshow/02-road-trip/04-starry-hills.jpg',
    '../../../content/slideshow/02-road-trip/05-dunes.jpg',
    '../../../content/slideshow/03-city-lights/01-skyline.jpg',
    '../../../content/slideshow/03-city-lights/02-bridge.jpg',
    '../../../content/slideshow/04-date-nights/03-lighthouse.jpg',
    '../../../content/slideshow/04-date-nights/04-ferris-wheel.jpg',
  ],
  { eager: true, query: '?url', import: 'default' },
)
const file = EventFileSchema.parse(
  Object.values(import.meta.glob('../../../content/event.example.json', { eager: true, import: 'default' }))[0],
)
export const sampleShow: Presentation = {
  ...defaultTiming,
  version: 'original',
  event: eventInfo(file),
  albums: Object.entries(file.albums).map(([id, album]) => ({
    id,
    title: album.title ?? file.title,
    photos: Object.entries(photos)
      .filter(([path]) => path.includes('/' + id + '/'))
      .map(([, url]) => ({ url, width: 3, height: 2 })),
  })),
}
