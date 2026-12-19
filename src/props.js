import { T, Batch, Pool, PI, half, quat, planeGeo, horiz, cylG } from './kit.js'
import { V, Q, TAU, R } from './sim.js'
import { signUV } from './surfaces.js'
import { signal } from './map.js'
import { showroomCar } from './fleet.js'
import { leaves } from './plants.js'
const steel = 0x46525b,
  black = 0x171d24,
  grey = 0x84919a,
  dark = 0x354354,
  white = 0xfafff7,
  red = 0xe4291d,
  orange = 0xff6a00,
  yellow = 0xffb20c,
  blue = 0x1265b8,
  oak = 0xb47c4c,
  green = 0x006952
// Local bounds, mass and council replacement cost.
const spec = {
  bin: [0.69, 1.08, 0.64, 28, 150],
  post: [0.63, 1.37, 0.57, 56, 460],
  lamp: [0.23, 7.2, 0.23, 105, 940],
  signal: [0.28, 6, 0.28, 165, 1550],
  bench: [2.17, 0.92, 0.78, 48, 325],
  hydrant: [0.41, 0.84, 0.41, 55, 880],
  meter: [0.22, 1.41, 0.22, 29, 405],
  speed: [0.14, 2.85, 0.14, 26, 280],
  shelter: [3.94, 2.66, 1.58, 195, 2260],
  table: [1.67, 1.28, 1.33, 30, 380],
  dining: [2.41, 1.03, 1.15, 41, 310],
  counter: [3.58, 1.22, 1.14, 122, 740],
  fruit: [2.54, 1.21, 1.31, 55, 250],
  stall: [3.06, 2.55, 1.91, 94, 550],
  board: [1.23, 2.14, 0.32, 68, 775],
  barrier: [2.43, 0.88, 0.56, 89, 320],
  paint: [0.69, 0.99, 0.69, 31, 460],
  pump: [1.04, 1.95, 0.81, 115, 2350],
  glass: [1, 3.8, 0.12, 21, 840],
  shelf: [3.21, 1.84, 0.77, 91, 520],
  fence: [4.87, 1.43, 0.14, 42, 235],
  scaffold: [5.93, 6.1, 1.91, 180, 1800],
  bush: [1.71, 1.08, 1.41, 26, 85],
  display: [1.94, 1.35, 4.52, 1290, 4300],
  palm: [0.29, 6.75, 0.29, 230, 550],
  tree: [0.42, 3.93, 0.42, 285, 730],
  crate: [0.62, 0.36, 0.42, 9, 60],
  cart: [0.82, 0.95, 1.62, 46, 180],
  drum: [1.04, 1.72, 1.72, 150, 420],
}
// Share of the value lost when a hit knocks the object loose. A trolley or a
// cable drum that rolls away is dented, not destroyed.
const breakShare = { cart: 0.35, drum: 0.2, barrier: 0.5, bench: 0.6, bin: 0.8 }
// A firm knock below the break threshold dents these.
const dentable = new Set(['signal', 'lamp', 'board', 'shelter', 'pump', 'display', 'scaffold', 'post', 'meter'])
export const propLabels = {
  bin: 'Litter bin',
  post: 'Post box',
  lamp: 'Street lamp',
  signal: 'Traffic light',
  bench: 'Bench',
  hydrant: 'Fire hydrant',
  meter: 'Parking meter',
  speed: 'Speed sign',
  shelter: 'Bus shelter',
  table: 'Café table',
  dining: 'Restaurant table',
  counter: 'Shop counter',
  fruit: 'Fruit stand',
  stall: 'Market stall',
  board: 'Advertising board',
  barrier: 'Roadworks barrier',
  paint: 'Paint drum',
  pump: 'Fuel pump',
  glass: 'Shop window',
  shelf: 'Shop shelf',
  fence: 'Site fence',
  scaffold: 'Scaffolding',
  bush: 'Hedge',
  display: 'Showroom car',
  palm: 'Palm tree',
  tree: 'Street tree',
  crate: 'Crate of oranges',
  cart: 'Market trolley',
  drum: 'Cable drum',
}
function propMesh(type, stage, count) {
  const b = new Batch(),
    s = new Batch(),
    g = new Batch(),
    m = new Batch(),
    l = new Batch(),
    A = stage.art
  const poles = (xs, h, z = 0, c = dark, r = 0.046) => {
    for (let x of xs) b.tube(c, x, h / 2, z, r, h)
  }
  const pole = (h, r = 0.074) => {
    b.tube(dark, 0, h * 0.5, 0, r, h)
    b.tube(black, 0, 0.24, 0, r * 1.6, 0.48)
    b.tube(grey, 0, 0.044, 0, r * 2.08, 0.088)
  }
  switch (type) {
    case 'lamp':
      pole(7, 0.09)
      b.bar(dark, new V(0, 6.81, 0), new V(0, 7.77, 2.24), 0.076)
      b.bar(dark, new V(0, 6.17, 0), new V(0, 7.51, 1.67), 0.038)
      b.box(dark, 0, 7.78, 2.59, 0.48, 0.166, 1.16)
      l.box(0xffecc8, 0, 7.68, 2.58, 0.38, 0.066, 0.96)
      b.box(0xcf4625, 0.511, 4.86, 0, 0.914, 2.44, 0.031)
      s.plane(white, 0.51, 4.86, 0.023, 2.37, 0.89, quat(0, 0, half), signUV(17))
      break
    case 'signal':
      pole(6.48, 0.107)
      b.bar(dark, new V(0, 5.97, 0), new V(-7.93, 5.97, 0), 0.087)
      b.bar(dark, new V(0, 6.44, 0), new V(-6, 5.96, 0), 0.036)
      for (let x of [-3, -7.21]) {
        b.box(black, x, 5.95, 0, 0.57, 1.433, 0.34)
        b.box(yellow, x, 5.95, 0.145, 0.506, 1.364, 0.16)
        for (let i = 0; i < 3; i++) {
          b.tube(0x161b1f, x, 6.37 - i * 0.42, 0.254, 0.185, 0.089, quat(half), 12)
          b.box(black, x, 6.538 - i * 0.42, 0.346, 0.34, 0.044, 0.243)
        }
      }
      b.box(yellow, 0, 2.51, 0.19, 0.38, 0.55, 0.219)
      b.box(black, 0, 2.51, 0.312, 0.312, 0.483, 0.06)
      break
    case 'bin':
      b.tube(green, 0, 0.49, 0, 0.346, 0.98)
      b.tube(black, 0, 1.005, 0, 0.363, 0.079)
      b.tube(green, 0, 1.12, 0, 0.32, 0.067)
      b.box(green, 0, 1.055, 0, 0.61, 0.094, 0.1)
      for (let j = 0; j < 10; j++)
        b.tube(
          0x1b8975,
          Math.cos(j * 0.628) * 0.331,
          0.49,
          Math.sin(j * 0.628) * 0.331,
          0.014,
          0.85,
          undefined,
          5
        )
      break
    case 'post':
      b.tube(red, 0, 0.65, 0, 0.321, 1.28, undefined, 16)
      b.tube(black, 0, 0.14, 0, 0.332, 0.28)
      b.tube(red, 0, 1.29, 0, 0.374, 0.134, undefined, 16)
      b.tube(red, 0, 1.39, 0, 0.282, 0.088)
      b.box(black, 0, 1, 0.32, 0.356, 0.072, 0.036)
      b.box(white, 0, 0.69, 0.32, 0.217, 0.34, 0.025)
      b.box(red, 0, 0.69, 0.337, 0.137, 0.026, 0.014)
      break
    case 'hydrant':
      b.tube(red, 0, 0.389, 0, 0.174, 0.777)
      b.tube(red, 0, 0.074, 0, 0.232, 0.122)
      b.tube(red, 0, 0.672, 0, 0.217, 0.08)
      b.ball(red, 0, 0.73, 0, 0.193, 0.14, 0.193)
      b.tube(grey, 0, 0.892, 0, 0.068, 0.093, undefined, 6)
      b.tube(red, 0, 0.5, 0, 0.117, 0.592, quat(0, 0, half))
      b.tube(grey, 0, 0.5, 0, 0.072, 0.644, quat(0, 0, half), 6)
      break
    case 'meter':
      pole(1.13, 0.052)
      b.box(dark, 0, 1.26, 0, 0.29, 0.45, 0.216)
      b.box(0x92c0be, 0, 1.33, 0.115, 0.214, 0.114, 0.019)
      b.box(black, 0, 1.171, 0.116, 0.14, 0.031, 0.027)
      b.tube(blue, 0, 1.47, 0, 0.135, 0.222, quat(half))
      break
    case 'speed':
      pole(2.42, 0.042)
      b.tube(red, 0, 2.53, 0, 0.41, 0.068, quat(half), 20)
      b.tube(white, 0, 2.53, 0.042, 0.342, 0.022, quat(half), 20)
      s.plane(white, 0, 2.53, 0.057, 0.509, 0.336, 0, signUV(29))
      break
    case 'bench':
      for (let x of [-0.821, 0.821]) {
        b.box(black, x, 0.225, 0, 0.116, 0.45, 0.62)
        b.box(dark, x, 0.61, -0.275, 0.091, 0.65, 0.1, quat(-0.117))
      }
      for (let i = 0; i < 4; i++) b.box(oak, 0, 0.461, i * 0.172 - 0.259, 2.26, 0.072, 0.145)
      for (let i = 0; i < 3; i++) b.box(oak, 0, 0.61 + 0.143 * i, -0.268 - 0.014 * i, 2.26, 0.116, 0.061)
      break
    case 'shelter':
      poles([-1.9, 1.9], 2.45, -0.66)
      b.box(dark, 0, 2.51, 0, 4.32, 0.194, 1.88)
      b.box(0x00849d, 0, 2.61, 0, 4.41, 0.124, 1.93)
      g.box(0x91c3cd, 0, 1.36, -0.68, 3.82, 2.15, 0.048)
      b.box(oak, -0.32, 0.55, -0.23, 2.61, 0.12, 0.43)
      poles([-1.45, 0.75], 0.497, -0.244)
      b.box(white, 1.88, 1.3, 0, 0.089, 2.24, 1.49)
      s.plane(white, 0, 2.41, 0.99, 3.76, 0.37, 0, signUV(19))
      for (let a of [-1, 1]) s.plane(white, 1.88 + a * 0.05, 1.33, 0, 1.4, 2.09, a * half, signUV(12))
      break
    case 'counter':
      b.box(black, 0, 0.13, 0, 3.38, 0.26, 0.88)
      b.box(0x99553c, 0, 0.594, 0, 3.51, 0.91, 1.02)
      b.box(0xf8e2c6, 0, 1.063, 0, 3.63, 0.105, 1.12)
      for (let j = -10; j <= 10; j++) b.box(0xca8854, j * 0.166, 0.593, 0.53, 0.129, 0.842, 0.052)
      l.box(0xffc073, 0, 0.902, 0.559, 3.47, 0.026, 0.018)
      // Countertop till, second customer display and a small card reader.
      b.box(black, -1.03, 1.163, -0.017, 0.54, 0.096, 0.413)
      b.box(steel, -1.03, 1.315, -0.057, 0.069, 0.29, 0.12)
      b.box(black, -1.03, 1.45, -0.03, 0.557, 0.343, 0.066, quat(-0.14))
      l.box(0x88e6bd, -1.03, 1.45, 0.009, 0.484, 0.284, 0.026, quat(-0.14))
      b.box(black, -0.52, 1.18, 0.343, 0.128, 0.077, 0.189, quat(0.42))
      l.box(0xa6d7f0, -0.52, 1.222, 0.358, 0.103, 0.015, 0.11, quat(0.42))
      for (let k = 0; k < 3; k++) {
        b.box(0x262b30, 0.91, 1.136 + 0.18 * k, 0.024, 1.443, 0.041, 0.72)
        for (let j = 0; j < 6; j++) {
          b.box(
            [0xe99b26, 0x297380, 0xcc442f][(j + k) % 3],
            0.333 + j * 0.224,
            1.218 + 0.18 * k,
            0.055,
            0.192,
            0.117,
            0.472
          )
          b.box(ivory, 0.333 + j * 0.224, 1.222 + 0.18 * k, 0.294, 0.13, 0.048, 0.01)
        }
      }
      g.box(0xbde9ef, 0.914, 1.389, 0.378, 1.467, 0.566, 0.023)
      break
    case 'dining':
      b.box(0xaa613a, 0, 0.754, 0, 1.332, 0.079, 1.092)
      b.box(black, 0, 0.363, 0, 0.164, 0.728, 0.162)
      b.box(black, 0, 0.03, 0, 0.674, 0.06, 0.648)
      for (let a of [-1, 1]) {
        b.box(0x195257, a * 0.95, 0.449, 0, 0.543, 0.094, 0.556)
        b.box(0x216d72, a * 1.188, 0.725, 0, 0.087, 0.58, 0.567, quat(0, 0, -0.096 * a))
        for (let z of [-0.202, 0.202]) b.box(0x302a2b, a * 0.959, 0.205, z, 0.397, 0.418, 0.041)
        b.tube(ivory, a * 0.379, 0.812, 0.062, 0.183, 0.027, undefined, 12)
        b.tube(white, a * 0.379, 0.89, 0.062, 0.096, 0.132)
        b.tube(0x673218, a * 0.379, 0.957, 0.062, 0.079, 0.006)
        b.tube(white, a * 0.379, 0.814, -0.322, 0.051, 0.041)
      }
      b.box(0xffc860, 0, 0.937, -0.17, 0.039, 0.278, 0.175)
      break
    case 'table':
      b.tube(oak, 0, 0.77, 0, 0.686, 0.078, undefined, 12)
      b.tube(black, 0, 0.375, 0, 0.077, 0.75)
      b.tube(black, 0, 0.04, 0, 0.325, 0.075)
      b.tube(white, 0, 1.47, 0, 0.034, 1.45)
      for (let j = 0; j < 12; j++) {
        let p = a => [1.32 * Math.cos((a * TAU) / 12), 2.046, 1.32 * Math.sin((a * TAU) / 12)]
        const u = p(j),
          v = p(j + 1),
          c = j % 2 ? 0xffead3 : 0xf44721
        b.quad(c, u, [0, 2.45, 0], [0, 2.45, 0], v)
        b.quad(c, v, [v[0], 1.916, v[2]], [u[0], 1.916, u[2]], u)
      }
      for (let a of [-1, 1]) {
        b.tube(red, a * 0.92, 0.443, 0, 0.292, 0.057)
        b.box(red, a * 1.15, 0.764, 0, 0.071, 0.417, 0.542)
        for (let z of [-0.174, 0.174]) b.tube(black, a * 0.92, 0.21, z, 0.028, 0.42)
        b.tube(white, a * 0.42, 0.91, 0.08, 0.063, 0.193)
      }
      break
    case 'fruit':
    case 'stall':
    case 'shelf': {
      let wide = type === 'shelf'
      b.box(oak, 0, 0.44, 0, wide ? 3.11 : 2.55, 0.86, wide ? 0.72 : 1.32)
      for (let i = 0; i < (wide ? 3 : 1); i++) {
        b.box(0x764629, 0, 0.87 + i * 0.4, 0, wide ? 3.13 : 2.61, 0.085, wide ? 0.78 : 1.4)
        for (let j = -5; j <= 5; j++)
          for (let k = -1; k <= 1; k++) {
            let c = [0xff9613, 0xe33416, 0x68a929, 0xfbc539][Math.floor((j + 5) / 3)]
            if (wide) {
              // Rows of cartons, tins and bottles, complete with shelf-edge prices.
              const u = j * 0.253,
                v = k * 0.21,
                base = 0.919 + i * 0.4
              const height = 0.187 + (((j + 5) * 3 + i * 8) % 5) * 0.023
              if (i === 1) {
                b.tube(
                  [0x369577, 0xc96a25, 0x204771][(j + 6) % 3],
                  u,
                  base + 0.102,
                  v,
                  0.087,
                  0.194,
                  undefined,
                  7
                )
                b.tube(0xebeac3, u, base + 0.23, v, 0.044, 0.059, undefined, 7)
                b.tube(c, u, base + 0.27, v, 0.047, 0.029, undefined, 7)
              } else
                b.box(
                  i === 2 ? [0xde5222, 0xf6b64f, 0x348e9f][(j + 6) % 3] : c,
                  u,
                  base + height * 0.5,
                  v,
                  0.207,
                  height,
                  0.165
                )
              if (k) {
                b.plane(ivory, u, base + 0.087, v + k * 0.086, 0.139, 0.069, k > 0 ? 0 : PI)
                b.plane(
                  i === 1 ? 0x12665c : 0xb9291d,
                  u,
                  base + 0.09,
                  v + k * 0.089,
                  0.093,
                  0.027,
                  k > 0 ? 0 : PI
                )
                if (j % 3 === 0) {
                  b.plane(ivory, u, base - 0.052, k * 0.395, 0.22, 0.07, k > 0 ? 0 : PI)
                  b.plane(black, u, base - 0.05, k * 0.397, 0.113, 0.016, k > 0 ? 0 : PI)
                }
              }
            } else b.ball(c, j * 0.208, 1.01, k * 0.317, 0.132, 0.132, 0.131, undefined, 5)
          }
      }
      if (wide) {
        b.box(0x4f3026, 0, 0.137, 0, 3.126, 0.223, 0.741)
        for (let a of [-1, 1]) {
          b.box(0x774224, a * 1.516, 1.223, 0, 0.1, 1.311, 0.78)
          s.plane(white, 0, 0.484, a * 0.369, 1.84, 0.337, a > 0 ? 0 : PI, signUV(4))
        }
      }
      if (type === 'stall') {
        for (let z of [-0.71, 0.71]) poles([-1.27, 1.27], 2.41, z, oak)
        for (let i = -5; i <= 5; i++)
          b.box(i % 2 ? 0x167858 : ivory, i * 0.275, 2.49, 0, 0.276, 0.157, 2.22, quat(0.11))
        s.plane(white, 0, 2.25, 1.15, 2.74, 0.44, 0, signUV(4))
      }
      break
    }
    case 'board':
      pole(0.85, 0.082)
      b.box(dark, 0, 1.31, 0, 1.28, 1.73, 0.19)
      for (let a of [-1, 1]) s.plane(white, 0, 1.31, a * 0.101, 1.17, 1.62, a === 1 ? 0 : PI, signUV(12))
      break
    case 'paint':
      b.tube(blue, 0, 0.49, 0, 0.345, 0.971, undefined, 16)
      for (let i of [0.05, 0.34, 0.69, 0.915]) b.tube(0xdb92d7, 0, i, 0, 0.36, 0.044, undefined, 16)
      b.tube(0xff22c7, 0, 0.988, 0, 0.336, 0.021)
      break
    case 'pump':
      b.box(red, 0, 0.55, 0, 0.86, 1.1, 0.65)
      b.box(white, 0, 1.49, 0, 1.02, 0.92, 0.79)
      for (let a of [-1, 1]) {
        b.box(black, 0, 1.57, 0.41 * a, 0.76, 0.32, 0.06)
        b.box(0x82c4a4, 0, 1.57, 0.45 * a, 0.58, 0.21, 0.03)
        b.box(black, a * 0.548, 1.06, 0, 0.066, 0.82, 0.16)
      }
      break
    case 'glass':
      g.box(0x5698b2, 0, 1.9, 0, 1, 3.75, 0.043)
      b.box(grey, 0, 0.094, 0, 1, 0.11, 0.08)
      b.box(steel, 0.492, 1.95, 0, 0.019, 3.88, 0.08)
      b.box(0xcbc8a9, 0, 1.2, 0, 1, 0.056, 0.054)
      break
    case 'barrier':
      b.box(orange, 0, 0.34, 0, 2.36, 0.68, 0.432)
      b.box(white, 0, 0.52, 0, 2.37, 0.18, 0.445)
      for (let a of [-1, 1]) b.box(black, a * 0.88, 0.09, 0, 0.33, 0.18, 0.62)
      break
    case 'fence':
      for (let i = -8; i <= 8; i++) b.box(grey, i * 0.293, 0.71, 0, 0.058, 1.42, 0.077)
      for (let y of [0.23, 1.19]) b.box(dark, 0, y, 0, 4.83, 0.083, 0.11)
      break
    case 'scaffold':
      for (let a of [-1, 1]) {
        poles([-2.81, 2.81], 6, a * 0.85, grey)
        b.bar(grey, new V(-2.81, 0.1, a * 0.85), new V(2.81, 5.86, a * 0.85), 0.044)
        b.bar(grey, new V(2.81, 0.1, a * 0.85), new V(-2.81, 5.86, a * 0.85), 0.044)
      }
      for (let h of [2.83, 5.69]) b.box(oak, 0, h, 0, 5.84, 0.123, 1.87)
      break
    case 'bush': {
      const greenery = new Batch()
      for (let i = 0; i < 34; i++) {
        const angle = i * 2.399,
          k = i / 34,
          ring = 0.81 * Math.sqrt(k)
        const x = Math.cos(angle) * ring,
          z = 0.69 * Math.sin(angle) * ring,
          y = 1 - k * 0.56
        greenery.plane(0xd0e7bb, x, y, z, 0.95, 0.94, quat(-0.63, angle, 0.14))
        if (i % 3 === 0) b.ball(i % 2 ? 0xffdda7 : 0xff9f61, x, y + 0.17, z, 0.058, 0.055, 0.07, undefined, 5)
      }
      const green = new T.MeshStandardMaterial({
        map: leaves(),
        side: T.DoubleSide,
        roughness: 0.95,
        vertexColors: true,
        alphaTest: 0.47,
      })
      return [
        new Pool(stage.scene, greenery.geo(), green, count),
        new Pool(stage.scene, b.geo(), A.matte, count, false),
      ]
    }
    case 'display':
      return showroomCar(stage)
    case 'crate': {
      b.box(0xb98552, 0, 0.03, 0, 0.62, 0.06, 0.42)
      for (const a of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          b.box(0xc99a63, a * 0.3, 0.07 + k * 0.105, 0, 0.022, 0.075, 0.42)
          b.box(0xc99a63, 0, 0.07 + k * 0.105, a * 0.2, 0.62, 0.075, 0.022)
        }
        b.box(0x8a5c34, a * 0.29, 0.18, a * 0.19, 0.04, 0.36, 0.04)
        b.box(0x8a5c34, -a * 0.29, 0.18, a * 0.19, 0.04, 0.36, 0.04)
      }
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 3; k++)
          b.ball(j % 3 ? 0xff9613 : 0xf57d0a, -0.22 + j * 0.147, 0.33, -0.13 + k * 0.13, 0.074, 0.07, 0.074, undefined, 6)
      s.plane(white, 0, 0.2, 0.213, 0.4, 0.13, 0, signUV(4))
      break
    }
    case 'cart':
      // A flatbed market trolley, deck at knee height, push bar at the back.
      b.box(0x2f6f8f, 0, 0.42, 0, 0.8, 0.06, 1.5)
      b.box(0x7c4f2c, 0, 0.46, 0, 0.74, 0.03, 1.42)
      for (const a of [-1, 1]) {
        b.box(0x2a2f36, a * 0.37, 0.33, 0, 0.04, 0.14, 1.4)
        for (const c of [-1, 1]) {
          b.tube(black, a * 0.3, 0.16, c * 0.55, 0.16, 0.08, quat(0, 0, half), 12)
          b.tube(grey, a * 0.3, 0.16, c * 0.55, 0.06, 0.1, quat(0, 0, half), 8)
          b.box(dark, a * 0.3, 0.28, c * 0.55, 0.05, 0.2, 0.06)
        }
        b.bar(dark, new V(a * 0.36, 0.45, 0.72), new V(a * 0.36, 0.95, 0.8), 0.022)
      }
      b.bar(dark, new V(-0.36, 0.95, 0.8), new V(0.36, 0.95, 0.8), 0.024)
      b.box(0xffb20c, 0, 0.49, -0.74, 0.8, 0.08, 0.03)
      break
    case 'drum':
      // A wooden cable drum, axle across the lane, loose end of black cable.
      for (const a of [-1, 1]) {
        b.tube(0xa8743f, a * 0.46, 0.86, 0, 0.86, 0.08, quat(0, 0, half), 22)
        b.tube(0x6b4424, a * 0.505, 0.86, 0, 0.12, 0.02, quat(0, 0, half), 10)
      }
      b.tube(0x1b1d22, 0, 0.86, 0, 0.62, 0.86, quat(0, 0, half), 22)
      b.tube(0xd9b071, 0, 0.86, 0, 0.3, 0.9, quat(0, 0, half), 12)
      b.bar(0x1b1d22, new V(0.1, 1.46, 0.2), new V(0.25, 0.12, 0.9), 0.04)
      s.plane(white, 0.52, 0.86, 0, 0.9, 0.5, quat(0, half, 0), signUV(17))
      break
  }
  const pools = []
  for (let [batch, mat] of [
    [b, A.matte],
    [g, A.tint],
    [s, A.signs],
    [l, A.light],
    [m, A.metal],
  ]) {
    if (batch.i.length) pools.push(new Pool(stage.scene, batch.geo(), mat, count, batch === b, batch !== l))
  }
  return pools
}
const ivory = 0xfff3db
export class Props {
  constructor(stage, sim, city, fx) {
    this.stage = stage
    this.city = city
    this.fx = fx
    this.sim = sim
    this.active = new Set()
    this.pools = {}
    for (let type in spec)
      if (!['palm', 'tree'].includes(type))
        this.pools[type] = propMesh(type, stage, type === 'glass' ? 460 : 240)
    this.lights = new Pool(stage.scene, cylG(12), stage.art.light, 500, false, false)
    this.glows = new Pool(stage.scene, planeGeo, stage.art.flare, 460, false, false)
    this.shadows = new Pool(stage.scene, planeGeo, stage.art.shadow, 820, false, false)
    this.roadSigns = new Pool(
      stage.scene,
      new Batch().plane(white, 0, 0, 0, 4.63, 1.35, 0, signUV(20)).geo(),
      stage.art.signs,
      40,
      false
    )
    this.last = new V(1000, 0, 1000)
    this.cool = 0
    // Identity, value and label for the ledger, fixed when the city is built.
    // A replay sets this.view: { t, at: Map(index -> { p, q }) }.
    this.view = null
    city.props.forEach((it, index) => (it.index = index))
    for (const it of city.props) {
      it.kind = 'prop'
      it.value = spec[it.type][4]
      it.label = propLabels[it.type]
      it.home = { x: it.x, y: it.y, z: it.z, q: it.q.clone(), tilted: !!it.tilted }
    }
  }
  // Put an object back as it was when the city was built.
  restore(it) {
    this.drop(it)
    const h = it.home
    if (h) {
      it.x = h.x
      it.y = h.y
      it.z = h.z
      it.q = h.q.clone()
    }
    it.broken = it.dented = it.cause = it.moving = it.loose = false
    it.tilted = !!it.home?.tilted
    it.chain = it.dye = it.replay = null
    it.expire = it.rustleUntil = 0
    it.goneAt = undefined
  }
  // Wheels resist sideways motion, so a trolley follows its own heading.
  step(h) {
    for (const it of this.active) {
      const b = it.body
      if (!b || b.isSleeping()) continue
      if (!it.loose && !it.broken) {
        const p = b.translation(),
          [, ph] = spec[it.type]
        const up = new V(0, ph / 2, 0).applyQuaternion(it.q)
        if (Math.hypot(p.x - it.x - up.x, p.y - it.y - up.y, p.z - it.z - up.z) > 0.03) it.loose = true
      }
      if (it.type !== 'cart') continue
      const q = b.rotation(),
        v = b.linvel()
      if (new V(0, 1, 0).applyQuaternion(q).y < 0.7) continue
      const side = new V(1, 0, 0).applyQuaternion(q)
      const lateral = v.x * side.x + v.y * side.y + v.z * side.z
      const k = Math.min(1, 7 * h) * spec.cart[3]
      b.applyImpulse({ x: -side.x * lateral * k, y: -side.y * lateral * k, z: -side.z * lateral * k }, true)
    }
  }
  activate(it) {
    const [w, h, d, mass] = spec[it.type]
    const up = new V(0, h / 2, 0).applyQuaternion(it.q)
    const body = this.sim.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(it.x + up.x, it.y + up.y, it.z + up.z)
        .setRotation(it.q)
        .setSleeping(true)
        .setAngularDamping(it.type === 'drum' ? 0.05 : 0.67)
        .setLinearDamping(it.type === 'cart' ? 0.07 : it.type === 'drum' ? 0.03 : 0)
        .setCcdEnabled(it.type === 'cart' || it.type === 'drum')
    )
    it.body = body
    it.kind = 'prop'
    it.hit = (o, j, pt, n) => this.hit(it, o, j, pt, n)
    if (it.type === 'cart') {
      // Deck, frame and four castors. The castors barely resist rolling.
      this.sim.add(
        R.ColliderDesc.cuboid(0.4, 0.05, 0.75).setTranslation(0, -0.04, 0).setMass(38).setFriction(0.6),
        it,
        body
      )
      for (const a of [-1, 1])
        for (const c of [-1, 1])
          this.sim.add(
            R.ColliderDesc.ball(0.16)
              .setTranslation(a * 0.3, 0.16 - h / 2, c * 0.55)
              .setMass(2)
              .setFriction(0.012)
              .setFrictionCombineRule(R.CoefficientCombineRule.Min)
              .setRestitution(0.1),
            it,
            body
          )
    } else if (it.type === 'drum') {
      this.sim.add(
        R.ColliderDesc.cylinder(w / 2, h / 2)
          .setRotation(quat(0, 0, half))
          .setMass(mass)
          .setFriction(0.8)
          .setRestitution(0.12),
        it,
        body
      )
    } else
      this.sim.add(
        R.ColliderDesc.cuboid(w * (it.span || 1) * 0.5, h * 0.5, d * 0.5)
          .setMass(mass)
          // Foliage catches the cartoon cast softly, but gives way to a car.
          .setCollisionGroups(it.type === 'bush' ? 0x0001fffd : 0xffffffff)
          .setFriction(0.65)
          .setRestitution(0.16),
        it,
        body
      )
    this.active.add(it)
    this.onActivate?.(it)
  }
  drop(it) {
    if (it.body && it.loose && !it.broken) {
      const [, h] = spec[it.type]
      const rot = new Q().copy(it.body.rotation())
      const p = new V(0, -h / 2, 0).applyQuaternion(rot).add(it.body.translation())
      it.x = p.x
      it.y = p.y
      it.z = p.z
      it.q = rot
      it.loose = false
      it.tilted = Math.abs(new V(0, 1, 0).applyQuaternion(rot).y) < 0.999
    }
    if (it.body) this.sim.remove(it.body)
    if (it.broken && it.body) it.goneAt = this.sim.time
    it.body = null
    it.moving = false
    this.active.delete(it)
    this.onDrop?.(it)
  }
  hit(it, o, j, pt) {
    // Only a moving actor can knock a standing prop loose. Its own floor or
    // shopfront support may return a larger reaction than the original hit.
    if (!it.body || it.broken || !o || (o.kind === 'prop' && !o.broken && !o.moving)) return
    // Loose fruit bounces off things. It does not knock them down.
    if (o.kind === 'debris' && o.type === 'fruit') return
    const [, h, , mass, cost] = spec[it.type]
    const threshold = Math.max(28, mass * 0.37)
    if (j < threshold) {
      // A firm knock dents street furniture without bringing it down.
      if (j > threshold * 0.45 && dentable.has(it.type) && !it.dented && o.kind !== 'debris') {
        it.dented = true
        it.rustleUntil = this.sim.time + 0.8
        this.onDamage?.(it, o, 'dent', pt, 0.1875)
      }
      return
    }
    it.broken = true
    const rolling = it.type === 'cart' || it.type === 'drum'
    it.expire = this.sim.time + (rolling ? 70 : 19 + Math.random() * 12)
    it.cause = !!o?.cause
    this.onDamage?.(it, o, 'break', pt, breakShare[it.type] ?? 1)
    const p = new V(it.x, it.y + 0.72, it.z),
      fx = this.fx
    const dir = new V().copy(it.body.linvel())
    if (h > 2.42) it.body.applyTorqueImpulse(new V(dir.z, 0, -dir.x).multiplyScalar(mass * 0.53), true)
    this.onBreak?.(it, cost, pt)
    fx.burst(pt, 'sparks', Math.min(32, Math.ceil(j / 32)), 5)
    switch (it.type) {
      case 'hydrant':
        fx.stream(p.clone().setY(0.19))
        break
      case 'counter':
        fx.burst(p, 'fleck', 75, 7)
        fx.scatter(p, 'coin', 17, 5)
        if (it.shop === 13) fx.scatter(p, 'pizza', 6, 6)
        break
      case 'dining':
        fx.burst(p, 'glass', 17, 3.5, 0xffedde)
        break
      case 'post':
        fx.burst(p, 'fleck', 215, 9)
        break
      case 'meter':
        fx.scatter(p, 'coin', 23, 6)
        break
      case 'fruit':
      case 'stall':
      case 'shelf':
        fx.scatter(p, 'fruit', 30, 6, undefined, undefined, undefined, it)
        break
      case 'crate':
        fx.scatter(p.clone().setY(it.y + 0.3), 'fruit', 9, 2.6, 0xff9613, undefined, undefined, it)
        fx.burst(p, 'fleck', 14, 4, 0xc99a63)
        break
      case 'glass':
      case 'shelter':
        fx.burst(pt, 'glass', 90, 7)
        if (it.type === 'glass') this.drop(it)
        break
      case 'paint': {
        const c = [0xff18b0, 0x10eecc, 0xffed00][(Math.random() * 3) | 0]
        fx.burst(p, 'fleck', 74, 9, c)
        fx.paint(p, c)
        for (let obj of this.active) if (Math.hypot(obj.x - it.x, obj.z - it.z) < 5.4) obj.dye = c
        this.onPaint?.(p, c)
        break
      }
      case 'scaffold':
      case 'fence':
        for (let i = 0; i < 6; i++) fx.scatter(pt, 'panel', 1, 5, grey, [0.11, 4.6, 0.12], dir, it.cause)
        this.drop(it)
        break
      case 'pump':
        fx.burst(p, 'smoke', 33, 6, 0x393a40)
        fx.burst(p, 'sparks', 60, 10)
        break
    }
  }
  update(pos, dt) {
    const view = this.view
    this.cool -= dt
    if (!view && (this.last.distanceToSquared(pos) > 9 || this.cool < 0)) {
      this.cool = 0.45
      this.last.copy(pos)
      for (let it of this.active) {
        if (
          it.broken
            ? this.sim.time > it.expire || Math.hypot(it.x - pos.x, it.z - pos.z) > 130
            : Math.hypot(it.x - pos.x, it.z - pos.z) > 58
        )
          this.drop(it)
      }
      for (let block of this.city.near) {
        if (Math.hypot(block.x - pos.x, block.z - pos.z) > 127) continue
        for (let it of block.props) {
          if (!it.broken && !it.body && Math.hypot(it.x - pos.x, it.z - pos.z) < 49) this.activate(it)
        }
      }
    }
    for (const list of Object.values(this.pools)) for (const p of list) p.clear()
    const { lights, glows, shadows, roadSigns } = this
    lights.clear()
    glows.clear()
    shadows.clear()
    roadSigns.clear()
    const t = this.sim.lights()
    this.stage.lampposts.length = 0
    for (let block of this.city.near)
      for (let it of block.props) {
        let { x, z, type, q } = it,
          y = it.y
        // In a replay: the recorded pose, or the object at home before it moved.
        let pose = null,
          broken = it.broken,
          loose = it.loose && it.body
        if (view) {
          pose = view.at.get(it.index)
          if (!pose && it.goneAt !== undefined && it.goneAt <= view.t) continue
          broken = !!pose && it.broken
          loose = !!pose
          if (!pose && it.home) ({ x, y, z, q } = it.home)
        }
        const D = (x - pos.x) ** 2 + (z - pos.z) ** 2
        if (D > 25000 || (!view && it.broken && !it.body)) continue
        const [w, h, d] = spec[type]
        if (D > 8100 && h < 2.8) continue
        if (D < 2500 && !broken && !loose && !it.tilted && type !== 'glass')
          shadows.push(
            x,
            Math.max(0.134, y + 0.008),
            z,
            horiz,
            Math.max(1.43, w * 1.65),
            Math.max(1.33, d * 1.65),
            1
          )
        const scale = it.span || 1
        if (broken || loose) {
          const rot = new Q().copy(pose ? pose.q : it.body.rotation()),
            p = new V(0, -h / 2, 0).applyQuaternion(rot).add(pose ? pose.p : it.body.translation())
          if (type === 'palm' || type === 'tree') {
            if (broken) this.city.plants.add(type, p.x, p.y, p.z, rot, it.scale, 0)
          } else
            for (const pool of this.pools[type])
              pool.push(p.x, p.y, p.z, rot, scale, 1, 1, it.dye || it.color)
        } else if (type !== 'palm' && type !== 'tree') {
          let height = 1
          if (it.rustleUntil > this.sim.time) {
            const u = it.rustleUntil - this.sim.time
            height += Math.sin(u * 19) * 0.156 * u
          }
          for (const pool of this.pools[type]) pool.push(x, y, z, q, scale, height, 1, it.dye || it.color)
          if (type === 'lamp' && this.stage.dusk) {
            const light = new V(0, 7.68, 2.58).applyQuaternion(q)
            light.x += x
            light.z += z
            glows.push(light.x, light.y, light.z, this.stage.camera.quaternion, 2.2, 1.4, 1, lampGlow)
            if (D < 2000) this.stage.lampposts.push(light)
          }
          if (type === 'signal') {
            const state = signal(it.cx, it.cz, it.vertical, t),
              red = state === 'red',
              amber = state === 'amber'
            const color = red ? redLight : amber ? amberLight : greenLight
            for (let u of [-3, -7.21]) {
              let p = new V(u, 6.48 - (red ? 0 : amber ? 0.42 : 0.84), 0.315).applyQuaternion(q)
              lights.push(x + p.x, p.y, z + p.z, q.clone().multiply(quat(half)), 0.145, 0.042, 0.145, color)
              let off = new V(0, 0, 0.044).applyQuaternion(q)
              glows.push(
                x + p.x + off.x,
                p.y,
                z + p.z + off.z,
                q,
                0.86,
                0.86,
                1,
                red ? 0xfa1202 : amber ? 0xffaa01 : 0x11e950
              )
            }
            if (it.vertical && it.cx % 200 === 0 && it.cz % 200 === 0) {
              const offset = new V(-4.84, 7.56, 0).applyQuaternion(q)
              roadSigns.push(x + offset.x, 7.09, z + offset.z, q, 0.87, 0.82, 1)
            }
          }
        }
      }
    for (const list of Object.values(this.pools)) for (const p of list) p.flush()
    lights.flush()
    glows.flush()
    shadows.flush()
    roadSigns.flush()
    this.city.plants.flush()
  }
}
const redLight = new T.Color(4, 0.011, 0.002),
  greenLight = new T.Color(0.02, 4, 0.37),
  amberLight = new T.Color(4, 1.2, 0.03)

const lampGlow = new T.Color(1.7, 0.85, 0.39)
