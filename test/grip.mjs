import assert from 'node:assert/strict'
import { R, Physics, Car, dt } from '../src/sim.js'

await R.init()
for (const index of [0, 1, 2, 3]) {
  const sim = new Physics()
  sim.box(0, -0.5, 0, 500, 1, 500)
  sim.step()
  const car = new Car(sim, index, 0, 0)
  const step = (gas = 0, hand = false, steer = 0) => {
    car.tick({ gas, hand, steer, brake: 0 })
    sim.step()
    car.read()
  }
  const start = (x, z) => {
    car.reset(0, 0)
    for (let frame = 0; frame < 80; frame++) step()
    car.body.setLinvel({ x, y: 0, z }, true)
  }
  start(16, 0)
  for (let f = 0; f < 100; f++) step(1, true)
  assert.ok(car.speed > 4, 'power must pull the car out of lateral slip with the handbrake held')
  const times = []
  for (const hand of [false, true]) {
    start(14, 8)
    let crossing
    for (let f = 0; f < 200; f++) {
      step(1, hand)
      if (f === 20) {
        assert.equal(car.gear, 1)
        assert.ok(
          car.wheels.some(w => w.drive && w.omega > 0),
          'powered wheels turn forward during rollback'
        )
      }
      if (car.speed >= 0) crossing ??= (f + 1) * dt
    }
    assert.ok(crossing <= (hand ? 1.3 : 1.15) && car.speed > 4, 'catch a backwards slide')
    times.push(crossing.toFixed(2))
  }
  start(0, -21)
  for (let f = 0; f < 86; f++) step(0, true, 1)
  assert.ok(
    car.wheels.filter(w => !w.front).every(w => !w.omega),
    'handbrake still locks the rear wheels off power'
  )
  for (let f = 0; f < 200; f++) step(1, true)
  assert.ok(car.speed > 14, 'leave a handbrake turn under power')
  console.log(car.s.name, 'rollback recovery (s), handbrake off/on', times.join('/'))
  sim.world.free()
  sim.queue.free()
}
