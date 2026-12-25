// Drives the seating planner (mouse, then touch on a tablet) and the guests' /seat page in Chromium.
// It REPLACES the seating plan, so run it only against a dev server with a throwaway data folder:
//   PORT=3141 SERVER_PORT=3141 CLIENT_PORT=5241 ADMIN_PASSWORD=temporary-test-only DATA_DIR=/tmp/seating-e2e npm run dev
//   ADMIN_PASSWORD=temporary-test-only node scripts/seating-e2e.mjs http://localhost:5241 e2e-screenshots
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://localhost:5173'
const OUT = process.argv[3] ?? 'e2e-screenshots'
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing to reset seating on ${BASE}`)
mkdirSync(OUT, { recursive: true })
const PASSWORD = process.env.ADMIN_PASSWORD
if (!PASSWORD) throw new Error('set ADMIN_PASSWORD')
const errors = []
const log = (...a) => console.log('•', ...a)
function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`)
  log('ok:', what)
}

const table = (page, name) => page.locator(`article.sp-table[aria-label="${name}"]`)
const ringSeat = (page, name, n) => table(page, name).locator(`.sp-ring__seat[aria-label^="Seat ${n}"]`)
const seatRow = (page, name, n) => table(page, name).locator(`li.sp-seat[data-seat="${n}"]`)
const chip = (page, guest) => page.locator('.sp-unseated .sp-chip', { hasText: guest })

async function center(locator) {
  await locator.scrollIntoViewIfNeeded()
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function mouseDrag(page, from, to) {
  const a = await center(from)
  const b = await center(to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  for (let i = 1; i <= 15; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 15, a.y + ((b.y - a.y) * i) / 15)
  await page.waitForTimeout(80)
  await page.mouse.up()
  await page.waitForTimeout(150)
}

/** Real touch events through CDP: press, hold past the TouchSensor delay, move, lift. */
async function touchDrag(page, cdp, from, to) {
  const a = await center(from)
  const b = await center(to)
  const point = (p) => [{ x: Math.round(p.x), y: Math.round(p.y), id: 1, radiusX: 4, radiusY: 4, force: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(a) })
  await page.waitForTimeout(350)
  for (let i = 1; i <= 15; i++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point({ x: a.x + ((b.x - a.x) * i) / 15, y: a.y + ((b.y - a.y) * i) / 15 }),
    })
  await page.waitForTimeout(80)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(150)
}

async function login(page) {
  await page.goto(`${BASE}/admin`)
  await page.fill('input[type=password]', PASSWORD)
  await page.click('button[type=submit]')
  await page.getByRole('button', { name: 'Seating' }).click()
  await page.getByText('Seating plan', { exact: true }).waitFor()
}

async function waitSaved(page) {
  await page.getByTestId('save-status').filter({ hasText: 'All changes saved' }).waitFor({ timeout: 8000 })
}

const rowText = (page, name, n) => seatRow(page, name, n).locator('.sp-seat__name').innerText()

function watch(page, label) {
  page.on('console', (m) => m.type() === 'error' && errors.push(`${label}: ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
}

const browser = await chromium.launch()
try {
  // ---------- Desktop, mouse ----------
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await desk.newPage()
  watch(page, 'desktop')
  await login(page)
  check(page.url() === BASE + '/admin#seating', 'live link opens the seating planner')
  await page.getByRole('button', { name: 'Room', exact: true }).click()
  await page.waitForURL(BASE + '/admin#room')
  await page.reload()
  await page.getByRole('button', { name: 'Room', exact: true, pressed: true }).waitFor()
  await page.goBack()
  await page.getByRole('button', { name: 'Tables', exact: true, pressed: true }).waitFor()
  check(page.url() === BASE + '/admin#seating', 'Back returns to Tables after reloading Room')
  // Start from an empty plan so reruns are repeatable.
  await page.evaluate(async () => {
    const token = sessionStorage.getItem('admin-token')
    await fetch('/api/admin/seating', {
      method: 'PUT',
      headers: { 'x-admin-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ tables: [], guests: [], fixtures: [] }),
    })
  })
  await page.reload()
  await page.getByRole('button', { name: 'Seating' }).click()
  await page.getByText('No tables yet', { exact: false }).waitFor()

  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Add table' }).click()
  check((await page.locator('article.sp-table').count()) === 3, 'three tables added')
  await table(page, 'Table 3').getByLabel('Seats at Table 3').selectOption('8')
  check((await table(page, 'Table 3').locator('.sp-count').innerText()).startsWith('0/8'), 'Table 3 set to 8 seats')
  await table(page, 'Table 2').getByLabel('Table name').fill('Family')
  await table(page, 'Table 2').getByLabel('Table name').press('Enter')
  check((await page.locator('article.sp-table[aria-label="Family"]').count()) === 1, 'Table 2 renamed to Family')

  await page.getByLabel('Guest name').fill('Mei Lin')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByText('Paste a list').click()
  await page
    .getByLabel('Paste a list')
    .fill('王小明\nPriya Nair\nTan Wei Jie\nSiti Rahman\nJosé Ng\nAlex Chen\nSam Wong\nLi Na\n')
  await page.getByRole('button', { name: 'Add 8 guests' }).click()
  check((await page.locator('.sp-unseated .sp-chip').count()) === 9, 'nine unseated guests (1 typed + 8 pasted)')

  await mouseDrag(page, chip(page, 'Mei Lin'), ringSeat(page, 'Table 1', 3))
  check((await rowText(page, 'Table 1', 3)) === 'Mei Lin', 'mouse: Mei Lin dropped on Table 1 seat 3 (ring)')

  await mouseDrag(page, chip(page, '王小明'), table(page, 'Table 1').locator('.sp-ring__table'))
  check(
    (await rowText(page, 'Table 1', 1)) === '王小明',
    'mouse: 王小明 dropped on Table 1 centre took first free seat 1',
  )

  await mouseDrag(page, chip(page, 'Priya Nair'), seatRow(page, 'Family', 4))
  check((await rowText(page, 'Family', 4)) === 'Priya Nair', 'mouse: Priya dropped on Family seat 4 (list row)')

  await mouseDrag(page, ringSeat(page, 'Table 1', 3), ringSeat(page, 'Family', 4))
  check(
    (await rowText(page, 'Family', 4)) === 'Mei Lin' && (await rowText(page, 'Table 1', 3)) === 'Priya Nair',
    'mouse: Mei Lin moved between tables onto a taken seat, swapped with Priya',
  )

  await mouseDrag(page, ringSeat(page, 'Table 1', 3), page.getByTestId('unseated'))
  check(
    (await rowText(page, 'Table 1', 3)) === 'empty' && (await chip(page, 'Priya Nair').count()) === 1,
    'mouse: Priya dragged back to the unseated list',
  )
  check((await table(page, 'Table 1').locator('.sp-count').innerText()).startsWith('1/10'), 'Table 1 count shows 1/10')

  await page.getByLabel('Search guests').fill('mei')
  check((await table(page, 'Family').locator('.sp-ring__seat.is-match').count()) === 1, 'search highlights Mei Lin')
  await page.getByLabel('Search guests').fill('')

  await waitSaved(page)
  await page.reload()
  await page.getByRole('button', { name: 'Seating' }).click()
  await table(page, 'Family').waitFor()
  check(
    (await rowText(page, 'Family', 4)) === 'Mei Lin' &&
      (await rowText(page, 'Table 1', 1)) === '王小明' &&
      (await chip(page, 'Priya Nair').count()) === 1,
    'after reload: Mei Lin at Family seat 4, 王小明 at Table 1 seat 1, Priya unseated',
  )

  // Fill a small table to show the "full" warning in the screenshot.
  await table(page, 'Table 3').getByLabel('Seats at Table 3').selectOption('2')
  await mouseDrag(page, chip(page, 'Siti Rahman'), table(page, 'Table 3').locator('.sp-ring__table'))
  await mouseDrag(page, chip(page, 'José Ng'), table(page, 'Table 3').locator('.sp-ring__table'))
  check((await table(page, 'Table 3').locator('.sp-count--full').count()) === 1, 'Table 3 shows Full at 2/2')
  await mouseDrag(page, chip(page, 'Alex Chen'), table(page, 'Table 3').locator('.sp-ring__table'))
  check(
    (await page.getByRole('alert').filter({ hasText: 'Table 3 is full' }).count()) === 1,
    'dropping on a full table is refused with a message',
  )
  await waitSaved(page)
  await page.evaluate(() => document.querySelector('.admin:not([hidden]) ')?.scrollTo(0, 0))
  await page.screenshot({ path: path.join(OUT, 'planner-1440x900.png') })
  log('screenshot planner-1440x900.png')

  // Room view: drag a table, add a landmark.
  await page.getByRole('button', { name: 'Room', exact: true }).click()
  await page.getByLabel('Landmark (e.g. Stage, Entrance)').fill('Stage')
  await page.getByRole('button', { name: 'Add landmark' }).click()
  await page.getByLabel('Landmark (e.g. Stage, Entrance)').fill('Entrance')
  await page.getByRole('button', { name: 'Add landmark' }).click()
  const familyPin = page.locator('.sp-room__table', { hasText: 'Family' })
  await familyPin.click()
  await page.getByLabel('Shape of Family').selectOption('rectangle')
  await page.getByRole('button', { name: 'Rotate 15 degrees right' }).click()
  await familyPin.locator('[data-shape="rectangle"][data-rotation="15"]').waitFor()
  const before = await familyPin.boundingBox()
  const entrance = page.locator('.sp-room__fixture', { hasText: 'Entrance' })
  const room = await page.locator('.sp-room').boundingBox()
  const e = await center(entrance)
  await page.mouse.move(e.x, e.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(e.x, e.y + ((room.y + room.height - 30 - e.y) * i) / 10)
  await page.mouse.up()
  const f = await center(familyPin)
  await page.mouse.move(f.x, f.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(f.x + 12 * i, f.y + 4 * i)
  await page.mouse.up()
  await page.waitForTimeout(150)
  const after = await familyPin.boundingBox()
  check(Math.abs(after.x - before.x - 120) < 6, 'room: Family table dragged ~120px right')
  await waitSaved(page)
  await page.evaluate(() => document.querySelector('.admin:not([hidden])')?.scrollTo(0, 0))
  await page.screenshot({ path: path.join(OUT, 'room-1440x900.png') })
  log('screenshot room-1440x900.png')

  // Conflict: another device saves first.
  await page.getByRole('button', { name: 'Tables', exact: true }).click()
  await page.evaluate(async () => {
    const token = sessionStorage.getItem('admin-token')
    const res = await fetch('/api/admin/seating', { headers: { 'x-admin-token': token } })
    const { plan, version } = await res.json()
    plan.guests.push({ id: 'other-device', name: 'Added Elsewhere', seat: null })
    await fetch('/api/admin/seating', {
      method: 'PUT',
      headers: { 'x-admin-token': token, 'content-type': 'application/json', 'if-match': version },
      body: JSON.stringify(plan),
    })
  })
  await page.getByLabel('Guest name').fill('Late Guest')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'changed on another device' }).waitFor({ timeout: 8000 })
  log('ok: stale save shows the conflict banner')
  await page.screenshot({ path: path.join(OUT, 'conflict-1440x900.png') })
  await page.getByRole('button', { name: 'Load theirs' }).click()
  await waitSaved(page)
  check(
    (await chip(page, 'Added Elsewhere').count()) === 1 && (await chip(page, 'Late Guest').count()) === 0,
    'Load theirs shows the other device’s plan',
  )
  await desk.close()

  // ---------- Tablet, touch ----------
  const tab = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true })
  const tpage = await tab.newPage()
  watch(tpage, 'tablet')
  const cdp = await tab.newCDPSession(tpage)
  await login(tpage)
  await table(tpage, 'Table 1').waitFor()
  await touchDrag(tpage, cdp, chip(tpage, 'Tan Wei Jie'), ringSeat(tpage, 'Table 1', 2))
  check((await rowText(tpage, 'Table 1', 2)) === 'Tan Wei Jie', 'touch: Tan Wei Jie dropped on Table 1 seat 2')
  await touchDrag(tpage, cdp, seatRow(tpage, 'Family', 4), seatRow(tpage, 'Table 1', 5))
  check(
    (await rowText(tpage, 'Table 1', 5)) === 'Mei Lin' && (await rowText(tpage, 'Family', 4)) === 'empty',
    'touch: Mei Lin moved from Family to Table 1 seat 5',
  )
  await waitSaved(tpage)
  await tpage.screenshot({ path: path.join(OUT, 'planner-tablet-820x1180.png') })
  await tpage.reload()
  await tpage.getByRole('button', { name: 'Seating' }).click()
  await table(tpage, 'Table 1').waitFor()
  check(
    (await rowText(tpage, 'Table 1', 2)) === 'Tan Wei Jie' && (await rowText(tpage, 'Table 1', 5)) === 'Mei Lin',
    'touch moves persisted after reload',
  )
  await tab.close()

  // ---------- Guest page, phone ----------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const g = await phone.newPage()
  watch(g, 'guest')
  const seatCalls = []
  g.on('response', async (r) => r.url().includes('/api/seat') && seatCalls.push(await r.text()))
  await g.goto(`${BASE}/seat?lang=en`)
  await g.getByLabel('Your name').fill('Me')
  await g.getByRole('button', { name: 'Find' }).click()
  await g.getByText('Type at least 3 letters').waitFor()
  log('ok: two letters asks for more')
  await g.getByLabel('Your name').fill('mei lin')
  await g.locator('.seat-room').waitFor()
  check((await g.locator('.seat__where').innerText()).includes('Table 1'), 'guest: Mei Lin sees Table 1')
  check(
    (await g.locator('.floor-table[data-shape="rectangle"][data-rotation="15"]').count()) === 1,
    'guest: rotated rectangular table persisted on the shared plan',
  )
  check((await g.locator('.seat-room__mine .is-mine[data-seat="5"]').count()) === 1, 'guest: seat 5 is marked')
  check((await g.locator('.seat-room__mine').count()) === 1, 'guest: own table highlighted on the floor plan')
  await g.screenshot({ path: path.join(OUT, 'seat-390x844-en.png'), fullPage: true })
  await g.getByRole('combobox', { name: /Language/ }).selectOption('zh')
  await g.getByLabel('您的名字').fill('明')
  await g.locator('.seat__name', { hasText: '王小明' }).waitFor()
  await g.locator('.seat-room').waitFor()
  check((await g.locator('.seat__name').innerText()) === '王小明', 'guest: one Chinese character finds 王小明')
  await g.screenshot({ path: path.join(OUT, 'seat-390x844-zh.png'), fullPage: true })
  const leaked = seatCalls.some((body) => /Priya|Siti|Late Guest|Added Elsewhere|"note"|"guests"/.test(body))
  check(!leaked, `guest API responses (${seatCalls.length}) carry no other guests or notes`)
  await phone.close()
} finally {
  await browser.close()
}
// The conflict check provokes one 409 on purpose.
const unexpected = errors.filter((e) => !e.includes('409'))
console.log(unexpected.length ? `console errors:\n${unexpected.join('\n')}` : 'no unexpected console errors')
if (unexpected.length) process.exitCode = 1
