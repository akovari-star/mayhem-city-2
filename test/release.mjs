import { launch, shotPath, WEBGL } from './browser.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
let browser
try {
  const url = pathToFileURL(resolve('MAYHEM CITY 2.html')).href
  for (let mode of process.env.MODE ? [process.env.MODE] : ['gpu', 'gl', 'touch']) {
    await browser?.close()
    browser = await launch(mode === 'gl' ? WEBGL : [])
    const touch = mode === 'touch'
    const context = await browser.newContext({
      viewport: touch ? { width: 896, height: 414 } : { width: 1440, height: 900 },
      isMobile: touch,
      hasTouch: touch,
      offline: true,
    })
    const page = await context.newPage()
    let errors = [],
      network = []
    page.on('pageerror', err => {
      errors.push(err.message)
      console.error(err.stack?.slice(0, 320))
    })
    page.on('request', req => {
      if (/^https?:/.test(req.url())) network.push(req.url())
    })
    page.on('console', m => {
      if (['warning', 'error'].includes(m.type()) && !m.text().includes('deprecated parameters')) {
        if (errors.length < 3) console.log(m.text().slice(0, 400))
        errors.push(m.text())
      }
    })
    await page.goto(url + (mode === 'gl' ? '?gl' : ''))
    await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
    const wait = t => page.waitForTimeout(t)
    const shot = async n => page.screenshot({ path: shotPath(n), quality: 94 })
    await wait(610)
    await shot('release-' + mode)
    const before = await page.evaluate(() => window.stats)
    const language = page.locator('#language')
    assert.equal(await language.textContent(), 'HU')
    assert.equal(await page.locator('.brand small').textContent(), 'Traffic laws are merely suggestions.')
    if (touch) await language.tap()
    else await language.click()
    assert.equal(await language.textContent(), 'EN')
    assert.equal(await page.locator('html').getAttribute('lang'), 'hu')
    assert.equal(await page.locator('.brand small').textContent(), 'A KRESZ csak ajánlás.')
    if (touch) await language.tap()
    else await language.click()
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    if (mode === 'gl') assert.equal(before.gpu, false)
    if (touch) {
      await page.setViewportSize({ width: 390, height: 844 })
      await wait(270)
      await shot('release-portrait')
      const row = await page.locator('#quick').boundingBox()
      for (const selector of ['.nav', '.dials']) {
        const dial = await page.locator(selector).boundingBox()
        assert.ok(dial.y + dial.height + 8 < row.y, 'portrait touch controls should clear the dashboard')
      }
      await page.setViewportSize({ width: 896, height: 414 })
      await wait(270)
      const b = await page.locator('[data-press="KeyW"]').boundingBox()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: b.x + 10, y: b.y + 10 }],
      })
      await wait(1200)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await page.keyboard.down('w')
      await wait(1240)
      await page.keyboard.up('w')
    }
    const moving = await page.evaluate(() => window.stats)
    console.log(mode, JSON.stringify(moving))
    assert.ok(moving.kph > 12, 'vehicle did not accelerate')
    await page.keyboard.press('l')
    await wait(550)
    await shot('release-dusk-' + mode)
    await page.keyboard.press('Escape')
    await page.locator('[data-tab="4"]').click()
    const dusk = page.locator('[data-setting="dusk"] span').last()
    assert.equal(await dusk.textContent(), 'Dusk')
    await page.locator('[data-setting="language"]').click()
    assert.equal(await dusk.textContent(), 'Alkonyat')
    if (mode !== 'gl') await page.locator('[data-setting="language"]').click()
    await page.locator('[data-setting="dusk"]').click()
    for (let k = 0; k < 3; k++) {
      await page.locator('[data-setting="quality"]').click()
      await page.keyboard.press('Escape')
      await wait(410)
      await page.keyboard.press('Escape')
      await page.locator('[data-tab="4"]').click()
    }
    await page.locator('[data-tab="1"]').click()
    await page.locator('[data-car="3"]').click()
    await wait(426)
    await page.keyboard.press('c')
    await page.keyboard.press('r')
    await page.keyboard.press('f')
    await wait(540)
    await shot('release-after-' + mode)
    await page.keyboard.press('m')
    await page.locator('[data-stop="9"]').click()
    await page.locator('[data-do="route"]').click()
    await page.waitForFunction(() => !document.querySelector('#remaining').hidden)
    await wait(260)
    await page.keyboard.press('Escape')
    const baby = page.locator('[data-setting="baby"]')
    if (touch) await baby.tap()
    else await baby.click()
    await page.waitForFunction(
      () => window.stats.baby && window.stats.tier === 0 && window.stats.damage === 0
    )
    await wait(540)
    assert.equal(await page.locator('#starScore').isVisible(), true)
    assert.equal(await page.locator('#condition').isVisible(), true)
    assert.equal(
      await page.locator('.brand small').textContent(),
      mode === 'gl' ? 'Csillagvadászat' : 'Star hunt'
    )
    await shot('release-baby-' + mode)
    if (touch) {
      assert.equal(await page.locator('[data-press="Space"]').isVisible(), false)
      assert.equal(await page.locator('[data-press="KeyR"]').isVisible(), true)
      assert.equal(await page.locator('[data-press="KeyW"]').isVisible(), true)
      await page.setViewportSize({ width: 390, height: 844 })
      await wait(370)
      await shot('release-baby-portrait')
    }
    await page.keyboard.press('Escape')
    await page.locator('[data-tab="4"]').click()
    await baby.click()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !window.stats.baby)
    assert.deepEqual(network, [])
    assert.equal(errors.length, 0)
    await context.close()
  }
} finally {
  await browser?.close()
}
