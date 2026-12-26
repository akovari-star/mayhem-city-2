import { clamp } from './sim.js'
import { roadWidth, signal, nearestCurve, curvePoint, bridge } from './map.js'

// The monetary bill is permanent for the run. Suspicion is measured separately
// in fractions of a star, with a cap on cascades from one impact.
export const maxStars = 10
export const levelOf = score => Math.min(maxStars, Math.ceil(Math.max(0, score - 1e-8)))
export const unitsFor = level => [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8][level]
// Seconds in a full cordon until the arrest, and out of sight until they give up.
export const arrestTime = 3
export const escapeTime = level => 8 + level * 0.7
export function offence(score, cost, seconds) {
  const size = clamp(0.13 + Math.sqrt(Math.max(0, cost)) * 0.009, 0.16, 0.53)
  return Math.min(maxStars, score + size * (seconds < 0.65 ? 0.42 : 1))
}

// The 30 mph urban limit is about 48 km/h. Allow for the speedometer's
// rounding and a brief overshoot. Red lights are checked at the stop line.
export function driving(game, car) {
  const { x, y, z } = car.pos,
    v = car.vel,
    now = game.sim.time
  const moving = car.kph > 3
  if (!moving) return 'stopped'
  if (car.grounded < 2 || car.up.y < 0.6 || y < -0.7) return 'offroad'
  if (x < -516) {
    const p = curvePoint(nearestCurve(x, z))
    const dx = x - p.x,
      dz = z - p.z
    if (Math.hypot(dx, dz) > 9 || Math.abs(y - p.y) > 2.6) return 'offroad'
    if ((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) * (-v.x * Math.sin(p.yaw) - v.z * Math.cos(p.yaw)) < 0)
      return 'wrong way'
    return car.kph <= 110 ? 'clean' : 'speeding'
  }
  if (Math.abs(x) > 511 || Math.abs(z) > 711) return 'offroad'
  const gx = Math.round(x / 100) * 100,
    gz = Math.round(z / 100) * 100
  const fly = Math.abs(z + 300) < 5 && x > -398 && x < 298 && (y > 1.45 || Math.abs(v.x) > Math.abs(v.z))
  const onX = Math.abs(x - gx) < roadWidth(gx, true) * 0.5
  const onZ = Math.abs(z - gz) < roadWidth(gz, false) * 0.5 && (x < 309 || x > 391 || bridge(gz))
  if (!onX && !onZ) return 'offroad'
  const vertical = !fly && onX && (!onZ || Math.abs(v.z) >= Math.abs(v.x))
  const highway = fly || (vertical && Math.abs(gx) === 500)
  const speed = vertical ? v.z : v.x,
    dir = Math.sign(speed)
  const side = vertical ? -(x - gx) * dir : (z - gz) * dir
  const range = (vertical ? gz - z : gx - x) * dir
  const stop = roadWidth(vertical ? gz : gx, !vertical) * 0.5 + 3 + car.s.l * 0.5
  if (
    !fly &&
    range > stop - 1 &&
    range <= stop &&
    Math.abs(speed) > 1.5 &&
    signal(gx, gz, vertical, game.traffic.lightTime) === 'red' &&
    !game.traffic.isSignalDown?.(gx, gz, vertical)
  )
    game.redUntil = now + 3.5
  if (game.redUntil > now) return 'red light'
  if (car.kph > (highway ? 110 : 52)) return 'speeding'
  if (!(onX && onZ) && (side < -0.25 || Math.abs(speed) < car.kph * 0.18)) return 'wrong way'
  if (car.sliding > 0.62 && car.kph > 14) return 'sliding'
  return 'clean'
}

// A clean block of driving works even if a unit can see you. Hiding or
// outrunning a chase also works, but the wanted level then fades more slowly.
export function coolOff(score, seconds, behaviour, lost, stoppedUnderGuard, h) {
  if (seconds < 3 || stoppedUnderGuard) return score
  const rate = behaviour === 'clean' ? 0.085 : behaviour === 'stopped' && seconds > 7 ? 0.035 : 0
  return Math.max(0, score - h * Math.max(rate, lost ? 0.052 : seconds > 16 && score <= 1 ? 0.028 : 0))
}

// Progress is measured in seconds of a full cordon. A single patrol can
// complete a traffic stop too, but it needs a little longer.
export function arrestRate(car, cops) {
  // A driver who only rocks to and fro on the spot is not getting away either.
  if (car.kph > (car.pinned ? 24 : 10)) return 0
  let stopped = false
  for (let i = 0; i < cops.length; i++) {
    const a = cops[i]
    if (a.crash || !a.sight || a.speed > 4 || Math.abs(a.y - car.pos.y) > 2.2) continue
    const x = a.x - car.pos.x,
      z = a.z - car.pos.z
    const range = Math.hypot(x, z)
    if (range > 12) continue
    if (range <= 10 && a.speed < 1.6 && (car.kph < 2 || car.pinned)) stopped = true
    for (let j = 0; j < i; j++) {
      const b = cops[j]
      if (b.crash || !b.sight || b.speed > 4 || Math.abs(b.y - car.pos.y) > 2.2) continue
      const bx = b.x - car.pos.x,
        bz = b.z - car.pos.z
      const dist = Math.hypot(bx, bz)
      if (dist > 12) continue
      // An L-shaped roadblock also counts. Two cars queued behind do not.
      if (x * bx + z * bz < 0.26 * range * dist || car.damage >= 100 || car.up.y < 0.3) return 1
    }
  }
  return stopped ? 0.6 : 0
}
