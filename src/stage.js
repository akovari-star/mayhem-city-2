import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import { T, half, canvas, pooled } from './kit.js'
import {
  Fn,
  If,
  equirectUV,
  float,
  luminance,
  materialColor,
  materialRoughness,
  mix,
  normalWorldGeometry,
  pass,
  positionWorld,
  reflector,
  screenUV,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { heavens, graphics, evening } from './surfaces.js'
import { V, clamp, damp, angle, R } from './sim.js'
import { fleet } from './fleet.js'
import { LampLight, LampNode } from './lamps.js'
export class Stage {
  // step(done) reports finished work to the loading bar.
  async init(step) {
    const gl = new URLSearchParams(location.search).has('gl')
    this.renderer = new T.WebGPURenderer({
      antialias: true,
      forceWebGL: gl,
      powerPreference: 'high-performance',
      alpha: false,
    })
    const renderer = this.renderer
    await renderer.init()
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    document.querySelector('#display').append(renderer.domElement)
    const scene = (this.scene = new T.Scene())
    const camera = (this.camera = new T.PerspectiveCamera(54, 1, 0.08, 1280))
    await step(0.35)
    const { sky, env } = (this.day = heavens())
    await step(0.55)
    // Rain clouds: the same sky, grey and low.
    this.clouds = uniform(0)
    this.gloom = uniform(new T.Color(0x9ba7b0))
    this.sky = texture(sky, equirectUV(normalWorldGeometry)).level(0)
    const cover = this.gloom.mul(luminance(this.sky.rgb).mul(0.62).add(0.5))
    scene.backgroundNode = mix(this.sky.rgb, cover, this.clouds)
    // Keep the environment texture identity stable. A new node would invalidate
    // every PBR shader when switching between daylight and dusk on WebGL2.
    scene.environment = canvas(2048, 1024, (ctx, w, h) => ctx.drawImage(env.image, 0, 0, w, h))
    scene.environment.mapping = T.EquirectangularReflectionMapping
    scene.environmentIntensity = 0.78
    scene.backgroundIntensity = 0.96
    scene.fog = new T.FogExp2(0xdce9f2, 0.00295)
    this.art = await graphics(done => step(0.55 + 0.45 * done))
    const road = this.art.road
    // Wet ground is darker and smoother. Puddles grow from the hollows of the
    // asphalt. Below street level, in tunnels and garages, it stays dry.
    this.damp = uniform(0)
    const damp = this.damp.mul(smoothstep(-1.6, -0.5, positionWorld.y))
    const hollow = texture(road.roughnessMap).level(4).g
    const puddle = smoothstep(0.3, 0.9, damp).mul(smoothstep(0.7, 0.8, hollow).oneMinus())
    const shine = mix(materialRoughness.mul(damp.mul(0.5).oneMinus()), float(0.05), puddle)
    const shade = damp.mul(0.36).add(puddle.mul(0.14)).oneMinus()
    for (const m of [road, this.art.pave]) m.colorNode = materialColor.mul(vec4(shade, shade, shade, 1))
    road.roughnessNode = shine
    this.art.pave.roughnessNode = materialRoughness.mul(damp.mul(0.55).oneMinus())
    const wet = new T.MeshStandardNodeMaterial()
    for (let k of [
      'map',
      'normalMap',
      'normalScale',
      'roughnessMap',
      'roughness',
      'metalness',
      'vertexColors',
      'colorNode',
      'roughnessNode',
    ])
      wet[k] = road[k]
    const mirror = reflector({ resolutionScale: 0.38, bounces: false })
    mirror.target.rotation.x = -half
    scene.add(mirror.target)
    // Rough parts of the aggregate scatter the image. Smooth wet patches
    // reflect the actual car, buildings, signals and police lights.
    const noise = texture(road.normalMap).rg.sub(0.5)
    const rough = mix(texture(road.roughnessMap).g.mul(damp.mul(0.42).oneMinus()), float(0.07), puddle)
    mirror.uvNode = screenUV.flipX().add(noise.mul(rough.mul(0.45).add(0.032)))
    wet.emissiveNode = mirror.rgb
      .mul(rough.oneMinus().pow(2.4).mul(0.46).add(0.012))
      .mul(positionWorld.y.abs().lessThan(0.05).select(1, 0))
    this.art.wet = wet
    this.sun = new T.DirectionalLight(0xffdeb1, 3.96)
    const sun = this.sun
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    Object.assign(sc, { near: 0.5, far: 330, left: -54, right: 54, bottom: -54, top: 54 })
    sc.updateProjectionMatrix()
    sun.shadow.normalBias = 0.026
    sun.shadow.bias = -0.0002
    sun.shadow.radius = 2
    this.hemi = new T.HemisphereLight(0xc8e3ff, 0xd4aba1, 0.8)
    this.headlamp = new T.SpotLight(0xffeed3, 0, 38, 0.51, 0.69, 1.48)
    scene.add(sun, sun.target, this.hemi, this.headlamp, this.headlamp.target)
    renderer.library.addLight(LampNode, LampLight)
    this.lamps = new LampLight()
    scene.add(this.lamps)
    this.lampposts = []
    this.dusk = false
    this.headlights = 0
    this.bounce = new T.DirectionalLight(0xffeed9, 0.48)
    this.bounce.position.set(1, 1, 1)
    scene.add(this.bounce)
    const post = (this.post = new T.PostProcessing(renderer))
    const scenePass = pass(scene, camera, { samples: 0 })
    const frame = scenePass.getTextureNode('output')
    const glow = bloom(frame, 0.175, 0.42, 1.18)
    const vignette = float(1.05).sub(uv().sub(0.5).length().pow(2).mul(0.46))
    this.basicPost = frame.add(glow).mul(vec4(vignette, vignette, vignette, 1))
    // At high speed the edges of the picture streak away from the road ahead.
    // The middle, with the car and the traffic to avoid, stays sharp.
    this.rush = uniform(0)
    const streaks = Fn(() => {
      const at = uv(),
        away = at.sub(0.5)
      const sum = frame.sample(at).toVar()
      If(this.rush.greaterThan(0.01), () => {
        const edge = smoothstep(0.2, 0.62, away.mul(vec2(1, 0.72)).length())
        const step = away.mul(edge).mul(this.rush).mul(-0.024)
        for (let i = 1; i < 6; i++) sum.addAssign(frame.sample(at.add(step.mul(i))))
        sum.divAssign(6)
      })
      return sum
    })()
    const occlusion = ao(scenePass.getTextureNode('depth'), null, camera)
    occlusion.resolutionScale = 0.57
    occlusion.radius.value = 0.83
    occlusion.samples.value = 10
    occlusion.thickness.value = 1.44
    const factor = occlusion.getTextureNode().r.mul(0.63).add(0.37)
    const dim = vignette.mul(factor)
    this.richPost = fxaa(streaks.add(glow).mul(vec4(dim, dim, dim, 1)))
    post.outputNode = this.richPost
    this.quality = 2
    this.scale = 1
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.yaw = 0
    this.orbit = 0
    this.pitch = 0
    this.mode = 0
    this.shake = 0
    this.fov = 54
    this.orbitTimer = 0
    this.closer = this.higher = 0
    this.motion = true
    this.fast = 0
    this.aim = new V()
    this.desired = new V()
  }
  lighting(dusk) {
    if (this.dusk === dusk) return
    this.dusk = dusk
    if (dusk && !this.evening) this.evening = evening()
    const { scene, art, sun, hemi, bounce } = this
    const { sky, env } = dusk ? this.evening : this.day
    this.sky.value = sky
    const panorama = scene.environment.image
    panorama.getContext('2d').drawImage(env.image, 0, 0, panorama.width, panorama.height)
    scene.environment.needsUpdate = true
    scene.environment.needsPMREMUpdate = true
    sun.color.setHex(dusk ? 0xff8440 : 0xffdeb1)
    hemi.color.setHex(dusk ? 0x798def : 0xc8e3ff)
    hemi.groundColor.setHex(dusk ? 0xbb6088 : 0xd4aba1)
    bounce.color.setHex(dusk ? 0x92acff : 0xffeed9)
    this.gloom.value.setHex(dusk ? 0x4d4763 : 0x9ba7b0)
    this.lamps.intensity = dusk ? 13 : 0
    for (const mat of [art.signs, pooled(art.signs)]) mat.emissiveIntensity = dusk ? 1.02 : 0.31
    for (const mat of art.facades) mat.emissiveIntensity = dusk ? 1.7 : 0
    this.weather()
  }
  // Everything the clouds change, on top of the time of day.
  weather({ clouds, damp } = { clouds: this.clouds.value, damp: this.damp.value }) {
    const { scene, dusk } = this
    this.clouds.value = clouds
    this.damp.value = damp
    // Drivers switch their lights on.
    this.headlights = dusk ? 1 : clouds > 0.55 ? 0.5 : 0
    this.sun.intensity = (dusk ? 1.25 : 3.96) * (1 - 0.82 * clouds)
    this.hemi.intensity = (dusk ? 0.76 : 0.8) * (1 + (dusk ? 0 : 0.5) * clouds)
    this.bounce.intensity = (dusk ? 0.35 : 0.48) * (1 - 0.3 * clouds)
    this.headlamp.intensity = dusk ? 138 : 60 * Math.max(0, clouds * 2 - 1)
    this.art.shop.emissiveIntensity = dusk ? 0.92 : 0.32 + 0.3 * clouds
    scene.environmentIntensity = (dusk ? 0.58 : 0.78) * (1 - 0.3 * clouds)
    scene.backgroundIntensity = dusk ? 1.24 : 0.96
    scene.fog.density = (dusk ? 0.00335 : 0.00295) * (1 + 1.1 * clouds)
    scene.fog.color.setHex(dusk ? 0x826994 : 0xdce9f2).lerp(haze.setHex(dusk ? 0x4a4560 : 0xa3aeb7), clouds)
  }
  resize() {
    const max = this.quality === 0 ? 1080 : this.quality === 1 ? 1620 : 2280
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 1.65, max / Math.max(innerWidth, innerHeight)) * this.scale
    )
    this.renderer.setSize(innerWidth, innerHeight)
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
  }
  // others: vehicles that may stand between the lens and the player.
  follow(c, dt, rear = false, snap = false, others = []) {
    const vel = Math.hypot(c.vel.x, c.vel.z),
      cam = this.camera
    const forward = c.yaw
    let yaw = forward
    if (vel > 4 && c.speed > 0)
      yaw += clamp(angle(Math.atan2(-c.vel.x, -c.vel.z) - forward), -0.95, 0.95) * 0.32
    if (c.up.y < 0.34) yaw = this.yaw
    if (snap) this.yaw = yaw
    this.yaw += angle(yaw - this.yaw) * (1 - Math.exp(-dt * 7.7))
    this.orbitTimer -= dt
    if (this.orbitTimer < 0) {
      this.orbit = damp(this.orbit, 0, 4.2, dt)
      this.pitch = damp(this.pitch, 0, 4.2, dt)
    }
    let a = this.yaw + this.orbit + (rear ? Math.PI : 0)
    let d = [7.15, 9.3, 1.16, 6.65][this.mode] + Math.min(vel * 0.011, 0.62)
    let height = [2.57, 4.63, 1.4, 1.51][this.mode] + (c.s.h - 1.39)
    const extra = cam.aspect < 1.28 ? Math.min(5, (1.28 - cam.aspect) * 4.7) : 0
    d += extra
    const hood = this.mode === 2 && !rear
    if (hood) {
      a = c.yaw
      d = -0.84
    }
    if (rear && this.mode === 2) {
      height = 2.4
      d = 6.2
    }
    let y = Math.max(c.pos.y - c.s.com, -3.9)
    if (!hood) {
      const [closer, higher] = this.clear(c, a, d, height, extra * 0.75, others)
      this.closer = snap ? closer : damp(this.closer, closer, 3.2, dt)
      this.higher = snap ? higher : damp(this.higher, higher, 3.2, dt)
      d -= this.closer
      height += this.higher
    }
    const speedFov = Math.min(vel * 0.198, 12),
      fov = [54, 58, 68, 61][this.mode] + speedFov
    this.fov = snap ? fov : damp(this.fov, fov, 3, dt)
    if (Math.abs(cam.fov - this.fov) > 0.02) {
      cam.fov = this.fov
      cam.updateProjectionMatrix()
    }
    // From about 80 km/h, fully at 210.
    this.fast = this.motion ? clamp((vel - 22) / 36, 0, 1) : 0
    this.aim.set(c.pos.x, y + 1.12, c.pos.z)
    // Look down a little more from higher up, to keep the car in the picture.
    const tip = hood ? 0 : this.higher * 0.045
    const h = height + this.pitch * d
    this.desired.set(c.pos.x + Math.sin(a) * d, y + Math.max(0.43, h), c.pos.z + Math.cos(a) * d)
    if (hood) this.desired.copy(new V(0, c.s.h - 0.013 - c.s.com, -0.78).applyQuaternion(c.rot).add(c.pos))
    // Keep the chase camera in front of walls, tunnel roofs and garage pillars.
    let clipped = false
    if (!hood) {
      let rayDir = this.desired.clone().sub(this.aim),
        len = rayDir.length()
      const hit = c.sim.world.castRay(
        new R.Ray(this.aim, rayDir.normalize()),
        len,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
        undefined,
        undefined,
        c.body
      )
      if (hit && hit.timeOfImpact < len) {
        this.desired.copy(this.aim).addScaledVector(rayDir, Math.max(0.15, hit.timeOfImpact - 0.23))
        clipped = true
      }
    }
    const py = cam.position.y
    cam.position.copy(this.desired)
    if (!snap && !clipped && !hood) cam.position.y = damp(py, this.desired.y, 12, dt)
    this.shake = damp(this.shake, 0, 5.6, dt)
    cam.position.x += this.shake * (Math.random() - 0.5)
    cam.position.y += this.shake * (Math.random() - 0.5)
    if (clipped) cam.lookAt(this.aim)
    else
      cam.rotation.set(
        -(hood ? 0.064 : [0.12, 0.231, 0, 0.052][this.mode] + tip + this.pitch * 0.89) -
          this.shake * (Math.random() - 0.5) * 0.11,
        a,
        0,
        'YXZ'
      )
    const sun = this.sun,
      x = Math.floor(c.pos.x / 2) * 2,
      z = Math.floor(c.pos.z / 2) * 2
    sun.target.position.set(x, 0, z)
    if (this.dusk) sun.position.set(x + 21, 45, z - 124)
    else sun.position.set(x - 22, 109, z + 93)
    if (this.headlights) {
      const { position, target } = this.headlamp
      position
        .set(0, 0.74 - c.s.com, -c.s.l * 0.53)
        .applyQuaternion(c.rot)
        .add(c.pos)
      target.position
        .set(0, -0.8 - c.s.com, -13)
        .applyQuaternion(c.rot)
        .add(c.pos)
    }
  }
  // A vehicle waiting right behind the player used to fill the bottom of the
  // picture, most of all on an upright phone. Returns how much closer (at most
  // room) and how much higher the camera must go to look past it.
  clear(c, a, d, height, room, others) {
    let closer = 0,
      higher = 0
    const sin = Math.sin(a),
      cos = Math.cos(a)
    const low = Math.tan((this.camera.fov * Math.PI) / 360 + [0.12, 0.231, 0, 0.052][this.mode])
    for (const o of others) {
      const dx = o.x - c.pos.x,
        dz = o.z - c.pos.z
      if (Math.abs(dx) + Math.abs(dz) > 24 || Math.abs(o.y - c.pos.y) > 2) continue
      const [w, h, length] = fleet[o.type]
      const along = dx * sin + dz * cos,
        side = Math.abs(dx * cos - dz * sin)
      const turn = Math.abs(Math.cos(o.yaw - a)),
        cross = Math.sqrt(1 - turn * turn)
      const near = along - (turn * length + cross * w) / 2,
        far = along + (turn * length + cross * w) / 2
      if (near < 2.2 || near > d || far < d - room - 3 || side > (turn * w + cross * length) / 2 + 0.7) continue
      const pull = Math.min(room, d - near + 0.35)
      closer = Math.max(closer, pull)
      const gap = d - pull - near + 0.5
      if (gap <= 0.5) continue
      // Clear the bonnet at the near end and the roof behind it.
      const tall = h > 1.8
      const need = Math.max((tall ? h : h * 0.66) + gap * low, tall ? 0 : h + (gap - 1.3) * low)
      higher = Math.max(higher, need - height)
    }
    return [closer, clamp(higher, 0, 2.3)]
  }
  // The renderer builds a shader the first time it meets a material on a new
  // kind of mesh, on the game's own thread. Left to the drive, the first frame
  // froze for seconds, and the game stopped for a moment whenever a new kind of
  // vehicle, prop or effect came into view. Draw everything once behind the
  // title screen instead, a few shaders per frame.
  // samples: meshes that only appear later, such as the parts of a wreck.
  async prepare(samples, step) {
    const { scene } = this
    const state = [],
      queue = [],
      kinds = new Set()
    // The first picture also builds the reflection, the glow and the sky.
    let total = 20
    scene.add(...samples)
    scene.traverse(o => {
      if (o.isLight) return
      state.push([o, o.visible, o.frustumCulled, o.layers.mask])
      o.visible = true
      if (!o.isMesh) return
      o.frustumCulled = false
      // The road stays: drawing it is what renders the reflection.
      if (o === this.road) return
      o.layers.disableAll()
      const kind = [
        o.material.uuid,
        o.receiveShadow,
        !!o.geometry.index,
        Object.keys(o.geometry.attributes),
      ].join()
      const cost = kinds.has(kind) ? 0.02 : 1
      kinds.add(kind)
      total += cost
      queue.push([o, cost])
    })
    try {
      this.draw()
      let shown = [],
        done = 20
      while (queue.length) {
        await step(done / total)
        for (const o of shown) o.layers.disableAll()
        shown = []
        for (let cost = 0; queue.length && cost < 2;) {
          const [o, c] = queue.pop()
          o.layers.enable(0)
          shown.push(o)
          cost += c
          done += c
        }
        this.draw()
      }
    } finally {
      for (const [o, visible, culled, mask] of state) {
        o.visible = visible
        o.frustumCulled = culled
        o.layers.mask = mask
      }
      scene.remove(...samples)
    }
    await step(1)
  }
  draw() {
    const high = this.quality === 2
    // Only cameras that follow the car set it again for the next picture.
    this.rush.value = this.fast
    this.fast = 0
    if (this.road) this.road.material = high ? this.art.wet : this.art.road
    const output = high ? this.richPost : this.basicPost
    if (output !== this.post.outputNode) {
      this.post.outputNode = output
      this.post.needsUpdate = true
    }
    if (this.quality > 0) this.post.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
const haze = new T.Color()
