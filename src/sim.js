import R from '@dimforge/rapier3d-compat'
import { Vector3 as V, Quaternion as Q } from 'three/webgpu'
export { V, Q, R }
export const dt = 1 / 100,
  TAU = 2 * Math.PI
export const clamp = (a, b, c) => Math.max(b, Math.min(c, a))
export const mix = (a, b, t) => a + (b - a) * t
export const damp = (a, b, k, h) => mix(a, b, 1 - Math.exp(-h * k))
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
export function random(seed = 1984) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const Y = new V(0, 1, 0),
  upYaw = a => new Q().setFromAxisAngle(Y, a)
export const specs = [
  {
    name: 'Vandal V8',
    type: 'Muscle',
    color: 0xff6804,
    mass: 1620,
    w: 2.04,
    l: 4.88,
    h: 1.39,
    track: 1.72,
    wb: 2.93,
    com: 0.49,
    r: 0.365,
    grip: 1.12,
    split: 0.29,
    steer: 0.6,
    spring: 1,
    torque: 466,
    drag: 0.455,
    final: 3.58,
    limit: 81.8,
  },
  {
    name: 'Kestrel R',
    type: 'Rally',
    color: 0x00d6cf,
    mass: 1120,
    w: 1.85,
    l: 4.15,
    h: 1.49,
    track: 1.57,
    wb: 2.53,
    com: 0.52,
    r: 0.335,
    grip: 1.19,
    split: 0.53,
    steer: 0.7,
    spring: 0.81,
    torque: 327,
    drag: 0.47,
    final: 3.88,
    limit: 66.2,
  },
  {
    name: 'Brute XL',
    type: '4×4',
    color: 0xffb400,
    mass: 2790,
    w: 2.18,
    l: 5.24,
    h: 2.05,
    track: 1.86,
    wb: 3.13,
    com: 0.72,
    r: 0.46,
    grip: 0.94,
    split: 0.44,
    steer: 0.61,
    spring: 0.65,
    torque: 669,
    drag: 0.85,
    final: 4.55,
    limit: 55,
  },
  {
    name: 'Spectre S',
    type: 'Supercar',
    color: 0xb852ff,
    mass: 1370,
    w: 2.05,
    l: 4.59,
    h: 1.2,
    track: 1.76,
    wb: 2.77,
    com: 0.4,
    r: 0.355,
    grip: 1.34,
    split: 0.21,
    steer: 0.55,
    spring: 1.32,
    torque: 815,
    drag: 0.38,
    final: 3.18,
    limit: 92,
  },
]
export class Physics {
  constructor() {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = dt
    this.queue = new R.EventQueue(true)
    this.entities = new Map()
    this.time = 0
    // Collider handle -> { grip, wetLoss, name }. Unlisted colliders are dry asphalt.
    this.surfaces = new Map()
    // Optional water field (x, z) -> 0..1. Rain, puddles and hydrant spills write to it.
    this.wetness = null
  }
  lights() {
    return this.time + 12
  }
  surface(handle) {
    return this.surfaces.get(handle)
  }
  wet(x, z) {
    return this.wetness ? this.wetness(x, z) : 0
  }
  box(x, y, z, w, h, d, q, owner, body, friction = 0.46) {
    const c = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
      .setTranslation(x, y, z)
      .setFriction(friction)
    if (q) c.setRotation(q)
    return this.add(c, owner, body)
  }
  add(desc, owner, body) {
    if (owner) desc.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1800)
    const c = this.world.createCollider(desc, body)
    if (owner) this.entities.set(c.handle, owner)
    return c
  }
  remove(body) {
    for (let i = 0; i < body.numColliders(); i++) this.entities.delete(body.collider(i).handle)
    this.world.removeRigidBody(body)
  }
  step() {
    this.world.step(this.queue)
    this.time += dt
    const hits = []
    this.queue.drainContactForceEvents(e => {
      const a = e.collider1(),
        b = e.collider2(),
        j = e.totalForceMagnitude() * dt
      if (j < 26) return
      const ca = this.world.getCollider(a),
        cb = this.world.getCollider(b)
      if (!ca || !cb) return
      const pt = new V()
      let contacts = 0
      this.world.contactPair(ca, cb, m => {
        for (let i = 0; i < m.numSolverContacts(); i++) {
          pt.add(m.solverContactPoint(i))
          contacts++
        }
      })
      if (!contacts) return
      pt.divideScalar(contacts)
      let A = this.entities.get(a),
        B = this.entities.get(b)
      hits.push({ A, B, a, b, j, pt, n: new V().copy(e.maxForceDirection()) })
    })
    // A window can report a contact against its frame in the same step as
    // the car. Resolve the incoming hit before secondary and support forces.
    // Re-check the source after each contact to follow a chain through debris.
    hits.sort((a, b) => b.j - a.j)
    this.events = hits.length
    while (hits.length) {
      let next = hits.findIndex(h => h.A?.cause || h.B?.cause)
      if (next < 0) next = hits.findIndex(h => h.A && h.B)
      const { A, B, a, b, j, pt, n } = hits.splice(Math.max(0, next), 1)[0]
      A?.hit?.(B, j, pt, n, b)
      B?.hit?.(A, j, pt, n.clone().negate(), a)
    }
  }
}
const ratios = [3.68, 2.44, 1.77, 1.34, 1.06, 0.87, 0.72]
export class Car {
  constructor(sim, index, x, z, y = 0, yaw = 0) {
    const s = (this.s = specs[index])
    this.sim = sim
    this.index = index
    this.kind = 'player'
    this.body = sim.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setCanSleep(false)
        .setCcdEnabled(true)
        .setAngularDamping(0.86)
        .setAdditionalMassProperties(
          s.mass,
          { x: 0, y: 0, z: 0 },
          {
            x: s.mass * s.l * s.l * 0.087,
            y: s.mass * (s.l * s.l + s.w * s.w) * 0.081,
            z: s.mass * s.w * s.w * 0.123,
          },
          new Q()
        )
    )
    const bottom = index === 2 ? 0.32 : 0.165,
      top = s.h * 0.67
    sim.add(
      R.ColliderDesc.roundCuboid(s.w * 0.49 - 0.09, (top - bottom) * 0.5 - 0.09, s.l * 0.49 - 0.09, 0.09)
        .setTranslation(0, (bottom + top) / 2 - s.com, 0)
        .setDensity(0)
        .setRestitution(0.18)
        .setFriction(0.34),
      this,
      this.body
    )
    sim.add(
      R.ColliderDesc.roundCuboid(s.w * 0.375, (s.h - top) * 0.48 - 0.08, s.l * 0.202, 0.08)
        .setTranslation(0, (top + s.h) * 0.5 - s.com, 0.09)
        .setDensity(0)
        .setFriction(0.43),
      this,
      this.body
    )
    this.pos = new V()
    this.rot = new Q()
    this.vel = new V()
    this.prevVel = new V()
    // 0 disables yaw assistance, 0.5 is light, 1 is the standard level.
    this.assist = 1
    this.front = new V()
    this.up = new V()
    this.wheels = []
    for (let a of [-1, 1])
      for (let b of [-1, 1])
        this.wheels.push({
          x: (b * s.track) / 2,
          z: (a * s.wb) / 2,
          drive: (a < 0 ? s.split : 1 - s.split) / 2,
          front: a < 0,
          spin: 0,
          omega: 0,
          defect: 0,
          offset: 0,
          slip: 0,
          wet: 0,
          point: new V(),
          steer: 0,
        })
    this.repair()
    this.reset(x, z, y, yaw)
  }
  reset(x, z, y = 0, yaw = 0) {
    this.body.setTranslation(new V(x, y + this.s.com + 0.025, z), true)
    this.body.setRotation(upYaw(yaw), true)
    this.body.setLinvel(new V(), true)
    this.body.setAngvel(new V(), true)
    this.hasDriven = false
    this.gear = 1
    this.rpm = 850
    this.steer = 0
    this.shift = 0
    this.air = 0
    this.sliding = 0
    this.braking = false
    this.reverseHold = 0
    for (const w of this.wheels) {
      w.omega = w.offset = w.slip = w.wet = 0
    }
    this.read()
    this.prevVel.copy(this.vel)
  }
  repair() {
    this.damage = 0
    this.lastImpact = -1
    this.lastScrape = -1
    this.impactAt = null
    this.impactDv = 0
    // Front-end damage opens a coolant leak. Power fades as the level drops.
    this.leak = 0
    this.coolant = 1
    this.zones = {}
    for (let w of this.wheels) w.defect = 0
  }
  // Wheel alignment damage acts as toe on each corner. A front toe-out on the
  // left steers the car right, a rear toe on the same side steers it left.
  get pull() {
    let yaw = 0
    for (const w of this.wheels) yaw += (w.front ? 1 : -1) * w.defect * Math.sign(w.x) * 0.052
    return -yaw
  }
  hit(other, j, p, n, handle) {
    let dv = j / this.s.mass
    if (dv < 0.02) return
    const local = p.clone().sub(this.pos).applyQuaternion(this.rot.clone().invert())
    local.y += this.s.com
    // A contact that barely closes on the normal is a scrape, not a crash.
    // Judge it by the velocity before the solver removed it.
    const otherVel = other?.body?.isDynamic?.() ? new V().copy(other.body.linvel()) : new V()
    const closing = Math.abs(this.prevVel.clone().sub(otherVel).dot(n))
    if (closing < 1.7 && dv < 3.3) {
      if (this.sim.time - this.lastScrape > 0.12) {
        this.lastScrape = this.sim.time
        this.onScrape?.(local, p, n, other, handle)
      }
      return
    }
    if (dv < 1.15) return
    // One collision can report several contact bursts. Merge those that land
    // close together within a quarter second and keep only the extra energy.
    const time = this.sim.time
    if (this.impactAt && time - this.lastImpact < 0.25 && this.impactAt.distanceTo(local) < 1.3) {
      if (dv <= this.impactDv * 1.12) return
      const extra = dv - this.impactDv
      this.impactDv = dv
      dv = Math.max(1.16, extra)
    } else if (time - this.lastImpact < 0.08) return
    else this.impactDv = dv
    const direction = n.clone().applyQuaternion(this.rot.clone().invert())
    if (Math.abs(direction.y) > 0.82 && this.up.y > 0.5) dv *= 0.54
    if (dv < 1.15) return
    this.lastImpact = time
    this.impactAt = local.clone()
    const { w: W, l: L, h: H } = this.s
    const amount = Math.min(53, (dv - 1.1) * (1.84 + 0.24 * Math.abs(direction.x)))
    this.damage = Math.min(100, this.damage + amount)
    const end = local.z < -L * 0.3 ? 'front' : local.z > L * 0.3 ? 'rear' : ''
    const side = local.x < -W * 0.25 ? 'Left' : local.x > W * 0.25 ? 'Right' : ''
    const zone =
      local.y > H * 0.8 && !end ? 'roof' : end ? end + side : side ? side.toLowerCase() : 'underside'
    this.zones[zone] = Math.min(1, (this.zones[zone] || 0) + amount / 45)
    if (end === 'front' && amount > 5) this.leak = Math.min(1, this.leak + amount / 75)
    for (const w of this.wheels) {
      const d = Math.hypot(w.x - local.x, w.z - local.z)
      if (d < 1.63) w.defect = Math.min(1, w.defect + amount * (1.63 - d) * 0.042)
    }
    this.onImpact?.(local, p, dv, direction, other, handle, zone)
  }
  read() {
    const b = this.body
    this.pos.copy(b.translation())
    this.rot.copy(b.rotation())
    this.vel.copy(b.linvel())
    this.up.copy(Y).applyQuaternion(this.rot)
    this.front.set(0, 0, -1).applyQuaternion(this.rot)
    this.speed = this.front.dot(this.vel)
    this.kph = Math.hypot(this.vel.x, this.vel.z) * 3.6
    this.yaw = Math.atan2(-this.front.x, -this.front.z)
  }
  get cause() {
    return this.hasDriven && this.kph > 3.5
  }
  // Responsible for what it touches: it has been driven and was moving
  // before this step. A parked car that is rammed starts nothing.
  get blame() {
    return !!this.hasDriven && this.prevVel.lengthSq() > 0.16
  }
  tick(input) {
    if (input.gas || input.brake) this.hasDriven = true
    this.read()
    this.prevVel.copy(this.vel)
    const b = this.body,
      s = this.s,
      speed = this.speed,
      v = Math.abs(speed)
    const up = this.up,
      axis = new V(1, 0, 0).applyQuaternion(this.rot)
    const rotVel = new V().copy(b.angvel())
    const gentle = this.sim.baby
    const want = input.gas - input.brake
    // Forward drive can oppose a backwards slide. S remains a service brake
    // until the deliberate reverse hold, including during pedal overlap.
    const catchRoll = !gentle && want > 0 && speed < 0 && !input.brake && this.damage < 100
    let braking = (!catchRoll && want * speed < -0.52) || (input.gas && input.brake)
    // S brakes first. Near a standstill a short, deliberate hold selects reverse.
    if (want < 0 && this.gear > 0 && !braking) {
      this.reverseHold = v < 0.6 ? this.reverseHold + dt : 0
      if (this.reverseHold < 0.28) braking = true
    } else if (want >= 0) this.reverseHold = 0
    this.braking = !!(braking || input.hand)
    const throttle = !braking && this.damage < 100 ? want : 0
    if (throttle < 0) this.gear = -1
    if (throttle > 0 && this.gear < 0) this.gear = 1
    if (catchRoll) {
      this.gear = 1
      this.shift = 0
    }
    const driveSpeed = catchRoll ? 0 : v
    const ratio = () => s.final * (this.gear < 0 ? 3.85 : ratios[this.gear - 1])
    const rpmAt = () => (driveSpeed * ratio() * 9.5493) / s.r
    this.shift -= dt
    if (this.gear > 0 && this.shift < 0) {
      if (rpmAt() > 6790 && this.gear < 7) {
        this.gear++
        this.shift = 0.103
      } else if (rpmAt() < 3330 && this.gear > 1) {
        this.gear--
        this.shift = 0.135
      }
    }
    const coupling = Math.min(1, driveSpeed / 8),
      freeRev = Math.abs(throttle) * 3950
    this.rpm = damp(
      this.rpm,
      clamp(Math.max(rpmAt(), 850 + freeRev * (1 - coupling)) + this.sliding * 410, 840, 7200),
      16,
      dt
    )
    const torque =
      s.torque * (this.index === 0 && this.gear > 2 ? 1.36 : 1) * (1 - 0.28 * ((this.rpm - 4420) / 4300) ** 2)
    if (this.leak > 0)
      this.coolant = Math.max(0.42, this.coolant - this.leak * dt * (0.006 + this.rpm * 0.0000024))
    let force =
      ((throttle * torque * ratio() * 0.906) / s.r) *
      (this.shift > 0 ? 0.23 : 1) *
      (1 - this.damage * 0.0036) *
      (0.5 + 0.5 * this.coolant)
    if (gentle) {
      // Soft throttle, a walking-speed reverse and progressive coasting brake.
      const limit = throttle < 0 ? 5 : 25
      force *= 0.56 * clamp((limit - v) * 0.38, 0, 1)
      force = clamp(force, -s.mass * 2.8, s.mass * 4.8)
    } else force *= clamp(((throttle < 0 ? 17 : s.limit) - driveSpeed) * 0.55, 0, 1)
    const steerMax = s.steer / (1 + (input.hand ? 0.00295 : 0.00365) * v * v)
    // Winding back across centre is quicker than turning in from straight ahead.
    const counter = input.steer && this.steer * input.steer < -0.004
    this.steer = damp(
      this.steer,
      input.steer * steerMax * (input.hand ? 1.38 : 1),
      counter ? 17 : input.steer ? 7.4 : 11,
      dt
    )
    let touching = 0,
      maxSlip = 0
    const wheelRate = s.mass * 25.6 * s.spring,
      preload = (s.mass * 9.81) / (4 * wheelRate)
    // Sample all contacts against the same chassis state. Tyre impulses act at the
    // road surface, so pitch, roll and load transfer come from the force moments.
    const contacts = []
    for (let w of this.wheels) {
      const anchor = new V(w.x, s.r + 0.31 - s.com, w.z).applyQuaternion(this.rot).add(this.pos)
      const ray = new R.Ray(anchor, up.clone().negate())
      const range = s.r + 0.31 + preload + 0.065
      const hit = this.sim.world.castRayAndGetNormal(ray, range, false, 0, undefined, undefined, b)
      w.ground = false
      w.slip = 0
      w.steer =
        (w.front ? this.steer * (1 - (this.steer * w.x) / s.wb) : 0) + w.defect * Math.sign(w.x) * 0.052
      if (!hit || up.dot(hit.normal) < 0.24) {
        w.offset = damp(w.offset, -preload, 16, dt)
        w.spin += dt * w.omega
        continue
      }
      const n = new V().copy(hit.normal)
      w.offset = clamp(s.r + 0.31 - hit.timeOfImpact, -preload, 0.155)
      const p = w.point.copy(anchor).addScaledVector(up, -hit.timeOfImpact)
      const pv = rotVel.clone().cross(p.clone().sub(this.pos)).add(this.vel)
      const other = hit.collider.parent()
      if (other?.isDynamic()) pv.sub(other.velocityAtPoint(p))
      const damper = s.mass * (pv.dot(n) < 0 ? 3.18 : 3.74) * Math.sqrt(s.spring)
      const Fz = clamp(
        (preload + w.offset) * wheelRate * (1 - 0.42 * w.defect) - pv.dot(n) * damper,
        0,
        s.mass * 12
      )
      if (Fz < 1) continue
      w.ground = true
      touching++
      const lat = axis.clone().applyAxisAngle(up, w.steer).projectOnPlane(n).normalize(),
        fwd = n.clone().cross(lat)
      const vl = pv.dot(fwd),
        vs = pv.dot(lat),
        rearBrake = input.hand && !w.front,
        // Let engine torque overcome the rear brake progressively on power.
        release = rearBrake ? clamp((throttle - 0.12) / 0.78, 0, 1) : 0,
        locked = rearBrake && !release
      // Braking and cornering share one friction budget per tyre. The surface,
      // standing water and wheel damage scale that budget.
      const surface = this.sim.surface(hit.collider.handle)
      w.wet = damp(w.wet, this.sim.wet(p.x, p.z), 9, dt)
      let mu = s.grip * (surface?.grip ?? 1)
      if (surface?.loose && this.index === 1) mu *= 1.09
      mu *= 1 - (surface?.wetLoss ?? 0.27) * w.wet
      w.surface = surface?.name || 'asphalt'
      const limit = Fz * mu * (1 - 0.34 * w.defect) * (rearBrake ? 0.48 + 0.39 * release : 1)
      // Torque bias towards the loaded tyre approximates a limited-slip diff.
      const bias = clamp((Fz / (s.mass * 2.4525) - 1) * 0.52, -0.42, 0.42)
      let fx = force * w.drive * (1 + bias)
      const resistance = rearBrake
        ? Fz * (2 - 1.91 * release)
        : braking || this.damage >= 100
          ? Fz * 1.19
          : !want
            ? gentle
              ? Fz * 0.32
              : 190
            : 37
      fx -= clamp((vl * s.mass * 0.2) / dt, -resistance, resistance)
      // Oppose reverse wheel travel until the clutch can fully engage.
      if (catchRoll && vl < 0 && !locked) fx += Math.min((-vl * s.mass * 0.14) / dt, Fz * throttle * 0.62)
      let fy = (-vs / Math.max(4, Math.abs(vl))) * (rearBrake ? 2.3 : 10.4) * Fz
      fy = clamp(fy, (-Math.abs(vs) * s.mass * 0.18) / dt, (Math.abs(vs) * s.mass * 0.18) / dt)
      // Combined slip: saturate lateral demand before allocating grip.
      // Keep a lateral reserve on power. Never exceed the tyre friction circle.
      const drive = throttle > 0 && !gentle && !locked
      const slide = drive ? clamp((Math.abs(vs) - 0.65) / 2.8, 0, 1) : 0
      const scale = Math.min(1, limit / Math.max(0.001, Math.hypot(fx, fy)))
      const longitudinal = mix(fx * scale, clamp(fx, -limit * 0.85, limit * 0.85), slide)
      const reserve = Math.sqrt(Math.max(0, limit * limit - longitudinal * longitudinal))
      const lateral = slide ? clamp(fy, -reserve, reserve) : fy * scale
      const spin =
        throttle && !locked ? (Math.sign(fx) * Math.max(0, Math.abs(fx) - Math.abs(longitudinal))) / 520 : 0
      const tread = catchRoll && !locked ? Math.max(vl, 0) + spin : vl + spin
      w.omega = locked ? 0 : damp(w.omega, tread / s.r, 45, dt)
      w.spin += dt * w.omega
      w.slip = clamp(Math.max(Math.abs(vs) * 0.21, Math.abs(spin) * 0.17, locked ? v * 0.2 : 0), 0, 1)
      maxSlip = Math.max(maxSlip, w.slip)
      const impulse = n
        .multiplyScalar(Fz)
        .addScaledVector(lat, lateral)
        .addScaledVector(fwd, longitudinal)
        .multiplyScalar(dt)
      contacts.push({ impulse, p, other })
    }
    for (const { impulse, p, other } of contacts) {
      b.applyImpulseAtPoint(impulse, p, true)
      if (other?.isDynamic()) other.applyImpulseAtPoint(impulse.negate(), p, true)
    }
    this.sliding = maxSlip
    this.grounded = touching
    this.air = touching ? 0 : this.air + dt
    b.applyImpulse(
      this.vel
        .clone()
        .multiplyScalar(-s.drag * this.vel.length() * dt)
        .addScaledVector(up, -v * v * 0.46 * dt),
      true
    )
    if (gentle) {
      // Limit downhill and sideways speed without cancelling vertical motion on a ramp.
      const { x, y, z } = b.linvel()
      const horizontal = Math.hypot(x, z)
      if (horizontal > 25) b.setLinvel({ x: (x * 25) / horizontal, y, z: (z * 25) / horizontal }, true)
    }
    if (touching >= 2) {
      // Ease back into yaw control when the driver powers out and centres
      // the wheel. The initial handbrake flick stays free to rotate.
      const recovery =
        Math.max(0, throttle) * (1 - Math.abs(input.steer)) * clamp(Math.abs(this.vel.dot(axis)) / 5, 0, 1)
      const yawGain = mix(input.hand ? 0.42 : 3.8, 8.5, recovery)
      const idealYaw = (Math.tan(this.steer) * speed) / s.wb
      const error = clamp(idealYaw - rotVel.dot(up), -1.8, 1.8)
      b.applyTorqueImpulse(up.clone().multiplyScalar(error * s.mass * dt * yawGain * this.assist), true)
    } else if (this.air > 0.12) {
      b.applyTorqueImpulse(
        axis
          .clone()
          .multiplyScalar(want * 1.6)
          .addScaledVector(this.front, -input.steer * 1.3)
          .multiplyScalar(s.mass * dt),
        true
      )
    }
  }
}
