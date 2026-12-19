// What Minoky does when left alone: sit down, wash, ask for attention and,
// after a long wait, fall asleep. A nearby pointer or a pat brings a rub.
// It only settles down on level ground. Levels are targets between 0 and 1 that the body eases towards.
export function createMood(random = Math.random) {
  let idle = 0,
    near = 0,
    petting = 0,
    act = null,
    until = 0,
    purr = false,
    spent = false,
    call = Infinity,
    plan
  function schedule(from = 0) {
    const sit = from + 3 + 2.5 * random()
    plan = { sit, next: sit + 4 + 5 * random(), sleep: sit + 38 + 14 * random() }
    act = null
  }
  schedule()
  const levels = { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0, voice: null }

  function reset() {
    idle = near = petting = 0
    purr = spent = false
    schedule()
  }

  function update(dt, moving, pointerNear, level = true) {
    levels.voice = null
    levels.sit = levels.groom = levels.beg = levels.sleep = levels.rub = 0
    if (moving) {
      if (idle) reset()
      return levels
    }
    idle += dt
    near = pointerNear ? near + dt : 0
    if (!pointerNear) spent = false
    const asleep = level && idle >= plan.sleep
    petting = Math.max(0, petting - dt)
    // A pointer that comes close earns one rub. It must leave before the next,
    // so a parked pointer does not keep Minoky from her nap.
    if (near > 0.35 && !spent && !asleep) {
      spent = true
      purr = !petting
      petting = Math.max(petting, 3)
    }
    if (petting > 0) {
      if (purr) levels.voice = 'purr'
      purr = false
      levels.rub = 1
      // Afterwards, stand a moment and settle down again.
      schedule(idle - 2)
      return levels
    }
    if (asleep) {
      levels.sleep = 1
      return levels
    }
    if (idle < plan.sit || !level) return levels
    levels.sit = 1
    if (!act && idle >= plan.next) {
      act = random() < 0.55 ? 'groom' : 'beg'
      until = idle + (act === 'groom' ? 4.6 : 3.2)
      // Give her time to look up before she calls.
      call = act === 'beg' ? idle + 0.7 : Infinity
    }
    if (act === 'beg' && idle >= call) {
      levels.voice = 'meow'
      call = Infinity
    }
    if (act) {
      if (idle >= until) {
        act = null
        plan.next = idle + 6 + 7 * random()
      } else levels[act] = 1
    }
    return levels
  }
  return {
    update,
    reset,
    // A glance or a refusal wakes a sleeper. It stays seated.
    wake() {
      if (idle >= plan.sleep) schedule(idle - 6)
    },
    pet() {
      if (!petting) purr = true
      petting = 2.8
      return true
    },
    get idle() {
      return idle
    },
  }
}
