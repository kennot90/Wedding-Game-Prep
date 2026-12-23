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
  await click('Seating')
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
