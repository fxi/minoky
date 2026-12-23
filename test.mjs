import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as C from './src/cube.js'
import { onWall, shadows, skyPlan, ringRadius as drumRadius, ringDepth, ringHalfWidth, ringHeight } from './src/sky.js'
import { profileHeight } from './src/slides.js'
import { sunlight } from './src/summer.js'
import { basinSun } from './src/basin.js'
import { domeFrame, skyDisc, summerDome } from './src/dome.js'
import { worlds } from './src/worlds.js'
import { angleFor } from './src/level.js'
import { lakeHeight } from './src/winter.js'
import { bearing, moonAt, platform, points as oak, ringRadius, turns } from './src/fall.js'

await mkdir('.test-results', { recursive: true })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5182, hmr: false } })
await vite.listen()
const [engine = 'chromium', executablePath] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'))
const sky = process.argv.includes('--sky') && !process.argv.includes('--cube')
const basin = process.argv.includes('--basin')
const ground = process.argv.includes('--ground') && !process.argv.includes('--cube')
const unpowered = process.argv.includes('--no-power')
const fall = process.argv.includes('--fall')
const spring = process.argv.includes('--spring') && !process.argv.includes('--cube')
const landscape = process.argv.includes('--landscape')
const season = ['winter', 'summer', 'spring', 'autumn', 'ground'].find((id) => process.argv.includes('--' + id))
const prefix = engine + (landscape ? '-wide' : '')
let browser
async function play() {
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
  const direct = ['cloister', 'taj', 'cube'].find((id) => process.argv.includes('--' + id))
  const solved =
    { cloister: ['ascent'], taj: ['ascent', 'cloister'], cube: ['ascent', 'cloister', 'taj'] }[direct] ?? []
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
  const practice = sky ? 'sky' : ground ? 'ground' : fall ? 'fall' : spring ? 'spring' : basin ? 'basin' : null
  const query = new URLSearchParams('test')
  if (practice) query.set(practice, '')
  if (ground && unpowered) query.set('power', 'off')
  await page.goto(vite.resolvedUrls.local[0] + '?' + query)
  await page.waitForFunction(() => window.minoky || !document.querySelector('#error').hidden)
  // Sample every rendered frame, including those between Playwright actions.
  await page.evaluate(() => {
    const world = document.getElementById('world')
    window.crossing = []
    function observe() {
      const { passage, inside, camera } = window.minoky()
      if (passage) {
        const { door, returning, travel, exit } = passage
        const plane = door.lunar
          ? (camera[0] - door.at[0]) * Math.sin(door.axis) + (camera[2] - door.at[2]) * Math.cos(door.axis)
          : camera[2] - door.z
        window.crossing.push({
          from: returning ? door.back : door.front,
          inside, travel, exit,
          distance: plane * (returning ? -1 : 1),
          stage: world.dataset.stage,
          level: world.dataset.scene,
        })
      }
      requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  })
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
  const arrived = async (scene) => {
    await page.waitForFunction((n) => window.minoky().scene === n && !window.minoky().arrival, scene)
    const frames = await page.evaluate(() => window.crossing.splice(0))
    assert.equal((await status()).inside, scene)
    if (!frames.length && direct === scene) return
    const changes = frames.filter((frame, i) => frame.inside !== frames[i - 1]?.inside)
    assert.deepEqual(changes.map((frame) => frame.inside), [frames[0]?.from, scene])
    assert.ok(changes[1].travel > 0 && changes[1].exit === 0, 'switch while walking')
    assert.ok(changes[1].distance <= 0.08, 'the camera reaches the doorway before pulling back')
    assert.ok(frames.some((frame) => frame.exit > 0.9), 'observe the pullback')
    for (const { inside, stage, level } of frames) {
      assert.equal(stage, inside)
      assert.equal(level, C.levelOf(inside))
    }
  }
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
    await click('mirrorLiftE')
    await wait('mirrorLiftE')
    const ride = await status()
    assert.equal(ride.handles.span.mode, 'carrier')
    await slide('span', 0)
    assert.ok(Math.abs((await status()).world[1] - ride.world[1] - 3) < 1e-5)
    await shot('taj-ride')
    await slide('span', 1)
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
    // The tomb door opens on The Cube.
    await click('tomb')
    await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
    await shot('taj-crossing')
  }

  // Visit the stage in front, turn the die until the sky faces the quay
  // the right way up, cross it and leave by its far door.
  async function cubeWalk() {
    await arrived('cube')
    await page.evaluate(() => (window.fast = true))
    await idle()
    await shot('cube-arrival')
    if (direct === 'cube') {
      await click(C.gate)
      await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
      await shot('cube-return')
      await arrived('taj')
      assert.equal((await status()).node, 'porch')
      await click('tomb')
      await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
      await shot('cube-forward')
      await page.evaluate(() => (window.fast = false))
      await page.waitForFunction(() => window.minoky().passage?.exit >= 0.9)
      await page.screenshot({ path: '.test-results/' + prefix + '-cube-covered.png' })
      await arrived('cube')
      assert.equal((await status()).node, C.start)
      await page.waitForFunction(() => window.minoky().cubeReveal === 1)
      await shot('cube-revealed')
      await page.evaluate(() => (window.fast = true))
    }
    // Pull a grip a quarter turn round its axis.
    const pull = async (kind) => {
      const { knob, end } = (await status()).handles[kind]
      await page.mouse.move(...knob)
      await page.mouse.down()
      await page.mouse.move(...knob.map((v, i) => (v + end[i]) / 2), { steps: 5 })
      await page.mouse.move(...end, { steps: 5 })
      await page.mouse.up()
      await idle()
    }
    // The fewest pulls that bring a stage to the quay the right way up.
    const bring = async (world) => {
      const index = C.stages.findIndex((stage) => stage.world === world)
      const { mechanism } = await status()
      const seen = new Map([[mechanism.die.join(), []]])
      const queue = [mechanism.die]
      for (const pose of queue) {
        if (C.facing(pose).upright && C.facing(pose).index === index) {
          for (const kind of seen.get(pose.join())) await pull(kind)
          break
        }
        for (const kind of C.axes) {
          const next = C.turned(pose, kind, 1)
          if (seen.has(next.join())) continue
          seen.set(next.join(), [...seen.get(pose.join()), kind])
          queue.push(next)
        }
      }
      const actual = (await status()).mechanism
      assert.deepEqual(C.facing(actual.die), { index, upright: true })
      assert.equal(C.open(actual), world === 'sky' && !C.unlocked(actual) ? -1 : index)
    }
    const enter = async (scene) => {
      const [x, y] = (await status()).targets.apron
      const [u, v] = (await status()).targets.summit
      // The middle of the doorway is ahead of the apron.
      await page.touchscreen.tap(x + (x - u) * 1.6, y + (y - v) * 1.6 - 30)
      await page.waitForFunction(() => window.minoky().passage?.travel >= 0.3)
      await shot('cube-enter-' + scene)
      if (['winter', 'spring', 'autumn', 'ground'].includes(scene)) {
        await page.waitForFunction(() => window.minoky().passage?.exit >= 0.5)
        await page.screenshot({ path: '.test-results/' + prefix + '-' + scene + '-reveal.png' })
      }
      await arrived(scene)
      await idle()
    }
    const leave = async () => {
      const { scene, view } = await status()
      const winter = scene === 'winter' && view === 0
      if (winter) await page.evaluate(() => (window.fast = false))
      await click('sill')
      if (winter) {
        for (const [key, travel] of [['seam', -1.94], ['parting', -1.47], ['open', -0.74]]) {
          await page.waitForFunction((d) => window.minoky().passage?.travel >= d, travel)
          await page.screenshot({ path: '.test-results/' + prefix + '-winter-' + key + '.png' })
        }
        await page.evaluate(() => (window.fast = true))
      }
      await arrived('cube')
      await idle()
    }
    const turn = async (view) => {
      for (let i = 0; i < 4 && (await status()).view !== view; i++) {
        await page.keyboard.press('ArrowLeft')
        await page.waitForFunction(() => !window.minoky().snapping)
      }
      assert.equal((await status()).view, view)
    }
    const go = async (node) => {
      await click(node)
      await idle()
      assert.equal((await status()).node, node, 'walk to ' + node)
    }
    const summerWalk = async () => {
      const seal = C.seal('summer')
      await shot('summer-arrival')
      assert.equal((await status()).handles[seal], undefined)
      const { width, height } = page.viewportSize()
      await turn(2)
      await shot('summer-sky')
      const frame = domeFrame(width, height, null, summerDome)
      const rear = angleFor(2) + worlds.summer.camera.offset
      const a = skyDisc(sunlight(0), rear, frame)
      const b = skyDisc(sunlight(1), rear, frame)
      await page.mouse.move(a.x, a.y - a.radius * 0.6)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y - b.radius * 0.6, { steps: 10 })
      await page.mouse.up()
      await idle()
      assert.equal((await status()).mechanism.sun, 1)
      await turn(0)
      await go('foot')
      await slide('sun', 3)
      await shot('summer-stairs')
      await go('west')
      await slide('sun', 2)
      await slide('shutter', 0)
      await slide('shutter', 1)
      await slide('shutter', 2)
      await shot('summer-slides')
      await go('westPeak')
      for (const key of ['sun', 'shutter']) assert.equal((await status()).handles[key].mode, 'locked')
      await shot('summer-pool')
      await go('elbow')
      await slide('sun', 4)
      await go('corner')
      assert.equal((await status()).handles.sun.mode, 'locked')
      await shot('summer-corner')
      await go('last')
      await slide('sun', 0)
      await slide('shutter', 0)
      await go('centre')
      await page.touchscreen.tap(...(await status()).handles[seal].knob)
      await idle()
      assert.equal((await status()).mechanism[seal], 1)
      await shot('summer-sealed')
      await go('last')
      await slide('sun', 4)
      await go('elbow')
      await slide('sun', 2)
      await slide('shutter', 2)
      await go('west')
      await slide('sun', 3)
      await go('foot')
      await slide('sun', 1)
      await go('boards')
      await leave()
    }
    const winterWalk = async () => {
      const join = async (view, a, b) => {
        await turn(view)
        await aligned(a, b)
        await shot('winter-' + a)
      }
      const descend = async (node, key) => {
        await click(node)
        await page.waitForFunction((height) => {
          const { moving, world } = window.minoky()
          return moving && Math.abs(world[1] - height) < 0.14
        }, lakeHeight)
        await page.screenshot({ path: '.test-results/' + prefix + '-winter-' + key + '.png' })
        await wait(node)
      }
      for (const key of ['stair', 'dial']) assert.equal((await status()).handles[key].mode, 'free')
      await shot('winter-arrival')
      if (direct === 'cube') {
        const { width, height } = page.viewportSize()
        for (const view of [1, 2, 3, 0]) {
          await turn(view)
          const { handles } = await status()
          for (const key of ['stair', 'dial']) {
            for (const [x, y] of [handles[key].start, handles[key].end])
              assert.ok(x > 0 && x < width && y > 0 && y < height, key + ' stays in view')
          }
          if (view) await shot('winter-dome-' + view)
        }
      }
      await go('quay')
      await join(2, 'quay', 'balcony')
      await go('middle')
      await turn(1)
      await page.touchscreen.tap(...(await status()).handles.stair.knob)
      await idle()
      assert.equal((await status()).mechanism.stair, 0)
      await shot('winter-stair')
      await descend('mirror', 'ice-line')
      await shot('winter-mirror')
      await slide('dial', 2)
      await go('court')
      await turn(3)
      await slide('stair', 2)
      await shot('winter-high')
      await go('high')
      assert.equal((await status()).handles.stair.mode, 'free')
      await page.touchscreen.tap(...(await status()).handles.stair.knob)
      await idle()
      assert.equal((await status()).mechanism.stair, 3)
      await shot('winter-deployed')
      await join(1, 'spur', 'rim')
      await go('toe')
      await click('spur')
      await idle()
      const seam = await status()
      assert.ok(['spur', 'rim'].includes(seam.node))
      for (const key of ['stair', 'dial']) assert.equal(seam.handles[key].mode, 'locked')
      await shot('winter-fan')
      for (const key of ['stair', 'dial']) {
        const { mode, knob } = (await status()).handles[key]
        assert.equal(mode, 'locked')
        await page.touchscreen.tap(...knob)
        await idle()
        assert.equal((await status()).mechanism[key], key === 'stair' ? 3 : 2)
      }
      await go('wheel')
      assert.equal((await status()).handles.stair.mode, 'free')
      assert.equal((await status()).handles.dial.mode, 'locked')
      await turn(0)
      await shot('winter-ring')
      await descend('abyss', 'well')
      await join(3, 'abyss', 'vault')
      const seal = C.seal('winter')
      const roof = await status()
      assert.equal(roof.handles[seal], undefined)
      // Aim towards the edge facing the approach, not the exact node.
      const disc = roof.targets.centre.map((v, i) => v + 0.16 * (roof.targets.landing[i] - v))
      await page.touchscreen.tap(...disc)
      await wait('centre')
      assert.equal((await status()).handles[seal].mode, 'free')
      await turn(0)
      await page.touchscreen.tap(...(await status()).handles[seal].knob)
      await idle()
      assert.equal((await status()).mechanism[seal], 1)
      await slide(seal, 0)
      await slide(seal, 1)
      await shot('winter-sealed')
      await turn(3)
      await go('wheel')
      assert.equal((await status()).handles[seal], undefined)
      await turn(1)
      await go('court')
      await slide('stair', 0)
      await go('mirror')
      assert.equal((await status()).mechanism.dial, 2)
      await turn(2)
      await go('boards')
      await turn(0)
      await shot('winter-home')
      await leave()
    }
    const visitSpring = async () => {
      await springWalk()
      await leave()
      assert.equal((await status()).node, 'apron')
      assert.equal((await status()).mechanism[C.seal('spring')], 1)
      await shot('cube-spring-lit')
      if (season === 'spring') {
        await enter('spring')
        const { mechanism } = await status()
        assert.equal(mechanism[C.seal('spring')], 1)
        assert.equal(mechanism.rack, 1)
        assert.equal(mechanism.powered, false)
        await leave()
      }
    }
    if (season) {
      await go('apron')
      await bring(season)
      if (season === 'ground') await shot('cube-ground-facing')
      await enter(season)
      if (season === 'winter') await winterWalk()
      else if (season === 'spring') await visitSpring()
      else if (season === 'autumn') {
        await fallWalk()
        await leave()
        await enter('autumn')
        assert.equal((await status()).mechanism.season, turns - 1)
        assert.equal((await status()).mechanism.seal_autumn, 1)
        await leave()
      } else if (season === 'ground') {
        await groundWalk(false)
        await leave()
        assert.equal((await status()).node, 'apron')
        await enter('ground')
        const state = await status()
        assert.equal(state.mechanism.seal_ground, 1)
        assert.equal(C.lampLevel(state, 'ground'), 0)
        await leave()
      } else await summerWalk()
      return
    }
    // A tap on a grip turns the die too. Orbit by hand and back.
    await page.touchscreen.tap(...(await status()).handles.tip.knob)
    await idle()
    assert.notDeepEqual((await status()).mechanism.die, C.initialCube().die)
    await shot('cube-turned')
    const { width, height } = page.viewportSize()
    await page.mouse.move(width * 0.2, height * 0.93)
    await page.mouse.down()
    await page.mouse.move(width * 0.2 + Math.min(width * 0.4, 300), height * 0.93, { steps: 6 })
    await page.mouse.up()
    await page.waitForFunction(() => window.minoky().view === 1 && !window.minoky().snapping)
    await shot('cube-side')
    for (const view of [2, 3, 0]) {
      await turn(view)
      const { targets, handles } = await status()
      for (const [x, y] of [targets.gate, targets.middle, ...Object.values(handles).map((h) => h.knob)])
        assert.ok(x > 0 && x < width && y > 0 && y < height, 'stairs and grips stay in view')
    }
    await click('middle')
    await wait('middle')
    await shot('cube-stairs')
    await click('apron')
    await wait('apron')
    await shot('cube-parvis')
    if (direct === 'cube') {
      await page.mouse.move(width / 2, height / 2)
      await page.mouse.wheel(0, 250)
      await page.waitForFunction(() => window.minoky().zoom < 0.9)
      // The zoom value changes on input. Targets use the next rendered camera.
      await shot('cube-descent')
      await click('landing')
      await wait('landing')
      await page.keyboard.press('0')
      await page.waitForFunction(() => window.minoky().zoom === 1)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      await click('apron')
      await wait('apron')
    }
    // An upright Sky shows clouds alone until all five connections are live.
    await bring('sky')
    await shot('cube-sky-shut')
    await click('stage4')
    await idle()
    assert.equal((await status()).scene, 'cube')
    // Solve one face before the generator, then revisit its lit switch.
    const first = 'autumn'
    for (const world of [first, ...C.sealed.filter((name) => name !== first)]) {
      await bring(world)
      await enter(world)
      if (world === 'spring') {
        await visitSpring()
        await bring(first)
        await enter(first)
        assert.equal(C.lampLevel(await status(), first), 1)
        await shot('cube-autumn-powered')
        await leave()
        continue
      }
      if (world === 'summer') {
        await summerWalk()
        continue
      }
      if (world === 'winter') {
        await winterWalk()
        if (direct === 'cube') {
          for (const view of [1, 2, 3]) {
            await enter(world)
            await turn(view)
            assert.equal((await status()).mechanism[C.seal('winter')], 1)
            await leave()
          }
        }
        continue
      }
      if (world === first) {
        await fallWalk()
        await page.waitForFunction(() => !window.minoky().contact)
        const state = await status()
        assert.equal(state.mechanism[C.seal(first)], 1)
        assert.equal(C.lampLevel(state, first), 0)
      } else if (world === 'ground') {
        await groundWalk(true)
        assert.ok(C.unlocked((await status()).mechanism))
      }
      await shot('cube-' + world)
      await leave()
    }
    await bring('sky')
    await enter('sky')
    await skyWalk()
    await click('exit')
    await page.waitForFunction(() => window.minoky().passage?.travel >= 0.4)
    await shot('cube-through')
    await arrived('ascent')
    assert.equal((await status()).node, 'start')
    assert.equal(await page.evaluate(() => localStorage.getItem('minoky.cube')), 'yes')
    await shot('cube-home')
  }

  async function springWalk() {
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    await screen('playing')
    await page.evaluate(() => (window.fast = true))
    const go = async (node) => {
      await click(node)
      await idle()
      assert.equal((await status()).node, node, 'walk to ' + node)
    }
    const turn = async (view) => {
      await page.keyboard.press('ArrowRight')
      await idle()
      assert.equal((await status()).view, view)
    }
    const tapGrip = async (kind) => {
      await page.touchscreen.tap(...(await status()).handles[kind].knob)
      await idle()
    }
    await shot('spring-start')
    assert.equal((await status()).scene, 'spring')
    assert.equal((await status()).node, 'boards')
    assert.equal((await status()).mechanism[C.seal('spring')], 0)
    assert.equal((await status()).handles.rack.mode, 'locked')
    await tapGrip('rack')
    assert.equal((await status()).mechanism.rack, 0)
    await slide('sluice', 1)
    assert.deepEqual((await status()).mechanism.supply, [])
    assert.deepEqual((await status()).mechanism.runs, [])
    await shot('spring-open')
    assert.equal((await status()).handles.rack.mode, 'locked')
    await turn(1)
    await page.waitForFunction(() => window.minoky().mechanism.shower?.age > 0.6)
    await shot('spring-first-rain')
    await page.waitForFunction(() => window.minoky().mechanism.runs.length)
    assert.equal((await status()).mechanism.shower?.stop, null)
    await shot('spring-fill')
    await page.waitForFunction(() => window.minoky().mechanism.powered)
    await page.waitForFunction(() => !window.minoky().mechanism.shower)
    assert.equal((await status()).mechanism.powered, true)
    await shot('spring-loop')
    assert.equal((await status()).handles.rack.mode, 'free')
    await tapGrip('rack')
    assert.equal((await status()).mechanism.rack, 1)
    await shot('spring-stair')
    const { foot, head } = (await status()).targets
    await page.touchscreen.tap(...foot.map((v, i) => (v + head[i]) / 2))
    await idle()
    assert.ok((await status()).rest?.flight)
    assert.equal((await status()).mechanism[C.seal('spring')], 0)
    await shot('spring-half')
    assert.equal((await status()).handles.rack.mode, 'locked')
    await tapGrip('rack')
    assert.equal((await status()).mechanism.rack, 1)
    await turn(2)
    await shot('spring-rear')
    await page.waitForFunction(() => {
      const { supply, runs, overflow, speed } = window.minoky().mechanism
      return !supply.length && !runs.length && !overflow.length && speed === 0
    })
    await shot('spring-drained')
    assert.equal((await status()).mechanism.powered, false)
    const breaker = C.seal('spring')
    assert.equal((await status()).handles[breaker], undefined)
    await go('disc')
    assert.equal((await status()).mechanism[breaker], 0)
    assert.equal((await status()).handles[breaker].mode, 'locked')
    await shot('spring-disc')
    await turn(3)
    await shot('spring-west')
    await turn(0)
    await shot('spring-disc-dry')
    assert.equal((await status()).mechanism.speed, 0)
    await tapGrip(breaker)
    assert.equal((await status()).mechanism[breaker], 0)
    await turn(1)
    await page.waitForFunction(() => window.minoky().mechanism.powered)
    assert.equal((await status()).handles[breaker].mode, 'free')
    await shot('spring-ready')
    await tapGrip(breaker)
    assert.equal((await status()).mechanism[breaker], 1)
    await page.waitForFunction(() => !window.minoky().contact)
    assert.equal(C.lampLevel(await status(), 'spring', C.stages.length - 1), 1)
    await shot('spring-connected')
    await turn(2)
    assert.equal((await status()).mechanism[breaker], 1)
    assert.equal((await status()).mechanism.powered, false)
    await turn(3)
    await turn(0)
    if (!spring) return
    await go('boards')
    await tapGrip('sluice')
    await turn(1)
    await page.waitForFunction(() => window.minoky().mechanism.supply.length)
    await page.waitForFunction(() => {
      const m = window.minoky().mechanism
      return !m.shower && !m.supply.length
    })
    assert.equal((await status()).handles.rack.mode, 'locked')
    await tapGrip('sluice')
    await page.waitForFunction(() => window.minoky().mechanism.powered)
    await slide('rack', 0)
    await tapGrip('sluice')
    await page.waitForFunction(() => window.minoky().mechanism.runs.length === 0)
    await shot('spring-bypass')
    assert.equal((await status()).handles.rack.mode, 'locked')
    assert.equal((await status()).mechanism.sluice, 0)
    await click('sill')
    await arrived('cube')
    for (const id of ['ascent', 'cloister', 'taj', 'cube'])
      assert.equal(await page.evaluate((id) => localStorage.getItem('minoky.' + id), id), null)
    assert.deepEqual(errors, [])
    console.log('Pass — Spring practice in', engine, (await status()).backend)
  }

  async function basinWalk() {
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    await screen('playing')
    await page.evaluate(() => (window.fast = true))
    await shot('basin-start')
    const { width, height } = page.viewportSize()
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.wheel(0, 250)
    await page.waitForFunction(() => window.minoky().zoom < 0.9)
    await shot('basin-wide')
    await page.mouse.wheel(0, -800)
    await page.waitForFunction(() => window.minoky().zoom > 1.7)
    await shot('basin-close')
    await page.keyboard.press('0')
    await page.waitForFunction(() => window.minoky().zoom === 1)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const go = async (node) => {
      await click(node)
      await idle()
      assert.equal((await status()).node, node, 'walk to ' + node)
    }
    await go('lip')
    await click('disc')
    await idle()
    assert.equal((await status()).node, 'lip')
    assert.equal((await status()).mechanism.shutter, 1)
    await slide('shutter', 2)
    await shot('basin-open')
    const turn = async (view) => {
      await page.keyboard.press('ArrowRight')
      await idle()
      assert.equal((await status()).view, view)
    }
    // A swipe on the moon should orbit, including the old solar target.
    const frame = domeFrame(width, height)
    const x = frame.x + frame.radius * 0.55, y = frame.y - frame.radius * 0.58
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + Math.min(width * 0.46, 310) * 0.75, y, { steps: 6 })
    await page.mouse.up()
    await idle()
    assert.equal((await status()).view, 1)
    assert.equal((await status()).mechanism.sun, 0)
    await shot('basin-side')
    await turn(2)
    await shot('basin-dawn')
    const yaw = angleFor(2) + worlds.basin.camera.offset
    const a = skyDisc(basinSun(0), yaw, frame)
    const b = skyDisc(basinSun(2), yaw, frame)
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(b.x, b.y, { steps: 12 })
    await page.mouse.up()
    await idle()
    assert.equal((await status()).mechanism.sun, 2)
    await shot('basin-sun')
    await turn(3)
    await shot('basin-west')
    await turn(0)
    await shot('basin-noon')
    const { lip, crest } = (await status()).targets
    await page.touchscreen.tap(...lip.map((v, i) => (v + crest[i]) / 2))
    await idle()
    assert.equal((await status()).rest?.air, true)
    await shot('basin-cross')
    await go('crest')
    for (const key of ['sun', 'shutter']) {
      const { knob, mode } = (await status()).handles[key]
      assert.equal(mode, 'locked')
      await page.touchscreen.tap(...knob)
      await idle()
      assert.equal((await status()).mechanism[key], 2)
    }
    await turn(1)
    await turn(2)
    await page.touchscreen.tap(b.x, b.y)
    await idle()
    assert.equal((await status()).mechanism.sun, 2)
    await turn(3)
    await turn(0)
    await go('disc')
    await shot('basin-east')
    await slide('shutter', 0)
    await slide('sun', 4)
    await shot('basin-retracted')
    await slide('shutter', 2)
    await slide('sun', 2)
    await go('summit')
    await go('start')
    assert.equal(await page.evaluate(() => localStorage.getItem('minoky.cube')), null)
    assert.deepEqual(errors, [])
    console.log('Pass — basin in', engine, (await status()).backend)
  }

  async function fallWalk() {
    await page.evaluate(() => (window.fast = true))
    await idle()
    await shot('fall-green')
    for (const view of [1, 2, 3, 0]) {
      await page.keyboard.press('ArrowRight')
      await idle()
      assert.equal((await status()).view, view)
      assert.equal((await status()).mechanism.season, 0)
    }
    const { boards: start, foot } = (await status()).targets
    const pitch = worlds.autumn.camera.elevation
    const yaw = angleFor(0) + worlds.autumn.camera.offset
    const px = (foot[0] - start[0]) / ((oak.boards[2] - oak.foot[2]) * Math.sin(yaw))
    const cx = start[0] + platform[2] * px * Math.sin(yaw)
    const cy = start[1] - platform[2] * px * Math.cos(yaw) * Math.sin(pitch)
    const rim = quarter => {
      const a = quarter * Math.PI / 2
      return [cx + px * ringRadius * Math.sin(a), cy + px * ringRadius * Math.sin(pitch) * Math.cos(a)]
    }
    await page.touchscreen.tap(cx, cy - 8 * px)
    await page.touchscreen.tap(...rim(0))
    await idle()
    assert.equal((await status()).mechanism.season, 1)
    await page.mouse.move(...rim(0))
    await page.mouse.down()
    for (let i = 1; i <= (turns - 1) * 6; i++) {
      await page.mouse.move(...rim(i / 6))
      if (i === 18) await shot('fall-amber')
      if (i === 42) await shot('fall-rust')
    }
    await page.mouse.up()
    await page.waitForFunction(() => window.minoky().mechanism.gust === 1)
    await shot('fall-bare')
    await click('crown')
    await idle()
    assert.equal((await status()).node, 'crown')
    await page.touchscreen.tap(...(await status()).targets.tip)
    await idle()
    assert.equal((await status()).scene, 'autumn')
    await page.touchscreen.tap(...rim(0))
    assert.equal((await status()).handles.season.mode, 'locked')
    await rotate(1, 1)
    await aligned('spur', 'far')
    await shot('fall-join')
    const [x, y] = moonAt(bearing)
    await page.touchscreen.tap(cx + x * px, cy - (y - platform[1] * Math.cos(pitch)) * px)
    await page.waitForFunction(() => window.minoky().passage?.travel > -1)
    await shot('fall-threshold')
    await arrived('moon')
    assert.equal((await status()).node, 'landing')
    await shot('fall-rotunda')
    await click('centre')
    await idle()
    await page.touchscreen.tap(...(await status()).handles.seal_autumn.knob)
    await idle()
    assert.equal((await status()).mechanism.seal_autumn, 1)
    await shot('fall-lamp')
    await click('door')
    await page.waitForFunction(() => window.minoky().passage?.travel > -1)
    await shot('fall-oak')
    await arrived('autumn')
    assert.equal((await status()).node, 'tip')
    await shot('fall-return')
    await click('boards')
    await idle()
    assert.equal((await status()).node, 'boards')
    await page.touchscreen.tap(...rim(0))
    await idle()
    assert.equal((await status()).mechanism.season, turns - 1)
  }
  if (fall) {
    await fallWalk()
    assert.equal(await page.evaluate(() => localStorage.getItem('minoky.cube')), null)
    assert.deepEqual(errors, [])
    console.log('Pass — Fall in', engine, (await status()).backend)
    return
  }
  async function skyWalk() {
    await page.evaluate(() => (window.fast = true))
    await idle()
    const { width, height } = page.viewportSize()
    const px = Math.min(width / 24.5, height / 19.5)
    const pitch = worlds.sky.camera.elevation
    const rim = (a, r = drumRadius, drop = 0) => [width / 2 + px * r * Math.sin(a),
      height / 2 + px * (1.45 + (drop - ringHeight) * Math.cos(pitch) + r * Math.sin(pitch) * Math.cos(a))]
    const set = async hour => {
      const delta = hour - (await status()).mechanism.hour
      const a = Math.PI / 2
      await page.mouse.move(...rim(a))
      await page.mouse.down()
      for (let i = 1; i <= 6 * Math.abs(delta); i++)
        await page.mouse.move(...rim(a + Math.sign(delta) * i * Math.PI / 36))
      await page.mouse.up()
      await idle()
      assert.equal((await status()).mechanism.hour, hour)
    }
    const go = async key => {
      await click(key)
      await idle()
      assert.equal((await status()).node, key, 'walk to ' + key)
    }
    async function brightness(points) {
      const png = await page.screenshot({ scale: 'css' })
      return page.evaluate(async ([data, points]) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        return points.map(([x, y, radius]) => {
          const n = 2 * radius + 1
          ctx.drawImage(image, Math.round(x) - radius, Math.round(y) - radius, n, n, 0, 0, n, n)
          const pixels = ctx.getImageData(0, 0, n, n).data
          return pixels.reduce((sum, v, i) => sum + (i % 4 === 3 ? 0 : v), 0) / (3 * n * n)
        })
      }, [png.toString('base64'), points])
    }
    // At 16:00 compare the pillar, open light through the oculus, and
    // the silhouette immediately above and across the landing edge.
    // At 08:00 the opposite pillar covers the open patch too. Compare
    // its tone to a tread in sunlight and one crossing into its shadow.
    async function balconyLight() {
      const yaw = angleFor(0) + worlds.sky.camera.offset
      const { targets, mechanism } = await status()
      const [bx, by] = targets.balcony
      function patch(p, hour, dx, dy, radius = 2) {
        const [x, y, z] = onWall(shadows[0], p, hour).map((v, i) => v - skyPlan.balcony[i])
        return [
          bx + px * ((x + dx) * Math.cos(yaw) - z * Math.sin(yaw)),
          by + px * (((x + dx) * Math.sin(yaw) + z * Math.cos(yaw)) * Math.sin(pitch) - (y + dy) * Math.cos(pitch)),
          radius,
        ]
      }
      const points = [[0, -0.7], [0, 1.32], [-0.18, 0.36], [-0.18, 0]].map(([dx, dy]) =>
        patch(skyPlan.balcony, 5, dx, dy))
      if (mechanism.hour === 1) for (const i of [6, 10])
        points.push(patch(shadows[0].at(i), 1, 0, -profileHeight / 2, 1))
      return brightness(points)
    }
    await shot('sky-dawn')
    if (sky) {
      // Tap low on the front scale, outside the reach of the top face.
      await page.touchscreen.tap(...rim(0, drumRadius + ringHalfWidth, 0.85 * ringDepth))
      await idle()
      assert.equal((await status()).mechanism.hour, 1)
      // Cross the first full extension, then reverse before releasing.
      await page.mouse.move(...rim(0))
      await page.mouse.down()
      for (let i = 1; i <= 26; i++) await page.mouse.move(...rim(i * Math.PI / 36))
      assert.ok((await status()).mechanism.hour > 5)
      for (let i = 25; i >= 6; i--) await page.mouse.move(...rim(i * Math.PI / 36))
      await page.mouse.up()
      await idle()
      assert.equal((await status()).mechanism.hour, 2)
      assert.equal((await status()).mechanism.risen, false)
    }
    await set(5)
    await shot('sky-afternoon')
    // The inner scale is visible through the oculus from the pier.
    // At the first landing the same screen position is solid concrete.
    const throughEye = rim(Math.PI + 0.47, drumRadius - ringHalfWidth, 0.39 * ringDepth)
    if (sky) {
      await page.touchscreen.tap(...throughEye)
      await idle()
      assert.equal((await status()).mechanism.hour, 6, 'turn the exposed ring through the oculus')
      await page.mouse.wheel(0, 250)
      await page.waitForFunction(() => window.minoky().zoom < 0.9)
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('ArrowRight')
        await idle()
        await shot('sky-orbit-' + i)
        if (landscape && i === 1) {
          // Clear dusk sky beside the slotted wall, where the old disc appeared.
          const scale = px * (await status()).zoom
          const [dusk] = await brightness([[width / 2 - 9.2 * scale, height / 2 - 3.6 * scale, 2]])
          assert.ok(dusk < 195, 'unexpected bright disc at sunset, brightness ' + dusk)
        }
      }
      await page.mouse.wheel(0, -800)
      await page.waitForFunction(() => window.minoky().zoom > 1.7)
      await shot('sky-close')
      await page.keyboard.press('0')
      await page.waitForFunction(() => window.minoky().zoom === 1)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      await set(5)
      const { foot, balcony } = (await status()).targets
      await page.touchscreen.tap(...foot.map((v, k) => (v + balcony[k]) / 2))
      await idle()
      assert.equal((await status()).handles.hour.mode, 'locked')
      await page.touchscreen.tap(...rim(Math.PI / 2))
      assert.equal((await status()).mechanism.hour, 5)
    }
    await go('balcony')
    if (sky) {
      for (const p of [throughEye, rim(Math.PI), rim(Math.PI - 0.64, drumRadius - ringHalfWidth, ringDepth / 2)]) {
        await page.touchscreen.tap(...p)
        await idle()
        assert.equal((await status()).mechanism.hour, 5, 'the tower covers the rear scale at ' + p)
      }
    }
    const afternoon = sky && await balconyLight()
    await set(1)
    await shot('sky-shadow')
    if (sky) {
      const morning = await balconyLight()
      assert.ok(afternoon[1] - afternoon[0] > 30, 'Pillar missing at 16:00 ' + afternoon)
      for (const sample of afternoon.slice(2))
        assert.ok(Math.abs(sample - afternoon[0]) < 26, 'Discontinuity between cat and pillar ' + afternoon)
      assert.ok(afternoon[1] - morning[1] > 30, 'Wall shadow did not move at 08:00 ' + morning)
      for (const sample of morning.slice(4))
        assert.ok(Math.abs(sample - morning[1]) < 25, 'Treads and pillar have different shadows ' + morning)
    }
    await go('east')
    await set(2)
    await go('west')
    await set(5)
    await go('court')
    await set(4)
    await shot('sky-rain')
    await set(3)
    await go('noon')
    await set(1)
    await go('corner')
    await shot('sky-bend')
    await page.touchscreen.tap(...rim(Math.PI / 2))
    assert.equal((await status()).handles.hour.mode, 'locked')
    if (sky) {
      await go('dusk')
      await page.keyboard.press('ArrowRight')
      await idle()
      // The sky stays blue around the gate when crossing noon in either direction.
      const scale = Math.max(px, height / 29)
      for (const hour of [2, 3, 2]) {
        await set(hour)
        const x = hour === 2 ? -5.5 : 0.6
        const [sky] = await brightness([[width / 2 + x * scale, height / 2 - 7.9 * scale, 2]])
        assert.ok(sky < 200, 'unexpected bright disc near the gate at stop ' + (hour + 1))
      }
      await page.keyboard.press('ArrowLeft')
      await idle()
    }
    await go('ridge')
    await set(6)
    if (!sky) await go('spur')
    await page.keyboard.press('ArrowRight')
    await idle()
    if (sky) await go('spur')
    await aligned('spur', 'near')
    await shot('sky-join')
    // The far side of the ring projects through the bottom of the sun.
    // Tap there to approach, then enter without turning the camera.
    const [x, y] = (await status()).targets.portal
    const lowerSun = [x, y - 0.6 * px * Math.cos(pitch)]
    if (sky) {
      await page.touchscreen.tap(...lowerSun)
      await idle()
      assert.equal((await status()).mechanism.hour, 6)
      assert.equal((await status()).node, 'crown')
    } else await go('crown')
    await page.waitForFunction(() => window.minoky().mechanism.sunlight === 1)
    await shot('sky-gate')
    if (sky) {
      await page.mouse.click(...lowerSun)
      assert.ok((await status()).arrival)
    } else await click('portal')
    await arrived('sun')
    await shot('sky-sun')
    if (sky) {
      await click('door')
      await arrived('sky')
      await page.keyboard.press('ArrowRight')
      await idle()
      await go('ridge')
      await set(1)
      await go('noon')
      await set(3)
      await go('court')
      await set(5)
      await go('refuge')
      await set(2)
      await go('east')
      await set(1)
      await go('balcony')
      await set(5)
      await go('boards')
      await click('sill')
      await arrived('cube')
    }
  }
  if (sky) {
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    await screen('playing')
    await skyWalk()
    assert.equal(await page.evaluate(() => localStorage.getItem('minoky.cube')), null)
    assert.deepEqual(errors, [])
    console.log('Pass — Sky practice in', engine, (await status()).backend)
    return
  }
  async function groundWalk(power) {
    await page.evaluate(() => (window.fast = true))
    await idle()
    assert.equal((await status()).scene, 'ground')
    assert.equal(C.connected((await status()).mechanism), power)
    const go = async (node, black = false) => {
      if (black) {
        const { width, height } = page.viewportSize()
        await page.touchscreen.tap(width / 2, height * 0.8)
      } else await click(node)
      await idle()
      await shot('descent-' + node)
      assert.equal((await status()).node, node, 'walk to ' + node)
    }
    await shot('descent-start')
    for (const node of ['edge', 'landing', 'echo', 'hollow', 'deep', 'centre']) await go(node, true)
    await page.touchscreen.tap(...(await status()).handles.seal_ground.knob)
    await idle()
    await page.waitForFunction(() => !window.minoky().contact)
    assert.equal((await status()).mechanism.seal_ground, 1)
    await shot('descent-switch')
    assert.equal(C.lampLevel(await status(), 'ground'), Number(power))
    if (power) {
      await go('westLip')
      for (const [view, node] of [[1, 'westGap'], [0, 'westEnd'], [3, 'boards']]) {
        await page.keyboard.press(view === 1 ? 'ArrowRight' : 'ArrowLeft')
        await idle()
        assert.equal((await status()).view, view)
        await shot('descent-view-' + view)
        await go(node)
      }
    } else {
      const { width, height } = page.viewportSize()
      await page.touchscreen.tap(width / 2, height * 0.2)
      await page.waitForFunction(() => {
        const { moving, targets, cat } = window.minoky()
        return moving && targets.centre[1] - cat[1] > 500
      })
      await shot('descent-ascent')
      await idle()
      assert.equal((await status()).node, 'boards')
    }
  }
  if (ground) {
    if (landscape) await page.setViewportSize({ width: 1200, height: 805 })
    await groundWalk(!unpowered)
    await click('sill')
    await arrived('cube')
    await shot('descent-quay')
    assert.equal(C.open((await status()).mechanism), 5)
    assert.equal(await page.evaluate(() => localStorage.getItem('minoky.cube')), null)
    assert.deepEqual(errors, [])
    console.log('Pass — Ground in', engine, (await status()).backend)
    return
  }
  if (spring) return springWalk()
  if (basin) return basinWalk()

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
    '04The Cube',
  ])
  assert.equal(await page.locator('#ascent').isEnabled(), true)
  assert.equal(await page.locator('#cloister').isEnabled(), solved.includes('ascent'))
  assert.equal(await page.locator('#taj').isEnabled(), solved.includes('cloister'))
  assert.equal(await page.locator('#cube').isEnabled(), solved.includes('taj'))
  assert.equal(await page.locator('#soon span').count(), 6)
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
    // A menu selection replaces motion immediately, before the next draw.
    await page.waitForFunction((name) => window.minoky().inside === name, direct)
    if (landscape) await page.setViewportSize({ width: 1194, height: 672 })
    if (direct === 'cloister') await cloisterWalk()
    if (direct !== 'cube') await tajWalk()
    await cubeWalk()
    assert.deepEqual(errors, [])
    if (season) console.log('Pass — ' + season + ' round trip')
    else console.log('Pass — title, credits, pause switch, then from ' + direct + ' up The Cube to The Ascent')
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
    await cubeWalk()
    // All four levels now show as solved.
    await page.keyboard.press('Escape')
    await screen('pause')
    await page.locator('.to-home').tap()
    await page.locator('#levels').tap()
    assert.equal(await page.locator('#named svg[aria-label=Completed]').count(), 4)
    await shot('levels-solved')
    assert.deepEqual(errors, [])
    console.log('Pass — full route: title, credits, Ascent, Cloister, The Taj Mahal and The Cube back to The Ascent')
  }
}

try {
  await play()
} finally {
  await browser?.close()
  await vite.close()
}
