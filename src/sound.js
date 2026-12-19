// Start only from a user gesture. All cues have visible counterparts.
export function createSound() {
  let context,
    master,
    muted = false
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
      tone.connect(amp).connect(master)
      tone.start()
    }
  }
  function note(f, length = 1.2, volume = 0.065, delay = 0) {
    if (!context || muted) return
    const osc = context.createOscillator(),
      env = context.createGain()
    const t = context.currentTime + delay
    osc.frequency.value = f
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.025)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(master)
    osc.start(t)
    osc.stop(t + length)
  }
  return {
    start,
    note,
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
