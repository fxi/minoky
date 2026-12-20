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
  // Entering a level directly needs the ones before it on record as solved.
  const direct = ['cloister', 'taj'].find((id) => process.argv.includes('--' + id))
  const solved = { cloister: ['ascent'], taj: ['ascent', 'cloister'] }[direct] ?? []
  await page.addInitScript((ids) => {
    for (const id of ids) localStorage.setItem('minoky.' + id, 'yes')
  }, solved)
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

  // Drag a slider's knob along its slot to one of its stops.
  async function slide(kind, target) {
    const { knob, start, end, range } = (await status()).handles[kind]
    const dest = start.map((v, i) => v + ((end[i] - v) * target) / range)
    await page.mouse.move(...knob)
    await page.mouse.down()
    await page.mouse.move(...dest, { steps: 8 })
    await page.mouse.up()
    await page.waitForFunction(
      ([k, t]) => {
        const s = window.minoky()
        return (k === 'slider' ? s.fold : s.mechanism[k]) === t && !s.busy
      },
      [kind, target]
    )
  }
  const arrived = (scene) =>
    page.waitForFunction((n) => window.minoky().scene === n && !window.minoky().arrival, scene)
  const aligned = async (from, to) => {
    const { targets } = await status()
    assert.ok(Math.hypot(...targets[from].map((n, i) => n - targets[to][i])) < 1e-3, from + ' meets ' + to)
  }

  async function cloisterWalk() {
    await arrived('cloister')
    await page.evaluate(() => (window.fast = true))
    await shot('cloister-arrival')
    await click('terrace')
    await wait('terrace')
    // Slide the beam out of the drum, cross it and climb the wall.
    await slide('crank', 1)
    await shot('cloister-bridge')
    await click('nearLip')
    await wait('nearLip')
    await shot('cloister-wall')
    // The broken bridge closes in the next view.
    await rotate(1, 1)
    await aligned('nearLip', 'farLip')
    await shot('cloister-aligned')
    await click('upper')
    await wait('upper')
    await rotate(-1, 0)
    await slide('crank', 2)
    await shot('cloister-stairs')
    // The chapel door opens on The Taj Mahal.
    await click('arch')
    await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
    await shot('cloister-crossing')
  }

  async function tajWalk() {
    await arrived('taj')
    await page.evaluate(() => (window.fast = true))
    await idle()
    await shot('taj-arrival')
    await click('earLip')
    await wait('earLip')
    // The ear meets the reflection of the east pad.
    await rotate(1, 1)
    await aligned('earLip', 'shoalLipE')
    await shot('taj-mirror')
    await click('shoalE')
    await wait('shoalE')
    // Raise the lift until its belly joins the two reflected floors.
    await slide('span', 1)
    await shot('taj-lift')
    await click('shoalEdge')
    await wait('shoalEdge')
    // From behind, the reflected pad meets the high gallery.
    await rotate(1, 2)
    await aligned('shoalEdge', 'hookLip')
    await shot('taj-gallery')
    await click('hook')
    await wait('hook')
    await click('porch')
    await wait('porch')
    await rotate(1, 3)
    await rotate(1, 0)
    // The lantern finds the oculus by way of the water, once the lift is clear.
    await slide('lamp', 2)
    assert.equal((await status()).lit, false)
    await shot('taj-blocked')
    await slide('span', 0)
    assert.equal((await status()).lit, true)
    await shot('taj-lit')
    await click('tomb')
    await page.waitForFunction(() => window.minoky().ending > 1.2)
    await shot('taj-tomb')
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
    '03The Taj Mahal',
  ])
  assert.equal(await page.locator('#ascent').isEnabled(), true)
  assert.equal(await page.locator('#cloister').isEnabled(), solved.includes('ascent'))
  assert.equal(await page.locator('#taj').isEnabled(), solved.includes('cloister'))
  assert.equal(await page.locator('#soon span').count(), 7)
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

  if (direct) {
    await page.keyboard.press('Escape')
    await screen('pause')
    await shot('pause')
    await page.locator('.to-home').tap()
    await screen('home')
    await page.locator('#levels').tap()
    await page.locator('#' + direct).tap()
    await screen('playing')
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    if (direct === 'cloister') await cloisterWalk()
    await tajWalk()
    assert.deepEqual(errors, [])
    console.log('Pass — title, credits, pause switch, then from ' + direct + ' to the tomb')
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
    await slide('slider', 1)
    await shot('portal-preview')
    await click('gate')
    await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
    await shot('portal-crossing')
    await cloisterWalk()
    await tajWalk()
    // All three levels now show as solved.
    await page.keyboard.press('Escape')
    await screen('pause')
    await page.locator('.to-home').tap()
    await page.locator('#levels').tap()
    assert.equal(await page.locator('#named svg[aria-label=Completed]').count(), 3)
    await shot('levels-solved')
    assert.deepEqual(errors, [])
    console.log('Pass — full route: title, credits, Ascent, Cloister and The Taj Mahal through both doors')
  }
} finally {
  await browser?.close()
  await vite.close()
}
