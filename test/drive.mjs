import { R, Physics, Car, dt, specs } from '../src/sim.js'
import assert from 'node:assert/strict'
await R.init()
for (let i = 0; i < specs.length; i++) {
  const sim = new Physics()
  sim.box(0, -0.5, 0, 2000, 1, 12000)
  sim.step()
  const car = new Car(sim, i, 0, 0)
  let zero100 = 0,
    top = 0
  for (let f = -100; f < 4500; f++) {
    car.tick({ gas: +(f >= 0), brake: 0, steer: 0, hand: false })
    sim.step()
    if (car.kph >= 100 && !zero100) zero100 = f * dt
    top = Math.max(top, car.kph)
    if (process.env.TRACE && i === 0 && ((f % 50 === 0 && f < 500) || f % 500 === 0))
      console.log(
        f,
        car.kph.toFixed(1),
        car.rpm.toFixed(0),
        car.gear,
        car.pos.y.toFixed(2),
        car.pos.x.toFixed(2),
        car.up.z.toFixed(3)
      )
  }
  console.log(car.s.name, zero100, top.toFixed(1))
  assert.ok(car.pos.y > 0 && car.up.y > 0.95)
  assert.ok(zero100 > 2 && zero100 < 5)
  assert.ok(Math.abs([290, 234, 195, 328][i] - top) < 2)
  if (i === 0) assert.ok(Math.abs(zero100 - 3.5) < 0.055)
  sim.baby = true
  car.reset(0, 0)
  const roll = (steps, gas, brake = 0) => {
    for (let n = 0; n < steps; n++) {
      car.tick({ gas, brake, steer: 0, hand: false })
      sim.step()
      car.read()
      assert.ok(car.kph <= 90.1)
    }
  }
  roll(100, 0)
  roll(300, 1)
  assert.ok(car.kph > 36 && car.kph < 60)
  roll(900, 1)
  assert.ok(car.kph > 85)
  roll(500, 0)
  assert.ok(car.kph < 36)
  roll(500, 0, 1)
  assert.ok(car.speed < 0 && car.kph <= 18.1)
  console.log('Baby mode acceleration, speed cap, coasting and reverse passed for', car.s.name)
  sim.world.free()
  sim.queue.free()
}
const sim = new Physics()
sim.box(0, -0.5, 0, 500, 1, 500)
sim.box(0.7, 1.3, -24, 0.72, 2.6, 0.65)
sim.step()
const car = new Car(sim, 0, 0, 0)
const step = (frames, input = {}) => {
  let maxRoll = 0,
    maxSlip = 0
  for (let j = 0; j < frames; j++) {
    car.tick({ gas: 0, brake: 0, steer: 0, hand: false, ...input })
    sim.step()
    car.read()
    maxRoll = Math.max(maxRoll, Math.abs(car.up.x))
    maxSlip = Math.max(maxSlip, car.sliding)
  }
  return { maxRoll, maxSlip }
}
step(80)
car.body.setLinvel({ x: 0, y: 0, z: -21 }, true)
let contact
car.onImpact = local => {
  contact ??= local
}
step(160)
assert.ok(contact?.x > 0 && contact.z < -1.5, 'impact should be on front right')
assert.ok(car.damage > 0)
assert.ok(car.wheels[1].defect > car.wheels[0].defect)
car.repair()
assert.equal(car.damage, 0)
assert.ok(car.wheels.every(w => w.defect === 0))
car.reset(-50, 0)
step(200, { gas: 1 })
assert.ok(car.up.z > 0, 'squat on launch')
const before = car.kph
step(42, { brake: 1 })
assert.ok(car.up.z < 0 && car.kph < before - 8, 'braking and nose dive')
step(248, { brake: 1 })
assert.ok(car.speed < -2 && car.gear === -1, 'reverse')
car.reset(50, 50)
step(200, { gas: 1 })
const { maxRoll, maxSlip } = step(82, { hand: true, steer: 1 })
assert.ok(maxRoll > 0.012 && maxSlip > 0.66 && car.yaw > 0.5, 'weight transfer and oversteer')
sim.world.free()
sim.queue.free()
console.log('Local impact, suspension damage, repair, braking, reverse and handbrake verified')
