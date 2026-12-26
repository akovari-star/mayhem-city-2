import assert from 'node:assert/strict'
import { Traffic } from '../src/traffic.js'
import { R, V, Physics, dt } from '../src/sim.js'
import { exitFor, streets, reportAt } from '../src/streets.js'
import { coolOff, driving, levelOf, offence, unitsFor } from '../src/wanted.js'
import { dent, crush } from '../src/crush.js'
import { BoxGeometry } from 'three/webgpu'
await R.init()
const sim = new Physics()
sim.box(0, -0.5, 0, 1800, 1, 1600)
sim.step()
const stage = { quality: 2 }
const t = new Traffic(stage, sim, { burst() {}, scatter() {} })
const p = {
  pos: new V(2.17, 0.5, 34),
  vel: new V(0, 0, -12),
  front: new V(0, 0, -1),
  kph: 43.2,
  s: { w: 2, l: 4.7 },
  grounded: 4,
  up: new V(0, 1, 0),
}
const game = { sim, traffic: t, redUntil: 0 }
assert.equal(driving(game, p), 'clean')
p.pos.x = -2
assert.equal(driving(game, p), 'wrong way')
p.pos.x = 2
p.vel.z = -98 / 3.6
p.kph = 98
assert.equal(driving(game, p), 'speeding')
p.pos.x = 502
assert.equal(driving(game, p), 'clean')
p.pos.set(2, 0.5, 14)
p.vel.z = -12
p.kph = 43.2
assert.equal(driving(game, p), 'red light')
p.pos.z = 34
assert.equal(coolOff(3, 2, 'clean', false, false, 1), 3)
assert.equal(coolOff(3, 8, 'speeding', false, false, 1), 3)
assert.ok(coolOff(3, 10, 'clean', false, false, 1) < 3)
assert.equal(coolOff(3, 10, 'stopped', false, true, 1), 3)
assert.ok(offence(0, 900, 0.1) < offence(0, 900, 1))
let heat = offence(0, 999999, 10)
assert.equal(levelOf(heat), 1)
let levels = new Set([1])
for (let i = 0; i < 60; i++) {
  heat = offence(heat, 480, 1)
  levels.add(levelOf(heat))
}
assert.equal(heat, 10)
assert.equal(levels.size, 10)
assert.deepEqual(
  Array.from({ length: 11 }, (_, i) => unitsFor(i)),
  [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8]
)
for (const e of streets)
  assert.ok(
    e.to.out.some(a => a.d !== (e.d + 2) % 4),
    'no dead ends'
  )
const report = reportAt(p)
const e = streets.find(a => a.from.x === -100 && a.to.x === 0 && a.to.z === 0)
const unit = { edge: e, cop: true, dir: e.d, role: 'cross' }
assert.equal(exitFor(unit, report, Math.random).d, 3, 'cross a junction then clear it')
assert.ok(unit.crossed)
const oncoming = streets.find(a => a.from.x === 0 && a.from.z === -100 && a.to.z === 0)
assert.notEqual(
  exitFor({ ...unit, edge: oncoming, dir: 2 }, report, Math.random).d,
  2,
  'turn off before entering the suspect road head-on'
)
const original = new Map(t.vehicles.map(o => [o.id, o]))
const count = t.serial
const coords = () => t.patrols.map(o => [o.x, o.z])
const tick = tier => {
  const before = coords()
  t.step(dt, p, tier)
  sim.step()
  t.patrols.forEach((o, j) => {
    assert.ok(
      Math.hypot(o.x - before[j][0], o.z - before[j][1]) <= 4.2,
      'a patrol moved farther than physics permits'
    )
  })
  for (const o of t.cops) assert.equal(original.get(o.id), o)
  assert.equal(t.serial, count)
}
p.vel.set(0, 0, 0)
p.kph = 0
t.report(p, 1)
for (let i = 0; i < 750; i++) tick(1)
assert.equal(t.cops.length, 0)
t.report(p, 2)
for (let i = 0; i < 345; i++) tick(2)
assert.equal(t.cops.length, 0)
for (let i = 0; i < 30; i++) tick(2)
assert.equal(t.cops.length, 1)
let prior = 1,
  last = 0
t.report(p, 10)
for (let i = 0; i < 1930; i++) {
  tick(10)
  if (t.cops.length > prior) {
    assert.ok(i - last > 200, 'staggered response')
    last = i
    prior = t.cops.length
  }
}
assert.equal(t.cops.length, 8)
assert.ok(t.cops.some(o => o.role === 'cross' || o.crossed))
const before = coords()
for (const x of [-700, 502, 0]) {
  p.pos.x = x
  for (const q of [0, 1, 2]) {
    stage.quality = q
    t.arrive(p)
    assert.deepEqual(coords(), before)
    assert.equal(t.vehicles.length, count)
  }
}
t.standDown()
assert.deepEqual(coords(), before)
assert.ok(t.patrols.every(o => !o.cop))
console.log(
  count,
  'persistent vehicles including',
  t.patrols.length,
  'patrols. All ten levels, road rules, delays, routing, continuous positions, travel and recall passed.'
)
// A moving car in any part of the road must not pull the steering into its path.
const patrol = t.patrols[0]
const road = streets.find(a => a.from.x === 0 && a.from.z === 100 && a.d === 0)
Object.assign(patrol, {
  cop: true,
  road: 0,
  edge: road,
  x: 2.17,
  z: 74,
  y: 0,
  yaw: 0,
  offset: 2.17,
  dir: 0,
  vert: true,
  plan: null,
  turn: null,
  coastDir: 0,
  outer: false,
  change: 0,
  speed: 14,
  role: 'tail',
})
t.cells.clear()
p.pos.set(-2, 0.5, 54)
p.vel.set(0, 0, 13)
p.kph = 46.8
t.think(patrol, p, 0.05, 4)
assert.ok(Math.abs(patrol.yaw) < 0.001, 'hold lane when passing oncoming suspect')
p.pos.x = 2.17
const v = patrol.speed
t.think(patrol, p, 0.05, 4)
assert.ok(patrol.speed < v, 'brake for oncoming player in our lane')
p.vel.z = -12
p.pos.z = 67
patrol.speed = 16
t.think(patrol, p, 0.05, 4)
assert.ok(patrol.braking, 'do not shunt a slower driver from behind')
sim.box(2, 1.5, 70, 8, 3, 1)
sim.step()
assert.equal(t.sees(patrol, p, 10), false, 'cannot track through cover')
const geo = new BoxGeometry(2, 1, 4, 10, 5, 20)
geo.translate(0, 0.5, 0)
const attr = geo.attributes.position,
  baseline = attr.array.slice()
const crushAt = dv => crush(geo, baseline, dent(new V(0.8, 0.5, -2), dv, new V(0, 0, -1), 2, 1.4, 4))
const depth = () => Math.max(...attr.array.map((x, i) => Math.abs(x - baseline[i])))
crushAt(5)
const first = depth()
crushAt(18)
assert.ok(first > 0.1 && depth() > first + 0.35)
for (let i = 0; i < attr.count; i++)
  if (baseline[3 * i + 2] > 1) assert.equal(attr.getZ(i), baseline[i * 3 + 2])
console.log('Oncoming, following, cover and cumulative local dents passed.')
sim.queue.free()
sim.world.free()
