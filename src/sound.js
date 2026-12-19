// Start only from a user gesture. All cues have visible counterparts.
export function createSound() {
  let context,
    master,
    muted = false,
    forest = false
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
      drones.push(amp.gain)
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
  let nextCall = 0
  return {
    start,
    note,
    ambience(inForest, time) {
      if (!context) return
      if (forest !== inForest) {
        forest = inForest
        for (const gain of drones) {
          gain.cancelScheduledValues(context.currentTime)
          gain.setTargetAtTime(forest ? 0.002 : 0.011, context.currentTime, 0.6)
        }
        nextCall = time + 1.2
      }
      if (forest && time >= nextCall) {
        const pitch = 1400 + Math.random() * 500
        sweep(pitch, pitch * 1.45, 0.26, 0.014)
        sweep(pitch * 1.2, pitch * 0.75, 0.38, 0.009, 0.22)
        nextCall = time + 7 + Math.random() * 8
      }
    },
    creak() {
      for (let i = 0; i < 3; i++) sweep(245 - i * 24, 83, 0.14, 0.034, i * 0.047)
    },
    drop() {
      sweep(506, 2140, 0.24, 0.13)
      sweep(860, 1740, 0.28, 0.049, 0.12)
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
