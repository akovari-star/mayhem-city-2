// Developer overlay (F2). Every figure is measured in this browser tab; a
// figure the browser does not expose is shown as unavailable, never guessed.
import { $ } from './hud.js'

const SIZE = 600
export class DevHud {
  constructor(game) {
    this.game = game
    this.frames = new Float32Array(SIZE)
    this.n = 0
    this.physics = 0
    this.ai = 0
    this.steps = 0
    this.events = 0
    this.acc = { physics: 0, ai: 0, steps: 0, events: 0, frames: 0 }
    this.next = 0
    document.body.insertAdjacentHTML('beforeend', '<pre id="devhud" hidden></pre>')
    this.el = $('#devhud')
  }
  frame(ms) {
    this.frames[this.n++ % SIZE] = ms
    this.acc.frames++
  }
  // Called around the physics and AI parts of each fixed step.
  time(kind, ms) {
    this.acc[kind] += ms
  }
  percentile(sorted, p) {
    if (!sorted.length) return NaN
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
  }
  // The renderer resets its counters at the start of each frame, so they are
  // copied right after drawing.
  rendered(info) {
    this.draws = info.drawCalls
    this.tris = info.triangles
  }
  update(now) {
    const g = this.game
    const show = !!g.settings.devHud
    if (this.el.hidden === show) this.el.hidden = !show
    if (!show || now < this.next) return
    this.next = now + 500
    const count = Math.min(this.n, SIZE)
    const sorted = Array.from(this.frames.subarray(0, count)).sort((a, b) => a - b)
    const median = this.percentile(sorted, 0.5),
      p95 = this.percentile(sorted, 0.95),
      p99 = this.percentile(sorted, 0.99)
    const a = this.acc,
      frames = Math.max(1, a.frames)
    const physics = a.physics / frames,
      ai = a.ai / frames,
      steps = a.steps / frames
    this.acc = { physics: 0, ai: 0, steps: 0, events: 0, frames: 0 }
    const world = g.sim.world
    const heap = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MiB' : 'unavailable'
    const backend = g.stage.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
    const canvas = g.stage.renderer.domElement
    const f = v => (Number.isFinite(v) ? v.toFixed(1) : '—')
    this.el.textContent = [
      `MAYHEM CITY 2 · ${backend} · ${canvas.width}×${canvas.height}`,
      `FPS ${f(1000 / median)}  (last ${count} frames)`,
      `frame ms  median ${f(median)}  p95 ${f(p95)}  p99 ${f(p99)}`,
      `physics ${f(physics)} ms/frame  ·  AI ${f(ai)} ms/frame  ·  ${steps.toFixed(2)} steps/frame`,
      `bodies ${world.bodies.len()}  colliders ${world.colliders.len()}`,
      `contacts: pair count unavailable · force events ${(a.events / frames).toFixed(1)}/frame`,
      `traffic ${g.traffic.all.length} simulated · ${g.traffic.all.filter(o => o.body).length} with bodies`,
      `pedestrians ${g.crowd.people.length} · props awake ${g.props.active.size}`,
      `draw calls ${this.draws} · triangles ${(this.tris / 1e6).toFixed(2)} M`,
      `replay ${g.replay.frames.length} frames · ${g.replay.seconds.toFixed(1)} s · ${(g.replay.bytes / 1048576).toFixed(2)} MiB`,
      `GPU time unavailable · JS heap ${heap}`,
    ].join('\n')
  }
}
