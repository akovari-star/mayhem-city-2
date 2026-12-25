// Replay in the browser: record a free drive, open the replay, look through
// every camera, scrub and step, then check that the live state is unchanged.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { browserBinary, dry, shotPath } from './browser.mjs'

const url = process.argv[2] || 'http://127.0.0.1:5184/'
const browser = dry(await chromium.launch({
  executablePath: browserBinary(),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
}))
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)))
page.on('console', m => m.type() === 'error' && errors.push('console: ' + m.text()))
await page.addInitScript(language =>
  localStorage.setItem(
    'mayhem-city-2.preferences.v1',
    JSON.stringify({ language, sound: false, music: false, adaptive: false, quality: 1 })
  ),
  process.env.LANG_UI === 'en' ? 'en' : 'hu'
)
await page.goto(url)
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })
await page.evaluate(() => {
  const g = window.game
  g.travel({ x:34, z:67, y:3.2, yaw:0, name:"Market", type:"City" })
  const start = g.sim.time
  const route = [
    [0.5, 'W'],
    [0.35, 'WA'],
    [6, 'W'],
  ]
  g.pilot = game => {
    if(game.sim.time-start>=9){game.menu.open(0);return}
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
    game.keys = { KeyW: keys.includes('W'), KeyA: keys.includes('A'), KeyD: keys.includes('D') }
  }
})
await page.waitForFunction(() => window.game.paused && window.game.menu.index === 0, null, { timeout: 90000 })
await page.evaluate(() => (window.game.pilot = null))
// Live state fingerprint: positions and flags the replay must not change.
const fingerprint = () =>
  page.evaluate(() => {
    const g = window.game
    const r = v => +v.toFixed(5)
    return JSON.stringify({
      time: g.sim.time,
      car: [...g.car.pos.toArray(), ...g.car.rot.toArray()].map(r),
      cars: g.traffic.vehicles.filter(o => o.body).map(o => [o.id, r(o.x), r(o.y), r(o.z), ...o.q.toArray().map(r), o.crash, o.hits?.length ?? 0]),
      props: [...g.props.active].map(it => [it.index, it.broken, it.loose, ...(it.body ? [it.body.translation().x, it.body.translation().z].map(r) : [])]),
      items: g.fx.items.length,
      parts: g.fx.parts.length,
      streams: g.fx.streams.map(s => +s.ttl.toFixed(4)),
      ledger: [g.ledger.bill, g.ledger.score, g.ledger.events.length],
      paused: g.paused,
      menu: g.menu.index,
    })
  })
const before = await fingerprint()
const info = await page.evaluate(() => {
  const r = window.game.replay
  return { ready: r.ready, frames: r.frames.length, seconds: +r.seconds.toFixed(2), kib: +(r.bytes / 1024).toFixed(1) }
})
console.log('Buffer:', JSON.stringify(info))
await page.keyboard.press('KeyT')
await page.waitForFunction(() => window.game.replay.active)
const marks = await page.evaluate(() => {
  const r = window.game.replay
  return { t0: r.t0, t1: r.t1, ...r.marks }
})
console.log('Markers:', JSON.stringify(marks))
const shots = []
for (const cam of ['chase', 'police', 'dashcam', 'cctv', 'free']) {
  const ok = await page.evaluate(cam => {
    const r = window.game.replay
    r.playing = false
    r.time = Math.min(r.t1, (r.marks.first ?? r.t0) + 1.6)
    r.camera = cam
    r.snap = true
    return r.available(cam)
  }, cam)
  await page.waitForTimeout(400)
  const shown = await page.evaluate(() => window.game.replay.shown)
  await page.screenshot({ path: shotPath('replay-' + cam), type: 'jpeg', quality: 82 })
  shots.push({ cam, available: ok, shown })
  console.log(`camera ${cam}: available ${ok}, shown ${shown}`)
}
// Play at a quarter speed, step, scrub and hide the captions.
await page.evaluate(() => {
  const r = window.game.replay
  r.camera = 'chase'
  r.time = r.marks.first ?? r.t0
  r.speed = 0.25
  r.playing = true
})
await page.waitForTimeout(1200)
const played = await page.evaluate(() => +(window.game.replay.time - (window.game.replay.marks.first ?? window.game.replay.t0)).toFixed(3))
await page.keyboard.press('ArrowRight')
await page.keyboard.press('ArrowRight')
const stepped = await page.evaluate(() => ({ playing: window.game.replay.playing, time: window.game.replay.time }))
await page.keyboard.press('KeyH')
await page.screenshot({ path: shotPath('replay-clean'), type: 'jpeg', quality: 82 })
await page.keyboard.press('KeyH')
console.log('Quarter speed for 1.2 s advanced', played, 's of replay; arrows paused it:', !stepped.playing)
await page.keyboard.press('KeyT')
await page.waitForFunction(() => !window.game.replay.active)
await page.waitForTimeout(300)
const after = await fingerprint()
const same = before === after
console.log('Live state identical after the replay:', same)
if (!same) {
  const a = JSON.parse(before),
    b = JSON.parse(after)
  for (const k of Object.keys(a)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) console.log('  differs:', k)
}
// Capacity: drive on for 24 s and measure the buffer.
await page.evaluate(() => {
  const g = window.game
  g.menu.close()
  g.transport({ x: 500, z: 650, yaw: 0 })
  g.pilot = game => (game.keys = { KeyW: true })
})
await page.waitForTimeout(24000 / 1)
const full = await page.evaluate(() => {
  const g = window.game
  g.pilot = null
  const r = g.replay
  return { frames: r.frames.length, seconds: +r.seconds.toFixed(2), kib: +(r.bytes / 1024).toFixed(1), rate: +(r.frames.length / r.seconds).toFixed(2) }
})
console.log('Full buffer:', JSON.stringify(full))
mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/replay.json', JSON.stringify({ info, full, marks, shots, played, same }, null, 1))
console.log(errors.length ? errors.slice(0, 20).join('\n') : 'No page errors')
await browser.close()
process.exit(same && !errors.length && !stepped.playing && full.seconds >= 15 ? 0 : 1)
