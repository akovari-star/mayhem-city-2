// Steering by turning the phone like a wheel.
//
// The fused orientation gives the direction of "up" in the device frame. That
// vector has no gimbal lock, and unlike accelerationIncludingGravity it has
// the same sign on iOS and Android.
const RAD = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// Degrees of lean for full lock at low, medium and high sensitivity. All stay
// well below the angle at which a phone rotates its screen.
export const RANGES = [36, 26, 17]
export const DEAD = 1.5
const MAX_ZERO = 30

// Lean in degrees within the plane of the screen, positive to the left like
// the game's steering. angle is the rotation of the screen content.
export function lean(beta, gamma, angle = 0) {
  const b = beta * RAD,
    g = gamma * RAD,
    a = angle * RAD
  const upX = -Math.cos(b) * Math.sin(g),
    upY = Math.sin(b)
  return Math.asin(clamp(upX * Math.cos(a) - upY * Math.sin(a), -1, 1)) / RAD
}
export function steering(angle, range) {
  const size = Math.abs(angle)
  return size <= DEAD ? 0 : Math.sign(angle) * Math.min(1, (size - DEAD) / (range - DEAD))
}
// window.orientation is deprecated but means the same on iOS and Android.
export const screenAngle = () => window.orientation ?? window.screen.orientation?.angle ?? 0

export class Tilt {
  constructor(settings, onChange) {
    this.settings = settings
    this.onChange = onChange
    this.ready = false
    this.problem = ''
    this.lean = 0
    this.value = 0
    this.listening = false
    this.read = e => {
      // Without a sensor Chrome sends one event full of nulls.
      if (e.beta === null || e.gamma === null) return
      this.lean = lean(e.beta, e.gamma, screenAngle())
      if (this.ready) return
      this.ready = true
      this.problem = ''
      this.value = 0
      this.waiting?.(true)
      this.onChange()
    }
  }
  static supported() {
    return navigator.maxTouchPoints > 0 && window.isSecureContext && 'DeviceOrientationEvent' in window
  }
  get wanted() {
    return this.settings.steering === 'tilt'
  }
  get active() {
    return this.wanted && this.ready
  }
  // iOS shows its permission prompt only when requestPermission is the first
  // thing a tap does, so nothing may be awaited before it.
  async enable() {
    if (!Tilt.supported()) return false
    if (this.ready) return true
    const ask = window.DeviceOrientationEvent.requestPermission
    if (ask) {
      let answer
      try {
        answer = await ask.call(window.DeviceOrientationEvent)
      } catch {
        // No tap was being processed. The next one tries again.
        return false
      }
      if (answer !== 'granted') {
        this.problem =
          'Motion access was refused. Reopen the game and allow it, or turn it on in the browser’s site settings.'
        this.onChange()
        return false
      }
    }
    if (!this.listening) {
      this.listening = true
      window.addEventListener('deviceorientation', this.read)
    }
    const arrived = await new Promise(resolve => {
      this.waiting = resolve
      setTimeout(() => resolve(this.ready), 1500)
    })
    if (!arrived) {
      this.problem =
        'No tilt data arrived. Check the motion sensor permission in the browser’s site settings.'
      this.onChange()
    }
    return arrived
  }
  // Restore tilt from the saved settings. iOS can ask for permission again in
  // each session, and only a tap may show the prompt. Resolves to true when
  // such a tap is needed, so that the game can wait in the pause menu instead
  // of showing a system prompt in the middle of a drive.
  async restore() {
    if (!this.wanted || !Tilt.supported()) return false
    if ((await this.enable()) || this.problem) return false
    const types = ['touchend', 'click']
    const tapped = async () => {
      for (const type of types) window.removeEventListener(type, tapped, true)
      if (!this.wanted || (await this.enable()) || this.problem) return
      for (const type of types) window.addEventListener(type, tapped, true)
    }
    for (const type of types) window.addEventListener(type, tapped, true)
    return true
  }
  stop() {
    window.removeEventListener('deviceorientation', this.read)
    this.listening = this.ready = false
    this.value = 0
    this.problem = ''
  }
  // The way the phone is held now becomes straight ahead.
  centre() {
    this.settings.tiltZero = Math.round(clamp(this.lean, -MAX_ZERO, MAX_ZERO) * 10) / 10
  }
  // Light smoothing against hand tremor, independent of the frame rate.
  update(h) {
    if (!this.active) return (this.value = 0)
    const target = steering(this.lean - this.settings.tiltZero, RANGES[this.settings.tiltSpeed] ?? RANGES[1])
    this.value += (target - this.value) * (1 - Math.exp(-h / 0.045))
    return this.value
  }
}
