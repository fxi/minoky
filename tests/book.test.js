import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { filename, index } from '../tools/book/layout.mjs'
import { plates } from '../tools/book/plates.mjs'
import { shots } from '../tools/book/shots.mjs'
import { worlds } from '../src/worlds.js'

test('the illustrated index and its source links match the current plates', async () => {
  assert.equal(await readFile('design/README.md', 'utf8'), index())
  for (const plate of plates) {
    for (const id of [plate.hero, ...plate.details.map(([name]) => name)]) {
      const shot = shots[id]
      if (shot.file) {
        assert.ok((await readFile(shot.file)).length)
        continue
      }
      const { points } = worlds[shot.world]
      assert.ok(points[shot.node], id)
      const keys = Array.isArray(shot.centre) ? shot.centre.slice(0, 2) : [shot.centre ?? shot.node]
      for (const key of keys) assert.ok(points[key], id)
    }
    for (const key of plate.code) {
      const [module, symbol] = key.split('.')
      assert.match(await readFile('src/' + module + '.js', 'utf8'), new RegExp('\\b' + symbol + '\\b'))
    }
    for (const path of ['design/', 'design/thumbs/']) {
      const data = await readFile(path + filename(plate))
      assert.equal(data.toString('ascii', 8, 12), 'WEBP')
    }
  }
})
