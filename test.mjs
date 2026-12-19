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
const record = process.argv.includes('--record')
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
  async function cross(goal, tip) {
    await click(goal)
    // Capture the straddling pose, not just the alignment and landing.
    await page.waitForFunction((key) => {
      const { moving, cat, targets } = window.minoky()
      return moving && Math.hypot(...cat.map((v, i) => v - targets[key][i])) < 8
    }, tip)
    await page.screenshot({ path: '.test-results/' + prefix + '-cross-' + goal + '.png' })
    await wait(goal)
  }
  const rotate = async (dir, view) => {
    await page.mouse.move(195, 600)
    await page.mouse.down()
    await page.mouse.move(195 + dir * 155, 602, { steps: 6 })
    await page.mouse.up()
    await page.waitForFunction((v) => window.minoky().view === v && !window.minoky().snapping, view)
  }
  const screen = (target) => page.waitForFunction((name) => window.minoky().screen === name, target)
  async function roundTrip() {
    await page.waitForFunction(() => window.minoky().forest && !window.minoky().passage)
    await shot('return-door')
    for (const returning of [true, false]) {
      const tag = returning ? 'return' : 'forward'
      await click('gate')
      await page.waitForFunction(() => !!window.minoky().passage)
      for (const d of [-1.9, -0.4, 0.45, 1.35]) {
        await page.waitForFunction((dist) => window.minoky().passage?.travel >= dist, d)
        await page.screenshot({ path: '.test-results/' + prefix + '-' + tag + d + '.png' })
      }
      await page.waitForFunction(() => window.minoky().passage?.exit > 0.14)
      await shot(tag + '-orbit')
      await page.waitForFunction(() => !window.minoky().passage)
      const result = await status()
      assert.equal(result.node, returning ? 'summit' : 'landing')
      assert.equal(result.inside, !returning)
      assert.equal(result.fold, 1)
      assert.equal(result.screen, 'playing')
      await shot(tag + '-arrived')
    }
    console.log('Pass — continuous portal round trip')
  }
  async function forestWalk() {
    await page.waitForFunction(() => window.minoky().forest && !window.minoky().arrival)
    await page.evaluate(() => (window.fast = true))
    await shot('clearing')
    const idle = () =>
      page.waitForFunction(() => {
        const s = window.minoky()
        return !s.moving && !s.busy && !s.snapping
      })
    async function action(key) {
      const s = await status()
      const [x, y] = s.handles[key === '-' ? 'wheel' : key] || s.targets[key]
      if (key === '-' || key === 'wheel') {
        const { axle, knob, wheel, right, down } = s.handles
        const direction = key === '-' ? -1 : 1
        await page.mouse.move(...knob)
        await page.mouse.down()
        for (let j = 1; j <= 8; j++) {
          const a = ((s.tree.shaft + (direction * j) / 8) * Math.PI) / 2
          await page.mouse.move(
            ...axle.map(
              (v, i) =>
                v +
                0.78 * ((right[i] - wheel[i]) * Math.cos(a) + (down[i] - wheel[i]) * Math.sin(a))
            )
          )
          if (j === 4)
            assert.ok(Math.abs((await status()).tree.shaft - s.tree.shaft - direction * 0.5) < 0.1)
        }
        await page.mouse.up()
      } else await page.touchscreen.tap(x, y)
      await page.waitForTimeout(80)
      await idle()
      const next = await status()
      if (key === 'wheel' || key === '-')
        assert.equal(next.tree.shaft, s.tree.shaft + (key === '-' ? -1 : 1))
      else if (key === 'dew')
        assert.notEqual(next.tree.water === null, s.tree.water === null, 'drop at ' + s.node)
      else assert.equal(next.node, key, JSON.stringify({ key, rest: next.rest, node: next.node }))
    }
    await click('leaf')
    assert.equal((await status()).moving, false)
    await action('wheel')
    await action('dew')
    await action('pool0')
    await action('-')
    await action('dew')
    const { targets } = await status()
    await page.touchscreen.tap(...targets.eastTip.map((v, i) => (v + targets.leafR[i]) / 2))
    await page.waitForTimeout(100)
    await idle()
    const perched = await status()
    assert.equal(perched.rest?.drive, 0)
    await page.mouse.move(...perched.handles.wheel)
    await page.mouse.down()
    await page.mouse.move(perched.handles.wheel[0] + 46, perched.handles.wheel[1], { steps: 5 })
    await page.mouse.up()
    assert.equal((await status()).busy, false)
    assert.equal((await status()).tree.shaft, perched.tree.shaft)
    await shot('bridge')
    await action('pool1')
    await action('wheel')
    await action('wheel')
    await shot('all-open')
    if (process.argv.includes('--detour')) {
      for (const view of [1, 2, 3, 0]) {
        await page.keyboard.press('ArrowRight')
        await page.waitForFunction(
          (v) => window.minoky().view === v && !window.minoky().snapping,
          view
        )
        await shot('forest-view-' + view)
      }
    }
    await action('dew')
    await action('pool1')
    await action('dew')
    await shot('cup')
    await action('dew')
    await action('pool2')
    await action('dew')
    assert.equal((await status()).tree.flowers, 7)
    if (process.argv.includes('--detour')) {
      await action('hollow')
      assert.equal((await status()).tree.found, true)
      await shot('hollow')
    }
    await shot('bloom')
    await action('arch')
    await page.waitForFunction(() => window.minoky().ending > 1.74)
    await shot('flowering')
    await page.waitForFunction(() => window.minoky().completed)
    assert.equal(await page.locator('button:visible').count(), 0)
    await action('crown')
    await shot('forest-end')
  }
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
  assert.equal(await page.locator('button:visible').count(), 0)
  await page.mouse.move(195, 535)
  await page.mouse.down()
  await screen('pause')
  await page.mouse.up()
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
  await page.keyboard.press('Escape')
  await page.locator('#restart').tap()
  await screen('playing')
  if (process.argv.includes('--forest')) {
    await page.keyboard.press('Escape')
    await page.locator('#mute').tap()
    await page.locator('#break .to-home').tap()
    await page.locator('#levels').tap()
    await page.locator('#forest').tap()
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    await forestWalk()
    await page.keyboard.press('Escape')
    await page.locator('#restart').tap()
    await wait('landing')
    assert.equal((await status()).tree.flowers, 0)
    await page.keyboard.press('Escape')
    await page.locator('#restart').tap()
    await wait('landing')
    assert.deepEqual(errors, [])
    console.log('Pass — fern bridges, water, safety interlock, bloom, replay and restart')
  } else if (process.argv.includes('--menu')) {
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
    const stairs = (await status()).targets
    await page.touchscreen.tap(...stairs.start.map((v, i) => (v + stairs.right[i]) / 2))
    await page.waitForFunction(() => !!window.minoky().rest)
    assert.ok((await status()).rest.stairs)
    assert.ok(Math.abs((await status()).rest.t - 0.5) < 0.06)
    await shot('stair-stop')
    await click('start')
    await wait('start')
    await click('right')
    await page.waitForFunction(() => window.minoky().world[1] > 0.4)
    await page.keyboard.press('Escape')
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
    await cross('left', 'near')
    await page.waitForTimeout(1100)
    await shot('plate')
    if (!landscape) await rotate(-1, 0)
    const { slider, top, bottom } = (await status()).handles
    await shot('rail')
    await page.touchscreen.tap(...slider)
    assert.equal((await status()).fold, 0)
    await page.mouse.move(...slider)
    await page.mouse.down()
    await page.mouse.move(top[0], top[1] * 0.76 + bottom[1] * 0.24, { steps: 5 })
    await shot('quarter')
    await page.mouse.move(top[0], (top[1] + bottom[1]) * 0.5, { steps: 5 })
    await shot('half')
    assert.ok(Math.abs((await status()).fold - 0.5) < 0.025)
    await page.mouse.up()
    await page.waitForFunction(() => !window.minoky().busy)
    await click('gate')
    assert.equal((await status()).moving, false)
    await page.mouse.move(...(await status()).handles.slider)
    await page.mouse.down()
    await page.mouse.move(...bottom, { steps: 8 })
    await page.mouse.up()
    await page.waitForFunction(() => window.minoky().fold === 1 && !window.minoky().busy)
    await shot('opened')
    if (!landscape) {
      const t = (await status()).targets
      await page.touchscreen.tap(...t.left.map((v, i) => (v + t.summit[i]) / 2))
      await page.waitForFunction(() => window.minoky().rest?.folding)
      await shot('upper-stair-stop')
      const grip = (await status()).handles
      await page.mouse.move(...grip.slider)
      await page.mouse.down()
      await page.mouse.move(...grip.top, { steps: 6 })
      await page.mouse.up()
      assert.equal((await status()).fold, 1)
      assert.equal((await status()).view, 0)
    }
    if (landscape) {
      await page.setViewportSize({ width: 1194, height: 672 })
      await page.waitForTimeout(300)
      await shot('departure')
    }
    await click('gate')
    if (record) {
      await page.waitForFunction(() => !!window.minoky().passage)
      for (let i = 0; i < 525; i++) {
        const done = await page.evaluate(() => {
          window.stepVideo()
          return window.minoky().forest && !window.minoky().arrival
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
    await forestWalk()
    assert.equal((await status()).inside, true)
    await shot('end')
    await page.keyboard.press('Escape')
    await page.locator('#restart').tap()
    await page.waitForFunction(() => window.minoky?.().node === 'landing')
    assert.equal((await status()).tree.flowers, 0)
    assert.equal((await status()).fold, 1)
    await page.reload()
    await page.waitForFunction(() => window.minoky?.().screen === 'home')
    assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true')
    await page.locator('#levels').tap()
    await shot('completed')
    assert.ok(await page.locator('#complete').isVisible())
    assert.ok(await page.locator('#forestComplete').isVisible())
    await page.locator('#crossing').tap()
    await page.waitForFunction(() => !!window.minoky().passage)
    assert.equal((await status()).fold, 1)
    await page.waitForFunction(() => window.minoky().forest && !window.minoky().arrival)
    await roundTrip()
    await page.keyboard.press('Escape')
    await page.locator('#break .to-home').tap()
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
