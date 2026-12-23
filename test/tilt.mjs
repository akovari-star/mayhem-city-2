// Tilt geometry, checked against phone poses built from scratch: a pose is a
// rotation matrix, the browser's beta and gamma are read back out of it as the
// DeviceOrientation specification defines them (Z-X'-Y''), and only then does
// the game's own formula see them.
import assert from 'node:assert/strict'
import { DEAD, RANGES, lean, steering } from '../src/tilt.js'
import { Controls } from '../src/controls.js'
const RAD = Math.PI / 180
const mul = (a, b) => a.map(r => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)))
const X = d => [
  [1, 0, 0],
  [0, Math.cos(d * RAD), -Math.sin(d * RAD)],
  [0, Math.sin(d * RAD), Math.cos(d * RAD)],
]
const Z = d => [
  [Math.cos(d * RAD), -Math.sin(d * RAD), 0],
  [Math.sin(d * RAD), Math.cos(d * RAD), 0],
  [0, 0, 1],
]
// World: x to the player's right, y away from them, z up. The screen faces the
// player. pitch 90 is upright, 0 flat on a table. left: how far the top of the
// picture is turned to the left, like a steering wheel. angle: screen rotation;
// at 90 the picture is upright with the top of the phone on the left.
function browserAngles(pitch, left, angle) {
  const R = mul(mul(X(pitch), Z(left)), Z(angle))
  const beta0 = Math.asin(Math.max(-1, Math.min(1, R[2][1])))
  let beta = beta0 / RAD,
    gamma = Math.atan2(-R[2][0], R[2][2]) / RAD
  // The specification keeps gamma within ±90 and lets beta run to ±180.
  if (gamma >= 90 || gamma < -90) {
    gamma += gamma < 0 ? 180 : -180
    beta = (beta < 0 ? -180 : 180) - beta
  }
  return [beta, gamma]
}
let poses = 0
for (const angle of [0, 90, -90, 180, 270])
  for (const pitch of [25, 45, 60, 80, 89.9, 100, 120])
    for (const left of [-40, -20, -5, 0, 5, 20, 40]) {
      const got = lean(...browserAngles(pitch, left, angle), angle)
      // Lean in the plane of the screen, weaker the flatter the phone lies.
      const expected = Math.asin(Math.sin(left * RAD) * Math.sin(pitch * RAD)) / RAD
      assert.ok(Math.abs(got - expected) < 1e-6, `${angle}/${pitch}/${left}: ${got} instead of ${expected}`)
      assert.ok(Math.sign(Math.round(got * 1e6)) === Math.sign(left), 'left stays left')
      poses++
    }
// Held upright, gamma jumps between -90 and 90. The steering must not.
let previous = null,
  jump = 0
for (let pitch = 70; pitch <= 110; pitch += 0.1) {
  const now = lean(...browserAngles(pitch, 12, 90), 90)
  if (previous !== null) jump = Math.max(jump, Math.abs(now - previous))
  previous = now
}
assert.ok(jump < 0.05, 'jump of ' + jump)
for (const range of RANGES) {
  assert.equal(steering(DEAD * 0.9, range), 0)
  assert.equal(steering(range, range), 1)
  assert.equal(steering(-80, range), -1)
  assert.ok(steering(DEAD + 0.01, range) < 0.01, 'no step at the edge of the dead zone')
}
const c = new Controls()
assert.equal(c.update({}, 0.01, null, 0.4).steer, 0.4)
assert.equal(c.update({ KeyD: true }, 0.01, null, 0.4).steer, -1, 'keys beat tilt')
assert.equal(c.update({ KeyA: true, KeyD: true }, 0.01, null, 0.4).steer, 0)
assert.equal(
  c.update({}, 0.01, { steer: -0.3, gas: 0, brake: 0, hand: false }, 0.4).steer,
  -0.3,
  'pad beats tilt'
)
assert.equal(c.update({}, 0.01, { steer: 0, gas: 0, brake: 0, hand: false }, 0.4).steer, 0.4)
console.log(`Tilt: ${poses} poses in 5 screen rotations, no jump when upright, dead zone, input order passed`)
