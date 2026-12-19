import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  let errors = 0
  page.on('pageerror', err => {
    errors++
    console.error(err.stack?.slice(0, 700))
  })
  page.on('console', msg => {
    if (
      ['warning', 'error'].includes(msg.type()) &&
      !msg.text().includes('deprecated parameters') &&
      errors++ < 3
    )
      console.log(msg.text().slice(0, 330))
  })
  await page.goto('http://127.0.0.1:5184/' + (process.env.QUERY || ''))
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  // The wheel animation follows distance rather than elapsed time. Steering
  // indicators should stay on their selected side with reduced flashing.
  const signals = await page.evaluate(() => {
    const { render, all } = game.traffic,
      stage = game.stage,
      t = game.sim.time
    const car = {
      ...all.find(o => o.type === 'sedan'),
      q: game.car.rot.clone().identity(),
      x: 2,
      z: 23,
      y: 0,
      yaw: 0,
      turn: null,
      plan: null,
      crash: 0,
      dir: 0,
      lastAxle: null,
      spin: 0,
      change: 0,
    }
    const old = stage.flashing
    stage.flashing = false
    const draw = delta => render.draw([car], game.car.pos, t + delta)
    draw(0)
    const lights = render.glows.mesh.count
    car.z -= 0.333
    draw(0.033)
    const angle = car.spin
    car.turn = { next: 1 }
    draw(0.066)
    const blink = render.glows.mesh.count - lights
    // The amber pair is submitted before the two red tail lights.
    const side = sign =>
      [0, 1].every(i => (render.glows.mesh.instanceMatrix.array[i * 16 + 12] - car.x) * sign > 0.6)
    const left = side(-1)
    car.turn = { next: 3 }
    car.change = 3.9
    car.outer = false
    draw(0.099)
    const right = render.glows.mesh.count === lights + 2 && side(1)
    stage.flashing = old
    game.traffic.draw(game.car)
    return { angle, blink, left, right, stopped: angle === car.spin }
  })
  console.log(signals)
  assert.ok(
    Math.abs(signals.angle + 1) < 0.001 &&
      signals.stopped &&
      signals.blink === 2 &&
      signals.left &&
      signals.right
  )
  let shot = async n => page.screenshot({ path: shotPath(n), quality: 90 })
  let go = async (i, n, action = '') => {
    await page.keyboard.press('m')
    await page.locator('[data-stop="' + i + '"]').click({ timeout: 3000 })
    if (i === 9) await shot('newmap')
    await page.locator('[data-do="drive"]').click()
    if (action) await page.evaluate(action)
    await page.waitForTimeout(960)
    await shot(n)
    console.log(
      n,
      JSON.stringify(
        await page.evaluate(() => [
          game.car.pos.toArray().map(a => Math.round(a)),
          game.car.damage,
          game.car.kph,
          game.fps,
          game.traffic.all.length,
          game.stage.renderer.info.memory,
        ])
      )
    )
  }
  await go(9, 'coast')
  assert.ok(
    await page.evaluate(
      () =>
        game.traffic.all.some(o => o.coast && o.coastDir > 0) &&
        game.traffic.all.some(o => o.coast && o.coastDir < 0)
    )
  )
  await go(10, 'pier', 'game.transport({x:501,z:0,yaw:-Math.PI/2})')
  assert.ok(await page.evaluate(() => game.crowd.people.filter(p => p.pier).length >= 8))
  await go(5, 'parking')
  await go(7, 'tube', 'game.transport({x:97,z:-463,yaw:Math.PI})')
  await go(1, 'park', 'game.transport({x:51,z:278,yaw:0})')
  assert.equal(
    await page.evaluate(
      () =>
        game.crowd.people.filter(
          p => !p.doll && Math.abs(p.x - game.car.pos.x) < 1.05 && Math.abs(p.z - game.car.pos.z) < 2.44
        ).length
    ),
    0
  )
  await go(
    3,
    'canal',
    'game.transport({...game.traffic.clearRoad({x:291,z:2,yaw:-Math.PI/2}),yaw:-Math.PI/2})'
  )
  await go(4, 'outdoor', 'game.transport({x:-116,z:157,yaw:1.55})')
  await go(8, 'yard', 'game.transport({x:-233,z:475,yaw:0})')
  await go(0, 'start')
  await page.keyboard.press('v')
  await page.waitForTimeout(220)
  await shot('newgarage')
  console.log('errors', errors)
  assert.equal(errors, 0)
} finally {
  await browser.close()
}
