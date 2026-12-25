import { canvas, material } from './kit.js'
import { random, TAU } from './sim.js'

// What stands behind the glass of the shops nobody can enter. One picture for
// every shop name in the sign atlas, in the same order, so a window always
// suits the sign above it. No words here: nothing to translate.
const WIDE = 1024,
  TALL = 423,
  ROWS = 8
export const windowUV = (shop, half) => [
  (shop % 2) * 0.5 + half * 0.25 + 0.0006,
  1 - (Math.floor(shop / 2) + 1) / ROWS + 0.0006,
  0.2488,
  1 / ROWS - 0.0012,
]

function tools(g, r) {
  const rect = (c, x, y, w, h) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const oval = (c, x, y, w, h = w, a = 0, from = 0, to = TAU) => {
    g.fillStyle = c
    g.beginPath()
    g.ellipse(x, y, w, h, a, from, to)
    g.fill()
  }
  const shape = (c, ...points) => {
    g.fillStyle = c
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    g.fill()
  }
  const line = (c, w, ...points) => {
    g.strokeStyle = c
    g.lineWidth = w
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    g.stroke()
  }
  const glow = (c, x, y, size) => {
    const spot = g.createRadialGradient(x, y, 1, x, y, size)
    spot.addColorStop(0, c + 'b0')
    spot.addColorStop(1, c + '00')
    g.fillStyle = spot
    g.fillRect(x - size, y - size, size * 2, size * 2)
  }
  const pick = list => list[Math.floor(r() * list.length)]
  // A room in perspective: back wall, side walls, ceiling and floor.
  const room = (wall, floor, ceiling = '#3b3a40') => {
    rect(wall, 0, 0, WIDE, TALL)
    shape(ceiling, 0, 0, WIDE, 0, 924, 62, 100, 62)
    shape(floor, 0, TALL, WIDE, TALL, 924, 318, 100, 318)
    shape('#00000038', 0, 0, 100, 62, 100, 318, 0, TALL)
    shape('#0000004d', WIDE, 0, 924, 62, 924, 318, WIDE, TALL)
    for (let i = 0; i < 9; i++) line('#00000026', 2, 100 + i * 103, 318, i * 128, TALL)
    rect('#00000040', 100, 312, 824, 6)
  }
  const lamp = (x, y, shade, light = '#ffe2a6') => {
    line('#17181d', 3, x, 20, x, y)
    glow(light, x, y + 12, 95)
    oval(shade, x, y + 8, 25, 19, 0, Math.PI, TAU)
    rect('#fff6d6', x - 17, y + 8, 34, 5)
  }
  const plant = (x, y, size) => {
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i / 10 - 0.5) * 2.5
      oval(
        i % 2 ? '#2f7a45' : '#4f9d55',
        x + Math.cos(a) * size * 0.52,
        y + Math.sin(a) * size * 0.62,
        size * 0.5,
        size * 0.1,
        a
      )
    }
    shape(
      '#b4643c',
      x - size * 0.24,
      y,
      x + size * 0.24,
      y,
      x + size * 0.17,
      y + size * 0.4,
      x - size * 0.17,
      y + size * 0.4
    )
  }
  const counter = (top, front, y, x0 = 60, x1 = 964) => {
    oval('#00000055', (x0 + x1) / 2, 408, (x1 - x0) / 2, 12)
    rect(front, x0, y, x1 - x0, 404 - y)
    for (let x = x0 + 12; x < x1 - 40; x += 78) rect('#ffffff17', x, y + 22, 62, 372 - y)
    rect(top, x0 - 10, y - 9, x1 - x0 + 20, 16)
    rect('#ffffff3d', x0 - 10, y - 9, x1 - x0 + 20, 3)
  }
  const shelves = (x, y, w, rows, gap, item) => {
    rect('#00000045', x, y, w, rows * gap)
    for (let k = 0; k < rows; k++) {
      item(x + 5, y + gap * (k + 1) - 6, w - 10, gap - 12)
      rect('#a8906c', x - 3, y + gap * (k + 1) - 6, w + 6, 5)
    }
  }
  const stool = (x, y, c) => {
    rect('#2a2a30', x - 3, y, 6, 402 - y)
    oval('#2a2a30', x, 402, 19, 5)
    oval(c, x, y, 23, 8)
  }
  return { rect, oval, shape, line, glow, pick, room, lamp, plant, counter, shelves, stool }
}

const bottles = d => (x, y, w, h) => {
  for (let i = 0; i + 14 < w; i += 14) {
    const c = d.pick(['#4d8a58', '#a8602e', '#c8b45c', '#7a2f35', '#7fb3bd'])
    d.rect(c, x + i, y - h * 0.62, 10, h * 0.62)
    d.rect(c, x + i + 3, y - h * 0.92, 4, h * 0.34)
    d.rect('#f3ead0', x + i + 1, y - h * 0.4, 8, h * 0.2)
  }
}
const painters = [
  // Palms: plants and cut flowers.
  (d, g, r) => {
    d.room('#d9e4cf', '#8a9384', '#66756b')
    for (let i = 0; i < 7; i++) d.plant(110 + i * 134, 190 + (i % 2) * 34, 92 + r() * 40)
    for (let i = 0; i < 16; i++) {
      const x = 48 + i * 62,
        c = d.pick(['#e84a6d', '#f6c33b', '#f4f1e8', '#b963c7', '#ff7e3d'])
      for (let k = 0; k < 13; k++) {
        const u = x + (r() - 0.5) * 50,
          v = 318 - r() * 46
        d.line('#3f8a4b', 2, u, v, x, 352)
        d.oval(c, u, v, 8)
        d.oval('#ffe9a0', u, v, 3)
      }
      d.shape(i % 2 ? '#8fa0a8' : '#5e7f86', x - 23, 340, x + 23, 340, x + 17, 400, x - 17, 400)
    }
  },
  // Offside: a bar with the match on.
  (d, g, r) => {
    d.room('#5b2b25', '#46332a', '#2a2020')
    d.shelves(130, 84, 230, 3, 60, bottles(d))
    d.shelves(664, 84, 230, 3, 60, bottles(d))
    d.rect('#111318', 398, 78, 230, 138)
    d.rect('#3f9b4a', 406, 86, 214, 122)
    for (let i = 0; i < 5; i++) d.rect('#57b260', 406 + i * 43, 86, 21, 122)
    d.line('#f1fff0', 3, 513, 86, 513, 208)
    g.strokeStyle = '#f1fff0'
    g.beginPath()
    g.arc(513, 147, 24, 0, TAU)
    g.stroke()
    for (let i = 0; i < 9; i++) d.oval(i % 2 ? '#fff' : '#e23c2f', 425 + r() * 176, 98 + r() * 98, 4)
    for (const x of [210, 512, 814]) d.lamp(x, 92, '#1d5b3a')
    d.counter('#c08347', '#6b3a24', 292)
    for (let i = 0; i < 9; i++) d.stool(110 + i * 101, 336, '#b32920')
  },
  // Arcade: cabinets and neon.
  (d, g, r) => {
    d.room('#2a1746', '#1d1430', '#150e24')
    for (const [c, y] of [
      ['#ff4fc3', 78],
      ['#38e4ff', 92],
    ]) {
      d.rect(c, 100, y, 824, 5)
      for (let x = 160; x < 920; x += 120) d.glow(c, x, y, 70)
    }
    for (let i = 0; i < 9; i++) {
      const x = 28 + i * 110,
        c = ['#ef3f6b', '#2f8be8', '#ffb92e', '#38c978', '#9a5cf0'][i % 5]
      d.oval('#00000066', x + 43, 404, 54, 10)
      d.shape(c, x, 398, x + 4, 156, x + 82, 156, x + 86, 398)
      d.rect('#fff3cf', x + 8, 164, 70, 22)
      d.rect('#0b0d18', x + 10, 194, 66, 76)
      for (let k = 0; k < 15; k++)
        d.rect(
          d.pick(['#58f0ff', '#ffe14f', '#ff5f8a', '#7dff8e']),
          x + 15 + r() * 50,
          200 + r() * 60,
          5 + r() * 6,
          5
        )
      d.glow(c, x + 43, 232, 62)
      d.shape('#1a1a26', x - 2, 292, x + 88, 292, x + 84, 272, x + 4, 272)
      d.oval('#ff3b3b', x + 26, 280, 5)
      d.oval('#ffe14f', x + 54, 282, 4)
      d.oval('#58f0ff', x + 66, 282, 4)
    }
  },
  // Motor Co.: one polished car under spotlights.
  d => {
    d.room('#e2e6e8', '#b9c0c6', '#5d676f')
    d.rect('#23415c', 100, 110, 824, 46)
    for (let i = 0; i < 6; i++) {
      d.rect('#fffbe6', 170 + i * 130, 52, 44, 8)
      d.glow('#fff2c4', 192 + i * 130, 60, 92)
    }
    d.oval('#8b939b', 512, 386, 400, 26)
    d.oval('#00000050', 512, 380, 330, 14)
    d.shape(
      '#c9262c',
      196,
      366,
      190,
      306,
      236,
      280,
      372,
      264,
      470,
      206,
      652,
      206,
      742,
      268,
      828,
      286,
      838,
      366
    )
    d.shape('#1c2c3c', 398, 264, 480, 218, 556, 218, 556, 266)
    d.shape('#1c2c3c', 572, 218, 644, 218, 708, 268, 572, 266)
    d.shape('#ffffff55', 236, 284, 372, 268, 740, 272, 820, 290, 372, 280)
    for (const x of [304, 724]) {
      d.oval('#17181c', x, 364, 46)
      d.oval('#c9ced4', x, 364, 27)
      d.oval('#4c535a', x, 364, 9)
    }
    d.rect('#fff6d8', 194, 312, 24, 14)
    d.rect('#ff8b2c', 814, 306, 20, 13)
    d.plant(66, 330, 96)
    d.plant(958, 330, 96)
  },
  // Fresh Mart: shelves above crates of fruit.
  (d, g, r) => {
    d.room('#dfe8d6', '#a7a592', '#6f7a70')
    for (let i = 0; i < 4; i++)
      d.shelves(112 + i * 204, 84, 190, 3, 62, (x, y, w, h) => {
        for (let k = 0; k + 17 < w; k += 18) {
          const tall = h * (0.5 + r() * 0.45)
          d.rect(d.pick(['#d8432f', '#f0b429', '#3c8d5a', '#3d79b5', '#f1ead8']), x + k, y - tall, 15, tall)
          d.rect('#ffffff66', x + k + 2, y - tall * 0.6, 11, tall * 0.22)
        }
      })
    for (let i = 0; i < 8; i++) {
      const x = 22 + i * 124,
        c = ['#f08a24', '#c9262c', '#7fb23a', '#f2cf3d', '#7a3f8f'][i % 5]
      for (let k = 0; k < 32; k++)
        d.oval(c, x + 13 + (k % 8) * 12.5, 340 - Math.floor(k / 8) * 9 + r() * 3, 8)
      for (let k = 0; k < 8; k++) d.oval('#ffffff40', x + 11 + k * 12.5, 310, 3)
      d.shape('#a9743e', x, 340, x + 112, 340, x + 106, 402, x + 6, 402)
      d.rect('#7d5128', x + 3, 364, 106, 5)
    }
  },
  // Social: a book café.
  (d, g, r) => {
    d.room('#e4c79f', '#7a5236', '#4a3a30')
    for (let i = 0; i < 4; i++)
      d.shelves(112 + i * 204, 76, 188, 4, 54, (x, y, w, h) => {
        for (let k = 0; k + 9 < w;) {
          const wide = 6 + r() * 8,
            tall = h * (0.6 + r() * 0.38)
          d.rect(
            d.pick(['#a63a2d', '#2f5f7a', '#d5a642', '#3f7350', '#6b4a74', '#ece2c8']),
            x + k,
            y - tall,
            wide,
            tall
          )
          k += wide + 1
        }
      })
    for (const x of [172, 512, 852]) d.lamp(x, 104, '#d2582b')
    for (let i = 0; i < 3; i++) {
      const x = 90 + i * 330
      d.oval('#00000050', x + 90, 402, 128, 12)
      for (const [u, c] of [
        [0, '#2f7e84'],
        [126, '#c9572e'],
      ]) {
        d.rect(c, x + u - 24, 300, 78, 60)
        d.rect('#ffffff22', x + u - 24, 300, 78, 8)
        d.rect(c, x + u - 34, 338, 98, 48)
        d.rect('#00000030', x + u - 34, 360, 98, 26)
      }
      d.oval('#8a5a34', x + 78, 346, 42, 9)
      d.rect('#5c3b22', x + 75, 348, 6, 52)
      d.oval('#fbf6ea', x + 70, 340, 9, 5)
    }
  },
  // Grind: coffee and bread.
  (d, g, r) => {
    d.room('#c9a07a', '#5a4334', '#33292a')
    d.rect('#22282a', 128, 86, 250, 112)
    for (let k = 0; k < 5; k++) {
      d.rect('#e9e4d2', 146, 102 + k * 18, 90 + r() * 60, 5)
      d.rect('#f0b84a', 318, 102 + k * 18, 36, 5)
    }
    for (let k = 0; k < 2; k++)
      d.shelves(420 + k * 246, 90, 226, 3, 58, (x, y, w) => {
        for (let i = 0; i + 34 < w; i += 36) {
          d.oval('#b06a2c', x + i + 17, y - 9, 17, 11)
          d.oval('#d9964a', x + i + 17, y - 12, 14, 7)
          for (const u of [-6, 2, 10]) d.line('#8a4d1c', 2, x + i + 14 + u, y - 17, x + i + 10 + u, y - 7)
        }
      })
    for (const x of [250, 512, 774]) d.lamp(x, 84, '#24282b')
    d.counter('#e8dcc4', '#3e5a55', 290)
    d.rect('#c7ccd0', 150, 218, 150, 64)
    d.rect('#7d858c', 150, 218, 150, 12)
    for (const x of [184, 226, 266]) d.rect('#2a2c30', x, 246, 14, 22)
    d.rect('#cfe6ec55', 420, 214, 460, 68)
    d.rect('#f3f7f8aa', 420, 212, 460, 4)
    for (let i = 0; i < 13; i++) {
      const x = 442 + i * 34
      d.oval(['#c98134', '#f0c7a0', '#6d3a22'][i % 3], x, 270, 14, 9)
      d.oval(['#e8b062', '#ff8fae', '#f7f0e2'][i % 3], x, 265, 11, 5)
    }
  },
  // Noodles: lanterns, steam and a long counter.
  (d, g, r) => {
    d.room('#8e2a22', '#4c2a22', '#2a1816')
    for (let i = 0; i < 6; i++) d.rect('#f4e4be', 128 + i * 134, 96, 98, 104)
    for (let i = 0; i < 6; i++) {
      d.oval('#c8342a', 177 + i * 134, 138, 27)
      d.line('#2a1816', 4, 146 + i * 134, 178, 206 + i * 134, 172)
    }
    for (let i = 0; i < 8; i++) {
      const x = 72 + i * 126
      d.line('#1a1010', 2, x, 0, x, 32)
      d.glow('#ff7a3c', x, 56, 82)
      d.oval('#e8402a', x, 56, 28, 24)
      for (const u of [-14, 0, 14]) d.line('#a82417', 2, x + u, 36, x + u, 76)
      d.rect('#f0b84a', x - 12, 30, 24, 5)
      d.rect('#f0b84a', x - 12, 77, 24, 5)
    }
    d.counter('#e6bd7c', '#5a2119', 288)
    for (let i = 0; i < 8; i++) {
      const x = 108 + i * 116
      for (let k = 0; k < 3; k++) d.oval('#ffffff1c', x + (r() - 0.5) * 20, 240 - k * 22, 13 + k * 5, 17)
      d.oval('#f7ecd0', x, 262, 28, 7)
      d.oval('#e7b34c', x, 262, 22, 5)
      d.oval('#f4f6f6', x, 264, 29, 18, 0, 0, Math.PI)
      d.stool(x, 340, '#e0a13c')
    }
  },
  // Salt & Co.: fish on ice.
  (d, g, r) => {
    d.room('#cfe3e8', '#7f97a0', '#4c6470')
    for (let y = 70; y < 310; y += 24) d.line('#ffffff80', 2, 100, y, 924, y)
    for (let x = 100; x < 930; x += 34) d.line('#ffffff80', 2, x, 62, x, 312)
    d.oval('#1f5f82', 512, 152, 96, 62)
    d.shape('#f1f5f2', 456, 152, 500, 128, 552, 142, 586, 124, 580, 178, 552, 162, 500, 176)
    d.oval('#1f5f82', 486, 148, 4)
    for (const x of [212, 330, 694, 812]) d.lamp(x, 88, '#2f6f86', '#f2fbff')
    d.counter('#e9f3f5', '#2c6579', 296)
    d.shape('#eef8fb', 66, 288, 958, 288, 936, 248, 88, 248)
    for (let i = 0; i < 260; i++) d.oval('#ffffff', 80 + r() * 864, 250 + r() * 38, 4 + r() * 3, 3)
    for (let i = 0; i < 13; i++) {
      const x = 118 + i * 64,
        c = ['#8fa7b5', '#e88a62', '#6d8794'][i % 3]
      d.oval(c, x, 266, 25, 9, -0.12)
      d.shape(c, x + 20, 264, x + 38, 254, x + 37, 274)
      d.oval('#ffffff66', x - 3, 269, 17, 3, -0.12)
      d.oval('#14202a', x - 17, 266, 2)
    }
    for (let i = 0; i < 5; i++) d.oval('#f2d63c', 148 + i * 184, 246, 9, 7)
  },
  // Lumen: nothing but lamps.
  d => {
    d.room('#4a4350', '#38323c', '#28232c')
    for (let i = 0; i < 11; i++) {
      const x = 62 + i * 90,
        y = 66 + ((i * 47) % 92),
        c = ['#ffd37a', '#ff9f68', '#fff0c8', '#9fd8ff'][i % 4]
      d.line('#0f0e13', 2, x, 0, x, y)
      d.glow(c, x, y + 14, 92)
      if (i % 3 === 0) d.oval(c, x, y + 16, 21)
      else if (i % 3 === 1) d.shape(c, x - 11, y, x + 11, y, x + 28, y + 34, x - 28, y + 34)
      else d.rect(c, x - 9, y, 18, 44)
    }
    for (let i = 0; i < 7; i++) {
      const x = 96 + i * 138,
        c = ['#fff0c8', '#ffc06a', '#ffb0a0'][i % 3],
        y = 236 + (i % 2) * 30
      d.glow(c, x, y + 22, 86)
      d.rect('#c8a15a', x - 3, y + 38, 6, 356 - y)
      d.oval('#c8a15a', x, 396, 25, 6)
      d.shape(c, x - 20, y, x + 20, y, x + 36, y + 42, x - 36, y + 42)
    }
  },
  // Parking: the ticket office.
  d => {
    d.room('#c4d3df', '#7d8790', '#4d5862')
    d.rect('#165a9c', 100, 86, 824, 64)
    for (let i = 0; i < 4; i++) {
      const x = 196 + i * 206
      d.rect('#f4f8fb', x - 25, 92, 50, 52)
      d.rect('#165a9c', x - 14, 98, 9, 40)
      d.oval('#165a9c', x + 1, 110, 13, 12)
      d.oval('#f4f8fb', x, 110, 6, 5)
    }
    for (let i = 0; i < 5; i++) {
      const x = 92 + i * 190
      d.oval('#00000050', x + 42, 402, 60, 9)
      d.rect('#e8b629', x, 212, 84, 188)
      d.rect('#23313d', x + 10, 224, 64, 44)
      d.rect('#8df5c4', x + 15, 229, 54, 20)
      for (let k = 0; k < 6; k++)
        d.rect('#f2f4f4', x + 14 + (k % 3) * 20, 282 + Math.floor(k / 3) * 18, 14, 11)
      d.rect('#14181c', x + 18, 332, 48, 9)
      d.rect('#f7f3e4', x + 28, 336, 28, 26)
    }
  },
  // Full Tank: tyres, oil and tools.
  (d, g, r) => {
    d.room('#cfd2d0', '#6c6f70', '#474c50')
    d.rect('#d63427', 100, 78, 824, 22)
    d.rect('#f2f3ee', 100, 100, 824, 9)
    for (let k = 0; k < 2; k++)
      d.shelves(400 + k * 240, 124, 222, 3, 54, (x, y, w, h) => {
        for (let i = 0; i + 24 < w; i += 27) {
          const c = d.pick(['#e3b521', '#23272c', '#d63427', '#2f6fb0'])
          d.rect(c, x + i, y - h * 0.75, 22, h * 0.75)
          d.rect(c, x + i + 3, y - h * 0.95, 8, h * 0.24)
          d.rect('#ffffffa0', x + i + 3, y - h * 0.52, 16, h * 0.24)
        }
      })
    for (let i = 0; i < 4; i++) {
      const x = 62 + i * 84
      for (let k = 0; k < 6 - (i % 2); k++) {
        const y = 384 - k * 33
        d.oval('#17181b', x + 42, y, 44, 21)
        d.oval('#2f3237', x + 42, y - 5, 42, 17)
        d.oval('#0b0c0e', x + 42, y - 6, 22, 8)
      }
    }
    d.counter('#b8bdc0', '#33414c', 318, 430, 960)
    for (let i = 0; i < 6; i++) {
      d.rect('#9aa3aa', 470 + i * 82, 292, 44 + r() * 14, 7)
      d.oval('#9aa3aa', 470 + i * 82, 296, 10)
    }
  },
  // Bargain!: a wall of screens.
  (d, g) => {
    d.room('#e9dfe0', '#8d8f98', '#565a66')
    const colors = ['#38a5e8', '#f0683a', '#58c06a', '#c45fd0', '#f2c03c']
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 6; i++) {
        const x = 122 + i * 132,
          y = 76 + k * 92,
          c = colors[(i + k * 2) % 5]
        d.rect('#101217', x, y, 122, 80)
        const sky = g.createLinearGradient(0, y, 0, y + 72)
        sky.addColorStop(0, c)
        sky.addColorStop(1, '#fff3da')
        g.fillStyle = sky
        g.fillRect(x + 5, y + 5, 112, 68)
        d.shape('#1d2a3a', x + 5, y + 73, x + 34, y + 40, x + 58, y + 62, x + 84, y + 34, x + 117, y + 73)
        d.oval('#fffbe0', x + 92, y + 22, 8)
      }
    for (let i = 0; i < 5; i++) {
      const x = 54 + i * 196
      d.oval('#00000045', x + 68, 403, 86, 9)
      d.rect('#f5f2ee', x, 324, 136, 76)
      d.rect('#d9d4cd', x, 324, 136, 8)
      if (i % 2) {
        d.rect('#23262d', x + 14, 270, 46, 54)
        d.oval('#3c4350', x + 37, 304, 15)
        d.oval('#3c4350', x + 37, 283, 8)
        d.rect('#23262d', x + 78, 270, 46, 54)
        d.oval('#3c4350', x + 101, 304, 15)
        d.oval('#3c4350', x + 101, 283, 8)
      } else {
        d.shape('#c7ccd3', x + 12, 322, x + 124, 322, x + 110, 312, x + 26, 312)
        d.rect('#1a1d24', x + 26, 262, 84, 50)
        d.rect('#6fc3f2', x + 30, 266, 76, 42)
      }
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [x, text] of [
      [250, '−50%'],
      [770, '−70%'],
    ]) {
      g.save()
      g.translate(x, 214)
      g.rotate(-0.09)
      d.rect('#e72930', -84, -36, 168, 72)
      g.fillStyle = '#fffaba'
      g.font = '54px Anton'
      g.fillText(text, 0, 4)
      g.restore()
    }
  },
  // Pizza Club: the oven and what came out of it.
  (d, g, r) => {
    d.room('#e8d3ae', '#8c4c34', '#4a3428')
    for (let y = 66; y < 312; y += 20)
      for (let x = 366 + ((y / 20) % 2) * 18; x < 640; x += 36)
        d.rect(d.pick(['#a8543a', '#b9644a', '#97462f']), x, y, 34, 18)
    d.oval('#2a1512', 512, 232, 92, 78, 0, Math.PI, TAU)
    d.rect('#2a1512', 420, 232, 184, 28)
    d.glow('#ff8a2c', 512, 228, 110)
    for (let i = 0; i < 9; i++)
      d.shape(
        i % 2 ? '#ffd34a' : '#ff7a24',
        446 + i * 15,
        256,
        456 + i * 15,
        200 + r() * 24,
        468 + i * 15,
        256
      )
    for (const x of [192, 300, 726, 834]) d.lamp(x, 92, '#1f7a52')
    for (const x of [120, 700]) d.shelves(x, 150, 210, 2, 60, bottles(d))
    d.counter('#f2ead8', '#0f6a58', 300)
    for (let i = 0; i < 7; i++) {
      const x = 128 + i * 128
      d.oval('#c98a3e', x, 283, 50, 13)
      d.oval('#f2c14a', x, 281, 43, 10)
      for (let k = 0; k < 8; k++)
        d.oval(k % 3 ? '#c8321f' : '#3f8a4b', x + (r() - 0.5) * 66, 281 + (r() - 0.5) * 11, 5, 3)
    }
  },
  // Westbank: marble, a long counter and a rate nobody believes.
  (d, g) => {
    d.room('#d8d2c4', '#a49a88', '#7c7668')
    for (let i = 0; i < 6; i++) {
      const x = 108 + i * 154
      d.rect('#efeadd', x, 62, 34, 252)
      d.rect('#c6bea9', x + 25, 62, 9, 252)
      d.rect('#f7f3e8', x - 6, 62, 46, 11)
    }
    d.rect('#323949', 330, 92, 364, 86)
    g.fillStyle = '#f0b955'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '64px Anton'
    g.fillText('0.01%', 512, 138)
    d.counter('#f3efe4', '#4b5468', 284)
    for (let i = 0; i < 5; i++) {
      const x = 140 + i * 178
      d.rect('#1b2029', x, 232, 62, 42)
      d.rect('#77b7d8', x + 4, 236, 54, 34)
      d.rect('#1b2029', x + 27, 274, 8, 7)
      d.rect('#dff3f866', x - 30, 206, 4, 72)
    }
    d.plant(60, 322, 116)
    d.plant(964, 322, 116)
  },
  // Pier 9: clothes for people who own a boat.
  (d, g, r) => {
    d.room('#e6eef0', '#c0a67f', '#5b7078')
    d.rect('#3f2b20', 118, 108, 330, 5)
    d.rect('#3f2b20', 590, 108, 316, 5)
    for (const from of [126, 598])
      for (let i = 0; i < 11; i++) {
        const c = d.pick(['#1f4a72', '#e9e3d2', '#d8492f', '#e8b629', '#4a8a86', '#24272e'])
        d.shape(
          c,
          from + i * 28,
          122,
          from + 13 + i * 28,
          113,
          from + 27 + i * 28,
          122,
          from + 28 + i * 28,
          214,
          from + i * 28,
          214
        )
        d.line('#00000040', 2, from + 14 + i * 28, 124, from + 14 + i * 28, 212)
      }
    d.oval('#e8502f', 482, 218, 19, 116, 0.05)
    d.oval('#f7e6b0', 548, 218, 19, 118, -0.05)
    d.line('#ffffffb0', 5, 480, 112, 484, 326)
    d.line('#2f7e84', 5, 550, 110, 546, 328)
    for (let i = 0; i < 6; i++) {
      const x = 92 + i * 168,
        c = ['#1f4a72', '#d8492f', '#e8b629', '#3f7350', '#7a3f6f', '#e58aa0'][i]
      d.oval('#00000055', x, 402, 42, 8)
      d.oval('#e8d6c2', x, 192, 14, 18)
      d.rect('#e8d6c2', x - 5, 206, 10, 14)
      d.shape(i % 2 ? '#f4f1e6' : c, x - 32, 224, x + 32, 224, x + 24, 306, x - 24, 306)
      if (i % 2) for (let k = 0; k < 5; k++) d.rect(c, x - 28 + k, 234 + k * 15, 56 - k * 2, 7)
      d.shape(
        i % 2 ? '#39424c' : '#e9e3d2',
        x - 24,
        306,
        x + 24,
        306,
        x + 21,
        398,
        x + 4,
        398,
        x,
        326,
        x - 4,
        398,
        x - 21,
        398
      )
    }
    for (let i = 0; i < 12; i++) d.oval('#ffffff', 100 + r() * 824, 72 + r() * 20, 3)
  },
]
export function shopWindows() {
  const map = canvas(2048, 2048, g => {
    painters.forEach((paint, shop) => {
      const r = random(898 + shop * 37)
      g.save()
      g.translate((shop % 2) * 1024, Math.floor(shop / 2) * 256)
      g.beginPath()
      g.rect(0, 0, 1024, 256)
      g.clip()
      // The painters work in true proportions; a window is wider than its cell.
      g.scale(1, 256 / TALL)
      paint(tools(g, r), g, r)
      // The glass: a little of the sky, and slanting reflections.
      const sky = g.createLinearGradient(0, 0, 0, TALL)
      sky.addColorStop(0, '#a9cde03d')
      sky.addColorStop(0.5, '#1a375426')
      sky.addColorStop(1, '#0d1d303d')
      g.fillStyle = sky
      g.fillRect(0, 0, WIDE, TALL)
      g.fillStyle = '#d5f1ff1c'
      for (const x of [118, 470, 700]) {
        g.beginPath()
        for (const [u, v] of [
          [0, 0],
          [74, 0],
          [-104, TALL],
          [-178, TALL],
        ])
          g.lineTo(x + u + r() * 40, v)
        g.fill()
      }
      g.restore()
    })
  })
  return material({
    map,
    vertexColors: true,
    metalness: 0.2,
    roughness: 0.21,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
  })
}
