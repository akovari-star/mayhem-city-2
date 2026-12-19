// Versioned mission progress. A save that cannot be read is never replaced
// on its own: the game keeps records in memory, says so, and writes again
// only after the player chooses to start fresh, which first keeps a copy.
export const PROGRESS_KEY = 'mayhem-city-2.progress'
export const PROGRESS_VERSION = 1

const fresh = () => ({ version: PROGRESS_VERSION, missions: {} })

function valid(data) {
  if (!data || typeof data !== 'object' || typeof data.version !== 'number') return false
  if (!data.missions || typeof data.missions !== 'object') return false
  for (const record of Object.values(data.missions)) {
    if (!record || typeof record !== 'object') return false
    if (record.best !== undefined && !Number.isFinite(record.best)) return false
  }
  return true
}

export class Progress {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage
    this.status = 'new'
    this.data = fresh()
    this.load()
  }
  load() {
    let raw = null
    try {
      raw = this.storage?.getItem(PROGRESS_KEY) ?? null
    } catch {
      this.status = 'unavailable'
      return
    }
    if (raw === null) {
      this.status = 'new'
      return
    }
    let data = null
    try {
      data = JSON.parse(raw)
    } catch {
      data = null
    }
    if (!valid(data)) {
      this.status = 'corrupt'
      this.raw = raw
      return
    }
    if (data.version > PROGRESS_VERSION) {
      // Written by a newer build. Read what we understand, never write.
      this.status = 'newer'
      this.data = data
      return
    }
    this.status = 'ok'
    this.data = data
  }
  get writable() {
    return this.status === 'ok' || this.status === 'new'
  }
  record(id) {
    return this.data.missions[id] || null
  }
  // Store a finished attempt. Returns true when it is a new record.
  finish(id, result) {
    const old = this.data.missions[id] || { attempts: 0 }
    const better =
      old.best === undefined || result.count > old.best || (result.count === old.best && result.score > (old.score || 0))
    const next = { ...old, attempts: (old.attempts || 0) + 1 }
    if (better) {
      next.best = result.count
      next.medal = result.medal
      next.score = result.score
      next.bill = result.bill
      next.first = result.first
      next.when = new Date().toISOString()
    }
    this.data.missions[id] = next
    this.write()
    return better
  }
  write() {
    if (!this.writable) return false
    try {
      this.storage.setItem(PROGRESS_KEY, JSON.stringify(this.data))
      this.status = 'ok'
      return true
    } catch {
      return false
    }
  }
  // The player asked to start over. Keep the unreadable or newer save under
  // a separate key first, then begin a fresh record.
  startFresh() {
    try {
      const raw = this.storage.getItem(PROGRESS_KEY)
      if (raw !== null) this.storage.setItem(PROGRESS_KEY + '.backup-' + Date.now(), raw)
    } catch {
      return false
    }
    this.data = fresh()
    this.raw = null
    this.status = 'new'
    return this.write()
  }
}
