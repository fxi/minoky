// Start only from a user gesture. All cues have visible counterparts.
export function createSound() {
  let context,
    master,
    muted = false,
    cloister = false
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
    ambience(inCloister, time) {
      if (!context) return
      if (cloister !== inCloister) {
        cloister = inCloister
        const now = context.currentTime
        for (const d of drones) {
          d.gain.cancelScheduledValues(now)
          d.gain.setTargetAtTime(cloister ? 0.007 : 0.011, now, 0.8)
          d.osc.frequency.setTargetAtTime(cloister ? d.base * 1.189 : d.base, now, 1.2)
        }
        nextChime = time + 2.4
      }
      if (cloister && time >= nextChime) {
        const notes = [523.25, 587.33, 659.25, 783.99]
        const f = notes[Math.floor(Math.random() * notes.length)]
        note(f, 3.2, 0.012)
        nextChime = time + 9 + Math.random() * 9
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
