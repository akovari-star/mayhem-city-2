import { clamp, V } from './sim.js'
export class AudioRig {
  constructor(settings) {
    this.settings = settings
    this.sirens = []
    this.effects = new Set()
    this.step = 0
    this.next = 0
    this.lastRadio = -4
    this.lastHorn = -1
    this.paused = false
  }
  start() {
    if (!this.settings.sound) return
    if (this.ctx) {
      // iOS uses 'interrupted' after a call or an app switch.
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
      return
    }
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    const c = (this.ctx = new A())
    this.master = c.createGain()
    this.master.gain.value = this.settings.baby ? 0.24 : 0.45
    const compressor = c.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.knee.value = 19
    compressor.ratio.value = 5
    this.master.connect(compressor).connect(c.destination)
    const buffer = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate))
    let data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const low = (this.low = c.createBiquadFilter())
    low.type = 'lowpass'
    low.frequency.value = 670
    low.Q.value = 0.78
    const master = (this.engine = c.createGain())
    master.gain.value = 0
    low.connect(master).connect(this.master)
    const real = new Float32Array(26),
      imag = new Float32Array(26)
    for (let i = 1; i < 26; i++) {
      imag[i] = [0, 0.64, 0.78, 0.26, 1, 0.43, 0.27, 0.15, 0.55, 0.13, 0.2, 0.08, 0.23][i] || 0.42 / i
      real[i] = imag[i] * Math.sin(i * 2.9)
    }
    const wav = c.createPeriodicWave(real, imag)
    this.motors = [1, 0.502, 1.012].map(f => {
      const o = c.createOscillator()
      o.setPeriodicWave(wav)
      o.frequency.value = 26 * f
      o.connect(low)
      o.start()
      return { o, f }
    })
    this.neighbours = []
    // Reuse a few spatial voices, keeping a vehicle on the same oscillator
    // as it passes. A filtered engine tone sits under its tyre noise.
    for (let i = 0; i < 4; i++) {
      const pan = c.createStereoPanner(),
        gain = c.createGain(),
        o = c.createOscillator(),
        low = c.createBiquadFilter()
      o.type = 'sawtooth'
      low.type = 'lowpass'
      low.frequency.value = 350
      low.Q.value = 0.15
      gain.gain.value = 0
      o.connect(low).connect(gain)
      gain.connect(pan)
      const wash = this.hiss('bandpass', 890, 0.48, pan)
      pan.connect(this.master)
      o.start()
      this.neighbours.push({ pan, gain, o, low, wash, id: null })
    }
    this.wind = this.hiss('lowpass', 720, 0.34)
    this.tyre = this.hiss('bandpass', 1170, 2.1)
    this.rumble = this.hiss('lowpass', 110, 1.64)
    this.shower = this.hiss('bandpass', 3100, 0.28)
    this.splash = this.hiss('bandpass', 1900, 0.5)
    for (let i = 0; i < 4; i++) {
      const pan = c.createStereoPanner(),
        gain = c.createGain(),
        o = c.createOscillator(),
        o2 = c.createOscillator()
      gain.gain.value = 0
      o.type = 'sine'
      o2.type = 'triangle'
      o.connect(gain)
      o2.connect(gain)
      gain.connect(pan).connect(this.master)
      o.start()
      o2.start()
      this.sirens.push({ pan, gain, o, o2 })
    }
  }
  hiss(type, freq, q, output = this.master) {
    const c = this.ctx,
      b = c.createBufferSource(),
      g = c.createGain(),
      filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    b.buffer = this.noise
    b.loop = true
    g.gain.value = 0
    b.connect(filter).connect(g).connect(output)
    b.start()
    return { g, filter }
  }
  fade(paused = false) {
    this.paused = paused
    if (this.ctx)
      this.master.gain.setTargetAtTime(
        this.settings.sound && !paused ? (this.settings.baby ? 0.24 : 0.45) : 0,
        this.ctx.currentTime,
        0.038
      )
  }
  clearEffects() {
    // Drop queued radio, crash and pursuit sounds when changing modes.
    for (const source of this.effects) source.disconnect()
    this.effects.clear()
    for (const { gain } of this.sirens) {
      gain.gain.cancelScheduledValues(this.ctx.currentTime)
      gain.gain.setValueAtTime(0, this.ctx.currentTime)
    }
  }
  play(source, t, end) {
    this.effects.add(source)
    source.onended = () => this.effects.delete(source)
    source.start(t)
    source.stop(end)
  }
  note(f1, f2, dur, volume, type = 'sine', delay = 0) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime + delay,
      g = c.createGain(),
      o = c.createOscillator()
    o.type = type
    o.frequency.value = f1
    o.frequency.setValueAtTime(f1, t)
    o.frequency.exponentialRampToValueAtTime(f2, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(volume, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.master)
    this.play(o, t, t + dur + 0.01)
  }
  pop(freq, vol, duration, delay = 0, q = 0.65) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime + delay,
      b = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    b.buffer = this.noise
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = q
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + duration)
    b.connect(f).connect(g).connect(this.master)
    this.play(b, t, t + duration)
  }
  crash(strength = 1, glass = false) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (now - (this.lastCrash || 0) < 0.063) return
    this.lastCrash = now
    this.note(124, 29, 0.48, 0.74 * strength, 'triangle')
    this.pop(112, 0.93 * strength, 0.72)
    this.pop(846, 0.35 * strength, 0.28)
    this.pop(3100, 0.52 * strength, 0.11)
    if (glass)
      for (let k = 0; k < 8; k++)
        this.note(2476 + Math.random() * 1200, 1647 + Math.random() * 600, 0.231, 0.067, 'sine', k * 0.042)
  }
  radio() {
    if (!this.ctx || this.ctx.currentTime - this.lastRadio < 2) return
    this.lastRadio = this.ctx.currentTime
    this.pop(2610, 0.25, 0.38)
    this.note(1468, 1468, 0.141, 0.129)
    for (let j = 0; j < 7; j++) {
      let f = 331 + Math.random() * 92
      this.note(f, f * 1.3, 0.135, 0.039, 'sawtooth', 0.16 + j * 0.096)
      this.pop(1667, 0.107, 0.116, 0.16 + j * 0.096, 2.8)
    }
    this.pop(2280, 0.2, 0.3, 0.86)
    this.note(889, 889, 0.148, 0.099, 'sine', 0.98)
  }
  horn() {
    if (!this.ctx || this.ctx.currentTime - this.lastHorn < 0.33) return
    this.lastHorn = this.ctx.currentTime
    if (this.settings.baby) {
      this.note(494, 554, 0.29, 0.2, 'triangle')
      this.note(659, 740, 0.27, 0.18, 'triangle', 0.12)
      return
    }
    for (let f of [338, 422]) this.note(f, f * 0.978, 0.58, 0.144, 'sawtooth')
  }
  boing() {
    if (!this.ctx || this.ctx.currentTime - (this.lastBoing ?? -1) < 0.09) return
    this.lastBoing = this.ctx.currentTime
    this.note(179, 817, 0.34, 0.25, 'triangle')
    this.note(619, 216, 0.378, 0.155, 'sine', 0.119)
  }
  tune(tier) {
    const c = this.ctx
    if (!this.settings.music || tier === 0) {
      this.next = c.currentTime
      this.step = 0
      return
    }
    if (this.next < c.currentTime - 0.22) this.next = c.currentTime
    while (this.next < c.currentTime + 0.112) {
      const b = this.step % 16,
        d = Math.max(0, this.next - c.currentTime),
        base = [55, 55, 49, 65.406][Math.floor(this.step / 16) % 4]
      if (b === 0 || b === 10 || b === 6 || (tier >= 6 && b === 14)) this.note(146, 32, 0.31, 0.52, 'sine', d)
      if (b === 4 || b === 12) {
        this.pop(2100, 0.267, 0.187, d)
        this.note(202, 132, 0.181, 0.18, 'triangle', d)
      }
      if (b % 2 === 0 || tier > 4) this.pop(7600, b % 4 === 2 ? 0.107 : 0.061, 0.063, d)
      if ([0, 2, 6, 9, 10, 14].includes(b)) {
        const n = base * (b === 9 ? 1.5 : b === 14 ? 0.89 : 1)
        this.note(n, n, 0.25, 0.27, 'triangle', d)
        this.note(n * 2, n * 1.98, 0.166, 0.06, 'sawtooth', d)
      }
      if (tier >= 2 && b % 4 === 3) this.note(base * 6, base * 4, 0.133, 0.066, 'square', d)
      this.step++
      this.next += 15 / (120 + tier * 2.7)
    }
  }
  spatial(car, it, right) {
    const x = it.x - car.pos.x,
      z = it.z - car.pos.z,
      y = it.y - car.pos.y
    const d = Math.hypot(x, y, z) + 0.1
    const velocity = it.body?.linvel()
    const vx = velocity?.x ?? -Math.sin(it.yaw) * it.speed
    const vz = velocity?.z ?? -Math.cos(it.yaw) * it.speed
    const radial = ((vx - car.vel.x) * x + (vz - car.vel.z) * z) / d
    return {
      d,
      pan: clamp((x * right.x + z * right.z) / d, -1, 1),
      pitch: clamp(343 / (343 + radial), 0.73, 1.4),
    }
  }
  street(car, traffic, right, set) {
    const candidates = []
    for (const it of traffic.all) {
      if (it.expired || it.cop || it.crash || it.type === 'scooter' || it.type === 'bike') continue
      const d = (it.x - car.pos.x) ** 2 + (it.z - car.pos.z) ** 2
      if (d < 40 * 40) candidates.push({ it, d })
    }
    const nearest = candidates.sort((a, b) => a.d - b.d).slice(0, this.neighbours.length)
    for (const voice of this.neighbours) {
      if (!nearest.some(n => n.it.id === voice.id)) voice.id = null
    }
    for (const { it } of nearest) {
      if (this.neighbours.some(v => v.id === it.id)) continue
      this.neighbours.find(v => v.id === null).id = it.id
    }
    for (const voice of this.neighbours) {
      const it = nearest.find(n => n.it.id === voice.id)?.it
      if (!it) {
        set(voice.gain.gain, 0, 0.1)
        set(voice.wash.g.gain, 0, 0.1)
        continue
      }
      const { d, pan, pitch } = this.spatial(car, it, right)
      const heavy = it.type === 'bus' || it.type === 'truck',
        bike = it.type === 'motor'
      const speed = Math.max(0, it.speed),
        level = 1 / (1 + (d / 7) ** 1.85)
      const tone = heavy ? 34 : bike ? 89 : 53
      set(voice.o.frequency, (tone + speed * (bike ? 7.3 : 2.46)) * pitch, 0.068)
      set(voice.low.frequency, (heavy ? 158 : bike ? 441 : 237) + speed * 10)
      set(voice.gain.gain, level * (heavy ? 0.08 : 0.042))
      set(voice.wash.g.gain, level * speed * 0.006)
      set(voice.pan.pan, pan, 0.05)
    }
  }
  update(car, traffic, input, tier, camera, sky = { rain: 0, damp: 0, shelter: 0 }) {
    const c = this.ctx
    if (!c || !this.settings.sound || this.paused) return
    const set = (p, v, t = 0.032) => p.setTargetAtTime(v, c.currentTime, t)
    const power = Math.abs(input.gas - input.brake),
      rev = car.rpm / 7200
    const right = new V(1, 0, 0).applyQuaternion(camera.quaternion)
    this.street(car, traffic, right, set)
    const timbre = [1, 1.34, 0.81, 1.57][car.index]
    for (const { o, f } of this.motors) set(o.frequency, (car.rpm / 32) * f * timbre)
    set(this.low.frequency, (235 + rev * 980 + power * 246) * timbre)
    set(this.engine.gain, car.damage === 100 ? 0 : 0.098 + power * 0.133 + rev * 0.039)
    set(this.wind.g.gain, Math.min(0.24, car.kph * 0.00071))
    set(this.rumble.g.gain, 0.051 + power * 0.126)
    // Under a roof the rain is still heard, but dull and far away.
    set(this.shower.g.gain, sky.rain * (0.085 - 0.062 * sky.shelter), 0.2)
    set(this.shower.filter.frequency, 3100 - 2300 * sky.shelter, 0.2)
    set(this.splash.g.gain, sky.damp * (1 - sky.shelter) * Math.min(0.11, car.kph * 0.0011), 0.1)
    set(this.tyre.g.gain, this.settings.baby ? 0 : 0.18 * car.sliding * clamp(car.kph / 22, 0, 1))
    set(this.tyre.filter.frequency, 860 + car.sliding * 447 + Math.sin(c.currentTime * 8) * 57)
    if (!this.settings.baby && car.shift > 0.089 && !this.shifted) {
      this.pop(162, 0.27, 0.2)
      this.shifted = true
      if (rev > 0.72 && power > 0.6 && car.index !== 2) {
        this.pop(396, 0.21, 0.076, 0.044)
        this.note(112, 38, 0.103, 0.17, 'triangle', 0.046)
      }
    }
    if (car.shift < 0) this.shifted = false
    const nearest = traffic.cops
      .filter(o => !o.crash && Math.hypot(o.x - car.pos.x, o.z - car.pos.z) < 134)
      .sort(
        (a, b) => Math.hypot(a.x - car.pos.x, a.z - car.pos.z) - Math.hypot(b.x - car.pos.x, b.z - car.pos.z)
      )
    this.sirens.forEach(({ o, o2, gain, pan }, i) => {
      const it = nearest[i]
      if (!it) {
        set(gain.gain, 0)
        return
      }
      const { d, pitch, pan: stereo } = this.spatial(car, it, right)
      const f = (742 + Math.sin(c.currentTime * (i % 2 ? 7.31 : 3.156) + it.id) * 248) * pitch
      set(o.frequency, f)
      set(o2.frequency, f * 1.51)
      set(pan.pan, stereo)
      set(gain.gain, 0.116 / (1 + (d / 22) ** 1.39))
    })
    this.tune(tier)
  }
}
