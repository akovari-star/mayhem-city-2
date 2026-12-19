import { t, pounds } from './i18n.js'
import { letteredCanvas, material, half } from './kit.js'
import { random } from './sim.js'
import { signUV } from './surfaces.js'

// A shared set of lightboxes, merchandise walls and floor finishes. The wall
// proportions follow the actual room, whichever way its two streets face.
const shops = [
  [
    6,
    'GRIND',
    'COFFEE  /  OPEN LATE',
    '#39281f',
    '#ffba68',
    ['Double espresso', 'Flat white', 'Cake of the day'],
    ['£2.60', '£3.20', '£4.25'],
    'DECAF IS UNDER REVIEW',
  ],
  [
    13,
    'PIZZA CLUB',
    'SLICES  /  DELIVERY',
    '#12493e',
    '#fdae57',
    ['Margherita', 'Pepperoni', 'The whole thing'],
    ['£3.00', '£3.50', '£14.00'],
    'FREE DELIVERY VIA BONNET',
  ],
  [
    1,
    'OFFSIDE',
    'SPORTS  /  GRILL',
    '#841c22',
    '#ffc437',
    ['Match day burger', 'Chips & gravy', 'Pie of the month'],
    ['£8.50', '£3.00', '£6.25'],
    'VAR HAS RULED OUT LUNCH',
  ],
  [
    4,
    'FRESH MART',
    'TODAY’S SPECIALS',
    '#015842',
    '#ffd847',
    ['Valencia oranges', 'Local apples', 'Free range eggs'],
    ['£1.30', '£1.80', '£3.10'],
    'MIND THE TROLLEYS',
  ],
  [
    3,
    'MOTOR CO.',
    'PRE-OWNED  /  PROBABLY',
    '#132b44',
    '#77d9fb',
    ['Full service', 'Test drive', 'Extended warranty'],
    ['£199', 'FREE', 'VOID'],
    'ONE CAREFUL OWNER. THEN YOU.',
  ],
]
const area = i => [(i % 2) * 0.5 + 0.001, 1 - (1 + Math.floor(i / 2)) / 6 + 0.001, 0.498, 1 / 6 - 0.002]
const white = 0xffffff
export function interiorAtlas() {
  const tex = letteredCanvas(1536, 1536, g => {
    const r = random(227)
    const panel = (n, draw) => {
      g.save()
      g.translate((n % 2) * 768, Math.floor(n / 2) * 256)
      g.beginPath()
      g.rect(0, 0, 768, 256)
      g.clip()
      draw()
      g.restore()
    }
    const rect = (color, x, y, w, h) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }
    const label = (color, font, text, x, y, w) => {
      g.fillStyle = color
      g.font = font
      const value = text.startsWith('£') ? pounds(Number(text.slice(1)), text.includes('.') ? 2 : 0) : t(text)
      g.fillText(value, x, y, w)
    }
    shops.forEach(([id, brand, section, bg, accent, items, prices, joke], n) => {
      panel(n, () => {
        rect('#181c20', 0, 0, 768, 256)
        rect(bg, 0, 0, 298, 256)
        rect(accent, 0, 0, 298, 10)
        label('#fff4d8', 'italic 900 61px Barlow', brand, 18, 102, 260)
        label(accent, '700 23px "Barlow Condensed"', section, 21, 139, 250)
        label('#fff4d8', '700 18px "Barlow Condensed"', joke, 21, 227, 261)
        rect(accent, 326, 33, 410, 3)
        for (let k = 0; k < 3; k++) {
          const y = 77 + k * 65
          label('#fff6de', '700 34px "Barlow Condensed"', items[k], 326, y, 285)
          label(accent, 'italic 900 32px Barlow', prices[k], 637, y, 108)
          rect('#44474a', 326, y + 20, 410, 1)
        }
      })
      panel(n + 5, () => {
        rect(bg, 0, 0, 768, 256)
        if (id === 3) {
          for (let k = -300; k < 800; k += 76) {
            g.save()
            g.translate(k, 0)
            g.transform(1, 0, -0.6, 1, 0, 0)
            rect('#24405d', 0, 0, 49, 256)
            g.restore()
          }
          rect(accent, 33, 55, 7, 143)
          label('#fff', 'italic 900 96px Barlow', brand, 69, 136, 631)
          label(accent, '700 30px "Barlow Condensed"', joke, 72, 187, 631)
        } else {
          // Recessed shelves with cartons, tins, glass bottles and price strips.
          for (let bay = 0; bay < 5; bay++) {
            const start = bay * 154
            rect('#0f1419', start + 5, 6, 144, 246)
            for (let k = 0; k < 4; k++) {
              const y = 62 + k * 60
              for (let j = 0; j < 7; j++) {
                const x = start + 10 + j * 19,
                  h = 20 + r() * 17
                const c = ['#d77229', '#62813d', '#439fa1', '#db4632', '#cb9242', '#fff7cc', '#535163'][
                  Math.floor(r() * 7)
                ]
                rect(c, x, y - h, 15, h)
                if (id !== 4) rect(c, x + 4, y - h - 10, 7, 11)
                rect('#fff7d4be', x, y - 17, 15, 9)
                rect('#ffffff55', x + 2, y - h + 1, 2, h - 1)
              }
              rect('#958374', start + 4, y, 145, 5)
              rect(accent, start + 4, y, 145, 1)
              for (let z = 25; z <= 120; z += 50) rect('#fff4dd', start + z, y + 1, 19, 6)
            }
          }
        }
      })
    })
    for (let i = 0; i < 2; i++)
      panel(i + 10, () => {
        const wood = i === 0
        rect(wood ? '#85533c' : '#878b90', 0, 0, 768, 256)
        for (let y = 0; y < (wood ? 16 : 6); y++) {
          const w = wood ? 128 : 768 / 18,
            h = wood ? 16 : 256 / 6
          for (let x = -1; x < 768 / w; x++) {
            const a = x * w + (wood ? ((y % 3) * w) / 3 : 0)
            const light = wood ? 48 + r() * 15 : 82 + r() * 6
            rect(
              wood ? 'hsl(27 41% ' + light + '%)' : 'hsl(210 15% ' + light + '%)',
              a + 0.4,
              y * h + 0.4,
              w - 0.8,
              h - 0.8
            )
            if (wood)
              for (let q = 0; q < 7; q++)
                rect('#673b271d', a + r() * 42, y * h + 1 + r() * 14, 16 + r() * 69, 0.7)
          }
        }
        const shade = g.createLinearGradient(0, 0, 0, 256)
        shade.addColorStop(0, '#0000004b')
        shade.addColorStop(0.14, '#00000000')
        shade.addColorStop(0.85, '#00000000')
        shade.addColorStop(1, '#0000004b')
        rect(shade, 0, 0, 768, 256)
      })
  })
  return material({
    map: tex,
    emissiveMap: tex,
    emissive: white,
    emissiveIntensity: 0.42,
    vertexColors: true,
    roughness: 0.37,
  })
}

export function furnish({ x, z, w, d, ax, az, shop }, b, s, light, art) {
  const idx = shops.findIndex(entry => entry[0] === shop)
  const dealer = shop === 3,
    grocery = shop === 4
  const trim = [0xbc6835, 0x236148, 0x9f2522, 0x128064, 0x37658a][idx]
  const strip = dealer || grocery ? 0xc1f1ff : 0xffda96
  // Leave two wide, level routes between the rows of movable furniture.
  for (const a of [art, b, light, s]) a.frame(x, 0, z)
  for (let k = -1; k <= 1; k++) {
    art.floor(
      0xc0c0c0,
      0,
      0.155,
      (k * (d - 0.32)) / 3,
      w - 0.38,
      (d - 0.32) / 3,
      0,
      area(dealer || grocery ? 11 : 10)
    )
    for (let j = -1; j <= 1; j++) {
      const u = j * w * 0.272,
        v = k * d * 0.258
      b.box(0x282e35, u, 4.14, v, 3.54, 0.12, 0.43)
      light.box(strip, u, 4.071, v, 3.38, 0.038, 0.33)
    }
    if (dealer) {
      b.tube(0x304355, k * 7, 0.16, 0, 2.95, 0.022, undefined, 36)
      light.tube(0x62dae5, k * 7, 0.178, 0, 2.82, 0.017, undefined, 36)
      b.tube(0x273342, k * 7, 0.193, 0, 2.78, 0.023, undefined, 36)
    }
  }
  for (const j of [0, 1]) {
    const yaw = j ? az : ax,
      span = j ? w : d,
      depth = j ? d : w
    const px = x - Math.sin(yaw) * (depth * 0.5 - 0.35),
      pz = z - Math.cos(yaw) * (depth * 0.5 - 0.35)
    for (const a of [b, s, light, art]) a.frame(px, 0, pz, yaw)
    b.box(trim, 0, 2.15, 0, span - 0.64, 4.1, 0.07)
    b.box(0x252327, 0, 0.31, 0.043, span - 0.67, 0.255, 0.11)
    b.box(0x252327, 0, 3.83, 0.14, span - 0.67, 0.57, 0.29)
    light.box(strip, 0, 3.54, 0.254, span - 0.8, 0.052, 0.075)
    for (let k = -1; k <= 1; k++) {
      const u = k * span * 0.307
      const menu = k === 0
      const width = span * (menu ? 0.278 : 0.269)
      b.box(0x181e23, u, 2.015, 0.15, width + 0.19, 2.7, 0.24)
      art.plane(white, u, 2.015, 0.279, width, 2.53, 0, area(idx + (menu ? 0 : 5)))
      light.box(strip, u, 3.295, 0.289, width, 0.024, 0.021)
    }
    // A projecting double-sided sign over the cash desk or display aisle.
    const u = (j ? 1 : -1) * Math.sin(ax) * Math.cos(az) * span * 0.241,
      v = depth * 0.31
    for (const side of [-1, 1]) {
      b.box(0x242628, u + side * 1.72, 3.99, v, 0.036, 0.52, 0.039)
      s.plane(white, u, 3.39, v + side * 0.086, 3.85, 0.702, side > 0 ? 0 : 2 * half, signUV(shop))
    }
    b.box(0x1d252b, u, 3.39, v, 4, 0.816, 0.16)
    light.box(strip, u, 2.967, v, 3.92, 0.025, 0.095)
  }
}
