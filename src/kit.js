import * as T from 'three/webgpu'
import { V, Q, Y } from './sim.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export { T }
export const PI = Math.PI,
  half = PI / 2
export function canvas(w, h, paint, raw = false) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: raw })
  paint(g, w, h, c)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = raw ? T.NoColorSpace : T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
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
// Reusable instance buffers. Only the active prefix is submitted to the GPU.
export class Pool {
  constructor(scene, geo, mat, capacity, shadow = true, receive = true) {
    // Three r180 places up to 1000 transforms in a uniform block. Some WebGL2
    // devices only allow 256 matrices (16 KiB). Larger arrays use attributes.
    const length = scene.userData.gl && capacity > 256 ? Math.max(1001, capacity) : capacity
    const o = (this.mesh = new T.InstancedMesh(geo, mat, length))
    o.frustumCulled = false
    o.count = 0
    o.castShadow = shadow
    o.receiveShadow = receive
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.setColorAt(0, new T.Color(0xffffff))
    o.instanceColor.setUsage(T.DynamicDrawUsage)
    scene.add(o)
    this.cap = capacity
  }
  clear() {
    this.mesh.count = 0
  }
  push(x, y, z, q, sx = 1, sy = sx, sz = sx, c = 0xffffff) {
    const o = this.mesh,
      i = o.count
    if (i >= this.cap) return
    o.count++
    o.setMatrixAt(i, local.compose(temp.set(x, y, z), q || identity, tempScale.set(sx, sy, sz)))
    o.setColorAt(i, col.set(c))
  }
  flush() {
    const o = this.mesh
    o.visible = o.count > 0
    if (o.count) {
      for (const a of [o.instanceMatrix, o.instanceColor]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, o.count * a.itemSize)
        a.needsUpdate = true
      }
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
