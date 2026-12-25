// The weather comes and goes by itself, wets the road, spares covered places and
// is part of the replay. Needs the development server.
import assert from 'node:assert/strict'
import { launch } from './browser.mjs'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // This test wants the real, unpredictable weather.
  await page.addInitScript(() => (window.fixedWeather = null))
  await page.goto('http://127.0.0.1:5184/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const seen = await page.evaluate(async () => {
    const { game } = window,
      { weather, car } = game
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
    const out = {}
    // Two hours of weather in a moment.
    game.paused = true
    const spells = { dry: [], rain: [] },
      notes = []
    const notify = weather.notify
    weather.notify = text => notes.push(text)
    let phase = weather.phase,
      since = 0,
      before = weather.now.damp
    Object.assign(out, { sudden: 0, clear: 0, wettest: 0, driest: 1 })
    for (let t = 0; t < 7200; t += 0.1) {
      weather.update(0.1, car, 0)
      const { rain, damp, clouds } = weather.now
      if (weather.phase !== phase) {
        spells[phase]?.push(Math.round(t - since))
        phase = weather.phase
        since = t
      }
      // Skip the state the game started with.
      if (t > 300) {
        if (Math.abs(damp - before) > 0.02) out.sudden++
        if (rain > 0.1 && clouds < 0.5) out.clear++
        out.wettest = Math.max(out.wettest, damp)
        out.driest = Math.min(out.driest, damp)
      }
      before = damp
    }
    out.showers = spells.rain.length
    out.rain = spells.rain.slice(1)
    out.dry = spells.dry.slice(1)
    out.notes = new Set(notes).size
    // Now and then a game begins in the rain.
    let raining = 0
    for (let i = 0; i < 2000; i++) {
      weather.begin()
      if (weather.phase === 'rain') raining++
    }
    out.startsRaining = raining / 2000
    weather.notify = notify
    // Hold a shower: on the street, then in the tunnel.
    weather.advance = () => {}
    weather.phase = 'rain'
    weather.strength = 1
    Object.assign(weather.now, { rain: 1, damp: 1, clouds: 1 })
    game.paused = false
    game.transport({ x: 2.2, z: 60, yaw: 0 })
    await pause(900)
    out.street = { grip: weather.underfoot(), wheels: car.wheels[0].wet, drops: weather.streaks.visible }
    out.umbrellas = game.crowd.pools.umbrella.count
    // Below the flyover.
    game.transport({ x: -150, z: -297.8, yaw: Math.PI / 2 })
    await pause(1200)
    out.covered = { grip: weather.underfoot(), wheels: car.wheels[0].wet, drops: weather.streaks.visible }
    // The replay shows the shower even after it has passed.
    game.transport({ x: 2.2, z: 60, yaw: 0 })
    await pause(1500)
    weather.phase = 'dry'
    Object.assign(weather.now, { rain: 0, damp: 0, clouds: 0 })
    await pause(1500)
    game.replay.open()
    game.replay.playing = false
    game.replay.time = game.replay.t1 - 2.2
    await pause(200)
    out.replayed = { ...weather.now, drops: weather.streaks.visible }
    game.replay.close()
    await pause(100)
    out.afterwards = weather.now.rain
    return out
  })
  console.log(seen)
  assert.ok(seen.showers > 8, 'it rains again and again')
  assert.ok(new Set(seen.dry).size > 5 && new Set(seen.rain).size > 5, 'nobody can set a watch by it')
  assert.ok(Math.min(...seen.dry) >= 95 && Math.max(...seen.dry) <= 335, 'dry spells of some minutes')
  assert.equal(seen.sudden, 0, 'the road gets wet and dries gradually')
  assert.equal(seen.clear, 0, 'no rain from a clear sky')
  assert.ok(seen.wettest > 0.95 && seen.driest === 0, 'from bone dry to soaked')
  assert.equal(seen.notes, 2, 'the player is told when it starts and stops')
  assert.ok(seen.startsRaining > 0.14 && seen.startsRaining < 0.26, 'some games begin in the rain')
  assert.ok(
    seen.street.grip > 0.9 && seen.street.wheels > 0.8 && seen.street.drops,
    'wet wheels on the street'
  )
  assert.ok(seen.umbrellas > 0, 'umbrellas go up')
  assert.ok(
    seen.covered.grip < 0.05 && seen.covered.wheels < 0.1 && !seen.covered.drops,
    'dry below a bridge'
  )
  assert.ok(seen.replayed.rain > 0.9 && seen.replayed.drops, 'the replay has the weather of that moment')
  assert.equal(seen.afterwards, 0, 'and leaves the present alone')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
