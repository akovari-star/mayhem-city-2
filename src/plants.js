import { T, Batch, Pool, canvas, quat, PI, geometry } from './kit.js'
import { uniform, positionWorld, cameraPosition, screenCoordinate, vec2, smoothstep } from 'three/tsl'
import { V, TAU, random } from './sim.js'
function palmBlade() {
  return canvas(512, 256, (g, w) => {
    const r = random(100)
    g.fillStyle = '#849844'
    g.beginPath()
    g.moveTo(0, 123)
    g.lineTo(w, 128)
    g.lineTo(0, 133)
    g.fill()
    for (let sign of [-1, 1])
      for (let i = 0; i < 94; i++) {
        let x = i * 4.9 + 15,
          dx = 17 + r() * 27 + (1 - x / w) * 19,
          len = (0.18 + 0.82 * Math.sin((x / w) ** 0.7 * PI) ** 0.7) * (70 + r() * 63)
        if (r() < 0.06) continue
        g.fillStyle = ['#739535', '#557824', '#3e6d25', '#4b822b', '#92a832', '#5b8123', '#366928'][
          Math.floor(r() * 7)
        ]
        g.beginPath()
        g.moveTo(x, 128)
        g.bezierCurveTo(
          x + 14,
          128 + sign * len * 0.63,
          x + dx,
          128 + sign * len * 0.88,
          x + dx + r() * 16,
          128 + sign * len
        )
        g.quadraticCurveTo(x + 19, 128 + sign * len * 0.55, x + 8 + r() * 4, 128)
        g.fill()
      }
  })
}
export function leaves() {
  return canvas(256, 256, g => {
    const r = random(3)
    for (let j = 0; j < 68; j++) {
      let a = r() * TAU,
        d = Math.sqrt(r()) * 95,
        x = 128 + Math.cos(a) * d,
        y = 128 + Math.sin(a) * d
      for (let i = 0; i < 23; i++) {
        let u = x + r() * 41 - 20,
          v = y + r() * 41 - 20
        const l = 22 + (128 - v) * 0.09 + r() * 12
        g.fillStyle = 'hsl(' + (79 + r() * 35) + ' 49% ' + l + '%)'
        g.beginPath()
        g.ellipse(u, v, r() * 6 + 2, r() * 3 + 1, r() * PI, 0, TAU)
        g.fill()
      }
    }
  })
}
function palmGeo(r, quality) {
  let trunk = new Batch(),
    leaves = new Batch(),
    start = new V(0, 0, 0)
  const lean = r() * 0.71,
    k = quality ? 14 : 4
  for (let j = 1; j <= k; j++) {
    const t = j / k,
      end = new V(lean * Math.sin(t * 2), 7 * t, 0)
    trunk.bar(j % 2 ? 0x866952 : 0xa48a68, start, end, 0.207 - t * 0.084, quality ? 8 : 5)
    if (quality) trunk.bar(0x624f3c, end.clone().add(new V(0, -0.067, 0)), end, 0.215 - t * 0.084, 8)
    start = end
  }
  trunk.ball(0x564f28, start.x, 6.97, 0, 0.33, 0.41, 0.35, undefined, 6)
  const count = quality ? 18 : 10
  for (let j = 0; j < count; j++) {
    const a = j * 2.399,
      l = 2.78 + r() * 1.66,
      up = 1.5 + r() * 0.6 - (j / count) * 2.45
    let p = [],
      id = [],
      uv = []
    const N = quality ? 8 : 4
    for (let i = 0; i <= N; i++)
      for (let b = -1; b <= 1; b++) {
        let t = i / N,
          x = t * l * (1.02 - Math.abs(up) * 0.19),
          z = b * 0.69
        const y = t * (up + 2) - t * t * 3.23 - Math.abs(b) * 0.46 * t ** 0.25
        p.push(start.x + Math.cos(a) * x - Math.sin(a) * z, 7 + y, Math.sin(a) * x + Math.cos(a) * z)
        uv.push(t, (b + 1) / 2)
        let k = p.length / 3 - 1
        if (i && b > -1) id.push(k - 4, k - 1, k, k - 4, k, k - 3)
      }
    leaves.put(geometry(p, id, uv), j > count * 0.76 ? 0xc1aa72 : 0xffffff)
  }
  return [trunk.geo(), leaves.geo()]
}
function treeGeo(r, quality) {
  let trunk = new Batch(),
    leaves = new Batch()
  trunk.bar(0x554837, new V(), new V(0.11, 3.54, 0.14), 0.195)
  for (let i = 0; i < (quality ? 10 : 4); i++) {
    let a = i * 2.399,
      u = r() * 1.63 + 0.32,
      h = 6 - u * 1.24 + r() * 0.7,
      x = Math.cos(a) * u,
      z = Math.sin(a) * u
    trunk.bar(0x5c513e, new V(0, 1.4 + r() * 2, 0), new V(x, h, z), 0.093, 5)
    for (let j = 0; j < (quality ? 5 : 3); j++)
      leaves.plane(0xffffff, x, h, z, 3.95, 3.6, quat(r() * 1.8 - 0.9, a + j * 1.18, r() * 1.5))
  }
  return [trunk.geo(), leaves.geo()]
}
export class Plants {
  constructor(stage) {
    const r = random(40),
      root = stage.scene
    this.pools = {}
    // Dither only the fronds and bark between the lens and the player. A
    // toppling palm can otherwise fill the entire view for several seconds.
    const path = uniform(stage.aim).sub(cameraPosition)
    const offset = positionWorld.sub(cameraPosition)
    const along = offset.dot(path).div(path.dot(path).max(0.001))
    const radius = offset.sub(path.mul(along)).length()
    const coverage = smoothstep(1.05, 2.46, radius)
      .max(smoothstep(0.83, 1.03, along))
      .mul(smoothstep(0.59, 1.69, offset.length()))
    const dither = screenCoordinate.xy.dot(vec2(0.754877, 0.56984)).fract()
    const clip = coverage.greaterThan(dither).select(1, 0)
    const trunkMaterial = new T.MeshStandardNodeMaterial({
      roughness: 0.72,
      vertexColors: true,
      alphaTest: 0.4,
    })
    trunkMaterial.opacityNode = clip
    for (const [name, fn, map] of [
      ['palm', palmGeo, palmBlade()],
      ['tree', treeGeo, leaves()],
    ]) {
      const foliage = new T.MeshStandardNodeMaterial({
        map,
        side: T.DoubleSide,
        roughness: 0.91,
        vertexColors: true,
        alphaTest: 0.43,
      })
      foliage.opacityNode = clip
      for (let high of [true, false]) {
        const [trunk, leaf] = fn(r, high)
        this.pools[name + high] = [
          new Pool(root, trunk, trunkMaterial, 420, high),
          new Pool(root, leaf, foliage, 420, high),
        ]
      }
    }
  }
  clear() {
    for (let pair of Object.values(this.pools)) for (let p of pair) p.clear()
  }
  add(name, x, y, z, q, scale, distance) {
    if (distance > 222) return
    for (let p of this.pools[name + (distance < 84)]) p.push(x, y, z, q, scale)
  }
  flush() {
    for (let pair of Object.values(this.pools)) for (let p of pair) p.flush()
  }
}
