// Comparable frame-time measurements: same viewport, camera, time of day,
// graphics profile and seeded starting traffic. Each scenario reloads the page.
//   URL=http://127.0.0.1:5184/ LABEL=baseline node test/bench.mjs
// HEADED=1 shows the browser window. RETINA=1 uses a 1728×1117 CSS viewport at 2×.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { browserBinary, dry } from './browser.mjs'
const url = process.env.URL || 'http://127.0.0.1:5184/'
const label = process.env.LABEL || 'run'
const quality = +(process.env.QUALITY ?? 2)
const retina = process.env.RETINA === '1'
const viewport = retina ? { width: 1728, height: 1117 } : { width: 1920, height: 1080 }
const seconds = +(process.env.SECONDS || 6)
const browser = dry(await chromium.launch({
  executablePath: browserBinary(),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
}))
const settings = { language: 'hu', quality, adaptive: false, dusk: false, sound: false, music: false }
async function open() {
  const context = await browser.newContext({ viewport, deviceScaleFactor: retina ? 2 : 1 })
  await context.addInitScript(s => {
    for (const key of ['mayhem-city.preferences.v1', 'mayhem-city-2.preferences.v1'])
      localStorage.setItem(key, JSON.stringify(s))
  }, settings)
  const page = await context.newPage()
  page.on('pageerror', e => console.error('pageerror', e.message.slice(0, 300)))
  page.setDefaultTimeout(90000)
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'bench')
  await page.waitForFunction(() => window.stats?.t > 5 && window.game)
  return { context, page }
}
async function sample(page, ms) {
  return page.evaluate(async ms => {
    const times = []
    let last = performance.now()
    const end = last + ms
    while (performance.now() < end) {
      await new Promise(r => requestAnimationFrame(r))
      const now = performance.now()
      times.push(now - last)
      last = now
    }
    times.sort((a, b) => a - b)
    const q = p => +times[Math.min(times.length - 1, Math.floor(times.length * p))].toFixed(2)
    const r = game.stage.renderer
    return {
      frames: times.length,
      fps: +(times.length / (ms / 1000)).toFixed(1),
      medianMs: q(0.5),
      p95Ms: q(0.95),
      p99Ms: q(0.99),
      maxMs: +times[times.length - 1].toFixed(1),
      drawCalls: r.info.render.drawCalls,
      triangles: r.info.render.triangles,
      bodies: game.sim.world.bodies.len(),
      colliders: game.sim.world.colliders.len(),
      traffic: game.traffic.all.length,
      pedestrians: game.crowd.people.length,
      backend: r.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
      renderScale: game.stage.scale,
      pixelRatio: +r.getPixelRatio().toFixed(3),
      canvas: [r.domElement.width, r.domElement.height],
      css: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      kph: Math.round(game.car.kph),
      damage: game.damage,
      heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    }
  }, ms)
}
const results = { label, url, quality, retina, date: new Date().toISOString(), scenarios: {} }
mkdirSync('test-results', { recursive: true })
const tag = label + (retina ? '-retina' : '') + '-q' + quality
for (const scenario of ['start', 'fast', 'crash']) {
  const { context, page } = await open()
  await page.evaluate(async scenario => {
    const wait = ms => new Promise(r => setTimeout(r, ms))
    game.clearInputs()
    if (scenario === 'start') await wait(3000)
    if (scenario === 'fast') {
      // Hold 130 km/h along the centre line of Ocean Expressway. The lanes on
      // either side keep their traffic, so streaming and rendering are measured
      // at speed without a chance collision changing the run.
      game.travel({ x: 500, z: 650, yaw: 0, name: 'Ocean Expressway', type: 'Speed run' })
      await wait(600)
      const cruise = () => {
        const v = game.car.body.linvel()
        game.car.body.setLinvel({ x: 0, y: v.y, z: -36 }, true)
        game.car.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        const p = game.car.body.translation()
        game.car.body.setTranslation({ x: 500, y: p.y, z: p.z }, true)
        game.car.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
      }
      window.cruise = setInterval(cruise, 16)
      await wait(2000)
    }
    if (scenario === 'crash') {
      // Run into the taxi waiting in the outer lane, which is pushed into the queue.
      game.transport({ x: 6.4, z: 74, yaw: 0 })
      await wait(500)
      game.car.body.setLinvel({ x: 0, y: 0, z: -24 }, true)
      game.keys.KeyW = true
      await wait(2200)
      game.keys.KeyW = false
    }
  }, scenario)
  const stats = await sample(page, seconds * 1000)
  await page.screenshot({ path: 'test-results/bench-' + tag + '-' + scenario + '.jpg', quality: 82 })
  results.scenarios[scenario] = stats
  console.log(scenario, JSON.stringify(stats))
  await context.close()
}
writeFileSync('test-results/bench-' + tag + '.json', JSON.stringify(results, null, 2))
await browser.close()
