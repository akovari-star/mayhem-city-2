// Phone checks that run inside the page with synthetic events, so that the
// same code works in Chromium and in WebKit. Real gestures: test/touch.mjs.
// emulate() must run before the game loads.
export function emulate({ answer = 'granted', saved = null, known = false } = {}) {
  const fix = (o, k, get) => Object.defineProperty(o, k, { configurable: true, get })
  fix(navigator, 'maxTouchPoints', () => 5)
  window.phone = { angle: 90, answer, tapping: false, asked: 0, known }
  fix(window, 'orientation', () => window.phone.angle)
  // iOS: the prompt appears only while a tap is being handled. Once answered,
  // the same page gets that answer again without a tap.
  window.DeviceOrientationEvent = class extends Event {
    constructor(type, init) {
      super(type)
      Object.assign(this, init)
    }
    static requestPermission() {
      const p = window.phone
      if (!p.known && !p.tapping)
        return Promise.reject(new DOMException('needs a user gesture', 'NotAllowedError'))
      p.known = true
      p.asked++
      return Promise.resolve(p.answer)
    }
  }
  try {
    localStorage.removeItem('mayhem-city-2.preferences.v1')
    if (saved) localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify(saved))
  } catch {
    /* No storage in this page. */
  }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const $ = s => document.querySelector(s)
const visible = s => getComputedStyle($(s)).display !== 'none'
async function until(test, ms = 4000) {
  for (const end = performance.now() + ms; performance.now() < end; await wait(30)) if (test()) return true
  return false
}
function tapOn(selector) {
  window.phone.tapping = true
  $(selector).click()
  window.phone.tapping = false
}
// left: degrees, as if the phone were a steering wheel held upright.
export function turn(left) {
  const RAD = Math.PI / 180,
    a = window.phone.angle
  // Up in the device frame for an upright phone turned by left + a.
  const ux = Math.sin((left + a) * RAD),
    uy = Math.cos((left + a) * RAD)
  // uz = 0, so gamma is ±90 and beta follows from the specification.
  const gamma = ux > 0 ? -90 : 90
  const beta =
    uy >= 0 ? Math.acos(Math.min(1, Math.abs(ux))) / RAD : -Math.acos(Math.min(1, Math.abs(ux))) / RAD
  window.dispatchEvent(new window.DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }))
}
const pointer = (el, type, id, x, y) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: id,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
    })
  )
function report() {
  const log = []
  return { log, is: (name, ok, detail = '') => log.push([!!ok, name, String(detail)]) }
}
export async function pointers(game) {
  const { log, is } = report()
  if (game.paused) game.menu.close()
  const el = code => $('#touch [data-press="' + code + '"]')
  pointer(el('KeyW'), 'pointerdown', 11, 5, 5)
  pointer(el('KeyA'), 'pointerdown', 12, 5, 5)
  pointer(el('Space'), 'pointerdown', 13, 5, 5)
  is('three buttons at once', game.keys.KeyW && game.keys.KeyA && game.keys.Space)
  pointer(el('KeyA'), 'pointerup', 12, 5, 5)
  is('releasing one keeps the others', game.keys.KeyW && !game.keys.KeyA && game.keys.Space)
  pointer(el('KeyW'), 'pointerdown', 14, 5, 5)
  pointer(el('KeyW'), 'pointerup', 11, 5, 5)
  is('second finger keeps the button down', game.keys.KeyW)
  pointer(el('KeyW'), 'pointercancel', 14, 5, 5)
  pointer(el('Space'), 'pointerup', 13, 5, 5)
  is('all released', !game.keys.KeyW && !game.keys.Space)
  pointer(el('KeyW'), 'pointerdown', 15, 5, 5)
  game.clearInputs()
  pointer(el('KeyW'), 'pointerdown', 16, 5, 5)
  is('a lost release does not jam the button', game.keys.KeyW)
  pointer(el('KeyW'), 'pointerup', 16, 5, 5)
  is('and it still lets go', !game.keys.KeyW)
  const cancelled = (type, target) => {
    const e = new Event(type, { bubbles: true, cancelable: true })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  const canvas = $('#display canvas')
  const types = [
    'contextmenu',
    'selectstart',
    'dragstart',
    'gesturestart',
    'gesturechange',
    'dblclick',
    'touchstart',
  ]
  for (const [name, target] of [
    ['pedal', el('KeyW')],
    ['road', canvas],
    ['pause button', $('#pause')],
  ]) {
    const missed = types.filter(type => !cancelled(type, target))
    is('native gestures cancelled on the ' + name, !missed.length, missed.join())
  }
  const r = $('#pause').getBoundingClientRect()
  pointer($('#pause'), 'pointerdown', 21, r.x + 5, r.y + 5)
  pointer($('#pause'), 'pointerup', 21, r.x + 5, r.y + 5)
  $('#pause').click()
  is('pause opens from a touch, once', game.paused && game.menu.index === 0)
  game.menu.open(4)
  $('#content').insertAdjacentHTML(
    'beforeend',
    '<input id="probe" type="text"><textarea id="probe2"></textarea>'
  )
  for (const id of ['probe', 'probe2']) {
    const field = $('#' + id)
    const blocked = ['contextmenu', 'selectstart', 'touchstart'].filter(type => cancelled(type, field))
    field.focus()
    field.value = 'vicc'
    field.select()
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true, cancelable: true }))
    const s = getComputedStyle(field)
    is(
      id + ': text field stays usable',
      !blocked.length &&
        document.activeElement === field &&
        field.selectionEnd === 4 &&
        game.menu.index === 4 &&
        (s.userSelect || s.webkitUserSelect) === 'text' &&
        parseFloat(s.fontSize) >= 16,
      [blocked, game.menu.index, s.userSelect, s.webkitUserSelect, s.fontSize].join(' ')
    )
  }
  game.menu.close()
  const held = () => !!game.awake.lock && !game.awake.lock.released
  is('the screen stays on while driving', await until(held))
  game.menu.open(4)
  is('and may sleep in the menu', await until(() => !held()))
  const pedal = getComputedStyle(el('KeyW'))
  is(
    'no selection on the controls',
    (pedal.userSelect || pedal.webkitUserSelect) === 'none',
    pedal.webkitUserSelect
  )
  is('no browser panning on the road', getComputedStyle(canvas).touchAction === 'none')
  game.menu.close()
  return log
}
// Steering eases towards the tilt from frame to frame. Four games at once can
// draw so slowly that a fixed time holds only a few frames, so count those too.
async function settle() {
  const start = performance.now()
  for (let frames = 0; frames < 20 || performance.now() - start < 320; frames++)
    await new Promise(requestAnimationFrame)
  settle.slowest = Math.max(settle.slowest || 0, performance.now() - start)
}
export async function tilting(game) {
  const { log, is } = report()
  const p = window.phone
  game.menu.open(4)
  is('buttons by default', game.settings.steering === 'buttons' && visible('#touch [data-press="KeyA"]'))
  p.answer = 'denied'
  tapOn('[data-setting="steering"]')
  await until(() => game.tilt.problem)
  is(
    'refusal is explained and the arrows stay',
    $('.note')?.textContent && visible('#touch [data-press="KeyA"]'),
    $('.note')?.textContent
  )
  tapOn('[data-setting="steering"]')
  is('back to buttons clears the note', game.settings.steering === 'buttons' && !$('.note'))
  p.answer = 'granted'
  p.known = false
  tapOn('[data-setting="steering"]')
  is('permission is requested inside the tap', p.known)
  await wait(50)
  is('arrows stay until data arrives', !game.tilt.active && visible('#touch [data-press="KeyA"]'))
  turn(0)
  is(
    'tilt takes over',
    game.tilt.active && !visible('#touch [data-press="KeyA"]') && !!$('[data-setting="tiltSpeed"]')
  )
  is(
    'brake and handbrake move to the left hand',
    $('#touch .left').contains($('[data-press="KeyS"]')) &&
      $('#touch .left').contains($('[data-press="Space"]'))
  )
  is('saved', JSON.parse(localStorage.getItem('mayhem-city-2.preferences.v1')).steering === 'tilt')
  game.menu.close()
  for (const angle of [0, 90, -90, 180]) {
    p.angle = angle
    const seen = []
    for (const left of [0, 13, -13, 40, -40, 0]) {
      turn(left)
      await settle()
      seen.push(+game.input.steer.toFixed(2))
    }
    const [a, b, c, d, e, f] = seen
    is(
      'steering with the screen at ' + angle + '°',
      !a && !f && b > 0.4 && b < 0.6 && Math.abs(b + c) < 0.02 && d > 0.98 && e < -0.98,
      seen.join(' ') + ', 20 frames took up to ' + Math.round(settle.slowest) + ' ms'
    )
  }
  return log
}
// Expects tilt to be on already: emulate({ known: true }) with saved settings.
export async function cornering(game) {
  const { log, is } = report()
  const home = { x: game.car.pos.x, z: game.car.pos.z, yaw: game.car.yaw }
  turn(0)
  // The same corner by key and by tilt.
  const corner = async (key, left) => {
    // From the start line, over the first second of simulated time: too short
    // to meet traffic, and independent of the frame rate.
    game.transport(home)
    turn(left)
    game.keys.KeyW = true
    if (key) game.keys[key] = true
    const start = game.sim.time
    await until(() => game.sim.time > start + 0.5)
    const from = game.car.yaw
    await until(() => game.sim.time > start + 1)
    const by = Math.atan2(Math.sin(game.car.yaw - from), Math.cos(game.car.yaw - from))
    game.clearInputs()
    turn(0)
    return by
  }
  const byKey = await corner('KeyD', 0),
    right = await corner(null, -30),
    left = await corner(null, 30)
  is(
    'the car turns the same way as with the keys',
    byKey * right > 0 && byKey * left < 0,
    [byKey, right, left].map(v => v.toFixed(2)).join(' ')
  )
  turn(30)
  game.keys.KeyD = true
  await settle()
  is('steering keys win over tilt', game.input.steer === -1)
  game.clearInputs()
  game.menu.open(4)
  turn(8)
  tapOn('[data-setting="tiltZero"]')
  const zero = game.settings.tiltZero
  tapOn('[data-setting="tiltSpeed"]')
  game.menu.close()
  await settle()
  const centred = game.input.steer
  turn(8 + 13)
  await settle()
  is(
    'new straight ahead and sensitivity',
    Math.abs(zero - 8) < 0.1 && centred === 0 && game.input.steer > 0.7,
    [zero, centred, game.input.steer.toFixed(2)].join(' ')
  )
  game.menu.open(4)
  tapOn('[data-setting="steering"]')
  game.menu.close()
  turn(40)
  await settle()
  is(
    'switching back restores the arrows',
    game.input.steer === 0 &&
      visible('#touch [data-press="KeyA"]') &&
      $('#touch .right').firstElementChild.dataset.press === 'Space'
  )
  return log
}
// After a reload with tilt saved: the game waits in the pause menu, and the
// tap on Resume brings the permission prompt.
export async function restored(game) {
  const { log, is } = report()
  is(
    'waits in the menu instead of prompting mid-drive',
    await until(() => game.paused && game.menu.index === 0)
  )
  is('no prompt yet', window.phone.asked === 0)
  tapOn('[data-do="resume"]')
  await wait(60)
  turn(20)
  is('tilt is back after one tap', !game.paused && game.tilt.active && window.phone.asked === 1)
  return log
}
