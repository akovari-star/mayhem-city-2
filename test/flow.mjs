import assert from 'node:assert/strict'
import { Traffic } from '../src/traffic.js'
import { dt, Physics, R, V } from '../src/sim.js'
import { streets, nodes, attach, remaining, indicator, laneExits, across, dx, dz } from '../src/streets.js'
import { signal, roadWidth } from '../src/map.js'
import { Batch } from '../src/kit.js'
import { paintLaneArrows } from '../src/terrain.js'
import { Flow } from '../src/flow.js'
import { fleet } from '../src/fleet.js'

await R.init()
const sim = new Physics()
sim.box(0, -0.5, 0, 1800, 1, 1600)
sim.step()
const t = new Traffic({ quality: 2 }, sim, { burst() {}, scatter() {} })
const initial = t.flow
t.flow = new Flow()
const player = {
  pos: new V(475, 0.5, 675),
  vel: new V(),
  s: { l: 4.7, w: 2 },
  front: new V(0, 0, -1),
  kph: 0,
}
let flow = t.flow
function road(x, z, d) {
  const e = streets.find(a => a.from.x === x && a.from.z === z && a.d === d)
  assert.ok(e)
  return e
}
function driver(x, z, d, plan) {
  const it = {
    id: 10000 + d,
    x,
    z,
    type: 'sedan',
    speed: 0,
    desired: 12,
    local: true,
    outer: false,
    wait: 0,
    yaw: (d * Math.PI) / 2,
    change: 0,
    panic: 0,
    y: 0,
  }
  attach(it, road(d % 2 ? Math.sign(x) * 100 : 0, d % 2 ? 0 : Math.sign(z) * 100, d))
  flow.start(it)
  it.plan = road(0, 0, plan)
  return it
}
// Read the actual world-space arrowhead triangles, including rotation
// on east/west and southbound roads. Verify both the lane and its exits.
let markings = 0
for (const e of streets) {
  if (e.lanes < 2) continue
  const marks = new Batch()
  paintLaneArrows(marks, e)
  const painted = [[], []]
  for (let i = 0; i < marks.i.length;) {
    const j = marks.i[i] * 3
    if (marks.i[i + 3] < marks.i[i] + 3) {
      // Rectangular stem or branch.
      i += 6
      continue
    }
    const p = marks.p
    const x = (p[j] + p[j + 3]) * 0.5
    const z = (p[j + 2] + p[j + 5]) * 0.5
    const offset = across(x - e.to.x, z - e.to.z, e.d)
    const w = roadWidth(e.road, !(e.d % 2))
    assert.ok(offset > 0 && offset < w * 0.5)
    const direction = dx.findIndex((a, k) => a * (p[j + 6] - x) + dz[k] * (p[j + 8] - z) > 0.8)
    painted[Number(offset > w / 4)].push(direction)
    i += 3
  }
  for (const outer of [false, true]) {
    const turns = laneExits(e, outer)
      .map(a => a.d)
      .sort()
    assert.ok(turns.length)
    assert.deepEqual(painted[Number(outer)].sort(), turns)
    if (e.to.out.length > 2) assert.ok(!turns.includes((e.d + (outer ? 1 : 3)) % 4))
    markings++
  }
}
assert.ok(markings > 700)
const missed = driver(2.16, 55, 0, 3)
const destination = missed.destination
const neighbour = { ...missed, id: 501, x: 6.48, offset: 6.48, outer: true }
missed.local = false
flow.update([missed, neighbour])
t.think(missed, player, 0.1, 0)
assert.equal(missed.outer, false, 'blocked merge')
assert.equal(indicator(missed), 0, 'do not announce an unavailable turn')
missed.z = 35
t.think(missed, player, 0.1, 0)
assert.equal(missed.plan.d, 0, 'continue straight after missing a turn')
assert.equal(missed.destination, destination)
const queued = driver(2.16, 14.55, 0, 1)
queued.wait = 29
flow.update([queued])
t.lightTime = 12
t.think(queued, player, 0.05, 0)
assert.equal(queued.plan.d, 1)
assert.equal(indicator(queued), -1, 'hold the left signal through a long red')
console.log(markings, 'marked lanes checked, missed turn and queue signals passed')
const north = driver(2.16, 14.55, 0, 0)
const west = driver(14.55, -2.16, 1, 1)
const south = driver(-2.16, -14.55, 2, 2)
const node = north.edge.to
const gate = it => flow.gate(it, t, remaining(it))
flow.update([north])
t.lightTime = 12
assert.equal(gate(north), false, 'red light')
t.lightTime = 8.6
assert.equal(gate(north), false, 'do not set off on amber')
t.lightTime = 1
assert.ok(gate(north))
assert.ok(north.crossing)
north.z = 8
t.lightTime = 12
assert.ok(gate(north), 'finish a committed crossing')
assert.equal(gate(west), false, 'wait for conflicting traffic to clear')
north.z = -20
flow.leave(north)
flow.update([north])
assert.equal(north.crossing, null)
t.lightTime = 1
const left = driver(2.16, 14.55, 0, 1)
flow.update([left, south])
assert.equal(gate(left), false, 'left turns must yield to oncoming traffic')
t.isSignalDown = () => true
flow.update([west, left])
assert.equal(gate(left), false, 'yield to the right if lights are out')
t.isSignalDown = undefined
const car = driver(2.16, 14.55, 0, 0)
const queue = { ...north, z: -9 }
flow.update([car, queue])
assert.equal(gate(car), false, 'do not block the intersection even on green')
car.destination = node
flow.update([car])
car.plan = flow.route(car)
const next = car.nextDestination
assert.notEqual(next, node)
assert.equal(car.destination, node)
flow.leave(car)
assert.equal(car.destination, next)
assert.equal(car.trips, 1)
assert.ok(nodes.every(n => flow.times[n.id].every(Number.isFinite)))
const zebra = driver(2.16, 23, 0, 0)
zebra.speed = 9
flow.update([zebra], [{ x: 2.16, y: 0, z: 16, state: 'cross', vertical: false, dir: 1, speed: 1.3 }])
t.think(zebra, player, 0.05, 0)
assert.ok(zebra.braking, 'brake for a crossing pedestrian')
flow.update([])
console.log('Signal phases, priority, pedestrian crossing, exit space and destination handoff passed')

// Long runs use the actual fixed-step physics and both traffic update rates.
// Keep the camera at the same outer junction that exhibited gridlock.
flow = t.flow = initial
const duration = process.argv.includes('--long') ? 600 : 20
const drivers = t.vehicles.slice()
assert.ok(new Set(drivers.map(o => o.destination)).size > 120)
const last = drivers.map(o => ({ goal: o.destination, trips: o.trips, edge: o.edge, x: o.x, z: o.z }))
const flowByDirection = [0, 0, 0, 0]
let turns = 0
let peak = 0,
  passing = 0,
  entries = 0,
  lingering = 0
for (let step = 0; step < duration / dt; step++) {
  t.step(dt, player, 0)
  sim.step()
  if (step % 10 !== 0) continue
  for (const o of drivers) {
    const log = last[o.id]
    assert.ok(Math.hypot(o.x - log.x, o.z - log.z) < 5, 'driver moved discontinuously')
    if (o.trips !== log.trips) {
      assert.equal(o.trips, log.trips + 1)
      assert.equal(o.edge.from, log.goal)
      assert.notEqual(o.destination, log.goal)
      log.goal = o.destination
      log.trips = o.trips
    }
    assert.equal(o.destination, log.goal)
    if (log.edge !== o.edge) {
      if (!log.edge.coast) assert.equal(o.edge.from, log.edge.to)
      if (!o.edge.coast && Math.abs(o.x) < 250 && Math.abs(o.z) < 250) {
        flowByDirection[o.dir]++
        if (step > (duration - 60) / dt) passing++
      }
      log.edge = o.edge
    }
    if (o.plan && !o.turn && remaining(o) < 30) {
      assert.ok(laneExits(o.edge, o.outer).includes(o.plan), 'approach from a permitted lane')
      if (log.announced) assert.equal(o.plan, log.announced, 'changed direction after signalling')
      if (o.plan.d !== o.dir) log.announced = o.plan
    }
    if (o.turn || log.announced) {
      if (o.edge === log.announced) {
        log.announced = null
      } else {
        const side = Math.sign(across(dx[o.plan.d], dz[o.plan.d], o.dir))
        assert.equal(indicator(o), side, 'signal disagrees with actual turn')
        assert.equal(o.plan, log.announced, 'turn must match the approach signal')
        if (o.turn && !log.turn) {
          assert.equal(
            Math.sign(across(o.turn.x - o.x, o.turn.z - o.z, o.dir)),
            side,
            'turn target lies on the wrong side'
          )
          turns++
        }
      }
    }
    log.turn = o.turn
    if (o.crossing && log.crossing !== o.crossing) {
      const c = o.crossing
      if (c.node.lights) assert.notEqual(signal(c.node.x, c.node.z, !(c.dir % 2), t.lightTime), 'red')
    }
    log.crossing = o.crossing
    // Nobody drives into a junction while the crossing direction has green, and
    // hardly anyone is still in the middle of it.
    const n = o.edge.to
    if (n.lights && !n.through && !o.cop && !o.crash) {
      const reach = fleet[o.type][2] / 2
      const ahead = Math.max(
        Math.abs(o.x - Math.sin(o.yaw) * reach - n.x) - roadWidth(n.x, true) / 2,
        Math.abs(o.z - Math.cos(o.yaw) * reach - n.z) - roadWidth(n.z, false) / 2
      )
      const against = signal(n.x, n.z, !o.vert, t.lightTime) === 'green'
      if (ahead < 0 && log.ahead >= 0 && log.to === n) {
        entries++
        assert.ok(!against, 'drove into the junction against the lights')
      }
      if (ahead < 0 && against && o.speed > 1) lingering++
      log.ahead = ahead
      log.to = n
    }
    log.x = o.x
    log.z = o.z
  }
  if ((step + 10) % 6000 === 0 || step + 10 === duration / dt) {
    const centre = drivers.filter(o => Math.abs(o.x) < 250 && Math.abs(o.z) < 250).length
    const outer = drivers.filter(o => Math.abs(o.x) > 450 || Math.abs(o.z) > 650).length
    const load = Math.max(...streets.filter(e => e.size === 100).map(e => flow.roads[e.id].cars.length))
    const trips = drivers.reduce((sum, o) => sum + o.trips, 0)
    const waiting = drivers.filter(o => o.wait > 30).length
    peak = Math.max(peak, load)
    console.log({ seconds: Math.round(sim.time), centre, outer, trips, waiting, load })
    assert.ok(centre >= 175 && centre < 535 && outer < 665, 'traffic lost its citywide balance')
    assert.ok(load < 30, 'a single street filled up')
    assert.ok(waiting < drivers.length * 0.06, 'queues failed to clear')
  }
}
assert.equal(drivers.length, t.vehicles.length)
for (const it of drivers) assert.equal(t.vehicles[it.id], it)
assert.ok(flowByDirection.every(n => n > 0))
if (duration >= 600) {
  assert.ok(passing > 200)
  assert.ok(drivers.filter(o => o.trips > 0).length > drivers.length * 0.92)
  assert.ok(drivers.filter(o => o.trips > 1).length > drivers.length * 0.7)
}
assert.ok(turns > 0)
assert.ok(entries > 500, 'junction entries are counted')
assert.ok((lingering * dt * 10) / entries < 0.1, 'crossing traffic clears the junction before the green')
console.log({ entries, lingering: +(lingering * dt * 10).toFixed(1) })
console.log({ turns, flowByDirection, peak, passing, completed: drivers.filter(o => o.trips).length })
sim.queue.free()
sim.world.free()
