// The loading bar on the title screen. It only moves when work is finished.
const bar = document.querySelector('#boot i')
// The online page fills the first part while it downloads the game.
const start = Number(bar.getAttribute('aria-valuenow')) || 0
let shown = start

export function progress(part) {
  shown = Math.max(shown, start + (100 - start) * Math.min(1, part))
  bar.style.setProperty('--done', (shown / 100).toFixed(3))
  bar.setAttribute('aria-valuenow', Math.round(shown))
}
// Report finished work and let the browser paint if a frame is due. Waiting for
// one every time would add seconds to the loading.
export function finished(part) {
  progress(part)
  return new Promise(resolve => setTimeout(resolve))
}
export function nextFrame(part) {
  progress(part)
  return new Promise(resolve => requestAnimationFrame(resolve))
}
