// Versioned mission progress: records, corrupt and newer saves, backups.
import assert from 'node:assert/strict'
import { Progress, PROGRESS_KEY, PROGRESS_VERSION } from '../src/save.js'

class Memory {
  constructor(items = {}) {
    this.items = { ...items }
  }
  getItem(k) {
    return k in this.items ? this.items[k] : null
  }
  setItem(k, v) {
    this.items[k] = String(v)
  }
}
const result = (count, score, medal = null) => ({ count, score, medal, bill: 100, first: 'cart' })

// A fresh profile records, keeps the best, and counts attempts.
{
  const store = new Memory()
  const p = new Progress(store)
  assert.equal(p.status, 'new')
  assert.equal(p.finish('domino', result(4, 900, 'bronze')), true)
  assert.equal(p.finish('domino', result(3, 2000, 'bronze')), false, 'fewer objects is not a record')
  assert.equal(p.finish('domino', result(4, 1200, 'bronze')), true, 'same count, more points is a record')
  const again = new Progress(store)
  assert.equal(again.status, 'ok')
  assert.deepEqual(
    [again.record('domino').best, again.record('domino').score, again.record('domino').attempts],
    [4, 1200, 3]
  )
}

// A corrupt save is left exactly as it was; records stay in memory only.
for (const broken of ['{not json', '{"version":1,"missions":{"domino":{"best":"many"}}}', '42']) {
  const store = new Memory({ [PROGRESS_KEY]: broken })
  const p = new Progress(store)
  assert.equal(p.status, 'corrupt', broken)
  assert.equal(p.writable, false)
  p.finish('domino', result(9, 5000, 'gold'))
  assert.equal(store.getItem(PROGRESS_KEY), broken, 'corrupt save must not be overwritten')
  assert.equal(p.record('domino').best, 9, 'the attempt still counts for this session')
  // Starting fresh keeps a backup of the old bytes first.
  assert.equal(p.startFresh(), true)
  const backups = Object.keys(store.items).filter(k => k.startsWith(PROGRESS_KEY + '.backup-'))
  assert.equal(backups.length, 1)
  assert.equal(store.getItem(backups[0]), broken)
  assert.equal(JSON.parse(store.getItem(PROGRESS_KEY)).version, PROGRESS_VERSION)
}

// A save from a newer version is read but never written.
{
  const newer = JSON.stringify({ version: PROGRESS_VERSION + 1, missions: { domino: { best: 7, attempts: 2 } } })
  const store = new Memory({ [PROGRESS_KEY]: newer })
  const p = new Progress(store)
  assert.equal(p.status, 'newer')
  assert.equal(p.record('domino').best, 7)
  p.finish('domino', result(8, 9000, 'gold'))
  assert.equal(store.getItem(PROGRESS_KEY), newer)
}

// No storage at all: the game still runs.
{
  const p = new Progress({
    getItem() {
      throw new Error('blocked')
    },
  })
  assert.equal(p.status, 'unavailable')
  assert.equal(p.finish('domino', result(5, 100, 'silver')), true)
}
console.log('Save checks passed: records, corrupt and newer saves untouched, backup before a fresh start')
