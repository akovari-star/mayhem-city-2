import { T, Batch, Pool, flat, quat, horiz } from './kit.js'
import { streets, dx, dz } from './streets.js'
import { lane, ramps, curvePoint } from './map.js'
import { clamp } from './sim.js'

function smilingStar() {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.39 : 0.71
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
  }
  shape.closePath()
  const gem = new T.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelThickness: 0.085,
    bevelSize: 0.07,
    bevelSegments: 4,
  })
  const face = new Batch()
  const dark = 0x422335
  face.put(gem, 0xf7850e, 0, 0, -0.06)
  face.put(gem, 0xffdb31, 0, 0, 0.015, 0.9, 0.9, 0.94)
  for (const s of [-1, 1]) {
    face.ball(dark, 0.16 * s, 0.04, 0.215, 0.047, 0.079, 0.025)
    face.ball(0xffffff, 0.16 * s - 0.007, 0.072, 0.239, 0.015)
    face.ball(0xff6d46, 0.25 * s, -0.054, 0.21, 0.062, 0.035, 0.016)
  }
  face.put(
    new T.TorusGeometry(0.083, 0.017, 6, 14, Math.PI),
    dark,
    0,
    -0.064,
    0.218,
    1,
    1,
    1,
    quat(0, 0, Math.PI)
  )
  return face.geo()
}
function placeStars() {
  const points = []
  for (const edge of streets) {
    const { d, from, road, coast, fly, size } = edge
    if (coast) {
      for (let i = 4; i < 248; i += 8) points.push(curvePoint(i, 2.4 * coast))
      continue
    }
    const offset = lane(road, !(d % 2))
    for (let distance = 26; distance < size; distance += 50) {
      const x = from.x + dx[d] * distance - dz[d] * offset
      const z = from.z + dz[d] * distance + dx[d] * offset
      if (ramps.some(r => Math.hypot(x - r.x, z - r.z) < 9)) continue
      const y = fly ? clamp(Math.min(x + 400, 300 - x) * 0.069, 0, 6.9) : 0
      points.push({ x, y, z })
    }
  }
  return points
}

// The same few instanced meshes serve all districts. Keep a small local list
// for the 100 Hz collection checks, including after fast travel.
export class StarTrail {
  constructor(stage) {
    this.points = placeStars()
    this.local = []
    this.total = 0
    this.stage = stage
    const colors = flat(0xffffff, { vertexColors: true })
    this.gems = new Pool(stage.scene, smilingStar(), colors, 96, false, false)
    this.rings = new Pool(stage.scene, new T.RingGeometry(0.83, 0.91, 36), flat(0xffda49), 96, false, false)
    this.sparks = new Pool(stage.scene, new T.OctahedronGeometry(), flat(0xffffff), 400, false, false)
    this.pools = [this.gems, this.rings, this.sparks]
    this.bursts = []
  }
  hide() {
    for (const pool of this.pools) {
      pool.clear()
      pool.flush()
    }
    this.bursts = []
  }
  step(car, time, notify) {
    const { x, y, z } = car.pos
    if (!this.center || Math.abs(this.center.x - x) > 15 || Math.abs(this.center.z - z) > 15) {
      this.center = { x, z }
      this.local = this.points.filter(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 154 ** 2)
    }
    for (const p of this.local) {
      const dist = (x - p.x) ** 2 + (z - p.z) ** 2
      if (p.ready) {
        if (time >= p.ready && dist > 20 ** 2) p.ready = 0
        continue
      }
      if (dist > 3.1 ** 2 || Math.abs(y - p.y - 0.9) > 2.1) continue
      p.ready = time + 35
      this.bursts.push({ ...p, time })
      notify(++this.total)
    }
  }
  draw(car, time) {
    for (const pool of this.pools) pool.clear()
    const cam = this.stage.camera.position
    for (const p of this.local) {
      if (p.ready) continue
      const { x, y, z } = p
      const d = Math.hypot(x - car.pos.x, z - car.pos.z)
      if (d > 126 || Math.hypot(cam.x - x, cam.z - z) < 3.6) continue
      const f = time * 2.7 + x + z,
        height = y + 1.55 + 0.13 * Math.sin(f)
      const scale = clamp((126 - d) / 16, 0, 1) * clamp(1 + d * 0.008, 1, 1.5)
      const yaw = Math.atan2(cam.x - x, cam.z - z)
      this.gems.push(x, height, z, quat(-0.09, yaw + Math.sin(f * 0.51) * 0.37, Math.sin(f) * 0.1), scale)
      if (d >= 52) continue
      this.rings.push(x, y + 0.054, z, horiz, 1 + 0.09 * Math.sin(f))
      for (const s of [-1, 1]) {
        const a = yaw + f * 0.65
        this.sparks.push(
          x + s * 0.97 * Math.cos(a),
          height + s * 0.53 * Math.sin(f),
          z - s * 0.97 * Math.sin(a),
          null,
          0.056,
          0.15,
          0.056,
          0xffef99
        )
      }
    }
    this.bursts = this.bursts.filter(p => {
      const u = (time - p.time) / 0.82
      if (u >= 1) return false
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          r = 0.56 + u * 2.1,
          size = 0.14 * (1 - u)
        this.sparks.push(
          p.x + Math.cos(a) * r,
          p.y + 1.42 + u * (5 + (i % 4)) - 4 * u * u,
          p.z + Math.sin(a) * r,
          quat(u * 7, a),
          size,
          size * 1.65,
          size,
          [0xffd433, 0x6affdf, 0xff9191, 0xffffdd][i % 4]
        )
      }
      return true
    })
    for (const pool of this.pools) pool.flush()
  }
}
