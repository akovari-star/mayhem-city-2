import { T, canvas, puffMap, Pool, Batch, quat, half, planeGeo, boxGeo, sphereG, cylG, flat } from './kit.js'
import { V, R, TAU, upYaw, clamp, angle } from './sim.js'
const rand = Math.random
const colorPick = a => a[Math.floor(rand() * a.length)]
// Flattened blades catch the light on the far edge of the impression.
// Rounded cartoon mittens and elongated shoes keep the silhouette playful.
function grassPrint() {
  return canvas(192, 256, g => {
    g.lineJoin = g.lineCap = 'round'
    for (const [dy, c] of [
      [5, '#cbea72b9'],
      [0, '#2f541aab'],
      [-4, '#1c4418b0'],
    ]) {
      g.save()
      g.translate(96, dy)
      g.strokeStyle = g.fillStyle = c
      const oval = (x, y, w, h, ang = 0) => {
        g.beginPath()
        g.ellipse(x, y, w, h, ang, 0, TAU)
        g.fill()
      }
      const line = (w, ...points) => {
        g.lineWidth = w
        g.beginPath()
        for (const [x, y] of points) g.lineTo(x, y)
        g.stroke()
      }
      oval(0, 51, 24, 24)
      oval(0, 101, 28, 40)
      for (const a of [-1, 1]) {
        line(17, [12 * a, 87], [42 * a, 90], [68 * a, 53])
        oval(69 * a, 47, 12, 14)
        for (let i = -1; i <= 1; i++) line(6, [68 * a, 44], [a * (73 + 10 * i), 27 + 3 * i * i])
        line(20, [12 * a, 127], [21 * a, 167], [48 * a, 199])
        oval(a * 54, 204, 21, 11, -0.57 * a)
      }
      g.restore()
    }
  })
}
export class Effects {
  constructor(stage, sim) {
    this.serial = 0
    this.stage = stage
    this.sim = sim
    this.parts = []
    this.items = []
    this.streams = []
    this.tracks = []
    this.stains = []
    this.impressions = []
    const A = stage.art,
      scene = stage.scene
    const soft = flat(0xffffff, { transparent: true, map: puffMap(), depthWrite: false, opacity: 0.62 })
    const ink = flat(0xffffff, {
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
    const pizza = new Batch()
    pizza.tube(0xed9b33, 0, 0, 0, 0.26, 0.048, undefined, 16)
    pizza.tube(0xffdb56, 0, 0.025, 0, 0.229, 0.013, undefined, 16)
    for (let i = 0; i < 9; i++)
      pizza.tube(
        0xd8351c,
        Math.sin(i * 4.4) * 0.154,
        0.037,
        Math.cos(i * 4.4) * 0.154,
        0.04,
        0.01,
        undefined,
        7
      )
    const shoe = new Batch()
      .round(0x282731, 0, 0, 0, 0.16, 0.154, 0.31, 0.06, undefined, 1)
      .box(0xffffff, 0, -0.076, 0, 0.165, 0.035, 0.311)
    const hat = new Batch().tube(0x252326, 0, 0, 0, 0.23, 0.033).tube(0xb04822, 0, 0.067, 0, 0.153, 0.115)
    this.pools = {
      smoke: new Pool(scene, planeGeo, soft, 470, false, false),
      sparks: new Pool(scene, boxGeo, A.light, 900, false, false),
      fleck: new Pool(scene, boxGeo, A.basic, 1550, false),
      water: new Pool(scene, sphereG(5), A.light, 980, false, false),
      tracks: new Pool(scene, planeGeo, ink, 840, false, false),
      impression: new Pool(
        scene,
        planeGeo,
        flat(0xffffff, {
          map: grassPrint(),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
        32,
        false,
        false
      ),
      fruit: new Pool(scene, sphereG(7), A.basic, 180, true),
      coin: new Pool(scene, cylG(10), A.metal, 140, false),
      pizza: new Pool(scene, pizza.geo(), A.basic, 40),
      hat: new Pool(scene, hat.geo(), A.basic, 38),
      shoe: new Pool(scene, shoe.geo(), A.basic, 70),
      panel: new Pool(scene, boxGeo, A.metal, 40),
      glass: new Pool(scene, boxGeo, A.metal, 600, false),
      glow: new Pool(scene, planeGeo, A.flare, 270, false, false),
    }
    this.lastSmoke = 0
    this.lastTrack = 0
  }
  burst(p, type, count, power = 5, color, inherit) {
    for (let i = 0; i < count && this.parts.length < 2400; i++) {
      let v = new V(rand() - 0.5, rand() * 0.83 + 0.15, rand() - 0.5).multiplyScalar(
        power * (0.4 + rand() * 0.97)
      )
      let pt = p.clone(),
        life = 0.3 + rand() * 0.43,
        sx = 0.035,
        sy = 0.035,
        sz = 0.125,
        c = color,
        g = 14,
        drag = 0.9
      if (inherit) v.addScaledVector(inherit, 0.26)
      if (type === 'sparks') {
        c = c || new T.Color(4, 1.3 + rand(), 0.22)
        sx = sy = 0.019
        sz = 0.09 + rand() * 0.19
        life *= 0.9
      }
      if (type === 'smoke') {
        c = c || 0xbbbfc5
        g = -0.9
        drag = 3.1
        life *= 2.38
        sx = 1.13 + rand() * 1.22
      }
      if (type === 'glass') {
        c = c || colorPick([0xccf5ff, 0x8097ad, 0xe3f7fa])
        life *= 2.82
        sx = 0.026
        sy = 0.11
        sz = 0.13
      }
      if (type === 'fleck') {
        c = c || colorPick([0xfffaf4, 0xc3e6ee, 0xfffcdd])
        life *= 5.6
        sx = 0.23
        sy = 0.008
        sz = 0.151
        g = 6.9
        drag = 1.34
      }
      if (type === 'water') {
        c = c || colorPick([0x99deff, 0xa9dbe8, 0xecfeff, 0x77c2ee])
        sx = 0.041
        sy = 0.093
        sz = 0.041
        g = 12
        life = 2.24
        drag = 0.41
      }
      this.parts.push({
        p: pt,
        v,
        life,
        t: 0,
        sx,
        sy,
        sz,
        type,
        c,
        g,
        drag,
        spin: rand() * TAU,
        rise: 9,
        thin: 1,
        q: quat(rand() * TAU, rand() * TAU, rand() * TAU),
        ground: p.y < -0.6 ? -4.12 : 0.088,
      })
    }
  }
  clearDebris() {
    this.parts.length = this.impressions.length = this.tracks.length = this.stains.length = 0
    this.streams = this.streams.filter(s => s.park)
    for (const it of this.items) this.removeItem(it)
    this.items.length = 0
  }
  removeItem(it) {
    this.sim.remove(it.body)
    if (it.mesh) {
      it.mesh.removeFromParent()
      it.mesh.material.dispose()
      it.mesh.geometry.dispose()
    }
  }
  // One panel of every material the way detach() draws it, for Stage.prepare.
  looseParts(panels) {
    const parts = new Map()
    for (const { geometry, material } of panels) {
      if (parts.has(material)) continue
      const part = new T.Mesh(geometry.toNonIndexed(), material.clone())
      part.castShadow = part.receiveShadow = true
      parts.set(material, part)
    }
    return [...parts.values()]
  }
  detach(car, id, obj) {
    // Use the dented render mesh on a separate rigid body. Door shells share
    // the body's vertex layout, so bounds are computed on indexed faces only.
    const geo = obj.geometry.toNonIndexed()
    geo.computeBoundingBox()
    const centre = geo.boundingBox.getCenter(new V()),
      size = geo.boundingBox.getSize(new V())
    geo.translate(-centre.x, -centre.y, -centre.z)
    const p = centre.clone().applyQuaternion(obj.quaternion).add(obj.position)
    p.y -= car.s.com
    p.applyQuaternion(car.rot).add(car.pos)
    const v = car.vel.clone().multiplyScalar(0.76)
    const rot = car.rot.clone().multiply(obj.quaternion)
    const door = id === 'left' || id === 'right'
    const out = new V(door ? Math.sign(centre.x) : 0, 0.3, door ? 0 : Math.sign(centre.z)).applyQuaternion(
      car.rot
    )
    p.addScaledVector(out, 0.31)
    v.addScaledVector(out, 3.8)
    const body = this.sim.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(rot)
        .setLinvel(v.x, v.y, v.z)
        .setAngvel(new V(3, 5, 4))
        .setAngularDamping(0.71)
    )
    this.sim.add(
      R.ColliderDesc.cuboid(
        Math.max(0.04, size.x * 0.46),
        Math.max(0.05, size.y * 0.46),
        Math.max(0.06, size.z * 0.46)
      )
        .setMass(door ? 36 : 20)
        .setFriction(0.67)
        .setRestitution(0.26),
      { kind: 'debris', cause: car.cause },
      body
    )
    const mesh = new T.Mesh(geo, obj.material.clone())
    mesh.position.copy(p)
    mesh.quaternion.copy(rot)
    mesh.castShadow = mesh.receiveShadow = true
    this.stage.scene.add(mesh)
    this.items.push({ mesh, body, life: 27 })
  }
  // owner: the object that shed these pieces. Its causal chain and group pass
  // to every piece, so a rolling orange still belongs to its crate.
  scatter(p, type, count, power = 5, col, size, vel, cause = false) {
    const owner = cause && typeof cause === 'object' ? cause : null
    if (owner) cause = !!owner.cause
    for (let n = 0; n < count && this.items.length < 170; n++) {
      const apple = type === 'fruit',
        coin = type === 'coin',
        panel = type === 'panel'
      const c =
        col || (apple ? colorPick([0xe93924, 0xf6a117, 0x87bf27, 0xd0182a]) : coin ? 0xffbe13 : 0xffffff)
      const pos = p.clone().add(new V(rand() - 0.5, rand() * 0.84 + 0.11, rand() - 0.5))
      const v = new V(rand() - 0.5, 0.36 + rand() * 0.66, rand() - 0.5).multiplyScalar(power)
      if (vel) v.addScaledVector(vel, 0.61)
      const body = this.sim.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(pos.x, pos.y, pos.z)
          .setRotation(quat(rand() * PI, rand() * TAU, rand() * TAU))
          .setLinvel(v.x, v.y, v.z)
          .setAngvel(new V(rand() * 18, rand() * 17, rand() * 9))
          .setAngularDamping(0.48)
      )
      const scale = size || (apple ? [0.105, 0.105, 0.105] : coin ? [0.088, 0.021, 0.088] : [1, 1, 1])
      const shape = apple
        ? R.ColliderDesc.ball(0.105)
        : panel
          ? R.ColliderDesc.cuboid(...size.map(v => v * 0.5))
          : type === 'pizza'
            ? R.ColliderDesc.cylinder(0.034, 0.252)
            : R.ColliderDesc.cuboid(coin ? 0.072 : 0.11, coin ? 0.023 : 0.069, coin ? 0.072 : 0.124)
      this.sim.add(
        shape
          .setMass(panel ? 26 : 0.44)
          .setRestitution(apple ? 0.64 : 0.44)
          .setFriction(0.67),
        panel || owner
          ? {
              kind: 'debris',
              cause,
              lid: 'deb:' + this.serial++,
              type: type === 'fruit' ? 'fruit' : 'debris',
              group: owner ? owner.group || owner.lid : undefined,
              chain: owner?.chain ? { ...owner.chain } : null,
              value: 0,
              meaningful: false,
            }
          : null,
        body
      )
      this.items.push({ type, c, body, scale, life: 9 + rand() * 16, owner })
    }
  }
  stream(p, ttl = 9, park = false) {
    this.streams.push({ p, ttl, park, next: 0 })
  }
  imprint(p, dir) {
    if (this.impressions.length >= 32) this.impressions.shift()
    this.impressions.push({ x: p.x, z: p.z, q: quat(-half, Math.atan2(-dir.x, -dir.z)), life: 18 })
  }
  paint(p, color) {
    for (let i = 0; i < 18; i++)
      this.stains.push({
        p: p.clone().add(new V(rand() * 6 - 3, 0, rand() * 6 - 3)),
        c: color,
        s: rand() * 1.54 + 0.34,
        q: quat(-half, rand() * TAU),
        life: 42,
      })
  }
  tyre(c, dt) {
    this.lastSmoke -= dt
    this.lastTrack -= dt
    if (this.lastSmoke <= 0) {
      if (c.damage > 32) {
        const p = new V(0.3, c.s.h * 0.4, -c.s.l * 0.34).applyQuaternion(c.rot).add(c.pos)
        this.burst(p, 'smoke', c.damage > 78 ? 3 : 1, 1.72, c.damage > 76 ? 0x24232b : 0x51545b)
      }
      // A holed radiator vents white steam from the grille; more as it boils.
      if (c.leak > 0.05 && (this.steam = (this.steam || 0) + 0.25 + c.leak * (1.4 - c.coolant)) >= 0.5) {
        this.steam = 0
        const p = new V((Math.random() - 0.5) * c.s.w * 0.5, c.s.h * 0.62, -c.s.l * 0.44).applyQuaternion(c.rot).add(c.pos)
        this.burst(p, 'smoke', 2, 1.3, 0xf2f4f7)
      }
      for (const w of c.wheels)
        if (w.ground && w.slip > 0.47 && c.kph > 11 && w.wet < 0.25 + rand() * 0.5) {
          const from = this.parts.length
          this.burst(w.point, 'smoke', 1, 1.3, 0xdedbd0, c.vel)
          // Tyre smoke hangs around and swells more than smoke from the engine.
          // It thickens behind the car, not over it.
          for (const puff of this.parts.slice(from)) {
            puff.sx *= 1.25 + w.slip * 0.75
            puff.life *= 1.35
            puff.rise = 4
          }
        }
      this.lastSmoke = 0.042
    }
    if (this.lastTrack <= 0) {
      for (const w of c.wheels) this.skid(c, w)
      this.lastTrack = 0.019
    }
  }
  // Water thrown up by the wheels of the player and the nearest traffic.
  spray(cars, c, h, wet) {
    this.lastSpray = (this.lastSpray || 0) - h
    if (wet < 0.15 || this.lastSpray > 0) return
    this.lastSpray = 0.05
    const mist = (p, speed, vel) => {
      const from = this.parts.length
      this.burst(p, 'smoke', 1, 1.1, 0xdbe4ea, vel)
      for (const puff of this.parts.slice(from)) {
        puff.sx = 0.7 + speed * 0.045 + rand() * 0.5
        puff.life = 0.4 + rand() * 0.45
        puff.rise = 7
        puff.thin = Math.min(0.62, speed * 0.024) * wet
      }
    }
    if (c.kph > 25) for (const w of c.wheels) if (w.ground && !w.front) mist(w.point, c.kph / 3.6, c.vel)
    let count = 0
    for (const o of cars) {
      if (count > 5) break
      if (o.speed < 7 || o.crash || Math.hypot(o.x - c.pos.x, o.z - c.pos.z) > 42) continue
      count++
      const sin = Math.sin(o.yaw),
        cos = Math.cos(o.yaw)
      from.set(o.x + sin * 1.9, o.y + 0.1, o.z + cos * 1.9)
      mist(from, o.speed, drift.set(-sin * o.speed, 0, -cos * o.speed))
    }
  }
  // One ribbon of rubber per wheel, along the way the tyre really moved. Each
  // piece starts where the last one ended. A straight skid is a single piece.
  skid(c, w) {
    const last = w.mark
    if (!w.ground || w.slip < 0.39 || c.kph < 6 || (last && last.end.distanceToSquared(w.point) > 16)) {
      w.mark = null
      return
    }
    if (!last) {
      w.mark = { end: w.point.clone(), piece: null }
      return
    }
    const way = w.point.clone().sub(last.end)
    if (way.length() < 0.1) return
    let { piece } = last
    // Rubber hardly sticks to a wet road.
    const alpha = (0.55 + 0.45 * w.slip) * (1 - 0.7 * w.wet),
      yaw = Math.atan2(way.x, way.z)
    if (
      !piece ||
      piece.len > 4 ||
      Math.abs(angle(yaw - piece.yaw)) > 0.035 ||
      Math.abs(way.y) > 0.015 ||
      Math.abs(alpha - piece.alpha) > 0.12 ||
      !this.tracks.includes(piece)
    ) {
      const across = Math.abs(Math.sin(yaw - c.yaw - w.steer))
      piece = { from: last.end.clone(), p: new V(), wide: 0.246 + 0.17 * across, alpha }
      this.tracks.push(piece)
    }
    way.copy(w.point).sub(piece.from)
    piece.len = way.length()
    piece.yaw = Math.atan2(way.x, way.z)
    piece.p.copy(piece.from).addScaledVector(way, 0.5)
    piece.q = quat(-half - Math.asin(clamp(way.y / piece.len, -1, 1)), piece.yaw)
    piece.life = 40
    last.end.copy(w.point)
    last.piece = piece
  }
  update(dt, player, blocks) {
    const pool = this.pools,
      cam = this.stage.camera
    for (let p of Object.values(pool)) p.clear()
    const t = this.sim.time
    for (let b of blocks)
      if (b.fountain) {
        if (Math.hypot(player.x - b.x, player.z - b.z) > 104) continue
        for (let j = 0; j < 12; j++) {
          const a = (TAU * j) / 12
          for (let i = 0; i < 30; i++) {
            let u = (t * 0.7 + i / 30) % 1
            pool.water.push(
              b.x + Math.sin(a) * (1 + u * 4),
              2.71 + u * 7 - u * u * 9,
              b.z + Math.cos(a) * (1 + u * 4),
              null,
              0.078,
              0.115,
              0.078,
              0x91d5ea
            )
          }
        }
      }
    // Replay: draw recorded water jets and debris; live ones stay untouched.
    const view = this.view
    if (view) {
      for (const p of view.streams)
        for (let j = 0; j < 22; j++) {
          let u = j / 22
          pool.water.push(p.x + Math.sin(t * 7 + u * 4) * u * 0.27, p.y + u * 4, p.z, null, 0.094 + u * 0.14, 0.16, 0.091 + u * 0.13, 0x94dafe)
        }
    }
    this.streams = this.streams.filter(st => {
      st.ttl -= dt
      st.next -= dt
      if (st.next <= 0) {
        this.burst(st.p, 'water', 4, 10.48)
        let k = this.parts.length
        for (let i = k - 4; i < k && i >= 0; i++) {
          let f = this.parts[i]
          f.v.x *= 0.35
          f.v.z *= 0.35
          f.v.y = 9 + rand() * 5
        }
        st.next = 0.015
      }
      for (let j = 0; j < 22; j++) {
        let u = j / 22
        pool.water.push(
          st.p.x + Math.sin(t * 7 + u * 4) * u * 0.27,
          st.p.y + u * 4,
          st.p.z,
          null,
          0.094 + u * 0.14,
          0.16,
          0.091 + u * 0.13,
          0x94dafe
        )
      }
      return st.ttl > 0
    })
    this.parts = this.parts.filter(f => {
      const { p, v, type, q } = f
      f.t += dt
      if (f.t >= f.life) return false
      v.y -= f.g * dt
      v.multiplyScalar(Math.exp(-dt * f.drag))
      p.addScaledVector(v, dt)
      if (p.y < f.ground) {
        if (type === 'water' || type === 'sparks') return false
        p.y = f.ground
        v.y = Math.abs(v.y) * 0.31
        v.x *= 0.78
        v.z *= 0.78
        if (type === 'fleck') q.copy(upYaw(q.x * 4))
      }
      const k = f.t / f.life
      if (type === 'smoke') {
        // Swell, turn slowly and dissolve. Right in front of the lens it would
        // only hide the road.
        const s = f.sx * (0.35 + 1.05 * Math.sqrt(k))
        const alpha = f.thin * Math.min(1, k * f.rise) * (1 - k) ** 1.3 * clamp((p.distanceTo(cam.position) - 3) / 7, 0, 1)
        if (alpha > 0.015) {
          turn.setFromAxisAngle(ahead, f.spin + k * 0.9)
          smokeColor.set(f.c)
          if (this.stage.dusk) smokeColor.multiply(evening)
          // Lifted, or the road would cut it off in a straight line.
          pool.smoke.push(p.x, p.y + s * 0.4, p.z, q.copy(cam.quaternion).multiply(turn), s, s, 1, smokeColor, alpha)
        }
      } else {
        if (type === 'sparks') q.setFromUnitVectors(new V(0, 0, 1), v.clone().normalize())
        else if (type !== 'water' && p.y > f.ground + 0.02) q.multiply(quat(dt * 5, dt * 4, dt * 2))
        pool[type].push(p.x, p.y, p.z, q, f.sx, f.sy, f.sz, f.c)
      }
      return true
    })
    if (view)
      for (const { it, p, q } of view.items) {
        if (it.mesh) {
          it.mesh.position.copy(p)
          it.mesh.quaternion.copy(q)
        } else pool[it.type].push(p.x, p.y, p.z, q, ...it.scale, it.c)
      }
    if (!view) this.items = this.items.filter(it => {
      let p = it.body.translation()
      if ((it.life -= dt) < 0 || Math.hypot(p.x - player.x, p.z - player.z) > 115 || p.y < -9) {
        this.removeItem(it)
        return false
      }
      if (it.mesh) {
        it.mesh.position.copy(p)
        it.mesh.quaternion.copy(it.body.rotation())
        return true
      }
      pool[it.type].push(p.x, p.y, p.z, it.body.rotation(), ...it.scale, it.c)
      return true
    })
    // Marks on the ground keep their live age during a replay.
    const live = view ? 0 : dt
    if (!view)
      this.tracks = this.tracks
      .filter(({ p }) => Math.abs(p.x - player.x) + Math.abs(p.z - player.z) < 200)
      .slice(-735)
    this.tracks = this.tracks.filter(it => {
      const p = it.p
      pool.tracks.push(
        p.x,
        p.y + 0.018,
        p.z,
        it.q,
        it.wide,
        it.len + 0.012,
        1,
        0x15151a,
        it.alpha * Math.min(1, it.life / 8)
      )
      return (it.life -= live) > 0
    })
    this.impressions = this.impressions.filter(it => {
      it.life -= live
      if (it.life <= 0 || Math.hypot(it.x - player.x, it.z - player.z) > 124) return false
      const f = Math.min(1, it.life * 0.71)
      pool.impression.push(it.x, 0.162, it.z, it.q, 1.98 * f, 2.64 * f, 1)
      return true
    })
    this.stains = this.stains.filter(it => {
      const p = it.p
      pool.tracks.push(p.x, 0.132, p.z, it.q, it.s, it.s * 0.75, 1, it.c)
      return (it.life -= live) > 0
    })
    for (let p of Object.values(pool)) p.flush()
  }
}
const PI = Math.PI
const ahead = new V(0, 0, 1),
  from = new V(),
  drift = new V(),
  turn = quat(),
  smokeColor = new T.Color(),
  evening = new T.Color(0.5, 0.42, 0.52)
