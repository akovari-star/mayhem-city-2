import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
import { places, districts } from '../src/map.js'
import { hu, decimal, language, number, pounds, setLanguage, t } from '../src/i18n.js'

for (const place of [...places, ...districts]) {
  for (const key of [place.name, place.type, place.road].filter(Boolean)) assert.ok(hu[key], key)
}
assert.equal(language, 'en')
setLanguage('hu')
assert.equal(decimal(2.5), '2,5')
assert.equal(pounds(12.4, 2), '12,40 £')
assert.equal(number(12345), '12 345')
setLanguage('en')
assert.equal(decimal(2.5), '2.5')
assert.equal(pounds(12345), '£12,345')
assert.equal(t('Tea break.'), 'Tea break.')
const browser = await launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.message.slice(0, 250))
  })
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const ready = async () => {
    await page.waitForFunction(
      () =>
        window.stats?.t > 9 || /hardware|hardveres/.test(document.querySelector('#boot span')?.textContent),
      null,
      { timeout: 60000 }
    )
    assert.deepEqual(errors, [])
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
  }
  await page.goto('http://127.0.0.1:5184/' + (process.env.QUERY || ''))
  await ready()
  const shot = async label => {
    await page.waitForTimeout(130)
    await page.screenshot({ path: shotPath('lang-' + label), quality: 95 })
  }
  const check = async (selector, text) =>
    assert.equal((await page.locator(selector).first().textContent()).trim(), text, selector)
  const click = selector => page.locator(selector).first().click({ timeout: 5000 })
  const tab = i => click('[data-tab="' + i + '"]')
  const locale = async code => {
    assert.equal(await page.locator('html').getAttribute('lang'), code)
    await check('#language', code === 'hu' ? 'EN' : 'HU')
    await check('.bill header', code === 'hu' ? 'OKOZOTT KÁR' : 'CITY DAMAGE')
    await check('#touch [data-press="KeyW"]', code === 'hu' ? 'GÁZ' : 'GAS')
    assert.equal(
      await page.locator('#pause').getAttribute('aria-label'),
      code === 'hu' ? 'Játék szüneteltetése' : 'Pause game'
    )
  }
  const dimensions = async label => {
    const [overflow, items] = await page.evaluate(() => {
      const overlay = document.querySelector('#overlay')
      return [
        overlay.scrollWidth - overlay.clientWidth,
        [...overlay.querySelectorAll('button,h1,h2,.row')]
          .filter(o => o.scrollWidth > o.clientWidth + 3 && o.offsetWidth > 0)
          .map(o => [o.textContent.slice(0, 28), o.scrollWidth - o.clientWidth]),
      ]
    })
    if (overflow > 1 || items.length) console.log(label, { overflow, items })
    assert.ok(overflow <= 1, 'horizontal menu overflow ' + label)
  }
  // Redrawing the same texture moves a few pixels by one shade, so this counts
  // the pixels that changed visibly since the copy called `name`.
  const keepMaps = name =>
    page.evaluate(name => {
      const { art, advert, interior } = game.city
      window.maps ??= {}
      window.maps[name] = [art.signs, advert, interior].map(m => {
        const c = m.map.image
        return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.slice()
      })
    }, name)
  const changed = (a, b) =>
    page.evaluate(
      ([a, b]) =>
        window.maps[a].map((data, k) => {
          const other = window.maps[b][k]
          let n = 0
          for (let i = 0; i < data.length; i += 4)
            if ([0, 1, 2, 3].some(j => Math.abs(data[i + j] - other[i + j]) > 2)) n++
          return n
        }),
      [a, b]
    )
  // A first visit starts in English.
  await locale('en')
  await check('.brand small', 'Traffic laws are merely suggestions.')
  await check('#area span', 'Downtown')
  assert.equal(await page.title(), 'MAYHEM CITY 2 — Traffic laws are merely suggestions.')
  await click('#language')
  await locale('hu')
  await check('.brand small', 'A KRESZ csak ajánlás.')
  await check('#area span', 'Belváros')
  await shot('hu')
  await keepMaps('hu')
  await click('#pause')
  const huTitles = ['Teaszünet.', 'Válassz autót!', 'Válassz úti célt!', 'Irányítás', 'Beállítások']
  for (let i = 0; i < 5; i++) {
    await tab(i)
    await check(i === 2 ? '#content h2' : '#content h1', huTitles[i])
    await dimensions(i)
    await shot(['pause', 'garage', 'map', 'controls', 'settings'][i])
  }
  await click('[data-setting="language"]')
  await check('#content h1', 'Settings')
  await locale('en')
  await keepMaps('en')
  assert.ok(
    (await changed('hu', 'en')).every(n => n > 1000),
    'all scene texture atlases should change'
  )
  await tab(2)
  await click('[data-stop="9"]')
  await click('[data-do="route"]')
  await page.waitForFunction(() => game.hud.path)
  await check('#area span', 'West Causeway')
  await shot('en')
  await page.evaluate(() => {
    window.refs = [game.car, game.sim, game.traffic.vehicles[0], game.hud.destination]
    game.charge(775, 'Window shopping', 'Do come in. Everyone else has.')
    game.hud.event('Window shopping', 'Do come in. Everyone else has.', 775, 12)
    game.hud.ticker('Dispatch — Has anyone tried asking them nicely?', 12)
    game.hud.comic(game.car.pos.clone(), 'Bit rude.')
    for (const v of game.hud.comics) v.life = 12
  })
  await click('#language')
  await locale('hu')
  await check('#area span', 'Nyugati töltésút')
  await check('#event p', 'Kerülj beljebb! A kirakat már bent van.')
  await check('#callout', 'Központ – Próbálta már valaki szépen megkérni, hogy álljon meg?')
  await check('#report', 'FIGYELMEZTETÉS')
  assert.ok((await page.locator('#comicLayer').textContent()).includes('Ejnye.'))
  await keepMaps('back')
  assert.deepEqual(await changed('hu', 'back'), [0, 0, 0])
  assert.ok(
    await page.evaluate(
      () =>
        [game.car, game.sim, game.traffic.vehicles[0], game.hud.destination].every(
          (item, i) => window.refs[i] === item
        ) && game.damage === 775
    )
  )
  await shot('messages')
  await page.evaluate(() => {
    game.outcome = 'Case dismissed. The courthouse was destroyed during the pursuit.'
    game.menu.open(5)
  })
  await check('#content h1', 'Elkaptak.')
  await check('#content p', hu['Case dismissed. The courthouse was destroyed during the pursuit.'])
  await shot('arrest')
  await click('[data-do="restart"]')
  await click('#pause')
  for (const [width, height] of [
    [896, 414],
    [700, 900],
    [390, 844],
    [320, 674],
  ]) {
    await page.setViewportSize({ width, height })
    for (let i = 0; i < 5; i++) {
      await tab(i)
      await dimensions([width, i])
      if (width === 390 || (width === 896 && i === 4)) await shot(width + '-' + i)
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await click('[data-setting="language"]')
  await page.reload()
  await ready()
  await locale('en')
  await check('.brand small', 'Traffic laws are merely suggestions.')
  await click('#language')
  await page.reload()
  await ready()
  await locale('hu')
  console.log(
    'Both languages, immediate UI, event, map and three texture updates, saved preferences, menu widths and game state passed'
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
