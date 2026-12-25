import { roadsX, roadsZ, lane, roadWidth, bridge, curvePoint, nearestCurve } from './map.js'
import { clamp } from './sim.js'

export const dx = [0, -1, 0, 1],
  dz = [-1, 0, 1, 0]
export const along = (x, z, d) => x * dx[d] + z * dz[d]
export const across = (x, z, d) => -x * dz[d] + z * dx[d]
export const grid = x => Math.round(x / 100) * 100
export const nodes = roadsX.flatMap(x => roadsZ.map(z => ({ x, z, out: [] })))
const at = (x, z) =>
  Math.abs(x) <= 500 && Math.abs(z) <= 700 ? nodes[(x / 100 + 5) * 15 + z / 100 + 7] : null
export const streets = []
function link(a, b, d, coast = 0) {
  const size = coast ? 1630 : Math.hypot(a.x - b.x, a.z - b.z)
  const e = { from: a, to: b, d, size, coast, fly: !coast && size > 100, road: d % 2 ? a.z : a.x }
  e.lanes = coast || e.fly || roadWidth(e.road, !(d % 2)) < 14 ? 1 : 2
  e.id = streets.length
  streets.push(e)
  a.out.push(e)
}
for (const a of nodes) {
  const { x, z } = a
  for (let d = 0; d < 4; d++) {
    if (d === 1 && x === -500 && Math.abs(z) === 600) {
      link(a, at(x, -z), 1, Math.sign(z))
      continue
    }
    if (d % 2 && ((x === 300 && d === 3) || (x === 400 && d === 1)) && !bridge(z)) continue
    if (z === -300 && d % 2 && x + dx[d] * 50 > -400 && x + dx[d] * 50 < 300) {
      if (x === -400 || x === 300) link(a, at(x === 300 ? -400 : 300, z), d)
      continue
    }
    const b = at(x + dx[d] * 100, z + dz[d] * 100)
    if (b) link(a, b, d)
  }
}
// Directions run north, west, south, east. Lateral signs are in the
// driver's frame, just like lane offsets, the paint and the lamps.
export const turnSide = (from, to) => (to === from ? 0 : to === (from + 1) % 4 ? -1 : 1)
export const arrival = e => (e.coast ? 3 : e.d)
export const exits = streets.map(e => e.to.out.filter(a => a.d !== (arrival(e) + 2) % 4))
const allowed = streets.map(e => {
  const options = exits[e.id]
  if (e.lanes === 1 || options.length === 1) return [options, options]
  return [options.filter(a => turnSide(e.d, a.d) !== 1), options.filter(a => turnSide(e.d, a.d) !== -1)]
})
export const laneExits = (e, outer) => allowed[e.id][outer ? 1 : 0]
// Leave room between the last lane change and the painted arrows.
export const commitDistance = 40
export function indicator(it) {
  if (it.turn) return turnSide(it.dir, it.turn.next)
  if (
    it.plan &&
    it.plan.d !== it.dir &&
    remaining(it) <= commitDistance &&
    laneExits(it.edge, it.outer).includes(it.plan)
  )
    return turnSide(it.dir, it.plan.d)
  if (it.change > 0) {
    const current = across(it.x - it.edge.to.x, it.z - it.edge.to.z, it.dir)
    if (Math.abs(current - it.offset) > 0.55) return it.outer ? 1 : -1
  }
  return 0
}

// A distance table lets dispatch compare real road distances without running
// a separate pathfinder every frame. There are no exits below the flyover.
for (const [i, n] of nodes.entries()) n.id = i
for (const n of nodes) {
  n.cost = new Float32Array(nodes.length).fill(Infinity)
  n.cost[n.id] = 0
  for (const e of n.out) n.cost[e.to.id] = e.size
}
for (const k of nodes)
  for (const a of nodes) {
    const base = a.cost[k.id]
    if (!isFinite(base)) continue
    for (let j = 0; j < nodes.length; j++) a.cost[j] = Math.min(a.cost[j], base + k.cost[j])
  }
export const rider = it => it.type === 'bike' || it.type === 'scooter'
export function exitLane(it, e) {
  if (e.lanes === 1) return rider(it)
  if (it.edge.lanes === 1) return rider(it) || turnSide(it.dir, e.d) === 1
  return it.outer
}
export function lanePosition(it, e, outer = exitLane(it, e)) {
  const vertical = !(e.d % 2)
  if (e.coast) return 2.4
  if (rider(it) && (outer || e.lanes === 1)) return roadWidth(e.road, vertical) * 0.5 - 0.76
  return lane(e.road, vertical, outer)
}
export function attach(it, edge) {
  it.edge = edge
  it.dir = edge.d
  it.road = edge.road
  it.vert = !(it.dir % 2)
  it.offset = lanePosition(it, edge, it.outer)
  it.plan = null
  it.change = 0
  it.turn = null
  it.coastDir = edge.coast
  it.coast = edge.coast ? nearestCurve(it.x, it.z) : null
}
export function roadFor(it) {
  const axis = it.vert ? it.z : it.x
  return streets.find(
    e =>
      e.d === it.dir &&
      !e.coast &&
      e.road === it.road &&
      axis >= Math.min(it.vert ? e.from.z : e.from.x, it.vert ? e.to.z : e.to.x) &&
      axis <= Math.max(it.vert ? e.from.z : e.from.x, it.vert ? e.to.z : e.to.x)
  )
}
export function reportAt(car) {
  const { x, z, y } = car.pos,
    // Rocking to and fro between two bumpers is not a direction of travel.
    settled = car.kph <= 6 || car.pinned,
    v = settled ? car.front : car.vel
  let d = Math.abs(v.z) > Math.abs(v.x) ? (v.z > 0 ? 2 : 0) : v.x > 0 ? 3 : 1
  const gx = clamp(grid(x), -500, 500),
    gz = clamp(grid(z), -700, 700)
  // After a spin the bonnet may point at a shop instead of along the road.
  if (settled && x >= -511) {
    if (Math.abs(x - gx) + 10 < Math.abs(z - gz)) d = v.z > 0 ? 2 : 0
    if (Math.abs(z - gz) + 10 < Math.abs(x - gx)) d = v.x > 0 ? 3 : 1
  }
  const nearest = at(gx, gz)
  let rear = nearest,
    front = nearest
  const a = along(x - gx, z - gz, d)
  if (a > 3) front = at(gx + dx[d] * 100, gz + dz[d] * 100) || nearest
  if (a < -3) rear = at(gx - dx[d] * 100, gz - dz[d] * 100) || nearest
  let coast = 0
  if (x < -511) {
    coast = nearestCurve(x, z)
    const { yaw } = curvePoint(coast)
    const sign = -Math.sin(yaw) * v.x - Math.cos(yaw) * v.z > 0 ? 1 : -1
    rear = at(-500, 600 * sign)
    front = at(-500, -600 * sign)
  } else if (y > 1.8 && Math.abs(z + 300) < 6 && x > -400 && x < 300) {
    rear = at(d === 3 ? -400 : 300, -300)
    front = at(d === 3 ? 300 : -400, -300)
  }
  return { x, z, d, rear, front, coast, moving: car.kph > 9 && !car.pinned, speed: car.kph / 3.6 }
}

// Extrapolate a radio report along connected streets for at most two
// blocks. Keep the actual last sighting separate for the escape timer.
export function predict(report, seconds) {
  if (!report.moving || report.coast || seconds <= 0) return report
  const { d, speed } = report
  let { front, rear, x, z } = report
  let distance = Math.min(200, speed * seconds)
  while (distance > 0) {
    const gap = Math.max(0, along(front.x - x, front.z - z, d))
    const step = Math.min(gap, distance)
    x += dx[d] * step
    z += dz[d] * step
    distance -= step
    if (distance <= 0) break
    const next = front.out.find(e => e.d === d && !e.coast)
    if (!next) break
    rear = front
    front = next.to
  }
  return { ...report, front, rear, x, z }
}
export const remaining = it =>
  it.edge.coast
    ? Math.abs((it.coastDir > 0 ? 248 : 0) - it.coast) * 6.48 + 11
    : along(it.edge.to.x - it.x, it.edge.to.z - it.z, it.dir)

export function routeCost(it, report, crossing) {
  const { front, rear, d, x, z, coast } = report
  const e = it.edge
  if (e.coast && coast && (coast - it.coast) * e.coast > 0) return Math.abs(coast - it.coast) * 6.48
  const same = it.dir === d && Math.abs(across(x - it.x, z - it.z, d)) < 10
  const lead = along(x - it.x, z - it.z, d)
  if (same && lead > 0 && lead < remaining(it) + 8 && !crossing) return lead
  if (!report.moving && it.dir % 2 === d % 2 && Math.abs(across(x - it.x, z - it.z, it.dir)) < 11) {
    const range = along(x - it.x, z - it.z, it.dir)
    if (range > 0 && range < remaining(it) + 8) return range
  }
  const goal = crossing ? front : rear
  const backwards = (it.dir + 2) % 4 === d && Math.abs(across(x - it.x, z - it.z, d)) < 13
  // A committed turn cannot be cancelled by dispatch.
  if (it.plan && (it.turn || it.crossing || remaining(it) <= 14)) {
    const exit = it.plan
    const a = along(x - e.to.x, z - e.to.z, exit.d)
    if (
      a > 0 &&
      a < exit.size &&
      Math.abs(across(x - e.to.x, z - e.to.z, exit.d)) < 11 &&
      (!report.moving || exit.d === d)
    )
      return remaining(it) + a
    return remaining(it) + exit.size + exit.to.cost[goal.id]
  }
  return (
    remaining(it) +
    e.to.cost[goal.id] +
    (backwards && report.moving ? 310 : 0) +
    (crossing && it.dir % 2 === d % 2 ? 70 : 0)
  )
}
// Choose only at junctions. Once committed, finish the turn even when
// the suspect swerves or disappears. Never use the suspect as a steering point.
export function exitFor(it, report) {
  const n = it.edge.to,
    straight = n.out.find(e => e.d === it.dir)
  const options = n.out.filter(e => e.d !== (it.dir + 2) % 4)
  const { d, front, rear, moving, coast } = report
  if (it.role === 'cross' && !moving) {
    // For a stopped suspect, approach from the far junction in the
    // opposite, legal lane and stop alongside the front of the car.
    if (n === front) {
      const cover = options.find(e => e.d === (d + 2) % 4)
      if (cover) return cover
    }
    return (
      options.slice().sort((a, b) => a.size + a.to.cost[front.id] - b.size - b.to.cost[front.id])[0] ||
      n.out[0]
    )
  }
  if (it.role === 'cross' && n === front && it.dir % 2 !== d % 2 && straight) {
    it.role = 'tail'
    it.crossed = true
    return straight
  }
  if (straight && it.role === 'tail' && it.dir === d && n === front && !coast) return straight
  const cut = it.role === 'cross' && moving && !coast && front !== n
  const goal = cut ? front : rear
  if (!cut && n === rear) {
    const follow = options.find(e => (coast ? e.coast : e.d === d))
    if (follow) return follow
  }
  let best = Infinity,
    choice
  for (const e of options) {
    let cost = e.size + e.to.cost[goal.id] + (e === straight ? 0 : 12)
    if (cut && e.to === front && e.d % 2 === d % 2) cost += 235
    if (moving && !coast && e.d === (d + 2) % 4 && Math.abs(across(report.x - n.x, report.z - n.z, d)) < 13)
      cost += 420
    if (cost < best) {
      best = cost
      choice = e
    }
  }
  return choice || n.out[0]
}
