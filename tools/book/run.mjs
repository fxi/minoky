import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { shots } from './shots.mjs'
import { plates } from './plates.mjs'
import { filename, index, layout } from './layout.mjs'

const flags = process.argv.slice(2)
const chosen = flags.filter(arg => !arg.startsWith('--')).map(Number)
const selected = chosen.length ? chosen.map(i => plates[i - 1]) : plates
if (selected.some(p => !p)) throw Error('Choose a plate number from 01 to ' + plates.length)
for (const p of plates) {
  for (const key of p.code) {
    const [file, symbol] = key.split('.')
    const source = await readFile('src/' + file + '.js', 'utf8')
    if (!new RegExp('\\b' + symbol + '\\b').test(source)) throw Error('Missing source ' + key)
  }
}

const decode = data => Buffer.from(data.split(',')[1], 'base64')
const size = { width: 2400, height: 1600 }
async function exportPlate(sheet, plate, snap) {
  const images = {}
  for (const name of [plate.hero, ...plate.details.map(d => d[0])]) {
    const shot = shots[name]
    if (shot.file) images[name] = 'data:image/webp;base64,' + (await readFile(shot.file)).toString('base64')
    else images[name] = name === plate.hero ? await snap(shot, 1440, 1056) : await snap(shot, 900, 660)
  }
  await sheet.setContent(layout(plate, images))
  await sheet.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
    for (const el of document.querySelectorAll('header, article, section div, .line')) {
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        throw Error('Text overflow in ' + el.textContent)
    }
  })
  const png = await sheet.screenshot()
  const [page, thumb] = await sheet.evaluate(async data => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + data
    await img.decode()
    return [1, 0.2].map(scale => {
      const canvas = document.createElement('canvas')
      canvas.width = img.width * scale
      canvas.height = img.height * scale
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/webp', scale === 1 ? 0.94 : 0.87)
    })
  }, png.toString('base64'))
  const file = filename(plate)
  await writeFile('design/' + file, decode(page))
  await writeFile('design/thumbs/' + file, decode(thumb))
  console.log(file)
}

const server = await createServer({ server: { host: '127.0.0.1', port: 5220, hmr: false } })
let browser
try {
  await server.listen()
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const executablePath = process.env.CHROME_PATH ?? (!existsSync(chromium.executablePath()) && existsSync(chrome) ? chrome : undefined)
  browser = await chromium.launch({ executablePath })
  const page = await browser.newPage({ viewport: size })
  const errors = []
  page.on('console', m => {
    if (m.type() === 'error') errors.push(Error(m.text()))
    if (m.type() === 'warning') console.warn(m.text().slice(0, 300))
  })
  page.on('pageerror', e => { errors.push(e); console.error(e) })
  await page.addInitScript(() => {
    let seed = 150
    Math.random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  })
  const modes = new URLSearchParams()
  if (flags.includes('--webgl')) modes.set('webgl', '1')
  if (flags.includes('--proof') || selected.some(p => shots[p.hero].world === 'fall')) modes.set('fall', '1')
  await page.goto(server.resolvedUrls.local[0] + 'tools/book/?' + modes)
  await page.waitForFunction(() => window.capture, undefined, { timeout: 60000 })
  const snap = (shot, w, h, measure) => page.evaluate(args => window.capture(...args), [shot, w, h, measure])
  if (flags.includes('--measure')) {
    for (const [world, node, span] of [
      ['ascent','left',13], ['cloister','wallTop',14], ['taj','quay',20], ['cube','summit',14], ['winter','shaft',9], ['summer','boards',29],
    ]) console.log(world, await snap({ world, node, span }, 1194, 672, true))
  } else if (flags.includes('--proof')) {
    const dir = '.test-results/book'
    await mkdir(dir, { recursive: true })
    for (const [name, shot] of Object.entries(shots)) {
      if (flags.includes('--fall') && !['fall', 'moon'].includes(shot.world)) continue
      if (flags.includes('--spring') && shot.world !== 'spring') continue
      if (flags.includes('--basin') && shot.world !== 'basin') continue
      if (flags.includes('--theatre') && !['winter', 'cube'].includes(shot.world)) continue
      if (flags.includes('--summer') && shot.world !== 'summer') continue
      if (!shot.file) await writeFile(dir + '/' + name + '.webp', decode(await snap(shot, 900, 660)))
    }
  } else {
    await mkdir('design/thumbs', { recursive: true })
    const sheet = await browser.newPage({ viewport: size })
    for (const plate of selected) await exportPlate(sheet, plate, snap)
    await writeFile('design/README.md', index())
  }
  if (errors.length) throw errors[0]
} finally {
  await browser?.close()
  await server.close()
}
