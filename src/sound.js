// Start only from a user gesture. All cues have visible counterparts.
export function createSound() {
  let context,
    master,
    muted = false,
    purring = 0,
    world = 'ascent'
  // Each world transposes the drone and has its own sparse bells.
  const moods = {
    ascent: { level: 0.011, pitch: 1 },
    cloister: { level: 0.007, pitch: 1.189, bells: [523.25, 587.33, 659.25, 783.99] },
    taj: { level: 0.006, pitch: 1.335, bells: [587.33, 739.99, 880, 987.77, 1108.73] },
  }
  const drones = []
  function start() {
    if (!window.AudioContext || muted) return
    if (context) {
      if (context.state === 'suspended') context.resume()
      return
    }
    context = new AudioContext()
    master = context.createGain()
    master.connect(context.destination)
    for (const f of [110, 164.81, 220.25, 261.63, 329.63]) {
      const tone = context.createOscillator(),
        amp = context.createGain()
      tone.frequency.value = f
      amp.gain.value = 0
      amp.gain.linearRampToValueAtTime(0.011, context.currentTime + 3)
      drones.push({ osc: tone, gain: amp.gain, base: f })
      tone.connect(amp).connect(master)
      tone.start()
    }
  }
  function note(f, length = 1.2, volume = 0.065, delay = 0) {
    sweep(f, f, length, volume, delay)
  }
  function sweep(from, to, length, volume, delay = 0) {
    if (!context || muted) return
    const osc = context.createOscillator()
    const env = context.createGain()
    const t = context.currentTime + delay
    osc.frequency.setValueAtTime(from, t)
    if (from !== to) osc.frequency.exponentialRampToValueAtTime(to, t + length)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + (from === to ? 0.025 : 0.016))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(master)
    osc.start(t)
    osc.stop(t + length)
  }
  let nextChime = 0
  return {
    start,
    note,
    ambience(next, time) {
      if (!context) return
      const { level, pitch, bells } = moods[next] ?? moods.ascent
      if (world !== next) {
        world = next
        const now = context.currentTime
        for (const d of drones) {
          d.gain.cancelScheduledValues(now)
          d.gain.setTargetAtTime(level, now, 0.8)
          d.osc.frequency.setTargetAtTime(d.base * pitch, now, 1.2)
        }
        nextChime = time + 2.4
      }
      if (bells && time >= nextChime) {
        note(bells[Math.floor(Math.random() * bells.length)], 3.2, 0.012)
        nextChime = time + 9 + Math.random() * 9
      }
    },
    // Minoky's voice: a rising and falling call, and a low fluttering purr.
    meow() {
      sweep(520, 940, 0.2, 0.05)
      sweep(940, 610, 0.36, 0.044, 0.17)
    },
    purr() {
      if (!context || muted || context.currentTime < purring) return
      const t = context.currentTime
      purring = t + 2.8
      const osc = context.createOscillator(),
        flutter = context.createOscillator(),
        depth = context.createGain(),
        throat = context.createGain(),
        env = context.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 58
      flutter.frequency.value = 23
      depth.gain.value = 0.4
      throat.gain.value = 0.6
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(0.065, t + 0.3)
      env.gain.setValueAtTime(0.065, t + 2)
      env.gain.linearRampToValueAtTime(0, t + 2.7)
      flutter.connect(depth).connect(throat.gain)
      osc.connect(throat).connect(env).connect(master)
      for (const node of [osc, flutter]) {
        node.start(t)
        node.stop(t + 2.8)
      }
    },
    stoneClick() {
      sweep(168, 74, 0.11, 0.052)
      sweep(312, 198, 0.07, 0.024, 0.02)
    },
    chord(notes) {
      notes.forEach((f, i) => note(f, 2.8, 0.072, 0.14 * i))
    },
    mute(value) {
      muted = value
      if (!muted) start()
      if (master) master.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.03)
    },
    pause(value) {
      if (value) context?.suspend()
      else context?.resume()
    },
  }
}
