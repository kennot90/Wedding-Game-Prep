// Plays a short real game in browsers: big screen, host admin and three phones (one in Chinese).
// One guest refreshes mid-question, one never presses Confirm. Fails if any question frame leaks an answer.
// Usage: start the app (npm run dev), then: node scripts/e2e-browser.mjs [baseUrl] [screenshotDir]
//   First time only: npx playwright install chromium
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://localhost:5173'
const OUT = process.argv[3] ?? 'e2e-screenshots'
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'wedding'
mkdirSync(OUT, { recursive: true })
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const leaks = []
const browser = await chromium.launch()

function watchFrames(page, label) {
  page.on('websocket', (ws) =>
    ws.on('framereceived', (f) => {
      const text = String(f.payload)
      if (!text.startsWith('42')) return
      try {
        const [event, payload] = JSON.parse(text.slice(2))
        if (payload?.stage?.name !== 'question') return
        const q = JSON.stringify(payload.stage.question)
        if (/"answer"|answerLabel|correctIndex/.test(q)) leaks.push(`${label} ${event}`)
      } catch {
        // Not a JSON event frame (pings, handshakes).
      }
    }),
  )
}

async function newPage(label, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.on('pageerror', (e) => log(`PAGE ERROR ${label}:`, e.message))
  watchFrames(page, label)
  return page
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const screen = await newPage('screen', { width: 1920, height: 1080 })
await screen.goto(`${BASE}/screen`)
const admin = await newPage('admin', { width: 1440, height: 900 })
await admin.goto(`${BASE}/admin`)
await admin.fill('input[type=password]', PASSWORD)
await admin.click('button[type=submit]')
await admin.getByRole('button', { name: 'Start game' }).waitFor()
log('admin logged in')

const phones = []
for (const [name, lang] of [
  ['Auntie Mei', 'en'],
  ['Uncle Ben', 'en'],
  ['小明', 'zh'],
]) {
  const page = await newPage(name, { width: 390, height: 844 })
  await page.goto(`${BASE}/play`)
  await page
    .locator('.play-lang')
    .nth(lang === 'en' ? 0 : 1)
    .click()
  await page.locator('input').first().fill(name)
  await page.locator('button[type=submit]').click()
  phones.push({ name, page })
}
await wait(1500)
await shot(screen, '01-screen-lobby')
await shot(phones[0].page, '01-phone-lobby')
log('3 guests joined')

await admin.getByRole('button', { name: 'Start game' }).click()
await wait(5000)
const [mei, ben, ming] = phones.map((p) => p.page)
async function tapMap(page, fx, fy) {
  const box = await page.locator('.map').boundingBox()
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
  await wait(400)
}
const confirm = (page, zh) => page.getByRole('button', { name: zh ? '确认' : 'Confirm' }).click()
await tapMap(mei, 0.55, 0.62)
await confirm(mei)
await tapMap(ben, 0.3, 0.3) // Ben never confirms: his pin must still score at time-up
await tapMap(ming, 0.6, 0.55)
log('reloading 小明 mid-question')
await ming.reload()
await wait(5000)
await shot(ming, '02-ming-after-refresh')
await confirm(ming, true)
await wait(800)
await shot(screen, '02-screen-question')
await shot(mei, '02-mei-locked')

await admin.getByRole('button', { name: 'End question now' }).click()
const endDialog = admin.locator('.admin-dialog')
if (await endDialog.isVisible().catch(() => false))
  await endDialog.getByRole('button', { name: 'End question' }).click()
await wait(4000)
await shot(screen, '03-screen-reveal-map')
for (const p of phones)
  await shot(p.page, `03-${p.name === '小明' ? 'ming' : p.name.split(' ')[1].toLowerCase()}-reveal`)
log('map round revealed')

await admin.getByRole('button', { name: 'Show leaderboard' }).click()
await wait(1500)
await shot(screen, '04-screen-leaderboard')
await admin.getByRole('button', { name: 'Next question' }).click()
await wait(2500)
await mei.locator('.choice').nth(1).click()
await confirm(mei)
await ben.locator('.choice').nth(0).click() // selected, never confirmed
await ming.locator('.choice').nth(2).click()
await confirm(ming, true)
await wait(800)
await shot(screen, '05-screen-question-choice')
await admin.getByRole('button', { name: 'End question now' }).click()
if (await endDialog.isVisible().catch(() => false))
  await endDialog.getByRole('button', { name: 'End question' }).click()
await wait(2500)
await shot(screen, '06-screen-reveal-choice')
await shot(ben, '06-ben-reveal-choice')

await admin.getByRole('button', { name: 'End game' }).click()
await endDialog.getByRole('button', { name: 'End game' }).click()
await wait(1500)
for (const label of ['Reveal 3rd place', 'Reveal 2nd place', 'Reveal 1st place']) {
  await admin.getByRole('button', { name: label }).click()
  await wait(1700)
}
await wait(2000)
await shot(screen, '07-screen-podium')
await shot(admin, '07-admin-podium')
for (const p of phones)
  await shot(p.page, `07-${p.name === '小明' ? 'ming' : p.name.split(' ')[1].toLowerCase()}-podium`)
const podium = await screen.locator('body').innerText()
log('podium text:', podium.replace(/\s+/g, ' ').slice(0, 300))
log(leaks.length === 0 ? 'No answer leaked in any question frame.' : `ANSWER LEAKS: ${leaks.join(', ')}`)
await browser.close()
process.exit(leaks.length === 0 ? 0 : 1)
