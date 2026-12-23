// Touch controls in an emulated phone. Real touch sequences go through the
// browser's own gesture recogniser (CDP Input), so a long press, pinch or
// double tap that the page fails to block shows up here.
//   HOLD=130   seconds to keep the accelerator down
//   KEEP=1     report every check instead of stopping at the first failure
//   ONLY=text  run only the checks whose name contains the text
//   SKIP=text  leave those out, so that two runs can share the work
import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const url = process.argv[2] || 'http://127.0.0.1:5184/'
const HOLD = +(process.env.HOLD || 130)
const browser = await launch()
const context = await browser.newContext({
  viewport: { width: 852, height: 393 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  // A Mac with a touch screen is taken for an iPad, which has no back gesture.
  userAgent:
    'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
})
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
const cdp = await context.newCDPSession(page)
const wait = ms => page.waitForTimeout(ms)
let failed = 0
async function check(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return
  if (process.env.SKIP && name.includes(process.env.SKIP)) return
  try {
    const detail = await fn()
    console.log('ok   ' + name + (detail ? ' — ' + detail : ''))
  } catch (err) {
    failed++
    console.log('FAIL ' + name + ' — ' + err.message.split('\n').filter(Boolean).slice(0, 5).join(' '))
    if (!process.env.KEEP) throw err
    // Do not let one failure spoil the next check.
    await lift().catch(() => {})
    await resume().catch(() => {})
  }
}
// Fingers by id. Each change sends every finger still on the glass.
const fingers = new Map()
const send = type => {
  const touchPoints = [...fingers].map(([id, p]) => ({ id, x: p.x, y: p.y }))
  return cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
}
const down = (id, p) => (fingers.set(id, { ...p }), send('touchStart'))
const move = (id, p) => (fingers.set(id, { ...p }), send('touchMove'))
// Lifting one of several fingers names that finger; an empty list lifts all.
const up = id => {
  const p = fingers.get(id)
  fingers.delete(id)
  return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...p }] })
}
const lift = async () => {
  fingers.clear()
  await send('touchEnd')
}
const centre = async selector => {
  const b = await page.locator(selector).first().boundingBox()
  assert.ok(b, selector + ' is not visible')
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const keys = () =>
  page.evaluate(() =>
    Object.entries(game.keys)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .sort()
      .join('+')
  )
const native = () => page.evaluate(() => window.native.splice(0))
const resume = async () => {
  await page.evaluate(() => game.paused && game.menu.close())
  await wait(80)
}

try {
  await page.addInitScript(() => {
    window.native = []
    // Runs after every page handler: whatever is still not cancelled happens.
    for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange'])
      window.addEventListener(type, e => {
        if (!e.defaultPrevented) window.native.push(type + ' on ' + (e.target.id || e.target.nodeName))
      })
    document.addEventListener('selectionchange', () => {
      if (String(getSelection()).trim()) window.native.push('selection')
    })
    window.addEventListener('pointercancel', () => window.native.push('pointercancel'), true)
  })
  await page.goto(url)
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  await wait(400)

  await check('long press on every control opens nothing', async () => {
    const targets = [
      '[data-press="KeyA"]',
      '[data-press="KeyD"]',
      '[data-press="Space"]',
      '[data-press="KeyS"]',
      '[data-press="KeyW"]',
      '[data-press="KeyX"]',
      '#language',
      '#audio',
      '#mapOpen',
      '#speedo',
    ]
    for (const selector of targets) {
      await down(1, await centre(selector))
      await wait(1300)
      await up(1)
      await wait(120)
      assert.deepEqual(await native(), [], selector)
      await resume()
    }
    await down(1, { x: 426, y: 180 })
    await wait(1300)
    await up(1)
    assert.deepEqual(await native(), [], 'the road')
    return targets.length + 1 + ' places, 1.3 s each'
  })
  await page.evaluate(() => game.settings.language === 'en' && game.toggleLanguage())

  await check('long press in the garage does not pick up a picture', async () => {
    await page.evaluate(() => game.menu.open(1))
    await wait(300)
    await down(1, await centre('.garage img'))
    await wait(1300)
    await move(1, { x: 500, y: 330 })
    await wait(100)
    await lift()
    const seen = await native()
    await resume()
    // Scrolling the menu takes the pointer over; that is not a gesture.
    assert.deepEqual(
      seen.filter(n => n !== 'pointercancel'),
      []
    )
  })

  await check('pinch, double tap and swipe leave the page still', async () => {
    const before = await page.evaluate(() => [visualViewport.scale, scrollX, scrollY, innerWidth])
    await down(1, { x: 380, y: 180 })
    await down(2, { x: 470, y: 180 })
    for (let i = 1; i < 14; i++) {
      fingers.set(1, { x: 380 - i * 12, y: 180 })
      await move(2, { x: 470 + i * 12, y: 180 })
      await wait(16)
    }
    await lift()
    for (let i = 0; i < 2; i++) {
      await down(1, { x: 426, y: 190 })
      await up(1)
      await wait(60)
    }
    await down(1, { x: 426, y: 60 })
    for (let i = 1; i < 14; i++) await move(1, { x: 426, y: 60 + i * 22 })
    await lift()
    await wait(400)
    assert.deepEqual(await page.evaluate(() => [visualViewport.scale, scrollX, scrollY, innerWidth]), before)
    assert.deepEqual(await native(), [])
  })

  await check('Safari gesture events are cancelled', async () => {
    const result = await page.evaluate(() =>
      ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'selectstart', 'dragstart'].map(type => {
        const e = new Event(type, { bubbles: true, cancelable: true })
        document.querySelector('#touch [data-press="KeyW"]').dispatchEvent(e)
        return e.defaultPrevented
      })
    )
    await native()
    assert.ok(result.every(Boolean), result.join())
  })

  await check('three fingers steer, drive and pull the handbrake', async () => {
    await resume()
    await down(1, await centre('[data-press="KeyW"]'))
    await down(2, await centre('[data-press="KeyA"]'))
    await down(3, await centre('[data-press="Space"]'))
    await wait(60)
    assert.equal(await keys(), 'KeyA+KeyW+Space')
    await up(2)
    await wait(40)
    assert.equal(await keys(), 'KeyW+Space')
    await down(4, await centre('[data-press="KeyD"]'))
    await up(3)
    await wait(40)
    assert.equal(await keys(), 'KeyD+KeyW')
    await lift()
    await wait(40)
    assert.equal(await keys(), '')
  })

  await check('two fingers on one button: the first to leave does not release it', async () => {
    const p = await centre('[data-press="KeyW"]')
    await down(1, { x: p.x - 12, y: p.y })
    await down(2, { x: p.x + 12, y: p.y })
    await up(1)
    await wait(40)
    assert.equal(await keys(), 'KeyW')
    await up(2)
    await wait(40)
    assert.equal(await keys(), '')
  })

  await check('the pause button works while the accelerator is held', async () => {
    await down(1, await centre('[data-press="KeyW"]'))
    await down(2, await centre('#pause'))
    await wait(50)
    await up(2)
    await wait(150)
    const paused = await page.evaluate(() => game.paused)
    await lift()
    await resume()
    assert.equal(paused, true)
  })

  await check('looking around with a second finger does not jump', async () => {
    await page.evaluate(() => (game.stage.orbit = 0))
    await down(1, { x: 330, y: 170 })
    await down(2, { x: 560, y: 170 })
    for (let i = 0; i < 6; i++) {
      fingers.set(1, { x: 330 + (i % 2), y: 170 })
      await move(2, { x: 560 - (i % 2), y: 170 })
    }
    const orbit = await page.evaluate(() => game.stage.orbit)
    await lift()
    assert.ok(Math.abs(orbit) < 0.1, 'camera moved by ' + orbit.toFixed(2) + ' rad')
  })

  await check('text fields in the settings stay usable', async () => {
    await page.evaluate(() => {
      game.menu.open(4)
      document
        .querySelector('#content .split > div')
        .insertAdjacentHTML('afterbegin', '<input id="probe" type="text"><textarea id="probe2"></textarea>')
    })
    await page.locator('#probe').tap()
    await page.keyboard.type('Mayhem vicc 42')
    await page.keyboard.press('Space')
    const state = await page.evaluate(() => {
      const el = document.querySelector('#probe')
      const events = ['contextmenu', 'selectstart'].map(type => {
        const e = new Event(type, { bubbles: true, cancelable: true })
        el.dispatchEvent(e)
        return e.defaultPrevented
      })
      el.select()
      const style = getComputedStyle(el)
      return {
        value: el.value,
        focused: document.activeElement === el,
        tab: game.menu.index,
        selected: el.selectionEnd - el.selectionStart,
        events,
        select: style.userSelect,
        size: parseFloat(style.fontSize),
      }
    })
    assert.equal(state.value, 'Mayhem vicc 42 ')
    assert.equal(state.tab, 4, 'typing must not reach the game')
    assert.ok(state.focused && state.selected === 15)
    assert.deepEqual(state.events, [false, false], 'the field keeps its own menu')
    assert.equal(state.select, 'text')
    assert.ok(state.size >= 16, 'Safari zooms in below 16px')
    await page.locator('#probe2').tap()
    await page.keyboard.type('wasd')
    assert.equal(await page.locator('#probe2').inputValue(), 'wasd')
    await native()
  })

  await check('menus still scroll, but do not zoom', async () => {
    await page.evaluate(() => game.menu.open(4))
    await wait(100)
    await down(1, { x: 600, y: 330 })
    for (let i = 1; i < 16; i++) {
      await move(1, { x: 600, y: 330 - i * 14 })
      await wait(16)
    }
    await lift()
    await wait(200)
    const top = await page.evaluate(() => document.querySelector('#overlay').scrollTop)
    assert.ok(top > 60, 'scrolled ' + top)
    await down(1, { x: 380, y: 200 })
    await down(2, { x: 470, y: 200 })
    for (let i = 1; i < 12; i++) {
      fingers.set(1, { x: 380 - i * 12, y: 200 })
      await move(2, { x: 470 + i * 12, y: 200 })
      await wait(16)
    }
    await lift()
    assert.equal(await page.evaluate(() => visualViewport.scale), 1)
    await native()
    await resume()
    return Math.round(top) + ' px'
  })

  await check('sound starts from a touch', async () => {
    await down(1, await centre('[data-press="KeyW"]'))
    await up(1)
    await page.waitForFunction(() => game.audio.ctx?.state === 'running', null, { timeout: 3000 })
  })

  await check('the screen stays on while driving, not in the menu', async () => {
    await context.grantPermissions(['screen-wake-lock'], { origin: new URL(url).origin }).catch(() => {})
    await down(1, await centre('[data-press="KeyW"]'))
    await up(1)
    await wait(200)
    const driving = await page.evaluate(() => game.awake?.lock?.released)
    await page.evaluate(() => game.menu.open())
    await wait(200)
    const menu = await page.evaluate(() => game.awake?.lock?.released)
    await resume()
    assert.deepEqual([driving, menu], [false, true])
  })

  await check('the Android back gesture pauses instead of leaving', async () => {
    await page.locator('#pause').tap({ timeout: 4000 })
    await page.locator('[data-do="resume"]').first().tap({ timeout: 4000 })
    await wait(100)
    const steps = await page.evaluate(() => history.length)
    assert.ok(steps > 1 && (await page.evaluate(() => !!history.state?.driving)), 'no guard entry')
    await page.evaluate(() => history.back())
    await wait(300)
    assert.equal(await page.evaluate(() => game.paused), true)
    assert.equal(page.url(), url)
    await resume()
  })

  await check('controls clear the notch and the home indicator', async () => {
    const box = async s => page.locator(s).boundingBox()
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: {
        left: 59,
        leftMax: 59,
        right: 59,
        rightMax: 59,
        bottom: 21,
        bottomMax: 21,
        top: 0,
        topMax: 0,
      },
    })
    await wait(200)
    for (const s of [
      '[data-press="KeyA"]',
      '[data-press="KeyW"]',
      '#mapOpen',
      '#pause',
      '#speedo',
      '#wordmark',
    ]) {
      const b = await box(s)
      assert.ok(
        b.x >= 50 && b.x + b.width <= 852 - 50 && b.y + b.height <= 393 - 12,
        s + ' ' + JSON.stringify(b)
      )
    }
    await page.screenshot({ path: shotPath('touch-notch') })
    await page.evaluate(() => game.menu.open(4))
    await wait(150)
    const menu = await box('#overlay section')
    await page.screenshot({ path: shotPath('touch-settings') })
    assert.ok(menu.x >= 58 && menu.x + menu.width <= 852 - 58, 'menu ' + JSON.stringify(menu))
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} })
    await resume()
  })

  await check('accelerator held for ' + HOLD + ' s', async () => {
    await page.evaluate(() => {
      game.setBaby(true)
      window.lost = []
      window.held = 0
      window.sampler = setInterval(() => {
        if (game.keys.KeyW && !game.paused) window.held++
        else window.lost.push(Math.round(performance.now()))
      }, 100)
    })
    const p = await centre('[data-press="KeyW"]')
    const steer = [await centre('[data-press="KeyA"]'), await centre('[data-press="KeyD"]')]
    const camera = await centre('[data-press="KeyC"]')
    await native()
    await down(1, p)
    await page.evaluate(() => (window.lost.length = window.held = 0))
    const start = Date.now()
    let n = 0
    while (Date.now() - start < HOLD * 1000) {
      n++
      // A thumb never rests quite still, and now and then it leaves the button.
      const off = n % 7 === 0 ? 60 : 0
      await move(1, { x: p.x + Math.sin(n) * 5 - off, y: p.y + Math.cos(n * 1.7) * 5 - off })
      if (n % 3 === 0) {
        await down(2, n % 15 === 0 ? camera : steer[n % 2])
        await wait(n % 9 === 0 ? 900 : 180)
        await up(2)
      }
      // Long, completely still stretches are what start a native long press.
      await wait(n % 5 === 0 ? 4000 : 350)
    }
    const { held, lost } = await page.evaluate(() => {
      clearInterval(window.sampler)
      return { held: window.held, lost: window.lost }
    })
    const seen = await native()
    await lift()
    await wait(60)
    assert.deepEqual(lost, [], 'the press was lost')
    assert.deepEqual(seen, [])
    assert.equal(await keys(), '')
    await page.evaluate(() => game.setBaby(false))
    return held + ' samples, never released; ' + n + ' movements'
  })
  assert.deepEqual(errors, [])
  console.log(failed ? failed + ' checks failed' : 'All touch checks passed')
} finally {
  await browser.close()
}
process.exitCode = failed ? 1 : 0
