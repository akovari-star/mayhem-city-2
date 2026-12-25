import { T, Batch, PI, half, quat, group, geometry } from './kit.js'
import { V, TAU, Y, R, random } from './sim.js'
import { causeway, curvePoint, ramps } from './map.js'
import { signUV } from './surfaces.js'
const white = 0xf5ebd7,
  grey = 0x9ca6a8,
  ink = 0x243143,
  red = 0xdb3e31,
  gold = 0xffbc22
export class Coast {
  constructor(stage, sim) {
    const A = stage.art
    this.root = group(stage.scene)
    const b = new Batch(),
      mark = new Batch(),
      road = new Batch(),
      sign = new Batch()
    const p = [],
      uv = [],
      idx = [],
      r = random(561)
    for (let i = 0; i < causeway.length; i++) {
      const C = causeway[i],
        { yaw } = curvePoint(i)
      const left = curvePoint(i, -8),
        right = curvePoint(i, 8)
      p.push(left.x, C.y, left.z, right.x, C.y, right.z)
      uv.push(0, 0.5 * i, 1.2, 0.5 * i)
      if (!i) continue
      const prev = causeway[i - 1],
        len = prev.distanceTo(C)
      const k = i * 2
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k)
      const mid = C.clone().lerp(prev, 0.5),
        a = Math.atan2(prev.x - C.x, prev.z - C.z),
        tilt = Math.asin((C.y - prev.y) / len)
      const q = quat(tilt, a),
        X = new V(1, 0, 0).applyQuaternion(q)
      const center = mid.clone().addScaledVector(Y, -0.69)
      b.box(grey, center.x, center.y, center.z, 15.92, 1.28, len + 0.5, q)
      for (let dir of [-1, 1]) {
        let rail = mid.clone().addScaledVector(X, dir * 7.82)
        b.box(grey, rail.x, rail.y + 0.21, rail.z, 0.31, 0.48, len + 0.41, q)
        b.box(ink, rail.x, rail.y + 0.81, rail.z, 0.14, 0.132, len + 0.47, q)
        b.box(grey, rail.x, rail.y + 0.61, rail.z, 0.095, 0.46, 0.115, q)
        sim.box(rail.x, rail.y + 0.407, rail.z, 0.3, 0.846, len + 0.52, q)
        b.box(0xffbb21, rail.x, rail.y + 0.885, rail.z, 0.162, 0.061, 0.282, q)
        const line = (u, width, colour, L) => {
          const pt = mid.clone().addScaledVector(X, u)
          mark.box(colour, pt.x, pt.y + 0.014, pt.z, width, 0.016, L, q)
        }
        line(dir * 0.117, 0.122, 0xffbb24, len + 0.02)
        line(dir * 7.1, 0.177, white, len + 0.32)
        if (i % 2 === 0) line(dir * 3.67, 0.147, white, len * 0.69)
        if (i % 6 === 0) {
          b.tube(ink, rail.x, rail.y + 4.49, rail.z, 0.092, 8.94)
          const end = rail
            .clone()
            .addScaledVector(X, -dir * 2.7)
            .addScaledVector(Y, 9.7)
          b.bar(ink, rail.clone().addScaledVector(Y, 8.675), end, 0.085)
          b.box(white, end.x, end.y, end.z, 1.36, 0.18, 0.54, q)
        }
      }
      if (i % 7 === 0) {
        b.tube(grey, C.x, (C.y - 2.8) / 2, C.z, 1.67, C.y + 2.6, undefined, 12)
        b.box(grey, C.x, C.y - 1.6, C.z, 11, 1.49, 3, q)
      }
      if (i === 46 || i === 167) {
        for (let d of [-1, 1]) {
          const tower = C.clone().addScaledVector(X, d * 8.55)
          b.box(red, tower.x, tower.y + 15, tower.z, 1.31, 34, 2.4, q)
          b.box(white, tower.x, tower.y + 31, tower.z, 1.39, 0.7, 2.44, q)
          for (let m of [-1, 1])
            for (let n = 1; n < 9; n++) {
              const target = curvePoint(i + m * n, d * 7.88)
              b.bar(
                white,
                tower.clone().addScaledVector(Y, 31 - n * 0.81),
                new V(target.x, target.y + 0.66, target.z),
                0.089,
                7
              )
            }
        }
        b.box(red, C.x, C.y + 26, C.z, 17.4, 1.34, 2, q)
        b.box(red, C.x, C.y + 15, C.z, 17.4, 1.12, 2, q)
        sign.plane(
          white,
          C.x + Math.sin(yaw) * 1.09,
          C.y + 13.71,
          C.z + Math.cos(yaw) * 1.09,
          9.11,
          2.33,
          yaw,
          signUV(23)
        )
      }
    }
    const geo = geometry(p, idx, uv)
    road.put(geo, white)
    sim.add(R.ColliderDesc.trimesh(new Float32Array(p), new Uint32Array(idx)))
    b.build(this.root, A.basic, true)
    road.build(this.root, A.road, false)
    mark.build(this.root, A.decal, false)
    sign.build(this.root, A.signs, false)
    this.pier(stage, sim, r)
  }
  pier(stage, sim, r) {
    const A = stage.art,
      b = new Batch(),
      s = new Batch()
    const bulbs = new Batch()
    for (const x of [529, 544, 559, 574, 589]) {
      // Festoon ropes span the boardwalk, with alternating bulbs and pennants.
      for (const z of [-11.57, 11.57]) {
        b.tube(ink, x, 3.54, z, 0.088, 7.08)
        b.ball(gold, x, 7.11, z, 0.13, 0.147, 0.13)
      }
      const point = u => new V(x, 7.04 - 1.81 * Math.sin(u * PI), -11.57 + u * 23.14)
      for (let k = 0; k < 32; k++) {
        const p = point(k / 32)
        b.bar(ink, p, point((k + 1) / 32), 0.024, 4)
        if (k % 2 === 0)
          bulbs.ball(k % 4 ? 0xffdda8 : 0xff8552, p.x, p.y - 0.097, p.z, 0.103, 0.154, 0.103, undefined, 6)
        else {
          const a = point((k - 0.35) / 32),
            c = point((k + 0.35) / 32)
          b.quad(
            [0xffc122, 0x04a69a, 0xff653b][k % 3],
            a.toArray(),
            c.toArray(),
            [x - 0.08, p.y - 0.66, p.z + 0.011],
            [x - 0.08, p.y - 0.66, p.z - 0.011]
          )
        }
      }
    }
    b.box(0x9e7756, 568, -0.386, 0, 84, 0.81, 26)
    sim.box(568, -0.386, 0, 84, 0.81, 26)
    for (let i = 0; i < 148; i++) {
      const x = 526.29 + i * 0.565
      b.box(
        [0xb99171, 0xbc8e67, 0xb8855c, 0xcc9c73, 0xbd8966][((i * 131) % 13) % 5],
        x,
        0.024,
        0,
        0.546,
        0.016,
        25.89
      )
      if (i % 4 === 0) for (let a of [-1, 1]) b.box(ink, x, 0.033, 11.76 * a, 0.027, 0.014, 0.027)
    }
    for (let a of [-1, 1]) {
      b.box(white, 568, 0.742, a * 12.67, 84, 0.102, 0.127)
      b.box(grey, 568, 0.182, a * 12.67, 84, 0.312, 0.237)
      sim.box(568, 0.42, a * 12.67, 84, 0.819, 0.25)
      for (let k = 0; k < 37; k++) b.box(white, 527 + k * 2.261, 0.431, a * 12.67, 0.086, 0.73, 0.081)
      for (let x of [532, 546, 560, 574]) {
        const z = a * 9.271
        const id = (x - 532) / 14
        const hue = [0x239ca9, 0xc65840, 0x328582, 0xf5b841][(id + (a > 0 ? 0 : 1)) % 4]
        b.box(hue, x, 1.57, z, 5.3, 3.15, 4.27)
        for (let side of [-1, 1]) {
          b.box(white, x + side * 2.612, 1.58, z, 0.146, 3.23, 4.32)
          for (let h of [0.26, 2.93]) b.box(hue, x + side * 2.7, h, z, 0.089, 0.136, 4.33)
          b.box(hue, x + side * 2.714, 1.66, z, 0.105, 2.35, 3.9)
          s.plane(white, x + side * 2.776, 2.043, z, 3.59, 0.897, side * half, signUV([15, 2, 5, 13][id]))
          for (let j of [-1, 0, 1]) {
            b.box(white, x + side * 2.77, 0.89, z + j * 0.86, 0.13, 0.54, 0.662)
            b.box(ink, x + side * 2.85, 0.94, z + j * 0.86, 0.034, 0.32, 0.49)
            bulbs.box(gold, x + side * 2.874, 0.953, z + j * 0.86, 0.01, 0.084, 0.307)
          }
        }
        for (let j = 0; j < 19; j++) {
          const X = x + (j - 9) * 0.26
          b.box(j % 2 ? hue : white, X, 0.582, z - 2.147 * a, 0.257, 1.116, 0.046)
          bulbs.ball(j % 3 ? 0xffd393 : 0xeefecc, X, 2.24, z - 2.264 * a, 0.067, 0.067, 0.067, undefined, 5)
          if (j > 0 && j < 18)
            b.tube([red, gold, white, 0x05bbb1][j % 4], X, 1.35, z - 2.221 * a, 0.079, 0.32, undefined, 6)
        }
        sim.box(x, 1.57, z, 5.3, 3.15, 4.27)
        for (let i = -5; i <= 5; i++)
          b.box(i % 2 ? white : red, x + i * 0.538, 3.33, z, 0.54, 0.238, 5.17, quat(-a * 0.16))
        b.box(ink, x, 1.73, z - 2.16 * a, 4.69, 1.16, 0.11)
        b.box(white, x, 1.11, z - 2.31 * a, 4.87, 0.112, 0.42)
        s.plane(white, x, 2.61, z - 2.31 * a, 4.26, 0.621, a === 1 ? PI : 0, signUV(x === 532 ? 15 : 13))
      }
      for (let d of [-1, 1]) {
        const leg = new V(596 + d * 5.7, 0.01, a * 9.38)
        b.bar(white, leg, new V(596 + d * 3.72, 23, 0), 0.516, 10)
        b.box(grey, leg.x, 0.29, leg.z, 1.86, 0.61, 1.91)
        sim.box(leg.x, 1.8, leg.z, 1.71, 3.6, 1.75)
      }
    }
    b.box(0x143964, 547, 6.32, 0, 0.4, 2.28, 12.88)
    b.box(white, 547, 6.32, 0, 0.48, 2.03, 12.62)
    s.plane(white, 546.73, 6.32, 0, 11.88, 1.99, -half, signUV(15))
    for (let z of [-5.64, 5.64]) b.tube(white, 547, 2.72, z, 0.154, 5.44)
    sim.box(609, 0.4, 0, 0.25, 0.8, 26)
    b.box(white, 609, 0.413, 0, 0.25, 0.826, 26)
    this.wheel = group(this.root, 596, 23, 0)
    const rim = new Batch(),
      lights = new Batch()
    for (let a of [-1, 1]) {
      for (let d of [17.21, 18.6])
        rim.put(new T.TorusGeometry(d, 0.164, 6, 72), white, a * 1.41, 0, 0, 1, 1, 1, quat(0, half))
      for (let i = 0; i < 36; i++) {
        const pt = (d, j) => new V(1.41 * a, Math.sin((j * TAU) / 36) * d, Math.cos((j * TAU) / 36) * d)
        rim.bar(red, pt(17.18, i), pt(18.6, i + 1), 0.093, 5)
        rim.bar(white, pt(0, 0), pt(17.18, i), 0.057, 4)
        let p = pt(18.61, i)
        lights.ball(i % 2 ? 0xffbe15 : 0xff4162, p.x + a * 0.149, p.y, p.z, 0.19, 0.19, 0.19, undefined, 5)
      }
    }
    rim.tube(red, 0, 0, 0, 1.87, 8.21, quat(0, 0, half), 24)
    rim.build(this.wheel, A.basic)
    lights.build(this.wheel, A.light, false, false)
    this.cars = []
    for (let j = 0; j < 18; j++) {
      const color = [0xe63c2b, 0xffad00, 0x1e9abf, 0x43b668][j % 4],
        car = new Batch()
      car.box(color, 0, -1.7, 0, 2.61, 0.91, 2.42)
      car.box(0x2a4664, 0, -0.8, 0, 2.44, 0.971, 2.26)
      car.box(color, 0, -0.24, 0, 2.64, 0.25, 2.45)
      this.cars.push(car.build(this.root, A.basic))
    }
    for (let j = 0; j < 38; j++) {
      let x = 350 + (r() - 0.5) * 31,
        z = r() * 1345 - 671
      if (j % 3 === 0) {
        x = 603 + r() * 121
        z += 103
      }
      if (Math.abs(z - Math.round(z / 200) * 200) < 28) continue
      // No mast in the way of a car that jumps the canal.
      if (x < 400 && ramps.some(ramp => Math.abs(x - ramp.x) < 50 && Math.abs(z - ramp.z) < 12)) z -= 24
      b.frame(x, -1.14, z, r() * 1.04 - 0.5)
      b.box(white, 0, 0.26, 0, 2.36, 0.91, 6.81)
      b.box(0x254872, 0, 0.53, 0, 2.39, 0.26, 6.95)
      b.box(grey, 0, 0.825, 0.32, 1.84, 0.319, 4.01)
      b.tube(white, 0, 4.92, 0, 0.063, 9.97)
      b.quad(white, [0, 1.6, 0.25], [0, 9.77, 0.25], [0.6, 2.07, 3.45], [0.25, 1.6, 3.25])
      b.quad(j % 2 ? red : gold, [0.11, 1.51, -3.39], [0, 7.55, -0.212], [0, 1.56, -0.21], [0, 1.53, -2])
    }
    b.frame()
    for (let j = 0; j < 24; j++) {
      const z = j * 58 - 662
      if (Math.abs(z) < 30) continue
      b.box(oak, 540, -0.29, z, 28, 0.477, 2.77)
      for (let i = 0; i < 5; i++) b.tube(0x5a4130, 529 + i * 5.8, -0.52, z + 1.48, 0.19, 2.76)
    }
    b.build(this.root, A.matte)
    bulbs.build(this.root, A.light, false, false)
    s.build(this.root, A.signs, false)
  }
  update(t) {
    let a = (this.wheel.rotation.x = t * 0.079)
    for (let j = 0; j < 18; j++) {
      const ang = (j * TAU) / 18 - a
      this.cars[j].position.set(596, 23 + Math.sin(ang) * 18.51, Math.cos(ang) * 18.51)
    }
  }
}
const oak = 0xaa8051
