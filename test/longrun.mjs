// Long run on the offline release file: drives, crashes, runs the Domino
// mission and opens replays for MINUTES (default 10), sampling every 30 s.
//   npm run build && node test/longrun.mjs
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync, mkdirSync } from 'node:fs'
import { browserBinary } from './browser.mjs'

const minutes = +(process.env.MINUTES || 10)
const url = pathToFileURL(resolve('MAYHEM CITY 2.html')).href + '?bench'
const browser = await chromium.launch({
  executablePath: browserBinary(),
  headless: true,
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-precise-memory-info'],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
let reloads = -1
page.on('load', () => reloads++)
await page.addInitScript(() => localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify({ sound: false, adaptive: false })))
await page.goto(url)
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 90000 })

// Weave through town: full throttle with slow steering sweeps, a brake now and then.
await page.evaluate(() => {
  const g = window.game
  g.pilot = game => {
    const t = game.sim.time
    const phase = t % 14
    game.keys = { KeyW: phase < 11, KeyS: phase > 12, KeyA: Math.sin(t * 0.37) > 0.55, KeyD: Math.sin(t * 0.37) < -0.55 }
  }
})
const samples = []
const start = Date.now()
let round = 0
while (Date.now() - start < minutes * 60000) {
  await page.waitForTimeout(30000)
  round++
  // Every second sample: a Domino attempt and a replay, then back to driving.
  if (round % 2 === 0) {
    await page.evaluate(() => {
      const g = window.game
      const drive = g.pilot
      g.__drive = drive
      g.startMission()
      const s = g.sim.time
      g.pilot = game => {
        const t = game.sim.time - s
        game.keys = { KeyW: t < 0.5 || t > 0.85, KeyA: t >= 0.5 && t <= 0.85 }
      }
    })
    await page.waitForFunction(() => window.game.mission.state === 'done', null, { timeout: 60000 })
    await page.evaluate(() => window.game.replay.open())
    await page.waitForTimeout(3000)
    await page.evaluate(() => {
      const g = window.game
      g.replay.close()
      g.mission.exit()
      g.menu.close()
      g.pilot = g.__drive
    })
  }
  const s = await page.evaluate(() => {
    const g = window.game
    return {
      fps: +g.fps.toFixed(1),
      heapMiB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      bodies: g.sim.world.bodies.len(),
      colliders: g.sim.world.colliders.len(),
      fxParts: g.fx.parts.length,
      fxItems: g.fx.items.length,
      ledgerEvents: g.ledger.events.length,
      replayFrames: g.replay.frames.length,
      damage: Math.round(g.damage),
      kph: Math.round(g.car.kph),
      halted: !!g.halted,
    }
  })
  s.minute = +((Date.now() - start) / 60000).toFixed(1)
  samples.push(s)
  console.log(JSON.stringify(s))
}
mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/longrun.json', JSON.stringify({ minutes, samples, errors, reloads }, null, 1))
console.log(`reloads ${reloads}, errors ${errors.length}`)
if (errors.length) console.log(errors.slice(0, 10).join('\n'))
await browser.close()
process.exit(errors.length || reloads ? 1 : 0)
