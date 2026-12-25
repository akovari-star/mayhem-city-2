import {
  nodes,
  streets,
  remaining,
  across,
  along,
  attach,
  arrival,
  exits as links,
  laneExits,
  turnSide,
  rider,
  lanePosition,
  exitLane,
} from './streets.js'
import { roadWidth, signal, signalCycle, bridge } from './map.js'
import { fleet } from './fleet.js'
import { random } from './sim.js'

// Each state is a directed approach, not just a junction: turning back into
// the incoming street isn't an available exit. Both ends of the bypass face east.
const left = (d, out) => turnSide(d, out) < 0
const right = (d, out) => turnSide(d, out) > 0
const incoming = streets.map(() => [])
for (const e of streets) for (const next of links[e.id]) incoming[next.id].push(e)
const scale = e => (e.coast ? 0.47 : e.fly ? 0.73 : e.lanes === 2 ? 0.97 : 1)
const cost = (d, e) => e.size * scale(e) + (d === e.d ? 0 : left(d, e.d) ? 27 : 14)

for (const n of nodes) {
  n.incoming = streets.filter(e => e.to === n)
  n.lights = !((n.x === 300 || n.x === 400) && !bridge(n.z))
  n.through = n.out.length === 2 && n.out[0].d % 2 === n.out[1].d % 2
}
// A reverse search serves every driver going to the same junction.
// Spread traffic-cost updates over time, including those for offscreen roads.
function routes(goal, roads) {
  const distances = new Float32Array(streets.length).fill(Infinity)
  const queue = goal.incoming.slice()
  const pending = new Uint8Array(streets.length)
  for (const e of queue) distances[e.id] = 0
  for (const e of queue) {
    pending[e.id] = 0
    for (const prev of incoming[e.id]) {
      const value = distances[e.id] + cost(arrival(prev), e) + roads[e.id].delay
      if (value >= distances[prev.id] - 0.01) continue
      distances[prev.id] = value
      if (!pending[prev.id]) {
        pending[prev.id] = 1
        queue.push(prev)
      }
    }
  }
  return distances
}

const length = it => fleet[it.type][2]
export const stoppingLine = (it, node) =>
  Math.max(14.5, roadWidth(it.vert ? node.z : node.x, !it.vert) * 0.5 + 3.1 + length(it) / 2)
const roadState = () => ({ cars: [], load: 0, waiting: 0, wreck: false, delay: 0 })

export class Flow {
  constructor() {
    this.random = random(81047)
    this.roads = streets.map(roadState)
    this.junctions = nodes.map(() => [])
    this.times = nodes.map(n => routes(n, this.roads))
    this.cursor = 0
    this.pedestrians = []
    this.demand = new Float32Array(nodes.length)
  }
  destination(origin) {
    // Mix local journeys and cross-town trips. Do not bind trip lengths
    // or destinations to the player's position or the render distance.
    const local = this.random() < 0.55
    let best = Infinity,
      choice
    for (let j = 0; j < 4; j++) {
      let n
      do n = nodes[Math.floor(this.random() * nodes.length)]
      while (origin.cost[n.id] < 300 || (local && origin.cost[n.id] > 700))
      const demand = this.demand[n.id] + this.random() * 13
      if (demand < best) {
        best = demand
        choice = n
      }
    }
    return choice
  }
  start(it) {
    it.destination = this.destination(it.edge.to)
    it.trips = 0
    if (!it.edge.coast) {
      const space = Math.max(0, remaining(it) - stoppingLine(it, it.edge.to))
      it.speed = Math.min(it.speed, Math.sqrt(space * 8.4))
    }
    it.nextDestination = null
    it.previous = null
    it.crossing = null
  }
  update(vehicles, people = []) {
    this.pedestrians.length = 0
    for (const p of people) if (p.state === 'cross' && !p.doll && !p.jump) this.pedestrians.push(p)
    for (const state of this.roads) {
      state.cars.length = 0
      state.load = state.waiting = 0
      state.wreck = false
    }
    for (const it of vehicles) {
      const e = it.edge,
        state = this.roads[e.id]
      state.cars.push(it)
      state.load += length(it) + 2
      if (it.speed < 1.5 || it.crash) state.waiting++
      if (it.crash) state.wreck = true
    }
    for (const e of streets) {
      const s = this.roads[e.id]
      const fill = s.load / (e.size * e.lanes)
      const delay =
        Math.max(0, fill - 0.12) * 120 +
        Math.max(0, fill - 0.34) * 380 +
        Math.max(0, s.waiting / e.lanes - 1.5) * 12 +
        (s.wreck ? 140 : 0)
      s.delay += 0.065 * (delay - s.delay)
    }
    for (const n of nodes) {
      let volume = 0
      for (const e of n.incoming) volume += (this.roads[e.id].cars.length * 100) / e.size
      this.demand[n.id] += 0.025 * (volume - this.demand[n.id])
    }
    for (let j = 0; j < 3; j++) {
      const n = nodes[this.cursor++ % nodes.length]
      this.times[n.id] = routes(n, this.roads)
    }
    for (const group of this.junctions) {
      for (let i = group.length - 1; i >= 0; i--) {
        const it = group[i],
          c = it.crossing
        if (
          !c ||
          it.crash ||
          (it.edge.to !== c.node &&
            (it.edge.from !== c.node ||
              along(it.x - c.node.x, it.z - c.node.z, it.dir) > 3.2 + length(it) / 2))
        ) {
          group.splice(i, 1)
          it.crossing = null
        }
      }
    }
  }
  route(it, detour = false, options = links[it.edge.id]) {
    const node = it.edge.to
    if (node === it.destination) it.nextDestination ??= this.destination(node)
    const goal = node === it.destination ? it.nextDestination : it.destination
    const table = this.times[goal.id]
    let pick,
      best = Infinity
    for (const e of options) {
      const state = this.roads[e.id]
      const fill = state.load / (e.lanes * e.size)
      const congestion =
        fill * 50 + (state.waiting * 10) / e.lanes + Math.max(0, fill - 0.38) * 720 + state.delay * 0.55
      let score = cost(it.dir, e) + table[e.id] + congestion + this.random() * 44
      if (detour) {
        if (!this.space(it, e)) score += 1000
        if (e === it.plan) score += Math.min(450, it.wait * 14)
      }
      if (state.wreck) score += e.lanes === 1 ? 280 : 75
      if (it.previous === e.to) score += 190
      if (rider(it) && (e.coast || e.fly)) score += 1200
      if (score < best) {
        best = score
        pick = e
      }
    }
    return pick
  }
  leave(it) {
    const node = it.edge.to,
      exit = it.plan
    if (node === it.destination) {
      it.trips++
      it.destination = it.nextDestination ?? this.destination(node)
      it.nextDestination = null
    }
    it.previous = it.edge.from
    it.outer = exitLane(it, exit)
    attach(it, exit)
    it.recheck = 0
  }
  // Reserve room for the whole vehicle beyond the crossing, including
  // a queue on a side street that isn't visible to the forward sensor yet.
  space(it, exit) {
    const offset = lanePosition(it, exit)
    const clearance = roadWidth(exit.d % 2 ? exit.from.x : exit.from.z, !!(exit.d % 2)) * 0.5 + 3 + length(it)
    for (const other of this.roads[exit.id].cars) {
      if (other === it) continue
      const x = other.x - exit.from.x,
        z = other.z - exit.from.z
      const distance = along(x, z, exit.d)
      if (distance < 0 || distance > clearance + length(other) * 0.5) continue
      if (Math.abs(across(x, z, exit.d) - offset) > 2.7) continue
      if (other.crash || other.speed < 2.2 || distance + other.speed * 1.35 < clearance + length(other) / 2)
        return false
    }
    return true
  }
  conflict(it, other) {
    const c = other.crossing
    if (!c || other === it) return false
    const a = it.dir,
      b = it.plan.d
    if (a === c.dir) {
      if (b === c.out) {
        if (b === a) return false
        if (Math.abs(it.offset - c.offset) < 1.9) return false
        return it.plan.lanes === 1 || !other.turn || other.turn.t < 0.55
      }
      // Two lanes may go straight next to one another, or diverge if
      // the vehicle making the turn is in the appropriate lane.
      const delta = it.offset - c.offset
      if (Math.abs(delta) < 2.65)
        return other.turn ? other.turn.t < 0.34 : other.edge.to === c.node && remaining(other) > 6
      if (left(a, b) || right(a, c.out)) return delta > 0
      return delta < 0
    }
    if ((a + 2) % 4 !== c.dir) {
      if (c.out !== b && (right(a, b) || right(c.dir, c.out))) return false
      // A driver already clearing the far half of the box can finish
      // before the next approach gets from its stop line to the conflict.
      if (
        other.speed > 3 &&
        along(other.x - c.node.x, other.z - c.node.z, c.out) > length(other) / 2 &&
        (!other.turn || other.turn.t > 0.76)
      )
        return false
      return true
    }
    return left(a, b) || left(c.dir, c.out)
  }
  // When signals are absent, approaching traffic from the right goes
  // first. If everyone has stopped, the longest-waiting driver goes first.
  yieldRight(it, node) {
    const fromRight = (it.dir + 1) % 4
    for (const e of node.incoming) {
      if (arrival(e) !== fromRight) continue
      for (const o of this.roads[e.id].cars) {
        if (!o.plan || o.crash || o.crossing || o.turn) continue
        const gap = remaining(o) - stoppingLine(o, node)
        if (gap > Math.max(1, o.speed * 2.35) || !this.space(o, o.plan)) continue
        if (o.wait > 2 && it.wait > 2) {
          // A stopped driver on the right may itself be yielding to the
          // opposite stream. Break that cycle without changing anyone's turn.
          if (!this.canEnter(o, node, this.junctions[node.id])) continue
          if (it.wait > o.wait || (it.wait === o.wait && it.id < o.id)) continue
        }
        return true
      }
    }
    return false
  }
  canEnter(it, node, group) {
    if (!this.space(it, it.plan)) return false
    for (const o of group) if (this.conflict(it, o)) return false
    const turningLeft = left(it.dir, it.plan.d)
    if (!turningLeft && it.wait < 1) return true
    const opposite = (it.dir + 2) % 4
    for (const e of node.incoming) {
      if (arrival(e) !== opposite) continue
      for (const o of this.roads[e.id].cars) {
        if (o.crash || o.turn || !o.plan || left(opposite, o.plan.d) === turningLeft) continue
        const gap = remaining(o) - stoppingLine(o, node)
        if (gap > Math.max(0.75, o.speed * 1.65) || !this.space(o, o.plan)) continue
        // At the next green let a left turn through after a full cycle
        // only if the opposing traffic is stopped and can give way.
        const courtesy = turningLeft
          ? it.wait > signalCycle && o.wait >= 1 && !o.crossing
          : o.wait > signalCycle && it.wait >= 1 && !it.crossing
        if (turningLeft !== courtesy) return false
      }
    }
    return true
  }
  gate(it, traffic, reach) {
    const node = it.edge.to
    const gap = reach - stoppingLine(it, node)
    const group = this.junctions[node.id]
    if (!laneExits(it.edge, it.outer).includes(it.plan)) return false
    if (node.through) return true
    const working = node.lights && !traffic.isSignalDown?.(node.x, node.z, it.vert)
    const aspect = signal(node.x, node.z, it.vert, traffic.lightTime)
    const stop =
      working && (aspect === 'red' || (aspect === 'amber' && (it.speed < 1.6 || gap > it.speed ** 2 / 11)))
    if (it.crossing?.node === node) {
      // Held up at the line until the light changed: the permission has expired
      // as long as the bumper can still stop short of the junction itself.
      const expired = stop && gap + 2.7 > it.speed ** 2 / 12
      if (
        (gap <= 0.05 && !expired) ||
        (!stop && (it.speed > 1 || traffic.sim.time - it.crossing.since < 0.6))
      )
        return true
      group.splice(group.indexOf(it), 1)
      it.crossing = null
    }
    if (stop || !this.canEnter(it, node, group) || (!working && this.yieldRight(it, node))) return false
    if (gap <= Math.max(0.2, it.speed * 0.15 + it.speed ** 2 / 23)) {
      it.crossing = { node, dir: it.dir, out: it.plan.d, offset: it.offset, since: traffic.sim.time }
      group.push(it)
    }
    return true
  }
}
