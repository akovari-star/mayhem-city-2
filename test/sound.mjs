import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.message.slice(0, 320))
  })
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('http://127.0.0.1:5183/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const pref = await page.evaluate(() => [game.settings.flashing, game.settings.shake, !!game.audio.ctx])
  assert.deepEqual(pref, [false, false, false])
  await page.keyboard.press('h')
  await page.waitForFunction(() => game.audio.ctx?.state === 'running')
  await page.evaluate(() => {
    const a = game.audio
    a.probe = a.ctx.createAnalyser()
    a.master.connect(a.probe)
    a.measure = () => {
      const signal = new Float32Array(a.probe.fftSize)
      a.probe.getFloatTimeDomainData(signal)
      return Math.sqrt(signal.reduce((s, n) => s + n * n, 0) / signal.length)
    }
  })
  await page.waitForTimeout(300)
  const open = await page.evaluate(() => ({
    rms: game.audio.measure(),
    ambient: game.audio.neighbours.filter(v => v.id !== null).length,
    horn: game.audio.lastHorn,
  }))
  assert.ok(open.rms > 0.00001 && open.ambient > 0 && open.horn >= 0)
  await page.keyboard.press('b')
  await page.waitForTimeout(610)
  const muted = await page.evaluate(() => game.audio.measure())
  assert.ok(muted < open.rms * 0.01)
  await page.keyboard.press('b')
  await page.evaluate(() => {
    for (let i = 0; i < 16; i++) game.charge(730, 'Testing audio', '')
  })
  await page.waitForFunction(
    () => game.audio.step > 0 && game.audio.sirens.some(s => s.gain.gain.value > 0.002),
    null,
    { timeout: 55000 }
  )
  const check = await page.evaluate(() => {
    const a = game.audio,
      c = game.car
    const source = { x: c.pos.x + 9, y: 0, z: c.pos.z, yaw: Math.PI / 2, speed: 30 }
    const right = { x: 1, y: 0, z: 0 }
    const towards = a.spatial(c, source, right)
    source.yaw = -Math.PI / 2
    const away = a.spatial(c, source, right)
    return { towards, away, score: a.step, rms: a.measure() }
  })
  assert.ok(check.towards.pitch > 1 && check.away.pitch < 1 && check.towards.pan > 0.9 && check.score > 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(550)
  const pause = await page.evaluate(() => game.audio.measure())
  assert.ok(pause < open.rms * 0.01)
  console.log({ open, muted, check, pause })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
