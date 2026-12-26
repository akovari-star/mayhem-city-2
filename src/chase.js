// The last stretch of a pursuit. On the way to the scene a patrol obeys the
// lanes like everyone else (traffic.js). Once it can see the suspect close by it
// leaves them: it drives round standing cars, over pavements and through parks,
// and takes a place around the car. When it loses sight it returns to a lane.
import { R, V, Q, Y, clamp, angle } from './sim.js'
import { nearestCurve, curvePoint } from './map.js'
import { streets, attach, across, along, lanePosition, dx, dz } from './streets.js'

const begin = 60,
  // A unit held up in a queue may leave it from farther away, and no lane leads
  // to someone in a park or on the pier.
  beginBlocked = 84,
  giveUp = 112
const headings = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5]
// A cop's bumper, from its waist up: kerbs and tyres don't count as walls.
const nose = 2.4,
  lift = 0.13
const level = new R.Cuboid(0.94, 0.28, 0.4),
  room = new R.Cuboid(1.1, 0.4, 1.1),
  spot = { x: 0, y: 0, z: 0 },
  flat = { x: 0, y: 0, z: 0, w: 1 },
  way = new V(),
  right = new V(1, 0, 0),
  tilt = new Q()

export class Chase {
  constructor(traffic) {
    this.traffic = traffic
    this.sim = traffic.sim
  }
  get units() {
    return this.traffic.cops.filter(o => o.hunt === 'chase' && !o.crash)
  }
  // Decides at every thought whether this unit drives freely.
  active(it, p, h) {
    if (it.crash || (!it.hunt && !it.cop)) return false
    const range = Math.hypot(p.pos.x - it.x, p.pos.z - it.z),
      height = Math.abs(p.pos.y - 0.5 - it.y)
    if (it.hunt === 'chase') {
      it.lost = it.sight ? 0 : it.lost + h
      if (it.sight) it.search = null
      const patience = it.search ? 16 : 5.5
      if (!it.cop || it.lost > patience || range > giveUp || (height > 5 && !it.search)) {
        if (it.search) it.searched = it.search
        this.leave(it)
      }
    } else if (it.cop && it.body && !this.sim.baby) {
      const seen =
        it.sight &&
        height < 4.6 &&
        (range < begin || (range < beginBlocked && (it.wait > 0.4 || stray(p.pos))))
      // Nobody in view at the reported place, and it lies off the road: look there.
      const place = this.traffic.lastKnown
      const search =
        !seen &&
        !it.sight &&
        place &&
        (stray(place) || it.wait > 2) &&
        it.searched !== place &&
        Math.hypot(place.x - it.x, place.z - it.z) < beginBlocked
      if (seen || search) {
        it.hunt = 'chase'
        it.search = search ? place : null
        it.lost = it.back = it.pushed = it.tries = it.ease = 0
        it.corner = it.id % 2 ? 1.15 : -1.15
        it.slot = null
        it.turn = it.pass = it.crossing = it.plan = null
        it.floor = it.y
        it.pitch = 0
      }
    }
    if (it.hunt && !it.body) this.join(it)
    return !!it.hunt
  }
  // Does this unit need to meet real obstacles this far from the player?
  wantsBody(it) {
    const place = this.traffic.lastKnown
    return (
      !!it.hunt ||
      (it.cop &&
        (it.sight || (place && stray(place) && Math.hypot(place.x - it.x, place.z - it.z) < beginBlocked)))
    )
  }
  leave(it) {
    if (it.hunt !== 'chase') return
    it.hunt = 'return'
    it.lost = 0
    it.slot = null
    it.edge = nearestStreet(it)
  }
  // Back to the rules of the road.
  join(it) {
    const edge = nearestStreet(it)
    it.outer = Math.abs(across(it.x - edge.to.x, it.z - edge.to.z, edge.d)) > 4.4 && edge.lanes === 2
    attach(it, edge)
    it.speed = Math.max(0, it.speed)
    it.hunt = it.slot = null
    it.wait = 0
  }
  ground(x, z, y) {
    const hit = this.sim.world.castRay(
      new R.Ray({ x, y: y + 1.6, z }, { x: 0, y: -1, z: 0 }),
      5,
      true,
      R.QueryFilterFlags.ONLY_FIXED
    )
    return hit ? y + 1.6 - hit.timeOfImpact : null
  }
  // Free metres ahead of the bumper in one direction. A slope is not an obstacle;
  // water and other drops are.
  clear(it, yaw, reach, player) {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    Object.assign(spot, { x: it.x, y: it.y + 0.86, z: it.z })
    way.set(-sin, 0, -cos)
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
    const hit = this.sim.world.castShape(
      spot,
      q,
      way,
      level,
      0,
      reach + nose,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      undefined,
      it.body,
      player === undefined ? undefined : c => c.parent()?.handle !== player
    )
    let free = reach
    if (hit && Math.abs(hit.normal1.y) < 0.6) free = Math.min(reach, hit.time_of_impact + 0.4 - nose)
    for (const d of [nose + 1.2, nose + 5]) {
      if (d - nose > free) break
      const floor = this.ground(it.x - sin * d, it.z - cos * d, it.y)
      if (floor === null || floor < it.y - 1.1) return Math.min(free, d - nose - 2)
    }
    return free
  }
  // Where this unit wants to be.
  station(it, p, tier) {
    if (it.search) return { x: it.search.x, z: it.search.z, stop: true, speed: 13 }
    const units = this.units,
      rank = Math.max(0, units.indexOf(it))
    const n = Math.hypot(p.front.x, p.front.z) || 1,
      fx = p.front.x / n,
      fz = p.front.z / n
    const top = 21 + tier * 2.4
    if (p.kph < 13 || p.pinned) {
      // With more stars they stand closer.
      const gap = tier < 3 ? 1.1 : 0.5,
        long = p.s.l / 2 + nose + gap,
        wide = p.s.w / 2 + nose + gap * 0.7
      // Behind, in front, then the doors.
      const places = [
        [-fx * long, -fz * long],
        [fx * long, fz * long],
        [-fz * wide, fx * wide],
        [fz * wide, -fx * wide],
      ]
      let best = Infinity,
        slot = null
      for (const [i, [x, z]] of places.entries()) {
        if (units.some(o => o !== it && o.slot === i)) continue
        Object.assign(spot, { x: p.pos.x + x, y: p.pos.y + 0.6, z: p.pos.z + z })
        const blocked =
          this.ground(spot.x, spot.z, p.pos.y - 0.5) === null ||
          this.sim.world.intersectionWithShape(spot, flat, room, R.QueryFilterFlags.ONLY_FIXED)
        const cost =
          Math.hypot(spot.x - it.x, spot.z - it.z) +
          (blocked ? 60 : 0) +
          (i > 1 ? 3 : 0) -
          (it.slot === i ? 5 : 0)
        if (cost < best) {
          best = cost
          slot = i
        }
      }
      it.slot = slot
      const [x, z] = places[slot] ?? [-fx * (long + 5), -fz * (long + 5)]
      return { x: p.pos.x + x, z: p.pos.z + z, stop: true, speed: Math.min(top, 17) }
    }
    it.slot = null
    // Aim where the car will be, not where it is.
    const speed = p.kph / 3.6,
      ux = p.vel.x / speed,
      uz = p.vel.z / speed
    const lead = clamp(Math.hypot(p.pos.x - it.x, p.pos.z - it.z) / Math.max(9, it.speed), 0, 1.2)
    const x = p.pos.x + p.vel.x * lead,
      z = p.pos.z + p.vel.z * lead
    // Two stars: follow and wait for a mistake. From three stars the first unit
    // pushes from behind and the others close the sides and the front. From five
    // it aims for a rear corner, which turns a car round.
    const [ahead, side] =
      tier < 3
        ? [-9 - rank * 7, 0]
        : [
            tier < 5 ? [-1, 0] : [0.4, it.corner],
            [4, 2.9],
            [4, -2.9],
            [15, 0],
            [15, 3.2],
            [-9, 0],
            [-3, 3.4],
            [-3, -3.4],
          ][rank % 8]
    const gap = (p.pos.x - it.x) * ux + (p.pos.z - it.z) * uz
    // In front already and the suspect is coming: pull across their path and
    // hold the road there.
    if (tier >= 3 && gap < -9 && -Math.sin(it.yaw) * ux - Math.cos(it.yaw) * uz < 0.3)
      return { x: p.pos.x - ux * gap, z: p.pos.z - uz * gap, stop: true, speed: 11 }
    const range = Math.hypot(p.pos.x - it.x, p.pos.z - it.z),
      time = this.sim.time
    // Hard pushes are for a fast car. A slow one would only be helped along.
    const push = p.kph > 60 ? 3 + tier * 0.3 : 2.4
    let pace = Math.sqrt((speed + push) ** 2 + 16 * Math.max(0, range - 6))
    // Following: match the suspect's speed at a distance.
    if (tier < 3) pace = Math.min(pace, Math.max(0, speed + (range + ahead) * 0.55))
    else {
      // A push, not a tow: after each nudge it drops back before the next.
      if (gap > 0 && range < p.s.l / 2 + nose + 0.2) {
        if (it.ease <= time) it.corner = -it.corner // the other side next time
        it.ease = time + 2.5 - tier * 0.15
      }
      if (it.ease > time) pace = Math.max(0, Math.min(pace, speed + (range - 9) * 0.5))
    }
    return { x: x + ux * ahead - uz * side, z: z + uz * ahead + ux * side, speed: Math.min(top, pace) }
  }
  think(it, p, h, tier) {
    let goal
    if (it.hunt === 'chase') goal = this.station(it, p, tier)
    else {
      const e = it.edge
      if (e.coast) return this.join(it)
      const a = clamp(along(it.x - e.from.x, it.z - e.from.z, e.d) + 13, 17, e.size - 16),
        off = lanePosition(it, e, false)
      goal = {
        x: e.from.x + dx[e.d] * a - dz[e.d] * off,
        z: e.from.z + dz[e.d] * a + dx[e.d] * off,
        speed: 9,
      }
      it.lost += h
      const wide = Math.abs(across(it.x - e.from.x, it.z - e.from.z, e.d) - off)
      if ((wide < 1.6 && Math.abs(angle(e.d * (Math.PI / 2) - it.yaw)) < 0.6) || it.lost > 14)
        return this.join(it)
    }
    const x = goal.x - it.x,
      z = goal.z - it.z,
      far = Math.hypot(x, z),
      range = Math.hypot(p.pos.x - it.x, p.pos.z - it.z)
    // Drive round a suspect who has stopped; only a moving one gets pushed.
    const player = goal.stop ? undefined : p.body?.handle
    const v = it.body.linvel(),
      moved = -Math.sin(it.yaw) * v.x - Math.cos(it.yaw) * v.z
    const arrived =
      goal.stop &&
      (far < 1.5 ||
        goal.speed === 0 ||
        (it.held && far < 3.4) ||
        (range < 8.4 && it.pushed > 0.6) ||
        (range < 16 && it.tries > 1))
    it.held = arrived
    // It gave up on a way in; a little later another one may be open.
    it.tries = Math.max(0, it.tries - h * 0.22)
    let target = 0,
      yaw = it.yaw,
      brake = 13
    if (it.back > 0) {
      // Blocked: reverse out, the wheel turned the other way.
      it.back -= h
      const behind = this.clear(it, it.yaw + Math.PI, 5, player)
      target = behind > 1 ? -3.6 : 0
      if (target) yaw += 0.8 * it.swing
      else it.back = 0
    } else if (!arrived) {
      const want = Math.atan2(-x, -z),
        reach = clamp(it.speed * 1.3 + 8, 8, 62)
      let best = -Infinity,
        free = 0
      for (const off of headings) {
        const clear = this.clear(it, want + off, reach, player)
        const score =
          Math.max(0, Math.min(clear, far + 1) / Math.min(reach, far + 1)) * 1.7 -
          Math.abs(off) * 0.55 -
          Math.abs(angle(want + off - it.yaw)) * 0.1
        if (score > best) {
          best = score
          yaw = want + off
          free = clear
        }
        // Nothing beats a clear road straight to the goal.
        if (!off && clear >= Math.min(reach, far)) break
      }
      const swing = Math.abs(angle(yaw - it.yaw))
      target = Math.min(goal.speed, Math.sqrt(22 * Math.max(0, free - 0.6)) + 0.6)
      if (swing > 0.35) target = Math.min(target, Math.max(3.4, 7.5 / swing))
      // The car still travels where its bonnet points, whatever the wheel says.
      if (swing > 0.12 && it.speed > 2.5) {
        const ahead = this.clear(it, it.yaw, reach, player)
        target = Math.min(target, Math.sqrt(20 * Math.max(0, ahead - 1)) + 0.8)
      }
      // A turn between two walls is no place for speed: look to both sides of the
      // line as well, because at 50 km/h it needs that room.
      if (target > 7 && it.speed > 6 && Math.abs(angle(want - it.yaw)) > 0.3) {
        const room = Math.min(
          this.clear(it, yaw + 0.24, reach, player),
          this.clear(it, yaw - 0.24, reach, player)
        )
        target = Math.min(target, Math.max(7, Math.sqrt(15 * Math.max(0, room - 1)) + 2))
      }
      if (target < it.speed - 2) brake = 18
      if (goal.stop) target = Math.min(target, Math.sqrt(9 * Math.max(0, far - 0.8)) + 0.7)
      // The wheels turn but the car does not move, or there is no way ahead.
      it.pushed = (it.speed > 1.2 && moved < 0.45) || free < 0.7 ? it.pushed + h : Math.max(0, it.pushed - h)
      if (it.pushed > 0.75 && range > 8.4) {
        it.back = 0.9 + 0.12 * (it.id % 5)
        it.swing = angle(want - it.yaw) > 0 ? -1 : 1
        it.pushed = 0
        it.tries++
      }
    }
    it.braking = target < it.speed - 0.4 || Math.abs(target) < 0.3
    // A blocked car does not keep the speed it cannot reach.
    if (it.speed > moved + 4) it.speed = moved + 4
    it.speed += clamp(target - it.speed, -brake * h, (6.4 + tier * 0.6) * h)
    if (arrived && Math.abs(it.speed) < 0.7) it.speed = 0
    const pace = Math.abs(it.speed),
      rate = Math.min(pace * 0.42, 2, 13 / Math.max(5, pace))
    it.yaw = angle(it.yaw + clamp(angle(yaw - it.yaw), -rate * h, rate * h))
    it.wait = pace < 0.16 && !arrived ? it.wait + h : 0
    // The road under both axles: kerbs, ramps and the pavement.
    const sin = Math.sin(it.yaw),
      cos = Math.cos(it.yaw)
    const front = this.ground(it.x - sin * 1.45, it.z - cos * 1.45, it.y) ?? it.y,
      rear = this.ground(it.x + sin * 1.45, it.z + cos * 1.45, it.y) ?? it.y
    it.floor = (front + rear) / 2
    it.pitch = clamp(Math.atan2(front - rear, 2.9), -0.4, 0.4)
  }
  // Every physics step: hold the body just clear of the kerbs.
  move(it) {
    if (!it.hunt) {
      it.floor = it.height || 0
      it.pitch = 0
    }
    const y = it.floor + it.cy + lift,
      pos = it.body.translation()
    it.lift = lift
    it.q.setFromAxisAngle(Y, it.yaw)
    if (it.pitch) it.q.multiply(tilt.setFromAxisAngle(right, it.pitch))
    return clamp((y - pos.y) / 0.07 + it.speed * Math.sin(it.pitch), -7, 7)
  }
}
// Too far from every lane to be reached by keeping to one.
const stray = ({ x, z }) =>
  x > 511 ||
  (Math.abs(x - Math.round(x / 100) * 100) > 10.5 && Math.abs(z - Math.round(z / 100) * 100) > 10.5)
// The flyover starts and ends at street level, but no other street runs along it.
const onFlyover = ({ x, y = 0, z }) =>
  Math.abs(z + 300) < 5.5 && x > -396 && x < 296 && (y > 1.4 || Math.abs(x - Math.round(x / 100) * 100) > 11)
const lanes = streets.filter(e => !e.coast)
export function nearestStreet(it) {
  const { x, z, yaw = 0 } = it,
    fly = onFlyover(it)
  if (x < -520) {
    // The causeway: take the direction it is already facing.
    const { yaw: ahead } = curvePoint(nearestCurve(x, z))
    const sign = Math.cos(ahead - yaw) > 0 ? 1 : -1
    return streets.find(e => e.coast === sign)
  }
  let best = Infinity,
    pick
  for (const e of lanes) {
    if (e.fly !== fly) continue
    const a = along(x - e.from.x, z - e.from.z, e.d)
    if (a < -20 || a > e.size + 20) continue
    const cost =
      Math.abs(across(x - e.from.x, z - e.from.z, e.d) - 2.5) +
      Math.max(0, 17 - a) * 0.7 +
      Math.max(0, a - e.size + 34) * 0.7 +
      Math.abs(angle(e.d * (Math.PI / 2) - yaw)) * 5
    if (cost < best) {
      best = cost
      pick = e
    }
  }
  return pick || lanes[0]
}
