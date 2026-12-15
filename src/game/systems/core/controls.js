import { EXTRA_SKILLS, HUB_STATIONS, MANUAL_TECH_TUNING, PASSIVE_TUNING, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist, pointInTelegraph } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== PUBLIC PLAYER ACTIONS & INTERACTION ====================

/** @this {GameEngine} */
export function setKey(key, isDown) {
  const k = String(key || '').toLowerCase()
  if (k in this.keys) {
    this.keys[k] = Boolean(isDown)
    if (isDown) {
      this.moveMarker = null
    }
  }
}

/** @this {GameEngine} */
export function setPointerWorld(wx, wy) {
  this.pointerWorld.x = clamp(wx, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
  this.pointerWorld.y = clamp(wy, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
}

/** @this {GameEngine} */
export function nearbyStation() {
  if (this.scene !== 'hub') return null
  const h = this.hero
  return HUB_STATIONS.find(s => dist(h.x,h.y,s.x,s.y) <= s.radius+3) || null
}

/** @this {GameEngine} */
export function hubStationAt(x, y) {
  // Include the facade above the plinth and the nameplate below it.
  return HUB_STATIONS.find(st => Math.abs(x - st.x) <= st.radius + 2 &&
    y >= st.y - (st.id === 'portal' ? 15 : 12) && y <= st.y + 10)
}

/** @this {GameEngine} */
export function hitTestArena(wx, wy) {
  if (this.scene === 'hub') return this.hubStationAt(wx, wy) ? 'station' : null

  for (const loot of this.lootDrops) {
    if (dist(wx, wy, loot.x, loot.y) <= 4.2) return 'loot'
  }
  for (const chest of this.chests) {
    if (!chest.opened && dist(wx, wy, chest.x, chest.y) <= 5.2) return 'chest'
  }
  for (const shrine of this.shrines) {
    if (!shrine.used && dist(wx, wy, shrine.x, shrine.y) <= shrine.radius + 1.5) return 'shrine'
  }
  for (const mob of this.mobs) {
    if (mob.alive && dist(wx, wy, mob.x, mob.y) <= mob.radius + 3.2) return 'mob'
  }
  return null
}

/** @this {GameEngine} */
export function handleArenaClick(wx, wy) {
  if (this.waveState === 'passage') {
    const gate = this.routeChoices.find(g=>Math.abs(wx-g.x)<7 && wy>=g.y-12 && wy<=g.y+5)
    this.moveMarker = {x:gate?.x ?? wx,y:gate?.y ?? wy,life:5}
    return 'move'
  }
  if (this._trialPaused()) return false
  soundEngine.unlock()
  const cx = clamp(wx, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
  const cy = clamp(wy, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
  this.setPointerWorld(cx, cy)

  if (this.scene === 'hub') {
    const clickedStation = this.hubStationAt(cx, cy)
    if (clickedStation) {
      const ang = Math.atan2(this.hero.y - clickedStation.y, this.hero.x - clickedStation.x)
      const approachX = clamp(
        clickedStation.x + Math.cos(ang) * clickedStation.radius,
        WORLD_BOUNDS.minX,
        WORLD_BOUNDS.maxX
      )
      const approachY = clamp(
        clickedStation.y + Math.sin(ang) * clickedStation.radius,
        WORLD_BOUNDS.minY,
        WORLD_BOUNDS.maxY
      )
      this.moveMarker = { x: approachX, y: approachY, life: 3.0 }
      this.hero.aimAngle = Math.atan2(clickedStation.y - this.hero.y, clickedStation.x - this.hero.x)
      this.hero.facing = clickedStation.x >= this.hero.x ? 'right' : 'left'
      soundEngine.playUiClick()
      return `station:${clickedStation.panel}`
    }

    this.moveMarker = { x: cx, y: cy, life: 2.8 }
    this.hero.aimAngle = Math.atan2(cy - this.hero.y, cx - this.hero.x)
    this.hero.facing = cx >= this.hero.x ? 'right' : 'left'
    return 'move'
  }

  // Combat scene clicks
  let clickedLootIdx = -1
  let bestLootD = 4.5
  this.lootDrops.forEach((l, idx) => {
    const d = dist(cx, cy, l.x, l.y)
    if (d <= bestLootD) {
      bestLootD = d
      clickedLootIdx = idx
    }
  })
  if (clickedLootIdx >= 0) {
    const [loot] = this.lootDrops.splice(clickedLootIdx, 1)
    this._collectLoot(loot)
    return 'loot'
  }

  for (const chest of this.chests) {
    if (!chest.opened && dist(cx, cy, chest.x, chest.y) <= 5.5) {
      this._openChest(chest)
      return 'chest'
    }
  }

  for (const shrine of this.shrines) {
    if (!shrine.used && dist(cx, cy, shrine.x, shrine.y) <= shrine.radius + 2.0) {
      this._activateShrine(shrine)
      return 'shrine'
    }
  }

  let clickedMob = null
  let bestMobD = Infinity
  for (const mob of this.mobs) {
    if (!mob.alive) continue
    const d = dist(cx, cy, mob.x, mob.y)
    if (d <= mob.radius + 3.5 && d < bestMobD) {
      bestMobD = d
      clickedMob = mob
    }
  }
  if (clickedMob) {
    this.targetId = clickedMob.id
    this.hero.aimAngle = Math.atan2(clickedMob.y - this.hero.y, clickedMob.x - this.hero.x)
    this.hero.facing = clickedMob.x >= this.hero.x ? 'right' : 'left'
    this.moveMarker = null
    soundEngine.playUiClick()
    return 'mob'
  }

  this.moveMarker = { x: cx, y: cy, life: 1.6 }
  this.hero.aimAngle = Math.atan2(cy - this.hero.y, cx - this.hero.x)
  this.hero.facing = cx >= this.hero.x ? 'right' : 'left'
  return 'move'
}

/** @this {GameEngine} */
export function cycleTarget() {
  soundEngine.unlock()
  if (this.scene !== 'combat') return
  const alive = this.mobs.filter((m) => m.alive)
  if (alive.length === 0) {
    this.targetId = null
    return
  }
  const idx = alive.findIndex((m) => m.id === this.targetId)
  const next = alive[(idx + 1) % alive.length]
  this.targetId = next.id
  soundEngine.playUiClick()
}

// ==================== HERO COMBAT SKILLS, DASH & ULTIMATE ====================

/** @this {GameEngine} */
export function _getDesiredDirection() {
  let dx = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)
  let dy = (this.keys.s || this.keys.arrowdown ? 1 : 0) - (this.keys.w || this.keys.arrowup ? 1 : 0)
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy)
    return { dx: dx / len, dy: dy / len, active: true }
  }
  if (this.moveMarker) {
    const mx = this.moveMarker.x - this.hero.x
    const my = this.moveMarker.y - this.hero.y
    const d = Math.hypot(mx, my)
    if (d > 1.2) {
      return { dx: mx / d, dy: my / d, active: true }
    }
  }
  return { dx: Math.cos(this.hero.aimAngle), dy: Math.sin(this.hero.aimAngle), active: false }
}

// Unit direction that leaves telegraph t fastest (sidestep for lines / cones).
/** @this {GameEngine} */
export function _escapeDirection(t) {
  const hx = this.hero.x
  const hy = this.hero.y
  let dx = hx - t.x
  let dy = hy - t.y
  if (t.shape === 'line' || t.shape === 'cone') {
    const ang = t.angle ?? Math.atan2((t.y2 ?? t.y) - t.y, (t.x2 ?? t.x) - t.x)
    const px = -Math.sin(ang)
    const py = Math.cos(ang)
    const side = (hx - t.x) * px + (hy - t.y) * py >= 0 ? 1 : -1
    dx = px * side
    dy = py * side
  } else if (t.shape === 'ring') {
    const d = Math.hypot(dx, dy)
    const inner = t.innerRadius ?? t.radius * 0.5
    if (d < (inner + t.radius) / 2) {
      dx = -dx
      dy = -dy
    }
  }
  // keep away from walls: if the escape points out of bounds, flip it
  const nx = hx + dx * 6
  const ny = hy + dy * 6
  if (nx < WORLD_BOUNDS.minX + 2 || nx > WORLD_BOUNDS.maxX - 2) dx = -dx
  if (ny < WORLD_BOUNDS.minY + 2 || ny > WORLD_BOUNDS.maxY - 2) dy = -dy
  const len = Math.hypot(dx, dy)
  if (len < 1e-3) return { dx: 1, dy: 0 }
  return { dx: dx / len, dy: dy / len }
}

/** @this {GameEngine} */
export function _isHeroInsideTelegraph() {
  return Boolean(this._telegraphThreateningHero())
}

// The soonest-resolving telegraph the hero stands in (safe zones excluded), or null.
/** @this {GameEngine} */
export function _telegraphThreateningHero(pad = 1.2) {
  let best = null
  for (const t of this.telegraphs) {
    if (t.shape === 'safezone') continue
    if (!pointInTelegraph(t, this.hero.x, this.hero.y, pad)) continue
    if (!best || t.duration - t.elapsed < best.duration - best.elapsed) best = t
  }
  return best
}

// opts.noPerfect: the AFK auto-battle dash never counts as a perfect dodge.
// opts.noCancel: AFK auto-battle never triggers manual dash-cancel bonus.
// opts.dir: { dx, dy } dash direction override.
/** @this {GameEngine} */
export function dash(opts = {}) {
  if (this._trialPaused()) return false
  soundEngine.unlock()
  if (this.hero.isDead || this.cooldowns.dash > 0) return false

  if (this._chargeState) this.cancelSkillCharge()

  const isCombat = this.scene === 'combat'
  const isPerfect = isCombat && !opts.noPerfect && this._isHeroInsideTelegraph()
  const isCancel = isCombat && !opts.noCancel && !opts.auto && this._skillRecoveryTimer > 0

  const dir = opts.dir || this._getDesiredDirection()
  const dashDist = isPerfect ? 16.5 : 14.0
  const startX = this.hero.x
  const startY = this.hero.y
  const targetX = clamp(startX + dir.dx * dashDist, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
  const targetY = clamp(startY + dir.dy * dashDist, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)

  for (let i = 0; i < 4; i++) {
    const t = i / 4
    this.afterimages.push({
      x: startX + (targetX - startX) * t,
      y: startY + (targetY - startY) * t,
      facing: this.hero.facing,
      alpha: 0.72 - i * 0.12,
      life: 0.28,
      maxLife: 0.28,
      color: isPerfect ? '#70f5ff' : '#9c86ff',
    })
  }

  this.hero.x = targetX
  this.hero.y = targetY
  this._boundHub()
  this.hero.facing = dir.dx >= 0 ? 'right' : 'left'
  this.hero.aimAngle = Math.atan2(dir.dy, dir.dx)
  this.hero.dashTimer = 0.22
  this.hero.iFrames = isPerfect ? 0.45 : 0.28
  this.hero.action = 'move'
  this.hero.actionTimer = 0.2
  this.hero.actionDuration = 0.2
  this.moveMarker = null

  const dashMasterStacks = this._getBlessingStacks('dash_master')
  const dashCd = Math.max(0.75, Number((EXTRA_SKILLS.dash.cd * Math.pow(0.75, dashMasterStacks)).toFixed(2)))
  this.cooldowns.dash = dashCd
  if (isCombat && dashMasterStacks > 0) {
    this._dashCritTimer = 2.0
  }

  if (isCombat && this._hasAspect('dash_bomb')) {
    this.zones.push({
      id: nextId('zone'),
      kind: 'dash_bomb',
      x: startX,
      y: startY,
      radius: 11,
      life: 0.9,
      maxLife: 0.9,
      color: '#72ebff',
    })
  }

  if (isCancel) {
    this._skillRecoveryTimer = 0
    this._cancelableSkillId = null
    this._cancelFlashTimer = 0.45
    this._basicAtkTimer = Math.min(this._basicAtkTimer, 0.08)
    this._gainResonance(MANUAL_TECH_TUNING.cancelResonance)
    const cancelStats = this._computeStats()
    if (cancelStats.chronoCancelCdRefund > 0) {
      this._reduceSkillCooldowns(cancelStats.chronoCancelCdRefund) // 時潮 4件: 取消返還全技能 0.8s CD
    }
    this.statsTotals.dashCancels = (this.statsTotals.dashCancels || 0) + 1
    this._spawnVfx({
      type: 'dash_cancel',
      x: startX,
      y: startY,
      x2: targetX,
      y2: targetY,
      radius: 12,
      color: '#8cf5ff',
      duration: 0.36,
    })
    this._spawnParticles(startX, startY, 12, '#8cf5ff', 'spark', 18)
    this._spawnFloatingText(
      `⚡ 取消 +${MANUAL_TECH_TUNING.cancelResonance} 共鳴`,
      this.hero.x,
      this.hero.y - (isPerfect ? 9.5 : 5.5),
      '#8cf5ff',
      14,
      true,
      false,
      'status'
    )
  }

  if (isPerfect) {
    this._hitStop(0.08)
    this.timeScale = 0.22
    this._gainResonance(26)
    this._critBuffTimer = 4.0
    this._reduceSkillCooldowns(1.4)
    this.statsTotals.perfectDodges += 1
    if (this.stageModeId === 'eclipse') {
      this.eclipseDodges++
      const target = this.mobs.find(m => m.alive && m.id === this.targetId) || this.mobs.find(m => m.alive)
      if (target) this._dropMeteorAt(target.x, target.y, 2.4, '#ffc568', 13, 2)
    }
    if (this._hasPassive('perfectionist')) this._perfectTimer = PASSIVE_TUNING.perfectionistDuration
    this._incrementQuest('perfect_dodge', 1)

    soundEngine.playPerfectDodge()
    this._flashScreen('#70f0ff', 0.42)
    this._addShake(0.45)
    this._spawnVfx({
      type: 'perfect',
      x: startX,
      y: startY,
      radius: 16,
      color: '#72ebff',
      duration: 0.55,
    })
    this._spawnVfx({
      type: 'slash',
      x: this.hero.x,
      y: this.hero.y,
      angle: this.hero.aimAngle,
      radius: 18,
      color: '#88f5ff',
      duration: 0.32,
    })
    this._spawnParticles(startX, startY, 22, '#72ebff', 'diamond', 24)
    this._spawnFloatingText('✦ 完美閃避 ✦', this.hero.x, this.hero.y - 6, '#72ebff', 18, true, true)
    this._notify('觸發完美閃避！+26 共鳴・+35% 暴擊 (4s)・全技能 -1.4s CD', '#72ebff')

    for (const mob of this.mobs) {
      if (mob.alive && dist(startX, startY, mob.x, mob.y) <= 20 + mob.radius) {
        this._damageMob(mob, 1.75, {
          isSkill: true,
          staggerDmg: 22,
          color: '#72ebff',
          applyMark: true,
          isCounter: true,
        })
      }
    }
  } else {
    soundEngine.playDash()
    this._spawnParticles(startX, startY, 8, '#72ebff', 'spark', 14)
  }

  return true
}
