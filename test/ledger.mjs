import { Ledger, CHAIN_MEMORY } from '../src/ledger.js'
import assert from 'node:assert/strict'
const player = { kind: 'player', lid: 'player', kph: 40 }
const thing = (lid, type, value, extra = {}) => ({ kind: 'prop', lid, type, value, label: type, ...extra })
const at = { x: 0, y: 0, z: 0 }

// Bill and score are separate. A ×3 combo triples the points, never the pounds.
{
  const l = new Ledger()
  l.record('break', thing('a', 'bin', 150), player, at, { t: 1, fraction: 1 })
  l.record('break', thing('b', 'bench', 325), player, at, { t: 1.5, fraction: 1 })
  const palm = l.record('break', thing('c', 'palm', 550), player, at, { t: 2, fraction: 1 })
  assert.equal(palm.mult, 3)
  assert.equal(palm.billed, 550)
  assert.equal(palm.points, 1650)
  assert.equal(l.bill, 150 + 325 + 550)
  console.log('Palm on a ×3 combo: £550 billed, 1650 points')
}
// Only newly lost value is billed. A dent and a later write-off add up to the value.
{
  const l = new Ledger()
  const board = thing('board', 'board', 800)
  assert.equal(l.record('dent', board, player, at, { t: 1, fraction: 0.1875 }).billed, 150)
  assert.equal(l.record('break', board, player, at, { t: 2, fraction: 1 }).billed, 650)
  assert.equal(l.record('hit', board, player, at, { t: 3, fraction: 1 }).billed, 0)
  assert.equal(l.bill, 800)
  console.log('Board: £150 dent, £650 write-off, £0 for the repeat')
}
// The same wreck hit again and again never exceeds its value.
{
  const l = new Ledger()
  const wreck = { kind: 'traffic', lid: 'veh:7', type: 'sedan', value: 2400 }
  let sum = 0
  for (let i = 0; i < 60; i++) sum += l.record('hit', wreck, player, at, { t: i, amount: 180 }).billed
  assert.equal(sum, 2400)
  assert.equal(l.objects.get('veh:7').lost, 2400)
  console.log('Repeated wreck hits capped at £2400')
}
// A collision between strangers is recorded but not billed.
{
  const l = new Ledger()
  const a = { kind: 'traffic', lid: 'veh:1', type: 'sedan', value: 2400 }
  const b = { kind: 'traffic', lid: 'veh:2', type: 'van', value: 3100 }
  const e = l.record('crash', a, b, at, { t: 5, fraction: 0.3 })
  assert.equal(e.root, null)
  assert.equal(e.billed, 0)
  assert.equal(l.bill, 0)
  console.log('Independent crash: no bill')
}
// Responsibility carries along a chain: player -> stall -> oranges -> cart -> taxi -> hydrant.
{
  const l = new Ledger()
  const stall = thing('stall', 'fruit', 250, { group: 'stall' })
  const fruit = { kind: 'debris', lid: 'fruit1', type: 'fruit', group: 'stall' }
  const cart = thing('cart', 'cart', 180)
  const taxi = { kind: 'traffic', lid: 'veh:0', type: 'taxi', value: 2500 }
  const hydrant = thing('hydrant', 'hydrant', 880)
  const first = l.record('break', stall, player, at, { t: 10, fraction: 1 })
  fruit.chain = { id: first.id, t: 10 }
  const move = l.record('move', cart, fruit, at, { t: 11 })
  const swerve = l.record('swerve', taxi, cart, at, { t: 13 })
  const water = l.record('break', hydrant, taxi, at, { t: 14, fraction: 1 })
  assert.deepEqual([move.parent, swerve.parent, water.parent], [first.id, move.id, swerve.id])
  assert.ok([move, swerve, water].every(e => e.chain === first.id && e.root === 'player'))
  assert.equal(water.billed, 880)
  assert.equal(water.mult > 1, true)
  const groups = l.chainGroups(first.id).map(e => e.subject.lid)
  assert.deepEqual(groups, ['stall', 'cart', 'veh:0', 'hydrant'])
  // A new direct hit starts its own chain.
  const later = l.record('break', thing('bin', 'bin', 150), player, at, { t: 15, fraction: 1 })
  assert.equal(later.chain, later.id)
  assert.equal(l.chainGroups(first.id).length, 4)
  console.log('Causal chain of four groups with direct triggers:', groups.join(' -> '))
  // Responsibility fades.
  const stale = l.record('break', thing('lamp', 'lamp', 940), cart, at, { t: 11 + CHAIN_MEMORY + 1, fraction: 1 })
  assert.equal(stale.root, null)
  assert.equal(stale.billed, 0)
  console.log('Responsibility expires after', CHAIN_MEMORY, 's')
}
// The combo window closes after four seconds and the multiplier stops at ×8.
{
  const l = new Ledger()
  const types = ['bin', 'post', 'lamp', 'meter', 'bench', 'board', 'barrier', 'fence', 'paint', 'table', 'dining']
  types.forEach((type, i) => l.record('break', thing('x' + i, type, 100), player, at, { t: i, fraction: 1 }))
  assert.equal(l.combo.mult, 8)
  const after = l.record('break', thing('late', 'bin', 100), player, at, { t: 30, fraction: 1 })
  assert.equal(after.mult, 1)
  console.log('Combo cap ×8 and four-second window')
}
// One impact touching two crates a few steps apart is one chain. A hit half
// a second later is a new one.
{
  const l = new Ledger()
  const a = l.record('move', thing('c1', 'crate', 60), player, at, { t: 2.4 })
  const b = l.record('break', thing('c2', 'crate', 60), player, at, { t: 2.41, fraction: 1 })
  const c = l.record('break', thing('c1', 'crate', 60), player, at, { t: 2.42, fraction: 1 })
  const d = l.record('break', thing('c3', 'crate', 60), player, at, { t: 2.95, fraction: 1 })
  assert.deepEqual([a.chain, b.chain, c.chain], [a.id, a.id, a.id])
  assert.equal(d.chain, d.id)
  assert.equal(l.chainGroups(a.id).length, 2)
  console.log('Direct hits within 0.3 s share one chain; a hit 0.5 s later starts a new one')
}
console.log('Ledger checks passed')
