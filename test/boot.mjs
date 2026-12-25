// The loading bar follows the work, and everything the graphics card needs is
// ready before the first drive: a shader built later stops the game for a moment.
// Needs the development server.
import assert from 'node:assert/strict'
import { launch, WEBGL } from './browser.mjs'
for (const mode of ['gpu', 'gl']) {
  const browser = await launch(mode === 'gl' ? WEBGL : [])
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => {
      window.shaders = 0
      const count = (type, name) => {
        const original = type?.prototype[name]
        if (!original) return
        type.prototype[name] = function (...args) {
          window.shaders++
          return original.apply(this, args)
        }
      }
      count(window.GPUDevice, 'createRenderPipeline')
      count(window.WebGL2RenderingContext, 'linkProgram')
      window.bar = []
      addEventListener('DOMContentLoaded', () => {
        const el = document.querySelector('#boot i')
        new MutationObserver(() => window.bar.push(Number(el.getAttribute('aria-valuenow')))).observe(el, {
          attributeFilter: ['aria-valuenow'],
        })
      })
    })
    await page.goto('http://127.0.0.1:5184/' + (mode === 'gl' ? '?gl' : ''))
    await page.waitForFunction(() => window.stats?.t > 5, null, { timeout: 75000 })
    const bar = await page.evaluate(() => window.bar)
    assert.ok(new Set(bar).size > 20, 'the bar moves in small steps')
    assert.ok(
      bar.every((v, i) => !i || v >= bar[i - 1]),
      'the bar never goes back'
    )
    assert.equal(bar.at(-1), 100)
    const ready = await page.evaluate(() => window.shaders)
    assert.ok(ready > 30, 'shaders are counted')
    // A rough drive: traffic, props, wrecks, loose panels, smoke and debris.
    const drive = await page.evaluate(async () => {
      const { game } = window
      const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
      const start = game.sim.time
      game.pilot = g => {
        const t = g.sim.time - start
        g.keys = { KeyW: t % 9 < 6.5, KeyS: t % 9 > 7, KeyA: t % 13 > 12.3, KeyD: t % 17 > 16.3 }
      }
      await pause(12000)
      game.pilot = null
      const wrecks = game.traffic.render.wrecks.size
      for (const [x, z] of [
        [500, 650],
        [-420, -300],
        [540, 0],
      ]) {
        game.transport({ x, z, yaw: 0 })
        await pause(1200)
      }
      // A shower.
      const { weather } = game
      weather.phase = 'rain'
      Object.assign(weather.now, { rain: 1, damp: 1, clouds: 1 })
      await pause(1500)
      // The evening, on a street and in a lane behind the shops. Changing the
      // time of day in the menu may build the new sky; the drive may not.
      const byDay = window.shaders
      game.settings.dusk = true
      game.syncSettings()
      await pause(300)
      const sky = window.shaders - byDay
      for (const [x, z] of [
        [0, 60],
        [250, 250],
      ]) {
        game.transport({ x, z, yaw: 0 })
        await pause(1200)
      }
      return { damage: game.car.damage, wrecks, sky }
    })
    const late = (await page.evaluate(() => window.shaders)) - ready - drive.sky
    console.log(mode, { steps: new Set(bar).size, ready, late, ...drive })
    assert.ok(drive.wrecks > 0, 'the drive includes a wreck')
    assert.ok(drive.sky <= 1, 'the evening only needs its sky')
    assert.equal(late, 0, 'no shader is built during the drive')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
