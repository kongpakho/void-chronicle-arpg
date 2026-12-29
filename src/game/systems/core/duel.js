import { soundEngine } from '../../audio.js'
import { angleDiff, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// These actions never run in AFK simulations. A successful guard primes the finisher.
function canAct(e) {
  return e.scene === 'combat' && e.waveState === 'combat' && !e._autoActive() &&
    !e.hero.isDead && !e._chargeState && !e.hero.parryTimer && !e.hero.whirlTimer
}

/** @this {GameEngine} */
export function guard() {
  if (!canAct(this) || this.duel.guardCd > 0) return false
  soundEngine.unlock()
  const h = this.hero
  this.duel.guardCd = 2.8
  this.duel.guard = .58
  h.action = 'shield'
  h.actionTimer = h.actionDuration = .58
  this._basicAtkTimer = Math.max(.58, this._basicAtkTimer)
  this._spawnVfx({ type:'parry_stance', x:h.x, y:h.y, color:'#92eaff', duration:.58 })
  soundEngine.playShield()
  return true
}

/** @this {GameEngine} */
export function _deflect() {
  if (this.duel.guard <= .35) return false
  this.duel.guard = this.duel.guardCd = 0
  this.duel.riposte = 1.6
  this.duel.delay = 0
  const h = this.hero
  h.iFrames = .5
  this._gainResonance(12)
  this._hitStop(.09)
  this.timeScale = .24
  this._spawnFloatingText('精準格擋 · 可反擊', h.x, h.y - 5, '#ffe498', 17, true, true)
  this._spawnVfx({ type:'perfect', x:h.x, y:h.y, color:'#ffde87', duration:.48, radius:12 })
  soundEngine.playPerfectDodge()
  return true
}

/** @this {GameEngine} */
export function strike(aim) {
  const d = this.duel
  if (!canAct(this) || d.guard > 0 || d.delay > 0) return false
  const h = this.hero
  const target = aim || this._findNearestMob(h.x, h.y, 21)
  if (target) h.aimAngle = Math.atan2(target.y - h.y, target.x - h.x)
  const counter = d.riposte > 0
  const step = counter ? 3 : d.window > 0 ? d.step % 3 + 1 : 1
  const heavy = step === 3
  const radius = counter ? 21 : heavy ? 16 : 13
  const color = counter ? '#fff1b4' : ['','#77edff','#c595ff','#ffc867'][step]
  d.riposte = 0
  d.step = step
  d.window = 1.05
  d.delay = (heavy ? .58 : .31) / (1 + this._computeStats().haste / 100)
  this._basicAtkTimer = d.delay + .24
  h.action = 'attack'
  h.actionTimer = h.actionDuration = heavy ? .48 : .3
  h.comboStep = step - 1
  h.facing = Math.cos(h.aimAngle) >= 0 ? 'right' : 'left'
  soundEngine.unlock()
  soundEngine.playSlash(step - 1)
  this._spawnVfx({type:'slash', x:h.x, y:h.y, angle:h.aimAngle, radius, color, duration:h.actionDuration})
  let hits = 0
  for (const m of this.mobs.slice()) {
    if (!m.alive || dist(h.x,h.y,m.x,m.y) > radius + m.radius) continue
    if (!heavy && Math.abs(angleDiff(Math.atan2(m.y-h.y,m.x-h.x),h.aimAngle)) > 1.33) continue
    this._damageMob(m, counter ? 3.2 : heavy ? 1.6 : .86, {
      isBasic:true, isCounter:counter, guaranteedCrit:counter, staggerDmg:heavy ? 22 : 6, color,
    })
    hits++
  }
  if (hits) {
    this._basicAtkCount++
    this._triggerSwordAura()
    this._gainResonance(heavy ? 8 : 4)
    if (heavy) {
      this._addShake(.38)
      this._hitStop(.065)
    }
  }
  if (heavy) this._spawnVfx({type:'nova', x:h.x, y:h.y, radius, color, duration:.36})
  return true
}

/** @this {GameEngine} */
export function _updateDuel(dt) {
  const d = this.duel
  for (const key of ['window','delay','guard','guardCd','riposte']) d[key] = Math.max(0,d[key]-dt)
  if (!d.window) d.step = 0
  if (d.held || d.padHeld) this.strike()
}
