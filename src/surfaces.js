import { t } from './i18n.js'
import { T, canvas, readableCanvas, letteredCanvas, tile, flat, material, shadowMap, glowMap, beamMap } from './kit.js'
import { random, clamp, mix, TAU } from './sim.js'
import { wallMaterial } from './alleys.js'
const rng = random(26182)
const lut = Float32Array.from({ length: 65536 }, rng)
const smooth = t => t * t * (3 - 2 * t)
function noise(x, y, n = 256) {
  let i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j)
  i = ((i % n) + n) % n
  j = ((j % n) + n) % n
  const a = j * 256,
    b = ((j + 1) % n) * 256,
    k = (i + 1) % n
  return mix(mix(lut[a + i], lut[a + k], u), mix(lut[b + i], lut[b + k], u), v)
}
function pixels(g, w, h, fn) {
  let id = g.createImageData(w, h),
    p = id.data
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      fn(x, y, p, i)
      p[i + 3] = 255
    }
  g.putImageData(id, 0, 0)
}
export function heavens() {
  const sky = canvas(2048, 1024, (g, w, h) => {
    pixels(g, w, h, (x, y, p, i) => {
      let a = (x / w - 0.5) * TAU,
        b = (0.5 - y / h) * Math.PI
      let dx = Math.cos(a) * Math.cos(b),
        dy = Math.sin(b),
        dz = Math.sin(a) * Math.cos(b)
      const t = Math.pow(clamp(dy * 1.43, 0, 1), 0.52)
      const sun = Math.max(0, dx * -0.57 + dy * 0.57 + dz * -0.59)
      const glow = sun ** 5 * 0.42 + sun ** 40 * 0.56 + sun ** 280 * 1.4
      const u = (dx / (0.04 + Math.max(0, dy))) * 1.6,
        v = (dz / (0.04 + Math.max(0, dy))) * 1.6
      const f =
        noise(u, v) * 0.48 +
        noise(u * 2, v * 2) * 0.24 +
        noise(u * 4, v * 4) * 0.14 +
        noise(u * 8, v * 8) * 0.075 +
        noise(u * 16, v * 16) * 0.04 +
        noise(u * 32, v * 32) * 0.025
      const cloud = smooth(clamp((f - 0.5) * 4.6, 0, 1)) * clamp(7 * dy, 0, 1)
      const shade = clamp(1 + dy * 5, 0.35, 1)
      if (b > -0.08 && b < 0.16) {
        let h =
          0.036 +
          Math.sin(5 * a) * 0.012 +
          Math.cos(11 * a) * 0.016 +
          Math.cos(27 * a) * 0.012 +
          Math.sin(43 * a) * 0.008 +
          Math.cos(97 * a) * 0.003
        if (b < h) {
          const u = clamp(0.19 + Math.abs(b) * 8 + 0.19 * Math.sin(5 * a), 0, 1)
          p[i] = 178 + u * 26
          p[i + 1] = 199 + u * 14
          p[i + 2] = 209 + u * 10
          return
        }
      }
      p[i] = (mix(238 - 235 * t, 255, cloud) + glow * 163) * shade
      p[i + 1] = (mix(238 - 138 * t, 252, cloud) + glow * 103) * shade
      p[i + 2] = (mix(227 - 21 * t, 248, cloud) + glow * 43) * shade
    })
  })
  sky.mapping = T.EquirectangularReflectionMapping
  const env = canvas(2048, 1024, (g, w, h) => {
    g.drawImage(sky.image, 0, 0)
    g.fillStyle = '#504d50'
    g.fillRect(0, h / 2, w, h / 2)
    for (let i = 0; i < 62; i++) {
      let x = i * 34,
        H = rng() ** 2 * 245 + 25,
        W = 25 + rng() * 78
      g.fillStyle = ['#354353', '#92877d', '#58535a', '#151b29'][i % 4]
      g.fillRect(x, 512 - H, W, H + 4)
      g.fillStyle = ['#94b2c7', '#736f6e', '#fff4d8', '#475768'][i % 4]
      for (let j = 0; j < W - 8; j += 8) for (let k = 4; k < H; k += 13) g.fillRect(x + j, 512 - H + k, 7, 9)
      if (i % 3 === 0) {
        g.fillStyle = '#fffbec'
        g.fillRect(x, 512 - H, 4, H)
      }
    }
  })
  env.mapping = T.EquirectangularReflectionMapping
  return { sky, env }
}
// A second equirectangular sky for blue hour. The reflection map includes
// the opposite skyline and a broken band of light at street level.
export function evening() {
  const rand = random(7729)
  const sky = canvas(1536, 768, (g, w, h) => {
    pixels(g, w, h, (x, y, p, i) => {
      const a = (x / w - 0.5) * TAU,
        b = (0.5 - y / h) * Math.PI
      const dy = Math.sin(b),
        z = Math.sin(a) * Math.cos(b),
        dx = Math.cos(a) * Math.cos(b)
      const light = Math.max(0, -z * 0.991 + dy * 0.102 + dx * 0.078)
      const sun = light ** 9 * 0.62 + light ** 182 * 0.38 + light ** 1750 * 0.4
      const u = (dx / (0.08 + Math.max(0, dy))) * 1.41,
        v = (z / (0.08 + Math.max(0, dy))) * 1.8
      const haze = Math.exp(-Math.abs(b) * 4.3)
      const clouds =
        smooth(
          clamp(
            (noise(u, v) * 0.55 +
              noise(u * 2, v * 2) * 0.24 +
              noise(u * 4, v * 4) * 0.14 +
              noise(u * 8, v * 8) * 0.07 -
              0.43) *
              5,
            0,
            1
          )
        ) * clamp(8 * b, 0, 1)
      const lower =
        0.023 +
        0.016 * Math.sin(a * 7) +
        0.008 * Math.cos(a * 17) +
        0.012 * Math.cos(a * 9) +
        0.005 * Math.sin(a * 36) +
        0.004 * noise(x / 7, 1)
      if (b < lower) {
        const t = clamp(b * 13 + 0.2, 0, 1)
        p[i] = 33 + t * 66
        p[i + 1] = 39 + t * 42
        p[i + 2] = 80 + t * 52
        return
      }
      p[i] = 19 + 96 * haze + sun * 217 + clouds * (17 + sun * 45)
      p[i + 1] = 22 + 67 * haze + sun * 117 + clouds * (6 + sun * 17)
      p[i + 2] = 61 + 93 * haze + sun * 8 - clouds * 4
    })
    for (let i = 0; i < 1100; i++) {
      const x = rand() * w,
        y = rand() * h * 0.41
      g.fillStyle = 'rgba(236,245,255,' + rand() * 0.63 + ')'
      g.fillRect(x, y, 1, 1)
    }
  })
  sky.mapping = T.EquirectangularReflectionMapping
  const env = canvas(1536, 768, (g, w, h) => {
    g.drawImage(sky.image, 0, 0)
    g.fillStyle = '#25243b'
    g.fillRect(0, h / 2, w, h / 2)
    for (let i = 0; i < 66; i++) {
      let x = i * 24,
        H = rand() ** 2 * 238 + 20,
        W = 24 + rand() * 74
      g.fillStyle = ['#192438', '#47405c', '#322946', '#0e1931'][i % 4]
      g.fillRect(x, 384 - H, W, H + 4)
      for (let j = 0; j < W - 8; j += 6)
        for (let k = 4; k < H; k += 9) {
          g.fillStyle = rand() < 0.34 ? ['#a8cdec', '#ff8045', '#fff3c9', '#fac578'][i % 4] : '#243654'
          g.fillRect(x + j, 384 - H + k, 5, 6)
        }
      if (i % 3 === 0) {
        g.fillStyle = '#ffae70'
        g.fillRect(x, 384 - H, 3, H)
      }
    }
  })
  env.mapping = T.EquirectangularReflectionMapping
  return { sky, env }
}

// Window illumination is independent of the daylight albedo. Keep mullions,
// closed blinds and unoccupied rooms dark even with bloom enabled.
function windowLights(style) {
  const randomLight = random(316 + style),
    glass = style < 3
  return tile(
    canvas(256, 512, (g, w, h) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      for (let j = 0; j < 8; j++) {
        const floor = randomLight()
        for (let i = 0; i < 4; i++) {
          if (randomLight() < (floor < 0.3 ? 0.89 : 0.55)) continue
          const ix = glass ? 2 : style === 5 ? 5 : 12,
            iy = glass ? 2 : 9
          const x = i * 64 + ix,
            y = j * 64 + iy,
            W = 64 - ix * 2,
            H = 64 - iy * 2 - (glass ? 7 : 4)
          const grad = g.createLinearGradient(x, y, x, y + H)
          const warm = randomLight() < 0.64
          grad.addColorStop(0, warm ? '#ffbc74' : '#b9dfff')
          grad.addColorStop(1, warm ? '#9e5633' : '#506aaf')
          g.globalAlpha = 0.54 + randomLight() * 0.46
          g.fillStyle = grad
          g.fillRect(x, y, W, H)
          g.globalAlpha = 1
          g.fillStyle = '#030708'
          g.fillRect(x + W * 0.5, y, 1.3, H)
          g.fillRect(x, y + H * 0.28, W, 1.4)
          g.fillStyle = '#15182b9c'
          if (randomLight() > 0.59) for (let k = 1; k < 16; k++) g.fillRect(x, y + k * 2, W, 1)
          const start = randomLight() * W * 0.5
          g.fillRect(x + start, y + H * 0.78, W * 0.32, H * 0.22)
        }
      }
    })
  )
}

function asphalt() {
  const size = 1024
  let ht = new Float32Array(size ** 2),
    rough = new Uint8Array(size ** 2)
  const map = tile(
    canvas(size, size, (g, w, h) => {
      pixels(g, w, h, (x, y, p, i) => {
        let u = x / w,
          v = y / h
        let big =
          noise(u * 4, v * 4, 4) * 0.54 +
          noise(u * 8, v * 8, 8) * 0.26 +
          noise(u * 32, v * 32, 32) * 0.13 +
          noise(u * 64, v * 64, 64) * 0.07
        let wet = clamp((big - 0.56) * 10, 0, 1),
          stone = rng(),
          k = i / 4
        const streak = noise(u * 128, v * 8, 128)
        let lum =
          65 + big * 33 + 12 * (streak - 0.5) + (stone - 0.5) * 41 + (rng() > 0.977 ? 47 : 0) - wet * 24
        p[i] = lum * 0.945
        p[i + 1] = lum
        p[i + 2] = lum * 1.049
        ht[k] = (stone * 21 + streak * 11) * (1 - wet * 0.93) + big * 23
        rough[k] = clamp(203 + stone * 43 - wet * 178 - (big - 0.5) * 110, 44, 255)
      })
      // Tar seams, tyre scuffs and small road repairs.
      for (let i = 0; i < 53; i++) {
        let x = rng() * w,
          y = rng() * h
        g.strokeStyle = i % 2 ? '#27232677' : '#1e213440'
        g.lineWidth = 0.25 + rng() * 1.7
        g.beginPath()
        g.moveTo(x, y)
        let xD = rng() * 7 - 3,
          yD = rng() * 6 - 2
        for (let j = 0; j < 20 + rng() * 35; j++) {
          x += xD + rng() * 12 - 6
          y += yD + rng() * 11 - 5
          g.lineTo(x, y)
        }
        g.stroke()
      }
      for (let i = 0; i < 48; i++) {
        let x = rng() * w,
          y = rng() * h
        g.fillStyle = 'rgba(20,19,23,.09)'
        for (let k = 0; k < 6; k++) g.fillRect(x + k * 2.7, y, 2, 70 + rng() * 340)
      }
    })
  )
  const normalMap = tile(
    canvas(
      size,
      size,
      (g, w, h) =>
        pixels(g, w, h, (x, y, p, i) => {
          let k = i / 4
          p[i] = 128 + ht[k] - ht[y * w + ((x + 1) % w)]
          p[i + 1] = 128 + ht[(k + w) % (w * h)] - ht[k]
          p[i + 2] = 255
        }),
      true
    )
  )
  const roughnessMap = tile(
    canvas(
      size,
      size,
      (g, w, h) =>
        pixels(g, w, h, (x, y, p, i) => {
          p[i] = p[i + 1] = p[i + 2] = rough[i / 4]
        }),
      true
    )
  )
  return material({
    map,
    normalMap,
    roughnessMap,
    normalScale: new T.Vector2(0.68, 0.68),
    roughness: 0.89,
    metalness: 0.1,
    vertexColors: true,
  })
}
function paving() {
  const map = tile(
    canvas(512, 512, (g, w, h) => {
      pixels(g, w, h, (x, y, p, i) => {
        const a = x % 128,
          b = y % 128
        const v =
          163 +
          (rng() - 0.5) * 21 +
          noise(x / 33, y / 33) * 27 +
          noise(x / 4, y / 4) * 9 -
          (a < 2 || b < 2 ? 54 : 0) +
          (a === 3 || b === 3 ? 17 : 0) +
          lut[(x >> 7) * 7 + (y >> 7)] * 15
        p[i] = v * 1.02
        p[i + 1] = v
        p[i + 2] = v * 0.94
      })
    })
  )
  return material({ map, vertexColors: true, roughness: 0.88 })
}
// Each canvas repeat represents a real architectural bay. Highlights, blinds,
// lit rooms, grime, spandrels, recessed frames and corner occlusion are baked in.
function facade(style) {
  let glass = style < 3
  const map = tile(
    readableCanvas(512, 1024, (g, w, h) => {
      const palette = ['#317796', '#586779', '#78adc0', '#e3d3bd', '#bd7960', '#dfded8', '#b6a48e', '#dfc09e']
      g.fillStyle = palette[style]
      g.fillRect(0, 0, w, h)
      if (style === 4) {
        for (let y = 0; y < h; y += 5)
          for (let x = (y % 2) * 6 - 12; x < w; x += 12) {
            g.fillStyle = 'rgba(60,22,25,' + rng() * 0.3 + ')'
            g.fillRect(x, y, 11, 4)
          }
      }
      const bw = 128,
        bh = 128
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 4; i++) {
          let x = i * bw,
            y = j * bh
          let inset = glass ? 3 : style === 5 ? 9 : 24,
            dy = glass ? 4 : 18
          let W = bw - inset * 2,
            H = bh - dy * 2 - (glass ? 14 : 7)
          let light = rng() < 0.08
          if (!glass) {
            g.fillStyle = '#44392850'
            g.fillRect(x + inset - 4, y + dy + 3, W + 8, H + 7)
            g.fillStyle = '#393732'
            g.fillRect(x + inset - 1, y + dy - 1, W + 2, H + 2)
            g.fillStyle = '#fff5d5a8'
            g.fillRect(x + inset - 5, y + dy + H, W + 10, 4)
            if (style === 6) {
              g.fillStyle = '#51413460'
              g.fillRect(x, y, bw, 2)
            }
          }
          x += inset
          y += dy
          const grad = g.createLinearGradient(x, y, x + W * 0.2, y + H)
          grad.addColorStop(
            0,
            light ? '#9b7955' : glass ? ['#215473', '#233246', '#5685a0'][style] : '#243548'
          )
          grad.addColorStop(
            1,
            light ? '#ffde98' : glass ? ['#589fb8', '#778fac', '#94bfce'][style] : '#658395'
          )
          g.fillStyle = grad
          g.fillRect(x, y, W, H)
          g.fillStyle = 'rgba(21,27,42,' + rng() * 0.36 + ')'
          g.fillRect(x, y, W, H)
          if (rng() < 0.43) {
            const len = rng() * 0.91 * H
            g.fillStyle = 'rgba(223,225,209,' + (glass ? 0.096 : 0.35) + ')'
            g.fillRect(x, y, W, len)
            for (let k = 0; k < len; k += 4) g.fillRect(x, y + k, W, 1)
          }
          if (glass) {
            g.fillStyle = '#24344c88'
            g.fillRect(x, y + H, W, 15)
            g.fillStyle = '#eefcff91'
            g.fillRect(x - 2, y - 2, 2, bh)
            g.fillStyle = '#17293bcb'
            g.fillRect(x - 4, y - 4, 2, bh)
            g.fillRect(x, y + H, W, 3)
            g.fillRect(x + W * 0.5, y, 2, H)
            g.fillStyle = '#deebefad'
            g.fillRect(x, y + H + 5, W, 2)
            g.fillStyle = '#e2f5ff10'
            g.fillRect(x, y, W * 0.5, H)
            if (rng() < 0.25) {
              g.fillStyle = '#d5efff88'
              g.fillRect(x + 12, y + H - 18, 30, 1)
            }
          } else {
            g.fillStyle = '#192133'
            g.fillRect(x, y, W, 8)
            g.fillRect(x, y, 5, H)
            g.fillStyle = '#ccc6b8'
            g.fillRect(x + W * 0.5, y, 3, H)
            g.fillRect(x, y + H * 0.28, W, 3)
          }
        }
      let im = g.getImageData(0, 0, w, h)
      for (let i = 0; i < im.data.length; i += 4) {
        const b = rng() * 11 - 6
        for (let j = i; j < i + 3; j++) im.data[j] += b
      }
      g.putImageData(im, 0, 0)
    })
  )
  return material({
    map,
    emissiveMap: windowLights(style),
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: glass ? 0.235 : 0.74,
    metalness: glass ? 0.36 : 0.04,
    vertexColors: true,
  })
}
const signs = [
  ['PALMS', '#023831', '#f3e5b7'],
  ['OFFSIDE', '#ba2723', '#fff7cd'],
  ['ARCADE', '#57306b', '#ffd326'],
  ['MOTOR CO.', '#153349', '#f7f5eb'],
  ['FRESH MART', '#1f7e50', '#fff'],
  ['SOCIAL', '#ff6421', '#fff'],
  ['GRIND', '#38291f', '#ffedd4'],
  ['NOODLES', '#cf182d', '#fff3ce'],
  ['SALT & CO.', '#29587b', '#f2f1e4'],
  ['LUMEN', '#e1d6be', '#362624'],
  ['PARKING', '#135494', '#fff'],
  ['FULL TANK', '#e63324', '#fff'],
  ['BARGAIN!', '#e72930', '#fffaba'],
  ['PIZZA CLUB', '#0e6356', '#fff'],
  ['WESTBANK', '#323949', '#f0b955'],
  ['PIER 9', '#192d38', '#5de4f0'],
  ['VENTURA', '#d02f27', '#fff5d7'],
  ['SUNSET', '#13313c', '#ffbe3a'],
  ['POLICE', '#11306c', '#fff'],
  ['BAY TRANSIT', '#0f677b', '#fff'],
  ['DOWNTOWN', '#127864', '#fff'],
  ['HARBOUR', '#126953', '#fff'],
  ['CITY CENTRE', '#155d56', '#fff'],
  ['EXPRESSWAY', '#295080', '#fff'],
  ['HOTEL', '#dd342c', '#ffeeae'],
  ['RIVIERA', '#ad232a', '#fff2c9'],
  ['CASINO', '#282338', '#ffb125'],
  ['RECORDS', '#25465e', '#ffcc44'],
  ['P', '#1965a9', '#fff'],
  ['30', '#ededdf', '#212324'],
  ['STOP', '#c62825', '#fff'],
  ['TAXI', '#ffba09', '#191b22'],
  ...['L8 AGAIN', 'TAX 1', 'S0R RY', 'V4N MAN', 'B1G RIG', 'BUS 42', 'OH DEAR', 'N0 CLUE'].map(s => [
    s,
    '#ffb620',
    '#0e1014',
  ]),
]
export const signUV = i => [(i % 4) / 4 + 0.0006, 1 - (1 + Math.floor(i / 4)) / 10 + 0.0006, 0.2488, 0.0988]
function shopWindow() {
  const tex = canvas(1024, 512, (g, w, h) => {
    const r = random(898)
    const grad = g.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#1b2431')
    grad.addColorStop(0.31, '#827364')
    grad.addColorStop(0.85, '#2c3037')
    grad.addColorStop(1, '#646362')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    for (let j = 0; j < 4; j++) {
      const x = j * 258
      g.fillStyle = '#28242a'
      g.fillRect(x + 6, 172, 244, 242)
      for (let k = 0; k < 4; k++) {
        const y = 188 + 55 * k
        for (let i = 0; i < 17; i++) {
          let color = ['#c67a38', '#992e1d', '#508999', '#bba073', '#728e65', '#c8c0ab'][(r() * 6) | 0]
          const h = 12 + r() * 24
          g.fillStyle = color
          g.fillRect(x + 14 + i * 13, y + 37 - h, 11, h)
          g.fillStyle = '#ffecc957'
          g.fillRect(x + 14 + i * 13, y + 29, 11, 4)
        }
        g.fillStyle = '#a39272'
        g.fillRect(x + 8, y + 39, 236, 4)
        g.fillStyle = '#dad5b7'
        g.fillRect(x + 42, y + 39, 19, 7)
      }
      g.fillStyle = '#aa9776'
      g.fillRect(x + 5, 158, 246, 11)
      g.fillStyle = '#e3ca9b'
      g.fillRect(x + 11, 170, 231, 4)
    }
    g.fillStyle = '#302824'
    g.fillRect(0, 350, w, 105)
    g.fillStyle = '#49372b'
    g.fillRect(0, 355, w, 65)
    for (let j = 0; j < 7; j++) {
      const x = 6 + j * 153
      g.fillStyle = '#25232a'
      g.fillRect(x, 0, 3, 155)
      g.fillStyle = '#dca15e'
      g.beginPath()
      g.arc(x, 153, 22, Math.PI, 0)
      g.fill()
      g.fillStyle = '#fff4c4'
      g.fillRect(x - 16, 154, 32, 5)
      const spot = g.createRadialGradient(x, 158, 1, x, 158, 72)
      spot.addColorStop(0, '#ffdea7b0')
      spot.addColorStop(1, '#ffcb8b00')
      g.fillStyle = spot
      g.fillRect(x - 72, 86, 144, 144)
    }
    g.fillStyle = '#1a375468'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#caeeff17'
    for (let j of [88, 421, 730]) {
      g.beginPath()
      g.moveTo(j, 0)
      g.lineTo(j + 79, 0)
      g.lineTo(j - 99, h)
      g.lineTo(j - 182, h)
      g.fill()
    }
  })
  return material({
    map: tex,
    vertexColors: true,
    metalness: 0.29,
    roughness: 0.21,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
  })
}
// step(done) reports finished textures and lets the loading bar move.
export async function graphics(step) {
  const ripple = tile(
    canvas(
      256,
      256,
      (g, w, h) => {
        pixels(g, w, h, (x, y, p, i) => {
          const u = x / w,
            v = y / h
          p[i] = 128 + 17 * (noise(u * 8, v * 8, 8) - 0.5) + 9 * (noise(u * 32, v * 32, 32) - 0.5)
          p[i + 1] =
            128 +
            43 * (noise(u * 16, v * 16, 16) - 0.5) +
            18 * (noise(u * 32, v * 64, 32) - 0.5) +
            14 * (rng() - 0.5)
          p[i + 2] = 251
        })
      },
      true
    )
  )
  await step(0.1)
  const turf = tile(
    canvas(512, 512, (g, w, h) => {
      pixels(g, w, h, (x, y, p, i) => {
        const a = noise(x / 128, y / 128, 4) * 38 + noise(x / 16, y / 16, 32) * 31 + rng() * 52
        p[i] = a + 24
        p[i + 1] = a + 78
        p[i + 2] = a - 7
      })
      for (let i = 0; i < 7400; i++) {
        let x = rng() * w,
          y = rng() * h
        g.strokeStyle = i % 2 ? '#bdc24a94' : '#1c54296a'
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + rng() * 5 - 2.5, y + rng() * 5)
        g.stroke()
      }
    })
  )
  await step(0.3)
  const atlas = letteredCanvas(2048, 1280, g => {
    signs.forEach(([source, bg, fg], i) => {
      const s = t(source)
      g.save()
      g.translate((i % 4) * 512, Math.floor(i / 4) * 128)
      g.fillStyle = bg
      g.fillRect(0, 0, 512, 128)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = fg
      g.strokeStyle = fg
      if (i >= 32) {
        g.strokeStyle = '#282d37'
        g.lineWidth = 7
        g.strokeRect(4, 4, 504, 120)
        g.fillStyle = '#153770'
        g.fillRect(6, 5, 45, 118)
        g.font = '700 25px "Barlow Condensed"'
        g.fillStyle = '#faf9ee'
        g.fillText('MC', 28, 93)
        g.fillStyle = fg
        g.font = '91px Anton'
        g.fillText(s, 275, 68, 394)
        for (let x of [70, 487]) g.fillRect(x - 4, 56, 8, 11)
      } else if (i >= 24 && i < 28) {
        g.translate(256, 64)
        g.rotate(-Math.PI / 2)
        g.scale(0.97, 1)
        g.font = '90px Anton'
        for (let k = 0; k < s.length; k++) {
          g.save()
          g.translate(0, ((k + 0.5) / s.length - 0.5) * 466)
          g.scale(1.1, (5 / s.length) * 0.82)
          g.fillText(s[k], 0, 4)
          g.restore()
        }
        g.lineWidth = 4
        g.strokeRect(-59, -248, 118, 496)
      } else {
        if (i >= 20 && i < 24) {
          g.lineWidth = 4
          g.strokeRect(7, 7, 498, 114)
          g.font = 'bold 80px Arial'
          g.fillText(i % 2 ? '↗' : '↑', 62, 61)
          g.font = '700 63px "Barlow Condensed"'
          g.fillText(s, 292, 64, 380)
        } else {
          g.font = i % 3 === 0 ? 'italic 900 91px Barlow' : '87px Anton'
          let sx = clamp((i >= 28 ? 430 : 445) / g.measureText(s).width, 0.54, i >= 28 ? 5 : 1.55)
          g.translate(256, 64)
          g.scale(sx, 1)
          g.fillText(s, 0, 3, 464 / sx)
        }
      }
      g.restore()
    })
  })
  const metal = material({ vertexColors: true, metalness: 0.55, roughness: 0.28 })
  const basic = material({ vertexColors: true })
  const glow = glowMap()
  const black = flat(0xffffff, {
    vertexColors: true,
    map: shadowMap(),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  const shop = shopWindow()
  const road = asphalt()
  await step(0.5)
  const pave = paving()
  const backs = wallMaterial()
  const facades = []
  for (let i = 0; i < 8; i++) {
    facades.push(facade(i))
    await step(0.52 + (i + 1) * 0.06)
  }
  return {
    shop,
    road,
    pave,
    facades,
    backs,
    metal,
    basic,
    matte: material({ vertexColors: true, side: T.DoubleSide }),
    window: material({ vertexColors: true, metalness: 0.69, roughness: 0.14, side: T.DoubleSide }),
    tint: material({
      vertexColors: true,
      metalness: 0.28,
      roughness: 0.14,
      transparent: true,
      opacity: 0.42,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    signs: material({
      map: atlas,
      emissiveMap: atlas,
      emissive: 0xffffff,
      emissiveIntensity: 0.31,
      vertexColors: true,
    }),
    light: flat(0xffffff, { vertexColors: true }),
    shadow: black,
    glow,
    flare: flat(0xffffff, {
      map: glow,
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    beam: flat(0xffffff, {
      map: beamMap(),
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
    }),
    decal: material({
      vertexColors: true,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    grass: material({ map: turf, roughness: 0.96 }),
    water: material({
      normalMap: ripple,
      normalScale: new T.Vector2(0.97, 1.26),
      color: 0x117d87,
      roughness: 0.21,
      metalness: 0.49,
    }),
  }
}
