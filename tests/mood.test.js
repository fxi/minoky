import test from 'node:test'
import assert from 'node:assert/strict'
import { createMood } from '../src/mood.js'

const dt = 0.1
// Runs the mood for a while and gathers every level that was reached.
function run(mood, seconds, moving = false, near = false, level = true) {
  const seen = { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0, voices: [] }
  let last
  for (let t = 0; t < seconds; t += dt) {
    last = mood.update(dt, moving, near, level)
    for (const key of ['sit', 'groom', 'beg', 'sleep', 'rub']) seen[key] = Math.max(seen[key], last[key])
    if (last.voice) seen.voices.push(last.voice)
  }
  return { seen, last }
}

test('an idle cat sits, keeps busy, then falls asleep', () => {
  const mood = createMood(() => 0.5)
  assert.equal(run(mood, 3).seen.sit, 0)
  const waiting = run(mood, 30).seen
  assert.equal(waiting.sit, 1)
  assert.equal(waiting.groom, 1)
  assert.equal(waiting.sleep, 0)
  const { last } = run(mood, 30)
  assert.deepEqual({ ...last }, { sit: 0, groom: 0, beg: 0, sleep: 1, rub: 0, voice: null })
})

test('asking for attention comes with a meow', () => {
  const mood = createMood(() => 0.9)
  const { seen } = run(mood, 20)
  assert.equal(seen.beg, 1)
  assert.equal(seen.groom, 0)
  assert.deepEqual(seen.voices, ['meow'])
})

test('walking clears every behaviour and restarts the wait', () => {
  const mood = createMood(() => 0.5)
  run(mood, 80)
  const { last } = run(mood, 0.2, true)
  assert.deepEqual({ ...last }, { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0, voice: null })
  assert.equal(mood.idle, 0)
  assert.equal(run(mood, 3).seen.sit, 0)
})

test('a resting pointer brings one purring rub', () => {
  const mood = createMood(() => 0.5)
  assert.equal(run(mood, 0.3, false, true).seen.rub, 0)
  const { seen } = run(mood, 4, false, true)
  assert.equal(seen.rub, 1)
  assert.deepEqual(seen.voices, ['purr'])
  assert.equal(run(mood, 0.5).last.rub, 0)
})

test('a parked pointer does not keep the cat awake', () => {
  const mood = createMood(() => 0.5)
  const parked = run(mood, 70, false, true)
  assert.deepEqual(parked.seen.voices.filter((v) => v === 'purr'), ['purr'])
  assert.equal(parked.last.rub, 0)
  assert.equal(parked.last.sleep, 1)
  // Leaving and coming back earns another rub, once awake.
  run(mood, 0.3, true)
  run(mood, 0.5)
  assert.equal(run(mood, 1, false, true).seen.rub, 1)
})

test('the cat only settles down on level ground', () => {
  const mood = createMood(() => 0.5)
  const { seen } = run(mood, 80, false, false, false)
  assert.deepEqual({ ...seen, voices: 0 }, { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0, voices: 0 })
  assert.equal(run(mood, 2, false, true, false).seen.rub, 1)
})

test('a pat wakes a sleeper into a rub, then it settles again', () => {
  const mood = createMood(() => 0.5)
  assert.equal(run(mood, 80).last.sleep, 1)
  mood.pet()
  const patted = run(mood, 2).seen
  assert.equal(patted.rub, 1)
  assert.deepEqual(patted.voices, ['purr'])
  const after = run(mood, 6)
  assert.equal(after.last.rub, 0)
  assert.equal(after.last.sleep, 0)
  assert.equal(after.last.sit, 1)
})

test('a glance wakes a sleeper but leaves it seated', () => {
  const mood = createMood(() => 0.5)
  run(mood, 80)
  mood.wake()
  const { last } = run(mood, 0.2)
  assert.equal(last.sleep, 0)
  assert.equal(last.sit, 1)
})
