import { language, setLanguage, t, decimal, number, tagline } from './i18n.js'
import { levelOf, offence, driving, coolOff, arrestRate, arrestTime, escapeTime } from './wanted.js'
import '@fontsource/barlow/900-italic.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/anton/400.css'

import { finished, nextFrame } from './boot.js'
import { R, V, Car, Physics, dt, clamp } from './sim.js'
import { spawn, roadPoint } from './map.js'
import { Stage } from './stage.js'
import { Weather } from './weather.js'
import { City } from './city.js'
import { PlayerModel } from './car.js'
import { Traffic } from './traffic.js'
import { Props } from './props.js'
import { Effects } from './fx.js'
import { Crowd } from './crowd.js'
import { StarTrail } from './stars.js'
import { AudioRig } from './sound.js'
import { Hud, $, icon } from './hud.js'
import { Menu, preferences, save } from './menu.js'
import { small } from './fleet.js'
import { Ledger } from './ledger.js'
import { Controls } from './controls.js'
import { Replay } from './replay.js'
import { DevHud } from './devhud.js'
import { Awake, capture, guardBack, hold, isTyping, lockGestures, tap } from './touch.js'
import { Tilt } from './tilt.js'
// Objects that can be pushed without breaking. When one starts to move, the
// ledger finds out what pushed it.
const movable = new Set(['cart', 'drum', 'crate', 'bin', 'barrier', 'table', 'bench', 'paint', 'board'])
const radius = { cart: 0.9, drum: 0.9, crate: 0.4, bin: 0.4, barrier: 0.8, table: 0.5, bench: 0.9 }
const pick = a => a[Math.floor(Math.random() * a.length)]
const suspension = [
  'Released due to insufficient remaining police vehicles.',
  'Case dismissed. The courthouse was destroyed during the pursuit.',
  'Released on bail. The bail was also released.',
  'Let off with a warning. The officer has asked for a lift home.',
]
const dispatch = [
  'Dispatch — Please stop using the pavement as a perfectly good road.',
  'Traffic update — Delays expected until roughly next Thursday.',
  'The mayor has congratulated the police department on successfully destroying the remaining infrastructure.',
  'Dispatch — Has anyone tried asking them nicely?',
  'Police appeal for witnesses. Preferably ones with a spare car.',
  'The council has declared a small surplus of roundabouts.',
  'Dispatch — Good news. The speed camera has gone home.',
]
const comments = {
  signal: ['Mixed signals', 'Red means stop. Admittedly, it doesn’t now.'],
  bin: ['Bin day', 'The rubbish has been collected. Widely.'],
  post: ['First class', 'Your parcel is with a neighbour. Several, in fact.'],
  hydrant: ['Free car wash', 'The water company has announced a hosepipe ban.'],
  glass: ['Window shopping', 'Do come in. Everyone else has.'],
  meter: ['Loose change', 'Parking is now free for the foreseeable.'],
  tree: ['Branch office', 'The council is stumped.'],
  palm: ['Palm reader', 'Your future involves a considerable excess.'],
  table: ['Table for two', 'One on the bonnet, one on the roof.'],
  dining: ['Drive-through', 'The table is booked. So is the driver.'],
  counter: ['Till roll', 'Cashback? It’s all over the floor.'],
  display: ['Test drive', 'The extended warranty has just expired.'],
  shelf: ['Stock clearance', 'Everything must go. Apparently.'],
  fruit: ['Fruit salad', 'Five a day. All at once.'],
  stall: ['Market crash', 'Economists did warn us.'],
  paint: ['Respray', 'The colour is called “Insurance Excess”.'],
  lamp: ['Light work', 'That was the last working streetlight in the borough.'],
  scaffold: ['Open plan', 'The builders can start again on Monday.'],
  shelter: ['Bus stop', 'It used to be.'],
  pump: ['Full service', 'Would you like a receipt?'],
  speed: ['Speed limit', 'There’s no sign of it now.'],
  board: ['Ad blocker', 'Finally, a genuinely useful invention.'],
  bench: ['Take a seat', 'No, not literally.'],
  barrier: ['Roadworks', 'Astonishing. Someone’s actually working.'],
  crate: ['Citrus delivery', 'The oranges have been distributed. Locally.'],
  cart: ['Shopping trolley', 'It has found its own way home.'],
  drum: ['Cable drum', 'Broadband is now rolling out.'],
}
const dents = {
  signal: ['Minor adjustment', 'It points somewhere else now.'],
  lamp: ['Bent lamp post', 'It was like that when we got here.'],
  board: ['Creased advert', 'The model now looks slightly surprised.'],
  shelter: ['Dented shelter', 'The timetable is unaffected. It was already wrong.'],
  pump: ['Dented pump', 'Unleaded, lightly crumpled.'],
}
class Game {
  async init() {
    lockGestures()
    this.settings = preferences()
    this.tilt = new Tilt(this.settings, () => this.tiltChanged())
    this.awake = new Awake()
    if (location.hash === '#baba') this.settings.baby = true
    this.applyLanguage()
    const fonts = [
      'italic 900 50px Barlow',
      '700 40px "Barlow Condensed"',
      'italic 800 24px "Barlow Condensed"',
      '55px Anton',
    ]
    await new Promise(resolve => requestAnimationFrame(resolve))
    await Promise.all([R.init(), ...fonts.map(f => document.fonts.load(f, 'ABC ÁÉÍÓÖŐÚÜŰ áéíóöőúüű'))])
    await finished(0.03)
    this.stage = new Stage()
    await this.stage.init(done => finished(0.03 + 0.37 * done))
    this.quality(this.settings.quality)
    const sim = (this.sim = new Physics()),
      stage = this.stage
    this.city = new City(stage, sim)
    sim.step()
    await finished(0.41)
    this.fx = new Effects(stage, sim)
    this.props = new Props(stage, sim, this.city, this.fx)
    await finished(0.42)
    this.traffic = new Traffic(stage, sim, this.fx)
    this.ledger = new Ledger()
    this.controls = new Controls()
    this.walls = new Map()
    // Water on the ground from broken hydrants: { x, z, r, until }.
    this.puddles = []
    sim.wetness = (x, z) => {
      let w = this.weather?.underfoot() ?? 0
      for (const p of this.puddles) {
        const d = Math.hypot(x - p.x, z - p.z)
        if (d < p.r && sim.time < p.until) w = Math.max(w, Math.min(1, (p.r - d) / 2.5))
      }
      return w
    }
    this.slow = { until: 0, ready: 0, scale: 1 }
    this.crowd = new Crowd(stage, sim, this.city, this.traffic, this.fx)
    this.audio = new AudioRig(this.settings)
    this.weather = new Weather(stage, sim, text => this.hud.ticker(text, 3.4))
    this.hud = new Hud(this.city)
    this.menu = new Menu(this)
    this.guard = guardBack(this)
    this.replay = new Replay(this)
    this.dev = new DevHud(this)
    this.faults = 0
    this.watchDevice()
    this.keys = {}
    this.clearInputs()
    this.t = 0
    this.fps = 60
    this.acc = 0
    this.sampling = 0
    this.frames = 0
    this.lastMessage = 0
    this.flash = 0
    this.snap = true
    this.damage = 0
    this.objects = 0
    this.wrecks = 0
    this.best = 0
    this.arrest = 0
    this.escape = 0
    this.heat = 0
    this.tier = 0
    this.paused = false
    this.lastOffence = -100
    this.redUntil = 0
    this.behaviour = 'stopped'
    this.cooling = this.evaded = false
    this.seen = false
    this.reportAt = 0
    this.changeCar(0, true)
    this.hud.translate(this)
    this.city.update(this.car.pos, true)
    this.crowd.spawn(this.car.pos)
    this.bindWorld()
    if (this.settings.baby) this.setBaby(true)
    else this.syncSettings()
    this.model.update(0)
    stage.follow(this.car, dt, false, true)
    const samples = [
      ...this.traffic.render.wreckParts(),
      ...this.fx.looseParts(Object.values(this.model.panels)),
    ]
    const rehearsed = this.hud.rehearse()
    await stage.prepare(samples, done => nextFrame(0.43 + 0.57 * done))
    rehearsed()
    // Keys and buttons work from here on, not while the city is being built.
    this.bindControls()
    this.tilt.restore().then(needsTap => (this.askFirst = needsTap))
    this.prev = performance.now()
    this.animate = this.animate.bind(this)
    requestAnimationFrame(this.animate)
  }
  quality(level) {
    const stage = this.stage
    this.settings.quality = level
    stage.quality = level
    stage.scale = 1
    stage.resize()
    if (this.car) {
      this.traffic.limit(this.car.pos)
      this.crowd.limit(this.car.pos)
    }
  }
  applyLanguage() {
    setLanguage(this.settings.language, this.settings.baby)
    document.documentElement.lang = language
    document.title = 'MAYHEM CITY 2 — ' + t(this.settings.baby ? 'Baby mode' : tagline)
    $('#boot i').setAttribute('aria-label', t('Loading'))
    $('#boot span').textContent = t(
      this.settings.baby ? 'GETTING THE STARS READY' : 'LOWERING LOCAL PROPERTY VALUES'
    )
    this.city?.translate()
    this.hud?.translate(this)
  }
  toggleLanguage() {
    this.settings.language = language === 'hu' ? 'en' : 'hu'
    this.applyLanguage()
    save(this.settings)
  }
  setBaby(enabled) {
    if (!enabled && location.hash === '#baba') location.hash = ''
    this.settings.baby = this.sim.baby = enabled
    document.body.classList.toggle('baby', enabled)
    this.hud.clearMessages()
    if (enabled) {
      this.trail ??= new StarTrail(this.stage)
      this.heat = this.tier = this.arrest = this.escape = 0
      this.lastOffence = -100
      this.seen = this.cooling = this.evaded = false
      this.flash = this.stage.shake = 0
      this.flight = this.drift = 0
      this.repair(true)
      this.fx.clearDebris()
      this.audio.clearEffects()
      this.hud.event('Star hunt', 'Drive through the golden stars!', 0, 3.8)
    } else {
      this.trail?.hide()
      this.stranded = 0
    }
    this.traffic.setMode(this.car.pos)
    this.crowd.resetReactions()
    this.applyLanguage()
    this.syncSettings()
  }
  collect(count) {
    const prize = count % 5 === 0
    const pitch = [523, 587, 659, 784, 880][(count - 1) % 5]
    this.audio.note(pitch, pitch, 0.44, 0.23)
    this.audio.note(pitch * 1.5, pitch * 1.5, 0.36, 0.16, 'sine', 0.1)
    if (prize) this.audio.note(1046, 1046, 0.65, 0.22, 'sine', 0.22)
    if (count === 1 || prize)
      this.hud.event(
        count === 1 ? 'Your first star!' : () => number(count) + ' ' + t('stars!'),
        pick(['Well done!', 'What a lovely drive!', 'You’re a star!']),
        0,
        1.95
      )
  }
  syncSettings() {
    const pref = this.settings
    this.stage.lighting(pref.dusk)
    this.stage.flashing = pref.flashing && !pref.baby
    this.stage.motion = pref.shake && !pref.baby
    $('#audio').innerHTML = icon(pref.sound ? 'sound' : 'mute')
    $('#audio').setAttribute('aria-pressed', String(pref.sound))
    if (!pref.adaptive && this.stage.scale !== 1) {
      this.stage.scale = 1
      this.stage.resize()
    }
    this.audio.fade(this.paused)
    save(pref)
  }
  toggleSound() {
    this.settings.sound = !this.settings.sound
    if (this.settings.sound) this.audio.start()
    this.syncSettings()
  }
  changeCar(index, first = false) {
    const old = this.car
    let { x, z, y, yaw } = first
      ? spawn
      : { x: old.pos.x, z: old.pos.z, y: old.pos.y - old.s.com + 0.11, yaw: old.yaw }
    if (old) {
      this.model.dispose()
      this.sim.remove(old.body)
    }
    const car = (this.car = new Car(this.sim, index, x, z, y, yaw))
    this.model = new PlayerModel(this.stage.scene, this.stage.art, car)
    this.snap = true
    this.stranded = 0
    this.flight = 0
    this.drift = 0
    this.drifts = 0
    car.lid = 'player'
    car.label = 'Player'
    car.assist = this.settings.assist
    car.onScrape = (local, pt) => {
      if (this.settings.baby) return
      this.fx.burst(pt, 'sparks', 4, 3.2, undefined, car.vel)
      this.audio.scrape?.(Math.min(1, car.kph / 90))
    }
    car.onImpact = (local, pt, dv, n, other, handle) => {
      this.replay?.impact(this.sim.time, dv)
      this.model.impact(local, dv, (id, panel) => this.fx.detach(car, id, panel), n)
      this.stage.shake = !this.settings.baby && this.settings.shake ? Math.min(0.33, dv * 0.023) : 0
      this.flash = !this.settings.baby && this.settings.flashing ? Math.min(0.85, dv * 0.055) : 0
      this.audio.crash(Math.min(1, dv * 0.11), dv > 6)
      this.fx.burst(pt, 'sparks', clamp(dv * 3, 5, 60), 6.4, undefined, car.vel)
      if (dv > 5.2) this.fx.burst(pt, 'glass', Math.min(52, Math.ceil(dv * 2.7)), 5)
      if (!other && dv > 4 && !this.settings.baby)
        this.ledger.record('hit', this.wall(handle), car, pt, { t: this.sim.time, amount: dv * 18 })
      this.carMessage(dv)
    }
    if (!first) this.hud.event(car.s.name, () => t(car.s.type) + ' • ' + number(car.s.mass) + ' kg')
  }
  // Buildings and fixed walls, one ledger object per collider.
  wall(handle) {
    let w = this.walls.get(handle)
    if (!w) {
      w = {
        kind: 'wall',
        type: 'wall',
        lid: 'wall:' + handle,
        value: 400,
        label: 'Building',
        meaningful: false,
      }
      this.walls.set(handle, w)
    }
    return w
  }
  // Report a pulling suspension or a leaking radiator only when it is true.
  carMessage(dv) {
    const c = this.car
    if (this.settings.baby || dv < 5) return
    const pull = c.pull
    if (c.leak > 0.05 && !this.leakNoted) {
      this.leakNoted = true
      this.hud.ticker('Radiator holed. Power fades as it boils. R repairs it.', 3)
    } else if (Math.abs(pull) > 0.035 && Math.sign(pull) !== this.pullNoted) {
      this.pullNoted = Math.sign(pull)
      this.hud.ticker(
        pull > 0 ? 'Suspension bent: pulls to the left.' : 'Suspension bent: pulls to the right.',
        2.6
      )
    }
  }
  // The ledger reports every recorded event. Billed events raise the heat
  // and show the caption; the replay collects them too.
  onLedger(e) {
    this.replay?.mark(e)
    if (e.style || !e.billed) return
    const type = e.subject.type
    let title, joke
    if (e.subject.kind === 'traffic') {
      if (type === 'police') {
        title = 'Budget cuts'
        joke = 'Another patrol car has taken early retirement.'
      } else if (e.kind === 'hit') {
        title = 'Second opinion'
        joke = 'Still a write-off.'
      } else {
        title = type === 'taxi' ? 'Fare enough' : 'Fender bender'
        joke = pick([
          'That’ll buff out. With a new car.',
          'A text-book example of queue jumping.',
          'Do exchange details. Preferably before they fall off.',
        ])
      }
    } else if (type === 'wall') {
      title = 'Urban planning'
      joke = 'That wall has right of way. Fascinating.'
    } else if (e.kind === 'dent') [title, joke] = dents[type] || ['Dented', 'It adds character.']
    else [title, joke] = comments[type] || ['Public service', 'You’ll be hearing from the council.']
    this.charge(e.billed, title, joke, e)
  }
  bindWorld() {
    const { traffic, crowd, props, audio } = this
    this.ledger.on(e => this.onLedger(e))
    props.onDamage = (it, o, kind, pt, fraction) => {
      if (this.settings.baby) return
      const e = this.ledger.record(kind, it, o, pt, { t: this.sim.time, fraction })
      it.cause = e.root === 'player'
    }
    props.onActivate = it => {
      if (it.market || movable.has(it.type)) this.ledger.watch(it)
    }
    traffic.onSwerve = (it, cause) => {
      if (this.settings.baby || !cause) return
      this.ledger.record('swerve', it, cause, new V(it.x, it.y + 1, it.z), { t: this.sim.time })
      if (Math.hypot(it.x - this.car.pos.x, it.z - this.car.pos.z) < 70) {
        this.hud.comic(new V(it.x, it.y + 2.4, it.z), pick(['HONK!', 'SCREECH!', 'OI!']), true)
        audio.horn?.(0.5)
      }
    }
    const outages = (this.outages = new Set())
    traffic.isSignalDown = (x, z, v) => outages.has([x, z, v].join())
    props.onBreak = it => {
      if (it.type === 'signal') outages.add([it.cx, it.cz, it.vertical].join())
      if (it.type === 'hydrant') this.puddles.push({ x: it.x, z: it.z, r: 7, until: this.sim.time + 90 })
      // In Baby mode a seat can break, but its occupant leaves it safely.
      if (this.settings.baby) {
        if (it.cause) audio.crash(0.64, ['glass', 'shelter'].includes(it.type))
        return
      }
      // A displaced chair or service desk gives its occupant the same
      // bounce and recovery as a pavement contact.
      if (it.sitter && it.body && !it.sitter.doll) {
        const velocity = it.body.linvel()
        if (Math.hypot(velocity.x, velocity.z) > 2.4) {
          const person = it.sitter
          crowd.throw(person, velocity)
          if (it.cause) crowd.onBump(person)
        }
      }
      if (!it.cause) return
      this.objects++
      if (['post', 'hydrant', 'meter', 'fruit', 'paint', 'scaffold'].includes(it.type)) {
        this.hud.comic(
          new V(it.x, 2.1, it.z),
          {
            post: 'WHOOSH!',
            hydrant: 'SPLOSH!',
            meter: 'KA-CHING!',
            fruit: 'SPLAT!',
            paint: 'SPLOT!',
            scaffold: 'CLANG!',
          }[it.type],
          true
        )
      }
      audio.crash(0.64, ['glass', 'shelter'].includes(it.type))
    }
    props.onPaint = (p, color) => {
      if (this.car.pos.distanceTo(p) < 6) this.model.lacquer.color.set(color)
      for (let it of traffic.all) if (Math.hypot(it.x - p.x, it.z - p.z) < 6) it.color = color
    }
    traffic.onWreckHit = (dv, it, o, p) => {
      if (this.settings.baby) return
      this.ledger.record('hit', it, o, p, { t: this.sim.time, amount: Math.min(350, dv * 12) })
    }
    traffic.onCrash = (it, other, j, p, quiet) => {
      if (this.settings.baby) {
        if (it.cause && !quiet) audio.crash(0.8, j > 7000)
        return
      }
      // A vehicle that ran into a wall while dodging carries its own chain.
      // A patrol that rams the player pays for its own car.
      const trigger = it.fault
        ? { kind: 'traffic', type: 'police', cop: true, lid: it.lid }
        : other || { kind: 'wall', type: 'wall', lid: 'wall', chain: it.chain, meaningful: false }
      const amount =
        it.type === 'police'
          ? 2200
          : it.type === 'bus' || it.type === 'truck'
            ? 1380
            : small(it.type)
              ? 360
              : 725
      const e = this.ledger.record('crash', it, trigger, p || new V(it.x, it.y, it.z), {
        t: this.sim.time,
        amount,
      })
      it.cause = e.root === 'player'
      if (quiet) {
        if (it.cause) audio.crash(0.6, j > 7000)
        return
      }
      if (small(it.type) || it.type === 'police') crowd.spill(it, new V().copy(it.body.linvel()))
      if (it.type === 'police') {
        if (!it.cause) return
        this.wrecks++
        if (it.cop) audio.radio()
        this.reportAt = this.sim.time + 2
      } else if (it.cause) audio.crash(0.8, j > 7000)
    }
    crowd.onBump = p => {
      if (!this.car.hasDriven && !this.tier) return
      audio.boing()
      this.hud.comic(new V(p.x, p.y + 2.35, p.z), pick(['BOING!', 'OOF!', 'SPROING!', 'PLOP!']), true)
      const lines = {
        pizza: 'Delivery in thirty seconds or it’s airborne.',
        phone: 'Still typing…',
        jogger: 'A new personal best.',
        suit: 'Flew business class.',
        police: 'An officer has been elevated to a senior position.',
      }
      // People are not property: no bill and no points, but the police notice.
      this.charge(0, 'Mind the gap', lines[p.role] || 'Ten for the dismount. Two for parking.', null, 175)
    }
    crowd.onHedge = bush => {
      if (Math.hypot(bush.x - this.car.pos.x, bush.z - this.car.pos.z) < 30)
        this.hud.comic(new V(bush.x, 2.27, bush.z), pick(['Topiary!', 'Privet parking.', 'Leaf me here.']))
    }
    crowd.onTalk = p => {
      if (this.settings.baby) {
        this.hud.comic(
          new V(p.x, p.y + 2.01, p.z),
          pick(['Hello there!', 'Have a lovely day!', 'Happy travels!'])
        )
        return
      }
      const line = pick([
        'Lovely day for a diversion.',
        'That’ll be the 8.15.',
        'I give that lamp five minutes.',
        'Has the bus gone?',
        'Wasn’t there a shop here?',
        'You call that parking?',
      ])
      this.hud.comic(new V(p.x, p.y + 2.01, p.z), line)
    }
    crowd.onRecover = p => {
      if (Math.hypot(p.x - this.car.pos.x, p.z - this.car.pos.z) < 28)
        this.hud.comic(
          new V(p.x, p.y + 1.4, p.z),
          pick([
            'I was using that pavement!',
            'Just had this suit pressed.',
            'Expect a very firm email.',
            'Does this count towards my steps?',
            'Bit rude.',
          ])
        )
    }
  }
  charge(amount, title, joke, event = null, severity = amount) {
    if (this.settings.baby) return
    const now = this.sim.time
    if (!event && amount > 0) this.ledger.direct(amount)
    this.damage = this.ledger.bill
    this.heat = offence(this.heat, severity, now - this.lastOffence)
    this.evaded = false
    this.lastOffence = now
    this.escape = 0
    this.tier = levelOf(this.heat)
    this.traffic.report(this.car, this.tier)
    if (now - this.lastMessage > 0.48 || amount > 1400) {
      this.hud.event(title, joke, amount)
      this.lastMessage = now
    }
  }
  // With a patrol watching there is no mechanic and no way out through the map.
  // A driver whom nobody comes to fetch is let go after a while.
  get watched() {
    return (
      !this.settings.baby &&
      this.tier >= 2 &&
      (this.arrest > 0 || (this.traffic.inSight && this.stranded < 12))
    )
  }
  refused() {
    if (this.watched) this.hud.ticker('Not while the police can see you.', 2)
    return this.watched
  }
  repair(silent = false) {
    this.car.repair()
    this.model.repair()
    this.leakNoted = false
    this.pullNoted = 0
    this.stranded = 0
    if (!silent) {
      this.hud.event(
        'Fully repaired',
        this.settings.baby ? 'Happy travels!' : 'The mechanic would rather not know.'
      )
      this.audio.note(390, 768, 0.26, 0.12, 'triangle')
    }
  }
  recover() {
    const pos = this.car.pos
    let point = roadPoint(pos.x, pos.z)
    this.transport({ ...point, ...this.traffic.clearRoad(point) })
    this.repair(true)
    this.hud.event(
      'Back on the road',
      this.settings.baby ? 'Happy travels!' : 'Excellent. Let’s see how long that lasts.'
    )
  }
  transport({ x, z, y = 0, yaw = 0 }) {
    this.redUntil = 0
    this.car.reset(x, z, y, yaw)
    this.traffic.arrive(this.car)
    this.flight = this.drift = 0
    this.stage.orbit = 0
    this.stage.pitch = 0
    this.snap = true
    this.arrest = 0
    this.crowd.tick = 0.37
  }
  travel(point) {
    this.hud.guide()
    this.transport({ ...point, ...this.traffic.clearRoad(point) })
    this.city.update(this.car.pos, true)
    this.crowd.populate(this.car)
    this.repair(true)
    this.hud.event(point.name, point.type)
  }
  // Slow motion: up to five seconds, then twenty seconds to recharge. Not
  // available while the police are watching.
  slowMotion() {
    const s = this.slow,
      now = this.sim.time
    if (!this.settings.slowmo || this.settings.baby) return
    if (s.until > now) {
      s.until = now
      s.ready = now + 20
      return
    }
    if (this.tier >= 2 || this.traffic.cops.length)
      return this.hud.ticker('No slow motion during a pursuit.', 1.6)
    if (now < s.ready)
      return this.hud.ticker(() => t('Slow motion recharging') + ' · ' + Math.ceil(s.ready - now) + ' s', 1.4)
    s.until = now + 5
    s.ready = now + 25
    this.hud.ticker('Slow motion', 1)
  }
  restart() {
    this.heat = 0
    this.tier = 0
    this.escape = 0
    this.arrest = 0
    this.evaded = this.cooling = false
    this.lastOffence = -100
    this.seen = this.boxed = this.car.pinned = false
    this.spot = null
    this.traffic.standDown()
    for (let o of this.traffic.vehicles) o.cause = false
    for (let o of this.props.active) o.cause = false
    for (let o of this.sim.entities.values()) if (o.kind === 'debris') o.cause = false
    this.damage = this.objects = this.wrecks = this.best = 0
    this.ledger.reset()
    this.transport({ ...spawn, ...this.traffic.clearRoad(spawn) })
    this.repair(true)
    this.hud.event('Released', 'Try to look sorry on the way out.')
  }
  pursuit(h) {
    const c = this.car,
      time = this.sim.time
    if (!this.tier) return
    const t = this.traffic
    // Has the car got anywhere in the last few seconds?
    const spot = (this.spot ??= { x: 0, z: 0, since: 0 })
    if (Math.hypot(c.pos.x - spot.x, c.pos.z - spot.z) > 7)
      Object.assign(spot, { x: c.pos.x, z: c.pos.z, since: time })
    c.pinned = time - spot.since > 2.6
    const rate = arrestRate(c, t.cops)
    const report = t.lastKnown
    const leftScene = report && Math.hypot(c.pos.x - report.x, c.pos.z - report.z) > 24
    const quiet = time - this.lastOffence
    if (t.inSight) this.seen = true
    // Wriggling between bumpers wins some time, not a fresh start.
    this.boxed = t.cops.some(o => o.slot != null && Math.hypot(o.x - c.pos.x, o.z - c.pos.z) < 8)
    this.escape = !t.inSight && quiet > 3 && leftScene && (this.seen || quiet > 12) ? this.escape + h : 0
    if (this.escape > escapeTime(this.tier)) {
      t.standDown()
      this.seen = false
      this.escape = 0
      this.arrest = 0
      this.evaded = true
      this.hud.event('Lost them', 'Apparently they’ve got proper crimes to deal with.')
    }
    this.behaviour = driving(this, c)
    const previous = this.heat
    this.heat = coolOff(
      this.heat,
      quiet,
      this.behaviour,
      this.evaded,
      // Waiting it out only works away from the scene and out of their sight.
      rate > 0 || (this.behaviour === 'stopped' && report && (t.inSight || !leftScene)),
      h
    )
    this.cooling = this.heat < previous
    this.tier = levelOf(this.heat)
    if (this.tier < 2 && t.lastKnown) {
      this.arrest = 0
      t.standDown()
      this.seen = false
      this.escape = 0
      this.hud.event('Patrol recalled', 'The council appreciates your sudden interest in road safety.')
    }
    if (!this.tier) {
      this.arrest = 0
      this.evaded = this.cooling = false
      this.hud.event('All clear', 'Your licence lives to disappoint another day.')
      return
    }
    this.arrest =
      rate && this.tier >= 2 ? this.arrest + rate * h : Math.max(0, this.arrest - h * (this.boxed ? 0.6 : 2))
    if (this.arrest >= arrestTime) {
      this.outcome = pick(suspension)
      this.menu.open(5)
    } else if (t.inSight && time > this.reportAt) {
      this.audio.radio()
      this.hud.ticker(pick(dispatch), 4.3)
      this.reportAt = time + 9 + Math.random() * 7
    }
  }
  // Tilt data has started or stopped, or permission was refused.
  tiltChanged() {
    this.hud?.steering(this.tilt.active)
    if (this.menu?.index === 4) this.menu.open(4)
    else if (this.tilt.problem && !this.paused) this.hud?.ticker('No tilt data. Steer with the arrows.', 3)
  }
  clearInputs() {
    this.keys = {}
    for (const clear of this.releases || []) clear()
    // Start from the way the phone is held now, not from before the pause.
    this.tilt.value = 0
    this.controls?.reset()
    this.input = this.controls ? this.controls.input : { gas: 0, brake: 0, steer: 0, hand: false }
    this.pad = null
    this.drag = null
    document.querySelectorAll('.held').forEach(el => el.classList.remove('held'))
  }
  action(code) {
    const { menu, stage } = this
    if (this.replay?.active) return this.replay.key(code)
    if (code === 'KeyT' && this.replay?.ready && (!this.paused || menu.index === 0)) {
      this.replay.open()
      return
    }
    if (this.paused) {
      if (menu.index === 5) {
        if (['Enter', 'Space'].includes(code)) {
          this.restart()
          menu.close()
        }
        return
      }
      if (
        code === 'Escape' ||
        code === 'KeyP' ||
        (code === 'KeyM' && menu.index === 2) ||
        (code === 'KeyV' && menu.index === 1)
      )
        menu.close()
      else if (code === 'KeyV') menu.open(1)
      else if (code === 'KeyM') menu.open(2)
      return
    }
    switch (code) {
      case 'KeyC':
        stage.mode = (stage.mode + 1) % 4
        this.snap = true
        this.hud.ticker(['Chase camera', 'High camera', 'Bonnet camera', 'Low camera'][stage.mode], 1.2)
        break
      case 'KeyR':
        if (!this.refused()) this.repair()
        break
      case 'KeyF':
        if (!this.refused()) this.recover()
        break
      case 'KeyV':
        menu.open(1)
        break
      case 'KeyM':
        menu.open(2)
        break
      case 'Escape':
      case 'KeyP':
        menu.open()
        break
      case 'KeyB':
        this.toggleSound()
        break
      case 'KeyL':
        this.settings.dusk = !this.settings.dusk
        this.syncSettings()
        this.hud.ticker(this.settings.dusk ? 'Blue hour' : 'Daylight', 1.2)
        break
      case 'KeyH':
        this.audio.horn()
        if (!this.settings.baby) this.traffic.panic(this.car.pos)
        break
      case 'KeyQ':
        this.slowMotion()
        break
      case 'F2':
        this.settings.devHud = !this.settings.devHud
        this.syncSettings()
        break
    }
  }
  bindControls() {
    const stage = this.stage,
      canvas = stage.renderer.domElement
    const aliases = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' }
    window.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return
      if (
        (e.code === 'Space' || e.code === 'Enter') &&
        this.paused &&
        document.activeElement?.tagName === 'BUTTON'
      )
        return
      if (e.code === 'Space' || e.code === 'F2' || e.code.startsWith('Arrow')) e.preventDefault()
      if (e.repeat) return
      this.audio.start()
      const code = aliases[e.code] || e.code
      this.keys[code] = true
      this.action(code)
    })
    window.addEventListener('keyup', e => (this.keys[aliases[e.code] || e.code] = false))
    window.addEventListener('blur', () => this.clearInputs())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.paused && this.t > 6) this.menu.open()
      this.prev = performance.now()
    })
    tap($('#pause'), () => this.menu.open())
    tap($('#language'), () => this.toggleLanguage())
    tap($('#audio'), () => this.toggleSound())
    tap($('#mapOpen'), () => this.menu.open(2))
    for (const el of document.querySelectorAll('button[data-trigger]'))
      tap(el, () => this.action('Key' + el.dataset.trigger))
    document.addEventListener('pointerdown', () => this.audio.start(), { passive: true })
    // For touch, only the end of a tap may start sound or lock the screen on.
    document.addEventListener('pointerup', () => {
      this.audio.start()
      if (this.paused) return
      this.awake.set(true)
      this.guard()
    })
    this.releases = [...document.querySelectorAll('button[data-press]')].map(el => {
      const code = el.dataset.press
      return hold(
        el,
        () => {
          this.keys[code] = true
          el.classList.add('held')
          this.action(code)
        },
        () => {
          this.keys[code] = false
          el.classList.remove('held')
        }
      )
    })
    // One finger looks around. Another one takes over instead of mixing in.
    canvas.onpointerdown = e => {
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      capture(canvas, e)
    }
    canvas.onpointermove = e => {
      if (this.drag?.id !== e.pointerId) return
      stage.orbit -= (e.clientX - this.drag.x) * 0.007
      stage.pitch = clamp(stage.pitch + (e.clientY - this.drag.y) * 0.003, -0.204, 0.51)
      stage.orbitTimer = 1.22
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        e => {
          if (this.drag?.id === e.pointerId) this.drag = null
        }
    window.addEventListener('pointermove', () => {
      document.body.classList.remove('idle')
      this.pointer = performance.now()
    })
  }
  // Read the controller once per frame. Keyboard ramps run in the fixed step.
  readInput(h) {
    this.tilt.update(h)
    this.padLook = false
    this.pad = null
    const pad = navigator.getGamepads?.()[0]
    if (pad && pad.mapping === 'standard') {
      const a = pad.axes[0]
      this.pad = {
        steer: Math.abs(a) > 0.12 ? (-Math.sign(a) * (Math.abs(a) - 0.12)) / 0.88 : 0,
        gas: pad.buttons[7].value,
        brake: pad.buttons[6].value,
        hand: pad.buttons[0].pressed,
      }
      this.padLook = pad.buttons[3].pressed
    }
  }
  // Moving loose objects that drivers should react to.
  hazards() {
    const list = this.traffic.obstacles
    list.length = 0
    for (const it of this.props.active) {
      const b = it.body
      if (!b || b.isSleeping()) continue
      const v = b.linvel()
      if (v.x * v.x + v.z * v.z < 0.8) continue
      const p = b.translation()
      list.push({ x: p.x, y: p.y - 0.5, z: p.z, vx: v.x, vz: v.z, r: radius[it.type] ?? 0.6, entity: it })
    }
  }
  step() {
    const c = this.car
    // Test hook: a scripted driver sets keys at fixed steps.
    this.pilot?.(this)
    this.controls.update(this.keys, dt, this.pad, this.tilt.value)
    if (this.traffic.tick % 5 === 0) this.hazards()
    if (this.settings.baby && this.input.hand)
      c.tick({ gas: 0, brake: 0, steer: this.input.steer, hand: false })
    else c.tick(this.input)
    const t0 = performance.now()
    this.traffic.step(dt, c, this.tier, this.evaded || this.escape > 0, this.crowd.people)
    this.crowd.step(dt, c)
    const t1 = performance.now()
    this.props.step(dt)
    this.sim.step()
    this.dev.time('ai', t1 - t0)
    this.dev.time('physics', performance.now() - t1)
    this.dev.acc.steps++
    this.dev.acc.events += this.sim.events || 0
    c.read()
    if (!this.settings.baby) this.ledger.scan(this.sim, this.sim.time)
    this.replay?.record()
    const outside = c.pos.y < -5.3 || c.pos.x < -849 || c.pos.x > 624 || Math.abs(c.pos.z) > 736
    if (this.settings.baby) {
      const stuck = c.up.y < 0.42 || (c.kph < 2 && (this.input.gas || this.input.brake))
      this.stranded = stuck ? this.stranded + dt : 0
      if (outside || this.stranded > (c.up.y < 0.42 ? 0.65 : 2.5)) this.recover()
      this.crowd.crossing.step(this.crowd, c, dt)
      this.trail.step(c, this.sim.time, count => this.collect(count))
      return
    }
    this.best = Math.max(this.best, c.kph)
    if (c.air > 0.1) {
      if (!this.flight) this.takeoff = c.pos.clone()
      this.flight = c.air
    } else if (this.flight > 0.35) {
      const seconds = this.flight
      const metres = this.takeoff ? Math.hypot(c.pos.x - this.takeoff.x, c.pos.z - this.takeoff.z) : 0
      this.ledger.noteJump(seconds, metres)
      if (c.up.y > 0.4 && c.damage < 100) this.ledger.style('jump', Math.round(seconds * 150), this.sim.time)
      if (this.hud.notice < 0.3 && c.up.y > 0.4)
        this.hud.event(
          () => decimal(seconds) + ' ' + t('s airborne'),
          pick([
            'The airport would like a word.',
            'Cabin crew, doors to manual.',
            'No boarding pass. No problem.',
          ]),
          0,
          2.25
        )
      this.flight = 0
    } else this.flight = 0
    if (c.grounded > 1 && c.kph > 32 && Math.abs(c.speed) < c.kph * 0.259 && c.sliding > 0.44)
      this.drift += Math.abs(c.speed) * dt
    else if (this.drift > 0) {
      if (this.drift > 8) this.ledger.style('drift', Math.round(this.drift * 6), this.sim.time)
      if (this.drift > 8 && this.hud.notice < 0.2) {
        const metres = Math.round(this.drift)
        this.hud.event(() => number(metres) + ' ' + t('m drift'), 'Parallel parking, broadly speaking.', 0, 2)
      }
      this.drift = 0
    }
    this.stranded = c.kph < 3 ? this.stranded + dt : 0
    if (outside) {
      this.recover()
      this.hud.event('Unexpected ferry', 'The brochure was quite clear about buoyancy.')
    }
    if (c.damage === 100 && this.hud.notice <= 0)
      this.hud.ticker(
        this.watched
          ? 'Engine sulking. No mechanic while the police can see you.'
          : 'Engine sulking. Press R to repair or F to recover.',
        1
      )
    else if (c.up.y < 0.3 && this.stranded > 1.3)
      this.hud.ticker('Wheels usually go underneath. Press F to recover.', 1.4)
    this.pursuit(dt)
  }
  adapt(h) {
    this.frames++
    this.sampling += h
    if (this.sampling > 2.3) {
      this.fps = this.frames / this.sampling
      this.frames = 0
      this.sampling = 0
      if (this.settings.adaptive) {
        const old = this.stage.scale
        if (this.fps < 41) this.stage.scale = Math.max(0.6, old - 0.1)
        else if (this.fps > 56) this.stage.scale = Math.min(1, old + 0.04)
        if (this.stage.scale !== old) this.stage.resize()
      }
    }
  }
  // A device loss or a repeated error in the frame loop stops the game
  // with a visible message instead of a silent freeze.
  watchDevice() {
    const renderer = this.stage.renderer
    renderer.onDeviceLost = info =>
      this.halt('The graphics device was lost', info?.message || info?.reason || '')
    renderer.domElement.addEventListener('webglcontextlost', e => {
      e.preventDefault()
      this.halt('The graphics device was lost', 'WebGL context lost')
    })
  }
  halt(title, detail) {
    if (this.halted) return
    this.halted = true
    console.error(title, detail)
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="halt"><section><h2>${t(title)}</h2><p>${t('Reload the page to carry on.')}</p><pre></pre><button class="action main" onclick="location.reload()">${t('Reload')}</button></section></div>`
    )
    document.querySelector('#halt pre').textContent = String(detail).slice(0, 400)
  }
  animate(now) {
    // Schedule the next frame first, so one bad frame cannot stop the loop.
    if (!this.halted) requestAnimationFrame(this.animate)
    try {
      this.frame(now)
      this.faults = 0
    } catch (err) {
      console.error(err)
      if (++this.faults >= 3) this.halt('The game stopped after an error', err?.stack || err)
    }
  }
  frame(now) {
    this.dev.frame(now - this.prev)
    const h = clamp((now - this.prev) / 1000, 0.0001, 0.12)
    this.prev = now
    this.dev.update(now)
    if (this.replay?.active) {
      this.replay.frame(h)
      return
    }
    if (!this.paused) {
      this.t++
      this.readInput(h)
      const slow = this.slow.until > this.sim.time && !this.tier
      this.slow.scale = slow ? 0.3 : 1
      this.acc += h * this.slow.scale
      const { car: c, traffic, stage, fx, crowd, sim } = this
      this.city.update(c.pos)
      this.props.update(c.pos, h)
      while (this.acc + 1e-8 >= dt && !this.paused) {
        this.step()
        this.acc -= dt
      }
      let ground = 0
      for (let w of c.wheels)
        if (w.ground) {
          ground = w.point.y
          break
        }
      this.model.update(ground)
      const rear = this.padLook || !!this.keys.KeyX
      stage.follow(c, h, rear, this.snap, traffic.all)
      this.snap = false
      this.weather.update(h, c, ground)
      this.model.root.visible = stage.mode !== 2 || rear
      traffic.draw(c)
      crowd.rain = this.weather.now.rain
      crowd.draw(c)
      if (this.settings.baby) this.trail.draw(c, sim.time)
      fx.tyre(c, h)
      fx.spray(traffic.all, c, h, this.weather.underfoot())
      fx.update(h, c.pos, this.city.near)
      this.audio.update(
        c,
        traffic,
        this.input,
        traffic.inSight ? this.tier : 0,
        stage.camera,
        this.weather.now
      )
      this.flash = Math.max(0, this.flash - h * 2.6)
      this.hud.update(c, this, h)
      stage.draw()
      this.dev.rendered(stage.renderer.info.render)
      if (this.t === 3) $('#boot').classList.add('done')
      if (this.askFirst && this.t > 3) {
        this.askFirst = false
        this.menu.open()
      }
      if (c.kph > 5 && now - (this.pointer || 0) > 2000) document.body.classList.add('idle')
      this.adapt(h)
      window.stats = {
        t: this.t,
        gpu: !!stage.renderer.backend.isWebGPUBackend,
        draw: stage.renderer.info.render.drawCalls,
        fps: this.fps,
        traffic: traffic.all.length,
        active: this.props.active.size,
        kph: c.kph,
        p: c.pos,
        time: sim.time,
        damage: c.damage,
        baby: this.settings.baby,
        stars: this.trail?.total ?? 0,
        heat: this.heat,
        tier: this.tier,
        police: traffic.cops.length,
        pedestrians: crowd.people.length,
      }
    }
  }
}
const game = new Game()
game
  .init()
  .then(() => {
    // Tests and the benchmark reach the game object; players never need it.
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('bench')) window.game = game
    // Installable build only: the single-file version has no manifest.
    if (import.meta.env.PROD && window.isSecureContext && $('link[rel="manifest"]'))
      navigator.serviceWorker?.register('./sw.js').catch(err => console.info('No offline copy:', err.message))
  })
  .catch(err => {
    console.error(err)
    $('#boot span').textContent = t('Could not start the renderer. Enable hardware acceleration and reload.')
  })
