import { V, clamp } from './sim.js'
export const spawn = { x: 2.17, z: 34, y: 0, yaw: 0 }
export const districts = [
  { x: 0, z: 0, name: 'Downtown', road: 'Crown Boulevard' },
  { x: 200, z: 200, name: 'Sunset Park', road: 'Palm Drive' },
  { x: -300, z: 200, name: 'Little Italy', road: 'Romano Street' },
  { x: 300, z: -180, name: 'The Quays', road: 'Harbour Way' },
  { x: 500, z: 200, name: 'East Beach', road: 'Marine Parade' },
  { x: -300, z: -200, name: 'West End', road: 'Avenue West' },
  { x: 40, z: -400, name: 'Financial District', road: 'Sterling Street' },
  { x: 100, z: 460, name: 'Southbank', road: 'Embankment' },
  { x: -300, z: 510, name: 'Gasworks', road: 'Foundry Road' },
  { x: -445, z: -510, name: 'North Heights', road: 'Beacon Drive' },
  { x: 410, z: -525, name: 'The Marina', road: 'Spinnaker Quay' },
]
export const places = [
  { ...spawn, name: 'Crown Boulevard', type: 'Downtown', icon: 'star' },
  { x: 50, z: 291, yaw: 0, name: 'Sunset Park', type: 'Fountains & cafés', icon: 'tree' },
  { x: 213, z: 102.3, yaw: -Math.PI / 2, name: 'Riverside Ramp', type: 'Stunt jump', icon: 'jump' },
  { x: 292, z: -198, yaw: -Math.PI / 2, name: 'The Quays', type: 'Bridge district', icon: 'wave' },
  { x: -182, z: -102, yaw: Math.PI / 2, name: 'West End', type: 'Shopping streets', icon: 'shop' },
  { x: -201, z: 68, yaw: -Math.PI / 2, name: 'Park & Hide', type: 'Underground parking', icon: 'park' },
  { x: 502, z: 636, yaw: 0, name: 'Ocean Expressway', type: 'Speed run', icon: 'speed' },
  { x: 97, z: -558, yaw: Math.PI, name: 'North Tunnel', type: 'Underpass', icon: 'tunnel' },
  { x: -245, z: 466, yaw: 0, name: 'Gasworks', type: 'Construction yard', icon: 'jump' },
]
// The way up over the canal, as [distance, height, depth of the deck below]. The
// gentle foot and the straight end keep a car level in the air: a curve up to the
// lip would throw it onto its roof. The decks reach 14 m over the water, so that
// every car can cross from a start on Marine Parade, at 105 km/h or more.
const canalJump = {
  width: 9.8,
  profile: [
    [0, 0],
    [5, 0.53, 0.6],
    [10, 1.59, 1.75],
    [24, 4.57, 0.34],
  ],
}
export const ramps = [
  { x: 245, z: 102.3, yaw: -Math.PI / 2 },
  { x: -245, z: 202.2, yaw: -Math.PI / 2 },
  { x: 105, z: 154, yaw: 0 },
  { x: -105, z: -258, yaw: Math.PI },
  { x: -245, z: 443, yaw: 0 },
  { x: -445, z: 302, yaw: -Math.PI / 2 },
  { x: 495, z: -257, yaw: Math.PI },
  // One on each bank, facing each other.
  { x: 379, z: -100, yaw: Math.PI / 2, ...canalJump },
  { x: 321, z: -100, yaw: -Math.PI / 2, ...canalJump },
]
export const roadsX = Array.from({ length: 11 }, (_, i) => (i - 5) * 100)
export const roadsZ = Array.from({ length: 15 }, (_, i) => (i - 7) * 100)
export const roadWidth = (val, vertical) =>
  Math.abs(val) === 500 && vertical ? 21 : val === 0 || val % 200 === 0 || Math.abs(val) === 700 ? 17.6 : 10.4
export const lane = (val, vertical, outer = false) =>
  roadWidth(val, vertical) * (roadWidth(val, vertical) > 14 ? (outer ? 0.368 : 0.123) : 0.25)
export function district(x, z) {
  if (x < -526) return western
  if (x > 510 && Math.abs(z) < 94) return pier
  let d = Infinity,
    res
  for (const zone of districts) {
    let s = (x - zone.x) ** 2 + (z - zone.z) ** 2
    if (s < d) {
      d = s
      res = zone
    }
  }
  return res
}
// Between the two greens every light is red for two seconds. A driver who went
// through on amber needs that long to clear the widest junction.
export const signalCycle = 24
export function signal(x, z, vertical, time) {
  const t = (time + Math.abs(x * 3 + z) * 0.007 + (vertical ? 0 : signalCycle / 2)) % signalCycle
  return t < 8 ? 'green' : t < 10 ? 'amber' : 'red'
}
export function bridge(z) {
  return z % 200 === 0 || Math.abs(z) === 700
}
const western = { name: 'West Causeway', road: 'Western Bypass' }
const pier = { name: 'Jubilee Pier', road: 'Marine Parade' }
export function roadPoint(x, z) {
  if (x < -531) return curvePoint(nearestCurve(x, z), 2)
  let v = Math.abs(x - Math.round(x / 100) * 100) < Math.abs(z - Math.round(z / 100) * 100)
  if (x > 315 && x < 385) v = false
  if (v) return { x: clamp(Math.round(x / 100), -5, 5) * 100 + 2.2, z: clamp(z, -690, 690), yaw: 0 }
  let a = clamp(Math.round(z / 100), -7, 7) * 100
  // A street that ends at the canal: back to the avenue, not under a ramp.
  if (!bridge(a) && ((x > 300 && x <= 315) || (x >= 385 && x < 400)))
    return { x: (x < 350 ? 300 : 400) + 2.2, z, yaw: 0 }
  if (x > 315 && x < 385 && !bridge(a)) a = Math.round(a / 200) * 200
  return { x: clamp(x, -490, 490), z: a + 2.2, yaw: -Math.PI / 2 }
}

// Control points are shared by the road mesh, physics, police and sat-nav.
import { CatmullRomCurve3 } from 'three/webgpu'
export const causeway = new CatmullRomCurve3(
  [
    [-511, 0.04, 600],
    [-539, 0.04, 600],
    [-592, 3, 595],
    [-669, 9, 559],
    [-728, 14, 476],
    [-734, 11, 330],
    [-690, 6, 166],
    [-704, 4, 43],
    [-793, 8, -135],
    [-816, 14, -282],
    [-773, 11, -448],
    [-696, 7, -547],
    [-588, 1.3, -598],
    [-543, 0.04, -600],
    [-511, 0.04, -600],
  ].map(p => new V(...p))
).getSpacedPoints(248)
export function nearestCurve(x, z) {
  let near = 0,
    best = Infinity
  for (let i = 0; i < causeway.length; i++) {
    const p = causeway[i],
      d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d < best) {
      best = d
      near = i
    }
  }
  return near
}
export function curvePoint(index, side = 0) {
  const p = causeway[clamp(index, 0, 248)],
    a = causeway[Math.max(index - 1, 0)],
    b = causeway[Math.min(index + 1, 248)]
  const yaw = Math.atan2(a.x - b.x, a.z - b.z)
  return { x: p.x + side * Math.cos(yaw), z: p.z - side * Math.sin(yaw), y: p.y, yaw }
}
places.push(
  { ...curvePoint(37, 2), name: 'West Causeway', type: 'Coastal bends', icon: 'wave' },
  { x: 501, z: 0, yaw: -Math.PI / 2, name: 'Jubilee Pier', type: 'Seafront', icon: 'wave' }
)
