import { Batch, PI, half, quat, group, geometry } from './kit.js'
import { V, upYaw } from './sim.js'
import { signUV } from './surfaces.js'
import { roadsX, roadsZ, roadWidth, ramps, bridge, lane } from './map.js'
import { streets, laneExits, turnSide } from './streets.js'
const cream = 0xfff4da,
  grey = 0x9b9d9f,
  tar = 0x404550,
  yellow = 0xffb914
const line = 0xf8f3df
const arrowhead = geometry([-0.5, 0, 0, 0.5, 0, 0, 0, 0, -1], [0, 1, 2])

// Draw in the driver's frame. The junction is at the origin and local -Z
// points ahead, so the same shapes work on all four approaches.
export function paintLaneArrows(marks, edge) {
  if (edge.lanes < 2) return
  const vertical = !(edge.d % 2)
  const { x, z } = edge.to
  marks.frame(x, 0, z, edge.d * half)
  const centre = roadWidth(vertical ? z : x, !vertical) * 0.5 + 11.4
  for (const outer of [false, true]) {
    const u = lane(edge.road, vertical, outer)
    const options = laneExits(edge, outer)
    const forward = options.some(e => e.d === edge.d)
    const stem = centre - (forward ? 0.67 : 0.91)
    const tail = centre + 2.24
    marks.floor(line, u, 0.008, (stem + tail) / 2, 0.28, tail - stem)
    for (const e of options) {
      const side = turnSide(edge.d, e.d)
      if (!side) {
        marks.put(arrowhead, line, u, 0.008, stem, 1.46, 1, 1.78)
      } else {
        const branch = forward ? centre + 0.64 : stem + 0.17
        marks.floor(line, u + side * 0.39, 0.008, branch, 0.78, 0.34)
        marks.put(arrowhead, line, u + side * 0.78, 0.008, branch, 2.14, 1, 0.93, -side * half)
      }
    }
  }
  marks.frame()
}

export class Terrain {
  constructor(sim, stage) {
    this.sim = sim
    this.stage = stage
    this.art = stage.art
    this.root = group(stage.scene)
    const base = new Batch(),
      pave = new Batch(),
      road = new Batch(),
      marks = new Batch(),
      sign = new Batch(),
      water = new Batch()
    const slab = (x0, x1, z0, z1) => {
      const w = x1 - x0,
        d = z1 - z0,
        x = x0 + w / 2,
        z = z0 + d / 2
      sim.box(x, -2, z, w, 4, d)
      road.floor(0xffffff, x, 0, z, w, d, 0, [x0 / 13, -z1 / 13, w / 13, d / 13])
      base.box(grey, x, -1.7, z, w, 3.32, d)
    }
    slab(-526, -184, -726, 726)
    slab(-116, 319, -726, 726)
    slab(-184, -116, -726, 16)
    slab(-184, -116, 84, 726)
    slab(381, 526, -726, 726)
    water.floor(0xffffff, 0, -1.14, 0, 3200, 3200, 0, [0, 0, 190, 190])
    for (let z of roadsZ) {
      if (!bridge(z)) continue
      const D = roadWidth(z, false) + 5.6
      road.floor(0xffffff, 350, 0, z, 62, D, 0, [0, 0, 62 / 13, D / 13])
      sim.box(350, -0.42, z, 62, 0.84, D)
      base.box(grey, 350, -0.53, z, 62, 0.78, D)
      for (let a of [-1, 1]) {
        const Z = z + a * (D / 2 - 0.2)
        sim.box(350, 0.52, Z, 62, 1.04, 0.23)
        base.box(0x9f4b35, 350, 1.03, Z, 62, 0.13, 0.18)
        base.box(grey, 350, 0.19, Z, 62, 0.38, 0.28)
        for (let i = 0; i < 32; i++) base.box(0x9f4b35, 319 + i * 2, 0.68, Z, 0.1, 0.79, 0.11)
        for (let x of [329, 371]) {
          base.box(0xaf5033, x, 7, Z, 0.58, 14, 0.62)
          base.box(cream, x, 13.4, Z, 0.69, 0.36, 0.71)
          base.box(0xbb573c, x, 11.9, z, 0.54, 0.42, D)
          for (let k = 0; k < 8; k++) {
            let f = k / 8,
              t = (k + 1) / 8
            let p = u => new V(x + (x < 350 ? 1 : -1) * 21 * u, 4 + 9 * (1 - u) ** 2, Z)
            base.bar(tar, p(f), p(t), 0.077)
            base.bar(tar, p(t), new V(p(t).x, 1, Z), 0.036, 4)
          }
        }
      }
    }
    // Kerbs and promenades. Pavement edge and vehicle suspension share the same height.
    for (let x of roadsX.slice(0, -1))
      for (let z of roadsZ.slice(0, -1)) {
        const x0 = x + roadWidth(x, true) / 2,
          x1 = x + 100 - roadWidth(x + 100, true) / 2
        const z0 = z + roadWidth(z, false) / 2,
          z1 = z + 100 - roadWidth(z + 100, false) / 2
        const walk = (l, r, b, t) => {
          const w = r - l,
            d = t - b,
            cx = l + w / 2,
            cz = b + d / 2
          sim.box(cx, 0.035, cz, w, 0.14, d)
          pave.floor(0xffffff, cx, 0.109, cz, w, d, 0, [0, 0, w / 6, d / 6])
          base.box(0xc3bba9, cx, 0.047, cz, w + 0.012, 0.112, d + 0.012)
          for (let a of [-1, 1]) {
            base.box(0xd6cbb9, cx + a * (w * 0.5 - 0.087), 0.064, cz, 0.174, 0.103, d)
            base.box(0xd6cbb9, cx, 0.064, cz + a * (d * 0.5 - 0.087), w, 0.103, 0.174)
          }
        }
        if (x === 300) {
          walk(x0, 319, z0, z1)
          walk(381, x1, z0, z1)
        } else if (x === -200 && z === 0) {
          walk(x0, -184, z0, z1)
          walk(-116, x1, z0, z1)
          walk(-184, -116, z0, 16)
          walk(-184, -116, 84, z1)
        } else walk(x0, x1, z0, z1)
      }
    for (const a of [-1, 1]) {
      pave.floor(0xffffff, a * 518.25, 0.04, 0, 15.5, 1452, 0, [0, 0, 2.6, 242])
      pave.floor(0xffffff, -103.5, 0.04, a * 717.4, 845, 17.2, 0, [0, 0, 141, 3])
      pave.floor(0xffffff, 453.5, 0.04, a * 717.4, 145, 17.2, 0, [0, 0, 24, 3])
      for (let x of [a * 525, 350 + a * 31]) {
        for (let z = -700; z <= 700; z += 100) {
          if (z === 700) continue
          const w = 77
          base.box(grey, x, 0.17, z + 50, 0.3, 0.34, w)
          base.box(tar, x, 0.82, z + 50, 0.12, 0.1, w)
          for (let i = 0; i < 16; i++) base.box(tar, x, 0.54, z + 12.5 + i * 5, 0.08, 0.54, 0.08)
          sim.box(x, 0.43, z + 50, 0.25, 0.86, w)
        }
      }
    }
    for (let vertical of [true, false]) {
      const arr = vertical ? roadsX : roadsZ,
        other = vertical ? roadsZ : roadsX
      for (let v of arr)
        for (let start of other.slice(0, -1)) {
          if (!vertical && start === 300 && !bridge(v)) continue
          marks.frame(vertical ? v : start + 50, 0, vertical ? start + 50 : v, vertical ? 0 : half)
          const w = roadWidth(v, vertical),
            b = -50 + roadWidth(start, !vertical) * 0.5,
            e = 50 - roadWidth(start + 100, !vertical) * 0.5
          let l = e - b
          // Cast iron access covers, reflectors and slotted kerb drains.
          for (let side of [-1, 1]) {
            const u = side * (w * 0.5 - 0.19)
            marks.floor(0x343b42, u, 0.012, side * 24, 0.34, 1.16)
            for (let i = -4; i <= 4; i++) marks.floor(0x777d7d, u, 0.016, side * 24 + i * 0.116, 0.295, 0.052)
            for (let t = -28; t <= 28; t += 14)
              marks.box(0xffcd39, side * 0.14, 0.021, t, 0.105, 0.032, 0.119)
          }
          const cover = vertical ? -w * 0.344 : w * 0.344
          marks.tube(0x343741, cover, 0.004, 3, 0.41, 0.013, undefined, 18)
          marks.tube(0x5b5e60, cover, 0.011, 3, 0.357, 0.014, undefined, 18)
          for (let t = -3; t <= 3; t++)
            marks.floor(0x252838, cover + t * 0.083, 0.022, 3, 0.042, 0.56 - Math.abs(t) * 0.052)
          for (let a of [-1, 1]) {
            marks.floor(yellow, a * 0.151, 0.006, (e + b) / 2, 0.135, l - 8)
            marks.floor(line, a * (w * 0.5 - 0.416), 0.005, (e + b) / 2, 0.108, l - 2)
            if (w > 14) {
              for (let j = b + 7; j < e - 4; j += 8.7) marks.floor(line, a * w * 0.25, 0.007, j, 0.161, 3.62)
            }
            let end = a === 1 ? b : e
            marks.floor(line, a * w * 0.25, 0.008, end + a * 4.05, w * 0.48, 0.364)
            for (let i = -w / 2 + 0.73; i < w / 2 - 0.3; i += 1.02)
              marks.floor(0xe4ddca, i, 0.007, end + a * 1.72, 0.534, 2.85)
          }
        }
    }
    for (const edge of streets) paintLaneArrows(marks, edge)
    this.garage(base, pave, marks, sign)
    this.highway(base, road, marks, sign)
    for (const ramp of ramps) this.ramp(base, ramp)
    base.frame()
    stage.road = road.build(this.root, stage.art.road, false)
    pave.build(this.root, stage.art.pave, false)
    marks.build(this.root, stage.art.decal, false)
    base.build(this.root, stage.art.basic, true)
    sign.build(this.root, stage.art.signs, false)
    water.build(this.root, stage.art.water, false, false)
  }
  // A stunt ramp, in straight pieces from its foot to the lip.
  ramp(
    b,
    {
      x,
      z,
      yaw,
      width: w = 4.32,
      profile = [
        [0, 0],
        [9.6, 2.19],
      ],
    }
  ) {
    const q = upYaw(yaw),
      l = profile.at(-1)[0],
      wide = w > 6
    b.frame(x, 0, z, yaw)
    for (let i = 1; i < profile.length; i++) {
      const [s0, h0] = profile[i - 1],
        [s1, h1, depth = 0.34] = profile[i]
      const angle = Math.atan((h1 - h0) / (s1 - s0)),
        len = Math.hypot(s1 - s0, h1 - h0),
        turn = quat(angle)
      const y = (h0 + h1) / 2,
        along = l / 2 - (s0 + s1) / 2
      const below = d => new V(0, -d / 2, 0).applyQuaternion(turn).add(new V(0, y, along))
      const mid = below(depth)
        .applyQuaternion(q)
        .add(new V(x, 0, z))
      this.sim.box(mid.x, mid.y, mid.z, w, depth, len, q.clone().multiply(turn))
      const deck = below(0.34)
      b.box(0x343b47, 0, deck.y, deck.z, w, 0.34, len, turn)
      if (depth > 0.34) {
        const base = below(depth + 0.03)
        b.box(grey, 0, base.y, base.z, w - 0.16, depth - 0.03, len, turn)
      }
      for (const a of [-1, 1]) b.box(0xf19a18, a * (w / 2 - 0.08), y + 0.02, along, 0.148, 0.154, len, turn)
      const height = s => h0 + ((s - s0) * (h1 - h0)) / (s1 - s0)
      const flat = turn.clone().multiply(quat(-half))
      for (let s = s1 - (wide ? 1.2 : 0.3); s > s0; s -= 2.4) {
        const h = height(s)
        for (const a of [-1, 1]) {
          if (!wide) b.box(tar, a * 1.94, h / 2, l / 2 - s, 0.18, h, 0.18)
          for (const lane of wide ? [-w / 4, w / 4] : [0])
            b.plane(
              yellow,
              lane + a * 0.8,
              h + 0.033,
              l / 2 - s + 0.03,
              0.384,
              2.2,
              flat.clone().multiply(quat(0, 0, -a * 0.93))
            )
        }
      }
      // Beyond the quay the deck stands on piles.
      if (wide && i === profile.length - 1) {
        for (const s of [s0 + 4, s0 + 11.6]) {
          const top = height(s) - 0.3
          b.box(tar, 0, top - 0.2, l / 2 - s, w - 0.5, 0.4, 0.5)
          for (const a of [-1, 0, 1])
            b.tube(0x8e8d89, a * (w / 2 - 0.9), (top - 3) / 2, l / 2 - s, 0.3, top + 3)
        }
        for (const a of [-1, 1]) b.box(tar, a * (w / 2 - 0.5), y - 0.5, along, 0.3, 0.4, len, turn)
      }
    }
    b.frame()
  }
  garage(b, p, m, s) {
    const sim = this.sim,
      concrete = 0x9e9d99
    const solid = (x, y, z, w, h, d, c = concrete, q) => {
      b.box(c, x, y, z, w, h, d, q)
      sim.box(x, y, z, w, h, d, q)
    }
    // A cut in each slab leaves clear space for the next ramp.
    solid(-150, -4.41, 50, 68, 0.42, 68)
    for (let z of [16.13, 83.87]) solid(-150, -2.14, z, 68, 4.27, 0.26)
    for (let x of [-183.87, -116.13]) solid(x, -2.14, 50, 0.26, 4.27, 68)
    for (let i = 0; i < 3; i++) {
      let y = i * 4 + 0.106,
        z = [68, 32, 55][i]
      const left = i % 2 === 0
      let x = i === 0 ? -170 : i === 1 ? -147 : -153
      solid(-150, y - 0.2, (16 + z - 4) / 2, 68, 0.4, z - 20)
      solid(-150, y - 0.2, (84 + z + 4) / 2, 68, 0.4, 80 - z)
      const west = x - 14 + 184,
        east = -116 - x - 14
      if (west > 0) solid(-184 + west / 2, y - 0.2, z, west, 0.4, 8)
      if (east > 0) solid(-116 - east / 2, y - 0.2, z, east, 0.4, 8)
      const a = Math.atan(4 / 28) * (left ? -1 : 1)
      solid(x, y - 2.21, z, Math.hypot(28, 4), 0.37, 7.99, 0x64666a, quat(0, 0, a))
      for (let k of [-1, 1]) solid(x, y - 1.8, z + k * 3.94, 28.28, 0.45, 0.17, yellow, quat(0, 0, a))
      if (i > 0)
        for (let a of [-1, 1]) {
          solid(-150, y + 0.44, 50 + a * 33.8, 68, 0.88, 0.25)
          solid(-150 + a * 33.8, y + 0.44, 50, 0.25, 0.88, 68)
        }
    }
    for (let x = -181; x <= -119; x += 10)
      for (let z of [18, 42, 61, 81]) {
        solid(x, 2, z, 0.68, 12.3, 0.68)
        for (let k = 0; k < 3; k++) b.box(k === 1 ? 0x36b0d1 : yellow, x, k * 4 - 3, z, 0.72, 0.48, 0.72)
      }
    for (let y of [-4.18, 0.13, 4.13, 8.13]) {
      m.frame()
      for (let z of [22, 76]) for (let x = -181; x < -118; x += 3.3) m.floor(cream, x, y, z, 0.114, 6)
    }
    s.plane(0xffffff, -184.11, 4, 50, 10, 2, -half, signUV(10))
    s.plane(0xffffff, -184.11, 3.5, 68, 3, 3, -half, signUV(28))
  }
  highway(b, r, m, s) {
    const sim = this.sim
    for (let j = -4; j <= 2; j++) {
      const ramp = j === -4 || j === 2,
        x = j * 100 + 50,
        z = -300,
        a = ramp ? Math.atan(0.069) * Math.sign(-x) : 0
      const len = 100 / Math.cos(a),
        y = ramp ? 3.45 : 6.9
      const q = quat(0, 0, a)
      sim.box(x, y - 0.31, z, len, 0.62, 8.98, q)
      b.box(grey, x, y - 0.332, z, len, 0.62, 8.98, q)
      r.plane(0xffffff, x, y, z, len, 9, quat(0, 0, a).multiply(quat(-half)), [0, 0, 8, 1])
      b.box(yellow, x, y + 0.015, z, len, 0.014, 0.134, q)
      for (let d of [-1, 1]) {
        b.box(grey, x, y + 0.33, z + d * 4.44, len, 0.7, 0.21, q)
        sim.box(x, y + 0.33, z + d * 4.44, len, 0.7, 0.21, q)
      }
      if (!ramp)
        for (let t of [-1, 1]) {
          b.box(grey, x + t * 25, 3.2, z, 1.26, 6.41, 1.53)
          sim.box(x + t * 25, 3.2, z, 1.26, 6.41, 1.53)
          b.box(grey, x + t * 25, 5.78, z, 1.52, 1, 6.5)
        }
    }
    for (let a of [-1, 1]) {
      b.box(0x7d7e82, 100 + a * 5.7, 2.75, -450, 1, 5.5, 84)
      sim.box(100 + a * 5.7, 2.75, -450, 1, 5.5, 84)
      b.box(yellow, 100 + a * 5.19, 1.04, -450, 0.04, 0.235, 84)
      for (let z = -490; z < -410; z += 6) {
        b.box(0x373947, 100 + a * 5, 2.71, z, 0.4, 5.42, 0.24)
        b.box(0xfff4ba, 100 + a * 3.65, 5.08, z, 1.9, 0.212, 0.31)
      }
    }
    b.box(0x8e8d89, 100, 5.58, -450, 13, 0.83, 84)
    sim.box(100, 5.58, -450, 13, 0.83, 84)
    s.plane(0xffffff, 100, 6.77, -492.06, 9.12, 2.25, PI, signUV(22))
    s.plane(0xffffff, 100, 6.77, -407.94, 9.12, 2.25, 0, signUV(23))
  }
}
