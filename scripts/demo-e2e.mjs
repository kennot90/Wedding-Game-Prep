// Exercise the actual single-file build with no Wedding Prep backend.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/\/(?:api|socket\.io)\//.test(request.url())) errors.push(request.url())
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await page.goto(new URL('../client/dist-pages/index.html', import.meta.url).href, { waitUntil: 'domcontentloaded' })
  await click('How to use')
  const guide = page.getByRole('dialog')
  await guide.getByText('You opened the standalone HTML file.').waitFor()
  await click('Laptop setup')
  await guide.getByText('http://127.0.0.1:3090/admin').waitFor()
  await click('Guest phones')
  await guide.getByText('Play together on different phones').waitFor()
  await click('Close guide')
  await click('Seating')
  const jordan = page.getByTestId('unseated').getByText('Jordan Chen')
  const chair = page.locator('.sp-ring').first().getByRole('button', { name: 'Seat 4', exact: true })
  const center = async (locator) => {
    const box = await locator.boundingBox()
    assert(box)
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  // Move through the drag threshold before hovering over the chair.
  await jordan.hover()
  await page.mouse.down()
  const [x, y] = await center(chair)
  await page.mouse.move(x, y, { steps: 24 })
  await page.locator('.sp-ring__seat.is-over').waitFor()
  await page.mouse.up()
  await page.locator('.sp-seat[data-seat="4"]').filter({ hasText: 'Jordan Chen' }).waitFor()
  await page.getByText(/Saved in this tab · refresh resets the plan/).waitFor()
  // dnd-kit suppresses clicks for 50 ms after a drop to avoid opening the guest editor.
  await page.waitForTimeout(100)
  await click('Find seat')
  await page.getByLabel('Your name').fill('Jordan Chen')
  await click('Find')
  assert.match(await page.locator('.seat__where').innerText(), /Table 1.*Seat 4/)
  await page.getByRole('img', { name: /Table 1 highlighted/ }).waitFor()
  await click('Host')
  await click('Add table')
  await page.getByText('Table 3', { exact: true }).first().waitFor()
  await click('Quiz')
  await click('Edit')
  await page.locator('textarea:visible').first().fill('Find our wedding venue')
  await click('Save quiz')
  await page
    .getByText(/Saved in this tab/)
    .first()
    .waitFor()
  await click('Host controls')
  await click('Start game')
  await page.locator('.play').getByText('Find our wedding venue').waitFor()
  await page.locator('.play .maplibregl-canvas').click()
  await click('Confirm')
  await click('Big screen')
  await page.getByText('1 pin', { exact: true }).waitFor()
  await click('Host')
  await click('Reset to lobby')
  await click('Reset everything')
  await click('Start game')
  await page.locator('.play').getByText('Find our wedding venue').waitFor()
  assert.deepEqual(errors, [])
  console.log('Passed the HTML rehearsal with seating, quiz editing, guest play, projector reveal and reset.')
} finally {
  await browser.close()
}
