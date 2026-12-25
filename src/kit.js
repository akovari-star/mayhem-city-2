import * as T from 'three/webgpu'
import {
  Fn,
  attribute,
  mat4,
  materialColor,
  normalLocal,
  positionLocal,
  transformNormal,
  varyingProperty,
  vec4,
} from 'three/tsl'
import { V, Q, Y } from './sim.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export { T }
export const PI = Math.PI,
  half = PI / 2
export function canvas(w, h, paint, raw = false, readBack = raw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: readBack })
  paint(g, w, h, c)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = raw ? T.NoColorSpace : T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
// For a painter that reads its own pixels. A canvas on the graphics card would
// stop and wait for them, about 0.1 s for each house front.
export const readableCanvas = (w, h, paint) => canvas(w, h, paint, false, true)
// Render new lettering into existing GPU textures without rebuilding
// meshes or losing the active simulation when the player switches language.
export function letteredCanvas(w, h, paint) {
  const tex = canvas(w, h, (g, ...args) => {
    g.save()
    paint(g, ...args)
    g.restore()
  })
  tex.redraw = () => {
    const c = tex.image,
      g = c.getContext('2d')
    g.save()
    g.clearRect(0, 0, w, h)
    paint(g, w, h, c)
    g.restore()
    tex.needsUpdate = true
  }
  return tex
}
export function tile(tex) {
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
export const material = (p = {}) => new T.MeshStandardMaterial({ roughness: 0.72, ...p })
export const paint = (color, roughness = 0.3, metalness = 0.5) => material({ color, roughness, metalness })
export const flat = (color, p = {}) => new T.MeshBasicMaterial({ color, ...p })
export function mesh(parent, g, m, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const o = new T.Mesh(g, m)
  o.position.set(x, y, z)
  o.castShadow = cast
  o.receiveShadow = receive
  parent?.add(o)
  return o
}
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
const boxG = new T.BoxGeometry(),
  planeG = new T.PlaneGeometry(),
  cyl = new Map(),
  balls = new Map()
export function cylG(n) {
  if (!cyl.has(n)) cyl.set(n, new T.CylinderGeometry(1, 1, 1, n))
  return cyl.get(n)
}
export function sphereG(n) {
  if (!balls.has(n)) balls.set(n, new T.SphereGeometry(1, n, Math.max(4, n / 2)))
  return balls.get(n)
}
export const quat = (x = 0, y = 0, z = 0) => new Q().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
const m4 = new T.Matrix4(),
  normal = new T.Matrix3(),
  temp = new V(),
  col = new T.Color(),
  local = new T.Matrix4()
export const X = new V(1, 0, 0),
  Z = new V(0, 0, 1)
export function geometry(pos, idx, uv, norm, color) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (color) g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  if (idx) g.setIndex(idx)
  if (norm) g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  else g.computeVertexNormals()
  return g
}
// Build static scenery in material batches. UV rectangles can address a shared atlas.
export class Batch {
  constructor() {
    this.p = []
    this.n = []
    this.uv = []
    this.c = []
    this.i = []
    this.transform = new T.Matrix4()
  }
  frame(x = 0, y = 0, z = 0, yaw = 0) {
    this.transform.makeRotationY(yaw).setPosition(x, y, z)
    return this
  }
  put(g, c, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, q, uv) {
    if (typeof q === 'number') q = quat(0, q, 0)
    m4.compose(temp.set(x, y, z), q || identity, tempScale.set(w, h, d)).premultiply(this.transform)
    normal.getNormalMatrix(m4)
    col.set(c ?? 0xffffff)
    const { position: P, normal: N, uv: U, color: C } = g.attributes,
      offset = this.p.length / 3
    for (let j = 0; j < P.count; j++) {
      temp.fromBufferAttribute(P, j).applyMatrix4(m4)
      this.p.push(temp.x, temp.y, temp.z)
      temp.fromBufferAttribute(N, j).applyMatrix3(normal).normalize()
      this.n.push(temp.x, temp.y, temp.z)
      const u = U ? U.getX(j) : 0,
        v = U ? U.getY(j) : 0
      if (uv) this.uv.push(uv[0] + u * uv[2], uv[1] + v * uv[3])
      else this.uv.push(u, v)
      if (C) this.c.push(C.getX(j) * col.r, C.getY(j) * col.g, C.getZ(j) * col.b)
      else this.c.push(col.r, col.g, col.b)
    }
    if (g.index) {
      for (let j of g.index.array) this.i.push(j + offset)
    } else for (let j = 0; j < P.count; j++) this.i.push(j + offset)
    return this
  }
  box(c, x, y, z, w, h, d, q, uv) {
    return this.put(boxG, c, x, y, z, w, h, d, q, uv)
  }
  round(c, x, y, z, w, h, d, r = 0.05, q, segments = 2) {
    return this.put(new RoundedBoxGeometry(w, h, d, segments, r), c, x, y, z, 1, 1, 1, q)
  }
  plane(c, x, y, z, w, h, q, uv) {
    return this.put(planeG, c, x, y, z, w, h, 1, q, uv)
  }
  floor(c, x, y, z, w, d, yaw = 0, uv) {
    return this.plane(c, x, y, z, w, d, quat(-half, yaw), uv)
  }
  tube(c, x, y, z, r, h, q, n = 10) {
    return this.put(cylG(n), c, x, y, z, r, h, r, q)
  }
  ball(c, x, y, z, w, h = w, d = w, q, n = 10) {
    return this.put(sphereG(n), c, x, y, z, w, h, d, q)
  }
  bar(c, a, b, r, n = 6) {
    const mid = a.clone().lerp(b, 0.5),
      dir = b.clone().sub(a)
    return this.tube(
      c,
      mid.x,
      mid.y,
      mid.z,
      r,
      dir.length(),
      new Q().setFromUnitVectors(Y, dir.normalize()),
      n
    )
  }
  quad(c, a, b, d, e, uv = [0, 0, 1, 1]) {
    return this.put(
      geometry([...a, ...b, ...d, ...e], [0, 1, 2, 0, 2, 3], [0, 0, 1, 0, 1, 1, 0, 1]),
      c,
      0,
      0,
      0,
      1,
      1,
      1,
      undefined,
      uv
    )
  }
  geo() {
    return geometry(this.p, this.i, this.uv, this.n, this.c)
  }
  build(parent, m, cast = true, receive = true) {
    if (!this.i.length) return
    return mesh(parent, this.geo(), m, 0, 0, 0, cast, receive)
  }
}
const identity = new Q(),
  tempScale = new V()
// Three's own InstancedMesh builds its shaders again for every mesh, although
// they only differ in a name: over 500 for this city, and seconds of loading.
// Here the place and tint of a copy are ordinary geometry attributes, so all
// pools of a material share one shader. Three rows of the matrix are enough,
// and keep the geometry within the eight vertex buffers WebGPU guarantees.
const tint = varyingProperty('vec4', 'vPoolTint')
const place = Fn(() => {
  const [x, y, z] = ['poolX', 'poolY', 'poolZ'].map(name => attribute(name, 'vec4'))
  const matrix = mat4(
    vec4(x.x, y.x, z.x, 0),
    vec4(x.y, y.y, z.y, 0),
    vec4(x.z, y.z, z.z, 0),
    vec4(x.w, y.w, z.w, 1)
  )
  normalLocal.assign(transformNormal(normalLocal, matrix))
  tint.assign(attribute('poolTint', 'vec4'))
  return matrix.mul(positionLocal).xyz
})()
const variants = new Map()
// The version of a material that pools draw with. Change it together with the
// original.
export function pooled(material) {
  let variant = variants.get(material)
  if (!variant) {
    // Not clone(): for node materials it leaves out the texture.
    variant = new material.constructor()
    for (const key of Object.keys(material))
      if (key !== 'uuid' && key !== '_listeners') variant[key] = material[key]
    variant.positionNode = place
    variant.colorNode = materialColor.mul(tint)
    variants.set(material, variant)
  }
  return variant
}
// Reusable instance buffers. Only the active prefix is submitted to the GPU.
export class Pool {
  constructor(scene, geo, mat, capacity, shadow = true, receive = true) {
    this.geometry = geo
    this.material = mat
    this.cap = capacity
    this.count = 0
    const g = new T.InstancedBufferGeometry()
    g.setIndex(geo.index)
    for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name])
    this.rows = ['poolX', 'poolY', 'poolZ', 'poolTint'].map(name => {
      const row = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
      g.setAttribute(name, row)
      return row
    })
    g.instanceCount = 0
    const o = (this.mesh = new T.Mesh(g, pooled(mat)))
    o.frustumCulled = false
    o.castShadow = shadow
    o.receiveShadow = receive
    scene.add(o)
  }
  clear() {
    this.count = 0
  }
  // alpha only shows on transparent materials.
  push(x, y, z, q, sx = 1, sy = sx, sz = sx, c = 0xffffff, alpha = 1) {
    const i = this.count
    if (i >= this.cap) return
    this.count++
    const e = local.compose(temp.set(x, y, z), q || identity, tempScale.set(sx, sy, sz)).elements
    for (let r = 0; r < 3; r++) {
      const a = this.rows[r].array
      for (let j = 0; j < 4; j++) a[i * 4 + j] = e[j * 4 + r]
    }
    const tints = this.rows[3].array
    col.set(c).toArray(tints, i * 4)
    tints[i * 4 + 3] = alpha
  }
  flush() {
    const o = this.mesh
    o.visible = this.count > 0
    o.geometry.instanceCount = this.count
    if (!this.count) return
    for (const row of this.rows) {
      row.clearUpdateRanges()
      row.addUpdateRange(0, this.count * row.itemSize)
      row.needsUpdate = true
    }
  }
}
export function glowMap() {
  return canvas(128, 128, g => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [u, a] of [
      [0, 1],
      [0.12, 0.8],
      [0.32, 0.37],
      [0.65, 0.08],
      [1, 0],
    ])
      grad.addColorStop(u, 'rgba(255,255,255,' + a + ')')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
  })
}
// A puff of smoke: a few soft balls of different sizes, not one round spot.
export function puffMap() {
  return canvas(128, 128, g => {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        d = Math.sqrt(i / 26) * 33,
        r = 33 - i * 0.62
      const x = 64 + Math.cos(a) * d,
        y = 64 + Math.sin(a) * d
      const ball = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r)
      const light = 255 - (i % 5) * 9
      ball.addColorStop(0, `rgba(${light},${light},${light},0.34)`)
      ball.addColorStop(1, `rgba(${light},${light},${light},0)`)
      g.fillStyle = ball
      g.fillRect(0, 0, 128, 128)
    }
  })
}
// A headlight beam in the air: narrow at the lamp (bottom), wide and faint at
// the far end.
export function beamMap() {
  return canvas(64, 128, (g, w, h) => {
    const image = g.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = 1 - (y + 0.5) / h,
          u = Math.abs((x + 0.5) / w - 0.5) / (0.07 + 0.42 * v)
        const light = Math.max(0, 1 - u * u) ** 2 * (1 - v) ** 1.6 * Math.min(1, v * 14)
        image.data.set([255, 255, 255, 255 * light], (y * w + x) * 4)
      }
    g.putImageData(image, 0, 0)
  })
}
export function shadowMap() {
  return canvas(128, 128, g => {
    for (let i = 0; i < 32; i++) {
      g.fillStyle = 'rgba(4,8,16,.049)'
      g.beginPath()
      g.roundRect(i * 0.98, i * 0.98, 128 - i * 1.96, 128 - i * 1.96, 25)
      g.fill()
    }
  })
}
export const horiz = quat(-half)
export const boxGeo = boxG,
  planeGeo = planeG
