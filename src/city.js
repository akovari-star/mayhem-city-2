import { t } from './i18n.js'
import { interiorAtlas, furnish } from './interiors.js'
import { Coast } from './coast.js'
import { T, Batch, PI, half, quat, group, letteredCanvas, material } from './kit.js'
import { TAU, upYaw, random } from './sim.js'
import { roadsX, roadsZ, roadWidth, bridge } from './map.js'
import { signUV } from './surfaces.js'
import { windowUV } from './windows.js'
import { alleySides, backs, wallColor, wallKind } from './alleys.js'
import { Terrain } from './terrain.js'
import { Plants } from './plants.js'
import { Market } from './market.js'
const white = 0xffffff,
  ivory = 0xffedd4,
  grey = 0x9ca5ab,
  steel = 0x3c4651,
  ink = 0x1d2534
const canopies = [0x398577, 0xf43e22, 0x1098a9, 0xe39c23, 0xda3331, 0x102e3d, 0xefe9d4, 0xa5222c]
function adverts() {
  return letteredCanvas(1024, 1024, (g, w) => {
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(0, i * 256)
      g.beginPath()
      g.rect(0, 0, w, 256)
      g.clip()
      const bg = g.createLinearGradient(0, 0, w, 256)
      bg.addColorStop(0, ['#f63524', '#0b3651', '#621668', '#0a7e73'][i])
      bg.addColorStop(1, ['#ae0a22', '#1bc5ca', '#ff6159', '#72aa3e'][i])
      g.fillStyle = bg
      g.fillRect(0, 0, w, 256)
      g.fillStyle = ['#ffd230', '#ffbe3d', '#ffc434', '#fafad2'][i]
      g.beginPath()
      g.arc(823, 131, 157, 0, TAU)
      g.fill()
      if (i === 1 || i === 2) {
        g.fillStyle = '#192242'
        for (let n = 0; n < 6; n++) g.fillRect(638, 134 + n * 14, 402, 2 + n * 1.6)
        for (let k = 0; k < 2; k++) {
          g.save()
          g.translate(733 + k * 199, 112 - k * 58)
          g.rotate(k ? 0.33 : -0.36)
          g.fillRect(-6, 0, 12, 290)
          for (let j = 0; j < 7; j++) {
            g.save()
            g.rotate(j * 0.91)
            g.beginPath()
            g.moveTo(0, 0)
            g.quadraticCurveTo(57, -49, 104, 28)
            g.quadraticCurveTo(48, -6, 0, 5)
            g.fill()
            g.restore()
          }
          g.restore()
        }
      } else {
        g.save()
        g.translate(831, 130)
        g.rotate(0.26)
        g.fillStyle = i ? '#ef5f24' : '#9b2518'
        g.beginPath()
        g.roundRect(-91, -176, 182, 354, 35)
        g.fill()
        g.fillStyle = '#fff5cd'
        g.font = 'italic 900 87px Barlow'
        g.textAlign = 'center'
        g.rotate(-half)
        g.fillText(t(i ? 'JUICED' : 'FIZZ!'), 0, 29, 312)
        g.restore()
      }
      g.fillStyle = '#fff5da'
      g.font = 'italic 900 150px Barlow'
      g.fillText(t(['FIZZ!', 'SUNSET', 'AFTERDARK', 'JUICED'][i]), 37, 158, 586)
      g.font = '700 41px "Barlow Condensed"'
      g.fillText(
        t(
          [
            'NOW WITH ADDED REGRET',
            'BAY • BEACH • RESORT',
            'THE NIGHT IS YOUNG. ARE YOU?',
            'TECHNICALLY A FRUIT',
          ][i]
        ),
        51,
        213,
        570
      )
      g.restore()
    }
  })
}
const isPark = (x, z) =>
  [
    [0, 200],
    [100, 100],
    [-200, -200],
    [-400, 300],
    [200, -400],
    [400, 0],
    [-100, 500],
    [-400, -600],
  ].some(p => p[0] === x && p[1] === z)
export class City {
  constructor(stage, sim) {
    this.stage = stage
    this.art = stage.art
    this.sim = sim
    this.terrain = new Terrain(sim, stage)
    this.coast = new Coast(stage, sim)
    this.root = group(stage.scene)
    this.plants = new Plants(stage)
    this.blocks = []
    this.props = []
    this.pois = []
    this.interior = interiorAtlas()
    this.advert = material({ map: adverts(), emissive: 0x240e05, vertexColors: true })
    this.lawns = new Batch()
    this.walks = new Batch()
    const broadBatches = new Map()
    for (let x of roadsX.slice(0, -1))
      for (let z of roadsZ.slice(0, -1)) {
        const key = Math.floor(x / 200) + ',' + Math.floor(z / 200)
        if (!broadBatches.has(key))
          broadBatches.set(key, { f: Array.from({ length: 8 }, () => new Batch()), b: new Batch() })
        this.block(x, z, broadBatches.get(key))
      }
    for (const { f, b } of broadBatches.values()) {
      b.build(this.root, this.art.basic)
      f.forEach((v, i) => v.build(this.root, this.art.facades[i]))
    }
    this.lawns.build(this.root, this.art.grass, false)
    this.walks.build(this.root, this.art.pave, false)
    this.signals()
    this.boardwalk()
    this.market = new Market(this)
    this.near = []
  }
  translate() {
    for (const mat of [this.art.signs, this.art.backs, this.advert, this.interior]) mat.map.redraw()
  }
  boardwalk() {
    const pier = { x: 562, z: 0, pier: true, props: [], buildings: [], detail: null }
    this.blocks.push(pier)
    for (const a of [-1, 1]) {
      const put = (type, x, z, yaw = a === 1 ? PI : 0) => this.prop(pier, type, x, z * a, yaw, { y: 0.039 })
      put('bin', 528.6, 6.45)
      put('fruit', 539, 7.66)
      put('bench', 543, 9.3)
      put('stall', 553.4, 8.52)
      put('table', 565.6, 7.93)
      put('table', 568.3, 9.4)
      put('board', 536, 6.37, -half)
      put('bin', 559, 6.67)
      put('bench', 582.4, 6.26)
      put('paint', 578, 6.91)
      put('lamp', 585, 10.48)
    }
  }
  prop(block, type, x, z, yaw = 0, opt = {}) {
    // A stable identity, so events and replays can refer to it.
    const pt = { type, x, z, yaw, q: upYaw(yaw), y: 0.11, block, lid: 'prop:' + this.props.length, ...opt }
    block.props.push(pt)
    this.props.push(pt)
    return pt
  }
  block(x, z, { f, b }) {
    let r = random((x + 760) * 3943 + (z + 854) * 9143)
    const block = { x: x + 50, z: z + 50, props: [], buildings: [], detail: null, park: isPark(x, z) }
    // The corner block on Crown Boulevard holds the market lane and square.
    const market = (block.market = x === 0 && z === 0)
    this.blocks.push(block)
    const left = x + roadWidth(x, true) / 2,
      right = x + 100 - roadWidth(x + 100, true) / 2,
      top = z + roadWidth(z, false) / 2,
      bottom = z + 100 - roadWidth(z + 100, false) / 2
    const centre = Math.hypot(x + 50, z + 50)
    const prop = (...args) => this.prop(block, ...args)
    for (let j = 0; j < 4; j++) {
      const yaw = [-half, half, PI, 0][j]
      if (x === 300 && j >= 2) continue
      const vertical = j < 2
      const axis = j === 0 ? left : j === 1 ? right : j === 2 ? top : bottom
      const along = vertical ? z : x
      const put = (type, t, d = 1, meta = {}, rot = yaw) => {
        // Keep the lane mouth and the service ramp exit clear.
        if (market && ((j === 2 && t > 19 && t < 49) || (j === 3 && t > 56 && t < 82))) return
        const s = j === 0 || j === 2 ? 1 : -1
        return prop(type, vertical ? axis + d * s : along + t, vertical ? along + t : axis + d * s, rot, meta)
      }
      const palm =
        x === 300 || x === 400 || x === -500 || x === 0 || x === -100 || z === 0 || z === -100 || r() > 0.56
      for (let i = 0; i < 5; i++) {
        let t = 15 + i * 17.65 + r() * 3
        if (x === -200 && z === 0 && j === 0 && Math.abs(t - 68) < 6) continue
        put(
          palm ? 'palm' : 'tree',
          t,
          1.44,
          { scale: palm ? 0.87 + r() * 0.61 : 0.68 + r() * 0.45 },
          r() * TAU
        )
        if (i === 1 || i === 3) put('lamp', t - 3, 0.58)
        if (i === 2) put('hydrant', t + 3, 0.83)
        if (i % 2 === 0) put('meter', t + 4.9, 0.61)
      }
      if (x === 300) {
        for (let i = 0; i < 7; i++) put('bench', 16 + i * 11, 5)
        continue
      }
      put('bin', 23, 1.15)
      put('post', 77, 1.2)
      put('speed', 44, 1)
      if (r() < 0.48) put('shelter', 59, 1.79)
      else {
        put('bench', 58, 1.8)
        put('board', 61, 1.6)
      }
      if (r() < 0.42 || (x === 0 && z === 0 && j === 0)) {
        put('fruit', 28, 3)
        put('stall', 35, 3.8)
      } else if (r() < 0.64) {
        for (let k = 0; k < 3; k++) put('table', 27 + k * 4, 3.55)
      }
      if (r() < 0.27) put('paint', 70, 1.22)
    }
    if (x === 300 || (x === -200 && z === 0)) return
    if (block.park) {
      this.lawns.floor(white, x + 50, 0.157, z + 50, 64, 65, 0, [0, 0, 7, 7])
      for (let k = 0; k < 2; k++)
        this.walks.floor(0xffe6c1, x + 50, 0.173 + k * 0.001, z + 50, k ? 6 : 70, k ? 70 : 6, 0, [
          0,
          0,
          k ? 1 : 12,
          k ? 12 : 1,
        ])
      b.tube(0xcebead, x + 50, 0.37, z + 50, 6.17, 0.54, undefined, 36)
      b.tube(0x47cbd6, x + 50, 0.658, z + 50, 5.86, 0.037, undefined, 36)
      b.tube(0xf1dfbc, x + 50, 1.58, z + 50, 0.85, 2.1, undefined, 16)
      b.tube(0xf8eacf, x + 50, 2.56, z + 50, 2.16, 0.27, undefined, 24)
      // A moulded coping, scalloped spillway and small brass spouts.
      for (const [radius, height, bead, color] of [
        [6.05, 0.654, 0.119, 0xded1b7],
        [5.87, 0.675, 0.051, 0x948364],
        [2.12, 2.69, 0.105, 0xe6d7b6],
        [0.98, 0.823, 0.109, 0xcfbe9c],
      ]) {
        b.put(new T.TorusGeometry(radius, bead, 6, 56), color, x + 50, height, z + 50, 1, 1, 1, quat(half))
      }
      for (let j = 0; j < 24; j++) {
        const a = (j * PI) / 12,
          cos = Math.cos(a),
          sin = Math.sin(a)
        b.box(
          j % 2 ? 0xe1d6be : 0xcfc1a8,
          x + 50 + 6.46 * sin,
          0.243,
          z + 50 + 6.46 * cos,
          1.66,
          0.15,
          0.57,
          quat(0, a)
        )
        b.ball(0xc69b58, x + 50 + 1.12 * sin, 2.69, z + 50 + 1.12 * cos, 0.092, 0.084, 0.093, undefined, 6)
      }
      this.sim.add(this.cylinder(x + 50, z + 50))
      block.fountain = true
      for (let k = 0; k < 32; k++) {
        let a = k * 2.39,
          d = 11 + r() * 20
        const px = x + 50 + Math.sign(Math.cos(a)) * Math.max(4.4, Math.abs(Math.cos(a) * d)),
          pz = z + 50 + Math.sign(Math.sin(a)) * Math.max(4.4, Math.abs(Math.sin(a) * d))
        prop('tree', px, pz, a, { scale: 0.7 + r() * 0.63 })
        if (k % 2 === 0) prop('bench', px + 2, pz, a)
        else prop('bush', px + 1, pz + 1, a)
      }
      return
    }
    if ((x === -300 && z === 400) || (x === 100 && z === -200) || (x === -500 && z === -300)) {
      block.site = true
      for (let k = 0; k < 10; k++) {
        prop('barrier', x + 19 + k * 6, z + 12, 0)
        prop('scaffold', x + 18 + k * 6, z + 68, 0)
        prop('fence', x + 85, z + 24 + 5 * k, half)
        prop('paint', x + 15 + r() * 65, z + 15 + r() * 66)
      }
      b.box(yellowCrane, x + 22, 29, z + 50, 1.2, 58, 1.2)
      b.box(yellowCrane, x + 41, 56, z + 50, 60, 1.2, 1.2)
      b.box(0x333333, x + 70, 45, z + 50, 0.07, 21, 0.07)
      b.box(steel, x + 70, 33.8, z + 50, 3, 1, 1)
      for (let k = 0; k < 13; k++) b.box(0xc66711, x + 22, 2 + k * 4.4, z + 50, 1.36, 0.18, 1.36)
      this.sim.box(x + 22, 29, z + 50, 1.2, 58, 1.2)
      for (let k = 0; k < 4; k++) {
        b.box(grey, x + 42, 3.6 + k * 3.35, z + 76, 49, 0.46, 13)
        this.sim.box(x + 42, 3.6 + k * 3.35, z + 76, 49, 0.46, 13)
      }
      for (let k = 0; k < 6; k++)
        for (let j of [71, 81]) {
          b.box(grey, x + 20 + k * 9, 6.54, z + j, 0.54, 13.18, 0.54)
          this.sim.box(x + 20 + k * 9, 6.54, z + j, 0.54, 13.18, 0.54)
        }
      return
    }
    const station =
      (x === -100 && z === 100) ||
      (x === 200 && z === -100) ||
      (x === 400 && z === 500) ||
      (x === -400 && z === -300)
    if (station) {
      block.station = true
      b.box(0xf9eedc, x + 50, 5.3, z + 65, 43, 0.86, 23)
      b.box(0xe3331b, x + 50, 5.51, z + 65, 43.32, 0.37, 23.32)
      this.sim.box(x + 50, 5.3, z + 65, 43, 0.86, 23)
      for (let i = -1; i <= 1; i++)
        for (let j of [-1, 1]) {
          let X = x + 50 + i * 15,
            Z = z + 65 + j * 7
          this.sim.box(X, 2.5, Z, 0.47, 5, 0.47)
          b.box(white, X, 2.5, Z, 0.47, 5, 0.47)
          prop('pump', X, Z + 1.6)
        }
    }
    for (let i = 0; i < 4; i++) {
      const rightSide = i % 2,
        lower = i >= 2
      if (lower && station) continue
      if (market && i !== 1) continue
      const streetX = rightSide ? right : left,
        streetZ = lower ? bottom : top
      const dirX = rightSide ? 1 : -1,
        dirZ = lower ? 1 : -1
      const gapX = 5.8 + r() * 2.2,
        gapZ = 5.4 + r() * 2.5
      const w = Math.abs(streetX - x - 50) - gapX - 2 - r() * 2.8,
        d = Math.abs(streetZ - z - 50) - gapZ - 2 - r() * 2.8
      const X = streetX - dirX * (gapX + w * 0.5),
        Z = streetZ - dirZ * (gapZ + d * 0.5)
      const tower = r() < (centre < 210 ? 0.51 : centre < 450 ? 0.34 : 0.145)
      let style = tower ? Math.floor(r() * 3) : 3 + Math.floor(r() * 5)
      let floors = tower ? 10 + Math.floor(r() ** 1.55 * (centre < 350 ? 27 : 16)) : 2 + Math.floor(r() * 7)
      let shop = Math.floor(r() * 16),
        poster = r() < 0.17,
        vertical = r() < 0.136 ? 24 + Math.floor(r() * 4) : null
      if (x === -100 && z === 0 && i === 1) {
        style = 3
        floors = 5
        vertical = 25
        poster = false
        shop = 7
      }
      if (x === 0 && z === 0 && i === 0) {
        style = 5
        floors = 7
        vertical = 24
        shop = 6
        poster = false
      }
      if (x === -100 && z === -100 && i === 3) {
        style = 4
        floors = 4
        shop = 1
        poster = true
        vertical = null
      }
      if (x === 0 && z === -100 && i === 2) {
        style = 6
        floors = 3
        shop = 0
        poster = true
        vertical = null
      }
      if (x === 0 && z === -100 && i === 0) {
        style = 0
        floors = 21
      }
      if (x === -100 && z === -100 && i === 1) {
        style = 1
        floors = 18
      }
      if (x === -100 && z === -200 && i === 1) {
        style = 2
        floors = 37
      }
      if (x === 0 && z === -200 && i === 2) {
        style = 0
        floors = 16
      }
      if (station) {
        style = 5
        floors = 1
        shop = 4
        poster = false
      }
      const showroom = shop === 3,
        open = shop === 4 || showroom || shop === 6 || shop === 13 || shop === 1
      const H = 4.96 + floors * 3.43
      const az = lower ? 0 : PI,
        ax = rightSide ? half : -half
      const data = {
        x: X,
        z: Z,
        w,
        d,
        style,
        H,
        shop,
        ax,
        az,
        open,
        poster,
        vertical,
        seed: (r() * 100000) | 0,
      }
      block.buildings.push(data)
      for (const side of backs(data)) {
        const { yaw, width, door } = side
        const sin = Math.sin(yaw),
          cos = Math.cos(yaw)
        b.plane(wallColor[wallKind(data)], side.x + sin * 0.02, 2.3, side.z + cos * 0.02, width, 4.4, yaw)
        // The lamp above the back door.
        this.stage.lamps.add(side.x + cos * door + sin * 1.2, side.z - sin * door + cos * 1.2, 9, 1.15)
      }
      if (open) {
        this.sim.box(X, (H + 4.26) / 2, Z, w, H - 4.26, d)
        this.sim.box(X - dirX * (w / 2 - 0.17), 2.21, Z, 0.34, 4.42, d)
        this.sim.box(X, 2.21, Z - dirZ * (d / 2 - 0.17), w, 4.42, 0.34)
        for (let j of [-1, 1]) {
          this.sim.box(X + dirX * (w / 2 - 0.22), 2.2, Z + j * (d / 2 - 0.28), 0.53, 4.4, 0.53)
          this.sim.box(X + j * (w / 2 - 0.28), 2.2, Z + dirZ * (d / 2 - 0.22), 0.53, 4.4, 0.53)
        }
        for (let k = 0; k < 2; k++) {
          let span = k ? w : d,
            n = Math.ceil(span / 4.5)
          for (let j = 0; j < n; j++) {
            let offset = ((j + 0.5 - n / 2) * span) / n
            prop('glass', X + (k ? offset : dirX * w * 0.5), Z + (k ? dirZ * d * 0.5 : offset), k ? az : ax, {
              span: span / n,
            })
          }
        }
        for (let k = -1; k <= 1; k++) {
          if (showroom) {
            prop('display', X + k * 7, Z, ax + 0.48, {
              y: 0.205,
              color: [0xb9411f, 0x3672ac, 0xe9b720][k + 1],
            })
          } else {
            for (let j of [-1, 1]) {
              prop(shop === 4 ? 'shelf' : 'dining', X + k * 6, Z + j * 5, az, {
                y: 0.155,
                guest: shop !== 4 && k !== 0 ? j * k : 0,
              })
              if (shop !== 4)
                prop('dining', X + j * (w * 0.5 - 2.35), Z + k * 4.65, ax, {
                  y: 0.155,
                  guest: k === 0 ? -j : 0,
                })
            }
          }
          prop('counter', X + k * 3.73, Z - dirZ * (d * 0.5 - 2.27), az, {
            y: 0.155,
            shop,
            guest: k === 0 ? 1 : 0,
          })
        }
      } else this.sim.box(X, H / 2, Z, w, H, d)
      // Each wall has independent UV scale, so floors stay aligned across setbacks.
      const wall = f[style],
        tint = new T.Color().setHSL(0.07 + r() * 0.07, r() * 0.29, 0.83 + r() * 0.17)
      function shell(y0, y1, W, D) {
        for (let a of [-1, 1]) {
          wall.plane(tint, X, (y0 + y1) / 2, Z + (a * D) / 2, W, y1 - y0, a > 0 ? 0 : PI, [
            0,
            0,
            Math.round(W / (style < 3 ? 2.45 : 3.72)) / 4,
            (y1 - y0) / 27.44,
          ])
          wall.plane(tint, X + (a * W) / 2, (y0 + y1) / 2, Z, D, y1 - y0, a * half, [
            0,
            0,
            Math.round(D / (style < 3 ? 2.45 : 3.72)) / 4,
            (y1 - y0) / 27.44,
          ])
        }
        b.box(style < 3 ? steel : ivory, X, y1, Z, W + 0.22, 0.47, D + 0.22)
      }
      const step = H > 45 && r() > 0.29
      if (step) {
        shell(4.6, H - 13.72, w, d)
        shell(H - 13.72, H, w - 4, d - 4)
        if (r() < 0.42) b.tube(steel, X, H + 6, Z, 0.14, 18, undefined, 5)
      } else shell(4.6, H, w, d)
      b.box(steel, X, H + 0.95, Z, w * 0.43, 1.89, d * 0.34)
      b.box(grey, X + 3, H + 1.9, Z, w * 0.21, 0.65, d * 0.31)
      for (let j of [-1, 1]) b.box(grey, X - w * 0.31, H + 0.74, Z + 4 * j, 2.2, 1.45, 3.8)
      b.box(0xc1b8a7, X, 4.52, Z, w + 0.53, 0.5, d + 0.53)
      if (open) {
        b.box(0x666466, X - dirX * (w / 2 - 0.17), 2.21, Z, 0.34, 4.42, d)
        b.box(0x5c5350, X, 2.21, Z - dirZ * (d / 2 - 0.17), w, 4.42, 0.34)
        b.box(0xafa79a, X, 0.13, Z, w, 0.045, d)
        for (let j = -1; j <= 1; j++) b.box(0xffe6a1, X, 4.23, Z + 6 * j, w * 0.85, 0.061, 0.29)
      } else b.box(0x1d3039, X, 2.26, Z, w - 0.04, 4.54, d - 0.04)
      if (style < 3) {
        for (let a of [-1, 1])
          for (let n of [-1, 1])
            b.box(
              style === 1 ? 0x293744 : 0xc7d7dc,
              X + a * (w * 0.5 - 0.12),
              H * 0.5,
              Z + n * (d * 0.5 - 0.12),
              0.42,
              step ? H - 12 : H,
              0.42
            )
      }
    }
  }
  cylinder(x, z) {
    return R.ColliderDesc.cylinder(0.32, 6.08).setTranslation(x, 0.32, z)
  }
  signals() {
    for (let x of roadsX)
      for (let z of roadsZ) {
        if ((x === 300 || x === 400) && !bridge(z)) continue
        let b = this.blocks.find(
          b => b.x === (x === 500 ? 450 : x + 50) && b.z === (z === 700 ? 650 : z + 50)
        )
        for (let a of [-1, 1]) {
          const X = x + a * (roadWidth(x, true) * 0.5 + 0.71),
            Z = z + a * (roadWidth(z, false) * 0.5 + 0.71)
          this.prop(b, 'signal', X, Z, a === 1 ? 0 : PI, { vertical: true, cx: x, cz: z })
          this.prop(b, 'signal', X, z - a * (roadWidth(z, false) * 0.5 + 0.71), a === 1 ? half : -half, {
            vertical: false,
            cx: x,
            cz: z,
          })
        }
      }
  }
  detail(block) {
    const root = (block.detail = group(this.root))
    const b = new Batch(),
      g = new Batch(),
      t = new Batch(),
      s = new Batch(),
      wall = new Batch(),
      l = new Batch(),
      ad = new Batch(),
      interiors = new Batch(),
      shadow = new Batch()
    const A = this.art
    for (const building of block.buildings) {
      const { x, z, w, d, H, style, shop, ax, az, open, poster, vertical, seed } = building
      alleySides(building, wall, b, l)
      if (open) furnish({ x, z, w, d, ax, az, shop }, b, s, l, interiors)
      let r = random(seed),
        modern = style < 3
      const frame = modern ? 0x839399 : [0xe7d8ba, 0xbca694, 0xf0f0eb, 0xe7dac8, 0xf0d4ac][style - 3]
      shadow.floor(white, x, 0.134, z, w * 1.48, d * 1.48)
      for (let j = 0; j < 2; j++) {
        const yaw = j ? az : ax,
          width = j ? w : d,
          len = j ? d : w
        let X = x + Math.sin(yaw) * len * 0.5,
          Z = z + Math.cos(yaw) * len * 0.5
        for (let batch of [b, g, t, s, l, ad]) batch.frame(X, 0, Z, yaw)
        const n = Math.ceil(width / 4.5),
          span = width / n
        for (let i = 0; i < n; i++) {
          let u = (i + 0.5 - n / 2) * span
          if (!open) {
            // The same split as the two signs above.
            const right = i >= n / 2,
              k = right ? i - Math.ceil(n / 2) : i
            g.plane(0xeef4f8, u, 1.98, 0.024, span, 3.71, 0, windowUV(right ? (shop + 5) % 16 : shop, k % 2))
            b.box(steel, u, 1.84, 0.072, 0.077, 3.5, 0.075)
            b.box(ink, u, 2.98, 0.077, span, 0.086, 0.091)
            b.box(frame, u, 0.27, 0.12, span, 0.34, 0.23)
          }
          b.box(open ? steel : frame, u - span / 2, 2.18, 0.066, open ? 0.11 : 0.32, 4.37, 0.28)
          if (!modern && i % 2 === 1 && style === 4) {
            for (let f = 0; f < 3 && f * 3.43 + 8 < H; f++) {
              b.box(0xa6a198, u, 5.46 + f * 3.43, 0.41, 0.82, 0.59, 0.79)
              for (let k = 0; k < 4; k++) b.box(ink, u, 5.27 + f * 3.43 + k * 0.096, 0.82, 0.65, 0.033, 0.026)
            }
          }
        }
        b.box(frame, width * 0.5, 2.2, 0.068, 0.36, 4.4, 0.39)
        for (let i = 0; i < n; i++) {
          let u = (i + 0.5 - n / 2) * span
          if (open) {
            l.box(0xffe7ac, u, 4.1, -2, 0.157, 0.052, 3.54)
            b.box(steel, u, 3.416, -0.085, span, 0.081, 0.13)
            if (shop === 6 || shop === 13) {
              b.tube(ink, u, 3.53, -1.57, 0.026, 1.36)
              b.tube(0xbd682e, u, 2.96, -1.57, 0.28, 0.18)
              l.tube(0xffd98d, u, 2.855, -1.57, 0.234, 0.06)
            }
          } else {
            b.box(steel, u + 0.24, 1.76, 0.112, 0.024, 2.35, 0.043)
            b.box(steel, u - 0.24, 1.76, 0.112, 0.024, 2.35, 0.043)
            b.box(0xd0d5d9, u - 0.13, 1.32, 0.128, 0.045, 0.36, 0.069)
            b.box(0xd0d5d9, u + 0.13, 1.32, 0.128, 0.045, 0.36, 0.069)
            if (i % 4 === 1 && shop % 3 === 0)
              s.plane(white, u + span * 0.273, 1.64, 0.121, 0.981, 1.31, 0, signUV(12))
          }
        }
        b.box(ink, 0, 4, 0.162, width, 1.15, 0.42)
        for (let k of [-1, 1]) {
          const id = k < 0 ? shop : open ? shop : (shop + 5) % 16
          s.plane(white, k * width * 0.239, 4, 0.39, Math.min(width * 0.44, 8.2), 1.045, 0, signUV(id))
          if ((!modern && style !== 6) || r() < 0.21) {
            const stripes = shop % 3 !== 0,
              n = stripes ? 21 : 1
            for (let i = 0; i < n; i++) {
              let v = k * width * 0.246 + ((i + 0.5 - n / 2) * width * 0.453) / n
              const c = i % 2 === 0 ? canopies[id % 8] : 0xffefcf
              b.box(c, v, 3.228, 1.027, (width * 0.454) / n, 0.111, 1.66, quat(0.305))
              b.box(c, v, 2.89, 1.804, (width * 0.454) / n, 0.197, 0.09)
            }
          }
        }
        if (!modern) {
          b.box(frame, 0, 4.95, 0.18, width + 0.68, 0.279, 0.64)
          b.box(frame, 0, H - 0.34, 0.17, width + 0.74, 0.27, 0.68)
          b.box(steel, 0, H - 0.66, 0.106, width + 0.38, 0.091, 0.41)
          for (let i = 0; i <= 4; i++)
            b.box(frame, (i / 4 - 0.5) * width, H * 0.5 + 2.18, 0.085, 0.44, H - 4.38, 0.29)
          if (style === 5 || style === 7) {
            for (let i = -1; i <= 1; i++)
              for (let k = 0; k < 5 && k * 3.43 + 8 < H; k++) {
                let u = i * width * 0.28,
                  y = 5.03 + k * 3.43
                b.box(frame, u, y, 0.76, width * 0.21, 0.206, 1.72)
                b.box(steel, u, y + 1, 1.51, width * 0.21, 0.086, 0.08)
                t.box(0x4a7483, u, y + 0.52, 1.51, width * 0.21, 0.91, 0.051)
                for (let m = -2; m <= 2; m++)
                  b.box(steel, u + m * width * 0.051, y + 0.53, 1.51, 0.05, 1, 0.05)
              }
          } else
            for (let k = 1; k < 7 && k * 3.43 + 5 < H; k++)
              b.box(frame, 0, 4.92 + k * 3.43, 0.102, width, 0.152, 0.236)
        } else {
          for (let i = 0; i <= 8; i++)
            b.box(
              style === 1 ? 0x344354 : 0xc1cbd2,
              (i / 8 - 0.5) * width,
              (H + 4.8) * 0.5,
              0.093,
              0.132,
              H - 4.8,
              0.29
            )
          for (let k = 1; k < 6 && k * 13.72 + 6 < H; k++)
            b.box(steel, 0, 4.9 + k * 13.72, 0.096, width, 0.315, 0.29)
        }
        if (vertical !== null && j === 0) {
          let u = (az === 0 ? 1 : -1) * (ax > 0 ? -1 : 1) * (width * 0.28)
          b.box(ink, u, 11.86, 1.94, 0.39, 13.5, 2.84)
          for (let a of [-1, 1]) {
            s.plane(
              white,
              u + a * 0.203,
              11.86,
              1.94,
              13.47,
              2.81,
              quat(0, a * half, -half),
              signUV(vertical)
            )
            l.box(0xffbe43, u + a * 0.183, 11.86, 3.36, 0.063, 13.49, 0.07)
          }
          for (let k = 0; k < 22; k++)
            l.ball(0xffc833, u, 5.91 + k * 0.557, 3.394, 0.087, 0.087, 0.087, undefined, 5)
        }
        if (poster && j === 1) {
          let y = H + 3.42
          b.box(ink, 0, y, 0.025, 20.56, 5.66, 0.47)
          ad.plane(white, 0, y, 0.285, 20.24, 5.34, 0, [0.001, ((r() * 4) | 0) / 4 + 0.002, 0.998, 0.246])
          for (let k of [-1, 0, 1]) b.box(steel, k * 7, y - 2.9, 0, 0.24, 2.37, 0.25)
        }
      }
    }
    if (block.station) {
      s.frame()
      s.plane(white, block.x, 5.26, block.z + 26.7, 9, 1.22, 0, signUV(11))
    }
    b.build(root, A.basic)
    wall.build(root, A.backs, false)
    g.build(root, A.shop, false)
    t.build(root, A.tint, false)
    s.build(root, A.signs, false)
    l.build(root, A.light, false, false)
    interiors.build(root, this.interior, false)
    ad.build(root, this.advert, false)
    shadow.build(root, A.shadow, false, false)
  }
  // all: build everything in range now, behind the title screen.
  update(pos, all = false) {
    this.coast.update(this.sim.time)
    this.art.water.normalMap.offset.set(this.sim.time * 0.023, this.sim.time * 0.037)
    this.near.length = 0
    this.plants.clear()
    const range = this.stage.quality > 0 ? 190 : 135
    let next = null
    for (let block of this.blocks) {
      const d = Math.hypot(block.x - pos.x, block.z - pos.z)
      if (d < range && !block.detail) {
        // One block per picture, the nearest first. Several at once would show
        // as a short stop at every other junction.
        if (all || d < 90) this.detail(block)
        else if (!next || d < next.d) next = { block, d }
      }
      if (block.detail) {
        block.detail.visible = d < range + 25
        if (d > range + 185) {
          block.detail.traverse(o => o.geometry?.dispose())
          block.detail.removeFromParent()
          block.detail = null
        }
      }
      if (d < 260) {
        this.near.push(block)
        for (const it of block.props) {
          if (!it.broken && (it.type === 'tree' || it.type === 'palm'))
            this.plants.add(it.type, it.x, it.y, it.z, it.q, it.scale, Math.hypot(it.x - pos.x, it.z - pos.z))
        }
      }
    }
    if (next) this.detail(next.block)
    this.plants.flush()
  }
}
import { R } from './sim.js'
const yellowCrane = 0xf5ab0b
