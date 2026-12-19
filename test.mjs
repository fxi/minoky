import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.test-results', { recursive: true })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5182 } })
await vite.listen()
const [engine = 'chromium', executablePath] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'))
const landscape = process.argv.includes('--landscape')
const record = process.argv.includes('--record')
const prefix = engine + (landscape ? '-wide' : '')
let browser
try {
  browser = await { chromium, webkit }[engine].launch({ executablePath })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    deviceScaleFactor: 1.5,
  })
  const errors = []
  page.on('pageerror', (err) => {
    console.error(err)
    errors.push(err)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 500))
  })
  if (record) {
    await mkdir('.test-results/passage', { recursive: true })
    await page.addInitScript(() => {
      const native = window.requestAnimationFrame.bind(window)
      let queue = [],
        clock
      window.requestAnimationFrame = (callback) => {
        if (clock === undefined) return native(callback)
        queue.push(callback)
        return queue.length
      }
      window.stepVideo = () => {
        clock = (clock ?? performance.now()) + 1000 / 30
        const frame = queue
        queue = []
        frame.forEach((f) => f(clock))
      }
      window.endVideo = () => {
        window.requestAnimationFrame = native
        queue.forEach((f) => native(f))
      }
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
  const rotate = async (dir, view) => {
    await page.mouse.move(195, 600)
    await page.mouse.down()
    await page.mouse.move(195 + dir * 155, 602, { steps: 6 })
    await page.mouse.up()
    await page.waitForFunction((v) => window.minoky().view === v && !window.minoky().snapping, view)
  }
  const screen = (target) => page.waitForFunction((name) => window.minoky().screen === name, target)
  await screen('home')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.deepEqual(await page.locator('#home button').allTextContents(), [
    'Play',
    'Levels',
    'Credits',
  ])
  await page.waitForTimeout(500)
  await shot('title')
  await page.locator('#credits').tap()
  await shot('credits')
  await page.keyboard.press('Escape')
  await screen('home')
  await page.locator('#levels').tap()
  assert.match(await page.locator('#ascent').innerText(), /The Ascent/i)
  await shot('selection')
  assert.equal(await page.locator('#crossing').isVisible(), false)
  await page.locator('#selection .back').tap()
  await page.setViewportSize({ width: 1280, height: 800 })
  await shot('title-desktop')
  await page.setViewportSize({ width: 740, height: 360 })
  await shot('title-short')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#play').tap()
  await screen('playing')
  await shot('start')
  console.log(engine, (await status()).backend)
  await page.waitForTimeout(3000)
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const start = performance.now()
        let frames = 0
        function sample(now) {
          frames++
          if (now - start >= 2000) resolve(Math.round((frames * 1000) / (now - start)))
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
  )
  console.log('Idle, 390×844, headless, 2 s:', fps, 'fps at DPR', (await status()).pixelRatio)
  await page.locator('#pause').tap()
  await page.locator('#mute').tap()
  assert.equal(await page.locator('#mute').getAttribute('aria-label'), 'Unmute sound')
  assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true')
  await page.locator('#resume').tap()
  await screen('playing')
  await page.keyboard.press('Escape')
  await screen('pause')
  await shot('pause')
  await page.locator('#break .to-home').tap()
  assert.equal(await page.locator('#play').textContent(), 'Continue')
  await page.locator('#play').tap()
  await screen('playing')
  await page.locator('#pause').tap()
  await page.locator('#restart').tap()
  await screen('playing')
  if (process.argv.includes('--menu')) {
    assert.deepEqual(errors, [])
    console.log('Pass — title, credits, selection, pause, resume, restart')
  } else {
    await page.mouse.move(200, 540)
    await page.waitForTimeout(150)
    await page.mouse.wheel(0, -200)
    await page.waitForFunction(() => window.minoky().zoom > 1)
    await page.keyboard.press('0')
    await page.setViewportSize({ width: 1280, height: 800 })
    await shot('desktop')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(220)
    await click('left')
    assert.equal((await status()).moving, false)
    assert.equal((await status()).node, 'start')
    await click('right')
    await page.waitForFunction(() => window.minoky().world[1] > 0.4)
    await page.locator('#pause').tap()
    const onStairs = await status()
    assert.equal(onStairs.moving, true)
    await page.locator('#break .to-home').tap()
    await page.waitForTimeout(300)
    assert.equal((await status()).time, onStairs.time)
    await page.locator('#play').tap()
    const resumed = await status()
    assert.ok(resumed.world[1] >= onStairs.world[1] && resumed.world[1] < onStairs.world[1] + 0.5)
    await wait('right')
    await shot('right')
    await rotate(-1, 3)
    await shot('reverse')
    await rotate(-1, 2)
    await shot('back')
    await rotate(-1, 1)
    const { targets } = await status()
    assert.ok(Math.hypot(...targets.near.map((n, i) => n - targets.far[i])) < 1e-5)
    await shot('joined')
    await click('left')
    await wait('left')
    await shot('plate')
    await rotate(-1, 0)
    await click('left')
    await page.waitForFunction(() => window.minoky().fold === 1)
    await shot('opened')
    if (landscape) {
      await page.setViewportSize({ width: 1194, height: 672 })
      await page.waitForTimeout(300)
      await page.keyboard.press('ArrowRight')
      await page.waitForFunction(() => window.minoky().view === 1)
      await shot('departure')
    }
    await click('gate')
    if (record) {
      await page.waitForFunction(() => !!window.minoky().passage)
      for (let i = 0; i < 525; i++) {
        const done = await page.evaluate(() => {
          window.stepVideo()
          return window.minoky().ending > 1.4
        })
        if (done) break
        await page.screenshot({
          path: '.test-results/passage/' + String(i).padStart(4, '0') + '.jpg',
          quality: 94,
        })
      }
      await page.evaluate(() => window.endVideo())
    } else
      for (const [key, at] of [
        ['approach', -1.6],
        ['entry', -0.35],
        ['sill', 0.68],
        ['beyond', 1.85],
        ['through', 3.16],
        ['grove', 4.6],
      ]) {
        await page.waitForFunction((d) => window.minoky().passage?.travel >= d, at)
        await page.screenshot({ path: '.test-results/' + prefix + '-' + key + '.png' })
      }
    await page.waitForSelector('#replay', { timeout: 30000 })
    assert.equal((await status()).inside, true)
    await shot('end')
    await page.locator('#replay').tap()
    await page.waitForFunction(() => window.minoky?.().node === 'start')
    assert.equal((await status()).fold, 0)
    await page.reload()
    await page.waitForFunction(() => window.minoky?.().screen === 'home')
    assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true')
    await page.locator('#levels').tap()
    await shot('completed')
    assert.ok(await page.locator('#complete').isVisible())
    await page.locator('#crossing').tap()
    await page.waitForFunction(() => !!window.minoky().passage)
    assert.equal((await status()).fold, 1)
    await screen('end')
    await page.locator('#finish .to-home').tap()
    await page.locator('#levels').tap()
    await page.locator('#ascent').tap()
    await screen('playing')
    assert.equal((await status()).node, 'start')
    assert.equal((await status()).inside, false)
    assert.deepEqual(errors, [])
    console.log(
      'Pass — pause, mute, zoom, blocked path, four views, alignment, stairs, forest, replay'
    )
  }
} finally {
  await browser?.close()
  await vite.close()
}
