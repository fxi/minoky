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
    cube: { level: 0.003, pitch: 0.749 },
    autumn: { level: 0.009, pitch: 0.89, bells: [293.66, 392, 440, 587.33] },
    sky: { level: 0.008, pitch: 1.125, bells: [440, 659, 880] },
    sun: { level: 0.001, pitch: 2 },
    moon: { level: 0.008, pitch: 1.5, bells: [659, 784, 988] },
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
  // The Cube hums a slightly different note in each ear, so the beat between
  // them is heard inside the head, and keeps time with a soft pulse.
  const tempo = 104 / 60
  const scale = [164.81, 196, 246.94, 293.66, 329.63, 392, 493.88]
  let ears = null,
    step = -1
  function binaural(on) {
    if (!context) return
    if (!ears && on) {
      ears = [
        [82.41, -1],
        [88.41, 1],
        [164.81, -1],
        [168.81, 1],
      ].map(([f, side], i) => {
        const osc = context.createOscillator(),
          amp = context.createGain(),
          pan = context.createStereoPanner()
        osc.frequency.value = f
        pan.pan.value = side
        amp.gain.value = 0
        osc.connect(amp).connect(pan).connect(master)
        osc.start()
        return { gain: amp.gain, level: i < 2 ? 0.05 : 0.014 }
      })
    }
    for (const ear of ears ?? [])
      ear.gain.setTargetAtTime(on ? ear.level : 0, context.currentTime, on ? 1.4 : 0.5)
  }
  function voice(f, length, volume, side, type = 'sine') {
    if (!context || muted) return
    const osc = context.createOscillator(),
      env = context.createGain(),
      pan = context.createStereoPanner()
    const t = context.currentTime
    osc.type = type
    osc.frequency.value = f
    pan.pan.value = side
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(pan).connect(master)
    osc.start(t)
    osc.stop(t + length)
  }
  function pulse(time) {
    const now = Math.floor(time * tempo * 2)
    if (now === step) return
    step = now
    const eighth = ((now % 16) + 16) % 16
    if (eighth % 2 === 0) sweep(eighth % 8 ? 72 : 96, 41, 0.22, eighth % 8 ? 0.05 : 0.085)
    else voice(5200, 0.03, 0.006, eighth % 4 === 1 ? -0.6 : 0.6, 'square')
    // A sparse line that never lands twice on the same note.
    const pick = (now * 7 + Math.floor(now / 16) * 3) % scale.length
    if ([3, 6, 10, 13].includes(eighth)) voice(scale[pick], 0.5, 0.018, pick % 2 ? 0.7 : -0.7, 'triangle')
  }
  let nextChime = 0
  return {
    start,
    note,
    ambience(next, time) {
      if (!context) return
      const { level, pitch, bells } = moods[next] ?? moods.ascent
      if (next === 'cube') pulse(time)
      if (world !== next) {
        world = next
        binaural(next === 'cube')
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
    wind(duration = 1.7) {
      if (!context || muted) return
      const now = context.currentTime
      const src = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain()
      src.buffer = context.createBuffer(1, Math.round(duration * context.sampleRate), context.sampleRate)
      const data = src.buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      filter.type = 'bandpass'
      filter.Q.value = 0.7
      filter.frequency.setValueAtTime(280, now)
      filter.frequency.exponentialRampToValueAtTime(1700, now + duration * 0.37)
      filter.frequency.exponentialRampToValueAtTime(450, now + duration)
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(duration < 1 ? 0.045 : 0.15, now + duration * 0.27)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      src.connect(filter).connect(gain).connect(master)
      src.start()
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
