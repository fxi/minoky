import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.test-results', { recursive: true })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5182, hmr: false } })
await vite.listen()
const [engine = 'chromium', executablePath] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'))
const landscape = process.argv.includes('--landscape')
const prefix = engine + (landscape ? '-wide' : '')
let browser
try {
  browser = await { chromium, webkit }[engine].launch({ executablePath })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    deviceScaleFactor: engine === 'chromium' && process.argv.includes('--quick') ? 1 : 1.5,
  })
  page.setDefaultTimeout(engine === 'chromium' ? 120000 : 30000)
  const errors = []
  page.on('pageerror', (err) => {
    console.error(err)
    errors.push(err)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 500))
  })
  // Entering The Cloister directly needs The Ascent on record as solved.
  const unlocked = process.argv.includes('--cloister')
  if (unlocked) await page.addInitScript(() => localStorage.setItem('minoky.ascent', 'yes'))
  if (process.argv.includes('--quick')) {
    await page.addInitScript(() => {
      const native = window.requestAnimationFrame.bind(window)
      let last,
        extra = 0
      window.requestAnimationFrame = (callback) =>
        native((ms) => {
          if (window.fast && last !== undefined) extra += Math.min(55, (ms - last) * 3)
          last = ms
          callback(ms + extra)
        })
    })
  }
  await page.goto(vite.resolvedUrls.local[0] + '?test')
  await page.waitForFunction(() => window.minoky || !document.querySelector('#error').hidden)
  const status = () => page.evaluate(() => window.minoky())
  const shot = async (key) => {
    await page.waitForTimeout(250)
    await page.screenshot({ path: '.test-results/' + prefix + '-' + key + '.png' })
  }
  const click = async (key) => page.touchscreen.tap(...(await status()).targets[key])
  const wait = async (node) =>
    page.waitForFunction((n) => window.minoky().node === n && !window.minoky().moving, node)
  const idle = () =>
    page.waitForFunction(() => {
      const s = window.minoky()
      return !s.moving && !s.busy && !s.snapping
    })
  const rotate = async (dir, view) => {
    await page.mouse.move(195, 600)
    await page.mouse.down()
    await page.mouse.move(195 + dir * 155, 602, { steps: 6 })
    await page.mouse.up()
    await page.waitForFunction((v) => window.minoky().view === v && !window.minoky().snapping, view)
  }
  const screen = (target) => page.waitForFunction((name) => window.minoky().screen === name, target)

  async function turnCrank(stepsDelta) {
    const s = await status()
    const { crank, top, bottom } = s.handles
    const target = s.mechanism.crank + stepsDelta
    const destY = top[1] + ((bottom[1] - top[1]) * target) / 2
    await page.mouse.move(...crank)
    await page.mouse.down()
    await page.mouse.move(crank[0], destY, { steps: 8 })
    await page.mouse.up()
    await page.waitForFunction(
      (t) => window.minoky().mechanism.crank === t && !window.minoky().busy,
      target
    )
  }

  async function cloisterWalk() {
    await page.waitForFunction(() => window.minoky().cloister && !window.minoky().arrival)
    await page.evaluate(() => (window.fast = true))
    await shot('cloister-arrival')

    // Climb first staircase to terrace.
    await click('terrace')
    await wait('terrace')
    await shot('cloister-terrace')

    // Pull the slider 0 -> 1 to slide the beam out of the drum.
    await turnCrank(1)
    await shot('cloister-bridge')

    // Walk across sliding beam, curve onto the vertical wall, and roll onto nearLip.
    await click('nearLip')
    await wait('nearLip')
    await shot('cloister-wall')

    // Orbit to view 1 so the broken bridge aligns.
    await rotate(1, 1)
    const { targets } = await status()
    assert.ok(Math.hypot(...targets.nearLip.map((n, i) => n - targets.farLip[i])) < 1e-4)
    await shot('cloister-aligned')

    // Cross the perspective seam onto upper landing.
    await click('upper')
    await wait('upper')

    // Rotate back to view 0 for clean framing, then pull the slider 1 -> 2 to slide the upper stairs out.
    await rotate(-1, 0)
    await turnCrank(1)
    await shot('cloister-stairs')

    // Climb the deployed upper staircase into the glowing summit doorway.
    await click('arch')
    await page.waitForFunction(() => window.minoky().ending > 1.2)
    await shot('cloister-shrine')
    await page.waitForFunction(() => window.minoky().completed)
    await idle()
  }

  // 1. Streamlined title screen
  await screen('home')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.deepEqual(await page.locator('#home button').allTextContents(), ['Play', 'Levels', 'Credits'])
  // Levels: solved ones and the next one are open, the rest are greyed.
  await page.locator('#levels').tap()
  await screen('selection')
  assert.deepEqual(await page.locator('#named button').allTextContents(), [
    '01The Ascent',
    '02The Cloister',
  ])
  assert.equal(await page.locator('#ascent').isEnabled(), true)
  assert.equal(await page.locator('#cloister').isEnabled(), unlocked)
  assert.equal(await page.locator('#soon span').count(), 8)
  await shot('levels')
  await page.locator('#levelsBack').tap()
  await screen('home')
  await page.locator('#credits').tap()
  await screen('cast')
  assert.match(await page.locator('#cast').innerText(), /Claude and Gemini/i)
  await shot('credits')
  await page.locator('#creditsBack').tap()
  await screen('home')
  await page.waitForTimeout(450)
  await shot('title')
  await page.setViewportSize({ width: 1280, height: 800 })
  await shot('title-desktop')
  await page.setViewportSize({ width: 390, height: 844 })

  // 2. Start playing Scene 1
  await page.locator('#play').tap()
  await screen('playing')
  await shot('ascent-start')
  console.log(engine, (await status()).backend)

  if (process.argv.includes('--cloister')) {
    await page.keyboard.press('Escape')
    await screen('pause')
    await shot('pause')
    await page.locator('.to-home').tap()
    await screen('home')
    await page.locator('#levels').tap()
    await page.locator('#cloister').tap()
    await screen('playing')
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    await cloisterWalk()
    assert.deepEqual(errors, [])
    console.log('Pass — title, credits, pause switch, Cloister slider, perspective seam and summit')
  } else {
    // Play Scene 1 through the live portal into The Cloister
    await page.evaluate(() => (window.fast = true))
    await click('right')
    await wait('right')
    await rotate(1, 1)
    await click('left')
    await wait('left')
    await page.waitForTimeout(1000)
    await rotate(-1, 0)
    const { slider, bottom } = (await status()).handles
    await page.mouse.move(...slider)
    await page.mouse.down()
    await page.mouse.move(...bottom, { steps: 8 })
    await page.mouse.up()
    await page.waitForFunction(() => window.minoky().fold === 1 && !window.minoky().busy)
    await shot('portal-preview')
    await click('gate')
    await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
    await shot('portal-crossing')
    await cloisterWalk()
    // Both levels now show as solved.
    await page.keyboard.press('Escape')
    await screen('pause')
    await page.locator('.to-home').tap()
    await page.locator('#levels').tap()
    assert.equal(await page.locator('#named svg[aria-label=Completed]').count(), 2)
    await shot('levels-solved')
    assert.deepEqual(errors, [])
    console.log('Pass — full route: title, credits, Ascent, live portal crossing and Cloister')
  }
} finally {
  await browser?.close()
  await vite.close()
}
