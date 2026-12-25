import { indicator } from './streets.js'
import { crush, shatter } from './crush.js'
import { T, Batch, Pool, PI, half, quat, planeGeo, horiz, geometry } from './kit.js'
import { V, Q } from './sim.js'
import { signUV } from './surfaces.js'
const orange = 0xff8911,
  red = 0xc82322,
  black = 0x141820,
  smoke = 0x395069,
  grey = 0x5d6571,
  metal = 0xa7adb3,
  white = 0xf9f8ee,
  ruby = 0xbc0520
export const fleet = {
  sedan: [1.86, 1.44, 4.52, 1420],
  taxi: [1.89, 1.52, 4.75, 1590],
  estate: [1.94, 1.74, 4.78, 1870],
  van: [2.04, 2.38, 5.56, 2250],
  truck: [2.44, 3.54, 8.1, 5760],
  bus: [2.57, 3.34, 10.8, 8720],
  motor: [0.76, 1.22, 2.12, 198],
  bike: [0.62, 1.04, 1.84, 27],
  scooter: [0.47, 1.18, 1.24, 21],
  police: [1.95, 1.5, 4.8, 1740],
}
export const small = type => type === 'motor' || type === 'bike' || type === 'scooter'
// The tyre and wheel arch are fixed to an NPC's body. Nearby hubs and
// spokes use a separate instanced pass, rotated by distance travelled.
const wheelLayout = Object.fromEntries(
  Object.entries(fleet).map(([type, [w, , len]]) => {
    const radius =
      { motor: 0.31, bike: 0.334, scooter: 0.126, bus: 0.49, truck: 0.49, van: 0.391, estate: 0.379 }[type] ??
      0.333
    const axle = small(type)
      ? len * 0.5 - radius
      : len * 0.5 * ({ bus: 0.65, truck: 0.71, van: 0.67 }[type] ?? 0.607)
    return [type, { radius, axle, side: w * 0.5 + 0.047 }]
  })
)
const plates = { sedan: 32, taxi: 33, estate: 34, van: 35, truck: 36, bus: 37, police: 38 }
function wheelDetail(cycle = false) {
  const b = new Batch()
  const outside = cycle ? 0.812 : 0.647
  b.put(new T.TorusGeometry(outside, cycle ? 0.024 : 0.036, 4, 20), 0xd6d9db, 0, 0, 0, 1, 1, 1, quat(0, half))
  b.tube(metal, 0, 0, 0, cycle ? 0.08 : 0.169, 0.125, quat(0, 0, half), 10)
  const count = cycle ? 14 : 5
  for (let n = 0; n < count; n++) {
    const a = (2 * PI * n) / count
    const point = (r, t = 0) => new V(0, r * Math.sin(a + t), r * Math.cos(a + t))
    b.bar(0xc9cfd2, point(0.068), point(outside, 0.14), cycle ? 0.012 : 0.059, cycle ? 3 : 5)
    if (!cycle) {
      b.bar(0x909ba3, point(0.22), point(outside, -0.146), 0.034, 4)
      b.tube(black, 0, 0.097 * Math.sin(a), 0.097 * Math.cos(a), 0.022, 0.134, quat(0, 0, half), 5)
    }
  }
  return b.geo()
}
const carRim = wheelDetail()
function trafficModel(type, stage, hi, showroom = false) {
  const [width, H, len] = fleet[type],
    W = width / 2,
    L = len / 2
  const b = new Batch(),
    g = new Batch(),
    c = new Batch(),
    s = new Batch(),
    l = new Batch(),
    m = new Batch()
  let bus = type === 'bus',
    truck = type === 'truck',
    van = type === 'van',
    estate = type === 'estate',
    cop = type === 'police'
  const { radius: wheelR, axle: arch } = wheelLayout[type]
  let axle = quat(0, 0, half)
  if (small(type)) {
    const motor = type === 'motor',
      scoot = type === 'scooter'
    let r = wheelR,
      z = arch
    for (let a of [-1, 1]) {
      b.put(
        new T.TorusGeometry(r * 0.87, r * (motor ? 0.25 : scoot ? 0.28 : 0.12), 5, hi ? 16 : 9),
        black,
        0,
        r,
        z * a,
        1,
        1,
        1,
        quat(0, half)
      )
      b.tube(grey, 0, r, z * a, r * 0.185, 0.15, axle, 8)
      b.bar(black, new V(0, r, z * a), new V(0, a < 0 ? 1 : 0.52, a < 0 ? -z * 0.71 : 0), 0.038)
    }
    c.bar(white, new V(0, 0.27, 0), new V(0, 0.94, -z * 0.72), 0.046)
    c.bar(white, new V(0, 0.92, -z * 0.71), new V(0, 1.15, -z * 0.72), 0.036)
    b.box(black, 0, 1.15, -z * 0.72, 0.65, 0.055, 0.055)
    if (scoot) c.box(white, 0, 0.136, 0, 0.23, 0.087, z * 2)
    else {
      c.bar(white, new V(0, 0.27, 0), new V(0, 0.91, 0.26), 0.043)
      c.bar(white, new V(0, 0.81, 0.21), new V(0, 0.89, -z * 0.73), 0.035)
      b.box(black, 0, 0.927, 0.29, motor ? 0.44 : 0.18, 0.088, motor ? 0.63 : 0.31)
      if (motor) {
        b.box(black, 0, 0.488, 0, 0.35, 0.47, 0.61)
        c.ball(white, 0, 0.823, -0.226, 0.233, 0.202, 0.328)
        l.ball(white, 0, 0.965, -0.683, 0.103)
      }
    }
  } else {
    for (let a of [-1, 1])
      for (let n of [-1, 1]) {
        b.tube(black, a * (W - 0.11), wheelR, n * arch, wheelR, 0.264, axle, hi ? 16 : 9)
        if (hi) {
          m.tube(grey, a * (W + 0.024), wheelR, n * arch, wheelR * 0.69, 0.019, axle, 14)
          b.tube(black, a * (W + 0.036), wheelR, n * arch, wheelR * 0.52, 0.012, axle, 12)
          if (showroom) m.put(carRim, white, a * (W + 0.047), wheelR, n * arch, wheelR, wheelR, wheelR)
        }
      }
    b.box(black, 0, 0.302, 0, W * 1.72, 0.23, len * 0.936)
    if (hi)
      for (let a of [-1, 1])
        for (let n of [-1, 1]) {
          const y = wheelR
          for (let j = 0; j < 10; j++) {
            const pt = t =>
              new V(
                a * (W + 0.012),
                y + Math.sin((t * PI) / 10) * (y + 0.015),
                n * arch + Math.cos((t * PI) / 10) * (y + 0.015)
              )
            b.bar(0x191d21, pt(j), pt(j + 1), 0.022, 5)
          }
        }
    if (bus || truck || van) {
      const cab = truck ? 2.36 : len
      if (truck) {
        b.box(0xdad7ce, 0, 2.147, 1.134, width, 2.75, len - 2.42)
        for (let k of [-1, 1]) {
          s.plane(white, k * (W + 0.009), 2.157, 1.18, 4.73, 1.46, k * half, signUV(16))
          b.box(grey, k * 0.51, 2.16, L - 0.046, 0.043, 2.59, 0.066)
        }
        b.box(black, 0, 0.661, 1.17, width * 0.697, 0.43, len - 2.55)
      }
      const ch = truck ? 2.95 : H
      c.round(
        white,
        0,
        (ch + 0.375) / 2,
        -L + cab / 2,
        width - 0.057,
        ch - 0.375,
        cab,
        hi ? 0.146 : 0.079,
        undefined,
        hi ? 1 : 0
      )
      g.box(smoke, 0, ch * 0.703, -L - 0.017, width * 0.881, ch * 0.366, 0.088, quat(0.042))
      b.box(black, 0, ch * 0.518, -L - 0.075, width * 0.866, 0.066, 0.056)
      if (hi) {
        c.round(white, 0, ch * 0.445, -L - 0.075, width * 0.881, ch * 0.136, 0.279, 0.068, undefined, 1)
        b.box(black, 0, 0.43, -L - 0.064, width * 0.89, 0.21, 0.122)
        b.box(grey, 0, 0.427, -L - 0.155, 0.523, 0.167, 0.031)
        b.box(white, 0, 0.427, -L - 0.179, 0.467, 0.116, 0.032)
        for (let i = 0; i < 5; i++) b.box(grey, 0, 0.582 + i * 0.061, -L - 0.034, W * 1.09, 0.022, 0.021)
        for (let a of [-1, 1]) {
          b.bar(
            black,
            new V(a * 0.431, ch * 0.526, -L - 0.094),
            new V(a * 0.431 - 0.291, ch * 0.58, -L - 0.093),
            0.018,
            5
          )
          b.box(black, a * W * 0.779, 0.71, -L - 0.004, 0.37, 0.229, 0.044)
          b.box(orange, a * W * 0.913, 0.71, -L - 0.029, 0.068, 0.168, 0.029)
          b.box(black, a * (W - 0.018), 0.48, 0, 0.091, 0.171, len * 0.95)
          b.box(black, a * (W - 0.005), 1.122, -L + 1.23, 0.056, 0.052, 0.222)
          b.box(grey, a * (W - 0.017), 0.844, -L + 1.55, 0.026, 1.14, 0.026)
          b.box(black, a * (W - 0.03), 1.163, -L + 0.269, 0.139, 0.034, 0.033)
          b.box(black, a * (W + 0.048), ch * 0.702, -L + 0.265, 0.189, 0.061, 0.084)
          b.box(white, a * W * 0.773, 0.77, L + 0.033, 0.194, 0.079, 0.018)
          b.box(red, a * W * 0.753, 1.977, L + 0.021, 0.143, 0.067, 0.027)
        }
        b.box(black, 0, 0.42, L, width * 0.95, 0.166, 0.127)
        b.box(0xffc02b, 0, 0.541, L + 0.019, 0.487, 0.119, 0.052)
        s.plane(white, 0, 0.541, L + 0.05, 0.485, 0.118, 0, signUV(plates[type]))
      }
      b.box(black, 0, 0.712, -L + 0.004, W * 1.23, 0.423, 0.04)
      b.box(black, 0, 0.452, -L + 0.005, W * 1.89, 0.14, 0.118)
      for (let a of [-1, 1]) {
        g.box(smoke, a * (W - 0.026), ch * 0.705, -L + 0.885, 0.021, ch * 0.344, 1.36)
        l.box(0xfff0cf, a * W * 0.779, 0.71, -L - 0.034, 0.318, 0.156, 0.037)
        b.box(ruby, a * W * 0.773, 0.799, L - 0.012, 0.193, 0.496, 0.085)
        if (hi) b.box(black, a * (W + 0.101), ch * 0.703, -L + 0.265, 0.215, 0.223, 0.118)
        if (bus) {
          b.box(black, a * (W - 0.025), 2.32, 0, 0.012, 1.49, len - 0.26)
          b.box(0x134354, a * (W - 0.022), 0.58, 0, 0.057, 0.291, len - 0.47)
          for (let j = 0; j < 4; j++) b.box(grey, a * (W + 0.01), 0.81, L - 1.11, 0.041, 0.046, 1.43)
          for (let j of [-3.23, 1.65]) {
            if (a === 1) {
              b.box(black, W + 0.01, 1.51, j, 0.045, 2.41, 1.32)
              for (let side of [-1, 1]) g.box(0x355572, W + 0.041, 1.68, j + side * 0.31, 0.023, 1.91, 0.54)
            }
          }
          for (let j = 0; j < 7; j++)
            g.box(smoke, a * (W - 0.026), ch * 0.696, -L + 2.17 + j * 1.213, 0.024, 1.29, 1.123)
          b.box(white, a * W, 1.21, 0, 0.027, 0.311, len * 0.98)
          s.plane(white, a * (W + 0.023), 0.96, 0, 3.66, 0.711, a * half, signUV(19))
        }
        if (van) {
          b.box(black, a * (W - 0.007), 0.69, 0.13, 0.062, 0.086, len * 0.904)
          b.box(black, a * (W - 0.019), 1.23, -0.76, 0.036, 0.058, 0.247)
          c.box(white, a * (W - 0.04), 1.61, 0.71, 0.077, 1.11, 3.39)
          b.box(grey, a * 0.011, 1.33, L - 0.016, 0.024, 1.677, 0.036)
          g.box(smoke, a * W * 0.399, H * 0.693, L - 0.02, 0.72, 0.739, 0.064)
          s.plane(white, a * (W + 0.006), 1.473, 0.689, 2.79, 0.786, a * half, signUV(13))
        }
      }
      if (bus) {
        s.plane(white, 0, H - 0.233, -L - 0.062, 2.04, 0.291, PI, signUV(19))
        g.box(smoke, 0, 2.24, L - 0.021, width * 0.912, 1.26, 0.072)
        b.box(grey, 0, H + 0.101, 0, 1.64, 0.225, 4.51)
      }
    } else {
      const waist = H * 0.657,
        back = estate ? 0.918 : 0.734,
        roofRear = estate ? 0.724 : 0.35
      const rows = [
        [-0.997, 0.835, 0.26, waist - 0.167],
        [-0.936, 0.963, 0.204, waist - 0.104],
        [-0.696, 1, 0.19, waist - 0.059],
        [-0.402, 0.96, 0.188, waist],
        [0.311, 0.958, 0.163, waist],
        [0.667, 1, 0.177, waist + 0.025],
        [0.947, 0.967, 0.222, waist + 0.017],
        [1, 0.841, 0.289, waist - 0.037],
      ]
      let points = [],
        idx = []
      for (let i = 0; i < rows.length; i++) {
        let [z, w, y, top] = rows[i]
        for (let [j, [a, h]] of [
          [-w * 0.93, y],
          [-w, top - 0.153],
          [-w * 0.92, top],
          [0, top + 0.033],
          [w * 0.92, top],
          [w, top - 0.153],
          [w * 0.93, y],
        ].entries()) {
          let k = points.length / 3
          points.push(a * W, h, z * L)
          if (i && j) idx.push(k - 8, k - 1, k, k - 8, k, k - 7)
        }
      }
      c.put(geometry(points, idx), white)
      const topFront = waist - 0.131,
        topRear = waist - 0.004
      c.round(
        white,
        0,
        (topFront + 0.21) / 2,
        -L + 0.129,
        width * 0.883,
        topFront - 0.21,
        0.268,
        0.07,
        undefined,
        hi ? 1 : 0
      )
      c.round(
        white,
        0,
        (topRear + 0.191) / 2,
        L - 0.123,
        width * 0.873,
        topRear - 0.191,
        0.26,
        0.055,
        undefined,
        hi ? 1 : 0
      )
      if (hi) {
        b.box(black, 0, 0.46, L + 0.012, 0.584, 0.202, 0.046)
        m.box(metal, 0, 0.617, L + 0.026, 0.596, 0.018, 0.023)
        m.bar(metal, new V(-0.102, waist - 0.12, L + 0.028), new V(0, waist - 0.153, L + 0.028), 0.012)
        m.bar(metal, new V(0.102, waist - 0.12, L + 0.028), new V(0, waist - 0.153, L + 0.028), 0.012)
        b.box(black, 0, 0.283, -L + 0.023, W * 1.8, 0.108, 0.174)
        b.box(black, 0, waist - 0.256, -L - 0.013, W * 1.682, 0.183, 0.053)
        for (let k = 0; k < 4; k++)
          m.box(grey, 0, waist - 0.31 + 0.036 * k, -L - 0.043, W * 0.751, 0.014, 0.028)
        b.box(white, 0, 0.454, -L - 0.051, 0.487, 0.108, 0.061)
        for (let a of [-1, 1]) {
          m.tube(grey, a * 0.563, 0.213, L + 0.017, 0.067, 0.131, quat(half))
          b.tube(black, a * 0.563, 0.213, L + 0.087, 0.052, 0.021, quat(half))
          b.box(black, a * W * 0.684, 0.412, -L - 0.011, 0.282, 0.088, 0.055)
          l.box(0xffe6c6, a * W * 0.69, 0.416, -L - 0.046, 0.136, 0.035, 0.02)
          b.bar(
            black,
            new V(a * W * 0.951, waist - 0.088, -0.713),
            new V(a * W * 0.919, 0.269, -0.71),
            0.008,
            4
          )
          b.bar(
            black,
            new V(a * W * 0.951, waist - 0.088, 0.289),
            new V(a * W * 0.919, 0.264, 0.316),
            0.007,
            4
          )
          b.box(grey, a * W * 0.848, waist + 0.001, 0.137, 0.025, 0.02, 2.04)
          if (estate) b.box(black, a * W * 0.559, H - 0.017, 0.64, 0.053, 0.064, 1.88)
        }
      }
      const aa = [
        [-0.52, waist - 0.017, 0.818],
        [-0.174, H - 0.067, 0.678],
        [roofRear, H - 0.052, 0.684],
        [back, waist - 0.019, 0.847],
      ]
      for (let j = 0; j < 3; j++) {
        const [z, y, w] = aa[j],
          [Z, Y2, W2] = aa[j + 1]
        ;(j === 1 ? c : g).quad(
          j === 1 ? white : smoke,
          [-W * w, y, z * L],
          [-W * W2, Y2, Z * L],
          [W * W2, Y2, Z * L],
          [W * w, y, z * L]
        )
      }
      for (let a of [-1, 1]) {
        let side = aa.map(([z, y, w]) => [a * w * W, y, z * L])
        if (a < 0) side.reverse()
        g.quad(smoke, ...side)
        for (let [z, y, w] of [aa[1], aa[2]]) {
          const u = z > 0 ? back : -0.52
          c.bar(white, new V(a * w * W, y, z * L), new V(a * W * 0.828, waist, u * L), 0.054, 5)
        }
        c.bar(
          white,
          new V(a * 0.68 * W, H - 0.056, -0.174 * L),
          new V(a * 0.686 * W, H - 0.05, roofRear * L),
          0.047,
          5
        )
        b.bar(black, new V(a * W * 0.682, H - 0.069, 0.171), new V(a * W * 0.837, waist, 0.23), 0.039, 4)
        if (hi) {
          b.box(black, a * W, waist - 0.014, -0.8, 0.216, 0.119, 0.143)
          m.box(metal, a * W * 0.984, waist - 0.123, 0.226, 0.025, 0.039, 0.194)
          b.box(black, a * W * 0.947, 0.211, 0, 0.064, 0.071, 1.87)
        }
        b.box(black, a * W * 0.612, waist - 0.134, L, 0.49, 0.204, 0.052)
        l.box(0xff2120, a * W * 0.619, waist - 0.13, L + 0.032, 0.424, 0.095, 0.028)
        l.box(0xffedc4, a * W * 0.624, waist - 0.243, -L - 0.041, 0.433, 0.105, 0.047)
        if (cop) {
          b.box(white, a * W * 0.973, 0.544, 0.03, 0.065, 0.601, 1.9)
          s.plane(white, a * (W + 0.009), 0.58, 0.03, 1.75, 0.41, a * half, signUV(18))
        }
      }
      b.box(black, 0, 0.48, -L - 0.012, W * 0.99, 0.194, 0.028)
      b.box(black, 0, 0.228, L - 0.064, width * 0.834, 0.126, 0.159)
      b.box(0xffcf43, 0, 0.465, L + 0.034, 0.48, 0.134, 0.021)
      if (hi) {
        s.plane(white, 0, 0.465, L + 0.05, 0.478, 0.128, 0, signUV(showroom ? 39 : plates[type]))
        for (const a of [-1, 1]) {
          b.box(orange, a * W * 0.819, waist - 0.131, L + 0.044, 0.041, 0.092, 0.019)
          b.box(orange, a * W * 0.826, waist - 0.242, -L - 0.059, 0.041, 0.108, 0.023)
          m.box(0x252731, a * W * 0.615, waist - 0.184, L + 0.037, 0.435, 0.009, 0.017)
          l.box(0xff3730, a * W * 0.571, waist - 0.188, L + 0.052, 0.301, 0.012, 0.014)
          m.box(metal, a * W * 0.946, waist - 0.133, 0.899, 0.027, 0.039, 0.174)
        }
        m.box(metal, 0, waist - 0.36, -L - 0.046, W * 1.56, 0.022, 0.021)
        m.box(0xadb6bf, 0, 0.605, L + 0.044, 0.34, 0.016, 0.02)
      }
      if (type === 'taxi') {
        b.box(black, 0, H + 0.01, 0, 0.709, 0.212, 0.31)
        for (let a of [-1, 1])
          s.plane(white, 0, H + 0.033, a * 0.161, 0.656, 0.175, a === 1 ? 0 : PI, signUV(31))
        for (let a of [-1, 1])
          for (let j = 0; j < 10; j++)
            b.box(black, W * a * 0.976, 0.687 + (j % 2) * 0.103, j * 0.176 - 0.85, 0.039, 0.091, 0.164)
      }
      if (cop) {
        b.box(black, 0, H, 0, 1.258, 0.11, 0.284)
        l.box(0x133cff, 0.348, H + 0.081, 0, 0.564, 0.098, 0.26)
        l.box(0xff1a1b, -0.348, H + 0.081, 0, 0.564, 0.098, 0.26)
        s.plane(white, 0, 0.667, L + 0.057, 0.792, 0.149, 0, signUV(18))
      }
    }
  }
  const list = []
  for (let [batch, mat, tint] of [
    [c, stage.art.metal, true],
    [b, stage.art.basic],
    [m, stage.art.metal],
    [g, stage.art.window],
    [s, stage.art.signs],
    [l, stage.art.light],
  ]) {
    if (batch.i.length)
      list.push([new Pool(stage.scene, batch.geo(), mat, 96, (hi && batch === c) || batch === b, hi), tint])
  }
  return list
}
// The showroom version uses exactly the same bodywork, rims, lights,
// mirrors and glass as a moving car. Only the paint takes the dealer tint.
export function showroomCar(stage) {
  return trafficModel('sedan', stage, true, true).map(([pool, paint]) => ({
    clear: () => pool.clear(),
    flush: () => pool.flush(),
    push: (x, y, z, q, sx, sy, sz, tint) => pool.push(x, y, z, q, sx, sy, sz, paint ? tint : 0xffffff),
  }))
}

export class FleetRenderer {
  constructor(stage) {
    this.stage = stage
    this.pools = {}
    this.wrecks = new Map()
    for (let t in fleet) for (let hi of [true, false]) this.pools[t + hi] = trafficModel(t, stage, hi)
    this.carRims = new Pool(stage.scene, carRim, stage.art.metal, 260, false)
    this.cycleRims = new Pool(stage.scene, wheelDetail(true), stage.art.metal, 106, false)
    this.shadows = new Pool(stage.scene, planeGeo, stage.art.shadow, 230, false, false)
    this.glows = new Pool(stage.scene, planeGeo, stage.art.flare, 780, false, false)
    this.beams = new Pool(stage.scene, planeGeo, stage.art.beam, 220, false, false)
    this.lights = []
    for (let i = 0; i < 4; i++) {
      let l = new T.PointLight(0xff1111, 0, 16, 1.5)
      this.lights.push(l)
      stage.scene.add(l)
    }
  }
  roll(it, time) {
    const { q, type, x, y, z } = it
    const { radius, axle, side } = wheelLayout[type]
    const cycle = small(type)
    // Project the last displacement onto the vehicle axis. This also handles
    // reversing and collision impulses without spinning wheels on a stopped car.
    if (it.lastAxle && time - it.lastAxle.t < 0.15) {
      const distance = (x - it.lastAxle.x) * Math.sin(it.yaw) + (z - it.lastAxle.z) * Math.cos(it.yaw)
      it.spin = ((it.spin || 0) + distance / radius) % (PI * 2)
    }
    if (!it.lastAxle) it.lastAxle = {}
    Object.assign(it.lastAxle, { x, z, t: time })
    const rotation = q.clone().multiply(quat(it.spin || 0))
    const pool = cycle ? this.cycleRims : this.carRims
    for (const n of [-1, 1]) {
      for (const a of cycle ? [0] : [-1, 1]) {
        const v = new V(a * side, radius, n * axle).applyQuaternion(q)
        pool.push(x + v.x, y + v.y, z + v.z, rotation, radius)
      }
    }
  }
  // One part of every material a wreck can have, for Stage.prepare.
  wreckParts() {
    const parts = new Map()
    for (const type in fleet)
      for (const [{ geometry, material, mesh }] of this.pools[type + true]) {
        if (parts.has(material)) continue
        const part = new T.Mesh(geometry, material)
        part.castShadow = mesh.castShadow
        part.receiveShadow = true
        parts.set(material, part)
      }
    return [...parts.values()]
  }
  // Paint and bodywork normally share instanced meshes. Clone only wrecks
  // inside the detail radius. Rebuild them from their contact history on return.
  drawWreck(it) {
    let group = this.wrecks.get(it)
    if (!group) {
      group = new T.Group()
      group.userData.applied = 0
      this.wrecks.set(it, group)
      this.stage.scene.add(group)
      for (const [pool, tint] of this.pools[it.type + true]) {
        const { geometry, material, mesh } = pool
        const part = new T.Mesh(geometry.clone(), tint ? material.clone() : material)
        part.userData.tint = tint
        part.userData.original = geometry.attributes.position.array
        part.castShadow = mesh.castShadow
        part.receiveShadow = true
        group.add(part)
      }
    }
    group.visible = true
    group.position.set(it.x, it.y, it.z)
    group.quaternion.copy(it.q)
    for (const part of group.children) {
      if (part.userData.tint) part.material.color.set(it.color)
      for (let j = group.userData.applied; j < it.hits.length; j++) {
        const hit = it.hits[j]
        if (part.material === this.stage.art.window && hit.depth > 0.25)
          shatter(part.geometry, hit.p, hit.reach * 1.1)
        part.visible = part.geometry.index.count > 0
        if (part.visible) crush(part.geometry, part.userData.original, hit)
      }
    }
    group.userData.applied = it.hits.length
  }
  // A beam always turns its flat side to the lens. Looking along it, there is
  // little to see.
  beam(x, y, z, forward, long, wide, strength) {
    const look = axis.set(x, y, z).sub(this.stage.camera.position).normalize()
    across.crossVectors(forward, look)
    const open = across.length()
    if (open < 0.05) return
    across.divideScalar(open)
    basis.makeBasis(across, forward, look.crossVectors(across, forward))
    this.beams.push(
      x + forward.x * long * 0.5,
      y + forward.y * long * 0.5,
      z + forward.z * long * 0.5,
      turn.setFromRotationMatrix(basis),
      wide,
      long,
      1,
      beamGlow.copy(headGlow).multiplyScalar(strength * Math.min(1, open * 1.6))
    )
  }
  // car: the player's own car, while its headlights are in use.
  draw(vehicles, player, time, car) {
    for (let list of Object.values(this.pools)) for (let [p] of list) p.clear()
    const { shadows, glows, lights } = this
    shadows.clear()
    glows.clear()
    this.carRims.clear()
    this.cycleRims.clear()
    this.beams.clear()
    const lit = this.stage.headlights
    if (lit && car && this.stage.mode !== 2) {
      const { w, l, com } = car.s
      nose.set(0, -0.05, -1).normalize().applyQuaternion(car.rot)
      for (const a of [-1, 1]) {
        const p = lamp.set(a * w * 0.33, 0.68 - com, -l * 0.5).applyQuaternion(car.rot).add(car.pos)
        this.beam(p.x, p.y, p.z, nose, 11, 3, 0.3 * lit)
      }
    }
    for (let l of lights) l.intensity = 0
    for (const g of this.wrecks.values()) g.visible = false
    let k = 0
    for (let it of vehicles) {
      let { x, y, z, q, type, yaw, color } = it
      const D = (x - player.x) ** 2 + (z - player.z) ** 2
      if (D > 52000) continue
      const [w, h, len] = fleet[type],
        hi = D < 76 ** 2
      const damaged = it.hits?.length && D < 115 ** 2
      if (damaged) this.drawWreck(it)
      else for (let [p, tint] of this.pools[type + hi]) p.push(x, y, z, q, 1, 1, 1, tint ? color : 0xffffff)
      if (y < 0.94 && y > -0.5) shadows.push(x, 0.022, z, quat(-half, yaw), w * 1.71, len * 1.49, 1)
      if (hi && !damaged) this.roll(it, time)
      if (it.cop && D < 115 ** 2) {
        const blue = this.stage.flashing ? (time * 5.2 + it.id) % 2 < 1 : it.id % 2 === 0
        let pos = new V(blue ? 0.39 : -0.39, h + 0.16, 0).applyQuaternion(q).add(new V(x, y, z))
        const col = blue ? new T.Color(0.015, 0.31, 5) : new T.Color(5, 0.015, 0.017)
        glows.push(pos.x, pos.y, pos.z, this.stage.camera.quaternion, 2.7, 1.8, 1, col)
        if (k < 4) {
          let l = lights[k++]
          l.color.copy(col)
          l.intensity = this.stage.flashing ? 12 : 5
          l.position.copy(pos)
        }
        glows.push(x, 0.039, z, horiz, 8, 7, 1, blue ? 0x0d4cdd : 0xed1010)
      }
      if (hi && !small(type) && !damaged) {
        const large = type === 'bus' || type === 'van' || type === 'truck'
        const indicate = indicator(it)
        if (
          !it.cop &&
          (indicate || it.crash) &&
          (!this.stage.flashing || (time * 1.46 + it.id * 0.276) % 1 < 0.54)
        ) {
          for (const a of it.crash ? [-1, 1] : [indicate])
            for (const end of [-1, 1]) {
              const u = large ? (end < 0 ? 0.45 : 0.388) : 0.41
              const v = large ? (end < 0 ? 0.71 : 0.916) : h * 0.657 - (end < 0 ? 0.242 : 0.131)
              const p = new V(a * w * u, v, end * (len * 0.5 + 0.101)).applyQuaternion(q)
              glows.push(x + p.x, y + p.y, z + p.z, this.stage.camera.quaternion, 0.583, 0.333, 1, amberGlow)
            }
        }
        if (lit && !it.crash) {
          nose.set(0, 0, -1).applyQuaternion(q)
          const at = len * 0.5 + 5
          glows.push(x + nose.x * at, 0.045, z + nose.z * at, quat(-half, yaw), w * 2.6, 11, 1, roadGlow, lit)
        }
        for (let a of [-1, 1]) {
          if (lit) {
            const beam = new V(
              a * w * (large ? 0.3895 : 0.312),
              large ? 0.71 : h * 0.657 - 0.243,
              -len * 0.5 - 0.078
            ).applyQuaternion(q)
            if (!it.crash) this.beam(x + beam.x, y + beam.y, z + beam.z, nose, 8, 2.4, 0.2 * lit)
            const facing = Math.max(
              0,
              ((x - player.x) * Math.sin(yaw) + (z - player.z) * Math.cos(yaw)) / Math.sqrt(D + 0.1)
            )
            if (facing > 0.1)
              glows.push(
                x + beam.x,
                y + beam.y,
                z + beam.z,
                this.stage.camera.quaternion,
                1.54 * facing,
                0.72 * facing,
                1,
                headGlow
              )
          }
          const p = new V(
            a * w * (large ? 0.3865 : 0.31),
            large ? 0.799 : h * 0.657 - 0.131,
            len * 0.5 + 0.074
          ).applyQuaternion(q)
          glows.push(
            x + p.x,
            y + p.y,
            z + p.z,
            q,
            it.braking ? 0.927 : 0.54,
            it.braking ? 0.453 : 0.224,
            1,
            it.braking ? 0xff0504 : 0x9b0000
          )
        }
      }
    }
    // Share the four local lights between sirens and the nearest working lamps.
    if (this.stage.dusk && k < 4) {
      const nearest = this.stage.lampposts.sort(
        (a, b) => a.distanceToSquared(player) - b.distanceToSquared(player)
      )
      for (let pos of nearest) {
        const l = lights[k++]
        l.color.setHex(0xffb66a)
        l.intensity = 48
        l.position.copy(pos)
        if (k === 4) break
      }
    }
    for (const [it, g] of this.wrecks) {
      if (g.visible) continue
      g.removeFromParent()
      for (const part of g.children) {
        part.geometry.dispose()
        if (part.userData.tint) part.material.dispose()
      }
      this.wrecks.delete(it)
    }
    for (let list of Object.values(this.pools)) for (let [p] of list) p.flush()
    this.carRims.flush()
    this.cycleRims.flush()
    shadows.flush()
    glows.flush()
    this.beams.flush()
  }
}
const axis = new V(),
  across = new V(),
  nose = new V(),
  lamp = new V(),
  basis = new T.Matrix4(),
  turn = new Q(),
  beamGlow = new T.Color(),
  roadGlow = new T.Color(0.3, 0.21, 0.12)
const headGlow = new T.Color(1.62, 1.25, 0.84)

const amberGlow = new T.Color(2.0, 0.62, 0.034)
