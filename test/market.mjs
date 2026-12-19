// Domino in the browser: start the mission, drive a scripted line, report
// the chain, and check that a retry meets the same traffic.
// Usage: node test/market.mjs [url]   (dev server on :5184 by default)
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { browserBinary, shotPath } from './browser.mjs'

const url = process.argv[2] || 'http://127.0.0.1:5184/'
const only = process.env.ONLY
const browser = await chromium.launch({
  executablePath: browserBinary(),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)))
page.on('console', m => m.type() === 'error' && errors.push('console: ' + m.text()))
await page.addInitScript(() => {
  if (!sessionStorage.getItem('mc2-test')) {
    localStorage.clear()
    sessionStorage.setItem('mc2-test', '1')
  }
  localStorage.setItem(
    'mayhem-city-2.preferences.v1',
    JSON.stringify({ language: 'en', sound: false, music: false, adaptive: false, quality: 0 })
  )
})
await page.goto(url)
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })

// A route is a list of [seconds, keys] segments from the mission start.
const routes = {
  straight: [[6, 'W']],
  trolley: [
    [0.5, 'W'],
    [0.35, 'WA'],
    [6, 'W'],
  ],
  // Push the cable drum off the top of the lane, then brake.
  drum: [
    [1.45, 'W'],
    [4, 'S'],
  ],
  // Swing right into the crate stack beside the east stalls.
  crates: [
    [0.45, 'W'],
    [0.5, 'WD'],
    [0.45, 'WA'],
    [6, 'W'],
  ],
  stalls: [
    [0.9, 'W'],
    [0.5, 'WA'],
    [0.3, 'WD'],
    [6, 'W'],
  ],
}
async function attempt(name, route) {
  // Start and script in one call, so the driver counts steps from the reset.
  await page.evaluate(route => {
    const g = window.game
    g.startMission()
    const start = g.sim.time
    window.__sample = null
    g.pilot = game => {
      const step = Math.round((game.sim.time - game.sim.clock) / 0.01)
      if (step === 200 && !window.__sample)
        window.__sample = game.traffic.vehicles
          .slice(0, 13)
          .map(o => [o.id, +o.x.toFixed(3), +o.z.toFixed(3), +o.speed.toFixed(3)])
      const t = game.sim.time - start
      let acc = 0,
        keys = ''
      for (const [d, k] of route) {
        if (t < acc + d) {
          keys = k
          break
        }
        acc += d
      }
      game.keys = { KeyW: keys.includes('W'), KeyA: keys.includes('A'), KeyD: keys.includes('D'), KeyS: keys.includes('S') }
    }
  }, route)
  await page.waitForFunction(() => window.__sample, null, { timeout: 20000 })
  const sample = await page.evaluate(() => window.__sample)
  await page.waitForFunction(() => window.game.mission.state === 'done', null, { timeout: 90000 })
  await page.evaluate(() => (window.game.pilot = null))
  await page.screenshot({ path: shotPath('market-' + name), type: 'jpeg', quality: 80 })
  const result = await page.evaluate(() => {
    const g = window.game,
      r = g.mission.result
    return {
      reason: r.reason,
      count: r.count,
      medal: r.medal,
      bill: r.bill,
      score: r.score,
      seconds: +r.seconds.toFixed(2),
      first: r.first ? r.first.subject.type : null,
      chain: g.ledger
        .chain(r.first?.id ?? -1)
        .map(e => `${e.kind} ${e.subject.lid}(${e.subject.type}) <- ${e.trigger?.lid}(${e.trigger?.type}) £${e.billed}`),
      groups: r.groups.map(e => e.subject.type),
    }
  })
  return { name, sample, ...result }
}
const results = []
const repeat = +(process.env.REPEAT || 1)
for (const [name, route] of Object.entries(routes)) {
  if (only && !only.split(',').includes(name)) continue
  for (let k = 0; k < repeat; k++) {
    const r = await attempt(name, route)
    results.push(r)
    console.log(`${name}#${k + 1}: ${r.reason}, first ${r.first}, ${r.count} groups [${r.groups.join(', ')}], medal ${r.medal}, £${r.bill}, ${r.score} pts`)
    if (process.env.VERBOSE) for (const line of r.chain) console.log('   ' + line)
  }
}
// Retry with the same route must give the same traffic sample.
if (!only) {
  const again = await attempt('straight-again', routes.straight)
  const same = JSON.stringify(again.sample) === JSON.stringify(results[0].sample)
  console.log('Traffic after 2 s identical on retry:', same)
  if (!same) {
    console.log(JSON.stringify(results[0].sample))
    console.log(JSON.stringify(again.sample))
  }
  results.push({ name: 'determinism', same })
}
mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/market.json', JSON.stringify(results, null, 1))
console.log(errors.length ? errors.slice(0, 20).join('\n') : 'No page errors')
await browser.close()
