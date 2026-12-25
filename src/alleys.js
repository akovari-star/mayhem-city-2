import { T, PI, half, quat, letteredCanvas, material } from './kit.js'
import { random } from './sim.js'
import { t } from './i18n.js'

// The two sides of a building that face the lanes behind the shops: old walls,
// steel doors, pipes, air conditioners and fire escapes. Nothing here reaches
// into the lane below the roof of a van, because it has no collision shape.
const HEIGHT = 4.32,
  LENGTH = 34,
  KINDS = 4
// The far view shows only the average colour of a wall.
export const wallColor = [0x7d4a3f, 0xb3a68f, 0x83878b, 0x41686c]
const steel = 0x4b5560,
  dark = 0x20262f

export function wallKind(building) {
  return building.seed % KINDS
}
// Both back sides, with the place of the door along the wall.
export function backs({ x, z, w, d, ax, az, seed }) {
  return [0, 1].map(j => {
    const yaw = (j ? az : ax) + PI,
      width = j ? w : d,
      out = (j ? d : w) / 2
    const door = (((seed >> (j * 4)) % 7) / 6 - 0.5) * Math.max(0, width - 7)
    return { yaw, width, door, x: x + Math.sin(yaw) * out, z: z + Math.cos(yaw) * out }
  })
}
function bricks(g, r, w, h, bw, bh, shade) {
  for (let y = 0, row = 0; y < h; y += bh, row++)
    for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
      const k = r()
      g.fillStyle = k < 0.5 ? `rgba(20,10,14,${k * shade})` : `rgba(255,226,196,${(k - 0.5) * shade * 0.7})`
      g.fillRect(x, y, bw - 1, bh - 1)
    }
}
function graffiti(g, r, text, x, y, size, colors, tilt) {
  g.save()
  g.translate(x, y)
  g.transform(1, tilt, -0.16, 1, 0, 0)
  g.font = `italic 900 ${size}px Barlow`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const wide = g.measureText(text).width / 2
  for (let i = 0; i < 9; i++) {
    g.fillStyle = colors[2] + '55'
    g.beginPath()
    g.arc((r() * 2 - 1) * wide, (r() - 0.5) * size * 0.7, size * (0.2 + r() * 0.26), 0, 7)
    g.fill()
  }
  g.strokeStyle = '#17141d'
  g.lineWidth = size * 0.24
  g.strokeText(text, 3, 4)
  g.strokeStyle = '#f7f3e4'
  g.lineWidth = size * 0.11
  g.strokeText(text, 0, 0)
  const fill = g.createLinearGradient(0, -size / 2, 0, size / 2)
  fill.addColorStop(0.1, colors[0])
  fill.addColorStop(0.9, colors[1])
  g.fillStyle = fill
  g.fillText(text, 0, 0)
  // Paint that ran down before it dried.
  for (let i = 0; i < 7; i++) {
    g.fillStyle = colors[1]
    g.fillRect((r() * 1.8 - 0.9) * wide, size * 0.22, 2, size * (0.2 + r() * 0.4))
  }
  g.restore()
}
function barred(g, x, y) {
  g.fillStyle = '#d9d0bd'
  g.fillRect(x - 5, y - 5, 88, 54)
  g.fillStyle = '#1b2735'
  g.fillRect(x, y, 78, 44)
  g.fillStyle = '#5c7a8c66'
  g.fillRect(x, y, 78, 13)
  g.fillStyle = '#0d1016'
  for (let i = 0; i < 9; i++) g.fillRect(x + 3 + i * 9, y - 2, 3, 48)
  g.fillRect(x - 2, y + 20, 82, 3)
}
function cuts(u, kind) {
  const x = (u % 1) * 2048
  return Math.abs(x - 720 - kind * 60) < 330 || Math.abs(x - 1720 + kind * 90) < 130
}
export function wallMaterial() {
  const map = letteredCanvas(2048, 1024, (g, width) => {
    const r = random(5113),
      h = 256
    for (let k = 0; k < KINDS; k++) {
      g.save()
      g.translate(0, k * h)
      g.beginPath()
      g.rect(0, 0, width, h)
      g.clip()
      g.fillStyle = ['#8a4c3e', '#c6b79c', '#8f9396', '#3f7276'][k]
      g.fillRect(0, 0, width, h)
      if (k === 0 || k === 3) bricks(g, r, width, h, 16, 6, k ? 0.3 : 0.62)
      if (k === 2) bricks(g, r, width, h, 32, 16, 0.2)
      if (k === 1)
        // Plaster that has fallen off shows the bricks behind it.
        for (let i = 0; i < 9; i++) {
          const x = r() * width,
            y = h * (0.35 + r() * 0.75)
          g.save()
          g.beginPath()
          for (let j = 0; j <= 12; j++) {
            const a = (j / 12) * PI * 2,
              q = 0.6 + r() * 0.5
            g.lineTo(x + Math.cos(a) * q * 74, y + Math.sin(a) * q * 40)
          }
          g.closePath()
          g.strokeStyle = '#6d614e'
          g.lineWidth = 4
          g.stroke()
          g.fillStyle = '#8f5142'
          g.fill()
          g.clip()
          g.translate(x - 90, y - 60)
          bricks(g, r, 180, 120, 16, 6, 0.6)
          g.restore()
        }
      for (let i = 0; i < 4; i++) barred(g, 150 + i * 512 + r() * 90, 26)
      if (k === 3)
        // Layers of old posters.
        for (let i = 0; i < 16; i++) {
          const x = 60 + (i % 8) * 27 + (i > 7 ? 1130 : 340)
          g.save()
          g.translate(x, 118 + r() * 34)
          g.rotate((r() - 0.5) * 0.12)
          g.fillStyle = ['#e9c13c', '#e4e0d1', '#d8492f', '#2f7fa6'][i % 4]
          g.fillRect(0, 0, 38, 54)
          g.fillStyle = '#1b1b25'
          g.fillRect(4, 6, 30, 9)
          for (let j = 0; j < 4; j++) g.fillRect(5, 22 + j * 7, 12 + r() * 16, 3)
          g.restore()
        }
      const words = ['NO BRAKES', 'SORRY, BOB', 'STILL PARKED', 'THIS WAY UP']
      const paint = [
        ['#ffe04a', '#ff7a1f', '#3aa7d8'],
        ['#ff7fb0', '#d32f6a', '#6ad1c4'],
        ['#8df0ff', '#2a78e0', '#ffcf3f'],
        ['#fff2a8', '#f0563a', '#7a4fc0'],
      ][k]
      graffiti(g, r, t(words[k]), 720 + k * 60, 152, 88, paint, -0.05)
      graffiti(g, r, 'MC2', 1720 - k * 90, 160, 74, [paint[2], paint[1], paint[0]], 0.05)
      // Rain streaks from above, dirt from the ground.
      for (let i = 0; i < 90; i++) {
        const x = r() * width,
          len = 30 + r() * 170
        const run = g.createLinearGradient(0, 0, 0, len)
        run.addColorStop(0, 'rgba(24,22,26,' + (0.1 + r() * 0.22) + ')')
        run.addColorStop(1, 'rgba(24,22,26,0)')
        g.fillStyle = run
        g.fillRect(x, 0, 3 + r() * 16, len)
      }
      const dirt = g.createLinearGradient(0, h, 0, h * 0.62)
      dirt.addColorStop(0, '#1c1a1ec0')
      dirt.addColorStop(0.35, '#1c1a1e55')
      dirt.addColorStop(1, '#1c1a1e00')
      g.fillStyle = dirt
      g.fillRect(0, 0, width, h)
      g.restore()
    }
  })
  map.wrapS = T.RepeatWrapping
  return material({ map, vertexColors: true, roughness: 0.92 })
}
// wall: the batch drawn with wallMaterial; b: painted metal; l: lights.
export function alleySides(building, wall, b, l) {
  const { H, style, seed } = building,
    r = random(seed + 77),
    kind = wallKind(building),
    modern = style < 3
  backs(building).forEach(({ yaw, width, door, x, z }, side) => {
    wall.frame(x, 0, z, yaw)
    b.frame(x, 0, z, yaw)
    l.frame(x, 0, z, yaw)
    const row = 1 - (kind + 1) / KINDS
    // Begin where the corners do not cut a painting in two.
    let start = r()
    for (let i = 0; i < 20 && [start, start + width / LENGTH].some(u => cuts(u, kind)); i++) start = r()
    wall.plane(0xffffff, 0, HEIGHT / 2 + 0.02, 0.05, width + 0.1, HEIGHT, 0, [
      start,
      row + 0.002,
      width / LENGTH,
      1 / KINDS - 0.004,
    ])
    // The door, its step and the lamp above it.
    const paint = [0x35566b, 0x7a3b2e, 0x2f5b48, 0x54585f][Math.floor(r() * 4)]
    b.box(dark, door, 1.18, 0.07, 1.42, 2.36, 0.1)
    b.box(paint, door, 1.14, 0.1, 1.18, 2.16, 0.1)
    b.box(0xc9ced2, door + 0.44, 1.08, 0.18, 0.06, 0.3, 0.07)
    b.box(0x9a958b, door, 0.17, 0.16, 1.6, 0.12, 0.3)
    b.box(dark, door, 2.78, 0.13, 0.46, 0.1, 0.24)
    l.box(0xffc47a, door, 2.7, 0.14, 0.36, 0.07, 0.17)
    // Drainpipes from the roof to the ground.
    for (const a of [-1, 1]) {
      const u = a * (width / 2 - 0.55)
      b.tube(steel, u, H / 2, 0.17, 0.075, H - 0.3, undefined, 7)
      for (let y = 1.4; y < Math.min(H, 24); y += 3.43) b.box(dark, u, y, 0.13, 0.26, 0.07, 0.2)
    }
    const spots = Math.floor(width / 3.6)
    for (let i = 0; i < spots; i++) {
      const u = ((i + 0.5) / spots - 0.5) * (width - 2)
      const pick = r()
      if (Math.abs(u - door) < 1.6) continue
      if (pick < 0.3) {
        // An air conditioner on its bracket, above every vehicle.
        b.box(0xc3c4bf, u, 3.72, 0.36, 0.92, 0.64, 0.56)
        b.tube(dark, u - 0.1, 3.72, 0.645, 0.24, 0.02, quat(half), 12)
        b.box(steel, u, 3.36, 0.34, 1, 0.05, 0.6)
      } else if (pick < 0.5) {
        for (let k = 0; k < 2; k++) {
          b.box(0x8b9298, u + k * 0.55, 1.35, 0.15, 0.42, 0.6, 0.2)
          b.tube(steel, u + k * 0.55, 2.6, 0.12, 0.03, 1.9, undefined, 5)
        }
        b.box(steel, u + 0.27, 3.54, 0.12, width * 0.16, 0.06, 0.06)
      } else if (pick < 0.66) {
        b.box(dark, u, 2.9, 0.09, 0.84, 0.56, 0.08)
        for (let k = 0; k < 5; k++) b.box(0x9ba1a5, u, 2.69 + k * 0.105, 0.14, 0.74, 0.03, 0.05, quat(0.5))
      }
    }
    if (!modern && side === seed % 2 && H > 12) fireEscape(b, H, width, door)
  })
}
function fireEscape(b, H, width, door) {
  const u = Math.max(-width / 2 + 3, Math.min(width / 2 - 3, door > 0 ? door - 5 : door + 5)),
    rust = 0x513a35
  for (let k = 0; k < 6 && 5.05 + k * 3.43 < H - 2.4; k++) {
    const y = 5.05 + k * 3.43
    b.box(rust, u, y, 0.68, 3.5, 0.07, 1.14)
    for (const height of [0.52, 1.02]) {
      b.box(rust, u, y + height, 1.24, 3.5, 0.045, 0.045)
      for (const a of [-1, 1]) b.box(rust, u + a * 1.74, y + height, 0.68, 0.045, 0.045, 1.14)
    }
    for (let i = 0; i < 5; i++) b.box(rust, u - 1.74 + i * 0.87, y + 0.51, 1.24, 0.045, 1.02, 0.045)
    for (const a of [-1, 1]) b.box(rust, u + a * 1.5, y - 0.3, 0.45, 0.06, 0.06, 1.02, quat(-0.62))
    if (k === 0) continue
    // The stairs from the platform below, turning at every floor.
    const way = k % 2 ? 1 : -1,
      lean = Math.atan2(3.43, 2.5)
    for (const depth of [0.44, 0.98])
      b.box(rust, u, y - 1.715, depth, 4.24, 0.13, 0.05, quat(0, 0, way * lean))
    for (let i = 1; i < 9; i++)
      b.box(rust, u + way * (i / 9 - 0.5) * 2.5, y - 3.43 + (i / 9) * 3.43, 0.71, 0.26, 0.035, 0.52)
  }
  // The ladder stays pulled up, out of reach.
  for (const a of [-0.21, 0.21]) b.box(rust, u + 1.35 + a, 4.6, 1.2, 0.05, 2.2, 0.05)
  for (let i = 0; i < 7; i++) b.box(rust, u + 1.35, 3.62 + i * 0.32, 1.2, 0.42, 0.035, 0.035)
}
