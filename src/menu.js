import { T, horiz } from './kit.js'
import { specs } from './sim.js'
import { PlayerModel } from './car.js'
import { places, district } from './map.js'
import { units } from './navigation.js'
import { $, icon } from './hud.js'
import { arrestTime } from './wanted.js'
import { t, language, number, pounds, decimal, tagline } from './i18n.js'
import { hasTouch } from './touch.js'
import { RANGES, Tilt } from './tilt.js'
const tabs = ['Pause', 'Garage', 'City map', 'Controls', 'Settings']
const bindings = [
  ['Drive & steer', 'W A S D', '↑ ← ↓ →'],
  ['Brake, then reverse', 'S'],
  ['Handbrake', 'Space'],
  ['Horn', 'H'],
  ['Camera view', 'C'],
  ['Look behind', 'Hold X'],
  ['Look around', 'Drag'],
  ['Repair instantly', 'R'],
  ['Recover to road', 'F'],
  ['Change car', 'V'],
  ['City map', 'M'],
  ['Replay', 'T'],
  ['Slow motion', 'Q'],
  ['Developer overlay', 'F2'],
  ['Daylight / dusk', 'L'],
  ['Sound on / off', 'B'],
  ['Pause / resume', 'Esc'],
]
const storage = 'mayhem-city-2.preferences.v1'
export function preferences() {
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const defaults = {
    language: 'en',
    baby: false,
    music: true,
    sound: true,
    quality: 2,
    dusk: false,
    shake: motion,
    flashing: motion,
    adaptive: true,
    // Stability assist: 1 full, 0.5 sport, 0 off.
    assist: 1,
    slowmo: true,
    devHud: false,
    // Phones: steer with the arrow buttons or by tilting. tiltZero is the lean
    // in degrees that counts as straight ahead.
    steering: 'buttons',
    tiltSpeed: 1,
    tiltZero: 0,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || '{}')
    for (const key of Object.keys(defaults)) {
      if (typeof saved?.[key] === typeof defaults[key]) defaults[key] = saved[key]
    }
    if (defaults.language !== 'hu') defaults.language = 'en'
    if (defaults.steering !== 'tilt') defaults.steering = 'buttons'
    if (!RANGES[defaults.tiltSpeed]) defaults.tiltSpeed = 1
    if (!(Math.abs(defaults.tiltZero) <= 30)) defaults.tiltZero = 0
    return defaults
  } catch {
    return defaults
  }
}
export function save(settings) {
  try {
    localStorage.setItem(storage, JSON.stringify(settings))
  } catch {
    /* A private tab can deny storage. */
  }
}
function row(name, text) {
  return '<div class="row"><span>' + t(name) + '</span><b>' + t(text) + '</b></div>'
}
function button(label, act, main = false) {
  return '<button class="action ' + (main ? 'main' : '') + '" data-do="' + act + '">' + t(label) + '</button>'
}
function bindingsList(arr) {
  return arr
    .map(([k, a, b]) => row(k, '<kbd>' + t(a) + '</kbd>' + (b ? ' &nbsp; <kbd>' + b + '</kbd>' : '')))
    .join('')
}
// Say why tilt steering is missing or not working, only on touch devices.
function tiltNote(g) {
  const note =
    g.tilt.problem ||
    (hasTouch() && !window.isSecureContext ? 'Tilt steering needs a secure (https) address.' : '')
  return note && '<p class="note" role="status">' + t(note) + '</p>'
}
// The insurer's itemised claim: what was billed, by category, and the
// highlights of the session.
function claim(g, row) {
  const r = g.ledger.report()
  const c = r.categories
  return (
    row('Cost to the taxpayer', pounds(r.bill)) +
    row('Vehicles', pounds(c.vehicles)) +
    row('Utilities', pounds(c.utilities)) +
    row('Street furniture', pounds(c.furniture)) +
    row('Shops', pounds(c.shops + c.buildings)) +
    row('Longest chain', r.longest ? number(r.longest.count) + ' ' + t(r.longest.count === 1 ? 'object' : 'objects') : '—') +
    row('Most expensive item', r.priciest ? t(r.priciest.label) + ' · ' + pounds(r.priciest.pounds) : '—') +
    row('Longest jump', r.jump ? number(Math.round(r.jump.metres)) + ' m · ' + decimal(r.jump.seconds) + ' s' : '—') +
    row('Police collateral', pounds(r.police)) +
    row('Points', number(r.score) + (r.bestCombo > 1 ? ' · ' + t('best combo') + ' ×' + r.bestCombo : '')) +
    row('Vehicle condition', Math.round(100 - g.car.damage) + '%') +
    row('Police cars retired', g.wrecks)
  )
}
export class Menu {
  constructor(game) {
    this.game = game
    this.index = -1
    this.images = []
    this.selected = 0
    $('#overlay').addEventListener('click', e => {
      const el = e.target.closest('button')
      if (!el) return
      const { tab, do: act, car, setting, stop } = el.dataset
      const g = this.game
      if (tab !== undefined) {
        this.open(+tab)
        return
      }
      if (car !== undefined) {
        if (g.refused()) return this.close()
        g.changeCar(+car)
        this.close()
        return
      }
      if (setting !== undefined) {
        if (setting === 'baby') {
          g.setBaby(!g.settings.baby)
          if (this.index === 0) this.close()
          else {
            this.open(4)
            $('[data-setting="baby"]').focus({ preventScroll: true })
          }
          return
        }
        if (setting === 'language') {
          g.toggleLanguage()
          this.open(4)
          $('[data-setting="language"]').focus({ preventScroll: true })
          return
        }
        if (setting === 'steering') {
          const tilt = g.settings.steering !== 'tilt'
          g.settings.steering = tilt ? 'tilt' : 'buttons'
          // Must stay the first call here: iOS ties its prompt to this tap.
          if (tilt) g.tilt.enable()
          else g.tilt.stop()
          g.hud.steering(g.tilt.active)
        } else if (setting === 'tiltSpeed') g.settings.tiltSpeed = (g.settings.tiltSpeed + 1) % 3
        else if (setting === 'tiltZero') g.tilt.centre()
        else if (setting === 'quality') g.quality((g.settings.quality + 1) % 3)
        else if (setting === 'assist') {
          g.settings.assist = g.settings.assist === 1 ? 0.5 : g.settings.assist === 0.5 ? 0 : 1
          g.car.assist = g.settings.assist
        } else g.settings[setting] = !g.settings[setting]
        g.syncSettings()
        this.open(4)
        return
      }
      if (stop !== undefined) {
        this.select(+stop)
        return
      }
      switch (act) {
        case 'resume':
          this.close()
          break
        case 'repair':
          if (!g.refused()) g.repair()
          this.close()
          break
        case 'recover':
          if (!g.refused()) g.recover()
          this.close()
          break
        case 'route':
          g.hud.guide(g.hud.destination === places[this.selected] ? null : places[this.selected])
          this.close()
          break
        case 'drive':
          if (!g.refused()) g.travel(places[this.selected])
          this.close()
          break
        case 'restart':
          g.restart()
          this.close()
          break
        case 'replay':
          g.replay?.open()
          break
      }
    })
  }
  close() {
    if (this.index === 5 && this.game.arrest >= arrestTime) return
    this.index = -1
    $('#overlay').hidden = true
    $('#hud').hidden = false
    $('#touch').hidden = false
    this.game.paused = false
    this.game.awake.set(true)
    this.game.guard()
    this.game.audio.fade()
    this.game.prev = performance.now()
    this.game.clearInputs()
    document.activeElement?.blur()
  }
  open(i = 0) {
    if (this.index === 5 && this.game.arrest >= arrestTime) i = 5
    const g = this.game
    g.paused = true
    g.awake.set(false)
    g.clearInputs()
    g.audio.fade(true)
    $('#overlay').hidden = false
    $('#hud').hidden = true
    $('#touch').hidden = true
    // Changing a setting renders the page again. Stay where the player was.
    const scrolled = this.index === i ? $('#overlay').scrollTop : 0
    this.index = i
    this.render(i)
    $('#overlay').scrollTop = scrolled
  }
  render(i) {
    const g = this.game,
      c = g.car
    document.body.classList.remove('idle')
    const nav = $('#overlay nav')
    nav.hidden = i === 5
    nav.innerHTML =
      tabs.map(
          (title,k) =>
            '<button data-tab="' + k + '" class="' + (k === i ? 'active' : '') + '">' + t(title) + '</button>'
        )
        .join('') +
      '<button id="close" data-do="resume">' +
      t('Resume') +
      ' ×</button>'
    const el = $('#content')
    const baby = g.settings.baby
    if (i === 0) {
      const zone = district(c.pos.x, c.pos.z)
      if (baby) {
        el.innerHTML = `<div class="split"><div><div class="eyebrow">MAYHEM CITY 2 &nbsp; / &nbsp; ${t('Baby mode')}</div>
        <h1 class="hunt">${t('Star hunt')}</h1><p>${t('Drive through the golden stars!')}</p>
        <div class="actions">${button(icon('play') + ' ' + t('Resume'), 'resume', true)}${button('Recover', 'recover')}${button('Repair', 'repair')}</div>
        </div><div><h2 class="star-title">${icon('star')} ${t('Stars collected')} &nbsp; ${number(g.trail.total)}</h2>
        ${row('Vehicle', c.s.name)}${row('Vehicle condition', Math.round(100 - c.damage) + '%')}${row('District', zone.name)}
        <p>${t('You can turn off Baby mode in Settings.')}</p></div></div>`
        return
      }
      el.innerHTML = `<div class="split"><div><div class="eyebrow">MAYHEM CITY 2 &nbsp; / &nbsp; ${t(zone.name)}</div>
   <h1>${t('Tea break.')}</h1><p>${t(tagline)}</p>
   <div class="actions">${button(icon('play') + ' ' + t('Resume'), 'resume', true)}${g.replay?.ready ? button('Watch replay', 'replay') : ''}${button('Recover', 'recover')}${button('Repair', 'repair')}</div>
   <button class="baby-button" data-setting="baby">${icon('star')}<span><strong>${t('Baby mode')}</strong><small>${t('Slower cars, safe pedestrians and a star hunt.')}</small></span>${icon('right')}</button>
   </div><div><h2>${t('Damage report')}</h2>
   ${claim(g, row)}
   </div></div>`
    } else if (i === 1) {
      if (!this.images.length) this.thumbnails()
      el.innerHTML = `<div class="eyebrow">${t(baby ? 'Garage' : 'Municipal impound lot')}</div><h1>${t('Pick your ride.')}</h1>
   <div class="garage">${specs
     .map(
       (
         s,
         k
       ) => `<button data-car="${k}" style="--paint:#${s.color.toString(16).padStart(6, '0')}" class="${c.index === k ? 'active' : ''}"><img src="${this.images[k]}" alt=""><small>${t(s.type)} ${c.index === k ? '• ' + t('Current') : ''}</small><h2>${s.name}</h2>
   ${baby ? row('Top speed', '90 km/h') : row('Top speed', [290, 234, 195, 328][k] + ' km/h') + row('0–100 km/h', decimal([3.5, 3.7, 4.2, 2.5][k]) + ' s')}${row('Mass', number(s.mass) + ' kg')}</button>`
     )
     .join('')}</div>
   <p>${t(baby ? 'Pick a car and keep collecting stars!' : 'Choose any vehicle to drive it here. Insurance is a state of mind.')}</p>`
    } else if (i === 2) {
      el.innerHTML = `<div class="mapPanel"><canvas id="mapBig" width="1123" height="1076" aria-label="${t('Map of Mayhem City')}"></canvas><div><div class="eyebrow" id="tripLength">${t('City map')}</div><h2>${t('Choose a destination')}</h2>
   <div id="stops">${places.map((p, j) => `<button data-stop="${j}"><i>${j + 1}</i><b>${t(p.name)}</b><span>${t(p.type)}</span></button>`).join('')}</div>
   <div class="actions">${button('Fast travel', 'drive', true)}${button('Set route', 'route')}</div></div></div>`
      this.select(this.selected)
      $('#mapBig').onclick = e => {
        const rect = e.currentTarget.getBoundingClientRect()
        const x = (((e.clientX - rect.x) / rect.width) * 1123 - 644) / 0.72,
          z = (((e.clientY - rect.y) / rect.height - 0.5) * 1076) / 0.72
        let j = 0,
          d = Infinity
        places.forEach((v, k) => {
          let l = (v.x - x) ** 2 + (v.z - z) ** 2
          if (l < d) {
            d = l
            j = k
          }
        })
        this.select(j)
      }
    } else if (i === 3) {
      el.innerHTML = `<div class="split"><div><div class="eyebrow">${t(baby ? 'Baby mode' : 'The Highway Code')}</div><h1>${t('Controls')}</h1><p>${t(baby ? 'Drive through the golden stars!' : 'Explore freely. Take a jump, clip a fruit stall or find out what the council paid for those traffic lights.')}</p><p>${t(baby ? 'Take your time. People hop aside and nobody chases you. Let go of the accelerator to slow down. Pick Repair to fix your car.' : 'One star is a warning. At two, a patrol heads your way. Ten stars means eight units, and they follow you off the road. Drive legally to lose stars or get out of sight. While they can see you there are no repairs, no recovery and no fast travel. You’re caught after three seconds boxed in, or five stopped beside a single patrol.')}</p>${hasTouch() ? '<p>' + t('On a phone, the pedals can be held for as long as you like. In Settings you can switch from the arrow buttons to tilting: turn the phone like a steering wheel.') + '</p>' : ''}</div><div>${bindingsList(baby ? bindings.filter(([label]) => label !== 'Handbrake') : bindings)}</div></div>`
    } else if (i === 4) {
      const { steering, tiltSpeed, tiltZero } = g.settings
      const settings = [
        ['language', 'Language', language === 'hu' ? 'Magyar' : 'English'],
        ['baby', 'Baby mode'],
        ...(Tilt.supported() ? [['steering', 'Steering', steering === 'tilt' ? 'Tilt' : 'Buttons']] : []),
        ...(g.tilt.active
          ? [
              ['tiltSpeed', 'Tilt sensitivity', ['Gentle', 'Normal', 'Quick'][tiltSpeed]],
              ['tiltZero', 'Straight ahead: hold and tap', decimal(tiltZero) + '°'],
            ]
          : []),
        ['quality', 'Graphics', ['Performance', 'Balanced', 'High'][g.settings.quality]],
        ['dusk', 'Time of day', g.settings.dusk ? 'Dusk' : 'Daylight'],
        ['adaptive', 'Adaptive resolution'],
        ...(baby
          ? []
          : [
              ['assist', 'Stability assist', g.settings.assist === 1 ? 'Full' : g.settings.assist === 0.5 ? 'Sport' : 'Off'],
              ['slowmo', 'Slow motion (Q)'],
              ['devHud', 'Developer overlay'],
            ]),
        ['sound', 'Sound effects'],
        ...(baby
          ? []
          : [
              ['music', 'Pursuit music'],
              ['shake', 'Camera shake'],
              ['flashing', 'Flashing effects'],
            ]),
      ]
      el.innerHTML = `<div class="split"><div><div class="eyebrow">${g.stage.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'} • Rapier 3D</div><h1>${t('Settings')}</h1><p>${t('Preferences are saved in this browser.')}</p><p>${t('In Baby mode, cars drive more slowly and people hop aside. Cars can still get dented and street furniture can topple. Collect stars without penalties or chases.')}</p></div><div>${Tilt.supported() ? '' : tiltNote(g)}${settings.map(([k, title, val]) => `<button class="setting row" data-setting="${k}" ${k === 'baby' ? 'aria-pressed="' + baby + '"' : ''}><span>${t(title)}</span><span>${t(val || (g.settings[k] ? 'On' : 'Off'))}</span></button>${k === 'steering' ? tiltNote(g) : ''}`).join('')}</div></div>`
    } else {
      el.innerHTML = `<div class="split"><div><div class="eyebrow">${t('Mayhem City Police • Arrest report')}</div><h1>${language === 'hu' ? 'El' : 'Nick'}<span style="color:var(--yellow)">${language === 'hu' ? 'kaptak.' : 'ed.'}</span></h1>
   <p>${t(g.outcome)}</p><div class="actions">${button('Back to the city', 'restart', true)}</div></div><div><h2>${t('Exhibit A')}</h2>
   ${row('Charge', 'Aggravated parking')}${row('Repair bill', pounds(g.damage))}${row('Public property rearranged', g.objects)}${row('Police cars written off', g.wrecks)}${row('Penalty points', 'All of them')}</div></div>`
    }
  }
  select(j) {
    this.selected = j
    document.querySelectorAll('[data-stop]').forEach((el, k) => el.classList.toggle('on', j === k))
    const hud = this.game.hud,
      preview = hud.bigMap(this.game.car, j, this.game.traffic.patrols)
    $('#tripLength').textContent = t('By road') + ' • ' + units(preview.metres)
    $('[data-do="route"]').textContent = t(hud.destination === places[j] ? 'Clear route' : 'Set route')
  }
  thumbnails() {
    const { stage } = this.game,
      { renderer, art } = stage
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(33, 1.7, 0.1, 80)
    scene.environment = stage.scene.environment
    scene.environmentIntensity = 1.3
    scene.background = new T.Color(0x18202d)
    const sun = new T.DirectionalLight(0xffedcd, 3.6)
    sun.position.set(6, 9, -4)
    scene.add(sun, new T.HemisphereLight(0xfafaff, 0xd4c0af, 1.2))
    camera.position.set(5.41, 2.65, -4.78)
    camera.lookAt(0, 0.74, 0)
    const frame = document.createElement('canvas')
    frame.width = 480
    frame.height = 282
    const g = frame.getContext('2d')
    renderer.setPixelRatio(1)
    renderer.setSize(480, 282, false)
    for (let i = 0; i < specs.length; i++) {
      const car = {
        s: specs[i],
        index: i,
        wheels: [-1, 1].flatMap(a =>
          [-1, 1].map(b => ({ x: (b * specs[i].track) / 2, z: (a * specs[i].wb) / 2 }))
        ),
      }
      const model = new PlayerModel(scene, art, car)
      model.root.position.y = car.s.com
      model.shadow.scale.set(car.s.w * 1.6, car.s.l * 1.35, 1)
      model.shadow.quaternion.copy(horiz)
      renderer.render(scene, camera)
      g.drawImage(renderer.domElement, 0, 0)
      this.images.push(frame.toDataURL())
      model.dispose()
    }
    stage.resize()
    stage.draw()
  }
}
