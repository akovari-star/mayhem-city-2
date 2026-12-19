// The market on the corner of Crown Boulevard. A cobbled lane climbs from
// the cross street at the first junction to an upper market square. A
// service ramp on the far side leads down to the southern street, so the
// square has two ways out. Stalls, crates, a trolley and a cable drum sit
// where a careless driver can start something. Nothing moves until it is
// touched: every body starts asleep, and every outcome is left to physics.
import { T, Batch, PI, half, quat, canvas, tile, material } from './kit.js'
import { R, Q, random, upYaw } from './sim.js'

export const MARKET = {
  // The lane rises from the pavement edge of the cross street towards the square.
  lane: { x0: 24, x1: 44, z0: 8.8, z1: 54, y0: 0.105, y1: 3.2 },
  square: { x0: 12, x1: 92, z0: 54, z1: 74, y: 3.2 },
  ramp: { x0: 62, x1: 76, z0: 74, z1: 94.8, y0: 3.2, y1: 0.105 },
  // Domino starts at the top of the lane, facing down towards the junction.
  start: { x: 34, z: 67, y: 3.2, yaw: 0 },
  centre: { x: 34, z: 34 },
  // A pole-mounted camera at the bottom of the lane looks up the slope.
  cctv: [
    { x: 47.5, y: 10, z: 9.4, name: 'Market camera' },
    { x: 20.5, y: 9.5, z: 78.5, name: 'Square camera' },
  ],
}

// Height of the market surface at (x, z), or null outside it.
export function marketHeight(x, z) {
  const { lane, square, ramp } = MARKET
  if (x >= lane.x0 && x <= lane.x1 && z >= lane.z0 && z <= lane.z1)
    return lane.y0 + ((lane.y1 - lane.y0) * (z - lane.z0)) / (lane.z1 - lane.z0)
  if (x >= square.x0 && x <= square.x1 && z >= square.z0 && z <= square.z1) return square.y
  if (x >= ramp.x0 && x <= ramp.x1 && z >= ramp.z0 && z <= ramp.z1)
    return ramp.y0 + ((ramp.y1 - ramp.y0) * (z - ramp.z0)) / (ramp.z1 - ramp.z0)
  return null
}
// Pitch of the lane, for objects that rest on the slope.
const laneTilt = () => {
  const { lane } = MARKET
  return -Math.atan2(lane.y1 - lane.y0, lane.z1 - lane.z0)
}

function cobbles() {
  const r = random(77)
  return tile(
    canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#3c3a38'
      g.fillRect(0, 0, w, h)
      const rows = 16,
        size = h / rows
      for (let j = 0; j < rows; j++) {
        const shift = (j % 2) * size * 0.5
        for (let i = -1; i < rows + 1; i++) {
          const x = i * size + shift + (r() - 0.5) * 3,
            y = j * size + (r() - 0.5) * 3
          const tone = 92 + r() * 58
          g.fillStyle = `rgb(${tone + 8},${tone},${tone - 10 + r() * 12})`
          g.beginPath()
          g.roundRect(x + 2, y + 2, size - 4 - r() * 3, size - 4 - r() * 3, 7)
          g.fill()
          g.fillStyle = 'rgba(255,255,255,0.07)'
          g.fillRect(x + 5, y + 4, size * 0.45, 2)
        }
      }
      // Worn wheel tracks and a few darker, damp stones.
      g.fillStyle = 'rgba(20,18,16,0.16)'
      for (let k = 0; k < 40; k++) g.fillRect(r() * w, r() * h, size, size)
    })
  )
}
function stone() {
  const r = random(91)
  return tile(
    canvas(256, 256, (g, w, h) => {
      g.fillStyle = '#8f8576'
      g.fillRect(0, 0, w, h)
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 5; i++) {
          const tone = 120 + r() * 50
          g.fillStyle = `rgb(${tone + 14},${tone + 4},${tone - 12})`
          g.fillRect(i * 52 + (j % 2) * 26 + 2, j * 32 + 2, 48, 28)
        }
    })
  )
}

export class Market {
  constructor(city) {
    this.city = city
    const { sim, stage } = city
    this.root = new T.Group()
    stage.scene.add(this.root)
    const top = new Batch(),
      side = new Batch(),
      rail = new Batch()
    const surfaces = []
    const cobble = { grip: 0.94, wetLoss: 0.34, name: 'cobble' }
    // A sloped slab. Its top face is the drivable surface and its sides are
    // the retaining walls.
    const slope = (x0, x1, z0, z1, ya, yb, thick = 3.6) => {
      const w = x1 - x0,
        dz = z1 - z0,
        dy = yb - ya
      const pitch = -Math.atan2(dy, dz),
        len = Math.hypot(dz, dy) + 0.4
      const q = quat(pitch)
      const ny = Math.cos(pitch),
        nz = Math.sin(pitch)
      const cx = x0 + w / 2,
        cy = (ya + yb) / 2 - (ny * thick) / 2,
        cz = (z0 + z1) / 2 - (nz * thick) / 2
      const c = sim.world.createCollider(
        R.ColliderDesc.cuboid(w / 2, thick / 2, len / 2)
          .setTranslation(cx, cy, cz)
          .setRotation(q)
          .setFriction(0.9)
      )
      surfaces.push(c)
      top.box(0xffffff, cx, cy, cz, w, thick, len, q, [0, 0, w / 3.2, len / 3.2])
      return { pitch, q }
    }
    const { lane, square, ramp } = MARKET
    const laneSlab = slope(lane.x0, lane.x1, lane.z0, lane.z1, lane.y0, lane.y1)
    slope(ramp.x0, ramp.x1, ramp.z0, ramp.z1, ramp.y0, ramp.y1)
    // The upper square.
    {
      const w = square.x1 - square.x0,
        d = square.z1 - square.z0,
        h = square.y + 0.4
      const c = sim.world.createCollider(
        R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(square.x0 + w / 2, square.y - h / 2, square.z0 + d / 2)
          .setFriction(0.9)
      )
      surfaces.push(c)
      top.box(0xffffff, square.x0 + w / 2, square.y - h / 2, square.z0 + d / 2, w, h, d, undefined, [0, 0, w / 3.2, d / 3.2])
    }
    for (const c of surfaces) sim.surfaces.set(c.handle, cobble)
    // Parapets: solid where a fall is possible, open where a road joins.
    const wall = (x0, x1, z0, z1, y, h = 0.92) => {
      const w = Math.max(0.3, x1 - x0),
        d = Math.max(0.3, z1 - z0)
      sim.box(x0 + w / 2, y + h / 2, z0 + d / 2, w, h, d)
      side.box(0xffffff, x0 + w / 2, y + h / 2, z0 + d / 2, w, h, d, undefined, [0, 0, w / 4, h / 2])
      rail.box(0x2b3138, x0 + w / 2, y + h + 0.03, z0 + d / 2, w + 0.04, 0.06, d + 0.04)
    }
    const y = square.y
    wall(square.x0, lane.x0, square.z0 - 0.3, square.z0, y)
    wall(lane.x1, square.x1, square.z0 - 0.3, square.z0, y)
    wall(square.x0, ramp.x0, square.z1, square.z1 + 0.3, y)
    wall(ramp.x1, square.x1, square.z1, square.z1 + 0.3, y)
    wall(square.x0 - 0.3, square.x0, square.z0, square.z1, y)
    wall(square.x1, square.x1 + 0.3, square.z0, square.z1, y)
    // Lane railings follow the slope where the drop gets serious.
    for (const x of [lane.x0 - 0.15, lane.x1 + 0.15]) {
      const z0 = 22,
        z1 = lane.z1,
        len = z1 - z0
      const y0 = marketHeight(lane.x0 + 0.1, z0),
        y1 = marketHeight(lane.x0 + 0.1, z1 - 0.01)
      const mid = (y0 + y1) / 2 + 0.46
      const q = quat(laneSlab.pitch)
      sim.world.createCollider(
        R.ColliderDesc.cuboid(0.15, 0.46, len / 2)
          .setTranslation(x, mid, (z0 + z1) / 2)
          .setRotation(q)
      )
      side.box(0xffffff, x, mid, (z0 + z1) / 2, 0.3, 0.92, len, q, [0, 0, len / 4, 0.5])
      rail.box(0x2b3138, x, mid + 0.49, (z0 + z1) / 2, 0.34, 0.06, len, q)
    }
    for (const a of [-1, 1]) {
      const x = a < 0 ? ramp.x0 - 0.15 : ramp.x1 + 0.15
      const len = ramp.z1 - ramp.z0
      const q = quat(-Math.atan2(ramp.y1 - ramp.y0, len))
      const mid = (ramp.y0 + ramp.y1) / 2 + 0.46
      sim.world.createCollider(
        R.ColliderDesc.cuboid(0.15, 0.46, len / 2)
          .setTranslation(x, mid, (ramp.z0 + ramp.z1) / 2)
          .setRotation(q)
      )
      side.box(0xffffff, x, mid, (ramp.z0 + ramp.z1) / 2, 0.3, 0.92, len, q, [0, 0, len / 4, 0.5])
    }
    // Market hall gate, striped awnings over the square and a lit sign arch.
    const deco = new Batch()
    for (const x of [lane.x0 - 0.4, lane.x1 + 0.4]) {
      deco.box(0x2a2f36, x, 3.1, 10, 0.34, 6.2, 0.34)
      sim.box(x, 3.1, 10, 0.34, 6.2, 0.34)
    }
    deco.box(0x1d2229, (lane.x0 + lane.x1) / 2, 6.25, 10, lane.x1 - lane.x0 + 1.4, 1.15, 0.3)
    deco.box(0xffc21a, (lane.x0 + lane.x1) / 2, 6.25, 9.82, lane.x1 - lane.x0 + 0.6, 0.8, 0.06)
    for (let i = 0; i < 9; i++) {
      const x = square.x0 + 4 + i * 8.6
      if (x > lane.x0 - 2 && x < lane.x1 + 2) continue
      for (let k = 0; k < 6; k++)
        deco.box(k % 2 ? 0xfff1d6 : [0xe2402a, 0x1a8a73, 0xf2a31a][i % 3], x - 2.5 + k, y + 3.1, 60, 1, 0.08, 5.2, quat(0, 0, 0.12))
      deco.box(0x2a2f36, x - 3, y + 1.5, 57.6, 0.12, 3, 0.12)
      deco.box(0x2a2f36, x + 3, y + 1.5, 57.6, 0.12, 3, 0.12)
    }
    // Camera poles, so the replay angle has a visible home.
    for (const cam of MARKET.cctv) {
      const ground = marketHeight(cam.x, cam.z) ?? 0.1
      deco.box(0x2a2f36, cam.x, (cam.y + ground) / 2, cam.z, 0.16, cam.y - ground, 0.16)
      deco.box(0xeceff1, cam.x, cam.y + 0.1, cam.z, 0.26, 0.24, 0.52)
      deco.box(0x15191e, cam.x, cam.y + 0.1, cam.z + 0.27, 0.16, 0.14, 0.04)
    }
    const art = stage.art
    this.cobble = material({ map: cobbles(), roughness: 0.88, metalness: 0.02, vertexColors: true })
    this.stone = material({ map: stone(), roughness: 0.93, vertexColors: true })
    top.build(this.root, this.cobble, false, true)
    side.build(this.root, this.stone)
    rail.build(this.root, art.basic)
    deco.build(this.root, art.basic)
    this.props(city)
  }
  props(city) {
    const block = city.blocks.find(b => b.x === 50 && b.z === 50)
    this.block = block
    const tilt = laneTilt()
    const put = (type, x, z, yaw = 0, opt = {}) => {
      const y = marketHeight(x, z) ?? 0.11
      const onLane = z < MARKET.lane.z1 && z > MARKET.lane.z0 && x > MARKET.lane.x0 && x < MARKET.lane.x1
      // Tilt about the world X axis so every object sits flat on the slope.
      const q = onLane ? new Q().setFromEuler(new T.Euler(tilt, yaw, 0, 'XYZ')) : upYaw(yaw)
      return city.prop(block, type, x, z, yaw, { y: y + 0.005, q, market: true, tilted: onLane, ...opt })
    }
    this.items = []
    const keep = it => (this.items.push(it), it)
    // Stall rows along both sides of the lane face the cobbled centre.
    const rows = [14, 20.5, 27, 33.5, 40, 46.5]
    rows.forEach((z, i) => {
      keep(put(i % 2 ? 'stall' : 'fruit', 26.4, z, -half))
      keep(put(i % 2 ? 'fruit' : 'stall', 41.6, z + 1.6, half))
    })
    // Orange crates: stacked beside the top stalls and in a heap mid-lane.
    const stack = (x, z, n, yaw = 0) => {
      for (let k = 0; k < n; k++) {
        const it = put('crate', k < 2 ? x + (k - 0.5) * 0.68 : x, z, yaw)
        if (k >= 2) it.y += 0.375
        keep(it)
      }
    }
    stack(28.6, 51.4, 3)
    stack(39.6, 49.6, 2, 0.3)
    stack(33.6, 41, 2, 0.15)
    stack(35.2, 30.5, 2, -0.2)
    stack(32.2, 19.5, 3, 0.1)
    // The trolley and the cable drum wait on the level square at the top.
    keep(put('cart', 31.2, 55.6, 0))
    keep(put('drum', 37.6, 56.2, 0))
    // Café tables and bins at the foot of the lane.
    keep(put('bin', 25.6, 10.6))
    keep(put('bin', 42.4, 10.6))
    keep(put('board', 36.8, 11.8, PI))
    for (const [x, z] of [
      [16.6, 16],
      [16.6, 24],
      [20.8, 20],
      [20.8, 28],
      [20.8, 36],
    ])
      keep(city.prop(block, 'table', x, z, 0, { market: true }))
    // A barrier left by the council's resurfacing crew on the square.
    keep(put('barrier', 48, 58.5, 0.1))
    for (const it of this.items) it.group = it.lid
  }
}
