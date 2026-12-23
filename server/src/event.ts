import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { EventFileSchema, type EventFile } from '../../shared/event'

/**
 * CONTENT_DIR/event.json, or the committed event.example.json until the host writes their own, or the defaults.
 * A file that does not parse stops the server: a typo should not reach the big screen as a blank title.
 */
export function loadEvent(contentDir: string): EventFile {
  for (const name of ['event.json', 'event.example.json']) {
    const file = path.join(contentDir, name)
    if (!existsSync(file)) continue
    const parsed = EventFileSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')))
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `  ${i.path.join('.') || '(top)'}: ${i.message}`).join('\n')
      throw new Error(`${file} is not a valid event file:\n${issues}`)
    }
    if (name !== 'event.json') console.info(`No event.json in ${contentDir}: using ${name}`)
    return parsed.data
  }
  return EventFileSchema.parse({})
}
