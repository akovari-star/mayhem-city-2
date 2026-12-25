import { T, planeGeo } from './kit.js'
import { R, V, clamp, damp, mix } from './sim.js'
import {
  Fn,
  attribute,
  cameraPosition,
  float,
  floor,
  fract,
  mod,
  positionLocal,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'

// Rain comes and goes by itself; nobody can order it. Clouds gather first, then
// the first drops fall, the road gets darker and puddles grow. After the rain
// the road dries slowly. One wetness value drives grip, look and sound.
const DROPS = [500, 1100, 2000],
  between = (a, b) => a + Math.random() * (b - a)
const up = new V(0, 1, 0),
  from = new V()

export class Weather {
  constructor(stage, sim, notify = () => {}) {
    this.stage = stage
    this.sim = sim
    this.notify = notify
    this.clock = 0
    this.look = 0
    // What the player sees and feels now. A replay shows recorded values.
    this.now = { rain: 0, damp: 0, clouds: 0, shelter: 0 }
    this.begin()
    this.build(stage.scene)
  }
  begin() {
    // Tests need the same road every time.
    this.fixed = globalThis.fixedWeather || null
    const { now } = this,
      chance = this.fixed ? 1 : Math.random()
    this.phase = 'dry'
    this.left = between(45, 240)
    this.strength = between(0.5, 1)
    if (this.fixed === 'rain' || chance < 0.2) {
      this.phase = 'rain'
      this.left = between(40, 120)
      Object.assign(now, { rain: this.strength, damp: 0.8, clouds: 1 })
    } else if (chance < 0.35) {
      // It has just stopped raining.
      this.phase = 'clearing'
      this.left = between(5, 15)
      Object.assign(now, { damp: 0.9, clouds: 0.8 })
    }
  }
  advance() {
    if (this.phase === 'dry') {
      this.phase = 'gathering'
      this.left = between(12, 22)
    } else if (this.phase === 'gathering') {
      this.phase = 'rain'
      this.strength = between(0.45, 1)
      this.left = between(60, 170)
      this.notify('Rain. Braking takes longer now.')
    } else if (this.phase === 'rain') {
      this.phase = 'clearing'
      this.left = between(14, 26)
      this.notify('The rain has stopped. The road is still wet.')
    } else {
      this.phase = 'dry'
      this.left = between(100, 330)
    }
  }
  // Once per picture while the game runs.
  update(h, car, ground) {
    if (!this.fixed && (this.left -= h) < 0) this.advance()
    const { now } = this,
      raining = this.phase === 'rain'
    // Showers are never quite even.
    const wave = 0.85 + 0.15 * Math.sin(this.clock * 0.21) * Math.sin(this.clock * 0.077 + 1)
    now.rain = damp(now.rain, raining ? this.strength * wave : 0, raining ? 0.16 : 0.24, h)
    if (now.rain < 0.004 && !raining) now.rain = 0
    now.clouds = damp(now.clouds, this.phase === 'dry' ? 0 : 1, 0.13, h)
    now.damp = clamp(now.damp + (now.rain > 0.05 ? (h * now.rain) / 28 : -h / 110), 0, 1)
    // A roof, a bridge or a tunnel keeps the car and the road below it dry.
    if ((this.look -= h) < 0) {
      this.look = 0.12
      this.covered = !!this.sim.world.castRay(
        new R.Ray(from.copy(car.pos).addScaledVector(up, 1.4), up),
        45,
        true,
        R.QueryFilterFlags.ONLY_FIXED
      )
    }
    now.shelter = damp(now.shelter, this.covered ? 1 : 0, 7, h)
    this.show(h, car, ground)
  }
  // How wet the road is under the player's wheels.
  underfoot() {
    return this.now.damp * (1 - this.now.shelter) * (this.sim.baby ? 0.4 : 1)
  }
  record() {
    const { rain, damp, clouds, shelter } = this.now
    return [rain, damp, clouds, shelter]
  }
  // Between two recorded moments.
  replay(a, b, u) {
    const at = i => mix(a[i], b[i], u)
    this.now = { rain: at(0), damp: at(1), clouds: at(2), shelter: at(3) }
  }
  show(h, car, ground) {
    const { now, stage } = this
    this.clock += h
    stage.weather(now)
    const falling = now.rain * (1 - now.shelter)
    this.streaks.visible = this.rings.visible = falling > 0.01
    if (!this.streaks.visible) return
    this.time.value = this.clock
    this.level.value = ground + 0.022
    this.force.value = falling
    this.tint.value.setHex(stage.dusk ? 0x9c9ec4 : 0xd3dfe8)
    // Drops lean with the wind, and towards a fast car.
    this.fall.value.set(2.2 - car.vel.x * 0.42, -19, 0.8 - car.vel.z * 0.42)
    this.streaks.geometry.instanceCount = Math.ceil(DROPS[stage.quality] * Math.min(1, now.rain * 1.1))
    this.rings.geometry.instanceCount = Math.ceil((DROPS[stage.quality] / 4) * now.rain)
  }
  // The graphics card moves the drops. Each has a fixed place in a box that
  // travels with the lens, so driving through them looks right.
  build(scene) {
    this.time = uniform(0)
    this.level = uniform(0)
    this.force = uniform(0)
    this.tint = uniform(new T.Color())
    this.fall = uniform(new V(0, -19, 0))
    const seed = attribute('drop', 'vec4')
    const make = (count, position, opacity) => {
      const g = new T.InstancedBufferGeometry()
      g.setIndex(planeGeo.index)
      g.instanceCount = 0
      for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, planeGeo.attributes[name])
      const seeds = Float32Array.from({ length: count * 4 }, () => Math.random())
      g.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4))
      const m = new T.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        fog: false,
      })
      m.positionNode = position
      m.colorNode = this.tint
      m.opacityNode = opacity
      const mesh = new T.Mesh(g, m)
      mesh.frustumCulled = mesh.visible = false
      scene.add(mesh)
      return mesh
    }
    const box = vec3(25, 16, 25)
    this.streaks = make(
      DROPS[2],
      Fn(() => {
        const travel = vec3(
          this.time.mul(2.2),
          this.time.mul(seed.w.mul(5).add(17)).negate(),
          this.time.mul(0.8)
        )
        const away = mod(seed.xyz.mul(box).add(travel).sub(cameraPosition), box).sub(box.mul(0.5))
        const along = this.fall.normalize(),
          across = along.cross(away).normalize()
        // As thin on the screen from near as from afar, or one drop in front of
        // the lens would cross the whole picture.
        const wide = away.length().mul(0.0017).add(0.0015),
          long = seed.w.mul(0.4).add(0.5)
        return cameraPosition
          .add(away)
          .add(across.mul(positionLocal.x).mul(wide))
          .add(along.mul(positionLocal.y).mul(long))
      })(),
      this.force.mul(0.5).mul(uv().y.mul(uv().y.oneMinus()).mul(4))
    )
    const beat = this.time.mul(3.1).add(seed.w.mul(7)),
      age = fract(beat)
    const spread = float(26)
    this.rings = make(
      DROPS[2] / 4,
      Fn(() => {
        const jump = floor(beat).mul(vec2(0.754877, 0.56984))
        const spot = fract(seed.xy.add(jump)).mul(spread)
        const away = mod(spot.sub(cameraPosition.xz), spread).sub(spread.mul(0.5))
        const at = cameraPosition.xz.add(away),
          size = age.mul(0.3).add(0.05)
        return vec3(at.x.add(positionLocal.x.mul(size)), this.level, at.y.add(positionLocal.y.mul(size)))
      })(),
      Fn(() => {
        const d = uv().sub(0.5).length().mul(2)
        return smoothstep(0.55, 0.85, d)
          .mul(smoothstep(0.88, 1, d).oneMinus())
          .mul(age.oneMinus())
          .mul(this.force)
          .mul(0.6)
      })()
    )
  }
}
