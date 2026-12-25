// Replay. A ring buffer keeps the last twenty seconds of the world at 25 Hz:
// the player's car and wheels, nearby traffic, objects that left their place,
// loose debris, water jets and particle bursts. Opening the replay freezes the
// live simulation. Playback only changes what is drawn: every overwritten
// field is copied first and put back when the replay closes.
import { V, Q, clamp } from './sim.js'
import { MARKET } from './market.js'
const vehicleLabels = {
  sedan: 'Saloon',
  estate: 'Estate car',
  taxi: 'Taxi',
  van: 'Van',
  truck: 'Lorry',
  bus: 'Bus',
  police: 'Police car',
  motor: 'Motorbike',
  bike: 'Bicycle',
  scooter: 'Scooter',
}

import { t, decimal } from './i18n.js'
import { $ } from './hud.js'

export const RATE = 25
export const SPAN = 20
const STEP = 4 // physics steps per frame at 100 Hz
const CAMERAS = ['chase', 'police', 'dashcam', 'cctv', 'free']
const cameraNames = {
  chase: 'Behind the car',
  police: 'Police car',
  dashcam: 'Dashcam',
  cctv: 'CCTV',
  free: 'Free camera',
}
const v1 = new V(),
  v2 = new V(),
  q1 = new Q(),
  q2 = new Q()

export class Replay {
  constructor(game) {
    this.game = game
    this.frames = []
    this.bursts = []
    this.notes = []
    this.count = 0
    this.active = false
    this.captions = true
    this.camera = 'chase'
    // Bursts are cosmetic particles. Keep a record of each so playback can
    // show them again; scrubbing never replays them.
    const fx = game.fx,
      burst = fx.burst.bind(fx)
    this.emit = burst
    fx.burst = (p, type, count, power, color, inherit) => {
      if (!this.active && this.game.sim)
        this.bursts.push({ t: this.game.sim.time, x: p.x, y: p.y, z: p.z, type, count, power, color })
      return burst(p, type, count, power, color, inherit)
    }
    this.ui()
  }
  get ready() {
    return this.frames.length >= RATE
  }
  get seconds() {
    return this.frames.length > 1 ? this.frames.at(-1).t - this.frames[0].t : 0
  }
  // Bytes held by the buffer's typed arrays and item references.
  get bytes() {
    let n = 0
    for (const f of this.frames)
      n += f.player.byteLength + f.cars.byteLength + f.props.byteLength + f.itemPose.byteLength + f.itemRefs.length * 8 + 64
    return n + this.bursts.length * 64
  }
  // Ledger events and hard impacts for the timeline markers.
  mark(e) {
    if (e.style || this.active) return
    this.notes.push({ t: e.t, billed: e.billed || 0, chain: e.chain, root: e.root, dv: 0 })
  }
  impact(at, dv) {
    if (!this.active) this.notes.push({ t: at, billed: 0, dv })
  }
  record() {
    if (this.active || ++this.count % STEP) return
    const g = this.game,
      c = g.car,
      now = g.sim.time
    const player = new Float32Array(11 + 16)
    player.set([c.pos.x, c.pos.y, c.pos.z, c.rot.x, c.rot.y, c.rot.z, c.rot.w, c.braking ? 1 : 0, c.vel.x, c.vel.y, c.vel.z])
    c.wheels.forEach((w, i) => player.set([w.offset, w.defect, w.spin, w.steer], 11 + i * 4))
    const near = []
    for (const o of g.traffic.all) {
      const dx = o.x - c.pos.x,
        dz = o.z - c.pos.z
      if (dx * dx + dz * dz < 150 * 150) near.push(o)
    }
    const cars = new Float32Array(near.length * 10)
    near.forEach((o, i) =>
      cars.set(
        [o.id, o.x, o.y, o.z, o.q.x, o.q.y, o.q.z, o.q.w, o.yaw, (o.crash ? 1 : 0) | (o.hits?.length ? 2 : 0) | (o.braking ? 4 : 0)],
        i * 10
      )
    )
    const moved = []
    for (const it of g.props.active) if (it.body && (it.broken || it.loose)) moved.push(it)
    const props = new Float32Array(moved.length * 8)
    moved.forEach((it, i) => {
      const p = it.body.translation(),
        q = it.body.rotation()
      props.set([it.index, p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 8)
    })
    const items = g.fx.items
    const itemPose = new Float32Array(items.length * 7)
    items.forEach((it, i) => {
      const p = it.body.translation(),
        q = it.body.rotation()
      itemPose.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7)
    })
    this.frames.push({
      t: now,
      player,
      cars,
      props,
      itemRefs: items.slice(),
      itemPose,
      streams: g.fx.streams.map(s => s.p.clone()),
      weather: g.weather.record(),
    })
    const oldest = now - SPAN
    while (this.frames.length && this.frames[0].t < oldest) this.frames.shift()
    while (this.bursts.length && this.bursts[0].t < oldest) this.bursts.shift()
    while (this.notes.length && this.notes[0].t < oldest) this.notes.shift()
  }
  // Timeline markers: first hit, biggest impact and the end of the chain.
  markers() {
    const t0 = this.frames[0].t,
      t1 = this.frames.at(-1).t
    const inside = n => n.t >= t0 && n.t <= t1
    const notes = this.notes.filter(inside)
    const first = notes.find(n => n.root === 'player')?.t
    let biggest = null
    for (const n of notes) if (n.dv && (!biggest || n.dv > biggest.dv)) biggest = n
    if (!biggest) for (const n of notes) if (n.billed && (!biggest || n.billed > biggest.billed)) biggest = n
    const chain = notes.find(n => n.t === first)?.chain
    const end = chain !== undefined ? notes.filter(n => n.chain === chain).at(-1)?.t : notes.at(-1)?.t
    return { first: first >= t0 ? first : null, biggest: biggest?.t ?? null, end: end >= t0 ? end : null }
  }
  open() {
    if (!this.ready || this.active) return
    const g = this.game
    this.active = true
    this.menuIndex = g.menu.index
    this.wasPaused = g.paused
    g.paused = true
    g.clearInputs()
    g.audio.fade(true)
    $('#overlay').hidden = true
    $('#hud').hidden = true
    $('#touch').hidden = true
    // Copy every field the playback overwrites.
    const cam = g.stage.camera
    this.saved = {
      camera: { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov },
      stage: { mode: g.stage.mode, orbit: g.stage.orbit, pitch: g.stage.pitch, yaw: g.stage.yaw, fov: g.stage.fov, shake: g.stage.shake },
      parts: g.fx.parts,
      streams: g.fx.streams,
      weather: g.weather.now,
      vehicles: new Map(),
    }
    for (const f of this.frames)
      for (let i = 0; i < f.cars.length; i += 10) {
        const o = this.vehicle(f.cars[i])
        if (o && !this.saved.vehicles.has(o))
          this.saved.vehicles.set(o, {
            x: o.x,
            y: o.y,
            z: o.z,
            q: o.q.clone(),
            yaw: o.yaw,
            crash: o.crash,
            hits: o.hits,
            braking: o.braking,
            lastAxle: o.lastAxle,
            spin: o.spin,
          })
      }
    g.fx.parts = []
    g.fx.streams = []
    this.t0 = this.frames[0].t
    this.t1 = this.frames.at(-1).t
    this.marks = this.markers()
    const start = this.marks.first ?? this.t1 - 8
    this.time = clamp(start - 1.5, this.t0, this.t1)
    this.last = this.time
    this.playing = true
    this.speed = 1
    this.snap = true
    this.fixed = null
    this.orbit = { yaw: 0.6, pitch: 0.35, dist: 14 }
    this.el.hidden = false
    this.el.classList.toggle('clean', !this.captions)
    this.drawMarkers()
    this.sync()
  }
  close() {
    if (!this.active) return
    const g = this.game,
      s = this.saved
    for (const [o, v] of s.vehicles) Object.assign(o, v)
    g.fx.parts = s.parts
    g.fx.streams = s.streams
    g.weather.now = s.weather
    g.fx.view = null
    g.props.view = null
    Object.assign(g.stage, s.stage)
    const cam = g.stage.camera
    cam.position.copy(s.camera.p)
    cam.quaternion.copy(s.camera.q)
    cam.fov = s.camera.fov
    cam.updateProjectionMatrix()
    g.stage.renderer.domElement.classList.remove('cctv', 'dashcam')
    this.active = false
    this.el.hidden = true
    g.snap = true
    g.prev = performance.now()
    if (this.menuIndex >= 0) g.menu.open(this.menuIndex)
    else {
      $('#hud').hidden = false
      $('#touch').hidden = false
      g.paused = this.wasPaused
      g.audio.fade(g.paused)
    }
  }
  vehicle(id) {
    const list = this.game.traffic.vehicles
    const o = list[id]
    return o && o.id === id ? o : list.find(v => v.id === id)
  }
  // Interpolated state at the playhead.
  frameAt(time) {
    const F = this.frames
    let lo = 0,
      hi = F.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (F[mid].t <= time) lo = mid
      else hi = mid
    }
    const a = F[lo],
      b = F[hi]
    const u = b.t > a.t ? clamp((time - a.t) / (b.t - a.t), 0, 1) : 0
    return { a, b, u }
  }
  apply({ a, b, u }) {
    const g = this.game,
      c = g.car,
      model = g.model
    // Player car and wheels.
    const A = a.player,
      B = b.player
    const pos = v1.set(A[0], A[1], A[2]).lerp(v2.set(B[0], B[1], B[2]), u).clone()
    const rot = q1.set(A[3], A[4], A[5], A[6]).slerp(q2.set(B[3], B[4], B[5], B[6]), u).clone()
    const vel = new V(A[8], A[9], A[10]).lerp(new V(B[8], B[9], B[10]), u)
    model.root.position.copy(pos)
    model.root.quaternion.copy(rot)
    model.shadow.position.set(pos.x, pos.y - c.s.com + 0.03, pos.z)
    model.tail.emissiveIntensity = A[7] ? 5.4 : 1.92
    model.wheels.forEach((pivot, i) => {
      const k = 11 + i * 4
      const w = c.wheels[i]
      const offset = A[k] + (B[k] - A[k]) * u,
        defect = A[k + 1],
        spin = A[k + 2] + (B[k + 2] - A[k + 2]) * u,
        steer = A[k + 3] + (B[k + 3] - A[k + 3]) * u
      pivot.position.y = c.s.r + offset + defect * 0.063
      pivot.position.z = w.z - Math.sign(w.z) * defect * 0.163
      pivot.rotation.set(-spin, steer, Math.sign(w.x) * defect * (0.355 + 0.098 * Math.sin(spin)), 'YZX')
    })
    const forward = new V(0, 0, -1).applyQuaternion(rot)
    this.player = {
      pos,
      rot,
      vel,
      yaw: Math.atan2(-forward.x, -forward.z),
      speed: forward.dot(vel),
      up: new V(0, 1, 0).applyQuaternion(rot),
      front: forward,
      s: c.s,
      sim: c.sim,
      body: c.body,
    }
    // Traffic. Vehicles that had not crashed yet are drawn undamaged.
    const list = []
    const next = new Map()
    for (let i = 0; i < b.cars.length; i += 10) next.set(b.cars[i], i)
    for (let i = 0; i < a.cars.length; i += 10) {
      const o = this.vehicle(a.cars[i])
      if (!o) continue
      const s = this.saved.vehicles.get(o)
      const j = next.get(a.cars[i])
      const X = a.cars,
        Y = j === undefined ? a.cars : b.cars,
        k = j === undefined ? i : j
      o.x = X[i + 1] + (Y[k + 1] - X[i + 1]) * u
      o.y = X[i + 2] + (Y[k + 2] - X[i + 2]) * u
      o.z = X[i + 3] + (Y[k + 3] - X[i + 3]) * u
      o.q.set(X[i + 4], X[i + 5], X[i + 6], X[i + 7]).slerp(q2.set(Y[k + 4], Y[k + 5], Y[k + 6], Y[k + 7]), u)
      o.yaw = X[i + 8]
      const flags = X[i + 9]
      o.crash = flags & 1 ? s.crash || 1 : 0
      o.hits = flags & 2 ? s.hits : null
      o.braking = !!(flags & 4)
      list.push(o)
    }
    this.cars = list
    // Objects off their home, by city index.
    const at = new Map()
    const later = new Map()
    for (let i = 0; i < b.props.length; i += 8) later.set(b.props[i], i)
    for (let i = 0; i < a.props.length; i += 8) {
      const j = later.get(a.props[i])
      const P = j === undefined ? a.props : b.props,
        k = j === undefined ? i : j
      const p = new V(a.props[i + 1], a.props[i + 2], a.props[i + 3]).lerp(new V(P[k + 1], P[k + 2], P[k + 3]), u)
      const q = new Q(a.props[i + 4], a.props[i + 5], a.props[i + 6], a.props[i + 7]).slerp(
        q2.set(P[k + 4], P[k + 5], P[k + 6], P[k + 7]),
        u
      )
      at.set(a.props[i], { p, q })
    }
    g.props.view = { t: a.t + (b.t - a.t) * u, at }
    const items = []
    a.itemRefs.forEach((it, i) => {
      if (it.mesh && !it.mesh.parent) return
      const k = i * 7,
        P = a.itemPose
      items.push({ it, p: new V(P[k], P[k + 1], P[k + 2]), q: new Q(P[k + 3], P[k + 4], P[k + 5], P[k + 6]) })
    })
    g.fx.view = { items, streams: a.streams }
  }
  available(name) {
    if (name === 'police') return this.cars?.some(o => o.type === 'police' && this.near(o, 160))
    if (name === 'dashcam') return this.cars?.some(o => o.type !== 'police' && this.near(o, 90))
    return true
  }
  near(o, d) {
    const p = this.player.pos
    return (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < d * d
  }
  closest(test) {
    let best = null,
      d = Infinity
    const p = this.player.pos
    for (const o of this.cars) {
      if (!test(o)) continue
      const e = (o.x - p.x) ** 2 + (o.z - p.z) ** 2
      if (e < d) {
        d = e
        best = o
      }
    }
    return best
  }
  aim(h) {
    const g = this.game,
      stage = g.stage,
      cam = stage.camera,
      P = this.player
    let name = this.camera
    if (!this.available(name)) name = 'chase'
    this.shown = name
    const canvas = stage.renderer.domElement
    canvas.classList.toggle('cctv', name === 'cctv')
    canvas.classList.toggle('dashcam', name === 'dashcam')
    let fov = 56
    const target = P.pos.clone().add(new V(0, 0.6, 0))
    if (name === 'chase') {
      stage.mode = 0
      stage.orbit = stage.pitch = 0
      stage.shake = 0
      stage.follow(P, h, false, this.snap)
      fov = cam.fov
    } else if (name === 'police' || name === 'dashcam') {
      const o =
        name === 'police'
          ? this.closest(v => v.type === 'police')
          : this.closest(v => v.type === 'taxi' && this.near(v, 90)) || this.closest(v => v.type !== 'police')
      this.subject = o
      const seat = new V(0, name === 'police' ? 1.95 : 1.42, name === 'police' ? 0.2 : -0.95).applyQuaternion(o.q)
      cam.position.set(o.x + seat.x, o.y + seat.y, o.z + seat.z)
      if (name === 'police') cam.lookAt(target)
      else {
        const ahead = new V(0, 1.1, -30).applyQuaternion(o.q)
        cam.lookAt(o.x + ahead.x, o.y + ahead.y, o.z + ahead.z)
      }
      fov = name === 'dashcam' ? 78 : 52
    } else if (name === 'cctv') {
      if (!this.fixed || this.snap) this.fixed = this.cctvPoint(P.pos)
      cam.position.copy(this.fixed.p)
      this.look = this.snap || !this.look ? target.clone() : this.look.lerp(target, 1 - Math.exp(-h * 3))
      cam.lookAt(this.look)
      fov = 44
    } else {
      const o = this.orbit
      cam.position.set(
        target.x + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist,
        target.y + Math.sin(o.pitch) * o.dist,
        target.z + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist
      )
      cam.lookAt(target)
      fov = 55
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    // Keep the shadow camera on the action.
    const sun = stage.sun,
      x = Math.floor(P.pos.x / 2) * 2,
      z = Math.floor(P.pos.z / 2) * 2
    sun.target.position.set(x, 0, z)
    if (!stage.dusk) sun.position.set(x - 22, 109, z + 93)
    else sun.position.set(x + 21, 45, z - 124)
    this.snap = false
  }
  // A fixed camera: the market poles when the action is there, otherwise a
  // pole on the nearest corner.
  cctvPoint(p) {
    let best = null,
      d = Infinity
    for (const c of MARKET.cctv) {
      const e = Math.hypot(c.x - p.x, c.z - p.z)
      if (e < d) {
        d = e
        best = c
      }
    }
    if (d < 75) return { p: new V(best.x, best.y, best.z), name: best.name }
    const cx = Math.round(p.x / 100) * 100,
      cz = Math.round(p.z / 100) * 100
    return { p: new V(cx + 10.5 * Math.sign(p.x - cx || 1), 7.5, cz + 10.5 * Math.sign(p.z - cz || 1)), name: 'Junction camera' }
  }
  frame(h) {
    const g = this.game
    const dt = this.playing ? h * this.speed : 0
    const before = this.time
    this.time = clamp(this.time + dt, this.t0, this.t1)
    if (this.time >= this.t1) this.playing = false
    const f = this.frameAt(this.time)
    this.apply(f)
    // Particles only while playing forward at speed, never while scrubbing.
    if (dt > 0 && this.time > before)
      for (const b of this.bursts)
        if (b.t > before && b.t <= this.time) this.emit(new V(b.x, b.y, b.z), b.type, b.count, b.power, b.color)
    this.aim(h)
    const focus = this.player.pos
    g.weather.replay(f.a.weather, f.b.weather, f.u)
    g.weather.show(dt, this.player, focus.y - g.car.s.com)
    g.crowd.rain = g.weather.now.rain
    g.props.update(focus, 0)
    g.traffic.render.draw(this.cars, focus, g.sim.time, this.player)
    g.crowd.draw(g.car)
    g.fx.update(dt, focus, g.city.near)
    g.stage.draw()
    this.sync()
  }
  key(code) {
    const frame = 1 / RATE
    switch (code) {
      case 'Space':
      case 'KeyK':
        if (!this.playing && this.time >= this.t1 - 1e-3) this.time = this.t0
        this.playing = !this.playing
        break
      case 'KeyA':
        this.playing = false
        this.time = clamp(this.time - frame, this.t0, this.t1)
        break
      case 'KeyD':
        this.playing = false
        this.time = clamp(this.time + frame, this.t0, this.t1)
        break
      case 'Digit1':
        this.speed = 0.25
        break
      case 'Digit2':
        this.speed = 0.5
        break
      case 'Digit3':
        this.speed = 1
        break
      case 'KeyC': {
        const list = CAMERAS.filter(n => this.available(n))
        this.camera = list[(list.indexOf(this.shown) + 1) % list.length]
        this.snap = true
        break
      }
      case 'KeyH':
        this.captions = !this.captions
        this.el.classList.toggle('clean', !this.captions)
        break
      case 'Escape':
      case 'KeyT':
      case 'KeyP':
        this.close()
        break
    }
    this.sync()
  }
  ui() {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="replay" hidden>
  <div class="tag"><b data-i18n="REPLAY"></b><span id="rpCam"></span><span id="rpTime"></span></div>
  <div class="bar">
   <div class="track"><input id="rpScrub" type="range" min="0" max="1000" value="0" aria-label="Replay position"><div class="marks"></div></div>
   <div class="row1">
    <button data-rp="back" title="Step back (←)">◀︎◀︎</button><button data-rp="play" id="rpPlay" title="Play / pause (Space)"></button><button data-rp="fwd" title="Step forward (→)">▶︎▶︎</button>
    <span class="speeds">${[0.25, 0.5, 1].map((s, i) => `<button data-rp-speed="${s}" title="${i + 1}">${String(s).replace('0.', language() === 'hu' ? '0,' : '0.')}×</button>`).join('')}</span>
    <span class="cams">${CAMERAS.map(n => `<button data-rp-cam="${n}"></button>`).join('')}</span>
    <button data-rp="captions" id="rpCaptions"></button>
    <button data-rp="exit" id="rpExit"></button>
   </div>
   <p id="rpHint"></p>
  </div>
 </div>`
    )
    this.el = $('#replay')
    const scrub = $('#rpScrub')
    scrub.oninput = () => {
      this.playing = false
      this.time = this.t0 + (scrub.value / 1000) * (this.t1 - this.t0)
      this.sync()
    }
    this.el.addEventListener('click', e => {
      const b = e.target.closest('button')
      if (!b) return
      const { rp, rpSpeed, rpCam } = b.dataset
      if (rpSpeed) this.speed = +rpSpeed
      if (rpCam && this.available(rpCam)) {
        this.camera = rpCam
        this.snap = true
      }
      if (rp === 'play') this.key('Space')
      if (rp === 'back') this.key('KeyA')
      if (rp === 'fwd') this.key('KeyD')
      if (rp === 'captions') this.key('KeyH')
      if (rp === 'exit') this.close()
      b.blur()
      this.sync()
    })
    // Free camera: drag to orbit, wheel to zoom.
    const canvas = this.game.stage.renderer.domElement
    let drag = null
    canvas.addEventListener('pointerdown', e => {
      if (this.active && this.shown === 'free') drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    })
    window.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId || !this.active) return
      this.orbit.yaw -= (e.clientX - drag.x) * 0.008
      this.orbit.pitch = clamp(this.orbit.pitch + (e.clientY - drag.y) * 0.006, 0.05, 1.45)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    })
    for (const type of ['pointerup', 'pointercancel'])
      window.addEventListener(type, e => {
        if (drag?.id === e.pointerId) drag = null
      })
    canvas.addEventListener(
      'wheel',
      e => {
        if (this.active && this.shown === 'free') this.orbit.dist = clamp(this.orbit.dist * Math.exp(e.deltaY * 0.001), 4, 60)
      },
      { passive: true }
    )
  }
  drawMarkers() {
    const box = this.el.querySelector('.marks'),
      span = this.t1 - this.t0 || 1
    box.innerHTML = Object.entries(this.marks)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(
        ([k, v]) =>
          `<i class="${k}" style="left:${((v - this.t0) / span) * 100}%" title="${t({ first: 'First hit', biggest: 'Biggest impact', end: 'End of the chain' }[k])}"></i>`
      )
      .join('')
  }
  sync() {
    if (!this.active) return
    const span = this.t1 - this.t0 || 1
    $('#rpScrub').value = String(Math.round(((this.time - this.t0) / span) * 1000))
    $('#rpPlay').textContent = this.playing ? '❚❚' : '▶︎'
    $('#rpTime').textContent = decimal(this.time - this.t0) + ' / ' + decimal(span) + ' s'
    const shown = this.shown || this.camera
    let label = t(cameraNames[shown])
    if (shown === 'cctv' && this.fixed) label += ' · ' + t(this.fixed.name)
    if ((shown === 'dashcam' || shown === 'police') && this.subject) label += ' · ' + t(vehicleLabels[this.subject.type] || this.subject.type) + ' ' + this.subject.id
    $('#rpCam').textContent = label
    for (const b of this.el.querySelectorAll('[data-rp-speed]')) b.classList.toggle('on', +b.dataset.rpSpeed === this.speed)
    for (const b of this.el.querySelectorAll('[data-rp-cam]')) {
      b.textContent = t(cameraNames[b.dataset.rpCam])
      b.classList.toggle('on', b.dataset.rpCam === shown)
      b.disabled = !this.available(b.dataset.rpCam)
    }
    this.el.querySelector('[data-i18n="REPLAY"]').textContent = t('REPLAY')
    $('#rpCaptions').textContent = t(this.captions ? 'Hide captions (H)' : 'Show captions (H)')
    $('#rpExit').textContent = t('Exit replay (T)') + ' ×'
    $('#rpHint').textContent = t('Space play/pause · ←/→ step · 1/2/3 speed · C camera · drag and wheel: free camera')
  }
}
function language() {
  return document.documentElement.lang
}
