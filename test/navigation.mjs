import { places, bridge } from '../src/map.js'
import { route } from '../src/navigation.js'
import assert from 'node:assert/strict'
for (const a of places)
  for (const b of places) {
    const { metres, points } = route(a, b)
    if (a === b) continue
    assert.ok(metres >= Math.hypot(a.x - b.x, a.z - b.z) - 0.1 && metres < 3500)
    assert.ok(Math.abs(route(b, a).metres - metres) < 0.1, 'asymmetric route')
    for (let j = 1; j < points.length; j++) {
      const p = points[j - 1],
        q = points[j]
      if (Math.min(p.x, q.x) < 350 && Math.max(p.x, q.x) > 350) {
        assert.ok(p.z === q.z && bridge(p.z), 'route entered the canal')
      }
    }
  }
const trip = route({ x: 300, z: 100 }, { x: 400, z: 100 })
assert.equal(trip.metres, 300)
const coast = route(places[0], places[9])
assert.ok(coast.points.length > 30 && coast.metres > 1200)
const flyover = route({ x: 0, z: -300, y: 7 }, { x: 0, z: -200 })
assert.ok(flyover.metres >= 700, 'no mid-air exits')
console.log('Verified every landmark pair, canal crossings, causeway access and flyover exits')
