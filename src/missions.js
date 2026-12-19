// Missions. The first one, Domino, asks for one chain reaction in the market:
// only what the first valid hit sets off counts, later direct hits by the
// player start chains of their own and are ignored.
import { MARKET } from './market.js'
import { t, number, pounds, decimal, language } from './i18n.js'
import { $ } from './hud.js'

export const DOMINO = {
  id: 'domino',
  title: 'Domino',
  car: 0,
  start: MARKET.start,
  // Seconds to make the first valid hit, quiet time that ends the chain,
  // extra time while linked objects still move, and the longest chain.
  first: 30,
  quiet: 4,
  grace: 2,
  total: 20,
  medals: [
    ['gold', 8],
    ['silver', 5],
    ['bronze', 3],
  ],
}
export const medalFor = (count, def = DOMINO) => def.medals.find(([, n]) => count >= n)?.[0] ?? null
export const vehicleLabels = {
  sedan: 'Saloon',
  estate: 'Estate car',
  taxi: 'Taxi',
  van: 'Van',
  truck: 'Lorry',
  bus: 'Bus',
  police: 'Police car',
  motor: 'Motorbike',
  bike: 'Bicycle',
  scooter: 'Scooter',
}
export const verbs = {
  move: 'set rolling by',
  hit: 'hit by',
  dent: 'dented by',
  break: 'knocked down by',
  crash: 'crashed into by',
  swerve: 'swerved to avoid',
}
// A trolley or a drum that is knocked loose rolls away rather than falls.
export function verbOf(e) {
  if (e.kind === 'break' && (e.subject.type === 'cart' || e.subject.type === 'drum')) return 'sent rolling by'
  return verbs[e.kind] || 'hit by'
}
export function labelOf(d) {
  if (!d) return '—'
  if (d.kind === 'traffic') return vehicleLabels[d.type] || d.type
  if (d.kind === 'debris') return d.type === 'fruit' ? 'Loose oranges' : 'Flying debris'
  if (d.kind === 'wall') return 'Building'
  return d.label || d.type
}
const remarks = {
  gold: [
    'Gold for a market reorganised in a single, elegant sentence.',
    'One cause, a whole market. The loss adjuster has asked for a chair.',
  ],
  silver: ['A fine chain. The trolley would like a word with its lawyer.', 'Five links. The council calls it footfall.'],
  bronze: ['Three in a row. The fruit sellers have seen worse. Last Tuesday.', 'A modest cascade. Gravity did most of it.'],
  none: ['One bump, no story. Even the oranges look disappointed.', 'The market is still standing. Somebody has to try harder.'],
  timeout: ['Thirty seconds and not a scratch. The stallholders are getting suspicious.'],
}
const pick = a => a[Math.floor(Math.random() * a.length)]

export class Mission {
  constructor(game, def = DOMINO) {
    this.game = game
    this.def = def
    this.state = 'idle'
    if (!$('#mission'))
      $('#hud').insertAdjacentHTML(
        'beforeend',
        '<section id="mission" hidden><small></small><strong></strong><span></span></section>'
      )
    this.el = $('#mission')
  }
  begin() {
    const g = this.game
    g.resetWorld(this.def.start, this.def.car)
    this.state = 'armed'
    this.t0 = g.sim.time
    this.first = null
    this.events = []
    this.lastT = 0
    this.chainT = 0
    this.result = null
    g.replay?.clear()
    this.el.hidden = false
    document.body.classList.add('in-mission')
    g.hud.event(this.def.title, 'Start one chain reaction. Only your first hit counts.', 0, 3.2)
  }
  get active() {
    return this.state === 'armed' || this.state === 'chain'
  }
  input() {}
  event(e) {
    if (e.style) return
    if (this.state === 'armed') {
      if (e.root === 'player' && e.depth === 0 && e.trigger?.kind === 'player' && e.subject.meaningful) {
        this.first = e
        this.state = 'chain'
        this.chainT = this.lastT = e.t
        this.events.push(e)
        this.game.replay?.flag('first', e.t)
      }
      return
    }
    if (this.state === 'chain' && e.chain === this.first.id) {
      this.events.push(e)
      this.lastT = e.t
    }
  }
  groups() {
    return this.first ? this.game.ledger.chainGroups(this.first.id) : []
  }
  step() {
    if (!this.active) return
    const now = this.game.sim.time
    if (this.state === 'armed') {
      if (now - this.t0 >= this.def.first) this.end('timeout')
      return
    }
    if (now - this.chainT >= this.def.total) return this.end('total')
    const quiet = now - this.lastT
    if (quiet >= this.def.quiet) {
      if (quiet < this.def.quiet + this.def.grace && this.linkedMoving()) return
      this.end('quiet')
    }
  }
  // Something the chain set in motion is still rolling.
  linkedMoving() {
    const ledger = this.game.ledger
    for (const it of ledger.watched) {
      if (!it.moving || !it.chain) continue
      const e = ledger.get(it.chain.id)
      if (e && e.chain === this.first.id) return true
    }
    for (const it of this.game.traffic.all) {
      if (!it.body || !it.chain) continue
      const e = ledger.get(it.chain.id)
      const v = it.body.linvel()
      if (e && e.chain === this.first.id && it.crash && Math.hypot(v.x, v.z) > 1) return true
    }
    return false
  }
  end(reason) {
    const g = this.game
    const groups = this.groups()
    const count = groups.length
    const medal = reason === 'timeout' ? null : medalFor(count, this.def)
    const chain = this.first ? g.ledger.chain(this.first.id) : []
    let bill = 0,
      score = 0,
      biggest = null
    for (const e of chain) {
      bill += e.billed
      score += e.points
      if (e.billed && (!biggest || e.billed > biggest.billed)) biggest = e
    }
    const previous = g.progress.record(this.def.id)
    const record = reason !== 'timeout' && g.progress.finish(this.def.id, {
      count,
      medal,
      score,
      bill,
      first: this.first ? this.first.subject.type : null,
    })
    if (reason === 'timeout') g.progress.finish(this.def.id, { count: 0, medal: null, score: 0, bill: 0, first: null })
    this.result = {
      reason,
      count,
      medal,
      groups,
      bill,
      score,
      biggest,
      record,
      previous,
      seconds: this.first ? this.lastT - this.chainT : 0,
      remark: pick(remarks[reason === 'timeout' ? 'timeout' : medal || 'none']),
      first: this.first,
    }
    this.state = 'done'
    this.el.hidden = true
    document.body.classList.remove('in-mission')
    g.replay?.flag('end', this.lastT || g.sim.time)
    g.menu.open(7)
  }
  retry() {
    this.game.menu.close(true)
    this.begin()
  }
  exit() {
    const g = this.game
    this.state = 'idle'
    this.el.hidden = true
    document.body.classList.remove('in-mission')
    g.mission = null
    g.ledger.reset()
    g.damage = 0
    g.hud.lastValue = -1
  }
  // Mission strip at the top of the screen.
  draw() {
    if (!this.active) return
    const now = this.game.sim.time
    const small = this.el.children[0],
      strong = this.el.children[1],
      span = this.el.children[2]
    small.textContent = t(this.def.title).toUpperCase()
    if (this.state === 'armed') {
      strong.textContent = t('First hit') + ' · ' + Math.ceil(Math.max(0, this.def.first - (now - this.t0))) + ' s'
      span.textContent = t('Bronze 3 · Silver 5 · Gold 8 objects')
    } else {
      const n = this.groups().length
      strong.textContent = t('Chain') + ' · ' + number(n) + ' ' + t(n === 1 ? 'object' : 'objects')
      const left = Math.max(0, this.def.quiet - (now - this.lastT))
      span.textContent =
        t('Ends after quiet') + ' ' + decimal(left) + ' s · ' + t('Limit') + ' ' + Math.ceil(Math.max(0, this.def.total - (now - this.chainT))) + ' s'
    }
  }
}

// Text of the result panel. Kept here so the menu stays generic.
export function resultPanel(g, button, row, icon) {
  const m = g.mission,
    r = m?.result
  if (!r) return ''
  const medalName = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }[r.medal] || (r.reason === 'timeout' ? 'Out of time' : 'No medal')
  const list = r.groups
    .map(
      (e, i) =>
        `<li><b>${i + 1}.</b> <span>${t(labelOf(e.subject))}</span> <small>${t(verbOf(e))} ${t(
          e.trigger?.kind === 'player' ? g.car.s.name : labelOf(e.trigger)
        )}</small></li>`
    )
    .join('')
  const record = g.progress.record(m.def.id)
  const report = g.ledger.report()
  const storage =
    g.progress.writable
      ? ''
      : `<p class="warning">${t('Saved progress could not be read. It has been left untouched, and records are kept only until you close the game.')}</p>`
  return `<div class="split result"><div><div class="eyebrow">${t('Mission')} · ${t(m.def.title)}</div>
   <h1 class="medal ${r.medal || 'none'}">${t(medalName)}</h1><p>${t(r.remark)}</p>
   ${r.record ? `<p class="record">${t('New record!')}</p>` : ''}${storage}
   <div class="actions">${button(icon('play') + ' ' + t('Retry'), 'retry', true)}${g.replay?.ready ? button('Watch replay', 'replay') : ''}${button('Back to the city', 'leave')}</div>
   <p class="keys"><kbd>Backspace</kbd> ${t('Retry')} ${g.replay?.ready ? `&nbsp; <kbd>T</kbd> ${t('Watch replay')}` : ''}</p></div>
   <div><h2>${t('Chain of events')}</h2>${list ? `<ol class="chain">${list}</ol>` : `<p>${t('Nothing was set off.')}</p>`}
   ${row('Objects in the chain', number(r.count) + ' / 3 · 5 · 8')}${row('Damage billed', pounds(r.bill))}${row('Points', number(r.score))}
   ${r.biggest ? row('Most expensive item', t(labelOf(r.biggest.subject)) + ' · ' + pounds(r.biggest.billed)) : ''}
   ${row('Police collateral', pounds(report.police))}
   ${row('Record', record?.best !== undefined ? number(record.best) + ' · ' + t({ gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }[record.medal] || 'No medal') : '—')}</div></div>`
}

export function briefPanel(g, button, row, icon) {
  const def = DOMINO
  const record = g.progress.record(def.id)
  const storage =
    g.progress.status === 'corrupt' || g.progress.status === 'newer'
      ? `<p class="warning">${t(
          g.progress.status === 'corrupt'
            ? 'Saved progress could not be read. It has been left untouched, and records are kept only until you close the game.'
            : 'This progress was saved by a newer version. It is read only here.'
        )}</p><div class="actions">${button('Start fresh progress (keeps a backup)', 'freshSave')}</div>`
      : ''
  const playing = g.mission?.active
  return `<div class="split"><div><div class="eyebrow">${t('Missions')} · ${t('Market')}</div><h1>${t(def.title)}</h1>
   <p>${t('Start one chain reaction in the market. Only what your first hit sets off counts: later hits of your own start a new story and are ignored.')}</p>
   ${storage}
   <div class="actions">${button(icon('play') + ' ' + t(playing ? 'Restart mission' : 'Start mission'), 'mission', true)}${playing ? button('Abandon mission', 'leave') : ''}</div>
   <p class="keys"><kbd>Enter</kbd> ${t(playing ? 'Restart mission' : 'Start mission')}</p></div>
   <div><h2>${t('Brief')}</h2>${row('Car', 'Vandal V8')}${row('Start', 'Top of the market lane')}${row('Goal', 'Bronze 3 · Silver 5 · Gold 8 objects')}
   ${row('First hit within', '30 s')}${row('The chain ends', '4 s without a new event, at most 20 s')}${row('Police', 'Busy elsewhere')}
   ${row('Record', record?.best !== undefined ? number(record.best) + ' · ' + t({ gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }[record.medal] || 'No medal') : '—')}
   ${row('Attempts', number(record?.attempts || 0))}</div></div>`
}
export { language }
