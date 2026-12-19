// Handling acceptance checks on a flat, dry, repeatable test surface.
import { R, Physics, Car, dt, specs, V } from '../src/sim.js'
import { Controls } from '../src/controls.js'
import assert from 'node:assert/strict'
await R.init()
const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const world = () => {
  const sim = new Physics()
  sim.box(0, -0.5, 0, 6000, 1, 6000)
  sim.step()
  return sim
}
// Drive a car through the same per-frame accumulator as the game, with key
// states that change only between rendered frames.
function drive(sim, car, fps, script, seconds) {
  const controls = new Controls()
  let acc = 0,
    t = 0
  const h = 1 / fps
  const log = []
  while (t < seconds) {
    const keys = script(t)
    acc += h
    t += h
    while (acc + 1e-8 >= dt) {
      car.tick(controls.update(keys, dt))
      sim.step()
      car.read()
      acc -= dt
    }
    log.push({ t, kph: car.kph, z: car.pos.z, x: car.pos.x, speed: car.speed })
  }
  return log
}
const quoted = [3.5, 3.7, 4.2, 2.5],
  top = [290, 234, 195, 328]
console.log('0–100 km/h, three runs per car on dry asphalt (heading 0°, 37°, 90°)')
for (let i = 0; i < specs.length; i++) {
  const runs = []
  for (const yaw of [0, 0.65, Math.PI / 2]) {
    const sim = world()
    const car = new Car(sim, i, 0, 0, 0, yaw)
    let at = 0
    for (let f = -60; f < 1200 && !at; f++) {
      car.tick({ gas: +(f >= 0), brake: 0, steer: 0, hand: false })
      sim.step()
      car.read()
      if (f >= 0 && car.kph >= 100) at = (f + 1) * dt
    }
    runs.push(at)
    sim.world.free()
  }
  const m = median(runs)
  const error = (m - quoted[i]) / quoted[i]
  console.log(
    ' ',
    specs[i].name.padEnd(10),
    runs.map(r => r.toFixed(2)).join(' / '),
    's · median',
    m.toFixed(2),
    's · quoted',
    quoted[i],
    's ·',
    (error * 100).toFixed(1) + '%'
  )
  assert.ok(Math.abs(error) <= 0.1, specs[i].name + ' 0–100 outside ±10%')
}
console.log('Top speed on a 6 km straight')
for (let i = 0; i < specs.length; i++) {
  const sim = world()
  const car = new Car(sim, i, 0, 2800)
  let peak = 0
  for (let f = 0; f < 6000; f++) {
    car.tick({ gas: 1, brake: 0, steer: 0, hand: false })
    sim.step()
    car.read()
    peak = Math.max(peak, car.kph)
  }
  console.log(' ', specs[i].name.padEnd(10), peak.toFixed(1), 'km/h · quoted', top[i])
  assert.ok(Math.abs(peak - top[i]) / top[i] < 0.03)
  sim.world.free()
}

// Same input sequence at 30, 60 and 120 frames per second.
console.log('Frame-rate independence: 4 s full throttle, then brake to a stop')
const results = []
for (const fps of [30, 60, 120]) {
  const sim = world()
  const car = new Car(sim, 0, 0, 0)
  const log = drive(sim, car, fps, t => ({ KeyW: t < 4, KeyS: t >= 4 && t < 9 }), 9)
  const brakeStart = log.find(e => e.t >= 4)
  const stop = log.find(e => e.t > 4 && e.kph < 0.5)
  const hundred = log.find(e => e.kph >= 100)
  const r = { fps, zeroTo100: hundred.t, speedAt4: brakeStart.kph, braking: Math.abs(stop.z - brakeStart.z) }
  results.push(r)
  console.log(' ', fps, 'FPS', JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +(+v).toFixed(3)]))))
  sim.world.free()
}
for (const key of ['zeroTo100', 'braking']) {
  const values = results.map(r => r[key])
  const spread = (Math.max(...values) - Math.min(...values)) / median(values)
  console.log('  spread', key, (spread * 100).toFixed(2) + '%')
  assert.ok(spread <= 0.03, key + ' differs by more than 3% between frame rates')
}

// Standing water lengthens the stop from the same speed.
function stopDistance(wetness) {
  const sim = world()
  sim.wetness = wetness
  const car = new Car(sim, 0, 0, 0)
  for (let f = 0; f < 30; f++) {
    car.tick({ gas: 0, brake: 0, steer: 0, hand: false })
    sim.step()
  }
  car.body.setLinvel({ x: 0, y: 0, z: -60 / 3.6 }, true)
  car.read()
  const z0 = car.pos.z
  for (let f = 0; f < 800 && (f < 5 || car.kph > 0.4); f++) {
    car.tick({ gas: 0, brake: 1, steer: 0, hand: false })
    sim.step()
    car.read()
  }
  sim.world.free()
  return Math.abs(car.pos.z - z0)
}
const dry = stopDistance(null),
  wet = stopDistance(() => 1)
console.log('Braking from 60 km/h: dry', dry.toFixed(2), 'm · wet', wet.toFixed(2), 'm')
assert.ok(wet > dry * 1.12, 'wet braking distance must be clearly longer')

// A fast Spectre must not tunnel through a thin barrier.
{
  const sim = world()
  sim.box(0, 0.6, -60, 12, 1.2, 0.12)
  const car = new Car(sim, 3, 0, 0)
  car.body.setLinvel({ x: 0, y: 0, z: -250 / 3.6 }, true)
  let contact = 0
  car.onImpact = () => contact++
  for (let f = 0; f < 200; f++) {
    car.tick({ gas: 1, brake: 0, steer: 0, hand: false })
    sim.step()
    car.read()
  }
  console.log('Spectre S at 250 km/h into a 12 cm barrier: impacts', contact, '· final z', car.pos.z.toFixed(2))
  assert.ok(contact > 0 && car.pos.z > -60, 'barrier contact without tunnelling')
  sim.world.free()
}

// Brake, then reverse after a deliberate hold.
{
  const sim = world()
  const car = new Car(sim, 0, 0, 0)
  drive(sim, car, 60, () => ({}), 0.5)
  drive(sim, car, 60, () => ({ KeyS: true }), 0.18)
  assert.equal(car.gear, 1, 'a tap on S at a standstill must not select reverse')
  drive(sim, car, 60, () => ({}), 0.3)
  drive(sim, car, 60, () => ({ KeyS: true }), 1.2)
  assert.ok(car.gear === -1 && car.speed < -0.3, 'holding S selects reverse')
  console.log('Brake-then-reverse hold verified')
  sim.world.free()
}

// Counter-steer recovers faster than turning in from the centre.
{
  const sim = world()
  const car = new Car(sim, 0, 0, 0)
  const time = (from, to) => {
    car.steer = from
    let n = 0
    while (Math.abs(car.steer - to) > 0.05 && n < 200) {
      car.tick({ gas: 0, brake: 0, steer: Math.sign(to) || 0, hand: false })
      sim.step()
      n++
    }
    return n * dt
  }
  const turnIn = time(0, 0.55)
  const counter = time(0.55, -0.55)
  console.log('Steering: centre to full', turnIn.toFixed(2), 's · full to opposite full', counter.toFixed(2), 's')
  assert.ok(counter < turnIn * 1.6, 'counter-steer should be quick despite twice the travel')
  sim.world.free()
}

// Sliding along a wall is a scrape, not a crash on every frame.
{
  const sim = world()
  sim.box(3.2, 1, -200, 0.6, 2, 400)
  const car = new Car(sim, 0, 1.9, 0)
  let impacts = 0,
    scrapes = 0
  car.onImpact = () => impacts++
  car.onScrape = () => scrapes++
  for (let f = 0; f < 300; f++) {
    car.tick({ gas: 0.6, brake: 0, steer: 0, hand: false })
    if (f === 0) car.body.setLinvel({ x: 1.2, y: 0, z: -22 }, true)
    // A driver leaning on the wall: a steady 0.4 g sideways push.
    car.body.applyImpulse({ x: car.s.mass * 9.81 * 0.4 * dt, y: 0, z: 0 }, true)
    sim.step()
    car.read()
  }
  console.log('Wall scrape for 3 s: impacts', impacts, '· scrape notices', scrapes, '· damage', car.damage.toFixed(1))
  assert.ok(scrapes > 3, 'the test car must stay in contact with the wall')
  assert.ok(impacts <= 3 && car.damage < 25, 'a long scrape must not count as repeated crashes')
  sim.world.free()
}
console.log('Handling checks passed')
