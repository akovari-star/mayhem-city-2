// Keyboard throttle and brake build up over a fraction of a second, so a short
// tap gives a partial input. The car smooths steering itself. Updates run in
// the fixed physics step, which keeps the result independent of frame rate.
const toward = (value, target, up, down, h) =>
  target > value ? Math.min(target, value + up * h) : Math.max(target, value - down * h)
export class Controls {
  constructor() {
    this.input = { gas: 0, brake: 0, steer: 0, hand: false }
  }
  reset() {
    Object.assign(this.input, { gas: 0, brake: 0, steer: 0, hand: false })
  }
  // pad: { gas, brake, steer, hand } from an analogue controller, or null.
  // tilt: steering from a turned phone. Steering keys and the pad go first.
  update(keys, h, pad = null, tilt = 0) {
    const ip = this.input
    ip.gas = toward(ip.gas, keys.KeyW ? 1 : 0, 5.5, 9, h)
    ip.brake = toward(ip.brake, keys.KeyS ? 1 : 0, 7, 11, h)
    ip.steer = keys.KeyA || keys.KeyD ? (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) : tilt
    ip.hand = !!keys.Space
    if (pad) {
      if (Math.abs(pad.steer) > 0) ip.steer = pad.steer
      ip.gas = Math.max(ip.gas, pad.gas)
      ip.brake = Math.max(ip.brake, pad.brake)
      ip.hand ||= pad.hand
    }
    return ip
  }
}
