// Plays a whole game on simulated phones and checks every screen fits: every round, practice and scored, in
// Each configured language on iPhone sizes in WebKit and Android sizes in Chromium (one with forced dark mode).
// See docs/PHONE-E2E.md. One command, from the repo root:
//   node scripts/phone-e2e.mjs                         build the client, start a private server on :3111, play
//   node scripts/phone-e2e.mjs --content /path/to/content   use another quiz folder (default: ./content)
//   node scripts/phone-e2e.mjs --url http://localhost:3111  use a server already running (localhost only)
// Exits 0 only when every check passes. Failure screenshots go to e2e-screenshots/phone/ (--all-shots: every screen).
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, devices, webkit } from 'playwright'
import { connectHost, joinHoldout, stageKey, startServer } from './phone-e2e/host.mjs'
import { brightness, measureScreen, settle, tappable } from './phone-e2e/measure.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const { values: opt } = parseArgs({
  options: {
    url: { type: 'string' },
    content: { type: 'string', default: path.join(ROOT, 'content') },
    port: { type: 'string', default: '3111' },
    out: { type: 'string', default: path.join(ROOT, 'e2e-screenshots', 'phone') },
    'no-build': { type: 'boolean', default: false },
    'all-shots': { type: 'boolean', default: false },
  },
})
const PASSWORD = process.env.ADMIN_PASSWORD ?? (opt.url ? 'wedding' : crypto.randomUUID())
const MIN_PROMPT_PX = 14
/** Answer tiles may shrink below this to fit, but it is reported: older guests may struggle to read it. */
const SMALL_TILE_PX = 12

const IPHONE_UA = devices['iPhone 13'].userAgent
const ANDROID_UA = devices['Pixel 7'].userAgent
/** `tag` names the guest on the big screen. The first two Android sizes tap first so they make the top 5. */
const PROFILES = [
  { tag: 'A360', label: 'Android 360x640', engine: 'chromium', width: 360, height: 640, scale: 3, ua: ANDROID_UA },
  {
    tag: 'A400',
    label: 'Android 400x510 (short)',
    engine: 'chromium',
    width: 400,
    height: 510,
    scale: 2.625,
    ua: ANDROID_UA,
  },
  { tag: 'A412', label: 'Android 412x915', engine: 'chromium', width: 412, height: 915, scale: 2.625, ua: ANDROID_UA },
  {
    tag: 'Dark',
    label: 'Android 400x510 forced dark',
    engine: 'dark',
    width: 400,
    height: 510,
    scale: 2.625,
    ua: ANDROID_UA,
  },
  { tag: 'SE', label: 'iPhone SE 375x667', engine: 'webkit', width: 375, height: 667, scale: 2, ua: IPHONE_UA },
  {
    tag: 'SEbar',
    label: 'iPhone SE, Safari bars 375x553',
    engine: 'webkit',
    width: 375,
    height: 553,
    scale: 2,
    ua: IPHONE_UA,
  },
  { tag: 'i13', label: 'iPhone 13 390x844', engine: 'webkit', width: 390, height: 844, scale: 3, ua: IPHONE_UA },
  {
    tag: 'i15PM',
    label: 'iPhone 15 Pro Max 430x932',
    engine: 'webkit',
    width: 430,
    height: 932,
    scale: 3,
    ua: IPHONE_UA,
  },
  // A guest on a laptop: the /play page must work at desktop width too.
  { tag: 'Desk', label: 'Desktop 1440x900', engine: 'chromium', width: 1440, height: 900, scale: 1, desktop: true },
]
const FIRST_TAPPERS = ['A360', 'A400']
/** The forced-dark phones sit these rounds out, so the "no answer" reveal and the host's unanswered tick are checked. */
const SKIPPED_BY_DARK = ['R3', 'R7']

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

mkdirSync(opt.out, { recursive: true })
for (const file of readdirSync(opt.out))
  if (file.endsWith('.png') || file === 'summary.txt') rmSync(path.join(opt.out, file))

if (opt.url && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(opt.url)) {
  console.error('Refusing to run against a non-local server: this test resets the game. Use a localhost URL.')
  process.exit(2)
}
if (!opt.url && !opt['no-build']) {
  log('building the client')
  const built = spawnSync('npx', ['vite', 'build'], { cwd: path.join(ROOT, 'client'), encoding: 'utf8' })
  if (built.status !== 0) {
    console.error(built.stdout, built.stderr)
    process.exit(2)
  }
}
const bundle = readFileSync(path.join(ROOT, 'client', 'dist', 'index.html'), 'utf8').match(
  /assets\/index-[\w-]+\.js/,
)?.[0]
const server = opt.url
  ? { url: opt.url.replace(/\/$/, ''), stop: () => {} }
  : await startServer({ root: ROOT, port: Number(opt.port), contentDir: path.resolve(opt.content), password: PASSWORD })
log(`server ${server.url}, client bundle ${bundle}`)

const guests = []
let darkUntestable = false
let exitCode = 1
try {
  exitCode = await run()
} catch (error) {
  console.error('\nThe test stopped early:', error)
  printSummary()
} finally {
  server.stop()
}
process.exit(exitCode)

async function run() {
  const host = await connectHost(server.url, PASSWORD)
  await host.command({ type: 'reset' })
  await host.command({ type: 'set-auto', auto: { on: false } })
  const { roomCode, languages } = await (await fetch(`${server.url}/api/config`)).json()
  const holdout = await joinHoldout(server.url, roomCode, languages[0])

  const browsers = { webkit: await webkit.launch(), chromium: await chromium.launch(), dark: await launchDark() }
  for (const profile of PROFILES)
    for (const lang of profile.desktop ? languages.slice(0, 1) : languages)
      guests.push(await openGuest(browsers[profile.engine], profile, lang))
  await Promise.all(guests.map(joinGame))
  const names = guests.map((g) => g.name)
  await host.until((s) => names.every((n) => s.roster.some((r) => r.name === n && r.connected)), 20000, 'every guest')
  log(`${guests.length} browsers joined`)

  await host.command({ type: 'start' })
  let stage = await host.until((s) => s.stage.name !== 'lobby' && s.stage)
  const counts = host.snapshot.rounds
  for (;;) {
    const key = stageKey(stage)
    const round = stage.index === undefined ? '' : roundName(stage.index, counts)
    log(key, round, stage.question ? `(${stage.question.kind})` : '')
    switch (stage.name) {
      case 'question':
        await playQuestion(host, stage, round)
        break
      case 'reveal':
        await everyGuest(`${round} reveal`, 'reveal', (g) => prompted(g, stage.question, true), 1200)
        break
      case 'leaderboard':
        await everyGuest(
          `${round} ${stage.index < counts.practice ? 'practice card' : 'leaderboard'}`,
          'card',
          shows(() => document.querySelector('.play-ranks, .play-practice')),
        )
        break
      case 'break':
        await everyGuest(
          `after ${round} photo break`,
          'card',
          shows(() => document.querySelector('.play-break')),
        )
        break
      case 'podium':
        await everyGuest(
          `podium ${stage.revealed}/5`,
          'card',
          shows(
            (r) =>
              document.querySelector('.play-podium') &&
              document.querySelectorAll('.play-podium__place:not(.play-podium__place--hidden)').length === r,
            stage.revealed,
          ),
        )
        break
      default:
        throw new Error(`Unexpected stage ${key}`)
    }
    if (stage.name === 'podium' && stage.revealed >= 5) break
    await host.command({ type: 'next', from: key })
    stage = await host.until((s) => stageKey(s.stage) !== key && s.stage)
  }
  holdout.close()
  host.close()
  await Promise.all(Object.values(browsers).map((b) => b.close()))
  return printSummary()
}

/** Chromium painting every page dark, as Android Chrome does for some users. Proven on a page with no opt-out. */
async function launchDark() {
  const args = ['--enable-features=WebContentsForceDark']
  for (const channel of [undefined, 'chromium']) {
    const browser = await chromium.launch({ args, channel })
    const page = await browser.newPage({ colorScheme: 'dark' })
    await page.setContent('<body style="background:#fff;color:#000;margin:0"><p>Plain white page</p></body>')
    const shot = await page.screenshot({ scale: 'css' })
    const level = await page.evaluate(brightness, shot.toString('base64'))
    await page.close()
    if (level < 100) {
      log(`forced dark works (${channel ?? 'headless shell'}): a plain white page paints at brightness ${level}`)
      return browser
    }
    await browser.close()
  }
  darkUntestable = true
  log('WARNING: this Chromium ignores forced dark, so the dark check cannot fail; it is reported as UNTESTED')
  return chromium.launch({ args })
}

async function openGuest(browser, profile, lang) {
  const context = await browser.newContext({
    viewport: { width: profile.width, height: profile.height },
    deviceScaleFactor: profile.scale,
    isMobile: !profile.desktop,
    hasTouch: !profile.desktop,
    userAgent: profile.ua,
    colorScheme: profile.engine === 'dark' ? 'dark' : 'light',
    locale: { en: 'en-SG', zh: 'zh-CN', es: 'es-ES', my: 'my-MM' }[lang],
  })
  const page = await context.newPage()
  const guest = {
    profile,
    lang,
    page,
    name: `${profile.tag} ${lang}`,
    stage: 'join',
    failures: [],
    warnings: [],
    notes: [],
    metrics: [],
  }
  page.on('pageerror', (e) => guest.failures.push({ stage: guest.stage, issue: `(f) page error: ${e.message}` }))
  page.on('console', (m) => m.type() === 'error' && guest.notes.push(`${guest.stage}: ${m.text().slice(0, 160)}`))
  return guest
}

async function joinGame(g) {
  await guarded(g, 'language step', async () => {
    await g.page.goto(`${server.url}/play`)
    await g.page.locator('.play-lang').first().waitFor()
    await check(g, 'card')
  })
  await guarded(g, 'lobby', async () => {
    await press(
      g,
      g.page
        .locator('.play-lang')
        .filter({ hasText: { en: 'English', zh: '中文', es: 'Español', my: 'မြန်မာ' }[g.lang] }),
    )
    await g.page.locator('#play-name').fill(g.name)
    await press(g, g.page.locator('button[type=submit]'))
    await g.page.locator('.play-count').waitFor({ timeout: 15000 })
    await check(g, 'card')
  })
}

/** A finger on a phone, a mouse on the desktop. */
function press(g, locator) {
  return g.profile.desktop ? locator.click() : locator.tap()
}

/** Runs one step for one guest; a timeout or crash becomes that guest's failure instead of stopping the run. */
async function guarded(g, stage, step) {
  g.stage = stage
  try {
    await step()
  } catch (error) {
    g.failures.push({ stage, issue: `stuck: ${String(error.message).split('\n')[0]}` })
    await shoot(g, stage)
  }
}

/** Waits until every phone shows the stage, lets its animations finish, then checks it. */
function everyGuest(stage, kind, ready, settleMs = 900) {
  return Promise.all(
    guests.map((g) =>
      guarded(g, stage, async () => {
        await ready(g)
        await wait(settleMs)
        await check(g, kind)
      }),
    ),
  )
}

/** `test` runs in the page until it returns something truthy. */
function shows(test, arg) {
  return (g) => g.page.waitForFunction(test, arg, { timeout: 15000 })
}
/** The page shows this question in the guest's language (and, for a reveal, the result bar). */
function prompted(g, question, revealed) {
  const text = question.prompt[g.lang]
  return g.page.waitForFunction(
    ([text, revealed]) =>
      document.querySelector('.clue__prompt')?.textContent === text &&
      !!document.querySelector('.action-bar .result') === revealed,
    [text, revealed],
    { timeout: 15000 },
  )
}

async function check(g, kind) {
  const fonts = await g.page.evaluate(settle)
  if (!fonts.nunito) g.notes.push(`${g.stage}: Nunito web font not loaded`)
  const { issues, warnings, metrics } = await g.page.evaluate(measureScreen, { kind, minPromptPx: MIN_PROMPT_PX })
  if (metrics.tilePx < SMALL_TILE_PX) warnings.push(`answer text shrank to ${metrics.tilePx}px`)
  for (const w of warnings) g.warnings.push(`${g.stage}: ${w}`)
  if (g.profile.engine === 'dark') {
    const shot = await g.page.screenshot({ scale: 'css' })
    metrics.brightness = await g.page.evaluate(brightness, shot.toString('base64'))
    if (metrics.brightness < 160 && !darkUntestable)
      issues.push(`(dark) page painted dark: brightness ${metrics.brightness} of 255`)
  }
  g.metrics.push({ stage: g.stage, ...metrics })
  for (const issue of issues) g.failures.push({ stage: g.stage, issue })
  if (issues.length || opt['all-shots']) await shoot(g, g.stage)
}

async function shoot(g, stage) {
  const file = `${g.name} ${stage}`.replace(/[^\w]+/g, '-')
  await g.page.screenshot({ path: path.join(opt.out, `${file}.png`) }).catch(() => {})
}

async function playQuestion(host, stage, round) {
  const q = stage.question
  const ready = (g) => prompted(g, q, false)
  await Promise.all(
    guests.map((g) =>
      guarded(g, `${round} question`, async () => {
        await ready(g)
        await wait(400)
        await check(g, 'question')
        if (q.kind === 'map') {
          const search = await g.page.evaluate(tappable, {
            selector: '.search__input',
            label: 'search box',
            minHeight: 40,
          })
          if (search) g.failures.push({ stage: g.stage, issue: search })
        }
      }),
    ),
  )
  for (const g of guests) g.answered = false
  const skips = (g) => g.profile.engine === 'dark' && SKIPPED_BY_DARK.includes(round)
  const first = guests.filter((g) => FIRST_TAPPERS.includes(g.profile.tag))
  for (const g of first) await answer(g, q, stage.index, round)
  const rest = guests.filter((g) => !first.includes(g) && !skips(g))
  await Promise.all(rest.map((g) => answer(g, q, stage.index, round)))

  // While the question still runs, only a confirmed answer counts as answered on the host's list,
  // and a guest who has not answered (the holdout, a phone sitting the round out) must not show as answered.
  const tapped = guests.filter((g) => g.answered).map((g) => g.name)
  const idle = ['Holdout', ...guests.filter(skips).map((g) => g.name)]
  const rowOf = (s, n) => s.roster.find((r) => r.name === n)
  try {
    await host.until(
      (s) => s.stage.name === 'question' && tapped.every((n) => rowOf(s, n)?.answeredCurrent),
      6000,
      'every tap on the host list',
    )
  } catch {
    const s = host.snapshot
    for (const g of guests.filter((g) => g.answered)) {
      if (s.stage.name !== 'question')
        g.failures.push({ stage: `${round} question`, issue: 'time ran out before every tap was checked' })
      else if (!rowOf(s, g.name)?.answeredCurrent)
        g.failures.push({ stage: `${round} question`, issue: '(e) the host list does not show this answer' })
    }
  }
  const s = host.snapshot
  for (const n of idle.filter((n) => rowOf(s, n)?.answeredCurrent)) {
    const g = guests.find((g) => g.name === n)
    const issue = `(e) the host list shows ${n} as answered without a tap`
    if (g) g.failures.push({ stage: `${round} question`, issue })
    else throw new Error(issue)
  }
}

/** Taps an answer: a tile (a different one each round), or the middle of the map and then Confirm. */
async function answer(g, q, index, round) {
  g.answered = false
  await guarded(g, `${round} answer`, async () => {
    const { page } = g
    if (q.kind === 'choice') {
      await press(g, page.locator('.choice').nth(index % q.options.length))
    } else {
      const box = await page.locator('.map').boundingBox()
      const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.6]
      await (g.profile.desktop ? page.mouse.click(x, y) : page.touchscreen.tap(x, y))
      const confirm = page.locator('.action-bar .button--primary:not([disabled])')
      await confirm.waitFor({ timeout: 5000 })
      const problem = await page.evaluate(tappable, {
        selector: '.action-bar .button--primary',
        label: 'Confirm button',
        minHeight: 44,
      })
      if (problem) g.failures.push({ stage: g.stage, issue: problem })
      await press(g, confirm)
    }
    await page.locator('.waiting--locked').waitFor({ timeout: 5000 })
    g.answered = true
    await wait(300)
    g.stage = `${round} locked`
    await check(g, 'question')
  })
}

function roundName(index, counts) {
  return index < counts.practice ? `P${index + 1}` : `R${index - counts.practice + 1}`
}

function printSummary() {
  const lines = []
  const say = (s = '') => lines.push(s)
  say()
  say(`Phone e2e: ${server.url}, client bundle ${bundle}`)
  say(darkUntestable ? 'NOTE: forced dark could not be reproduced in this Chromium; dark rows are UNTESTED.' : '')
  say()
  const pad = (s, n) => String(s).padEnd(n)
  say(
    `${pad('Phone', 32)}${pad('Lang', 6)}${pad('Result', 8)}${pad('Checks', 8)}${pad('Map min', 9)}${pad('Q min px', 10)}Tile min px`,
  )
  for (const g of guests) {
    const min = (k) => {
      const v = g.metrics.map((m) => m[k]).filter((x) => x !== undefined)
      return v.length ? Math.min(...v) : '-'
    }
    const result = g.failures.length ? 'FAIL' : g.profile.engine === 'dark' && darkUntestable ? 'UNTESTED' : 'PASS'
    const map = min('mapShare')
    say(
      `${pad(g.profile.label, 32)}${pad(g.lang, 6)}${pad(result, 8)}${pad(g.metrics.length, 8)}` +
        `${pad(map === '-' ? '-' : `${map}%`, 9)}${pad(min('promptPx'), 10)}${min('tilePx')}`,
    )
  }
  const failed = guests.filter((g) => g.failures.length)
  for (const g of failed) {
    say()
    say(`FAIL ${g.profile.label} ${g.lang}:`)
    for (const f of g.failures) say(`  ${f.stage}: ${f.issue}`)
  }
  const warned = guests.filter((g) => g.warnings.length)
  if (warned.length) {
    say()
    say('Warnings (not failures):')
    for (const g of warned) {
      const kinds = new Map()
      for (const w of g.warnings) {
        const kind = w.replace(/^[^:]*: /, '').replace(/\(.*\)|[\d.]+px/g, '…')
        kinds.set(kind, [...(kinds.get(kind) ?? []), w.split(':')[0]])
      }
      for (const [kind, stages] of kinds)
        say(
          `  ${g.name}: ${kind} at ${stages.length} screens (${stages.slice(0, 4).join(', ')}${stages.length > 4 ? ', …' : ''})`,
        )
    }
  }
  const notes = guests.flatMap((g) => g.notes.map((n) => `${g.name} ${n}`))
  if (notes.length) {
    say()
    say(`Console notes (${notes.length}, not failures):`)
    for (const n of [...new Set(notes)].slice(0, 20)) say(`  ${n}`)
  }
  say()
  const ok = guests.length > 0 && failed.length === 0
  say(
    ok
      ? `PASS: ${guests.length} phones, every check passed${warned.length ? ' (see the warnings above)' : ''}.`
      : `FAIL: ${failed.length} of ${guests.length} phones had problems. Screenshots: ${opt.out}`,
  )
  const text = lines.join('\n')
  console.log(text)
  writeFileSync(path.join(opt.out, 'summary.txt'), `${text}\n`)
  return ok ? 0 : 1
}
