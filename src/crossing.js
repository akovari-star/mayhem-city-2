import { R, V } from './sim.js'
import { fleet } from './fleet.js'

const cell = n => Math.floor(n / 24)
const key = (x, z) => x * 128 + z
const nearby = (p, car) => Math.abs(p.y - car.y) < 2.45
const contains = (x, z, c) => {
  const a = x - c.x,
    b = z - c.z
  return Math.abs(a * c.cos - b * c.sin) < c.width && Math.abs(a * c.sin + b * c.cos) < c.length
}

// Use actual planar velocity, including reversing and sideways sliding.
// Project the entire footprint onto the direction of travel and its normal.
function vehicle(pos, yaw, w, l, vx, vz) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const speed = Math.hypot(vx, vz)
  const dx = speed > 0.3 ? vx / speed : -sin,
    dz = speed > 0.3 ? vz / speed : -cos
  const side = Math.abs(dx * cos - dz * sin),
    forward = Math.abs(dx * sin + dz * cos)
  const width = w / 2 + 0.54,
    length = l / 2 + 0.54
  return {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    cos,
    sin,
    dx,
    dz,
    width,
    length,
    speed,
    span: forward * width + side * length,
    nose: forward * length + side * width,
  }
}
function approaching(p, c) {
  if (c.speed < 0.45 || !nearby(p, c)) return false
  const x = p.x - c.x,
    z = p.z - c.z,
    ahead = x * c.dx + z * c.dz
  return ahead > 0 && ahead < c.nose + 0.64 * c.speed + 0.25 && Math.abs(z * c.dx - x * c.dz) < c.span
}
function landing(p, c, cars, world) {
  const nx = -c.dz,
    nz = c.dx
  const side = (p.x - c.x) * nx + (p.z - c.z) * nz
  const sign = side < 0 ? -1 : 1
  let fallback
  function test(dx, dz) {
    const x = p.x + dx,
      z = p.z + dz
    if (cars.some(o => nearby(p, o) && contains(x, z, o))) return
    const distance = Math.hypot(dx, dz)
    const blocked = world.castRay(
      new R.Ray(new V(p.x, p.y + 0.88, p.z), new V(dx / distance, 0, dz / distance)),
      distance + 0.22,
      false,
      R.QueryFilterFlags.ONLY_FIXED
    )
    const point = { x, z }
    if (!blocked && !cars.some(o => approaching({ x, z, y: p.y }, o))) return point
    if (!fallback || !blocked) fallback = point
  }
  for (const dir of [sign, -sign]) {
    const step = dir * (c.span + 0.68) - side
    const point = test(nx * step, nz * step)
    if (point) return point
  }
  // Both sides can be occupied at a junction. Look beyond the adjacent lane.
  for (let radius = 2; radius <= 20; radius += 2)
    for (let i = 0; i < 12; i++) {
      const point = test(radius * Math.cos((i * Math.PI) / 6), radius * Math.sin((i * Math.PI) / 6))
      if (point) return point
    }
  return fallback
}

export class Crossing {
  constructor() {
    this.cells = new Map()
  }
  add(c) {
    // At 90 km/h the look-ahead plus the longest vehicle is less than one cell.
    const a = cell(c.x),
      b = cell(c.z)
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const k = key(i, j)
        let list = this.cells.get(k)
        if (!list) this.cells.set(k, (list = []))
        list.push(c)
      }
  }
  step(crowd, car, h) {
    for (const [k, list] of this.cells) {
      if (!list.length) this.cells.delete(k)
      else list.length = 0
    }
    this.add(vehicle(car.pos, car.yaw, car.s.w, car.s.l, car.vel.x, car.vel.z))
    for (const it of crowd.traffic.all) {
      const [w, height, l] = fleet[it.type]
      if (it.crash) {
        // A wreck may slide sideways or roll. Use its projected bounds and
        // actual velocity, since lane direction and cruise speed are stale.
        const right = new V(w, 0, 0).applyQuaternion(it.q)
        const up = new V(0, height, 0).applyQuaternion(it.q)
        const front = new V(0, 0, l).applyQuaternion(it.q)
        const span = axis => Math.abs(right[axis]) + Math.abs(up[axis]) + Math.abs(front[axis])
        const v = it.body?.linvel()
        this.add(vehicle(it, 0, span('x'), span('z'), v?.x ?? 0, v?.z ?? 0))
      } else {
        this.add(vehicle(it, it.yaw, w, l, -Math.sin(it.yaw) * it.speed, -Math.cos(it.yaw) * it.speed))
      }
    }
    for (const p of crowd.people) {
      let jump = p.jump
      if (jump) {
        jump.age += h
        const u = Math.min(1, jump.age / 0.43),
          t = 1 - (1 - u) ** 2
        p.x = jump.fromX + (jump.x - jump.fromX) * t
        p.z = jump.fromZ + (jump.z - jump.fromZ) * t
        p.lift = 4 * u * (1 - u)
        if (jump.age >= 0.65) p.jump = jump = null
      }
      const cars = this.cells.get(key(cell(p.x), cell(p.z)))
      if (!cars?.length) continue
      // Last line of defence after physics, even for a blind turn, teleport,
      // stationary vehicle, or a second vehicle interrupting an earlier hop.
      const overlap = cars.find(c => nearby(p, c) && contains(p.x, p.z, c))
      const threat = overlap || (!jump && cars.find(c => approaching(p, c)))
      if (!threat) continue
      const end = landing(p, threat, cars, crowd.sim.world)
      // In an entirely blocked junction, leave the packed area before
      // resuming the walk. This also handles overlapping traffic pile-ups.
      if (!end) {
        const clearX = Math.max(...cars.map(o => o.x + Math.hypot(o.width, o.length))) + 1
        p.x = clearX
        p.jump = null
        p.lift = 0
        continue
      }
      if (p.partner) crowd.stopTalking(p)
      if (p.seat) {
        p.seat.sitter = null
        p.seat = null
      }
      if (p.state !== 'cross') p.state = 'walk'
      p.freeze = p.panic = 0
      p.chatWait = 2
      p.yaw = Math.atan2(p.x - threat.x, p.z - threat.z)
      if (overlap) {
        p.x = end.x
        p.z = end.z
      }
      p.jump = { ...end, fromX: p.x, fromZ: p.z, age: overlap ? 0.1 : 0 }
      p.lift = overlap ? 0.7 : 0
    }
  }
}
