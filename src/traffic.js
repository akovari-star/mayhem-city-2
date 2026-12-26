import { Flow, stoppingLine } from './flow.js'
import { dent } from './crush.js'
import { V, R, random, clamp, angle, upYaw, mix, Y } from './sim.js'
import { lane, roadWidth, ramps, curvePoint, causeway } from './map.js'
import { FleetRenderer, fleet, small } from './fleet.js'
import { unitsFor } from './wanted.js'
import { Chase } from './chase.js'
import { vehicleValue } from './ledger.js'
import {
  dx,
  dz,
  across,
  along,
  streets,
  attach,
  roadFor,
  remaining,
  reportAt,
  predict,
  routeCost,
  exitFor,
  laneExits,
  commitDistance,
  lanePosition,
  rider,
} from './streets.js'
const half = Math.PI / 2
const paint = [
  0x287394, 0xd22927, 0xe3e5e8, 0x89969f, 0x153b60, 0xe7d9bb, 0x9e1627, 0x41444d, 0x186c65, 0x9ea0aa,
  0x23252e, 0x3e63b2, 0xf4f0e2,
]
const kinds = [
  'sedan',
  'estate',
  'sedan',
  'taxi',
  'motor',
  'van',
  'sedan',
  'bike',
  'taxi',
  'estate',
  'sedan',
  'scooter',
  'truck',
  'sedan',
  'bus',
  'van',
  'sedan',
  'motor',
  'estate',
]
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const r = random(193)
const bucket = it => Math.floor(it.x / 52) + 64 * Math.floor(it.z / 52)
const flyHeight = x => clamp(Math.min(x + 400, 300 - x) * 0.069, 0, 6.9)
function make(type, dir, road, alongPos, outer = false, col) {
  const vertical = !(dir % 2),
    a = lane(road, vertical, outer),
    w = roadWidth(road, vertical)
  const offset = small(type) && type !== 'motor' ? w * 0.5 - 0.76 : a
  const x = vertical ? road - dz[dir] * offset : alongPos,
    z = vertical ? alongPos : road + dx[dir] * offset
  const color =
    col ||
    (type === 'taxi'
      ? 0xffb400
      : type === 'bus'
        ? 0x0d99af
        : type === 'van'
          ? 0xf0f0ef
          : type === 'police'
            ? 0x101b31
            : paint[(r() * paint.length) | 0])
  let speed = type === 'bus' ? 8.1 : type === 'bike' ? 5 : type === 'scooter' ? 4.5 : 8.5 + r() * 6.2
  const q = upYaw(dir * half)
  return {
    kind: 'traffic',
    type,
    x,
    z,
    y: 0,
    yaw: dir * half,
    q,
    dir,
    color,
    body: null,
    speed,
    desired: speed,
    crash: 0,
    road,
    outer,
    offset,
    age: 0,
    wait: 0,
    panic: 0,
    vert: vertical,
  }
}
export class Traffic {
  constructor(stage, sim, fx) {
    this.stage = stage
    this.sim = sim
    this.fx = fx
    if (stage.scene) this.render = new FleetRenderer(stage)
    this.flow = new Flow()
    this.chase = new Chase(this)
    this.vehicles = []
    this.patrols = []
    this.cells = new Map()
    this.tick = 0
    this.inSight = false
    this.all = []
    this.cops = []
    this.serial = 0
    this.next = 0
    this.lightTime = 12
    // Moving loose objects that drivers react to. Main refreshes the list.
    this.obstacles = []
    this.populate()
    this.limit({ x: 2, z: 34 })
  }
  populate() {
    for (const [type, dir, road, u, outer, col, speed] of [
      ['taxi', 0, 0, 19, true, 0xffb400, 0],
      ['sedan', 2, 0, 16, false, 0x1b576f, 6],
      ['van', 2, 0, 6, true, null, 7],
      ['sedan', 0, 0, -13, false, 0xb63829, 11],
      ['estate', 0, 0, -26, true, 0x30769b, 12],
      ['motor', 2, 0, -16, false, null, 0],
      ['bus', 3, 0, -16, false, null, 13],
      ['sedan', 1, 0, 14, false, 0xe22325, 11],
      ['sedan', 3, 0, -42, true, 0xe2dfd5, 11],
      ['taxi', 1, 0, 35, false, null, 9],
      ['truck', 2, 0, -36, true, 0xf0e3c2, 8],
      ['sedan', 0, 0, 53, false, 0x4e92b3, 5],
    ]) {
      const it = make(type, dir, road, u, outer, col)
      it.speed = speed
      this.add(it)
    }
    this.add(make('police', 0, 0, 165))
    // Allocate the entire fleet once, before the first frame. Simulation
    // detail changes with distance, never a driver's identity or destination.
    for (const edge of streets) {
      if (edge.coast) {
        for (let i = 5; i < 246; i += 8) {
          const it = make(i === 101 ? 'police' : r() < 0.4 ? 'estate' : 'sedan', 0, 0, 0)
          Object.assign(it, curvePoint(i, 2.4 * edge.coast))
          if (edge.coast < 0) it.yaw += Math.PI
          it.q.setFromAxisAngle(Y, it.yaw)
          it.speed = 15
          this.add(it, edge)
        }
        continue
      }
      const n = edge.fly ? 14 : roadWidth(edge.road, !(edge.d % 2)) > 14 ? 3 : 2
      for (let j = 0; j < n; j++) {
        const alongPos =
          (edge.d % 2 ? edge.from.x : edge.from.z) +
          (dx[edge.d] + dz[edge.d]) * (16 + ((edge.size - 32) * (j + 0.5 + r() * 0.64 - 0.32)) / n)
        const patrol = j === 0 && r() < 0.049
        const it = make(
          patrol ? 'police' : kinds[(r() * kinds.length) | 0],
          edge.d,
          edge.road,
          alongPos,
          r() < 0.5
        )
        if (edge.fly) it.y = flyHeight(it.x)
        if (
          (Math.abs(it.x) < 10 && it.z > -56 && it.z < 70) ||
          ramps.some(a => dist(a, it) < 13) ||
          this.vehicles.slice(0, 13).some(a => dist(a, it) < 10)
        )
          continue
        this.add(it, edge)
      }
    }
  }
  add(it, edge = roadFor(it)) {
    if (rider(it)) it.outer = true
    attach(it, edge)
    it.id = this.serial++
    this.flow.start(it)
    it.cop = false
    it.lid = 'veh:' + it.id
    it.value = vehicleValue[it.type] ?? 2400
    it.label = it.type
    it.hit = (o, j, p, n) => this.impact(it, o, j, p, n)
    this.vehicles.push(it)
    if (it.type === 'police') this.patrols.push(it)
    return it
  }
  get capacity() {
    return [78, 116, 150][this.stage.quality]
  }
  // Keep riders in the background simulation during the star hunt.
  background(o) {
    return this.sim.baby && small(o.type)
  }
  setMode(pos) {
    this.standDown()
    for (const o of this.vehicles) {
      o.panic = 0
      if (this.sim.baby) o.speed = Math.min(o.speed * 0.76, 14)
    }
    this.limit(pos)
    this.tick = 0
  }
  limit(pos) {
    for (const o of this.all) o.local = false
    const near = []
    for (const o of this.vehicles) {
      o.range = (pos.x - o.x) ** 2 + (pos.z - o.z) ** 2
      if (o.range < 335 ** 2 && !this.background(o)) near.push(o)
    }
    near.sort((a, b) => a.range - b.range)
    this.all = near.slice(0, this.capacity)
    for (const o of this.all) o.local = true
    for (const o of this.vehicles) {
      if (
        o.body &&
        (!o.local ||
          o.range > (o.crash ? 95 : o.hunt ? 124 : o.cop || o.escort > this.sim.time ? 104 : 56) ** 2)
      )
        this.deactivate(o)
    }
  }
  arrive(car) {
    this.limit(car.pos)
  }
  // Manual recovery must not delete traffic under the chosen destination.
  clearRoad(point) {
    const { x, z, y = 0, yaw = 0 } = point
    for (const offset of [0, -9, 9, -18, 18, -27, 27]) {
      const target = { x: x + Math.sin(yaw) * offset, z: z + Math.cos(yaw) * offset }
      if (
        !this.vehicles.some(
          o => !this.background(o) && Math.abs(o.y - y) < 2.6 && dist(o, target) < 3.3 + fleet[o.type][2] / 2
        )
      )
        return target
    }
    return point
  }
  activate(it) {
    const [w, h, l, m] = fleet[it.type]
    const y = (it.cy = h * 0.432)
    const speed = it.crash ? 0 : it.speed
    const body = (it.body = this.sim.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(it.x, it.y + y + 0.016, it.z)
        .setRotation(it.q)
        .setAngularDamping(1.34)
        .setLinvel(-Math.sin(it.yaw) * speed, 0, -Math.cos(it.yaw) * speed)
        .enabledRotations(!!it.crash, true, !!it.crash)
        .setCcdEnabled(it.cop || false)
    ))
    this.sim.add(
      R.ColliderDesc.roundCuboid(w * 0.47 - 0.08, y - 0.08, l * 0.484 - 0.08, 0.08)
        .setMass(m)
        .setRestitution(0.26)
        .setFriction(it.crash ? 0.51 : 0),
      it,
      body
    )
  }
  deactivate(it) {
    if (it.body) {
      this.sim.remove(it.body)
      it.body = null
    }
  }
  impact(it, o, j, p, n) {
    if (!it.body || (!o && j < 3100)) return
    let m = fleet[it.type][3]
    const dv = j / m
    if (j < Math.max(58, m * 1.35)) return
    // Pushing and boxing in are part of the job of a chasing patrol. Only a real
    // crash puts it out of action.
    if ((it.hunt || it.cop) && !it.crash) {
      if (dv < (o?.cop ? 10 : o?.kind === 'player' ? 9.5 : 6)) {
        if (dv > 1.6) this.fx.burst(p, 'sparks', 8, 4)
        return
      }
      it.fault = o?.kind === 'player' && this.rammed(it, o)
      it.hunt = it.slot = null
    }
    if (!small(it.type) && this.sim.time - (it.dentedAt ?? -1) > 0.09) {
      it.dentedAt = this.sim.time
      const center = it.body.translation(),
        inverse = it.q.clone().invert()
      const local = new V().copy(p).sub(center).applyQuaternion(inverse)
      local.y += it.cy
      it.hits ??= []
      if (it.hits.length < 16) {
        const [w, h, l] = fleet[it.type]
        it.hits.push(dent(local, dv, n?.clone().applyQuaternion(inverse), w, h, l))
        if (dv > 9 && o && it.hits.length < 4) {
          this.fx.scatter(p, 'panel', 2, 6, it.color, [w * 0.36, 0.085, 0.225], it.body.linvel(), !!o.cause)
        }
      }
      if (it.crash) this.fx.burst(p, 'sparks', clamp(dv * 3, 5, 45), 6)
    }
    if (it.crash) {
      if (o?.kind === 'player' && o.cause && dv > 2.6 && this.sim.time - (it.struckAt ?? it.crash) > 0.65) {
        it.struckAt = this.sim.time
        it.cause = true
        it.causeTime = this.sim.time
        this.onWreckHit?.(dv, it, o, p)
      }
      return
    }
    // Carry responsibility through pile-ups without billing the player for
    // a stranger rear-ending a parked car or knocking over a lamp elsewhere.
    it.cause = !!o?.cause
    it.causeTime = this.sim.time
    it.crash = this.sim.time + 0.01
    it.braking = true
    it.body.setEnabledRotations(true, true, true, true)
    it.body.collider(0).setFriction(0.51)
    // After a glancing blow the rider can leave the saddle before the bicycle
    // loses its balance. It keeps its momentum and can still hit another object.
    if (it.type === 'bike' && it.speed > 2) {
      it.glide = 1.55 + r() * 1.14
      const velocity = it.body.linvel()
      const forward = clamp(
        Math.max(it.speed * 0.87, -Math.sin(it.yaw) * velocity.x - Math.cos(it.yaw) * velocity.z),
        2,
        11
      )
      it.body.setLinvel(
        { x: -Math.sin(it.yaw) * forward, y: Math.min(1, velocity.y), z: -Math.cos(it.yaw) * forward },
        true
      )
      it.body.setEnabledRotations(false, true, false, true)
      it.body.setAngvel({ x: 0, y: 0.24 * (r() - 0.5), z: 0 }, true)
      it.body.collider(0).setFriction(0.042)
    }
    if (o?.kind === 'player' || it.cop || o?.cop || o?.crash || small(it.type)) {
      this.fx.burst(p, 'sparks', clamp(j / 93, 5, 50), 8)
      if (j / m > 5) this.fx.burst(p, 'glass', 22, 5, it.color)
      if (dv > 6 && !small(it.type)) {
        // Suspension unloading and a short kick at the contact patch.
        // Rapier has already applied the lateral and longitudinal impulses.
        it.body.applyImpulseAtPoint(new V(0, m * clamp((dv - 6) * 0.14, 0, 3.8), 0), p, true)
      }
      this.onCrash?.(it, o, j, p)
      this.panic(it)
    } else this.onCrash?.(it, o, j, p, true)
  }
  // Did the patrol drive into the player rather than the other way round?
  rammed(it, o) {
    const x = o.pos.x - it.x,
      z = o.pos.z - it.z,
      n = Math.hypot(x, z) || 1
    const own = (-Math.sin(it.yaw) * x - Math.cos(it.yaw) * z) * (it.speed / n),
      theirs = -(o.prevVel.x * x + o.prevVel.z * z) / n
    return own > theirs + 1
  }
  panic(it) {
    for (let o of this.all) if (!o.cop && !o.crash && dist(it, o) < 24) o.panic = 1 + r() * 1.9
  }
  report(car, tier) {
    if (tier < 2) return
    if (!this.lastKnown) this.next = 4 - 0.2 * tier
    this.observedAt = this.sim.time
    this.goal = this.lastKnown = reportAt(car)
  }
  release(it) {
    it.cop = it.sight = false
    this.chase.leave(it)
    it.observation = null
    it.role = null
    it.pass = null
    if (!it.turn && !it.crossing) it.plan = null
  }
  standDown() {
    for (const o of this.cops) this.release(o)
    this.cops = []
    this.goal = this.lastKnown = null
    this.inSight = false
  }
  sees(it, p, tier) {
    const x = p.pos.x - it.x,
      z = p.pos.z - it.z,
      y = p.pos.y + 0.45 - it.y - 1
    const length = Math.hypot(x, y, z)
    if (length > 80 + 5 * tier || Math.abs(y) > 6) return false
    if (length < 3) return true
    if (-Math.sin(it.yaw) * x - Math.cos(it.yaw) * z < -10 && length > 29) return false
    const hit = this.sim.world.castRay(
      new R.Ray(new V(it.x, it.y + 1, it.z), new V(x / length, y / length, z / length)),
      length,
      true,
      R.QueryFilterFlags.ONLY_FIXED
    )
    return !hit
  }
  wanted(dt, player, tier, searching) {
    if (tier < 2) {
      if (this.lastKnown) this.standDown()
      return
    }
    if (!this.lastKnown) return
    this.next -= dt
    const n = unitsFor(tier)
    this.cops = this.cops.filter(it => {
      if (!it.crash) return true
      this.release(it)
      return false
    })
    while (this.cops.length > n) this.release(this.cops.pop())
    if (this.tick % 20 === 1) {
      this.inSight = false
      for (const o of this.cops) {
        o.sight = this.sees(o, player, tier)
        if (o.sight) this.inSight = true
        // Cars around a unit off its lane need a body to be driven round, and
        // they need it before the unit gets its own.
        o.escorted = this.chase.wantsBody(o)
        if (o.escorted)
          for (const near of this.all) if (!near.body && dist(near, o) < 38) near.escort = this.sim.time + 0.5
      }
      // A passing patrol can radio in a sighting even if dispatch has
      // already assigned all pursuit slots. No reports through buildings.
      if (
        !this.inSight &&
        this.cops.length &&
        this.patrols.some(o => !o.cop && !o.crash && dist(o, player.pos) < 75 && this.sees(o, player, tier))
      )
        this.inSight = true
      if (this.inSight) this.report(player, tier)
      else this.goal = predict(this.lastKnown, this.sim.time - this.observedAt)
    }
    if (searching || this.next > 0) return
    // Reassign a distant or gridlocked unit only for a substantial improvement.
    // The relieved patrol continues driving from its actual position.
    let relief = null
    if (this.cops.length >= n) {
      this.next = 2.5
      for (const o of this.cops) {
        if (o.sight || (o.wait < 3 && dist(o, this.lastKnown) < 95)) continue
        if (!relief || dist(o, this.lastKnown) > dist(relief, this.lastKnown)) relief = o
      }
      if (!relief) return
    }
    const crossing = relief
      ? relief.role === 'cross'
      : tier >= 4 && this.cops.filter(o => o.role === 'tail').length > this.cops.length / 2
    let best = Infinity,
      chosen
    for (const it of this.patrols) {
      if (it.cop || it.crash) continue
      const cost = routeCost(it, this.goal, crossing) + Math.min(it.wait, 4) * 10
      if (cost < best) {
        best = cost
        chosen = it
      }
    }
    if (!chosen) return
    if (relief) {
      if (best + 65 >= routeCost(relief, this.goal, crossing) + Math.min(relief.wait, 14) * 16) return
      this.cops.splice(this.cops.indexOf(relief), 1)
      this.release(relief)
    }
    this.next = 4.8 - tier * 0.26
    chosen.cop = true
    chosen.role = crossing ? 'cross' : 'tail'
    chosen.crossed = false
    chosen.panic = chosen.change = 0
    if (!chosen.turn && !chosen.crossing && remaining(chosen) > 14) chosen.plan = null
    this.cops.push(chosen)
  }
  // Temporarily use the adjacent opposing lane to clear a queue. Retain the
  // road edge and merge back before the next junction. No blind passes.
  bypass(it, player, leader) {
    const d = it.dir,
      edge = it.edge,
      reach = remaining(it)
    if (
      it.turn ||
      it.crossing ||
      edge.coast ||
      edge.fly ||
      it.outer ||
      it.change > 0 ||
      (reach < 16 && !it.pass) ||
      (it.pass && it.pass.edge !== edge)
    )
      return null
    if (
      !it.pass &&
      (!leader || leader.cop || leader.dir !== d || leader.speed > it.speed + 1 || leader.speed > 11)
    )
      return null
    const laneX = -lanePosition(it, edge, false)
    const here = across(it.x - edge.to.x, it.z - edge.to.z, d)
    let blocked = false
    const clear = (o, speed) => {
      if (Math.abs(o.y - it.y) > 2.35) return true
      const x = o.x - it.x,
        z = o.z - it.z
      const a = along(x, z, d)
      if (a < -8 || a > Math.min(reach + 9, 25 + it.speed * 1.35 + Math.max(0, -speed) * 1.8)) return true
      const side = here + across(x, z, d)
      if (Math.abs(side - laneX) < 2.9) return false
      if (Math.abs(side - it.offset) < 2.8 && a < 17 + it.speed * 0.6) blocked = true
      return true
    }
    if (!clear(player.pos, along(player.vel.x, player.vel.z, d))) return null
    const bin = bucket(it)
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        for (let o = this.cells.get(bin + 64 * i + j); o; o = o.link)
          if (o !== it && !this.background(o) && !clear(o, o.speed * Math.cos(o.yaw - d * half))) return null
    return blocked ? it.pass || { edge, offset: laneX } : null
  }
  // No lane is free: the siren opens a gap between the two queues, or between the
  // two lanes of an avenue, just wide enough for one car.
  squeeze(it, leader) {
    const edge = it.edge
    if (it.turn || it.crossing || edge.coast || edge.fly) return null
    if (it.pass?.centre) return it.pass.edge === edge ? it.pass : null
    if (it.wait < 1.2 || !leader || leader.speed > 1.5 || leader.crash) return null
    return {
      edge,
      centre: true,
      offset: edge.lanes === 2 ? roadWidth(edge.road, !(edge.d % 2)) * 0.246 : 0.1,
    }
  }
  // Follow the centre of the assigned lane, including through the two
  // grade-separated roads. Steering never points at a player's coordinates.
  steer(it, h, tier) {
    const e = it.edge,
      node = e.to,
      d = it.dir,
      v = it.vert
    let reach = remaining(it)
    let target = it.cop ? 19 + tier * 2.2 : Math.min(it.desired, 50 / 3.6)
    let yaw = d * half
    if (e.coast) {
      let i = it.coast
      for (let j = -3; j <= 3; j++) {
        const k = it.coast + j
        if (k >= 0 && k <= 248 && dist(it, causeway[k]) < dist(it, causeway[i])) i = k
      }
      it.coast = i
      const end = e.coast === 1 ? 248 : 0
      if (Math.abs(i - end) < 6 && it.x >= -546) {
        it.dir = 3
        it.road = node.z
        it.vert = false
        it.coast = null
        it.coastDir = 0
        it.edge = { id: e.id, from: e.from, to: node, d: 3, road: node.z, lanes: 1 }
        it.outer = false
        it.offset = lane(node.z, false)
        return this.steer(it, h, tier)
      }
      const point = curvePoint(clamp(i + 2 * e.coast, 0, 248), 2.4 * e.coast)
      yaw = Math.atan2(it.x - point.x, it.z - point.z)
      it.height = causeway[i].y
      target = it.cop ? Math.min(target + 5, 35) : it.desired + 5
      if (Math.abs(i - end) < 6) target = Math.min(target, 10)
    } else {
      it.height = e.fly ? flyHeight(it.x) : 0
      const toLine = reach - stoppingLine(it, node)
      if (!it.turn && reach < 74) {
        // A tail can react to a reported turn until it reaches its braking
        // point. After that it must finish the manoeuvre and go round the block.
        if (
          !it.plan ||
          (it.cop &&
            !it.crossing &&
            !it.crossed &&
            reach > Math.max(23, it.speed * 1.35) &&
            it.observation !== this.goal)
        ) {
          it.plan = it.cop && this.goal ? exitFor(it, this.goal) : this.flow.route(it)
          it.observation = this.goal
        }
        if (!it.cop && reach <= commitDistance) {
          // A missed lane change means missing the turn. Keep the destination
          // and find a legal way back from the next junction.
          const options = laneExits(e, it.outer)
          if (!options.includes(it.plan)) it.plan = options.find(a => a.d === d) || options[0]
          // Once a turn has been signalled, keep it through the entire queue.
          if (
            it.plan.d === d &&
            options.length > 1 &&
            it.wait > 6 &&
            toLine < 3 &&
            !it.crossing &&
            this.sim.time > (it.recheck || 0) &&
            (it.wait > 19 || !this.flow.space(it, it.plan))
          ) {
            it.recheck = this.sim.time + 9
            it.plan = this.flow.route(it, true, options)
          }
          if (toLine < 34 && !this.flow.gate(it, this, reach)) {
            target = Math.min(target, Math.sqrt(Math.max(0, toLine) * 8.4))
          }
        }
        if (it.plan.d !== d) {
          const corner = it.cop ? 7.3 + tier * 0.28 : 6.9
          target = Math.min(target, Math.sqrt(Math.max(0, reach - 15) * (it.cop ? 20 : 9) + corner * corner))
          if (reach <= 13.8 && (it.cop || it.crossing?.node === node)) {
            const next = it.plan.d
            const off = lanePosition(it, it.plan)
            const x = node.x + dx[next] * 14 - dz[next] * off,
              z = node.z + dz[next] * 14 + dx[next] * off
            it.turn = { next, x, z, cx: v ? it.x : x, cz: v ? z : it.z, ax: it.x, az: it.z, t: 0 }
          }
        } else if (reach <= 0) {
          this.flow.leave(it)
          it.crossed = false
          return this.steer(it, h, tier)
        }
      }
      const tr = it.turn
      if (tr) {
        const len = Math.max(
          6,
          2 *
            Math.hypot(
              (1 - tr.t) * (tr.cx - tr.ax) + tr.t * (tr.x - tr.cx),
              (1 - tr.t) * (tr.cz - tr.az) + tr.t * (tr.z - tr.cz)
            )
        )
        tr.t = clamp(tr.t + (h * it.speed) / len, 0, 1)
        const u = Math.min(1, tr.t + 3.25 / len),
          k = 1 - u
        const x = k * k * tr.ax + 2 * u * k * tr.cx + u * u * tr.x,
          z = k * k * tr.az + 2 * u * k * tr.cz + u * u * tr.z
        yaw = Math.atan2(it.x - x, it.z - z)
        target = Math.min(target, it.cop ? 7.3 + tier * 0.28 : 6.9)
        if (tr.t >= 1 || dist(it, tr) < 2.2) {
          yaw = tr.next * half
          this.flow.leave(it)
          it.crossed = false
        }
      } else {
        const offset = across(it.x - node.x, it.z - node.z, d)
        const laneTarget = it.pass?.edge === e ? it.pass.offset : it.offset
        yaw -= Math.atan((laneTarget + (it.dodge || 0) - offset) / Math.max(it.pass ? 5 : 7, it.speed * 0.65))
      }
    }
    const turn = h * (it.turn ? 1.8 : Math.min(1.33, 10 / Math.max(5, it.speed)))
    it.yaw += clamp(angle(yaw - it.yaw), -turn, turn)
    return this.sim.baby ? Math.min(14, target * 0.76) : target
  }
  think(it, p, h, tier) {
    let target = this.steer(it, h, tier)
    const fx = -Math.sin(it.yaw),
      fz = -Math.cos(it.yaw),
      d = it.dir
    const [w, , len] = fleet[it.type]
    let brake = it.cop ? 12.4 : 6.7
    let nearest = 60,
      leader = null
    const bin = bucket(it)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        for (let o = this.cells.get(bin + 64 * i + j); o; o = o.link) {
          if (o === it || this.background(o) || Math.abs(it.y - o.y) > 2.35) continue
          const x = o.x - it.x,
            z = o.z - it.z,
            a = x * fx + z * fz
          if (a <= 0.001 || a > 48) continue
          const clearance = it.pass?.centre && !o.crash ? 1.9 : (w + fleet[o.type][0]) * 0.54 + 0.2
          // During a lane change a leader in the target lane can be
          // outside the narrow cone aligned with the current heading.
          const merging =
            it.change > 2 && o.dir === d && it.edge === o.edge && Math.abs(o.offset - it.offset) < clearance
          if (!merging && Math.abs(z * fx - x * fz) > clearance) continue
          const parallel = Math.cos(it.yaw - o.yaw)
          // Outside the detailed area, the signal already arbitrates
          // crossing traffic. Queue only behind vehicles on the same road.
          if (!it.local && (parallel < 0.8 || it.turn || o.turn) && it.edge !== o.edge && !o.crash) continue
          if (!o.crash && it.crossing && !o.crossing && o.edge.to === it.crossing.node && o.edge !== it.edge)
            continue
          if (
            !o.crash &&
            it.crossing &&
            o.crossing?.node === it.crossing.node &&
            it.crossing.dir === o.crossing.dir &&
            it.edge === o.edge &&
            remaining(it) < remaining(o) &&
            o.turn === null
          )
            continue
          // Do not wait behind a crossing stream that has already cleared
          // this lane. If two queues interlock, give one approach priority.
          if (!o.crash && parallel < 0.6) {
            if (a > 14 && o.speed > 3) continue
            if (it.wait > 3 && o.wait > 2 && it.id < o.id) continue
          }
          const gap = a - (len + (parallel > 0.7 ? fleet[o.type][2] : fleet[o.type][0])) * 0.5 - 1.6
          if (gap < nearest) {
            nearest = gap
            leader = o
          }
        }
      }
    const wide = !it.turn && !it.coastDir && it.edge.lanes === 2
    const preparing = it.plan && it.plan.d !== d && !it.cop
    const change = () => {
      if (!wide || it.pass || it.change > 0 || it.crossing || remaining(it) <= (it.cop ? 25 : commitDistance))
        return
      if (preparing && laneExits(it.edge, it.outer).includes(it.plan)) return
      const alt = lanePosition(it, it.edge, !it.outer)
      const clear = o => {
        const x = o.x - it.x,
          z = o.z - it.z
        const a = along(x, z, d)
        if (Math.abs(a) > 45) return true
        const moving = o.dir === d ? o.speed : 0
        if (Math.abs(a) > 14 + Math.max(0, (a < 0 ? 1 : -1) * (moving - it.speed)) * 2.35) return true
        if (o.edge === it.edge && Math.abs(o.offset - alt) < 2.5) return false
        return Math.abs(across(x, z, d) + it.offset - alt) > 2.65
      }
      if (!clear(p.pos) || !this.flow.roads[it.edge.id].cars.every(o => o === it || clear(o))) return
      if (it.local && !this.all.every(o => o === it || clear(o))) return
      it.outer = !it.outer
      it.offset = alt
      it.change = 4
    }
    it.change = Math.max(0, (it.change || 0) - h)
    if (preparing && wide && !laneExits(it.edge, it.outer).includes(it.plan)) change()
    if (it.cop && (it.pass || (leader && nearest < 28 && target > leader.speed + 3 && !leader.cop))) {
      if (!it.pass) change()
      it.pass = (it.pass?.centre ? null : this.bypass(it, p, leader)) || this.squeeze(it, leader)
      if (it.pass) target = Math.min(target, it.pass.centre ? 9 : 13 + tier)
    }
    if (leader) {
      const speed = leader.crash ? 0 : Math.max(0, leader.speed * Math.cos(it.yaw - leader.yaw))
      if (
        (!preparing || leader.crash) &&
        (nearest > 3 || it.wait > 2 || leader.crash) &&
        nearest < (it.cop ? 35 : 17) &&
        target > speed + 3
      )
        change()
      target = Math.min(target, Math.sqrt(Math.max(0, nearest * (it.cop ? 15 : 9) + speed * speed)))
      if (nearest < it.speed * 0.8) brake = 14
      target = Math.min(target, Math.max(0, speed + nearest * 1.35))
      if (nearest < 0) target = 0
      // Allow enough motion to steer out from behind a stopped vehicle.
      if (
        it.pass &&
        leader.dir === d &&
        nearest > -0.4 &&
        nearest < 3 &&
        (it.pass.centre || across(leader.x - it.x, leader.z - it.z, d) > -0.8)
      )
        target = Math.max(target, 2.1)
    }
    if (it.local && !it.cop) {
      for (const person of this.flow.pedestrians) {
        const x = person.x - it.x,
          z = person.z - it.z
        const range = x * fx + z * fz - len * 0.5
        if (range < 0 || range > 29 || Math.abs(person.y - it.y) > 1.9) continue
        const side = z * fx - x * fz
        const horizon = clamp(range / Math.max(2, it.speed), 0, 1.8)
        const drift = person.dir * person.speed * (person.vertical ? fx : -fz) * horizon
        if (Math.min(Math.abs(side), Math.abs(side + drift)) > w / 2 + 0.92 && side * (side + drift) > 0)
          continue
        target = Math.min(target, Math.sqrt(Math.max(0, range - 1.6) * 9))
        brake = 14
      }
    }
    if (it.local) {
      for (const ramp of ramps) {
        const x = ramp.x - it.x,
          z = ramp.z - it.z,
          a = x * fx + z * fz
        if (a > 0 && a < 39 && Math.abs(z * fx - x * fz) < 3.2) change()
      }
    }
    // A trolley rolling into the road or a cable drum bouncing off a kerb:
    // brake hard, and swerve if it is already too close to stop.
    it.dodge = (it.dodge || 0) * Math.exp(-h * 0.8)
    if (it.local && !it.cop && this.obstacles.length) {
      for (const o of this.obstacles) {
        if (Math.abs(o.y - it.y) > 2.2) continue
        const x = o.x - it.x,
          z = o.z - it.z
        const range = x * fx + z * fz - len * 0.5
        if (range < -0.6 || range > 34) continue
        const side = z * fx - x * fz
        const horizon = clamp(range / Math.max(2, it.speed), 0, 1.6)
        const drift = (o.vz * fx - o.vx * fz) * horizon
        const reach = w / 2 + o.r + 0.7
        if (Math.min(Math.abs(side), Math.abs(side + drift)) > reach && side * (side + drift) > 0) continue
        target = Math.min(target, Math.sqrt(Math.max(0, range - 1.4) * 9))
        brake = 16
        if (range < 5 + it.speed * 0.9 && it.speed > 2.5 && Math.abs(it.dodge) < 0.6) {
          it.dodge = (side + drift > 0 ? -1 : 1) * 2.6
          this.onSwerve?.(it, o.entity)
        }
      }
    }
    // Close to the scene the junctions are full of stopped cars and wrecks.
    if (it.cop && it.body && it.speed > 2) {
      const reach = clamp(it.speed * 1.25, 16, 36),
        free = this.chase.clear(it, it.yaw, reach, p.body?.handle)
      if (free < reach) {
        target = Math.min(target, Math.sqrt(16 * Math.max(0, free - 1)) + 0.6)
        if (target < it.speed - 2) brake = 16
      }
    }
    if (it.panic > 0) {
      target *= 0.2
      brake = 11
      it.panic -= h
    }
    if (Math.abs(it.y - p.pos.y) < 2.4) {
      const x = p.pos.x - it.x,
        z = p.pos.z - it.z
      const ahead = x * fx + z * fz,
        side = Math.abs(z * fx - x * fz)
      const projected = fx * p.vel.x + fz * p.vel.z
      if (ahead > 0 && ahead < 72 && side < (w + p.s.w) * 0.5 + 0.65) {
        const safe = it.cop
          ? Math.max(2, 5.6 - tier * 0.43) + Math.max(0, projected) * (0.89 - 0.046 * tier)
          : 1.6
        const gap = ahead - (len + p.s.l) * 0.5 - safe
        if (projected < -2 && it.cop) {
          // An oncoming driver keeps to its lane or moves into an empty one.
          change()
          target = Math.min(target, Math.max(0, (gap + projected * 0.7) * 0.4))
        }
        const pace = Math.max(0, projected)
        target = Math.min(
          target,
          Math.sqrt(Math.max(0, pace * pace + gap * (it.cop ? 11 : 10))),
          Math.max(0, pace + gap * 1.05)
        )
        brake = 15
      } else if (
        it.cop &&
        it.sight &&
        !it.turn &&
        side < 9 &&
        ahead > 0 &&
        ahead < 40 &&
        projected >= -0.5 &&
        (it.role !== 'cross' || p.kph < 9)
      ) {
        target = Math.min(target, Math.max(0, projected + (ahead - 5.5) * 1.15))
        brake = 15
      }
    }
    it.braking = target < it.speed - 0.36 || target < 0.5
    it.speed += clamp(target - it.speed, -brake * h, (it.cop ? 4.7 + tier * 0.47 : 3.8) * h)
    it.wait = it.speed < 0.16 ? it.wait + h : 0
  }
  step(h, p, tier, searching = false, people) {
    this.tick++
    this.lightTime = this.sim.lights()
    if (!this.sim.baby) this.wanted(h, p, tier, searching)
    const update = this.tick % 5 === 1,
      far = this.tick % 10 === 1
    if (this.tick % 20 === 1) this.limit(p.pos)
    if (far) {
      this.flow.update(this.vehicles, people)
      this.cells.clear()
      for (const o of this.vehicles) {
        const b = bucket(o)
        o.link = this.cells.get(b)
        this.cells.set(b, o)
      }
    }
    for (const it of far ? this.vehicles : this.all) {
      const step = it.local ? h : h * 10
      const D = (it.x - p.pos.x) ** 2 + (it.z - p.pos.z) ** 2
      const reach = it.hunt ? 116 : it.cop && it.escorted ? 90 : it.escort > this.sim.time ? 100 : 43
      if (!it.body && it.local && D < reach ** 2 && it.y > -5) this.activate(it)
      if (it.lift && ((!it.hunt && !it.cop) || it.crash)) it.lift = Math.max(0, it.lift - step * 0.8)
      if (it.body) {
        const pos = it.body.translation()
        it.x = pos.x
        it.z = pos.z
        it.y = pos.y - it.cy - (it.lift || 0)
      }
      if (it.crash) {
        if (it.cause && this.sim.time - it.causeTime > 7) it.cause = false
        if (!it.body) continue
        if (this.tick % 12 === 1 && it.hits?.[0].depth > 0.35 && this.sim.time - it.crash < 14) {
          const pt = it.hits[0].p
            .clone()
            .applyQuaternion(it.q)
            .add(new V(it.x, it.y + 0.16, it.z))
          this.fx.burst(pt, 'smoke', 1, 1.5, 0x353942)
        }
        it.q.copy(it.body.rotation())
        if (it.glide > 0) {
          it.glide -= h
          const v = it.body.linvel()
          if (it.glide <= 0 || Math.hypot(v.x, v.z) < 1) {
            it.glide = 0
            it.body.setEnabledRotations(true, true, true, true)
            it.body.collider(0).setFriction(0.54)
            it.body.applyTorqueImpulse(new V(Math.sin(it.yaw) * 8, 0, Math.cos(it.yaw) * 8), true)
          }
        }
        continue
      }
      if (update) {
        const time = it.local ? h * 5 : step
        if (this.chase.active(it, p, time)) this.chase.think(it, p, time, tier)
        else this.think(it, p, time, tier)
      }
      const rise = (it.hunt || it.cop) && it.body ? this.chase.move(it) : null
      if (rise === null) it.q.setFromAxisAngle(Y, it.yaw)
      const vx = -Math.sin(it.yaw) * it.speed,
        vz = -Math.cos(it.yaw) * it.speed
      if (it.body) {
        const b = it.body,
          v = b.linvel()
        b.setRotation(it.q, true)
        b.setAngvel({ x: 0, y: 0, z: 0 }, true)
        const a = it.cop ? 0.24 : 0.48
        b.setLinvel({ x: mix(v.x, vx, a), y: rise ?? v.y, z: mix(v.z, vz, a) }, true)
      } else {
        it.x += vx * step
        it.z += vz * step
        it.y = it.height || 0
      }
    }
  }
  draw(p) {
    this.render.draw(this.all, p.pos, this.sim.time, p)
  }
}
