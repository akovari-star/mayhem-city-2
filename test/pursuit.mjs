import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.message.slice(0, 320))
  })
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  // A returning player can still have the former camera preference enabled.
  await page.addInitScript(() => {
    localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify({ cinematic: true, music: false }))
  })
  await page.goto('http://127.0.0.1:5184/' + (process.env.QUERY || ''))
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  assert.deepEqual(
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('mayhem-city-2.preferences.v1'))
      return [saved.music, 'cinematic' in saved, 'cinematic' in game.settings]
    }),
    [false, false, false]
  )
  await page.keyboard.press('Escape')
  await page.locator('[data-tab="4"]').click()
  assert.equal(await page.locator('[data-setting="cinematic"]').count(), 0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('l')
  await page.waitForTimeout(600)
  const result = await page.evaluate(async () => {
    const g = game,
      t = g.traffic
    for (const a of t.all) t.deactivate(a)
    window.units = t.patrols.slice()
    window.patrolEdge = t.vehicles[0].edge
    window.arrange = (index, speed, z) => {
      const cop = window.units[index]
      t.all = []
      t.vehicles = t.patrols = [cop]
      g.transport({ x: 2.17, z: 22 })
      for (let j = 0; j < 12; j++) g.charge(850, 'Fender bender', 'That’ll buff out. With a new car.')
      Object.assign(cop, {
        x: 2.17,
        z,
        y: 0,
        speed,
        yaw: 0,
        turn: null,
        plan: null,
        dir: 0,
        outer: false,
        road: 0,
        vert: true,
        offset: 2.17,
        coast: null,
        coastDir: 0,
        edge: window.patrolEdge,
        crash: 0,
      })
      cop.q.identity()
      t.arrive(g.car)
      t.next = 0
      t.wanted(0.01, g.car, g.tier, false)
      t.activate(cop)
      return cop
    }
    // A hard, unavoidable impact to test the old cutaway trigger.
    const cop = window.arrange(0, 32, 30)
    let impulse = 0
    const handle = t.onCrash
    t.onCrash = (vehicle, other, j, pt) => {
      if (vehicle === cop) impulse = Math.max(impulse, j)
      handle(vehicle, other, j, pt)
    }
    const mode = g.stage.mode,
      start = g.sim.time
    let frames = 0,
      elapsed = 0,
      impactAt = null,
      last = g.prev,
      officer = false,
      uninterrupted = true
    const dials = document.querySelector('.dials')
    // Sample every rendered frame through the entire former cutaway window.
    while (elapsed < 5) {
      await new Promise(requestAnimationFrame)
      elapsed += Math.max(0.0001, Math.min(0.12, (g.prev - last) / 1000))
      last = g.prev
      const { aim, camera, yaw } = g.stage,
        p = g.car.pos
      const behind = (camera.position.x - p.x) * Math.sin(yaw) + (camera.position.z - p.z) * Math.cos(yaw)
      uninterrupted &&=
        g.stage.mode === mode &&
        Math.hypot(aim.x - p.x, aim.z - p.z) < 0.001 &&
        behind > 4 &&
        getComputedStyle(dials).visibility === 'visible' &&
        !document.getElementById('hud').hidden
      officer ||= g.crowd.dolls.some(d => d.p.role === 'police')
      if (impulse > 0) {
        impactAt ??= elapsed
        frames++
        if (elapsed - impactAt > 1.75) break
      }
    }
    t.onCrash = handle
    return {
      frames,
      uninterrupted,
      impulse,
      officer,
      wreck: t.render.wrecks.has(cop),
      shape: cop.hits?.length,
      glass: g.model.panels.rearGlass.visible,
      bumper: g.model.panels.rear.visible,
      damage: g.car.damage,
      elapsed,
      simulated: g.sim.time - start,
    }
  })
  console.log(result)
  assert.ok(result.frames > 10 && result.impulse > 11500 && result.officer && result.damage > 0)
  assert.ok(result.wreck && result.shape && !result.glass && !result.bumper)
  assert.ok(result.uninterrupted, 'police crash must leave camera and dashboard in place')
  assert.ok(
    Math.abs(result.simulated - result.elapsed) < 0.015,
    'police crash must preserve full simulation speed'
  )
  await page.screenshot({ path: shotPath('police'), quality: 94 })
  // Rear view remains a momentary player-controlled action.
  await page.evaluate(() => {
    const g = game,
      t = g.traffic
    g.restart()
    for (const a of t.all) t.deactivate(a)
    window.arrange(1, 9, 47)
  })
  const rear = () => {
    const { camera, yaw } = game.stage,
      p = game.car.pos
    return (camera.position.x - p.x) * Math.sin(yaw) + (camera.position.z - p.z) * Math.cos(yaw) < -4
  }
  await page.keyboard.down('x')
  await page.waitForFunction(rear, null, { timeout: 3000 })
  await page.waitForTimeout(1120)
  await page.screenshot({ path: shotPath('police-rear'), quality: 94 })
  await page.keyboard.up('x')
  await page.waitForFunction(
    () => !game.keys.KeyX && game.stage.camera.position.z > game.car.pos.z + 4,
    null,
    { timeout: 3000 }
  )
  assert.equal(await page.evaluate(rear), false)
  const escape = await page.evaluate(() => {
    const g = game,
      t = g.traffic
    g.restart()
    for (const a of t.all) t.deactivate(a)
    t.all = []
    t.vehicles = t.patrols = window.units.slice(2).filter(o => o.x < 200)
    g.transport({ x: 502, z: 675 })
    for (let i = 0; i < 8; i++) g.charge(530, 'Test', '')
    t.arrive(g.car)
    g.input = { gas: 1, brake: 0, hand: false, steer: 0 }
    let met = false,
      escaped = false,
      reached = 0
    for (let i = 0; i < 5700; i++) {
      if (g.car.pos.z < -385) g.input.gas = 0
      if (g.car.pos.z < -400 && g.car.speed > 0) g.input.brake = 1
      if (g.car.speed < 1) g.input.brake = 0
      if (i % 8 === 0) {
        g.city.update(g.car.pos)
        g.props.update(g.car.pos, 0.08)
        g.fx.update(0.08, g.car.pos, g.city.near)
      }
      g.step()
      met ||= t.cops.length > 0
      reached = Math.max(reached, g.escape)
      if (!g.tier && met) {
        escaped = true
        break
      }
      if (g.paused) break
    }
    g.paused = true
    return { met, escaped, reached, tier: g.tier, kph: g.car.kph, z: g.car.pos.z }
  })
  console.log(escape)
  assert.ok(escape.met && escape.escaped && escape.tier === 0)
  // Fresh fleet, nothing staged near the car. A driver who never leaves
  // the reported location must not escape while patrols are in transit.
  await page.reload()
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const stop = await page.evaluate(() => {
    const g = game, start = g.sim.time
    for (let i = 0; i < 42; i++) g.charge(850, 'Test', '')
    let maxEscape = 0
    for (let i = 0; i < 6000 && !g.paused; i++) {
      if (i % 8 === 0) {
        g.city.update(g.car.pos)
        g.props.update(g.car.pos, 0.08)
        g.fx.update(0.08, g.car.pos, g.city.near)
      }
      g.step()
      maxEscape = Math.max(maxEscape, g.escape)
    }
    return { elapsed: g.sim.time - start, report: g.menu.index, arrest: g.arrest, maxEscape }
  })
  console.log(stop)
  assert.equal(stop.maxEscape, 0)
  assert.ok(stop.report === 5 && stop.arrest >= 4 && stop.elapsed > 7)
  await page.keyboard.press('Enter')
  assert.ok(await page.evaluate(() => !game.paused && !game.tier && !game.arrest))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
