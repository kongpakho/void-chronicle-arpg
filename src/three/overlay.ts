import {HUB_STATIONS} from '../game/constants.js'
import type {Effect, Simulation} from './state'
import {tau} from './batch'

/** Below this canvas width the hub name plates shrink and drop the "[ E ]" hint. */
const WIDE_SCREEN = 800
const NARROW_PLATE_SCALE = .77
const FONT = '"Microsoft JhengHei", sans-serif'
/** Floating combat text size range in pixels. */
const FLOATER_MIN_PX = 12, FLOATER_MAX_PX = 23

// Screen-space layer above the WebGL canvas: hub name plates, health bars, status tags and
// floating numbers. Also paints ground warnings into a canvas texture (paintGround), in world units.
export class Overlay {
  private ctx: CanvasRenderingContext2D
  private sx = 1
  private sy = 1
  private ox = 0
  private oy = 0
  private lift = 1
  private width = 0
  private height = 0
  private plates = new Map<string, {x: number; y: number; pad: number}>()
  constructor(canvas: HTMLCanvasElement) {this.ctx = canvas.getContext('2d')!}
  projection(width: number, height: number, cx: number, cz: number, scale: number, angle: number) {
    this.width = width
    this.height = height
    this.sx = scale
    this.sy = scale * Math.sin(angle)
    this.lift = scale * Math.cos(angle)
    this.ox = width / 2 - cx * scale
    this.oy = height / 2 - cz * this.sy
  }
  pointer(px: number, py: number, hub: boolean) {
    if (hub) for (const station of HUB_STATIONS) {
      const rect = this.plates.get(station.id)
      if (rect && Math.abs(px - rect.x) < rect.pad && Math.abs(py - rect.y) < 16) return {x: station.x, y: station.y, station: station.id}
      const dx = px - this.x(station.x), dy = py - this.y(station.y)
      if (Math.abs(dx) < Math.max(50, this.sx * (station.radius - .8)) && dy > -(station.id === 'portal' ? 16 : 11) * this.lift && dy < 34)
        return {x: station.x, y: station.y, station: station.id}
    }
    return {x: (px - this.ox) / this.sx, y: (py - this.oy) / this.sy, station: ''}
  }
  private x(x: number) {return this.ox + x * this.sx}
  private y(z: number, height = 0) {return this.oy + z * this.sy - height * this.lift}
  private zone(ctx: CanvasRenderingContext2D, area: Effect, mode: 'hazard' | 'telegraph' | 'zone') {
    const radius = area.radius || 5, shape = area.shape, progress = area.elapsed / area.duration || 0
    const danger = mode === 'telegraph'
    ctx.save()
    ctx.translate(area.x, area.y)
    ctx.lineWidth = Math.max(.24, 2 / this.sx)
    ctx.lineCap = 'round'
    const color = area.kind === 'vent' ? '#ff884d' : area.kind === 'pod' ? '#ffd36b' : '#aa79f6'
    ctx.strokeStyle = ctx.fillStyle = danger ? '#ff523b' : area.color || color
    ctx.beginPath()
    if (shape === 'line') {
      const dx = area.x2 - area.x, dy = area.y2 - area.y, rad = (area.width || 6) * .5
      ctx.rotate(Math.atan2(dy, dx))
      ctx.roundRect(-rad, -rad, Math.hypot(dx, dy) + 2 * rad, 2 * rad, rad)
    } else if (shape === 'cone') {
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, radius, area.angle - area.arc / 2, area.angle + area.arc / 2)
      ctx.closePath()
    } else {
      if (shape === 'safezone') ctx.rect(-area.x, -area.y, 100, 100)
      ctx.moveTo(radius, 0)
      ctx.arc(0, 0, radius, 0, tau)
      if (shape === 'ring') {
        const inner = area.innerRadius ?? radius * .5
        ctx.moveTo(inner, 0)
        ctx.arc(0, 0, inner, 0, tau)
      }
    }
    ctx.globalAlpha = danger ? .14 + .34 * progress : .19
    ctx.fill('evenodd')
    ctx.globalAlpha = .96
    if (danger && progress > .77) ctx.strokeStyle = '#ffedb5'
    ctx.stroke()
    if (danger) {
      ctx.clip('evenodd')
      ctx.globalAlpha = .37
      ctx.strokeStyle = '#ffcc99'
      ctx.lineWidth = .2
      ctx.beginPath()
      for (let i = -180; i < 180; i += 2.4) {
        ctx.moveTo(i - 110, -110)
        ctx.lineTo(i + 110, 110)
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  paintGround(ctx: CanvasRenderingContext2D, sim: Simulation) {
    ctx.setTransform(8, 0, 0, 8, 0, 0)
    ctx.clearRect(0, 0, 100, 100)
    for (const area of sim.zones) this.zone(ctx, area, 'zone')
    for (const area of sim.hazards) this.zone(ctx, area, 'hazard')
    for (const area of sim.telegraphs) this.zone(ctx, area, 'telegraph')
  }
  draw(sim: Simulation, hover: string) {
    const ctx = this.ctx, viewW = this.width, viewH = this.height
    ctx.clearRect(0, 0, viewW, viewH)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (sim.scene === 'hub') {
      const nearby = sim.nearbyStation()
      for (const station of HUB_STATIONS) {
        const near = nearby?.id === station.id
        const title = near && viewW >= WIDE_SCREEN ? '[ E ] ' + station.name : station.name
        const height = near && sim.hero.y > station.y ? Math.max(48, this.sy * 13) : Math.max(17, 2.36 * this.sy)
        const x = this.x(station.x), y = Math.min(this.height - 112, this.y(station.y) + height), big = viewW >= WIDE_SCREEN
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(big ? 1 : NARROW_PLATE_SCALE, big ? 1 : NARROW_PLATE_SCALE)
        ctx.font = 'bold 15px ' + FONT
        const active = hover === station.id || near, pad = Math.ceil(ctx.measureText(title).width / 2) + 25
        this.plates.set(station.id, {x, y, pad: (pad + 8) * (big ? 1 : NARROW_PLATE_SCALE)})
        ctx.shadowColor = '#030311'
        ctx.shadowBlur = 7
        ctx.beginPath()
        ctx.moveTo(-pad - 8, 0)
        ctx.lineTo(-pad, -15)
        ctx.lineTo(pad, -15)
        ctx.lineTo(pad + 8, 0)
        ctx.lineTo(pad, 15)
        ctx.lineTo(-pad, 15)
        ctx.closePath()
        ctx.fillStyle = active ? '#312c4c' : 'rgba(10,11,31,.90)'
        ctx.fill()
        ctx.strokeStyle = active ? '#fff4cf' : '#ad8759'
        ctx.lineWidth = 1.15
        ctx.stroke()
        ctx.shadowColor = station.color
        ctx.shadowBlur = 9
        ctx.fillStyle = station.color
        ctx.fillText('✦', -pad + 11, 1)
        ctx.fillText('✦', pad - 11, 1)
        ctx.shadowBlur = 0
        ctx.fillStyle = active ? '#ffdf85' : '#fff4db'
        ctx.fillText(title, 0, 1)
        ctx.restore()
      }
    } else {
      for (const mob of sim.mobs) {
        if (!mob.alive) continue
        const x = this.x(mob.x), y = this.y(mob.y, mob.radius * 2.26) - 8, bar = mob.kind === 'boss' ? 98 : Math.min(63, Math.max(33, this.sx * 4))
        ctx.fillStyle = '#100d24'
        ctx.fillRect(x - bar / 2 - 1, y - 1, bar + 2, 8)
        ctx.fillStyle = mob.frozenTimer > 0 ? '#74e7ff' : mob.affixColor || '#ff5766'
        ctx.fillRect(x - bar / 2, y, bar * mob.hp / mob.maxHp, 4)
        ctx.fillStyle = '#ffcd72'
        if (mob.maxStagger) ctx.fillRect(x - bar / 2, y + 5, bar * mob.stagger / mob.maxStagger, 1.5)
        ctx.font = 'bold 13px ' + FONT
        const tag = mob.brokenTimer > 0 ? '破防' : mob.guardActive ? '防禦' : mob.markTimer > 0 ? '印記' : mob.affixLabel
        if (tag) this.words(tag, x, y - 10, '#fff3bd')
      }
      for (const shrine of sim.shrines) {
        ctx.font = 'bold 12px ' + FONT
        this.words(shrine.kind === 'heal' ? '回復' : shrine.kind === 'fury' ? '狂暴' : '爆晶', this.x(shrine.x), this.y(shrine.y, 6), shrine.color || '#80ffee')
      }
      const hero = sim.hero
      const label = sim.duel.riposte > 0 ? '反擊！' : sim.duel.guard > 0 ? '格擋' : sim._isHeroInsideTelegraph() && !sim._autoActive() && !sim.cooldowns.dash ? '閃避！' : ''
      if (label) {
        ctx.font = 'bold 17px ' + FONT
        this.words(label, this.x(hero.x), this.y(hero.y, 10) - 10, '#ffdc82')
      }
    }
    for (const floater of sim.floatingTexts) {
      ctx.globalAlpha = Math.min(1, 3 * floater.life / floater.maxLife)
      ctx.font = 'bold ' + Math.max(FLOATER_MIN_PX, Math.min(FLOATER_MAX_PX, floater.size)) + 'px ' + FONT
      this.words(floater.text, this.x(floater.x), this.y(floater.y, 5), floater.color)
    }
    ctx.globalAlpha = 1
  }
  private words(text: string, x: number, y: number, hue: string) {
    const ctx = this.ctx
    ctx.strokeStyle = '#09051d'
    ctx.lineWidth = 3.4
    ctx.lineJoin = 'round'
    ctx.strokeText(text, x, y)
    ctx.fillStyle = hue
    ctx.fillText(text, x, y)
  }
}
