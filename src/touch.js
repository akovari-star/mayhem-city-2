// Everything that keeps the browser out of the way on a phone or tablet:
// no callout, selection, drag, scroll or zoom while driving, and buttons that
// can be held for minutes with several fingers down.
//
// Input itself uses Pointer Events. The touchstart and touchmove listeners
// below exist only to cancel native gestures: WebKit starts its long-press
// callout, loupe, double-tap zoom and edge swipe from the touch sequence, and
// cancelling pointerdown does not stop those.
const typing = 'input:not([type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"])'
// Native scrolling and tapping stay available here.
const native = '#overlay, #replay .bar, #halt'
const inside = (e, selector) => {
  // selectstart can target a text node.
  const el = e.target instanceof Element ? e.target : e.target?.parentElement
  return !!el?.closest(selector)
}

export const isTyping = e => inside(e, typing)
export const hasTouch = () => navigator.maxTouchPoints > 0
// iPadOS reports a Mac user agent, so check for touch as well.
export const isApple = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && hasTouch())

export function lockGestures() {
  const cancel = e => {
    if (e.cancelable) e.preventDefault()
  }
  const active = { passive: false, capture: true }
  for (const type of ['contextmenu', 'selectstart', 'dragstart', 'dragover', 'drop', 'dblclick'])
    document.addEventListener(type, e => !isTyping(e) && !inside(e, '#halt pre') && cancel(e), active)
  // WebKit's own pinch and rotate events. Safari ignores user-scalable=no.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
    document.addEventListener(type, cancel, active)
  document.addEventListener('touchstart', e => !isTyping(e) && !inside(e, native) && cancel(e), active)
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length > 1 || (!inside(e, native) && !isTyping(e))) cancel(e)
    },
    active
  )
}

// A button that acts for as long as at least one finger is on it. Capture
// keeps the press alive when the finger drifts off the button.
export function hold(el, down, up) {
  const fingers = new Set()
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return
    e.preventDefault()
    capture(el, e)
    fingers.add(e.pointerId)
    down()
  })
  const release = e => {
    if (fingers.delete(e.pointerId) && !fingers.size) up()
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, release)
  return () => fingers.clear()
}

// A tap that also works while other fingers hold the pedals. Browsers only
// synthesise a click for the first finger. Mouse, keyboard and assistive
// technology still arrive as a click.
export function tap(el, act) {
  let finger = null,
    handled = -Infinity
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return
    finger = e.pointerId
    capture(el, e)
  })
  el.addEventListener('pointerup', e => {
    if (e.pointerId !== finger) return
    finger = null
    const r = el.getBoundingClientRect()
    if (
      e.clientX < r.left - 12 ||
      e.clientX > r.right + 12 ||
      e.clientY < r.top - 12 ||
      e.clientY > r.bottom + 12
    )
      return
    handled = performance.now()
    act()
  })
  el.addEventListener('pointercancel', () => (finger = null))
  el.addEventListener('click', () => {
    if (performance.now() - handled > 600) act()
  })
}

// The finger may already have left by the time the handler runs.
export function capture(el, e) {
  try {
    el.setPointerCapture(e.pointerId)
  } catch {
    /* The pointer is gone; its release has been or will be reported. */
  }
}

// Keep the screen on while driving. A held pedal sends no new events, so the
// phone would otherwise dim and lock.
export class Awake {
  async set(on) {
    this.wanted = on
    if (!hasTouch() || !navigator.wakeLock || this.busy) return
    this.busy = true
    const held = this.lock && !this.lock.released
    try {
      if (on && !held && !document.hidden) this.lock = await navigator.wakeLock.request('screen')
      else if (!on && held) await this.lock.release()
    } catch {
      /* Refused, for example in low power mode. The game works without it. */
    }
    this.busy = false
    if (this.wanted !== on) this.set(this.wanted)
  }
}

// Android's back gesture starts at the screen edge, where the steering
// buttons are. While driving it opens the pause menu instead of leaving the
// game; a further one leaves. Apple devices are left out, because a history
// entry would switch their edge swipe on.
export function guardBack(game) {
  if (!hasTouch() || isApple() || !location.protocol.startsWith('http')) return () => {}
  const arm = () => {
    if (!history.state?.driving) history.pushState({ driving: true }, '')
  }
  window.addEventListener('popstate', () => {
    if (!game.paused && !history.state?.driving) game.menu.open()
  })
  return arm
}
