import * as THREE from 'three'
import {actors} from './actors'
import {Batch, gilt, EMISSIVE} from './batch'
import {animateCitadel, buildCitadel} from './citadel'
import {fractureWorld, type Physics} from './fragments'
import {Encounter, ruins} from './frontier'
import {Overlay} from './overlay'
import {pavement} from './pavement'
import type {Simulation} from './state'
import {gamepadBridge} from '../game/gamepad.js'
import {mulberry32} from '../game/rng.js'

interface Hooks {
  paused(): boolean
  sync(): void
  panel(id: string): void
  fail(err: unknown): void
}
const clamp = THREE.MathUtils.clamp

// World units match the engine: the arena floor spans 0..100 on x and y (Three's x and z).
const ARENA_CENTER = 50
/** Fixed simulation step. A slow frame simulates at most MAX_FRAME_DT (six steps) and drops the rest. */
const STEP = 1 / 60
const MAX_FRAME_DT = .1
/** Orthographic camera distance from its look-at point along the view direction. */
const CAMERA_DISTANCE = 125
/** Camera pitch above the floor, in radians: lower in the hub, steeper in combat and on tall screens. */
const PITCH = {hub: .604, hubNarrow: .9, combat: .94}
/** How fast the camera eases toward its target (per second, exponential). */
const CAMERA_EASE = 7.8
/** Mouse-wheel zoom limits (1 = default framing). */
const ZOOM_MIN = .81, ZOOM_MAX = 1.57
/** Extra zoom from engine camera pulses (crits, boss breaks) when cinematic effects are on. */
const ZOOM_PUNCH = .14
/** Visible world height in units: the hub fits the whole plaza, combat keeps the arena edges in view. */
const VIEW = {hubMin: 68, hubWide: 91, hubNarrow: 76, combatMin: 66, combatMax: 106, combatBase: 75}
/** Screen shake amplitude per unit of engine screenShake, and its wobble frequencies. */
const SHAKE = {x: .51, z: .43, freqX: 120, freqZ: 96}
/** Cap on rendered pixels (about 1920x1536) so large or high-DPI screens keep their frame rate. */
const PIXEL_BUDGET = 2950000, MAX_PIXEL_RATIO = 1.6, LABEL_MAX_PIXEL_RATIO = 2
/** Ground warning canvas: 8 texels per world unit over the 100x100 arena. */
const WARNING_TEXELS = 800
/** Background star motes drawn when effects are on. */
const STAR_COUNT = 150
export function mount(host: HTMLDivElement, sim: Simulation, hooks: Hooks) {
  const renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'high-performance'})
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-50, 50, 40, -40, .1, CAMERA_DISTANCE * 2.64)
  const labels = document.createElement('canvas')
  host.replaceChildren(renderer.domElement, labels)
  const overlay = new Overlay(labels)
  const lights = new THREE.HemisphereLight(0xcfdfff, 0x9982e8, 1.68)
  const key = new THREE.DirectionalLight(0xffecd3, 2.28)
  key.position.set(12, 80, 79)
  key.target.position.set(ARENA_CENTER, 0, ARENA_CENTER)
  Object.assign(key.shadow.camera, {left: -61, right: 61, bottom: -61, top: 61, near: 1, far: 210})
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -.00052
  key.shadow.normalBias = .103
  key.castShadow = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const rim = new THREE.DirectionalLight(0x9e81ff, 2.1)
  rim.position.set(1, 1, -2)
  const light = (color: number, power: number, x: number, y: number, z: number) => {
    const point = new THREE.PointLight(color, power, 29, 1.68)
    point.position.set(x, y, z)
    scene.add(point)
    return point
  }
  const torch = light(0x77deff, 60, 0, 0, 0)
  const lamps = [light(0x6ae8ff, 230, 50, 7, 31), light(0xff7337, 240, 25, 5, 51), light(0xb25bff, 210, 76, 6, 48)]
  scene.add(lights, key, key.target, rim)
  const city = new Batch(scene), dynamic = new Batch(scene, true), border = new Batch(scene)
  buildCitadel(city)
  city.flush()
  const marble = pavement()
  const ground = new THREE.Mesh(new THREE.CircleGeometry(42.8, 96), new THREE.MeshStandardMaterial({map: marble, roughness: .78}))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(50, .01, 52)
  ground.receiveShadow = true
  const atlas = new THREE.TextureLoader().load('./textures/frontiers.webp')
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.repeat.set(.498, .496)
  atlas.anisotropy = 4
  const field = new THREE.Mesh(new THREE.PlaneGeometry(104, 98), new THREE.MeshStandardMaterial({map: atlas, roughness: 1, color: 0xb5bfd1}))
  field.rotation.x = -Math.PI / 2
  field.position.set(50, 0, 50)
  field.receiveShadow = true
  // Draw the exact damaging shapes under the actors, projected onto the floor.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = WARNING_TEXELS
  const brush = canvas.getContext('2d')!
  const map = new THREE.CanvasTexture(canvas)
  map.generateMipmaps = false
  map.minFilter = THREE.LinearFilter
  map.colorSpace = THREE.SRGBColorSpace
  const warnings = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false
  }))
  warnings.position.set(50, .19, 50)
  warnings.rotation.x = -Math.PI / 2
  warnings.renderOrder = 2
  scene.add(field, ground, warnings)
  const rand = mulberry32(371)
  const stars = Array.from({length: STAR_COUNT}, () => [rand() * 150 - 25, rand() * 32, rand() * 130 - 20, rand()])
  let frame = 0, disposed = false, physics: Physics | undefined, encounter = new Encounter()
  let viewW = 0, viewH = 0, zoom = 1, targetZoom = 1, hover = '', last = '', cx = 50, cz = 42
  const resize = () => {
    viewW = Math.max(1, host.clientWidth)
    viewH = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, Math.sqrt(PIXEL_BUDGET / (viewW * viewH))))
    renderer.setSize(viewW, viewH, false)
    const ratio = Math.min(LABEL_MAX_PIXEL_RATIO, devicePixelRatio)
    labels.width = viewW * ratio
    labels.height = viewH * ratio
    labels.getContext('2d')!.scale(ratio, ratio)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  let time = 0, previous = performance.now(), acc = 0
  function draw(dt: number) {
    const hub = sim.scene === 'hub', theme = sim.zoneThemeIndex || 1, hero = sim.hero
    const state = [sim.scene, sim.stageModeId, theme, sim.stageModeId === 'expedition' ? sim.wave : 0].join('/')
    const changed = last !== state
    if (changed) {
      last = state
      city.group.visible = ground.visible = hub
      border.group.visible = field.visible = !hub
      lamps.forEach(lamp => lamp.visible = hub)
      hover = ''
      encounter = new Encounter()
      physics?.reset()
      if (!hub) {
        atlas.offset.set(theme === 2 || theme === 3 ? .501 : .001, theme === 3 || theme === 4 ? .002 : .502)
        border.clear()
        ruins(border, theme)
        border.flush()
      }
    }
    const aspect = viewW / viewH, narrow = aspect < 1
    const angle = hub ? (narrow ? PITCH.hubNarrow : PITCH.hub) : PITCH.combat
    const ease = changed ? 1 : 1 - Math.exp(-dt * CAMERA_EASE)
    const punch = sim.settings.cinematic && !hub ? ZOOM_PUNCH * sim._cameraZoomPulse : 0
    zoom += (targetZoom + punch - zoom) * ease
    const view = (hub
      ? Math.max(VIEW.hubMin, (narrow ? VIEW.hubNarrow : VIEW.hubWide) / aspect)
      : Math.max(VIEW.combatMin, Math.min(VIEW.combatMax, VIEW.combatBase / aspect))) / zoom
    const follow = hub ? .18 + Math.max(0, zoom - 1) : 1
    const px = hub ? 50 + (hero.x - 50) * follow : clamp(hero.x, Math.min(50, view * aspect * .34), Math.max(50, 100 - view * aspect * .34))
    const pz = hub ? 43 + (hero.y - 56) * follow : clamp(hero.y - 3, 25, 75)
    cx += (px - cx) * ease
    cz += (pz - cz) * ease
    const x = cx + Math.sin(time * SHAKE.freqX) * sim.screenShake * SHAKE.x, z = cz + Math.cos(time * SHAKE.freqZ) * sim.screenShake * SHAKE.z
    camera.left = -view * aspect / 2
    camera.right = -camera.left
    camera.top = view / 2
    camera.bottom = -camera.top
    camera.position.set(x, CAMERA_DISTANCE * Math.sin(angle), z + CAMERA_DISTANCE * Math.cos(angle))
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
    overlay.projection(viewW, viewH, x, z, viewH / view, angle)
    torch.position.set(hero.x, 6, hero.y + 3)
    lamps[1].intensity = 220 + Math.sin(time * 14) * 21
    warnings.visible = !hub && !!(sim.zones.length || sim.hazards.length || sim.telegraphs.length)
    if (warnings.visible) {
      overlay.paintGround(brush, sim)
      map.needsUpdate = true
    }
    dynamic.clear()
    if (hub) animateCitadel(dynamic, time)
    else encounter.update(dynamic, sim, time, physics)
    actors(dynamic, sim, time)
    physics?.update(dynamic, dt)
    if (sim.moveMarker) dynamic.ring(gilt, sim.moveMarker.x, .24, sim.moveMarker.y, 1.71 + .5 * Math.sin(time * 6), true)
    if (sim.settings.effects) for (const [x, y, z, seed] of stars) {
      const size = .034 + seed * .09
      dynamic.add('gem', seed > .4 ? gilt : '#98cdff', x + Math.sin(time + seed * 41), (y + time * (1 + seed)) % 32, z, size, size * 1.73, size, 0, 0, 0, EMISSIVE)
    }
    dynamic.flush()
    renderer.render(scene, camera)
    overlay.draw(sim, hover)
  }
  function tick(ts: number) {
    if (disposed) return
    try {
      const dt = clamp((ts - previous) * .001, 0, MAX_FRAME_DT)
      previous = ts
      const menu = hooks.paused()
      gamepadBridge.poll(sim, {paused: menu || sim.waveState === 'draft'})
      const pause = document.hidden || (menu && sim.scene === 'combat' && !sim._autoActive())
      if (!pause) {
        time += dt
        acc += dt
        while (acc >= STEP) {
          sim.update(STEP)
          acc -= STEP
        }
      }
      if (!document.hidden) draw(pause ? 0 : dt)
      frame = requestAnimationFrame(tick)
    } catch (err) {hooks.fail(err)}
  }
  const events = new AbortController()
  const pointer = (evt: PointerEvent) => {
    if (hooks.paused()) return
    const rect = host.getBoundingClientRect()
    const {x, y, station} = overlay.pointer(evt.clientX - rect.left, evt.clientY - rect.top, sim.scene === 'hub')
    hover = station
    if (evt.type === 'pointerdown' && evt.button === 0) {
      const result = sim.handleArenaClick(x, y)
      if (typeof result === 'string' && result.startsWith('station:')) hooks.panel(result.slice(8))
      hooks.sync()
    } else {
      sim.setPointerWorld(x, y)
      host.style.cursor = station || sim.hitTestArena(x, y) ? 'pointer' : sim.scene === 'hub' ? 'default' : 'crosshair'
    }
  }
  host.addEventListener('pointermove', pointer, {signal: events.signal})
  host.addEventListener('pointerdown', pointer, {signal: events.signal})
  host.addEventListener('wheel', event => {
    if (event.ctrlKey || hooks.paused()) return
    event.preventDefault()
    targetZoom = clamp(targetZoom * Math.exp(-event.deltaY * .001), ZOOM_MIN, ZOOM_MAX)
  }, {passive: false, signal: events.signal})
  renderer.domElement.addEventListener('webglcontextlost', hooks.fail, {signal: events.signal})
  frame = requestAnimationFrame(tick)
  fractureWorld().then(world => {if (disposed) world.free(); else physics = world}).catch(err => console.warn('Debris unavailable', err))
  return () => {
    disposed = true
    cancelAnimationFrame(frame)
    events.abort()
    observer.disconnect()
    physics?.free()
    for (const mesh of [ground, field, warnings]) {
      mesh.material.map?.dispose()
      mesh.material.dispose()
      mesh.geometry.dispose()
    }
    city.dispose()
    border.dispose()
    dynamic.dispose()
    key.shadow.dispose()
    renderer.dispose()
    host.replaceChildren()
  }
}
