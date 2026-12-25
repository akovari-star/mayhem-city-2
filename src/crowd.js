import { T, Batch, Pool, PI, half, quat, planeGeo, horiz, sphereG, cylG, boxGeo } from './kit.js'
import { V, Q, TAU, Y, R, upYaw, random, clamp } from './sim.js'
import { signal, roadWidth, bridge } from './map.js'
import { Crossing } from './crossing.js'
import { small, fleet } from './fleet.js'
const r = random(403)
const pick = items => items[Math.floor(r() * items.length)]
const ink = 0x1e1b24,
  white = 0xfef5e1,
  navy = 0x263552
const skins = [0xf1ad78, 0xcc8556, 0x84472c, 0x633524, 0xf2bc96, 0xab6443, 0xf2b886]
const shirts = [
  0xed4439,
  0x159298,
  0x1397d4,
  0xffbc28,
  0x963c8e,
  0x36b273,
  0xe85a87,
  0x31538a,
  white,
  0xff781f,
]
const umbrellas = [0x25324a, 0xd8432f, 0x2f7f86, 0xf0b429, 0x6b4a74, 0x3a3d45]
const roles = [
  'tourist',
  'suit',
  'phone',
  'jogger',
  'pizza',
  'tourist',
  'coffee',
  'photo',
  'phone',
  'busker',
  'suit',
  'coffee',
  'influencer',
]
function person(role = pick(roles)) {
  const shirt =
    role === 'pizza' ? 0xde3729 : role === 'police' ? 0x142951 : role === 'suit' ? navy : pick(shirts)
  return {
    role,
    shirt,
    pants: pick([0x26314f, 0x404963, ink, 0x404244, 0x706456]),
    skin: pick(skins),
    hair: pick([ink, 0x3e2418, 0x703d21, 0xc88b43, 0x462018, 0xecd090]),
    hat: ['tourist', 'pizza', 'jogger', 'police', 'busker', 'cyclist'].includes(role),
    speed: role === 'jogger' ? 3 : r() * 0.67 + 0.94,
    phase: r() * TAU,
    scale: 0.92 + r() * 0.16,
    swing: 0,
    freeze: 0,
    panic: 0,
    record: 0,
    glasses: r() > 0.53,
    state: 'walk',
    age: 0,
  }
}
function newWalk(block) {
  const p = person()
  p.vertical = r() < 0.5
  if (block.x === 350) p.vertical = true
  const side = r() < 0.5 ? 1 : -1
  const street = (p.vertical ? block.x : block.z) + side * 50
  const offset = roadWidth(street, p.vertical) * 0.5 + 2.49 + r() * 2.2
  p.line = street - side * offset
  p.mid = p.vertical ? block.z : block.x
  p.dir = r() < 0.5 ? -1 : 1
  p.along = p.mid - 35 + r() * 70
  p.x = p.vertical ? p.line : p.along
  p.z = p.vertical ? p.along : p.line
  p.y = 0.111
  p.yaw = (p.vertical ? 0 : half) + (p.dir === 1 ? PI : 0)
  if (block.pier) {
    p.pier = p.park = true
    p.vertical = false
    p.line = p.z = side * (3.52 + r() * 1.97)
    p.mid = 563
    p.x = p.along = 532 + r() * 61
    p.y = 0.043
    p.yaw = half + (p.dir === 1 ? PI : 0)
  }
  if (block.park && r() < 0.32) {
    p.fountain = street - side * 50
    p.line = p.fountain + (r() - 0.5) * 5
    p.along = p.mid + pick([1, -1]) * (9 + r() * 19)
    p.park = true
    p.x = p.vertical ? p.line : p.along
    p.z = p.vertical ? p.along : p.line
  }
  return p
}
// A walker moving parallel to a parked car passes its side. A crossing
// walker rounds its nose or tail. The clearance grows over the approach.
function walkAround(p, side, fwd, cos, sin, width, length) {
  const parallel = p.vertical ? Math.abs(cos) >= Math.abs(sin) : Math.abs(sin) > Math.abs(cos)
  const distance = parallel ? Math.abs(fwd) - length * 0.5 : Math.abs(side) - width * 0.5
  const lateral = parallel ? side : fwd
  const clearance =
    ((parallel ? width : length) * 0.5 + 0.43) * clamp(1 - (distance - 0.32) / (parallel ? 2.45 : 3.85), 0, 1)
  if (Math.abs(lateral) >= clearance) return
  const shift = (lateral < 0 ? -clearance : clearance) - lateral
  p.x += (parallel ? cos : -sin) * shift
  p.z += (parallel ? -sin : -cos) * shift
}
const makeBall = (w, h, d) => new T.SphereGeometry(1, 8, 6).scale(w, h, d)
export class Crowd {
  constructor(stage, sim, city, traffic, fx) {
    this.stage = stage
    this.sim = sim
    this.city = city
    this.traffic = traffic
    this.fx = fx
    this.people = []
    this.dolls = []
    this.crossing = new Crossing()
    this.tick = 0
    this.rain = 0
    const scene = stage.scene,
      A = stage.art
    const body = new Batch()
      .put(new T.CylinderGeometry(0.244, 0.183, 0.54, 9), white, 0, 0, 0, 1, 1, 0.698)
      .ball(white, 0, 0.24, 0, 0.241, 0.069, 0.17)
    const head = new Batch()
      .ball(white, 0, 0, 0, 0.195, 0.228, 0.201)
      .ball(white, 0, -0.021, -0.183, 0.044, 0.049, 0.063)
    const feet = new Batch().ball(white, 0, 0, -0.047, 0.098, 0.079, 0.159)
    const cap = new Batch()
      .ball(white, 0, 0.08, 0, 0.216, 0.146, 0.219)
      .ball(white, 0, 0.071, -0.176, 0.199, 0.025, 0.139)
    const umbrella = new Batch()
      .put(new T.ConeGeometry(0.66, 0.29, 8), white, 0, 0.12, 0)
      .tube(ink, 0, -0.34, 0, 0.016, 0.94, undefined, 5)
    const eyes = new Batch()
    for (let a of [-1, 1]) {
      eyes.ball(white, 0.07 * a, 0.012, -0.184, 0.042, 0.053, 0.019, undefined, 6)
      eyes.ball(ink, 0.07 * a, 0.012, -0.199, 0.023, 0.032, 0.011, undefined, 6)
      eyes.box(ink, 0.071 * a, 0.083, -0.186, 0.071, 0.015, 0.013, quat(0, 0, a * 0.11))
    }
    eyes.ball(ink, 0, -0.095, -0.182, 0.038, 0.013, 0.012, undefined, 6)
    this.pools = {}
    const pool = (name, g, n, shade = true, mat = A.basic) =>
      (this.pools[name] = new Pool(scene, g, mat, n, shade, shade))
    pool('body', body.geo(), 460)
    pool('head', head.geo(), 460)
    pool('hair', makeBall(0.201, 0.145, 0.209), 380)
    pool('shoe', feet.geo(), 720, false)
    pool('hat', cap.geo(), 280, false)
    pool('eyes', eyes.geo(), 200, false)
    pool('umbrella', umbrella.geo(), 200)
    pool('limb', cylG(6), 3400)
    pool('hand', sphereG(6), 820, false)
    pool('bits', boxGeo, 1330, false)
    pool('shadow', planeGeo, 460, false, A.shadow)
    pool(
      'low',
      new Batch()
        .box(white, 0, 1.08, 0, 0.4, 0.59, 0.28)
        .ball(0xf6d0b1, 0, 1.65, 0, 0.193, 0.227, 0.19, undefined, 6)
        .box(navy, 0, 0.451, 0, 0.31, 0.901, 0.241)
        .geo(),
      440,
      false
    )
  }
  get capacity() {
    return [162, 254, 358][this.stage.quality]
  }
  limit(pos) {
    if (this.people.length <= this.capacity) return
    const byDistance = p => Math.hypot(pos.x - p.x, pos.z - p.z)
    const far = this.people
      .filter(p => !p.doll && p.state !== 'recover' && byDistance(p) > 37)
      .sort((a, b) => byDistance(b) - byDistance(a))
    const removed = new Set(far.slice(0, this.people.length - this.capacity))
    this.people = this.people.filter(p => {
      if (!removed.has(p)) return true
      if (p.seat) p.seat.sitter = null
      if (p.partner) this.stopTalking(p)
      return false
    })
  }
  talk(a, b) {
    const duration = 4 + r() * 7
    a.partner = b
    b.partner = a
    for (const p of [a, b]) {
      p.state = 'talk'
      p.freeze = duration
      p.yaw = Math.atan2(p.x - p.partner.x, p.z - p.partner.z)
      p.speaker = p === a
    }
  }
  stopTalking(p) {
    for (const a of [p, p.partner]) {
      if (!a) continue
      if (a.state === 'talk') a.state = 'walk'
      a.partner = null
      a.chatWait = 9
    }
  }
  // Meet on a pavement, face one another and take turns gesturing. Use a
  // spatial hash to avoid checking every possible pair in the crowd.
  mingle() {
    const cells = new Map()
    for (let p of this.people) {
      if (
        p.state !== 'walk' ||
        p.chatWait > 0 ||
        p.doll ||
        p.panic > 0 ||
        p.role === 'jogger' ||
        p.role === 'phone'
      )
        continue
      const id = Math.floor(p.x / 3) * 1024 + Math.floor(p.z / 3),
        other = cells.get(id)
      if (other) {
        const distance = Math.hypot(p.x - other.x, p.z - other.z)
        if (distance > 0.89 && distance < 1.96 && r() < 0.21) {
          this.talk(p, other)
          cells.delete(id)
          continue
        }
      }
      cells.set(id, p)
    }
  }
  // Use the ordinary character budget for shop staff and people at tables.
  // When entering a busy block, trade a distant walker for a local customer.
  visitShops(blocks, pos) {
    const d = p => (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2
    const spots = blocks
      .filter(b => d(b) < 104 ** 2)
      .flatMap(b =>
        b.props.filter(o => o.guest && !o.sitter && !o.broken && d(o) < 54 ** 2 && d(o) > 3.4 ** 2)
      )
    if (!spots.length) return
    const distant = this.people.filter(
      p => !p.doll && !p.seat && !p.partner && p.state === 'walk' && d(p) > 96 ** 2
    )
    for (const seat of spots) {
      if (this.people.length >= this.capacity) {
        if (!distant.length) break
        this.people.splice(this.people.indexOf(distant.pop()), 1)
      }
      const staff = seat.type === 'counter',
        a = seat.guest
      const p = person(staff ? 'suit' : pick(['coffee', 'phone', 'tourist', 'suit']))
      p.x = seat.x + (staff ? -0.36 : a * 0.95) * Math.cos(seat.yaw)
      p.z = seat.z - (staff ? 1.09 * Math.cos(seat.yaw) : a * 0.95 * Math.sin(seat.yaw))
      p.y = seat.y
      p.yaw = seat.yaw + (staff ? PI : half * a)
      p.state = staff ? 'serve' : 'sit'
      p.freeze = Infinity
      p.seat = seat
      p.vertical = true
      p.mid = seat.block.z
      p.dir = seat.block.z > p.z ? -1 : 1
      p.along = p.z
      const street = seat.block.x + (p.x < seat.block.x ? -50 : 50)
      p.line = street + Math.sign(seat.block.x - street) * (roadWidth(street, true) * 0.5 + 3)
      if (staff) p.shirt = seat.shop === 3 ? navy : seat.shop === 1 ? 0xb22520 : 0x148465
      seat.sitter = p
      this.people.push(p)
    }
  }
  spawn(p) {
    const blocks = this.city.near.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < 191)
    if (!blocks.length) return
    this.visitShops(blocks, p)
    let max = this.capacity
    let pierVisitors = blocks.some(b => b.pier) ? this.people.filter(p => p.pier).length : 0
    let tries = 0
    while (this.people.length < max && tries++ < max * 2) {
      const b = pick(blocks),
        a = newWalk(b)
      if (Math.hypot(a.x - p.x, a.z - p.z) > 188) continue
      if (b.pier && ++pierVisitors > 26) continue
      if (r() < 0.11) {
        const benches = b.props.filter(b => b.type === 'bench' && !b.broken)
        if (benches.length) {
          const seat = pick(benches)
          if (!seat.sitter) {
            seat.sitter = a
            a.seat = seat
            a.x = seat.x
            a.z = seat.z
            a.yaw = seat.yaw + PI
            a.state = 'sit'
            a.freeze = 4 + r() * 26
          }
        }
      }
      this.people.push(a)
      if (
        a.state === 'walk' &&
        Math.abs(a.mid - a.along) < 30 &&
        r() < 0.079 &&
        this.people.length < max &&
        a.role !== 'jogger'
      ) {
        const b = { ...a, ...person(pick(['tourist', 'suit', 'coffee', 'influencer'])) }
        b.along = a.along + 1.23 * a.dir
        b.dir = -a.dir
        if (b.vertical) b.z = b.along
        else b.x = b.along
        this.people.push(b)
        this.talk(a, b)
      }
    }
  }
  softLanding(d, b, t) {
    if (d.landed || d.clock < 0.33 || t.y > 1.49 || t.y < 0.03 || b.linvel().y > 0.4) return
    const lawn = this.city.near.find(
      block => block.park && Math.abs(t.x - block.x) < 31.3 && Math.abs(t.z - block.z) < 31.3
    )
    if (!lawn) return
    const bush = lawn.props.find(
      o => o.type === 'bush' && !o.broken && (t.x - o.x) ** 2 + (t.z - o.z) ** 2 < 0.95 ** 2
    )
    if (bush) {
      // Soft springy branches slow the separate limbs and pop the shoes up.
      d.landed = 'hedge'
      bush.rustleUntil = this.sim.time + 1.35
      for (const { body, pos } of d.bodies) {
        const vel = body.linvel()
        body.setLinvel({ x: vel.x * 0.21, y: pos.y < 0.72 ? 3.5 : vel.y * 0.12, z: vel.z * 0.21 }, true)
        body.setLinearDamping(1.7)
      }
      this.fx.burst(new V(bush.x, 1, bush.z), 'fleck', 17, 3.8, 0x88bf43)
      this.onHedge?.(bush)
    } else if (t.y < 0.48 && Math.abs(t.x - lawn.x) > 4 && Math.abs(t.z - lawn.z) > 4) {
      d.landed = 'grass'
      this.fx.imprint(t, d.launch)
      this.fx.burst(new V(t.x, 0.25, t.z), 'fleck', 7, 2.4, 0x98be53)
    }
  }
  reinflate(d) {
    const p = d.p,
      t = d.bodies[0]?.body.translation() ?? p
    p.x = t.x
    p.z = t.z
    p.y = clamp(t.y - 0.22, 0.071, 0.21)
    p.freeze = 2.3
    p.state = 'recover'
    this.free(d)
    this.fx.burst(new V(p.x, p.y + 0.13, p.z), 'smoke', 6, 1.6, 0xffffff)
    this.onRecover?.(p)
  }
  resetReactions() {
    for (const d of this.dolls) {
      this.free(d)
      d.p.state = 'recover'
    }
    this.dolls.length = 0
    for (const p of this.people) {
      p.jump = null
      p.lift = p.panic = 0
      if (p.state === 'recover') p.freeze = 0
    }
  }
  throw(p, vel, stick = false) {
    if (this.sim.baby) return
    if (p.doll || p.state === 'recover') return
    // Move the oldest reaction to the pancake phase when the joint pool
    // fills. Every contact then has a recovery state and is counted once.
    if (this.dolls.length >= 12) this.reinflate(this.dolls.shift())
    if (stick && this.dolls.some(d => d.stick > 0)) stick = false
    if (p.partner) this.stopTalking(p)
    if (p.seat) {
      p.seat.sitter = null
      p.seat = null
    }
    const dx = vel.x,
      dz = vel.z,
      speed = Math.hypot(dx, dz)
    let launch = new V(dx * 0.46, 5 + Math.min(5, speed * 0.17), dz * 0.46)
    let base = new V(p.x, p.y, p.z)
    const doll = { p, bodies: [], clock: 0, stick: stick ? 0.79 : 0, launch }
    p.doll = doll
    this.dolls.push(doll)
    if (p.hat) this.fx.scatter(base.clone().add(new V(0, 1.78, 0)), 'hat', 1, 5, undefined, undefined, launch)
    this.fx.scatter(base.clone().add(new V(0, 0.39, 0)), 'shoe', 2, 5, undefined, undefined, launch)
    if (p.role === 'pizza')
      this.fx.scatter(base.clone().add(new V(0, 1, 0)), 'pizza', 10, 7, undefined, undefined, launch)
    this.fx.burst(base.clone().add(new V(0, 0.68, 0)), 'smoke', 10, 3.8, 0xfff9e3)
    if (!stick) this.ragdoll(doll)
  }
  ragdoll(doll) {
    const { p, launch, bodies } = doll
    const initial = new V(p.x, p.y, p.z),
      q = upYaw(p.yaw)
    const part = (name, x, y, z, len, radius, mass, color, parent, anchor) => {
      const pos = new V(x, y, z),
        t = pos.clone().applyQuaternion(q).add(initial)
      const body = this.sim.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(t.x, t.y, t.z)
          .setRotation(q)
          .setLinvel(launch.x, launch.y, launch.z)
          .setAngvel(new V(r() * 11 - 5, r() * 8 - 4, r() * 10 - 5))
          .setAngularDamping(0.86)
          .setLinearDamping(0.19)
      )
      const shape =
        len > radius * 2 ? R.ColliderDesc.capsule(len / 2 - radius, radius) : R.ColliderDesc.ball(radius)
      this.sim.add(
        shape.setCollisionGroups(0x0002fffd).setMass(mass).setRestitution(0.67).setFriction(0.45),
        null,
        body
      )
      if (parent) {
        const pivot = new V(...anchor)
        const joint = R.JointData.spherical(pivot.clone().sub(parent.pos), pivot.clone().sub(pos))
        this.sim.world.createImpulseJoint(joint, parent.body, body, true).setContactsEnabled(false)
      }
      const result = { name, body, color, len, radius, pos }
      bodies.push(result)
      return result
    }
    const torso = part('body', 0, 1.12, 0, 0.641, 0.185, 26, p.shirt)
    part('head', 0, 1.646, 0, 0.399, 0.193, 6, p.skin, torso, [0, 1.434, 0])
    for (let a of [-1, 1]) {
      const arm = part('limb', a * 0.28, 1.18, 0, 0.352, 0.073, 3, p.shirt, torso, [a * 0.24, 1.353, 0])
      part('limb', a * 0.29, 0.858, 0, 0.315, 0.064, 2, p.skin, arm, [a * 0.28, 1.004, 0])
      const leg = part('limb', a * 0.102, 0.641, 0, 0.456, 0.091, 6, p.pants, torso, [a * 0.102, 0.855, 0])
      part('limb', a * 0.102, 0.235, 0, 0.437, 0.069, 4, p.pants, leg, [a * 0.102, 0.429, 0])
    }
  }
  free(d) {
    for (let it of d.bodies) this.sim.remove(it.body)
    d.bodies.length = 0
    d.p.doll = null
  }
  rider(it) {
    if (!it.rider) it.rider = person(it.type === 'motor' ? 'pizza' : 'cyclist')
    const p = it.rider
    p.x = it.x
    p.z = it.z
    p.y = it.y + 0.091
    p.yaw = it.yaw
    p.mounted = it.type
    return p
  }
  spill(it, v) {
    if (this.sim.baby || it.lost) return
    it.lost = true
    let p
    if (it.type === 'police') {
      p = person('police')
      p.x = it.x + 1.24
      p.z = it.z
      p.y = it.y + 0.4
      p.yaw = it.yaw
    } else p = this.rider(it)
    p.mounted = false
    p.vertical = true
    p.mid = Math.floor(it.z / 100) * 100 + 50
    p.line = Math.round(it.x / 100) * 100 + 11.4
    p.dir = 1
    p.along = p.z
    this.people.push(p)
    this.throw(p, v)
  }
  populate(c) {
    this.tick = 0
    this.people = this.people.filter(p => {
      if (p.doll || Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 210) return true
      if (p.seat) p.seat.sitter = null
      if (p.partner) this.stopTalking(p)
      return false
    })
    this.spawn(c.pos)
  }
  step(h, c) {
    const { traffic } = this
    this.tick += h
    if (this.tick >= 0.37) {
      this.populate(c)
      this.mingle()
    }
    const cos = Math.cos(c.yaw),
      sin = Math.sin(c.yaw)
    for (const p of this.people) {
      const xx = p.x - c.pos.x,
        zz = p.z - c.pos.z,
        d = xx * xx + zz * zz
      if (p.doll || p.jump) continue
      p.age += h
      if (p.chatWait > 0) p.chatWait -= h
      if (d < 75 && Math.abs(c.pos.y - p.y) < 1.9 && (c.kph <= 7 || p.record > 0)) {
        walkAround(p, xx * cos - zz * sin, -xx * sin - zz * cos, cos, sin, c.s.w, c.s.l)
      }
      if (p.state === 'recover') {
        p.freeze -= h
        if (p.freeze <= 0) {
          p.state = 'walk'
          p.record = 2
          p.y = p.pier ? 0.043 : 0.111
          // A long flight may land on the other side of a street.
          const across = p.vertical ? p.x : p.z
          if (Math.abs(p.line - across) > 8) {
            const road = Math.round(across / 100) * 100
            p.line = road + (across > road ? 1 : -1) * (roadWidth(road, p.vertical) * 0.5 + 3)
          }
          if (p.pier) p.line = (p.line < 0 ? -1 : 1) * 4.27
          p.mid = p.pier ? 563 : Math.floor((p.vertical ? p.z : p.x) / 100) * 100 + 50
          p.along = clamp(p.vertical ? p.z : p.x, p.mid - 34, p.mid + 34)
          p.dir = p.along > p.mid ? -1 : 1
        }
        continue
      }
      p.record -= h
      if (!this.sim.baby && d < 155 && Math.abs(c.pos.y - p.y) < 2.13 && p.record <= 0) {
        const side = xx * cos - zz * sin,
          fwd = -xx * sin - zz * cos
        if (Math.abs(side) < c.s.w / 2 + 0.24 && Math.abs(fwd) < c.s.l / 2 + 0.11 && c.kph > 7) {
          this.throw(p, c.vel, c.speed > 7 && c.speed < 28 && r() < 0.28)
          this.onBump?.(p)
          continue
        } else if (c.kph > 21 && fwd > 0 && Math.abs(side) < 4.8 && p.role !== 'phone') {
          p.panic = 1.86
          p.freeze = 0
        }
      }
      // A patrol that has left the road to chase someone.
      if (!this.sim.baby && traffic.cops.length && p.record <= 0)
        for (const it of traffic.cops) {
          if (!it.hunt || !it.body || it.speed < 2.8 || Math.abs(it.y - p.y) > 1.9) continue
          const x = p.x - it.x,
            z = p.z - it.z
          if (x * x + z * z > 150) continue
          const fwd = -x * Math.sin(it.yaw) - z * Math.cos(it.yaw),
            side = x * Math.cos(it.yaw) - z * Math.sin(it.yaw)
          if (Math.abs(side) < 1.15 && Math.abs(fwd) < 2.5) {
            this.throw(p, it.body.linvel())
            break
          }
          if (fwd > 0 && Math.abs(side) < 4) p.panic = Math.max(p.panic, 1.2)
        }
      if (p.doll || p.jump) continue
      if (p.panic > 0) p.panic -= h
      if (p.state === 'talk') {
        p.freeze -= h
        if (p.freeze <= 0 || p.panic > 0) this.stopTalking(p)
        else {
          if (
            p.speaker &&
            p.freeze < 3.7 &&
            d < 180 &&
            c.kph > 6 &&
            c.kph < 38 &&
            this.sim.time > (this.nextChat || 4)
          ) {
            this.onTalk?.(p)
            this.nextChat = this.sim.time + 12
          }
          continue
        }
      }
      if (p.state === 'sit' || p.state === 'serve') {
        p.freeze -= h
        if (p.freeze > 0 && !p.seat.broken) continue
        p.seat.sitter = null
        p.seat = null
        p.state = 'walk'
      }
      if (p.state === 'pose') {
        p.freeze -= h
        if (p.freeze > 0) continue
        p.state = 'walk'
      }
      if (p.state === 'walk' && p.panic <= 0 && r() < h * 0.078) {
        p.state = 'pose'
        p.freeze = 1 + r() * 3
        continue
      }
      const speed = p.panic > 0 ? 4.12 : p.speed
      p.along += h * p.dir * speed
      p.phase += h * speed * 5.2
      p.yaw = (p.vertical ? 0 : half) + (p.dir > 0 ? PI : 0)
      let boundary = p.pier ? 34 : 50 - roadWidth(p.mid + p.dir * 50, !p.vertical) * 0.5 - 0.62
      if (p.state === 'walk' && (p.along - p.mid) * p.dir > boundary) {
        const x = p.vertical ? Math.round(p.line / 100) * 100 : p.mid + 50 * p.dir,
          z = p.vertical ? p.mid + 50 * p.dir : Math.round(p.line / 100) * 100
        if (
          !p.park &&
          r() < 0.48 &&
          signal(x, z, p.vertical, traffic.lightTime) === 'green' &&
          Math.abs(x) < 500 &&
          Math.abs(z) < 700 &&
          ((x !== 300 && x !== 400) || bridge(z))
        ) {
          p.mid += p.dir * 100
          p.state = 'cross'
          p.y = 0.02
        } else p.dir *= -1
      }
      if (p.state === 'cross' && (p.mid - p.along) * p.dir < boundary - 2) {
        p.state = 'walk'
        p.y = 0.11
      }
      let line = p.line
      if (p.fountain !== undefined && Math.abs(p.along - p.mid) < 16.5) {
        const curve = 0.5 + 0.5 * Math.cos(((p.along - p.mid) * PI) / 16.5)
        const edge = p.fountain + (p.line > p.fountain ? 7.63 : -7.63)
        line += (edge - p.line) * curve
      }
      const tx = p.vertical ? line : p.along,
        tz = p.vertical ? p.along : line
      if (p.fountain !== undefined && Math.abs(p.along - p.mid) < 17) p.yaw = Math.atan2(p.x - tx, p.z - tz)
      p.x += clamp(tx - p.x, -speed * h, speed * h)
      p.z += clamp(tz - p.z, -speed * h, speed * h)
      if (!this.sim.baby && d < 3500 && p.state === 'cross')
        for (let it of traffic.all) {
          if (it.crash || Math.abs(it.x - p.x) > 7 || Math.abs(it.z - p.z) > 7) continue
          const fwd = -(p.x - it.x) * Math.sin(it.yaw) - (p.z - it.z) * Math.cos(it.yaw)
          const side = (p.x - it.x) * Math.cos(it.yaw) - (p.z - it.z) * Math.sin(it.yaw)
          if (it.speed < 2.8 && Math.abs(it.y - p.y) < 1.9) {
            const [width, , length] = fleet[it.type]
            walkAround(p, side, fwd, Math.cos(it.yaw), Math.sin(it.yaw), width, length)
          }
          if (fwd > 0.8 && Math.abs(side) < 2.1) it.panic = Math.max(0.31, it.panic)
          if (
            it.body &&
            p.record <= 0 &&
            it.speed > 2.8 &&
            Math.abs(it.y - p.y) < 1.9 &&
            Math.abs(side) < 1 &&
            Math.abs(fwd) < 1.9
          ) {
            this.throw(p, it.body.linvel())
            break
          }
        }
    }
    this.dolls = this.dolls.filter(d => {
      d.clock += h
      let p = d.p
      if (d.stick > 0) {
        d.stick -= h
        const v = new V(0.13, 0.74 + d.stick * 0.19, -1.34 + 0.42 * d.stick).applyQuaternion(c.rot).add(c.pos)
        p.x = v.x
        p.z = v.z
        p.y = v.y
        p.yaw = c.yaw
        if (d.stick <= 0) {
          p.y += 0.13
          this.ragdoll(d)
        }
      } else {
        const b = d.bodies[0].body,
          t = b.translation()
        this.softLanding(d, b, t)
        if (d.clock > 4.6 || (d.clock > 2.42 && Math.abs(b.linvel().y) < 0.7) || t.y < -4) {
          this.reinflate(d)
          return false
        }
      }
      return true
    })
  }
  drawPerson(p, c) {
    const d = (p.x - c.pos.x) ** 2 + (p.z - c.pos.z) ** 2
    if (d > 24700) return
    const P = this.pools,
      s = p.scale
    const { x, z, role, skin, shirt, pants, phase } = p
    const seated = p.state === 'sit',
      ride = p.mounted,
      pose = p.state === 'pose' || p.state === 'serve' || (seated && Math.sin(p.age * 1.41 + p.phase) > 0.53),
      panic = p.panic > 0
    const talking = p.state === 'talk',
      music = role === 'busker' && pose
    const gesturing =
      (talking && p.speaker === Math.cos(p.freeze * 2.7) > 0) ||
      ((seated || p.state === 'serve') && Math.cos(p.age * 2 + p.phase) > 0)
    const walk = !seated && !pose && !talking && !ride && p.state !== 'recover' && !p.doll
    const lift = p.lift || 0
    const swing = lift || (walk ? Math.sin(phase) : 0)
    const q = p.doll ? quat(1.13, p.yaw, 0.16) : upYaw(p.yaw)
    let y = p.y + lift * 0.54 + (walk ? 0.047 * Math.abs(swing) : 0) + (seated ? -0.353 : 0)
    let stretch = 1
    if (p.state === 'recover') {
      stretch = clamp(1.9 - p.freeze * 1.1, 0.11, 1)
      if (p.freeze < 1 && p.freeze > 0.54) stretch += 0.13 * Math.sin((p.freeze - 0.54) * 6.8)
    }
    if (d > 99 ** 2) {
      P.low.push(x, y, z, q, s, s, s, shirt)
      return
    }
    let centre = new V(x, y, z)
    const point = (u, v, w) =>
      new V(u * (2 - stretch), v * stretch, w).multiplyScalar(s).applyQuaternion(q).add(centre)
    const add = (name, color, u, v, w, sx = 1, sy = sx, sz = sx, rot = q) => {
      let a = point(u, v, w)
      P[name].push(a.x, a.y, a.z, rot, sx * s, sy * s * stretch, sz * s, color)
    }
    function bone(a, b, r, color) {
      const dir = b.clone().sub(a),
        l = dir.length(),
        mid = a.clone().lerp(b, 0.5)
      P.limb.push(
        mid.x,
        mid.y,
        mid.z,
        new Q().setFromUnitVectors(Y, dir.normalize()),
        r * s,
        l + 0.032,
        r * s,
        color
      )
    }
    const lean = ride ? -0.18 : panic ? -0.09 : talking ? 0.026 * Math.sin(p.freeze * 9) - 0.022 : 0
    add('body', shirt, 0, 1.13, lean * 0.5, 2 - stretch, 1, 1)
    add('head', skin, 0, 1.625, lean)
    // Some people always know when it is going to rain.
    const habit = Math.floor(p.scale * 1e4) % 10
    if (this.rain > 0.2 && walk && !lift && !panic && habit < 6)
      add('umbrella', umbrellas[habit], 0.17, 2.02, -0.05)
    if (d < 48 ** 2) {
      add('eyes', white, 0, 1.63, lean)
      if (p.glasses) add('bits', ink, 0, 1.66, lean - 0.197, 0.344, 0.083, 0.045)
      if (role === 'suit' || role === 'police')
        add('bits', role === 'suit' ? 0xea5d36 : 0xf8c745, 0, 1.233, lean - 0.177, 0.061, 0.284, 0.032)
      if (role === 'pizza') add('bits', 0xd02c1c, 0, 1.21, 0.278, 0.542, 0.477, 0.317)
      if (role === 'busker') {
        add('hand', 0xc57139, -0.12, 1.067, -0.244, 0.236, 0.227, 0.098)
        add('hand', 0xf3b160, 0.11, 1.11, -0.244, 0.181, 0.166, 0.096)
        add('hand', ink, -0.02, 1.09, -0.337, 0.076, 0.073, 0.014)
        add('bits', 0x773921, 0.34, 1.207, -0.25, 0.56, 0.069, 0.056, q.clone().multiply(quat(0, 0, 0.32)))
      }
    }
    add('hair', p.hair, 0, 1.754, lean + 0.023)
    if (p.hat) add('hat', role === 'tourist' ? 0xeeba60 : shirt, 0, 1.777, lean)
    if (!ride) P.shadow.push(x, Math.max(0.024, p.y + 0.021), z, horiz, 1.03, 0.82, 1)
    for (let a of [-1, 1]) {
      const leg = ride ? Math.sin(phase + this.sim.time * 10) * a : swing * a
      const hip = point(a * 0.11, 0.904, 0),
        knee = point(
          a * 0.118,
          seated ? 0.831 : ride ? 0.62 : 0.479 + 0.075 * Math.abs(leg),
          seated || ride ? -0.389 : leg * 0.226 - 0.046
        )
      const foot = point(
        a * 0.117,
        seated ? 0.429 : ride ? 0.29 + 0.12 * leg : 0.092 + Math.max(leg, 0) * 0.132,
        seated ? -0.445 : ride ? -0.071 : leg * 0.347
      )
      bone(hip, knee, 0.101, pants)
      bone(knee, foot, 0.081, pants)
      P.shoe.push(foot.x, foot.y, foot.z, q, s, s * stretch, s, role === 'suit' ? ink : white)
      let phone = role === 'phone' && a === 1,
        photo = (role === 'photo' || role === 'influencer') && pose,
        coffee = role === 'coffee' && a === -1
      let handY = panic
        ? 1.95
        : ride
          ? 1.107
          : photo
            ? 1.59
            : phone
              ? 1.33
              : coffee
                ? pose
                  ? 1.523
                  : 1.04
                : p.state === 'recover'
                  ? 1.06 + Math.cos(p.freeze * 21) * 0.17
                  : 0.793 + 0.09 * Math.abs(swing)
      let handZ = panic
        ? -0.014
        : ride
          ? -0.533
          : photo || phone || coffee
            ? -0.381
            : -swing * a * 0.271 - 0.08
      if (gesturing && !coffee && !phone) {
        handY = 1.265 + 0.15 * Math.sin(p.age * 8.6 + a)
        handZ = -0.355
      }
      if (music) {
        handY = a === 1 ? 1.217 : 1.04 + 0.117 * Math.cos(p.age * 20)
        handZ = -0.386
      }
      if (lift) {
        handY += (1.76 - handY) * lift
        handZ *= 1 - lift
      }
      const hand = point(
        a *
          (lift
            ? 0.28 + 0.27 * lift
            : panic
              ? 0.428
              : photo
                ? 0.119
                : gesturing
                  ? 0.36
                  : music && a < 0
                    ? 0.133
                    : 0.281),
        handY,
        handZ
      )
      const shoulder = point(a * 0.213, 1.333, lean * 0.5),
        elbow = point(a * 0.316, panic ? 1.52 : 1.057 + lift * 0.43, handZ * 0.33)
      bone(shoulder, elbow, 0.083, shirt)
      bone(elbow, hand, 0.062, role === 'suit' ? shirt : skin)
      P.hand.push(hand.x, hand.y, hand.z, q, 0.082, 0.086, 0.084, skin)
      if (phone || photo) {
        const screen = a * (photo ? 0.082 : 0.273)
        add('bits', ink, screen, handY + 0.094, handZ - 0.053, 0.124, 0.211, 0.039)
        if (phone) {
          add('bits', 0x5bddff, screen, handY + 0.096, handZ - 0.03, 0.097, 0.171, 0.011)
          add(
            'bits',
            white,
            screen,
            handY + 0.052 + ((p.age * 2) % 1) * 0.097,
            handZ - 0.022,
            0.085,
            0.023,
            0.009
          )
        }
      }
      if (coffee) add('bits', white, a * 0.276, handY + 0.083, handZ - 0.031, 0.122, 0.171, 0.124)
    }
  }
  draw(c) {
    let P = this.pools
    for (const p of Object.values(P)) p.clear()
    for (let p of this.people) if (!p.doll || p.doll.stick > 0) this.drawPerson(p, c)
    for (let it of this.traffic.all) if (small(it.type) && !it.lost) this.drawPerson(this.rider(it), c)
    for (let d of this.dolls) {
      for (let it of d.bodies) {
        const p = it.body.translation(),
          q = it.body.rotation()
        if (it.name === 'limb') P.limb.push(p.x, p.y, p.z, q, it.radius, it.len, it.radius, it.color)
        else P[it.name].push(p.x, p.y, p.z, q, 1, 1, 1, it.color)
        if (it.name === 'head') {
          P.eyes.push(p.x, p.y, p.z, q)
          if (d.p.role === 'phone') {
            const point = (x, y, z) => new V(x, y, z).applyQuaternion(q).add(p)
            const mobile = point(0.15, 0.021, -0.327),
              screen = point(0.15, 0.023, -0.302)
            P.bits.push(mobile.x, mobile.y, mobile.z, q, 0.13, 0.21, 0.031, ink)
            P.bits.push(screen.x, screen.y, screen.z, q, 0.11, 0.18, 0.011, 0x6ce1ff)
            const thumb = point(0.205, -0.056 + 0.06 * Math.sin(d.clock * 22), -0.285)
            P.hand.push(thumb.x, thumb.y, thumb.z, q, 0.06, 0.076, 0.047, d.p.skin)
          }
        }
      }
    }
    for (const p of Object.values(P)) p.flush()
  }
}
