import { T } from './kit.js'
import { V, clamp } from './sim.js'
import { normalWorld, positionWorld, smoothstep, texture, vec2 } from 'three/tsl'

// Every street lamp in the city shines, at the price of one texture lookup: a
// map of the ground, a little over a metre per pixel, holds the light of all
// lamps. The renderer treats it as a light, so roads, walls, cars and people
// receive it alike.
const WIDTH = 1024,
  DEPTH = 1280,
  STEP = 1.25,
  REACH = 17
const tip = new V()
export class LampLight extends T.Light {
  constructor() {
    super(0xffa75c, 0)
    this.isLampLight = true
    this.sum = new Float32Array(WIDTH * DEPTH)
    this.map = new T.DataTexture(new Uint8Array(WIDTH * DEPTH), WIDTH, DEPTH, T.RedFormat, T.UnsignedByteType)
    this.map.minFilter = this.map.magFilter = T.LinearFilter
    this.map.needsUpdate = true
  }
  // Switch the lamp on or off, for instance when a car knocks it over.
  set(lamp, on) {
    if (!!lamp.shining === on) return
    lamp.shining = on
    // The lamp's home, also after it has been knocked away.
    const from = lamp.home || lamp
    tip.set(0, 0, 2.58).applyQuaternion(from.q)
    this.add(from.x + tip.x, from.z + tip.z, REACH, on ? 1 : -1)
  }
  // Light on the ground around a point, or less of it for a negative amount.
  add(x, z, reach, amount) {
    const u = x / STEP + WIDTH / 2,
      v = z / STEP + DEPTH / 2,
      r = Math.ceil(reach / STEP),
      core = reach * 0.27
    const pixels = this.map.image.data
    for (let j = Math.max(0, Math.floor(v) - r); j <= Math.min(DEPTH - 1, v + r); j++)
      for (let i = Math.max(0, Math.floor(u) - r); i <= Math.min(WIDTH - 1, u + r); i++) {
        const d = Math.hypot(i + 0.5 - u, j + 0.5 - v) * STEP
        if (d > reach) continue
        const light = (amount / (1 + (d / core) ** 2) ** 1.7) * (1 - (d / reach) ** 2)
        const k = j * WIDTH + i
        this.sum[k] += light
        pixels[k] = clamp(this.sum[k] * 210, 0, 255)
      }
    this.map.needsUpdate = true
  }
}
export class LampNode extends T.AnalyticLightNode {
  static get type() {
    return 'LampNode'
  }
  setup(builder) {
    const place = positionWorld.xz.div(vec2(WIDTH * STEP, DEPTH * STEP)).add(0.5)
    // Light falls from eight metres up. Walls catch some of it as well.
    const height = smoothstep(3, 9, positionWorld.y).oneMinus()
    const facing = normalWorld.y.max(0).mul(0.6).add(0.4)
    builder.context.irradiance.addAssign(
      this.colorNode.mul(texture(this.light.map, place).r).mul(height).mul(facing)
    )
  }
}
