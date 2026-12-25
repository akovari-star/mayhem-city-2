// Report screenshots: a front-damaged car venting steam, and a night pursuit.
//   node test/shots.mjs          (dev server on 127.0.0.1:5184)
import { chromium } from 'playwright'
import { browserBinary, dry, shotPath } from './browser.mjs'

const browser = dry(await chromium.launch({
  executablePath: browserBinary(),
  headless: true,
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
}))
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.addInitScript(() =>
  localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify({ sound: false, adaptive: false }))
)
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })

// Two front hits into a test wall open the radiator; the camera swings round.
await page.evaluate(() => {
  const g = window.game
  g.transport({ x: -2.2, z: 352 })
  g.sim.box(-2.2, 2, 334, 9, 4, 1)
  const start = g.sim.time
  g.pilot = game => {
    const t = game.sim.time - start
    game.keys = { KeyW: t < 1.6 || (t > 2.6 && t < 3.6), KeyS: (t > 1.8 && t < 2.6) || t > 3.9 }
  }
})
await page.waitForFunction(() => window.game.sim.time > 0 && window.game.car.leak > 0.05, null, { timeout: 30000 })
await page.waitForTimeout(4200)
await page.evaluate(() => {
  const g = window.game
  g.pilot = game => (game.keys = { Space: true })
})
await page.waitForFunction(() => window.game.car.kph < 1, null, { timeout: 20000 })
const damage = await page.evaluate(() => {
  const g = window.game
  g.pilot = null
  g.keys = {}
  g.stage.orbit = Math.PI * 0.82
  g.stage.orbitTimer = 60
  return { leak: +g.car.leak.toFixed(2), coolant: +g.car.coolant.toFixed(2), damage: Math.round(g.car.damage) }
})
await page.waitForTimeout(1500)
await page.screenshot({ path: shotPath('shot-damaged'), type: 'jpeg', quality: 86 })
console.log('damaged car', JSON.stringify(damage))

// Night: blue hour, repaired car, offences until patrols are sent.
await page.evaluate(() => {
  const g = window.game
  g.stage.orbitTimer = 0
  g.restart()
  if (!g.settings.dusk) {
    g.settings.dusk = true
    g.syncSettings()
  }
  g.transport({ x: 2.17, z: 60 })
  for (let j = 0; j < 14; j++) g.charge(850, 'Fender bender', 'That’ll buff out. With a new car.')
  const start = g.sim.time
  g.pilot = game => {
    const t = game.sim.time - start
    game.keys = { KeyW: t % 9 < 6 }
  }
})
const pursuit = await page.waitForFunction(
  () => {
    const g = window.game
    const near = g.traffic.patrols.filter(
      p => p.active !== false && Math.hypot(p.x - g.car.pos.x, p.z - g.car.pos.z) < 45
    ).length
    return near >= 1 && g.tier >= 3 ? { near, tier: g.tier } : null
  },
  null,
  { timeout: 90000, polling: 250 }
)
await page.waitForTimeout(1200)
await page.screenshot({ path: shotPath('shot-night-pursuit'), type: 'jpeg', quality: 86 })
console.log('night pursuit', JSON.stringify(await pursuit.jsonValue()))
// Developer overlay (F2) during the pursuit.
await page.keyboard.press('F2')
await page.waitForTimeout(2500)
console.log('overlay', JSON.stringify(await page.evaluate(() => document.querySelector('#devhud')?.textContent)))
await page.screenshot({ path: shotPath('shot-devhud'), type: 'jpeg', quality: 86 })
await page.keyboard.press('F2')
console.log(errors.length ? errors.join('\n') : 'No page errors')
await browser.close()
process.exit(errors.length ? 1 : 0)
