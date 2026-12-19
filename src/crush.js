import { V, clamp } from './sim.js'

// Work in body coordinates. Orient the contact normal into the body for
// either Rapier collider order, keeping glancing hits distinct from head-ons.
export function dent(p, dv, normal, w, h, l) {
  const axis = new V(p.x / w, (p.y - h * 0.47) / h, p.z / l).normalize()
  const push = normal?.clone().normalize() || axis.clone()
  if (push.dot(axis) > 0) push.negate()
  push.addScaledVector(axis, -0.35).normalize()
  const side = Math.abs(push.x) > 0.68
  const depth = clamp((dv - 0.85) * 0.054, 0.02, side ? 0.63 : 0.94)
  return { p, push, depth, reach: clamp(0.88 + 0.082 * dv, 0.94, 2.38), w, h, l }
}

// One displacement field across paint, trim and lamps keeps panel seams
// together. Limit total travel relative to the undamaged vertex after repeats.
export function crush(geo, original, hit) {
  const { p, push, depth, reach, w, h, l } = hit
  const { position: b, color: c } = geo.attributes
  let changed = false
  for (let i = 0; i < b.count; i++) {
    const x = b.getX(i),
      y = b.getY(i),
      z = b.getZ(i)
    const d = Math.hypot((x - p.x) * 0.91, (y - p.y) * 1.12, z - p.z)
    if (d >= reach) continue
    const u = 1 - d / reach,
      fall = u * u * (3 - 2 * u)
    const ridge =
      Math.sin(15 * z + 5 * x + 3 * y) * Math.cos(6 * x - 5 * y) + 0.36 * Math.sin(26 * y + 12 * z)
    const f = depth * fall
    const fold = f * ridge
    const low = original[i * 3 + 1] < h * 0.33
    const lift = low ? -0.11 : Math.abs(push.z) * 0.46
    const ox = original[i * 3],
      oy = original[i * 3 + 1],
      oz = original[i * 3 + 2]
    const nx = clamp(x + push.x * f + fold * 0.115, ox - 0.31 * w, ox + 0.31 * w)
    const ny = clamp(
      y + (push.y + lift) * f + fold * (low ? 0.13 : 0.32),
      Math.max(0.055, oy - 0.38 * h),
      oy + 0.32 * h
    )
    const nz = clamp(z + push.z * f + fold * 0.105, oz - 0.218 * l, oz + 0.218 * l)
    b.setXYZ(i, nx, ny, nz)
    if (c && f > 0.032) {
      const shade = clamp(1 - f * (1.4 + 1.35 * Math.abs(ridge)), 0.055, 1)
      const scrape = Math.abs(Math.sin(75 * oy + 17 * ox + 28 * oz)) > 0.88 ? Math.min(f * 0.53, 0.22) : 0
      c.setXYZ(i, c.getX(i) * shade + scrape, c.getY(i) * shade + scrape, c.getZ(i) * shade + scrape)
    }
    changed = true
  }
  if (changed) {
    if (c) c.needsUpdate = true
    b.needsUpdate = true
    geo.computeVertexNormals()
    geo.boundingSphere = null
  }
}

// Remove only triangles on the struck pane, including the corresponding
// corner of a long coach window. Other sides stay intact.
export function shatter(geo, p, r) {
  const b = geo.attributes.position,
    indices = geo.index.array,
    keep = []
  for (let j = 0; j < indices.length; j += 3) {
    let near = false
    for (let k = j; k < j + 3; k++) {
      const i = indices[k]
      if (Math.hypot(b.getX(i) - p.x, b.getY(i) - p.y, b.getZ(i) - p.z) < r) near = true
    }
    if (!near) keep.push(indices[j], indices[j + 1], indices[j + 2])
  }
  geo.setIndex(keep)
}
