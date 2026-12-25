// Evening lamps, skid marks, the look back past a waiting vehicle and the speed
// streaks. Needs the development server.
import assert from 'node:assert/strict'
import { launch } from './browser.mjs'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://127.0.0.1:5184/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const seen = await page.evaluate(async () => {
    const { game } = window,
      { stage, fx, car } = game
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
    const out = {}
    // An upright phone, with a car waiting right behind.
    game.transport({ x: 2.17, z: 250, yaw: 0 })
    const other = game.traffic.all.find(v => v.type === 'sedan' && !v.crash)
    game.pilot = () => {
      Object.assign(other, { x: car.pos.x, z: car.pos.z + 5.6, yaw: 0 })
      other.q.set(0, 0, 0, 1)
    }
    await pause(2200)
    // The rear edge of its bonnet, and the player's own number plate.
    const project = (x, y, z) => {
      const p = car.pos.clone().set(x, y, z).applyMatrix4(stage.camera.matrixWorldInverse)
      // Behind the lens is out of the picture.
      return p.z > 0 ? -9 : p.applyMatrix4(stage.camera.projectionMatrix).y
    }
    out.other = project(other.x, 0.95, other.z - 1)
    out.own = project(car.pos.x, 0.6, car.pos.z + car.s.l / 2)
    game.pilot = null
    out.raised = stage.higher
    // Straight on, fast: the streaks appear unless the player asked for calm.
    game.transport({ x: 4, z: 560, yaw: 0 })
    game.pilot = () => car.body.setLinvel({ x: 0, y: car.body.linvel().y, z: -50 }, true)
    await pause(700)
    out.rush = stage.rush.value
    game.settings.shake = false
    game.syncSettings()
    await pause(150)
    out.calm = stage.rush.value
    game.settings.shake = true
    game.syncSettings()
    // A slide leaves one unbroken line per wheel.
    fx.clearDebris()
    game.transport({ x: -494, z: 440, yaw: 0 })
    const start = game.sim.time
    game.pilot = () => {
      const a = Math.sin((game.sim.time - start) * 2.2) * 0.5,
        h = a / 2 + 0.3
      car.body.setLinvel({ x: -Math.sin(a) * 17, y: car.body.linvel().y, z: -Math.cos(a) * 17 }, true)
      car.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true)
    }
    await pause(1300)
    game.pilot = null
    const pieces = fx.tracks.map(t => ({
      from: t.from,
      to: t.p.clone().multiplyScalar(2).sub(t.from),
    }))
    out.pieces = pieces.length
    out.joined = pieces.filter(a => pieces.some(b => b.from.distanceTo(a.to) < 0.001)).length
    // Every lamp shines; one that has been knocked over does not.
    game.settings.dusk = true
    game.syncSettings()
    const { map, sum } = stage.lamps
    const total = () => sum.reduce((a, b) => a + b, 0)
    game.transport({ x: 0, z: 60, yaw: 0 })
    await pause(300)
    const lamp = game.city.near.flatMap(b => b.props).find(p => p.type === 'lamp' && !p.broken)
    out.lamps = game.city.props.filter(p => p.type === 'lamp' && p.shining).length
    out.all = game.city.props.filter(p => p.type === 'lamp' && !p.broken).length
    const before = total(),
      version = map.version
    stage.lamps.set(lamp, false)
    out.darker = before - total()
    out.redrawn = map.version > version
    stage.lamps.set(lamp, true)
    out.back = Math.abs(before - total())
    out.beams = game.traffic.render.beams.count
    game.settings.dusk = false
    game.syncSettings()
    await pause(100)
    out.beamsByDay = game.traffic.render.beams.count
    return out
  })
  console.log(seen)
  assert.ok(seen.other < -0.62, 'the car behind stays at the very bottom of the picture')
  assert.ok(seen.own > -0.75 && seen.own < 0, 'the whole player car is visible')
  assert.ok(seen.rush > 0.3, 'streaks at high speed')
  assert.equal(seen.calm, 0, 'no streaks with camera shake turned off')
  assert.ok(seen.pieces > 8, 'the slide leaves marks')
  assert.ok(seen.joined >= seen.pieces - 12, 'the marks have no gaps')
  assert.equal(seen.lamps, seen.all, 'all standing lamps shine')
  assert.ok(seen.darker > 5 && seen.redrawn, 'a lost lamp leaves a dark spot')
  assert.ok(seen.back < 0.5, 'and shines again after a repair')
  assert.ok(seen.beams > 2, 'headlight beams in the evening')
  assert.equal(seen.beamsByDay, 0, 'no beams by day')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
