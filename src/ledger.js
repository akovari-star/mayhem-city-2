// Causal damage ledger.
//
// Every event stores when and where it happened, what it affected, the direct
// trigger, the original instigator, the parent event and the value actually
// lost. The pound bill and the score are separate measures: a £550 palm stays
// £550 on the claim even when a ×3 combo scores 1650 points.
//
// An object can never lose more than it was worth, so ramming the same wreck
// again bills nothing. Responsibility travels with moving objects for a limited
// time. A distant collision between strangers is recorded but never billed.

export const CHAIN_MEMORY = 12
export const COMBO_WINDOW = 4
export const COMBO_CAP = 8
// One impact of the player's car can touch several objects over a few
// physics steps: a bumper meets two crates, or a push turns into a break.
// Direct events within this window share the first event's chain.
export const IMPACT_WINDOW = 0.3

export const categoryOf = {
  hydrant: 'utilities',
  signal: 'utilities',
  lamp: 'utilities',
  meter: 'utilities',
  speed: 'utilities',
  post: 'utilities',
  pump: 'utilities',
  bin: 'furniture',
  bench: 'furniture',
  shelter: 'furniture',
  board: 'furniture',
  barrier: 'furniture',
  fence: 'furniture',
  scaffold: 'furniture',
  paint: 'furniture',
  bush: 'furniture',
  palm: 'furniture',
  tree: 'furniture',
  cart: 'furniture',
  crate: 'furniture',
  glass: 'shops',
  table: 'shops',
  dining: 'shops',
  counter: 'shops',
  shelf: 'shops',
  display: 'shops',
  fruit: 'shops',
  stall: 'shops',
  wall: 'buildings',
}
export const categories = ['vehicles', 'utilities', 'furniture', 'shops', 'buildings']

// Value table for vehicles. The first crash costs about 30 per cent, which
// matches the bills of the first game. Further hits use up the rest.
export const vehicleValue = {
  sedan: 2400,
  estate: 2600,
  taxi: 2500,
  van: 3100,
  truck: 4600,
  bus: 4600,
  police: 7300,
  motor: 1200,
  bike: 600,
  scooter: 900,
}

export class Ledger {
  constructor() {
    this.listeners = []
    this.reset()
  }
  reset() {
    this.events = []
    this.base = 0
    this.bill = 0
    this.other = 0
    this.score = 0
    this.police = 0
    this.byCategory = Object.fromEntries(categories.map(k => [k, 0]))
    this.objects = new Map()
    this.combo = { mult: 1, until: -Infinity, types: new Set(), count: 0 }
    this.bestCombo = 1
    this.jump = null
    this.watched = new Set()
    this.impact = null
  }
  on(f) {
    this.listeners.push(f)
  }
  get(id) {
    return id === null || id === undefined ? null : this.events[id - this.base] || null
  }
  // Ledger state of one object: its full value and what it has lost so far.
  object(entity) {
    const lid = entity.lid
    let o = this.objects.get(lid)
    if (!o) {
      o = { lid, value: Math.round(entity.value ?? 0), lost: 0 }
      this.objects.set(lid, o)
    }
    return o
  }
  // The responsible party behind a trigger at time t.
  origin(trigger, t) {
    if (!trigger) return { root: null, parent: null }
    if (trigger.kind === 'player') {
      if (trigger.blame === false) return { root: null, parent: null }
      const impact = this.impact
      if (impact && t - impact.t <= IMPACT_WINDOW) {
        const parent = this.get(impact.id)
        if (parent) return { root: 'player', parent }
      }
      return { root: 'player', parent: null }
    }
    const chain = trigger.chain
    if (chain && t - chain.t <= CHAIN_MEMORY) {
      const parent = this.get(chain.id)
      if (parent) return { root: parent.root, parent }
    }
    if (trigger.kind === 'traffic' && trigger.cop) return { root: 'police', parent: null }
    return { root: null, parent: null }
  }
  describe(entity) {
    if (!entity) return null
    return {
      lid: entity.lid,
      kind: entity.kind,
      type: entity.type || entity.kind,
      group: entity.group || entity.lid,
      label: entity.label || entity.type || entity.kind,
      meaningful: entity.meaningful !== false && entity.kind !== 'debris' && entity.kind !== 'wall',
    }
  }
  // kind: 'hit' | 'dent' | 'break' | 'crash' | 'move' | 'swerve' | 'spill'
  // fraction: share of the full value lost by this event (1 = destroyed).
  // amount: alternatively, a pound figure. Either is capped by what remains.
  record(kind, subject, trigger, at, { t, fraction = 0, amount = null } = {}) {
    const o = this.object(subject)
    const { root, parent } = this.origin(trigger, t)
    const remaining = o.value - o.lost
    let lost = 0
    if (remaining > 0) {
      if (fraction >= 1) lost = remaining
      else if (amount !== null) lost = Math.min(remaining, Math.round(amount))
      else if (fraction > 0) lost = Math.min(remaining, Math.round(o.value * fraction))
    }
    o.lost += lost
    const id = this.base + this.events.length
    const event = {
      id,
      t,
      kind,
      x: at?.x ?? 0,
      y: at?.y ?? 0,
      z: at?.z ?? 0,
      subject: this.describe(subject),
      trigger: this.describe(trigger),
      root,
      parent: parent ? parent.id : null,
      chain: parent ? parent.chain : id,
      depth: parent ? parent.depth + 1 : 0,
      lost,
      billed: root === 'player' ? lost : 0,
      category: subject.kind === 'traffic' ? 'vehicles' : categoryOf[subject.type] || 'furniture',
      points: 0,
      mult: 1,
    }
    this.events.push(event)
    if (this.events.length > 4000) {
      this.events.splice(0, 1000)
      this.base += 1000
    }
    subject.chain = { id, t }
    if (trigger?.kind === 'player' && root === 'player' && !parent) this.impact = { id, t }
    if (event.billed > 0) {
      this.bill += event.billed
      this.byCategory[event.category] += event.billed
      this.bump(event, t)
    } else if (root === 'police') this.police += lost
    for (const f of this.listeners) f(event)
    return event
  }
  // Combo: a new valid event within four seconds keeps the chain alive. A new
  // object type or an indirect consequence raises the multiplier.
  // A charge that names no object, such as a scripted fine: billed once,
  // scores nothing and belongs to no chain.
  direct(amount) {
    const n = Math.max(0, Math.round(amount))
    this.bill += n
    this.other += n
  }
  bump(event, t) {
    const c = this.combo
    if (t > c.until) {
      c.mult = 1
      c.types.clear()
      c.count = 0
    }
    let bonus = 0
    if (!c.types.has(event.subject.type)) {
      if (c.types.size) bonus++
      c.types.add(event.subject.type)
    }
    if (event.trigger && event.trigger.kind !== 'player') bonus++
    c.mult = Math.min(COMBO_CAP, c.mult + bonus)
    c.until = t + COMBO_WINDOW
    c.count++
    this.bestCombo = Math.max(this.bestCombo, c.mult)
    event.mult = c.mult
    event.points = Math.round(event.billed * c.mult)
    this.score += event.points
  }
  // A clean jump or drift raises the multiplier and scores without any bill.
  style(kind, base, t) {
    const c = this.combo
    if (t > c.until) {
      c.mult = 1
      c.types.clear()
      c.count = 0
    }
    c.mult = Math.min(COMBO_CAP, c.mult + 1)
    c.until = t + COMBO_WINDOW
    this.bestCombo = Math.max(this.bestCombo, c.mult)
    const points = Math.round(base * c.mult)
    this.score += points
    for (const f of this.listeners) f({ kind, style: true, points, mult: c.mult, t })
    return points
  }
  comboLeft(t) {
    return Math.max(0, this.combo.until - t)
  }
  noteJump(seconds, metres) {
    if (!this.jump || metres > this.jump.metres) this.jump = { seconds, metres }
  }
  // Events that descend from one chain root, in time order.
  chain(id) {
    return this.events.filter(e => e.chain === id)
  }
  // Distinct meaningful object groups affected by one chain.
  chainGroups(id) {
    const groups = new Map()
    for (const e of this.events)
      if (e.chain === id && e.subject.meaningful && !groups.has(e.subject.group)) groups.set(e.subject.group, e)
    return [...groups.values()]
  }
  report() {
    const roots = new Map()
    for (const e of this.events)
      if (e.root === 'player') roots.set(e.chain, (roots.get(e.chain) || new Set()).add(e.subject.group))
    let longest = null
    for (const [id, set] of roots) if (!longest || set.size > longest.count) longest = { id, count: set.size }
    let priciest = null
    for (const e of this.events) if (e.billed && (!priciest || e.billed > priciest.billed)) priciest = e
    // Cumulative loss per object for the most expensive single item.
    const perObject = new Map()
    for (const e of this.events)
      if (e.billed) perObject.set(e.subject.lid, { e, sum: (perObject.get(e.subject.lid)?.sum || 0) + e.billed })
    let object = null
    for (const v of perObject.values()) if (!object || v.sum > object.sum) object = v
    return {
      bill: this.bill,
      score: this.score,
      categories: { ...this.byCategory },
      police: this.police,
      longest,
      longestEvents: longest ? this.chainGroups(longest.id) : [],
      priciest: object ? { label: object.e.subject.label, type: object.e.subject.type, pounds: object.sum } : null,
      jump: this.jump,
      bestCombo: this.bestCombo,
      bestEvent: longest ? this.get(longest.id) : priciest,
    }
  }
  // Moving objects pass their cause on. An object that starts to move is
  // attributed to whatever is touching it at that moment.
  watch(entity) {
    if (entity?.body) this.watched.add(entity)
  }
  scan(sim, t) {
    for (const it of this.watched) {
      const b = it.body
      if (!b || !b.isValid?.()) {
        this.watched.delete(it)
        continue
      }
      if (b.isSleeping()) {
        it.moving = false
        continue
      }
      const v = b.linvel()
      const speed = Math.hypot(v.x, v.y, v.z)
      if (speed < 0.45) {
        it.moving = false
        continue
      }
      if (it.moving) continue
      it.moving = true
      if (it.chain && t - it.chain.t < 0.4) continue
      let best = null,
        rank = -1
      for (let i = 0; i < b.numColliders(); i++)
        sim.world.contactPairsWith(b.collider(i), other => {
          const e = sim.entities.get(other.handle)
          if (!e || e === it) return
          const r =
            e.kind === 'player' && e.kph > 1 ? 3 : e.chain && t - e.chain.t < CHAIN_MEMORY ? 2 : e.kind === 'traffic' ? 1 : 0
          if (r > rank) {
            best = e
            rank = r
          }
        })
      if (!best) continue
      // Nothing new to say if the object already belongs to the story of
      // whatever is pushing it now.
      const mine = it.chain && t - it.chain.t <= CHAIN_MEMORY ? this.get(it.chain.id) : null
      const theirs =
        best.kind === 'player'
          ? this.impact && t - this.impact.t <= IMPACT_WINDOW
            ? this.get(this.impact.id)
            : null
          : best.chain && t - best.chain.t <= CHAIN_MEMORY
            ? this.get(best.chain.id)
            : null
      if (mine && theirs && mine.chain === theirs.chain) continue
      this.record('move', it, best, b.translation(), { t })
    }
  }
}
