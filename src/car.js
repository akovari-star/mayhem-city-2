import { dent, crush } from './crush.js'
import { T, Batch, PI, half, quat, group, mesh, material, flat, canvas, planeGeo, geometry } from './kit.js'
import { V, TAU, mix, clamp } from './sim.js'
const black = 0x101217,
  dark = 0x242730,
  rubber = 0x17181c,
  chrome = 0xc6cdd1,
  brushed = 0x747983,
  white = 0xffffff
const axle = quat(0, 0, half),
  facing = quat(half)
function loft(rows, flip = false) {
  let p = [],
    i = [],
    uv = [],
    n = rows[0].length
  for (let j = 0; j < rows.length; j++)
    for (let k = 0; k < n; k++) {
      p.push(...rows[j][k])
      uv.push(k / (n - 1), j / (rows.length - 1))
      let a = j * n + k
      if (j * k > 0) i.push(a - n - 1, a - 1, a, a - n - 1, a, a - n)
    }
  if (flip) i.reverse()
  return geometry(p, i, uv)
}
function rimBatches(s, index) {
  let wheel = new Batch(),
    rim = new Batch()
  let r = s.r,
    t = index === 2 ? 0.355 : 0.309,
    R = r * 0.74
  const tyre = new T.LatheGeometry(
    [
      [R * 0.9, -t * 0.47],
      [r * 0.89, -t * 0.5],
      [r * 0.972, -t * 0.45],
      [r, -t * 0.385],
      [r, t * 0.385],
      [r * 0.972, t * 0.45],
      [r * 0.89, t * 0.5],
      [R * 0.9, t * 0.47],
    ].map(([x, y]) => new T.Vector2(x, y)),
    48
  )
  wheel.put(tyre, rubber, 0, 0, 0, 1, 1, 1, axle)
  for (let j = -2; j <= 2; j++) wheel.tube(black, j * t * 0.145, 0, 0, r + 0.001, 0.009, axle, 48)
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * TAU
    wheel.box(0x101215, 0, Math.sin(a) * r, Math.cos(a) * r, t * 0.86, 0.007, 0.004, quat(-a, 0.08))
  }
  rim.tube(0x141519, 0, 0, 0, R, t * 0.79, axle, 48)
  for (let sign of [-1, 1]) {
    const X = sign * t * 0.51
    wheel.tube(brushed, X * 0.81, 0, 0, R * 0.8, 0.014, axle, 40)
    wheel.round(0xcd3116, X * 0.84, 0.01, r * 0.42, 0.053, r * 0.49, 0.105, 0.024)
    for (let m of [1, 0.93]) {
      rim.put(
        new T.TorusGeometry(R * m, m === 1 ? 0.013 : 0.006, 7, 48),
        m === 1 ? 0x686a70 : 0x1c1f24,
        X,
        0,
        0,
        1,
        1,
        1,
        quat(0, half)
      )
    }
    for (let j = 0; j < 6; j++) {
      let a = (j * TAU) / 6
      for (let b of [-1, 1]) {
        let ang = a + b * 0.14
        const aa = new V(X * 1.03, Math.sin(a) * 0.053, Math.cos(a) * 0.053)
        const bb = new V(X, Math.sin(ang) * R, Math.cos(ang) * R)
        rim.bar(0x373944, aa, bb, 0.018, 6)
      }
      rim.tube(chrome, X * 1.18, Math.sin(a) * 0.044, Math.cos(a) * 0.044, 0.009, 0.01, axle, 8)
    }
    rim.tube(0x22242b, X, 0, 0, 0.068, 0.054, axle, 24)
    rim.tube(s.color, X * 1.21, 0, 0, 0.026, 0.008, axle, 20)
  }
  return [wheel.geo(), rim.geo()]
}
function plateTexture() {
  return canvas(512, 144, (g, w, h) => {
    g.fillStyle = '#131317'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffcc39'
    g.beginPath()
    g.roundRect(6, 6, w - 12, h - 12, 9)
    g.fill()
    g.fillStyle = '#154999'
    g.fillRect(9, 8, 47, 128)
    g.fillStyle = 'white'
    g.font = '900 22px Barlow'
    g.fillText('MC', 16, 119)
    g.font = 'bold 34px Arial'
    g.fillText('★', 17, 58)
    g.fillStyle = '#151319'
    g.textAlign = 'center'
    g.font = '90px Anton'
    g.save()
    g.translate(282, 110)
    g.scale(1.34, 1)
    g.fillText('MAYHEM', 0, 0)
    g.restore()
    for (let x of [68, 489]) {
      g.fillStyle = '#736141'
      g.beginPath()
      g.arc(x, 70, 6, 0, TAU)
      g.fill()
    }
  })
}
function pathAt(path, k) {
  for (let j = 1; j < path.length; j++) {
    const [a, y] = path[j - 1],
      [b, v] = path[j]
    if (k <= b) return mix(y, v, clamp((k - a) / (b - a), 0, 1))
  }
  return path.at(-1)[1]
}
export class PlayerModel {
  constructor(scene, art, car) {
    this.art = art
    this.car = car
    this.root = group(scene)
    this.shell = group(this.root)
    this.shell.position.y = -car.s.com
    this.shadow = mesh(scene, planeGeo, art.shadow, 0, 0, 0, false, false)
    this.shadow.scale.set(car.s.w * 1.72, car.s.l * 1.47, 1)
    this.objects = []
    this.panels = {}
    this.damageTime = 0
    this.glows = []
    this.materials = []
    this.build(car.s, car.index)
  }
  build(s, index) {
    const A = this.art,
      base = this.shell,
      L = s.l / 2,
      W = s.w / 2,
      H = s.h
    const hatch = index === 1,
      truck = index === 2,
      supercar = index === 3
    const deck = H * (truck ? 0.653 : hatch ? 0.714 : supercar ? 0.805 : 0.738)
    const belt = deck - 0.11,
      low = truck ? 0.33 : 0.167
    let body = new Batch(),
      trim = new Batch(),
      shine = new Batch(),
      glass = new Batch(),
      lights = new Batch(),
      led = new Batch(),
      stripe = new Batch(),
      back = new Batch(),
      nose = new Batch()
    const door = [new Batch(), new Batch()],
      sideGlass = [new Batch(), new Batch()],
      rearGlass = new Batch()
    const lacquer = new T.MeshPhysicalMaterial({
      color: s.color,
      metalness: 0.39,
      roughness: 0.225,
      clearcoat: 1,
      clearcoatRoughness: 0.155,
      envMapIntensity: 1.85,
      vertexColors: true,
      side: T.DoubleSide,
    })
    const stripes = material({ vertexColors: true, metalness: 0.43, roughness: 0.3, side: T.DoubleSide })
    const smoked = new T.MeshPhysicalMaterial({
      color: 0x111b22,
      metalness: 0.41,
      roughness: 0.17,
      clearcoat: 1,
      clearcoatRoughness: 0.11,
      envMapIntensity: 1.28,
      side: T.DoubleSide,
    })
    const tail = material({ color: 0xff2232, emissive: 0xff0313, emissiveIntensity: 2, roughness: 0.22 })
    const front = flat(new T.Color(2.4, 2.52, 2.6))
    const plate = flat(white, { map: plateTexture() })
    this.tail = tail
    this.lacquer = lacquer
    this.materials.push(lacquer, stripes, smoked, tail, front, plate)
    const heightLine = [
      [-1, -0.2],
      [-0.953, -0.162],
      [-0.82, -0.116],
      [-0.52, -0.082],
      [-0.33, -0.065],
      [0, -0.071],
      [0.31, -0.041],
      [0.52, 0.009],
      [0.67, 0.022],
      [0.81, 0.006],
      [0.965, 0],
      [1, -0.045],
    ]
    const widthLine = [
      [-1, 0.835],
      [-0.974, 0.922],
      [-0.89, 0.969],
      [-0.74, 0.989],
      [-0.58, 0.994],
      [-0.38, 0.965],
      [-0.18, 0.945],
      [0.08, 0.947],
      [0.31, 0.975],
      [0.49, 1],
      [0.65, 1],
      [0.85, 0.986],
      [0.959, 0.954],
      [1, 0.884],
    ]
    const top = z => deck + pathAt(heightLine, z / L) * (truck ? 0.76 : 1)
    const breadth = z => W * pathAt(widthLine, z / L)
    const arch = s.r + 0.06
    function bottom(z) {
      let d = Math.abs(Math.abs(z) - s.wb / 2)
      return d > arch ? low : s.r + Math.sqrt(arch ** 2 - d ** 2)
    }
    let steps = []
    for (let j = 0; j <= 96; j++) steps.push(L * (j / 48 - 1))
    for (let v of [-1, 1])
      for (let u of [-1, 1]) steps.push((v * s.wb) / 2 + u * (arch + 0.002), (v * s.wb) / 2 + u * arch)
    steps.sort((a, b) => a - b)
    const row = z => {
      let w = breadth(z),
        y = top(z),
        b = bottom(z)
      let side = [
        [0, y, z],
        [0.34 * w, y - 0.004, z],
        [0.62 * w, y - 0.014, z],
        [0.676 * w, y - 0.029, z],
        [0.73 * w, y + 0.005, z],
        [0.818 * w, y + 0.013, z],
        [0.89 * w, y - 0.004, z],
        [0.969 * w, y - 0.068, z],
        [0.994 * w, y - 0.103, z],
        [w, y - 0.126, z],
        [w * 0.984, Math.max(b, y - 0.149), z],
        [w * 0.976, Math.max(b, y - 0.187), z],
        [w * 0.969, Math.max(b, y - 0.28), z],
        [w * 0.937, Math.max(b, low + 0.115), z],
        [w * 0.955, b, z],
        [w * 0.79, b - 0.017, z],
      ]
      return [
        ...side
          .slice(1)
          .reverse()
          .map(([x, y, z]) => [-x, y, z]),
        ...side,
      ]
    }
    const outline = steps.map(row)
    const chassis = loft(outline)
    // Omit both door openings from the fixed shell. The removable curved skins
    // use the same edges, revealing the inner sills if a side impact tears one off.
    const sides = [[], []],
      fixed = [],
      indices = chassis.index.array
    const cols = outline[0].length
    for (let i = 0; i < indices.length; i += 3) {
      const f = indices[i],
        j = Math.floor(f / cols),
        k = f % cols
      const doorRow = steps[j] >= -0.833 && steps[j] < 0.728
      const dest = doorRow && k < 6 ? sides[0] : doorRow && k >= cols - 7 ? sides[1] : fixed
      dest.push(f, indices[i + 1], indices[i + 2])
    }
    for (let j = 0; j < 2; j++) {
      const skin = chassis.clone().setIndex(sides[j])
      door[j].put(skin, white)
      const a = j ? 1 : -1
      trim.round(dark, a * W * 0.777, deck * 0.541, 0, 0.053, deck * 0.68, 1.66, 0.018)
      trim.round(black, a * W * 0.425, deck + 0.038, 0.272, 0.532, 0.283, 0.173, 0.07, quat(0.15))
      trim.round(dark, a * W * 0.425, deck + 0.205, 0.311, 0.322, 0.205, 0.152, 0.036)
      trim.box(black, a * W * 0.881, low + 0.058, 0, 0.183, 0.133, 1.644)
    }
    body.put(chassis.setIndex(fixed), white)
    for (let k of [-1, 1]) {
      const rows = steps.map(z =>
        [
          [0.023, 0.196],
          [0.219, 0.232],
        ].map(pair => pair.map(v => [k * W * v, top(z) + 0.0035 - v * 0.011, z]))
      )
      if (!truck) for (let j of [0, 1]) stripe.put(loft(rows.map(r => r[j])), 0x11131b)
    }
    // Body ends, sculpted nose and rear valance.
    body.round(white, 0, (deck + low) / 2 - 0.053, L - 0.154, 1.823 * W, deck - low - 0.109, 0.31, 0.102)
    body.round(
      white,
      0,
      (top(-L) + low) / 2 - 0.026,
      -L + 0.174,
      1.84 * W,
      top(-L) - low - 0.056,
      0.35,
      0.095
    )
    trim.round(black, 0, low + 0.025, 0, 1.62 * W, 0.13, L * 1.875, 0.054)
    for (let sign of [-1, 1]) {
      for (let j of [-1, 1]) {
        let z = (j * s.wb) / 2
        trim.tube(black, sign * (s.track / 2 - 0.117), s.r, z, s.r + 0.037, 0.057, axle, 36)
        const arc = []
        for (let i = 0; i <= 36; i++) {
          let a = (PI * i) / 36,
            Z = z + Math.cos(a) * arch
          arc.push(
            [0, 0.025, 0.048].map((r, k) => [
              sign * (breadth(Z) * (0.971 + k * 0.013)),
              s.r + Math.sin(a) * (arch + r),
              Z + Math.cos(a) * r,
            ])
          )
        }
        const archGeo = loft(arc)
        ;(truck ? stripe : body).put(archGeo, truck ? dark : white)
      }
      trim.round(black, sign * W * 0.92, low + 0.003, 0, 0.141, 0.098, s.wb - 2 * arch - 0.018, 0.03)
      trim.box(dark, sign * W * 0.991, low + 0.063, 0.03, 0.019, 0.016, s.wb - 2 * arch - 0.1)
      let panel = door[sign > 0 ? 1 : 0]
      trim.bar(
        black,
        new V(sign * W * 0.927, low + 0.107, -0.76),
        new V(sign * W * 0.948, low + 0.107, 0.683),
        0.009,
        5
      )
      const start = -s.wb * 0.29,
        end = s.wb * 0.24
      for (let Z of [start, end]) {
        const x = sign * breadth(Z)
        trim.bar(black, new V(x * 0.987, top(Z) - 0.13, Z), new V(x * 0.925, low + 0.1, Z + 0.045), 0.009)
      }
      const x = sign * breadth(end - 0.17)
      panel.round(black, x * 0.981, top(end) - 0.216, end - 0.169, 0.043, 0.045, 0.211, 0.021)
      panel.round(0x969493, x * 0.997, top(end) - 0.217, end - 0.17, 0.029, 0.021, 0.163, 0.01)
      panel.bar(
        black,
        new V(sign * W * 0.785, belt + 0.055, -0.603),
        new V(sign * W * 1.055, belt + 0.124, -0.549),
        0.041
      )
      panel.round(
        white,
        sign * W * 1.043,
        belt + 0.154,
        -0.564,
        0.236,
        0.127,
        0.211,
        0.061,
        quat(0, -sign * 0.23)
      )
      panel.round(
        black,
        sign * W * 1.045,
        belt + 0.133,
        -0.537,
        0.241,
        0.077,
        0.188,
        0.034,
        quat(0, -sign * 0.23)
      )
      shine.round(
        0x678090,
        sign * W * 1.045,
        belt + 0.153,
        -0.453,
        0.182,
        0.081,
        0.013,
        0.006,
        quat(0, -sign * 0.23)
      )
      for (let k = 0; k < 3; k++)
        trim.box(
          black,
          sign * breadth(-0.969 + k * 0.061) * 0.981,
          top(-1) - 0.243,
          -0.969 + k * 0.061,
          0.018,
          0.112,
          0.027,
          quat(0.32)
        )
    }
    const frontZ = L * (truck ? -0.58 : supercar ? -0.635 : -0.509),
      rearZ = L * (hatch ? 0.849 : truck ? 0.384 : supercar ? 0.744 : 0.687)
    const roofF = L * (truck ? -0.346 : -0.151),
      roofR = L * (hatch ? 0.695 : truck ? 0.32 : supercar ? 0.18 : 0.291)
    let cabin = [
      [frontZ, top(frontZ) - 0.064, 0.812],
      [frontZ + 0.069, top(frontZ) + 0.017, 0.819],
      [roofF - 0.072, H - 0.072, 0.701],
      [roofF, H - 0.037, 0.693],
      [roofF + 0.126, H - 0.005, 0.688],
      [(roofF + roofR) / 2, H, 0.683],
      [roofR - 0.107, H - 0.007, 0.687],
      [roofR, H - 0.042, 0.7],
      [roofR + 0.078, H - 0.084, 0.725],
      [rearZ - 0.06, top(rearZ) + 0.019, 0.827],
      [rearZ, top(rearZ) - 0.041, 0.843],
    ]
    const cabRow = ([z, y, w]) =>
      [-1, -0.91, -0.77, -0.47, 0, 0.47, 0.77, 0.91, 1].map(f => [W * f * w, y - f * f * 0.048, z])
    glass.put(loft(cabin.slice(0, 4).map(cabRow)))
    rearGlass.put(loft(cabin.slice(7).map(cabRow)))
    trim.round(black, 0, deck - 0.059, 0.081, 1.57 * W, 0.044, 1.787, 0.017)
    const roof = cabin.slice(3, 8).map(([z, y, w]) => [z, y + 0.013, w + 0.015])
    body.put(loft(roof.map(cabRow)), white)
    if (!truck)
      for (let sign of [-1, 1])
        for (let span of [
          [0.023, 0.196],
          [0.219, 0.232],
        ]) {
          stripe.put(
            loft(roof.map(([z, y, w]) => span.map(x => [W * sign * x, y + 0.003 - 0.048 * (x / w) ** 2, z]))),
            0x11131b
          )
        }
    // Curved sail panels, door glass and rubber seals.
    for (let sign of [-1, 1]) {
      const pillar = cabin.map(([z, y, w], k) => {
        const wide = k >= 7 ? (k >= 8 ? 0.192 : 0.127) : 0.071
        return [
          [sign * W * (w - wide), y + 0.009 - 0.048 * ((w - wide) / w) ** 2, z],
          [sign * W * w, y - 0.029, z],
          [sign * W * (w + 0.026), y - 0.058, z],
        ]
      })
      body.put(loft(pillar), white)
      const side = cabin.map(([z, y, w]) => [
        [sign * W * (w + 0.018), y - 0.058, z],
        [sign * W * 0.855, top(z) - 0.049, z],
      ])
      sideGlass[sign > 0 ? 1 : 0].put(loft(side.slice(1, 9)))
      body.put(loft(side.slice(7)), white)
      const from = new V(sign * W * 0.712, H - 0.107, roofR - 0.248),
        to = new V(sign * 0.857 * W, top(0.45) - 0.035, roofR - 0.174)
      trim.bar(black, from, to, 0.038)
      for (let k = 1; k < 9; k++) {
        trim.bar(black, new V(...side[k - 1][1]), new V(...side[k][1]), 0.023)
        trim.bar(black, new V(...side[k - 1][0]), new V(...side[k][0]), 0.014)
      }
    }
    for (let j = 1; j <= 5; j++) {
      const k = j / 6,
        z = mix(roofR + 0.078, rearZ - 0.06, k),
        y = mix(H - 0.084, top(rearZ) + 0.019, k)
      const w = mix(0.53, 0.623, k) * W
      for (let a of [-1, 1]) trim.bar(0x202633, new V(0, y + 0.012, z), new V(a * w, y - 0.005, z), 0.006, 5)
    }
    trim.tube(black, 0, H + 0.019, roofR - 0.14, 0.031, 0.061, undefined, 12)
    trim.round(black, 0, H + 0.042, roofR - 0.13, 0.043, 0.065, 0.141, 0.02, quat(-0.224))
    // Rear lighting, raised lip, boot lock, number plate and quad exhausts.
    const lampY = deck - 0.227
    // Form the lower bumper in several sections for an inset number plate
    // and curved shoulders that catch the highlights from the street.
    const fascia = []
    for (let j = 0; j <= 56; j++) {
      const k = j / 28 - 1,
        x = k * W * 0.902,
        depth = L + 0.038 - 0.109 * k ** 6
      fascia.push([
        [x, low + 0.023, depth - 0.072],
        [x, low + 0.126, depth + 0.005],
        [x, low + 0.178, depth + 0.034],
        [x, low + 0.206, depth + 0.038],
        [x, low + 0.235, depth + 0.012],
        [x, lampY - 0.142, depth - 0.017],
        [x, lampY - 0.11, depth - 0.042],
      ])
    }
    body.put(loft(fascia), white)
    for (let side of [-1, 1]) {
      const X = side * W
      back.bar(
        0x331809,
        new V(X * 0.432, lampY - 0.121, L + 0.025),
        new V(X * 0.384, low + 0.166, L + 0.071),
        0.009,
        6
      )
      back.bar(
        0x612d0f,
        new V(X * 0.428, lampY - 0.124, L + 0.027),
        new V(X * 0.821, lampY - 0.123, L - 0.013),
        0.006,
        5
      )
      for (let j = 0; j < 3; j++)
        back.box(black, X * 0.746, low + 0.202 + j * 0.026, L + 0.066, 0.226, 0.018, 0.024)
      const seg = [
        [X * 0.023, low + 0.121, L + 0.051],
        [X * 0.196, low + 0.121, L + 0.051],
        [X * 0.196, low + 0.218, L + 0.092],
        [X * 0.023, low + 0.218, L + 0.092],
      ]
      if (!truck) stripe.quad(0x151619, ...seg)
    }
    trim.round(0x0d0e13, 0, lampY, L - 0.005, 1.821 * W, 0.245, 0.097, 0.046)
    shine.round(0x30333e, 0, lampY - 0.112, L + 0.017, 1.71 * W, 0.014, 0.028, 0.006)
    for (let a of [-1, 1]) {
      trim.round(0x2a0a13, a * 0.61 * W, lampY, L + 0.037, 0.503 * W, 0.192, 0.03, 0.014)
      for (let j = 0; j < 3; j++) {
        const x = a * (0.451 + 0.162 * j) * W
        trim.round(0x7d0712, x, lampY, L + 0.054, 0.121 * W, 0.171, 0.026, 0.012, quat(0, 0, -0.13 * a))
        for (let side of [-1, 1])
          led.box(white, x + side * 0.041 * W, lampY, L + 0.072, 0.026, 0.153, 0.015, quat(0, 0, -0.13 * a))
        for (let side of [-1, 1])
          led.box(white, x + side * 0.009 * a, lampY + side * 0.068, L + 0.072, 0.099, 0.022, 0.015)
        lights.box(0xff847e, x + 0.04 * a, lampY, L + 0.081, 0.009, 0.119, 0.009, quat(0, 0, -0.13 * a))
      }
      for (let k = 0; k < 3; k++)
        shine.bar(
          chrome,
          new V(a * (0.1 - k * 0.019), lampY + 0.022 - k * 0.014, L + 0.052),
          new V(0, lampY - 0.004 - k * 0.015, L + 0.057),
          0.007
        )
      back.round(0x17181b, a * 0.692 * W, low + 0.194, L + 0.063, 0.367, 0.104, 0.049, 0.019)
      back.box(0xac0d19, a * 0.693 * W, low + 0.209, L + 0.091, 0.263, 0.026, 0.008)
      for (let j = 0; j < 2; j++) {
        const x = a * W * (0.563 + 0.16 * j)
        back.tube(0x8c9195, x, low + 0.041, L - 0.063, 0.079, 0.26, facing, 28)
        back.tube(0x060609, x, low + 0.041, L + 0.071, 0.064, 0.016, facing, 28)
        back.tube(0x18181e, x, low + 0.041, L + 0.082, 0.049, 0.009, facing, 24)
      }
      if (!truck) {
        stripe.box(0x131318, a * 0.109 * W, deck - 0.073, L + 0.005, 0.173 * W, 0.078, 0.01)
        stripe.box(0x15151c, a * 0.109 * W, lampY - 0.196, L + 0.006, 0.173 * W, 0.135, 0.009)
      }
    }
    back.round(black, 0, low + 0.048, L - 0.126, 1.81 * W, 0.192, 0.351, 0.071)
    for (let i = -2; i <= 2; i++)
      back.box(dark, i * 0.185, low - 0.012, L - 0.033, 0.024, 0.138, 0.26, quat(-0.25))
    back.round(black, 0, lampY - 0.232, L + 0.044, 0.648, 0.205, 0.048, 0.019)
    let plateMesh = mesh(base, planeGeo, plate, 0, lampY - 0.23, L + 0.073, false, false)
    plateMesh.scale.set(0.564, 0.158, 1)
    this.plate = plateMesh
    plateMesh.userData.z = plateMesh.position.z
    if (truck) {
      body.box(white, 0, deck + 0.022, L * 0.69, W * 1.67, 0.061, L * 0.524)
      trim.box(black, 0, deck + 0.067, L * 0.69, W * 1.605, 0.06, L * 0.488)
      for (let i = -5; i <= 5; i++) trim.box(dark, i * 0.141, deck + 0.098, L * 0.69, 0.057, 0.024, L * 0.461)
      for (let a of [-1, 1]) {
        trim.bar(
          black,
          new V(a * 0.903, deck + 0.019, L * 0.791),
          new V(a * 0.844, H - 0.194, L * 0.493),
          0.064
        )
        body.bar(white, new V(a * 0.846, H - 0.216, L * 0.492), new V(a * 0.838, deck + 0.01, L * 0.43), 0.06)
        trim.box(dark, a * W * 0.976, low - 0.056, 0.083, 0.192, 0.118, 1.874)
        trim.box(black, a * 0.867, low + 0.175, -L - 0.116, 0.144, 0.51, 0.079)
      }
      trim.bar(black, new V(0.834, H - 0.196, L * 0.493), new V(-0.834, H - 0.196, L * 0.493), 0.071)
      for (let j = -2; j <= 2; j++) {
        trim.tube(black, j * 0.259, H + 0.034, 0.249, 0.12, 0.08, facing, 16)
        lights.tube(white, j * 0.259, H + 0.034, 0.201, 0.094, 0.031, facing, 16)
      }
    }
    if (hatch) {
      for (let a of [-1, 1]) {
        trim.box(black, a * W * 0.501, H + 0.021, 0.493, 0.058, 0.068, L * 1.14)
        stripe.box(black, a * 0.956 * W, low + 0.184, -0.124, 0.043, 0.194, 1.513)
        for (let k = 0; k < 4; k++)
          trim.box(dark, a * (0.26 + 0.087 * k), deck - 0.143, -1.62, 0.052, 0.098, 0.337, quat(0.13))
      }
    }
    if (supercar) {
      for (let a of [-1, 1]) {
        stripe.quad(
          black,
          [a * 0.932 * W, low + 0.091, 0.927],
          [a * 0.973 * W, low + 0.096, 0.126],
          [a * 0.99 * W, belt - 0.101, 0.771],
          [a * 0.975 * W, belt - 0.108, 0.981]
        )
        trim.round(
          black,
          a * W * 0.849,
          deck - 0.29,
          -L + 0.142,
          0.419,
          0.171,
          0.482,
          0.065,
          quat(0.19, -a * 0.17)
        )
        for (let j = 0; j < 3; j++)
          lights.bar(
            white,
            new V(a * 0.764 * W, 0.735, -L + 0.066 + j * 0.072),
            new V(a * 0.92 * W, 0.756, -L + 0.19 + j * 0.072),
            0.019
          )
      }
      for (let j = 0; j < 6; j++)
        trim.box(dark, 0, H - 0.111 - j * 0.025, 0.763 + j * 0.129, 1.311, 0.038, 0.103, quat(0.144))
    }
    const spoilerY = hatch ? H + 0.031 : deck + (supercar ? 0.236 : 0.046),
      spoilerZ = hatch ? rearZ : L - 0.084
    for (let a of [-1, 1]) {
      trim.round(
        black,
        a * W * 0.579,
        spoilerY - (supercar ? 0.125 : 0.049),
        spoilerZ,
        0.058,
        supercar ? 0.245 : 0.113,
        0.16,
        0.022
      )
      trim.round(black, a * W * 0.901, spoilerY + 0.008, spoilerZ, 0.044, 0.094, 0.224, 0.014)
    }
    trim.round(0x15161a, 0, spoilerY, spoilerZ, 1.847 * W, 0.06, 0.22, 0.025, quat(-0.104))
    shine.box(0x3a3941, 0, spoilerY + 0.012, spoilerZ + 0.104, 1.77 * W, 0.013, 0.015)
    led.box(white, 0, deck - 0.07, L + 0.015, 0.328, 0.017, 0.008)
    // Recessed radiator and intake vanes, projector headlights, bonnet vents.
    const ny = top(-L)
    nose.round(black, 0, ny - 0.155, -L + 0.013, 1.76 * W, 0.208, 0.091, 0.045)
    nose.round(black, 0, low + 0.141, -L + 0.011, 1.22 * W, 0.221, 0.112, 0.046)
    nose.round(black, 0, low, -L + 0.046, 1.94 * W, 0.057, 0.267, 0.026)
    for (let m = 0; m < 5; m++) nose.box(0x343741, 0, ny - 0.23 + m * 0.036, -L - 0.036, 0.91, 0.01, 0.015)
    for (let a of [-1, 1])
      shine.bar(chrome, new V(a * 0.109, ny - 0.132, -L - 0.047), new V(0, ny - 0.169, -L - 0.051), 0.008)
    for (let j = -7; j <= 7; j++) nose.box(dark, j * W * 0.071, low + 0.158, -L - 0.048, 0.014, 0.164, 0.013)
    for (let a of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        nose.tube(brushed, a * (0.552 + j * 0.165) * W, ny - 0.156, -L - 0.032, 0.081, 0.028, facing, 20)
        lights.tube(white, a * (0.552 + j * 0.165) * W, ny - 0.156, -L - 0.05, 0.057, 0.018, facing, 20)
      }
      lights.box(white, 0.65 * a * W, ny - 0.071, -L - 0.043, 0.382, 0.018, 0.024)
      nose.round(black, a * 0.766 * W, low + 0.149, -L + 0.013, 0.222, 0.214, 0.063, 0.029)
      for (let j = 0; j < 4; j++)
        trim.box(
          black,
          a * 0.483 * W,
          top(-L * 0.738 + j * 0.063),
          -L * 0.738 + j * 0.063,
          0.236,
          0.013,
          0.036,
          quat(-0.068)
        )
    }
    const add = (batch, mat, id) => {
      const obj = batch.build(base, mat)
      if (!obj) return
      obj.userData.original = obj.geometry.attributes.position.array.slice()
      obj.userData.baseColors = obj.geometry.attributes.color.array.slice()
      this.objects.push(obj)
      if (id) this.panels[id] = obj
    }
    add(body, lacquer)
    add(stripe, stripes)
    add(shine, A.metal)
    add(trim, A.basic)
    add(glass, smoked, 'frontGlass')
    add(rearGlass, smoked, 'rearGlass')
    add(sideGlass[0], smoked, 'leftGlass')
    add(sideGlass[1], smoked, 'rightGlass')
    add(door[0], lacquer, 'left')
    add(door[1], lacquer, 'right')
    add(back, A.metal, 'rear')
    add(nose, A.metal, 'front')
    add(lights, front)
    add(led, tail)
    this.cracks = group(base)
    const [wg, rg] = rimBatches(s, index)
    this.wg = wg
    this.rg = rg
    this.wheels = this.car.wheels.map(w => {
      const pivot = group(base, w.x, s.r, w.z)
      mesh(pivot, wg, A.basic)
      mesh(pivot, rg, A.metal)
      return pivot
    })
    for (let a of [-1, 1]) {
      const flare = mesh(base, planeGeo, A.flare, a * 0.625 * W, lampY, L + 0.104, false, false)
      flare.geometry = planeGeo.clone()
      flare.geometry.setAttribute(
        'color',
        new T.Float32BufferAttribute(Array(4).fill([0.28, 0.001, 0.005]).flat(), 3)
      )
      this.glows.push(flare)
    }
  }
  impact(p, dv, detach, n) {
    const { w, h, l } = this.car.s
    const hit = dent(p, dv, n, w, h, l)
    for (const o of this.objects) if (o.visible) crush(o.geometry, o.userData.original, hit)
    const end = Math.abs(p.z) > l * 0.34
    const id = end ? (p.z > 0 ? 'rear' : 'front') : p.x < 0 ? 'left' : 'right'
    const o = this.panels[id],
      pane = this.panels[id + 'Glass']
    const side = p.x < 0 ? -1 : 1
    o.userData.stress = (o.userData.stress || 0) + Math.max(0, dv - 1.6)
    if (o.visible && o.userData.stress > 3.1) {
      o.rotation.z = side * clamp(o.userData.stress * 0.009, 0.025, 0.11)
      o.position.y = -Math.min(0.165, o.userData.stress * 0.012)
      if (!end) o.rotation.y = side * clamp(o.userData.stress * 0.019, 0, 0.24)
      if (o.userData.stress > (end ? 9.5 : 12.5)) {
        o.visible = false
        if (id === 'rear') this.plate.visible = false
        detach(id, o)
      }
    }
    if (id === 'rear') {
      this.plate.position.z = Math.max(this.plate.userData.z - 0.8, this.plate.position.z - hit.depth * 0.72)
      this.plate.rotation.z = o.rotation.z
    }
    if (pane.visible && o.userData.stress > 3.5) {
      if (o.userData.stress > 10 || !o.visible) {
        pane.visible = false
        for (const c of [...this.cracks.children])
          if (c.name === id) {
            c.geometry.dispose()
            c.removeFromParent()
          }
        return
      }
      let g = pane.geometry.attributes.position
      let near = Infinity,
        centre
      for (let i = 0; i < g.count; i++) {
        let pt = new V().fromBufferAttribute(g, i),
          d = pt.distanceTo(p)
        if (d < near) {
          centre = pt
          near = d
        }
      }
      if (this.cracks.children.length < 6) {
        let b = new Batch()
        for (let j = 0; j < 10; j++) {
          let v = centre.clone()
          for (let k = 0; k < 3; k++) {
            const r = j * 0.628 + Math.random() * 0.5
            const u = v
              .clone()
              .add(
                new V(Math.sin(r) * 0.064, Math.cos(r) * 0.041, -Math.cos(r) * 0.068 * Math.sign(centre.z))
              )
            b.bar(0xb8cdde, v, u, 0.003, 4)
            v = u
          }
        }
        b.build(this.cracks, this.art.light, false, false).name = id
      }
    }
  }
  repair() {
    for (let o of this.objects) {
      o.userData.stress = 0
      o.visible = true
      o.position.set(0, 0, 0)
      o.rotation.set(0, 0, 0)
      let colors = o.geometry.attributes.color
      colors.array.set(o.userData.baseColors)
      colors.needsUpdate = true
      let buf = o.geometry.attributes.position
      buf.array.set(o.userData.original)
      buf.needsUpdate = true
      o.geometry.computeVertexNormals()
    }
    for (let c of this.cracks.children) c.geometry.dispose()
    this.cracks.clear()
    this.plate.visible = true
    this.plate.position.z = this.plate.userData.z
    this.plate.rotation.z = 0
    this.lacquer.color.set(this.car.s.color)
  }
  update(floor = 0) {
    const c = this.car
    this.root.position.copy(c.pos)
    this.root.quaternion.copy(c.rot)
    for (const id of ['rear', 'front']) {
      const panel = this.panels[id]
      if (panel.visible && panel.position.y < -0.01)
        panel.rotation.x = Math.sin(c.sim.time * 13) * 0.012 * clamp(c.kph / 30, 0.1, 1)
    }
    this.shadow.position.set(c.pos.x, floor + 0.022, c.pos.z)
    this.shadow.rotation.set(-half, c.yaw, 0, 'YXZ')
    this.shadow.visible = c.pos.y - floor < 2.8
    this.tail.emissiveIntensity = c.braking ? 5.4 : 1.92
    for (let g of this.glows) {
      g.visible = this.panels.rear.visible && !this.panels.rear.userData.stress
      g.scale.set(c.braking ? 1.06 : 0.68, c.braking ? 0.57 : 0.25, 1)
    }
    this.wheels.forEach((pivot, i) => {
      const w = c.wheels[i]
      pivot.position.y = c.s.r + w.offset + w.defect * 0.063
      pivot.position.z = w.z - Math.sign(w.z) * w.defect * 0.163
      pivot.rotation.set(
        -w.spin,
        w.steer,
        Math.sign(w.x) * w.defect * (0.355 + 0.098 * Math.sin(w.spin)),
        'YZX'
      )
    })
  }
  dispose() {
    this.root.removeFromParent()
    this.shadow.removeFromParent()
    this.root.traverse(o => {
      if (o.geometry && o.geometry !== planeGeo) o.geometry.dispose()
    })
    for (let m of this.materials) {
      m.map?.dispose()
      m.dispose()
    }
  }
}
