import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  // Starts in Hungarian and switches to English halfway.
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 820 },
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://127.0.0.1:5184',
          localStorage: [{ name: 'mayhem-city-2.preferences.v1', value: '{"language":"hu"}' }],
        },
      ],
    },
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.stack?.slice(0, 350))
  })
  page.on('console', m => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text().slice(0, 180))
    }
  })
  const ready = async () => {
    await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
    assert.deepEqual(errors, [])
  }
  const shot = async n => page.screenshot({ path: shotPath('baby' + n), quality: 93 })
  const click = async selector => page.locator(selector).click({ timeout: 8000 })
  await page.goto('http://127.0.0.1:5184/' + (process.env.QUERY || ''))
  await ready()
  assert.equal(await page.evaluate(() => window.stats.baby), false)
  await page.evaluate(() => {
    const { car, crowd, traffic, fx } = game
    for (let i = 0; i < 6; i++) game.charge(4500, 'Fender bender', 'Bit rude.')
    traffic.next = 0
    traffic.wanted(0.1, car, game.tier, false)
    car.damage = 42
    const walker = crowd.people.find(p => p.state === 'walk')
    crowd.throw(walker, car.vel.clone().set(0, 1, -7), true)
    fx.scatter(car.pos, 'panel', 2, 1, 0xff8844, [0.3, 0.2, 0.1])
    if (!traffic.cops.length || !crowd.dolls.length) throw Error('start chase and ragdoll first')
    game.menu.open()
  })
  await page.waitForTimeout(510)
  await shot('-menu')
  await click('[data-setting="baby"]')
  await page.waitForFunction(() => window.stats.baby)
  await page.waitForTimeout(540)
  await shot('')
  assert.equal(await page.locator('#starScore').isVisible(), true)
  assert.equal(await page.locator('.bill').isVisible(), false)
  assert.equal(await page.locator('.brand small').textContent(), 'Csillagvadászat')
  assert.deepEqual(
    await page.evaluate(() => [
      game.car.damage,
      game.heat,
      game.tier,
      game.traffic.cops.length,
      game.crowd.dolls.length,
      game.fx.items.length,
      game.stage.flashing,
    ]),
    [0, 0, 0, 0, 0, 0, false]
  )
  const test = await page.evaluate(() => {
    game.paused = true
    const { car, traffic, sim, props, crowd, trail } = game
    const origin = { x: 2.17, z: 34 }
    game.transport(origin)
    game.clearInputs()
    const p = crowd.people.find(p => p.state === 'walk' && !p.partner)
    const setup = (z, seat = false) => {
      Object.assign(p, {
        x: origin.x,
        y: 0.11,
        z,
        jump: null,
        lift: 0,
        state: seat ? 'sit' : 'pose',
        freeze: 10,
        seat: seat ? { sitter: p } : null,
        role: 'phone',
      })
    }
    const dist = () => Math.abs(p.x - car.pos.x)
    const step = () => game.step()
    let peak = 0,
      lift = 0,
      unsafe = 0,
      aside = 0
    const normalBill = game.damage
    const initial = trail.total
    setup(24, true)
    car.body.setLinvel({ x: 0, y: 0, z: -20 }, true)
    for (let i = 0; i < 80; i++) {
      step()
      peak = Math.max(peak, car.kph)
      lift = Math.max(lift, p.lift || 0)
      if (Math.abs(p.z - car.pos.z) < car.s.l / 2 + 0.32) {
        if (dist() < car.s.w / 2 + 0.38) unsafe++
        else aside++
      }
    }
    const pickups = trail.total - initial
    const seated = p.seat !== null
    game.transport(origin)
    setup(34)
    step()
    const sudden = dist()
    setup(40)
    car.body.setLinvel({ x: 0, y: 0, z: 10 }, true)
    for (let i = 0; i < 40; i++) step()
    const reverse = dist()
    crowd.throw(p, car.vel)
    crowd.spill(traffic.all[0], car.vel)
    game.charge(3000, 'Fender bender', 'Bit rude.')
    const trafficCar = traffic.all.find(o => o.speed > 3 && o.y < 1)
    setup(0)
    p.x = trafficCar.x
    p.z = trafficCar.z
    p.y = trafficCar.y
    step()
    const ai = !!p.jump
    car.body.setTranslation({ x: 0, y: -9, z: 0 }, true)
    step()
    const returned = car.pos.y > -1
    const activeRiders = traffic.all.filter(o => ['motor', 'bike', 'scooter'].includes(o.type)).length
    // Exercise the real contact queue, rather than calling the impact handlers.
    // Aim at an occupied bench in a clear lane and check both the hop and the bench.
    game.transport(origin)
    setup(27, true)
    const bench = { type: 'bench', x: p.x, y: 0.03, z: p.z, q: car.rot.clone().identity(), sitter: p }
    p.seat = bench
    props.activate(bench)
    let bumps = 0,
      hopped = false
    const onBump = crowd.onBump
    crowd.onBump = () => bumps++
    car.hasDriven = true
    car.body.setLinvel({ x: 0, y: 0, z: -21 }, true)
    for (let i = 0; i < 55; i++) {
      step()
      if (p.lift > 0.6 && !p.seat) hopped = true
    }
    const moved =
      bench.broken &&
      Math.hypot(bench.x - bench.body.translation().x, bench.z - bench.body.translation().z) > 0.5
    props.drop(bench)
    game.repair(true)
    // An offset collision should crumple both vehicles without ejecting
    // an officer, charging the player or starting a pursuit.
    const patrol = traffic.patrols.find(o => !o.crash)
    traffic.deactivate(patrol)
    const edge = traffic.vehicles.find(o => o.edge.d === 0 && o.edge.road === 0 && o.edge.to.z === 0).edge
    Object.assign(patrol, {
      edge,
      dir: 0,
      turn: null,
      plan: null,
      outer: false,
      road: 0,
      vert: true,
      offset: 2.17,
      x: 2.17,
      z: 24,
      y: 0,
      yaw: 0,
      speed: 0,
      desired: 0,
    })
    patrol.q.identity()
    game.transport({ x: 2.8, z: 34 })
    car.hasDriven = true
    car.body.setLinvel({ x: 0, y: 0, z: -25 }, true)
    for (let i = 0; i < 70; i++) step()
    traffic.draw(car)
    const wreck = traffic.render.wrecks.get(patrol)
    const dented = parts =>
      parts.some(part =>
        part.geometry.attributes.position.array.some(
          (value, i) => Math.abs(value - part.userData.original[i]) > 0.12
        )
      )
    const collision = {
      moved,
      hopped,
      damage: car.damage,
      playerDent: dented(game.model.objects),
      patrolDent: !!wreck && dented(wreck.children),
      wreckVisible: !!wreck?.visible && traffic.all.includes(patrol),
      noPenalties:
        game.damage === normalBill && !game.tier && !game.heat && !traffic.cops.length && !game.wrecks,
      protected: !bumps && !crowd.dolls.length && !patrol.lost && !p.doll,
      calm: !game.stage.shake && !game.flash,
    }
    crowd.onBump = onBump
    game.transport(origin)
    game.clearInputs()
    game.paused = false
    return {
      lift,
      peak,
      unsafe,
      aside,
      pickups,
      seated,
      sudden,
      reverse,
      ai,
      collision,
      returned,
      activeRiders,
      stars: trail.points.length,
      sim: sim.time,
    }
  })
  console.log('Baby driving', test)
  assert.ok(test.lift > 0.95 && test.peak > 60 && test.aside > 0 && test.unsafe === 0)
  assert.ok(test.pickups === 1 && !test.seated && test.sudden > 1.5 && test.reverse > 1.5 && test.ai)
  assert.ok(test.collision.damage > 5)
  assert.ok(Object.values(test.collision).every(Boolean))
  assert.ok(test.returned && !test.activeRiders)
  await page.waitForFunction(() => window.stats.stars === 1)
  await click('#pause')
  for (const [width, height] of [
    [320, 674],
    [896, 414],
    [1366, 820],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(120)
    assert.ok(
      await page.evaluate(() => {
        const overlay = document.querySelector('#overlay'),
          title = document.querySelector('h1.hunt')
        return overlay.scrollWidth <= overlay.clientWidth + 1 && title.scrollWidth <= title.clientWidth + 2
      }),
      'Baby menu overflow at ' + width
    )
  }
  await shot('-hu-pause')
  await click('[data-do="repair"]')
  await page.waitForFunction(
    () => window.stats.damage === 0 && document.querySelector('#health i').style.width === '100%'
  )
  assert.equal(await page.evaluate(() => game.model.panels.front.visible), true)
  await click('#language')
  assert.equal(await page.locator('#starScore small').textContent(), 'Baby mode')
  assert.equal(await page.locator('#starTotal').textContent(), '1')
  await click('#pause')
  await shot('-pause')
  assert.ok((await page.locator('#content').innerText()).toLowerCase().includes('stars collected'))
  await click('[data-tab="3"]')
  assert.ok((await page.locator('#content').innerText()).includes('People hop aside'))
  await click('[data-tab="1"]')
  await click('[data-car="3"]')
  assert.equal(await page.evaluate(() => game.trail.total), 1)
  await page.reload()
  await ready()
  assert.equal(await page.evaluate(() => window.stats.baby && game.settings.language === 'en'), true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(540)
  await shot('-portrait')
  await click('#pause')
  await click('[data-tab="4"]')
  await click('[data-setting="baby"]')
  await click('#close')
  await page.waitForFunction(() => !window.stats.baby)
  assert.equal(await page.locator('#starScore').isVisible(), false)
  assert.equal(await page.locator('.bill').isVisible(), true)
  assert.equal(
    await page.evaluate(() => {
      game.charge(180, 'Test', '')
      return (
        game.tier === 1 &&
        !game.trail.gems.mesh.visible &&
        [...game.props.active].every(o => o.body.isDynamic())
      )
    }),
    true
  )
  assert.deepEqual(errors, [])
  // Start without a saved preference and use the direct link. Drive with
  // actual keyboard events through the first star.
  await page.evaluate(() => localStorage.removeItem('mayhem-city-2.preferences.v1'))
  await page.goto('about:blank')
  await page.setViewportSize({ width: 1366, height: 820 })
  await page.goto('http://127.0.0.1:5184/#baba')
  await ready()
  assert.equal(await page.evaluate(() => window.stats.baby), true)
  await page.waitForTimeout(620)
  await shot('-direct')
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.stats.stars >= 1)
  await page.keyboard.up('w')
  assert.equal(await page.locator('#starTotal').textContent(), '1')
  await click('#pause')
  await click('[data-tab="4"]')
  await click('[data-setting="baby"]')
  assert.equal(await page.evaluate(() => location.hash), '')
  await click('#close')
  await page.waitForFunction(() => !window.stats.baby)
  assert.deepEqual(errors, [])
  console.log('Mode switching, direct link, keyboard collection, persistence and both languages passed.')
} finally {
  await browser.close()
}
