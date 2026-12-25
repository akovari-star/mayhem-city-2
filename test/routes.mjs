import { R, Physics, Car, specs } from '../src/sim.js'
import { Terrain } from '../src/terrain.js'
import { T } from '../src/kit.js'

import assert from 'node:assert/strict'
await R.init()
const sim = new Physics()
const stage = { scene: new T.Scene(), art: new Proxy({}, { get: () => new T.MeshStandardMaterial() }) }
new Terrain(sim, stage)
sim.step()
const car = new Car(sim, 0, 0, 0)
const pi = Math.PI
const cases = [
  ['east ramp', 182, 102, 0, -pi / 2, 485],
  ['highway', -423, -298, 0, -pi / 2, 1571],
  ['tunnel', 97, -558, 0, pi, 658],
  ['underground', -199, 68, 0, -pi / 2, 383],
  ['first storey', -177, 32, 0.11, -pi / 2, 338],
  ['second storey', -124, 55, 4.11, pi / 2, 334],
  ['speedway', 502, 636, 0, 0, 2376],
  ['canal bridge', 297, 2, 0, -pi / 2, 605],
  ['coastal bridge', 280, 702, 0, -pi / 2, 609],
  ['outer express', -502, -684, 0, pi, 2470],
]
for (const [id, x, z, y, yaw, frames] of cases) {
  car.repair()
  car.reset(x, z, y, yaw)
  let max = 0,
    min = 0,
    air = 0,
    v = 0
  let sample = []
  for (let j = 0; j < frames; j++) {
    const gas = id === 'underground' && j > 143 ? 0 : 1
    car.tick({ gas, brake: 0, hand: false, steer: 0 })
    sim.step()
    car.read()
    if (j % 60 === 0 && id === 'underground') sample.push([car.pos.x, car.pos.y, car.kph])
    air = Math.max(air, car.air)
    min = Math.min(min, car.pos.y)
    max = Math.max(max, car.pos.y)
    v = Math.max(v, car.kph)
  }
  assert.ok(car.damage < 2 && car.up.y > 0.93, id + ' must be traversable')
  if (id === 'east ramp') assert.ok(max > 3 && air > 0.4)
  if (id === 'highway') assert.ok(max > 7)
  if (id === 'underground') assert.ok(min < -3)
  if (id === 'first storey') assert.ok(max > 4.5)
  if (id === 'second storey') assert.ok(max > 8.5)
  if (id === 'speedway') assert.ok(v > 288)
  if (id.includes('bridge')) assert.ok(car.pos.x > 400 && min >= 0)
  if (id === 'tunnel') assert.ok(car.pos.z > -400)
  const fixed = v => +v.toFixed(2)
  console.log(
    id,
    JSON.stringify({
      peak: fixed(v),
      end: car.pos.toArray().map(fixed),
      damage: fixed(car.damage),
      min: fixed(min),
      max: fixed(max),
      air: fixed(air),
      up: fixed(car.up.y),
    })
  )
  if (process.env.TRACE && sample.length) console.log(sample)
}
// Over the canal from either bank: every car, from a standing start one block
// away, with the throttle held or released in the air.
let slowest = Infinity
for (const [side, start, heading] of [
  ['westwards', 498, pi / 2],
  ['eastwards', 202, -pi / 2],
])
  for (let index = 0; index < specs.length; index++)
    for (const held of [true, false]) {
      const jumper = new Car(sim, index, start, -100, 0, heading)
      const name = [specs[index].name, side, held ? 'throttle held' : 'throttle released'].join(', ')
      let flown = 0,
        up = 1,
        landed = false
      for (let j = 0; j < 1500 && !(landed && jumper.kph < 3); j++) {
        const { x } = jumper.pos
        landed ||= Math.abs(x - start) > 180 && jumper.grounded > 2
        const over = x > 334 && x < 366
        jumper.tick({ gas: +(!landed && (held || !over)), brake: +landed, hand: false, steer: 0 })
        sim.step()
        jumper.read()
        if (over) slowest = Math.min(slowest, jumper.kph)
        flown = Math.max(flown, jumper.air)
        up = Math.min(up, jumper.up.y)
        assert.ok(jumper.pos.y > -0.5, name + ' fell into the canal')
      }
      assert.ok(landed && flown > 0.7 && up > 0.3 && jumper.up.y > 0.9, name + ' must land on its wheels')
      assert.ok(jumper.damage < 45, name + ' must drive on, damage ' + jumper.damage)
      sim.remove(jumper.body)
    }
console.log(
  'canal jump: ' + specs.length + ' cars both ways, slowest over the water',
  Math.round(slowest),
  'km/h'
)
import { Coast } from '../src/coast.js'
import { curvePoint } from '../src/map.js'
new Coast(stage, sim)
sim.step()
for (let j = 0; j < 249; j += 3) {
  let { x, y, z } = curvePoint(j, 2)
  let ground = sim.world.castRay(
    new R.Ray({ x, y: y + 1, z }, { x: 0, y: -1, z: 0 }),
    3,
    true,
    R.QueryFilterFlags.ONLY_FIXED
  )
  assert.ok(ground && Math.abs(ground.timeOfImpact - 1) < 0.23, 'causeway surface ' + j)
}
console.log('causeway joins verified')
