import { t, language, number, pounds, tagline } from './i18n.js'
import './ui.css'
import { route, units, line } from './navigation.js'
import { arrestTime } from './wanted.js'
import { TAU, clamp, random } from './sim.js'
import { roadsX, roadsZ, roadWidth, bridge, ramps, places, district, causeway } from './map.js'
export const $ = s => document.querySelector(s)
const all = s => Array.from(document.querySelectorAll(s))
const paths = {
  pause: '<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
  sound: '<path d="M11 4 5 9H2v6h3l6 5zM15 9q3 3 0 6M18 5q7 7 0 14"/>',
  mute: '<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6"/>',
  wrench:
    '<path fill="currentColor" stroke="none" d="M22 6a6.6 6.6 0 0 1-8.6 8.3l-8 8a2.6 2.6 0 0 1-3.7-3.7l8-8A6.6 6.6 0 0 1 18 2l-4.1 4.1 3.9 3.9zM4 19a1 1 0 1 0 0 2 1 1 0 0 0 0-2"/>',
  pin: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M12 23C9 19 3 13 3 9a9 9 0 0 1 18 0c0 4-6 10-9 14M12 5a4 4 0 0 0 0 8 4 4 0 0 0 0-8"/>',
  star: '<path d="M12 1.6l3.05 6.37 7.03.92-5.15 4.97 1.26 7.02L12 17.46l-6.19 3.42 1.26-7.02-5.15-4.97 7.03-.92z"/>',
  left: '<path d="M16 3 7 12l9 9"/>',
  right: '<path d="m8 3 9 9-9 9"/>',
  camera: '<path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>',
  recover: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  rear: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  play: '<path fill="currentColor" d="m7 4 12 8-12 8z"/>',
}
export const icon = name =>
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.25" aria-hidden="true">' +
  paths[name] +
  '</svg>'
const key = k => '<kbd data-key="' + (k === 'SPACE' ? 'Space' : 'Key' + k) + '">' + k + '</kbd>'
const keyrow = (k, label, click = false) =>
  '<' +
  (click ? 'button' : 'span') +
  ' data-trigger="' +
  k +
  '"><span class="keys">' +
  k.split(' ').map(key).join('') +
  '</span>' +
  '<span data-i18n="' +
  label +
  '"></span>' +
  '</' +
  (click ? 'button' : 'span') +
  '>'
const touch = (k, txt, name) =>
  '<button data-press="' +
  k +
  '" aria-label="' +
  name +
  '">' +
  (txt.startsWith('<') ? txt : '<span data-i18n="' + txt + '"></span>') +
  '</button>'
function wordmark() {
  const g = $('#wordmark').getContext('2d')
  const r = random(243)
  g.scale(3, 3)
  g.translate(23, 7)
  g.transform(1, -0.027, -0.178, 1, 0, 0)
  g.lineJoin = 'round'
  const text = (s, y, size, color, stroke, x = 0) => {
    g.font = size + 'px Anton'
    g.lineWidth = 7
    g.strokeStyle = '#12141b'
    g.fillStyle = color
    g.save()
    g.scale(1.12, 1)
    if (stroke) {
      g.strokeText(s, x, y + 3)
      g.strokeText(s, x, y)
    } else g.fillText(s, x, y)
    g.restore()
  }
  for (let stroke of [true, false]) {
    text('MAYHEM', 53, 54, '#fff', stroke)
    text('CITY', 96, 47, '#ffcb13', stroke)
    // Part two: a white numeral after shortened speed stripes.
    text('2', 101, 56, '#fff', stroke, 143)
  }
  for (let j = 0; j < 3; j++) {
    g.beginPath()
    g.moveTo(98, 62 + 13 * j)
    g.lineTo(152 - j * 12, 62 + 13 * j)
    g.lineTo(140 - j * 12, 72 + 13 * j)
    g.lineTo(98, 72 + 13 * j)
    g.closePath()
    g.fillStyle = '#ffcb13'
    g.strokeStyle = '#12141b'
    g.lineWidth = 4
    g.stroke()
    g.fill()
  }
  g.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = 'rgba(16,18,24,' + r() * 0.77 + ')'
    g.fillRect(r() * 200, r() * 109, r() ** 3 * 3.1, r() * 0.99)
  }
}
function speedometer(g, rpm) {
  g.setTransform(2, 0, 0, 2, 249, 249)
  g.clearRect(-126, -126, 252, 252)
  let bg = g.createRadialGradient(0, 0, 22, 0, 0, 120)
  bg.addColorStop(0, 'rgba(9,14,24,.4)')
  bg.addColorStop(0.82, 'rgba(7,12,22,.72)')
  bg.addColorStop(1, 'rgba(12,14,23,0)')
  g.fillStyle = bg
  g.beginPath()
  g.arc(0, 0, 121, 0, TAU)
  g.fill()
  const start = 0.402,
    end = 1.099
  function arc(a, b, d, width, color) {
    g.beginPath()
    g.arc(0, 0, d, a * TAU, b * TAU)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  arc(start, end, 113, 1, '#ffffff90')
  for (let i = 0; i < 48; i++) {
    const a = start + (i * (end - start)) / 48
    const k = i / (48 / 8)
    const hot = k >= 6.5,
      on = k < rpm / 1000
    arc(a, a + 0.0115, 104, 10, hot ? (on ? '#ff8b38' : '#ff4538') : on ? '#ffcc14' : '#f6fbffb5')
    if (i % 6 === 0) {
      const u = a * TAU
      g.beginPath()
      g.moveTo(Math.cos(u) * 89, Math.sin(u) * 89)
      g.lineTo(Math.cos(u) * 97, Math.sin(u) * 97)
      g.lineWidth = 2
      g.strokeStyle = 'white'
      g.stroke()
    }
  }
  arc(start, start + clamp(rpm / 8000, 0, 1) * (end - start), 115, 4, '#ffcc14')
  g.font = '700 14px "Barlow Condensed"'
  g.fillStyle = 'white'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; i <= 8; i++) {
    let a = (start + ((end - start) * i) / 8) * TAU
    g.fillStyle = i >= 7 ? '#ff6348' : '#f5f5f5'
    g.fillText(i, Math.cos(a) * 81, Math.sin(a) * 81)
  }
}
function mapBase(g, city, full = false) {
  g.fillStyle = '#21576b'
  g.fillRect(-1200, -1300, 2400, 2600)
  g.fillStyle = '#303744'
  g.fillRect(-526, -726, 845, 1452)
  g.fillRect(381, -726, 145, 1452)
  for (let b of city.blocks) {
    for (let o of b.buildings) {
      g.fillStyle = o.open ? '#50555d' : '#404956'
      g.fillRect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d)
    }
    if (b.park) {
      g.fillStyle = '#32715a'
      g.fillRect(b.x - 40, b.z - 40, 80, 80)
    }
    if (b.station || b.site) {
      g.fillStyle = b.site ? '#826144' : '#5f6674'
      g.fillRect(b.x - 36, b.z - 36, 72, 72)
    }
  }
  for (let fat of [true, false]) {
    g.fillStyle = fat ? '#131a24' : '#c7cdd2'
    for (let x of roadsX) {
      let w = roadWidth(x, true) * 0.77 + (fat ? 4 : 0)
      g.fillRect(x - w * 0.5, -707, w, 1414)
    }
    for (let z of roadsZ) {
      let w = roadWidth(z, false) * 0.77 + (fat ? 4 : 0)
      g.fillRect(-506, z - w / 2, bridge(z) ? 1012 : 806, w)
      if (!bridge(z)) g.fillRect(400, z - w / 2, 106, w)
    }
  }
  g.fillStyle = '#deb97f'
  g.fillRect(-400, -305, 700, 10)
  g.fillStyle = '#bd986e'
  g.fillRect(526, -13, 84, 26)
  g.lineJoin = 'round'
  for (let [width, c] of [
    [22, '#1b2432'],
    [16, '#ede5ca'],
    [1.4, '#e69b2d'],
  ]) {
    g.strokeStyle = c
    g.lineWidth = width
    g.beginPath()
    g.moveTo(-496, 600)
    for (const p of causeway) g.lineTo(p.x, p.z)
    g.lineTo(-496, -600)
    g.stroke()
  }
  if (full) {
    g.save()
    g.fillStyle = '#94c2d5'
    g.font = '800 italic 22px "Barlow Condensed"'
    g.translate(-614, 12)
    g.rotate(-Math.PI / 2)
    g.fillText(t('West Causeway').toUpperCase(), 0, 0)
    g.restore()
    g.strokeStyle = '#ffffff20'
    g.lineWidth = 1.5
    for (let i = -9; i < 8; i++) {
      g.beginPath()
      g.moveTo(i * 100, -758)
      g.lineTo(i * 100, 758)
      g.stroke()
      g.beginPath()
      g.moveTo(-900, i * 100)
      g.lineTo(666, i * 100)
      g.stroke()
    }
  }
  if (full) {
    g.fillStyle = '#efede6'
    g.font = '800 italic 29px "Barlow Condensed"'
    g.textAlign = 'center'
    for (let [x, z, title] of [
      [-247, -470, 'North Heights'],
      [134, -368, 'Financial District'],
      [113, 51, 'Downtown'],
      [-335, 252, 'Little Italy'],
      [225, 450, 'Southbank'],
    ]) {
      g.lineWidth = 5
      g.strokeStyle = '#242737'
      title = t(title).toUpperCase()
      g.strokeText(title, x, z)
      g.fillText(title, x, z)
    }
  }
}
function vector(g, x, y, r, yaw) {
  g.save()
  g.translate(x, y)
  g.rotate(-yaw)
  g.fillStyle = '#ffce13'
  g.strokeStyle = '#191d25'
  g.lineJoin = 'round'
  g.lineWidth = r * 0.26
  g.beginPath()
  g.moveTo(0, -r * 1.35)
  g.lineTo(0.9 * r, r)
  g.lineTo(0, 0.61 * r)
  g.lineTo(-0.9 * r, r)
  g.closePath()
  g.stroke()
  g.fill()
  g.restore()
}
function badge(g, x, y, r, color, text) {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = color
  g.fill()
  g.strokeStyle = '#141823'
  g.lineWidth = r * 0.145
  g.stroke()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#161923'
  g.font = '800 ' + r * 1.17 + 'px Barlow'
  g.fillText(text, x, y - 0.38)
}
export class Hud {
  constructor(city) {
    this.city = city
    this.age = 0
    this.notice = 0
    this.headline = 0
    document.body.insertAdjacentHTML(
      'beforeend',
      `
   <div id="vignette"></div>
   <div id="hud">
    <section class="brand"><canvas id="wordmark" width="666" height="330" aria-label="MAYHEM CITY 2"></canvas><small data-i18n="${tagline}"></small></section>
    <section class="status">
     <div id="starScore">${icon('star')}<div><small data-i18n="Baby mode"></small><strong id="starTotal" aria-live="polite">0</strong></div></div>
     <div class="bill"><header data-i18n="CITY DAMAGE"></header><div id="value">£0</div><div id="combo" hidden><b></b><span></span><i><s></s></i></div><div id="stars">${icon('star').repeat(10)}</div><div id="progress" hidden><div></div></div><div id="bustedMeter" hidden><div></div></div></div>
     <div class="tools"><button id="language" type="button"></button><button id="audio" aria-label="Toggle sound" title="Sound (B)">${icon('sound')}</button><button id="pause" aria-label="Pause game" title="Pause (Esc)">${icon('pause')}</button></div>
    </section>
    <section class="nav"><button aria-label="Open city map" id="mapOpen" title="City map (M)"><canvas id="radar" width="408" height="408"></canvas></button><div id="area">${icon('pin')}<span></span><strong id="remaining" hidden></strong></div></section>
    <section class="dials"><canvas id="speedo" width="498" height="498"></canvas><div id="dialText"><div id="speed"><i>00</i>0</div><div class="unit"><span id="gear">1</span>KM/H</div></div><div id="condition" title="Vehicle condition">${icon('wrench')}<div id="health"><i></i></div></div></section>
    <section id="hint">${keyrow('W A S D', 'Drive')}${keyrow('SPACE', 'Handbrake')}${keyrow('C', 'Camera', true)}${keyrow('R', 'Repair', true)}${keyrow('F', 'Recover', true)}${keyrow('V', 'Garage', true)}</section>
    <div id="comicLayer"></div><section id="event"><h3></h3><p></p></section>
    <section id="callout"></section><section id="report"></section>
   </div>
   <div id="flare"></div>
   <div id="touch">
    <div class="left">${touch('KeyA', icon('left'), 'Turn left')}${touch('KeyD', icon('right'), 'Turn right')}</div>
    <div class="right">${touch('Space', 'DRIFT', 'Handbrake')}${touch('KeyS', 'BRAKE', 'Brake and reverse')}${touch('KeyW', 'GAS', 'Accelerate')}</div>
    <div id="quick">${touch('KeyC', icon('camera'), 'Camera')}${touch('KeyX', icon('rear'), 'Look back')}${touch('KeyR', icon('wrench'), 'Repair')}${touch('KeyF', icon('recover'), 'Recover')}</div>
    <div id="lean" aria-hidden="true"><i></i></div>
   </div>
   <div id="overlay" hidden><section><nav></nav><div id="content"></div></section></div>`
    )
    wordmark()
    this.radar = $('#radar').getContext('2d')
    this.dial = $('#speedo').getContext('2d')
    this.map = document.createElement('canvas')
    this.map.width = 3120
    this.map.height = 3000
    const g = this.map.getContext('2d')
    g.scale(2, 2)
    g.translate(895, 750)
    mapBase(g, city)
    this.comics = []
    // Keep references to the original controls so pointer captures, keyboard
    // handlers and focus survive a locale change.
    this.labels = all('[data-i18n]')
    this.attributes = ['aria-label', 'title'].flatMap(attr =>
      all('#hud [' + attr + '], #touch [' + attr + ']').map(el => [el, attr, el.getAttribute(attr)])
    )
    this.stars = all('#stars svg')
    this.keys = all('[data-key]')
    this.odometer = $('#speed')
    this.leanMark = $('#lean i')
    this.prevSpeed = -1
    this.prevTier = -1
    this.lastMap = -1
    this.lastRpm = -1
    this.lastValue = -1
    this.damage = -1
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }
  // With tilt steering the left thumb is free: brake and handbrake move there.
  // Moving a pressed button ends its pointer capture and so releases it.
  steering(tilted) {
    if (document.body.classList.contains('tilting') === tilted) return
    document.body.classList.toggle('tilting', tilted)
    const [hand, brake] = ['Space', 'KeyS'].map(code => $('#touch [data-press="' + code + '"]'))
    if (tilted) $('#touch .left').append(brake, hand)
    else $('#touch .right').prepend(hand, brake)
  }
  clearMessages() {
    this.notice = this.headline = 0
    this.message = this.announcement = null
    this.comics.length = 0
    $('#comicLayer').replaceChildren()
    for (const id of ['#event', '#callout', '#report']) $(id).classList.remove('show', 'pop')
    this.lastMap = -1
  }
  translate(game) {
    $('.brand small').dataset.i18n = game.settings.baby ? 'Star hunt' : tagline
    this.lastStars = game.trail?.total ?? 0
    $('#starTotal').textContent = number(this.lastStars)
    for (const el of this.labels) el.textContent = t(el.dataset.i18n)
    for (const [el, attr, source] of this.attributes) el.setAttribute(attr, t(source))
    const button = $('#language')
    button.lang = language === 'hu' ? 'en' : 'hu'
    button.textContent = button.lang.toUpperCase()
    button.title = language === 'hu' ? 'Switch to English' : 'Váltás magyarra'
    button.setAttribute('aria-label', button.title)
    $('[data-key="Space"]').textContent = t('SPACE')
    this.lastValue = game.damage
    $('#value').textContent = pounds(game.damage)
    this.area = this.destination || district(game.car.pos.x, game.car.pos.z)
    $('#area span').textContent = t(this.area.name)
    if (this.path) $('#remaining').textContent = units(this.path.metres)
    if (this.status) $('#report').textContent = t(this.status)
    if (this.message) this.renderEvent()
    if (this.announcement) $('#callout').textContent = t(this.announcement)
    for (const item of this.comics) item.label.textContent = t(item.line)
    this.lastMap = -1
  }
  resize() {
    let s = clamp(Math.min(innerHeight / 827, innerWidth / 1370), 0.55, 1.42)
    if (innerWidth < 545) s = Math.max(0.54, innerWidth / 755)
    document.documentElement.style.setProperty('--s', s)
    document.documentElement.style.setProperty('--margin', Math.max(14, 32 * s) + 'px')
  }
  guide(point = null) {
    this.destination = point
    this.path = null
    this.area = null
    this.nextRoute = 0
    $('#remaining').hidden = !point
    if (point) this.ticker(() => t('Route set') + ' • ' + t(point.name), 2.1)
  }
  navigate(c) {
    if (this.destination && this.age >= this.nextRoute) {
      const point = this.destination
      this.path = route(c.pos, point)
      this.nextRoute = this.age + 0.16
      $('#remaining').textContent = units(this.path.metres)
      if (Math.hypot(c.pos.x - point.x, c.pos.z - point.z) < 13) {
        this.guide()
        this.ticker(() => t('Arrived') + ' • ' + t(point.name), 2.2)
      }
    }
  }
  radarDraw(c, traffic, trail) {
    const g = this.radar
    g.setTransform(2, 0, 0, 2, 204, 204)
    g.clearRect(-103, -103, 206, 206)
    g.save()
    g.beginPath()
    g.arc(0, 0, 95, 0, TAU)
    g.clip()
    g.fillStyle = '#16202bdb'
    g.fillRect(-105, -105, 210, 210)
    const scale = clamp(0.732 - c.kph * 0.00138, 0.43, 0.732)
    g.save()
    g.rotate(c.yaw)
    g.scale(scale, scale)
    g.translate(-c.pos.x, -c.pos.z)
    g.globalAlpha = 0.88
    g.drawImage(this.map, -895, -750, 1560, 1500)
    g.globalAlpha = 1
    if (this.path) line(g, this.path.points, 4.7 / scale)
    for (let it of traffic.all) {
      if (it.cop || it.crash || Math.abs(c.pos.x - it.x) > 215 || Math.abs(c.pos.z - it.z) > 215) continue
      g.fillStyle = it.type === 'police' ? '#3ea8ff' : '#424854'
      g.beginPath()
      g.arc(it.x, it.z, it.type === 'police' ? 3.45 : 2.1, 0, TAU)
      g.fill()
    }
    g.restore()
    const coord = (x, z) => {
      const a = c.yaw,
        u = (x - c.pos.x) * scale,
        v = (z - c.pos.z) * scale
      return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]
    }
    for (let it of traffic.cops)
      if (!it.crash)
        badge(
          g,
          ...coord(it.x, it.z),
          7,
          !traffic.stage.flashing || Math.sin(traffic.sim.time * 10) > 0 ? '#279aff' : '#ff4331',
          '!'
        )
    if (trail) {
      g.fillStyle = '#ffdc48'
      g.strokeStyle = '#69401d'
      g.lineWidth = 1.2
      for (const p of trail.local) {
        if (p.ready) continue
        const [x, y] = coord(p.x, p.z)
        g.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5,
            r = i % 2 ? 2.45 : 5.25
          g.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r)
        }
        g.closePath()
        g.stroke()
        g.fill()
      }
    }
    for (let m of ramps) badge(g, ...coord(m.x, m.z), 9, '#20ddd4', '↗')
    for (let b of this.city.near) {
      if (b.station) badge(g, ...coord(b.x, b.z), 10, '#f8a11e', language === 'hu' ? 'B' : 'F')
      if (b.park) badge(g, ...coord(b.x, b.z), 9, '#7ad998', '✦')
      if (b.site) badge(g, ...coord(b.x, b.z), 9, '#ff9847', '!')
    }
    for (let [x, z, t, col] of [
      [-165, 66, 'P', '#3cbbff'],
      [2.17, 34, '★', '#ffcb1f'],
      [547, 0, '◆', '#ff8451'],
    ]) {
      if (Math.hypot(c.pos.x - x, c.pos.z - z) * scale > 24) badge(g, ...coord(x, z), 9.5, col, t)
    }
    let grad = g.createRadialGradient(0, 0, 52, 0, 0, 97)
    grad.addColorStop(0, '#00000000')
    grad.addColorStop(1, '#0c122080')
    g.fillStyle = grad
    g.fillRect(-102, -102, 204, 204)
    if (this.destination) {
      let [u, v] = coord(this.destination.x, this.destination.z)
      const k = Math.min(1, 84 / Math.max(1, Math.hypot(u, v)))
      badge(g, u * k, v * k, 8, '#34eaff', '◆')
    }
    vector(g, 0, 0, 11, 0)
    g.restore()
    for (let [d, w, c] of [
      [95, 5, '#0d131dda'],
      [96.8, 1.7, '#eee8dfd9'],
      [92, 1, '#fff3'],
    ]) {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      g.arc(0, 0, d, 0, TAU)
      g.stroke()
    }
    const a = c.yaw,
      x = Math.sin(a) * 90,
      y = -Math.cos(a) * 90
    g.fillStyle = '#10151f'
    g.beginPath()
    g.arc(x, y, 11.3, 0, TAU)
    g.fill()
    g.fillStyle = 'white'
    g.font = '800 14px Barlow'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(language === 'hu' ? 'É' : 'N', x, y - 0.35)
  }
  bigMap(c, idx = -1, patrols = []) {
    const g = $('#mapBig').getContext('2d')
    g.setTransform(0.72, 0, 0, 0.72, 644, 538)
    g.clearRect(-895, -750, 1560, 1500)
    mapBase(g, this.city, true)
    const preview = idx >= 0 ? route(c.pos, places[idx]) : null
    if (preview) line(g, preview.points, 8.5)
    for (const patrol of patrols) {
      if (patrol.crash) continue
      if (patrol.cop) badge(g, patrol.x, patrol.z, 16, '#ff453d', '!')
      else {
        g.fillStyle = '#299fff'
        g.strokeStyle = '#0a2242'
        g.lineWidth = 3
        g.beginPath()
        g.arc(patrol.x, patrol.z, 7.5, 0, TAU)
        g.fill()
        g.stroke()
      }
    }
    places.forEach((v, i) => badge(g, v.x, v.z, idx === i ? 36 : 24, idx === i ? '#fff' : '#ffcf14', i + 1))
    vector(g, c.pos.x, c.pos.z, 16, c.yaw)
    return preview
  }
  renderEvent() {
    const { title, line, amount } = this.message
    const box = $('#event')
    box.querySelector('h3').textContent = t(title)
    if (amount)
      box.querySelector('h3').insertAdjacentHTML('beforeend', ' <strong>+' + pounds(amount) + '</strong>')
    box.querySelector('p').textContent = t(line)
    box.querySelector('p').hidden = !line
  }
  event(title, line, amount = 0, time = 2.6) {
    this.message = { title, line, amount }
    this.renderEvent()
    const box = $('#event')
    box.classList.remove('pop')
    void box.offsetHeight
    box.classList.add('show', 'pop')
    this.notice = time
  }
  // The browser also needs time for a drawing it has never made: the first
  // flash at the screen edge held up the game for a fifth of a second. Show
  // every kind of message once above the title, too faint to be seen.
  rehearse() {
    const layers = [$('#hud'), $('#flare')],
      boxes = [$('#event'), $('#callout'), $('#report')]
    for (const el of layers) Object.assign(el.style, { zIndex: 21, opacity: 0.004 })
    const waiting = this.message,
      shown = boxes[0].classList.contains('show')
    this.message = { title: 'Respray', line: 'It used to be.', amount: 1 }
    this.renderEvent()
    boxes[1].textContent = boxes[2].textContent = t('Respray')
    for (const box of boxes) box.classList.add('show')
    const labels = ['kapow', 'quote'].map(name => {
      const label = document.createElement('span')
      label.className = name
      label.textContent = t('Respray')
      $('#comicLayer').append(label)
      return label
    })
    return () => {
      for (const el of layers) el.style.zIndex = el.style.opacity = ''
      for (const box of boxes) box.classList.remove('show')
      for (const label of labels) label.remove()
      boxes[1].textContent = boxes[2].textContent = ''
      // Baby mode greets the player before the first frame.
      this.message = waiting
      if (waiting) this.renderEvent()
      boxes[0].classList.toggle('show', shown)
    }
  }
  comic(point, line, burst = false) {
    if (this.comics.length >= 4) return
    const label = document.createElement('span')
    label.className = burst ? 'kapow' : 'quote'
    label.textContent = t(line)
    $('#comicLayer').append(label)
    this.comics.push({ label, line, point, life: burst ? 0.78 : 1.75, age: 0, burst })
  }
  ticker(text, duration = 3.5) {
    const el = $('#callout')
    this.announcement = text
    el.textContent = t(text)
    el.classList.add('show')
    this.headline = duration
  }
  update(c, game, h) {
    const { traffic, tier, damage, arrest, keys } = game
    this.age += h
    if (game.tilt.active) this.leanMark.style.transform = 'translateX(' + -game.tilt.value * 50 + 'px)'
    this.comics = this.comics.filter(v => {
      v.age += h
      const p = v.point.clone()
      p.y += v.age * 0.96
      p.project(game.stage.camera)
      if (v.age >= v.life || p.z < 0 || p.z > 1 || Math.abs(p.x) > 1.2) {
        v.label.remove()
        return false
      }
      const pop = 1 + Math.sin(v.age * 19) * 0.32 * Math.exp(-4.3 * v.age)
      v.label.style.transform =
        'translate(' +
        ((p.x + 1) * innerWidth) / 2 +
        'px,' +
        ((1 - p.y) * innerHeight) / 2 +
        'px) translate(-50%,-50%) scale(' +
        pop * clamp(innerWidth / 1260, 0.55, 1.43) +
        ') rotate(' +
        (v.burst ? -10 : -4) +
        'deg)'
      v.label.style.opacity = clamp((v.life - v.age) * 5, 0, 1)
      return true
    })
    if (this.notice > 0 && (this.notice -= h) <= 0) $('#event').classList.remove('show')
    if (this.headline > 0 && (this.headline -= h) <= 0) $('#callout').classList.remove('show')
    const kph = Math.round(c.kph)
    if (this.prevSpeed !== kph) {
      this.prevSpeed = kph
      this.odometer.innerHTML = '<i>' + '0'.repeat(Math.max(0, 3 - String(kph).length)) + '</i>' + kph
      $('#hint').classList.toggle('away', kph > 12)
    }
    if (this.gear !== c.gear) {
      this.gear = c.gear
      $('#gear').textContent = c.gear < 0 ? 'R' : c.gear
    }
    if (Math.abs(this.lastRpm - c.rpm) > 39) {
      this.lastRpm = c.rpm
      speedometer(this.dial, c.rpm)
    }
    if (this.age - this.lastMap > 0.046) {
      this.navigate(c)
      this.radarDraw(c, traffic, game.settings.baby ? game.trail : null)
      this.lastMap = this.age
      const zone = this.destination || district(c.pos.x, c.pos.z)
      if (this.area !== zone) {
        this.area = zone
        $('#area span').textContent = t(zone.name)
      }
      for (let k of this.keys) k.classList.toggle('held', !!keys[k.dataset.key])
    }
    if (this.damage !== c.damage) {
      this.damage = c.damage
      const bar = $('#health i')
      bar.style.width = 100 - c.damage + '%'
      bar.style.background = c.damage < 58 ? 'var(--yellow)' : c.damage < 83 ? '#ff7b13' : '#ff3e42'
    }
    if (game.settings.baby) {
      if (this.lastStars !== game.trail.total) {
        this.lastStars = game.trail.total
        $('#starTotal').textContent = number(this.lastStars)
        $('#starScore').animate([{ transform: 'scale(1.09)' }, { transform: 'scale(1)' }], { duration: 280 })
      }
      $('#flare').style.opacity = 0
      return
    }
    if (this.lastValue !== damage) {
      $('#value').textContent = pounds(damage)
      this.lastValue = damage
    }
    // Score and combo sit under the bill. The bar shows the combo window.
    const ledger = game.ledger
    if (ledger) {
      const left = ledger.comboLeft(game.sim.time)
      const mult = left > 0 ? ledger.combo.mult : 1
      const show = ledger.score > 0
      if (show !== this.comboShown) $('#combo').hidden = !(this.comboShown = show)
      if (mult !== this.lastMult || ledger.score !== this.lastScore || language !== this.comboLanguage) {
        if (mult > (this.lastMult || 1)) $('#combo b').animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 260 })
        this.lastMult = mult
        this.lastScore = ledger.score
        this.comboLanguage = language
        $('#combo b').textContent = mult > 1 ? '×' + mult : ''
        $('#combo span').textContent = number(ledger.score) + ' ' + t('pts')
      }
      $('#combo s').style.transform = 'scaleX(' + (mult > 1 ? left / 4 : 0) + ')'
    }
    const escaping = game.escape > 0 && tier > 0
    const status = arrest
      ? 'BOXED IN • DRIVE!'
      : game.evaded
        ? 'LOST THEM'
        : escaping
          ? 'LOSING THE POLICE'
          : traffic.inSight
            ? 'POLICE PURSUIT'
            : game.cooling
              ? 'COOLING DOWN'
              : tier === 1
                ? 'WARNING'
                : traffic.cops.length
                  ? 'PATROL EN ROUTE'
                  : 'DISPATCH PENDING'
    const progress = $('#progress')
    progress.hidden = !tier || !!arrest
    if (tier) progress.firstElementChild.style.transform = 'scaleX(' + Math.max(0, game.heat - tier + 1) + ')'
    if (status !== this.status) {
      this.status = status
      $('#report').textContent = t(status)
    }
    if (this.prevTier !== tier || this.losing !== escaping || this.arrest !== !!arrest) {
      this.prevTier = tier
      this.losing = escaping
      this.arrest = !!arrest
      this.stars.forEach((s, i) => {
        s.classList.toggle('hot', i < tier)
        s.classList.toggle('lost', i < tier && escaping)
      })
      $('#report').classList.toggle('show', tier > 0)
      $('#bustedMeter').hidden = !arrest
    }
    if (arrest) $('#bustedMeter div').style.width = Math.min(100, (100 * arrest) / arrestTime) + '%'
    $('#flare').style.opacity = game.flash
  }
}
