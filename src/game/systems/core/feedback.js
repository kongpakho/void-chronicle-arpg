import { MOB_ATTACKS, clamp } from '../../constants.js'
import { MAX_PARTICLES, MAX_FLOATING_TEXTS, MAX_LOOT_FEED, LOOT_FEED_TTL, MAX_CHAT, nextId, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// One banner at a time. Urgent banners (death, boss intro, phase shift, results) replace the
// current one; others wait in a short queue (stale entries are dropped).
/** @this {GameEngine} */
export function _setBanner(title, sub = '', duration = 2.4, urgent = false) {
  if (this._bannerTimer > 0 && this.bannerText === title) {
    this.bannerSub = sub
    this._bannerTimer = Math.max(this._bannerTimer, duration)
    return
  }
  if (urgent || this._bannerTimer <= 0 || !this.bannerText) {
    this.bannerText = title
    this.bannerSub = sub
    this._bannerTimer = duration
    if (urgent) this._bannerQueue = []
    return
  }
  this._bannerQueue = this._bannerQueue.filter((b) => b.title !== title)
  this._bannerQueue.push({ title, sub, duration, queuedAt: this.time })
  if (this._bannerQueue.length > 2) this._bannerQueue.shift()
}

/** @this {GameEngine} */
export function _advanceBannerQueue() {
  while (this._bannerQueue.length > 0) {
    const next = this._bannerQueue.shift()
    if (this.time - next.queuedAt > 4) continue
    this.bannerText = next.title
    this.bannerSub = next.sub
    this._bannerTimer = next.duration
    return
  }
  this.bannerText = ''
  this.bannerSub = ''
}

/** @this {GameEngine} */
export function _hitStop(seconds = MOB_ATTACKS.hitStop) {
  this._hitStopTimer = Math.max(this._hitStopTimer, seconds)
}

// Loot pickups go to a side feed instead of floating text. Repeated gold / crystal /
// common-material pickups within 1.5 s merge into one line.
/** @this {GameEngine} */
export function _pushLootFeed(text, color = '#ffd670', rarity = null, { kind = 'item', amount = 0, unit = '' } = {}) {
  // merge with any recent line of the same currency (not just the top one), so alternating
  // gold / crystal pickups don't flood the feed; the merged line moves back to the top
  if (kind !== 'item') {
    const idx = this.lootFeed.findIndex((e, i) => i < 4 && e.kind === kind && e.unit === unit && this.time - e.time < 3)
    if (idx >= 0) {
      const e = this.lootFeed[idx]
      e.amount += amount
      e.text = `${unit}${e.amount}`
      e.time = this.time
      e.ttl = LOOT_FEED_TTL
      e.bump = (e.bump || 0) + 1
      if (idx > 0) {
        this.lootFeed.splice(idx, 1)
        this.lootFeed.unshift(e)
      }
      return
    }
  }
  this.lootFeed.unshift({
    id: nextId('feed'),
    text: kind === 'item' ? text : `${unit}${amount}`,
    color,
    rarity,
    kind,
    amount,
    unit,
    time: this.time,
    ttl: LOOT_FEED_TTL,
  })
  if (this.lootFeed.length > MAX_LOOT_FEED) this.lootFeed.length = MAX_LOOT_FEED
}

/** @this {GameEngine} */
export function _ensureValidTarget() {
  if (this.scene === 'hub') {
    this.targetId = null
    return null
  }
  const alive = this.mobs.filter((m) => m.alive)
  if (alive.length === 0) {
    this.targetId = null
    return null
  }
  const existing = alive.find((m) => m.id === this.targetId)

  // v6 phase D: AFK AI focus_target rule override (no-op when balanced / no matching rule)
  if (this._autoActive() && this._autoPlayStyle !== 'expert' && this.aiStrategy?.rules?.length > 0) {
    const focusPref = this._getAiFocusPreference(existing || alive[0], alive)
    if (focusPref) {
      if (focusPref === 'nearest') {
        let best = alive[0]
        let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
        for (let i = 1; i < alive.length; i++) {
          const d = dist(this.hero.x, this.hero.y, alive[i].x, alive[i].y)
          if (d < bestD) {
            best = alive[i]
            bestD = d
          }
        }
        this.targetId = best.id
        return best
      }
      const matched = alive.filter((m) => this._mobMatchesTargetType(m, focusPref))
      if (matched.length > 0) {
        if (existing && this._mobMatchesTargetType(existing, focusPref)) return existing
        let best = matched[0]
        let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
        for (let i = 1; i < matched.length; i++) {
          const d = dist(this.hero.x, this.hero.y, matched[i].x, matched[i].y)
          if (d < bestD) {
            best = matched[i]
            bestD = d
          }
        }
        this.targetId = best.id
        return best
      }
    }
  }

  // Priority targets: wardens shield everything, spore nests keep hatching
  const warden = alive.find((m) => m.kind === 'warden') || alive.find((m) => m.kind === 'spore_nest')
  if (existing) {
    // Auto-battle switches to a priority target; manual keeps its target
    if (warden && existing.kind !== warden.kind && this._autoActive()) {
      this.targetId = warden.id
      return warden
    }
    return existing
  }
  if (warden) {
    this.targetId = warden.id
    return warden
  }

  const boss = alive.find((m) => m.kind === 'boss')
  if (boss) {
    this.targetId = boss.id
    return boss
  }
  if (this.stageModeId === 'treasure') {
    const imp = alive.find((m) => m.kind === 'treasure_imp')
    if (imp) {
      this.targetId = imp.id
      return imp
    }
  }

  let best = alive[0]
  let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
  for (let i = 1; i < alive.length; i++) {
    const d = dist(this.hero.x, this.hero.y, alive[i].x, alive[i].y)
    if (d < bestD) {
      bestD = d
      best = alive[i]
    }
  }
  this.targetId = best.id
  return best
}

// ==================== VFX / FEEDBACK HELPERS ====================

/** @this {GameEngine} */
export function _addShake(amount) {
  if (!this.settings.shake) return
  this.screenShake = clamp(Math.max(this.screenShake, amount), 0, 1.5)
}

/** @this {GameEngine} */
export function _flashScreen(color, alpha) {
  if (!this.settings.effects) return
  this.screenFlash = { color, alpha: clamp(alpha, 0, 0.8) }
}

// cat: 'dmg' | 'crit' | 'heal' | 'status' (loot goes to _pushLootFeed, never here)
/** @this {GameEngine} */
export function _spawnFloatingText(text, x, y, color = '#ffffff', size = 14, isCrit = false, isBanner = false, cat = null) {
  if (!this.settings.numbers && !isBanner) return
  // Default category: numbers are damage (crit if flagged); any other text is a status callout
  const category = cat || (isBanner || !/^[✦+\-]?\s?\d/.test(String(text)) ? 'status' : isCrit ? 'crit' : 'dmg')
  if (category === 'status') {
    const dup = this.floatingTexts.find(
      (ft) => ft.cat === 'status' && ft.baseText === text && ft.maxLife - ft.life < 0.6 && dist(ft.x, ft.y, x, y) < 9
    )
    if (dup) {
      dup.count = (dup.count || 1) + 1
      dup.text = `${text} ×${dup.count}`
      dup.life = dup.maxLife
      return
    }
  }
  // Damage numbers fan out instead of stacking: each fresh number near the same spot takes the
  // next slot of a small arc (alternating sides, stepping up), so bursts stay readable.
  let fx = x + (Math.random() - 0.5) * 2.2
  let fy = y
  if (category === 'dmg' || category === 'crit') {
    let crowd = 0
    for (const ft of this.floatingTexts) {
      if ((ft.cat === 'dmg' || ft.cat === 'crit') && ft.maxLife - ft.life < 0.35 && Math.abs(ft.x - x) < 2.5 && Math.abs(ft.y - y) < 4) crowd++
    }
    if (crowd > 0) {
      const side = crowd % 2 ? 1 : -1
      const step = Math.ceil(crowd / 2)
      fx = x + side * Math.min(6, 1.8 * step) + (Math.random() - 0.5) * 0.8
      fy = y - Math.min(5, 1.2 * step)
    }
  }
  this.floatingTexts.push({
    id: nextId('ft'),
    text,
    baseText: text,
    count: 1,
    cat: category,
    x: fx,
    y: fy,
    vy: isBanner ? -5.5 : isCrit ? -11 : -8.5,
    color,
    size,
    life: isBanner ? 1.5 : 0.95,
    maxLife: isBanner ? 1.5 : 0.95,
    isCrit,
    isBanner,
  })
  if (this.floatingTexts.length > MAX_FLOATING_TEXTS) {
    this.floatingTexts.splice(0, this.floatingTexts.length - MAX_FLOATING_TEXTS)
  }
}

/** @this {GameEngine} */
export function _spawnParticles(x, y, count, color, shape = 'dot', speed = 16) {
  if (!this.settings.effects) return
  for (let i = 0; i < count; i++) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift()
    }
    const ang = Math.random() * Math.PI * 2
    const spd = (0.35 + Math.random() * 0.85) * speed
    const maxLife = 0.28 + Math.random() * 0.42
    this.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 1.8 + Math.random() * 2.6,
      color,
      alpha: 1,
      life: maxLife,
      maxLife,
      shape,
    })
  }
}

/** @this {GameEngine} */
export function _spawnVfx(vfxObj) {
  if (!this.settings.effects && vfxObj.type !== 'ultCircle') return
  this.vfx.push({
    id: nextId('vfx'),
    elapsed: 0,
    ...vfxObj,
  })
}

/** @this {GameEngine} */
export function _notify(text, color = '#70e8ff') {
  this.notifications.unshift({
    id: nextId('notif'),
    text,
    color,
    time: this.time,
    _ttl: 4.5,
  })
  if (this.notifications.length > 5) {
    this.notifications.length = 5
  }
}

/** @this {GameEngine} */
export function _pushChat(sender, text, channel = 'system') {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  this.chat.push({
    id: nextId('chat'),
    sender,
    text,
    channel,
    time: `${hh}:${mm}`,
  })
  if (this.chat.length > MAX_CHAT) {
    this.chat.splice(0, this.chat.length - MAX_CHAT)
  }
}

/** @this {GameEngine} */
export function _updateVisuals(dt, dtReal) {
  for (let i = this.vfx.length - 1; i >= 0; i--) {
    const v = this.vfx[i]
    v.elapsed += dt
    if (v.elapsed >= v.duration) this.vfx.splice(i, 1)
  }

  for (let i = this.particles.length - 1; i >= 0; i--) {
    const p = this.particles[i]
    p.life -= dtReal
    if (p.life <= 0) {
      this.particles.splice(i, 1)
      continue
    }
    p.x += p.vx * dtReal
    p.y += p.vy * dtReal
    p.vx *= 0.94
    p.vy *= 0.94
    p.alpha = clamp(p.life / p.maxLife, 0, 1)
  }

  for (let i = this.afterimages.length - 1; i >= 0; i--) {
    const a = this.afterimages[i]
    a.life -= dtReal
    if (a.life <= 0) {
      this.afterimages.splice(i, 1)
      continue
    }
    a.alpha = (a.life / a.maxLife) * 0.65
  }

  for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
    const ft = this.floatingTexts[i]
    ft.life -= dtReal
    if (ft.life <= 0) {
      this.floatingTexts.splice(i, 1)
      continue
    }
    ft.y += ft.vy * dtReal
    ft.vy *= 0.95
  }
}
