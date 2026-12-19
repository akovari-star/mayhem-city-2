import { decimal } from './i18n.js'
import { roadsX, roadsZ, bridge, causeway } from './map.js'
import { clamp } from './sim.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const edges = []
const vertex = (x, z) => ({ x, z, links: [] })
function link(a, b, flyover = false) {
  const cost = distance(a, b)
  a.links.push({ next: b, cost })
  b.links.push({ next: a, cost })
  edges.push({ a, b, flyover, lengthSq: cost * cost })
}

// Streets with the same coordinates on the map needn't connect in 3D.
// A crossing below the flyover is not an exit from the flyover.
const grid = roadsX.map(x => roadsZ.map(z => vertex(x, z)))
const node = (x, z) => grid[x / 100 + 5][z / 100 + 7]
for (const x of roadsX)
  for (const z of roadsZ) {
    if (z < 700) link(node(x, z), node(x, z + 100))
    if (x === 500 || (x === 300 && !bridge(z))) continue
    if (z === -300 && x >= -400 && x < 300) continue
    link(node(x, z), node(x + 100, z))
  }
link(node(-400, -300), node(300, -300), true)
let previous = node(-500, 600)
for (const { x, z } of causeway) {
  const current = vertex(x, z)
  link(previous, current)
  previous = current
}
link(previous, node(-500, -600))
link(node(500, 0), vertex(593, 0))

function nearest(p) {
  let match,
    best = Infinity
  for (const edge of edges) {
    const { a, b, lengthSq, flyover } = edge
    const dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq, 0, 1)
    const x = a.x + dx * t,
      z = a.z + dz * t
    let d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (p.x > -400 && p.x < 300 && Math.abs(p.z + 300) < 7) {
      if (flyover !== (p.y || 0) > 1.65) d += 640
    }
    if (d < best) {
      best = d
      match = { x, z, edge }
    }
  }
  return match
}

// A* with projected start and finish points, including trips that end
// between junctions. No map data or route service is fetched at runtime.
export function route(from, to) {
  const start = nearest(from),
    end = nearest(to)
  const path = []
  if (start.edge !== end.edge) {
    const open = new Set([start.edge.a, start.edge.b])
    const cost = new Map(),
      via = new Map()
    for (let n of open) cost.set(n, distance(n, start))
    while (open.size) {
      let current,
        best = Infinity
      for (let p of open) {
        const score = cost.get(p) + distance(p, end)
        if (score < best) {
          current = p
          best = score
        }
      }
      if (current === end.edge.a || current === end.edge.b) {
        for (let n = current; n; n = via.get(n)) path.unshift({ x: n.x, z: n.z })
        break
      }
      open.delete(current)
      for (let link of current.links) {
        const next = link.next,
          newCost = cost.get(current) + link.cost
        if (newCost >= (cost.get(next) ?? Infinity)) continue
        cost.set(next, newCost)
        via.set(next, current)
        open.add(next)
      }
    }
  }
  const points = [
    { x: from.x, z: from.z },
    { x: start.x, z: start.z },
    ...path,
    { x: end.x, z: end.z },
    { x: to.x, z: to.z },
  ]
  const metres = points.slice(1).reduce((s, p, i) => s + distance(p, points[i]), 0)
  return { points, metres }
}
export const units = m => (m >= 1000 ? decimal(m / 1000) + ' km' : Math.round(m) + ' m')
export function line(g, points, width) {
  g.save()
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  points.forEach(({ x, z }, i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
  g.strokeStyle = '#06293d'
  g.lineWidth = width * 1.53
  g.stroke()
  g.strokeStyle = '#34eaff'
  g.lineWidth = width
  g.stroke()
  g.restore()
}
