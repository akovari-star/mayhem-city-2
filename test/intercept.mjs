import assert from 'node:assert/strict'
import { R, Physics, V, dt } from '../src/sim.js'
import { Traffic } from '../src/traffic.js'
import { reportAt, predict, streets } from '../src/streets.js'
import { arrestRate, arrestTime, coolOff, levelOf } from '../src/wanted.js'
await R.init()
const sim = new Physics()
sim.box(0, -0.5, 0, 1800, 1, 1600)
sim.step()
const t = new Traffic({ quality: 2 }, sim, { burst() {}, scatter() {} })
const p = {
  pos: new V(2.17, 0.5, 34),
  vel: new V(),
  s: { l: 4.7, w: 2 },
  front: new V(0, 0, -1),
  kph: 0,
  up: new V(0, 1, 0),
}
const rear = { x: 2, y: 0, z: 42, sight: true, speed: 0 }
const side = { ...rear, x: 10, z: 34 }
assert.equal(arrestRate(p, [rear]), 0.6)
assert.equal(arrestRate(p, [rear, side]), 1)
assert.equal(arrestRate(p, [rear, { ...side, sight: false }]), 0.6)
assert.equal(arrestRate(p, [{ ...rear, crash: 1 }]), 0)
assert.equal(arrestRate(p, [{ ...rear, y: 6 }]), 0)
p.kph = 5
assert.equal(arrestRate(p, [rear]), 0)
assert.equal(arrestRate(p, [rear, side]), 1)
p.kph = 72
p.vel.z = -20
assert.equal(arrestRate(p, [rear, side]), 0)
const report = reportAt(p)
assert.equal(predict(report, 5).z, -66)
assert.equal(predict(report, 50).z, -166)
assert.equal(report.z, 34)
p.kph = 0
p.vel.z = 0
// Test a real stop with normal traffic. No relocated or preassigned officers.
let heat = 8,
  held = 0
t.report(p, 8)
for (let i = 0; i < 4200 && held < arrestTime; i++) {
  t.step(dt, p, levelOf(heat))
  sim.step()
  const rate = arrestRate(p, t.cops)
  heat = coolOff(heat, sim.time, 'stopped', false, rate > 0, dt)
  held = rate ? held + rate * dt : Math.max(0, held - dt * 2.7)
}
assert.ok(held >= arrestTime, 'normal patrols should reach the reported location and complete the stop')
console.log('Full fleet, stationary traffic stop after', sim.time.toFixed(2), 'seconds')
t.standDown()
const edge = streets.find(e => e.from.x === 100 && e.from.z === 100 && e.d === 0)
const unit = {
  edge,
  dir: 0,
  x: 102.6,
  y: 0,
  z: 76,
  yaw: 0,
  speed: 8,
  cop: true,
  offset: 2.6,
  type: 'police',
  wait: 0,
  plan: null,
  local: true,
}
const queue = { ...unit, z: 57, speed: 0, cop: false, type: 'sedan' }
t.cells.clear()
t.cells.set(65, queue)
assert.ok(t.bypass(unit, p, queue, 8)?.offset < 0, 'use the empty opposing lane')
const oncoming = { ...queue, x: 97.4, z: 30, speed: 13, yaw: Math.PI, dir: 2 }
t.cells.set(1, oncoming)
assert.equal(t.bypass(unit, p, queue, 8), null, 'reject a pass into oncoming traffic')
t.cells.delete(1)
p.pos.set(97.4, 0.5, 40)
p.vel.z = 14
assert.equal(t.bypass(unit, p, queue, 8), null, 'do not swerve towards an oncoming player')
p.pos.set(2, 0.5, 34)
p.vel.z = 0
t.report(p, 8)
unit.role = 'tail'
unit.vert = true
let leftmost = unit.x
for (let i = 0; i < 80; i++) {
  t.think(unit, p, 0.05, 8)
  unit.x -= Math.sin(unit.yaw) * unit.speed * 0.05
  unit.z -= Math.cos(unit.yaw) * unit.speed * 0.05
  leftmost = Math.min(leftmost, unit.x)
  if (Math.abs(unit.z - queue.z) < 4.8) assert.ok(Math.abs(unit.x - queue.x) > 2, 'pass without contact')
}
console.log('Pass', leftmost, unit.x, unit.z)
assert.ok(leftmost < 100 && unit.x > 100 && unit.z < queue.z - 6, 'use opposing lane then merge back')
sim.queue.free()
sim.world.free()
