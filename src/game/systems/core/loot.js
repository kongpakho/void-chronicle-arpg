import { ECONOMY, EXPLORE_DROPS, EXPLORE_ZONES, MOB_ATTACKS, PASSIVE_TUNING, RARITIES, SKILL_TUNING, WORLD_BOUNDS, clamp, generateItem } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { getItemSalvageCrystals, getItemSellGold, isAutoSold } from '../../items.js'
import { rollKillMaterials } from '../../idle.js'
import { nextId, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== LOOT, CHESTS & SHRINES ====================

/** @this {GameEngine} */
export function _getCurrentDropTier() {
  if (this._isZoneScaledMode()) {
    const zone = EXPLORE_ZONES.find((z) => z.id === this.activeZoneId)
    return zone ? zone.dropTier : 1
  }
  if (this.stageModeId === 'tower') {
    return Math.max(1, Math.floor(this.towerFloor / 2) + 1)
  }
  return Math.max(1, Math.floor((this.highestTowerFloor + 1) / 2) + 1)
}

/** @this {GameEngine} */
export function _getCurrentPreferredSetId() {
  // v7: all explore zones drop all 8 gear sets evenly; higher zones drop higher Tier & rarity quality
  return null
}

/** @this {GameEngine} */
export function _spawnLootFountain(x, y, itemCount = 3, goldTotal = 160, crystalTotal = 32, highTierBias = 0.1) {
  const goldMult = this._getGoldDropMult()
  const finalGold = Math.max(2, Math.round(goldTotal * goldMult))
  const finalCrystals = Math.max(1, Math.round(crystalTotal * (1 + this._getBlessingStacks('loot_fortune') * 0.25)))

  // Scatter Gold & Crystal piles
  for (let i = 0; i < 2; i++) {
    const ang = Math.random() * Math.PI * 2
    const r = 3 + Math.random() * 4.5
    this.lootDrops.push({
      id: nextId('loot'),
      x: clamp(x + Math.cos(ang) * r, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(y + Math.sin(ang) * r, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      rarity: 'legendary',
      label: `星幣 +${Math.round(finalGold / 2)}`,
      isGold: true,
      gold: Math.round(finalGold / 2),
      isCrystal: false,
      crystals: 0,
      item: null,
      age: 0,
      magnet: false,
    })
  }

  {
    const ang = Math.random() * Math.PI * 2
    this.lootDrops.push({
      id: nextId('loot'),
      x: clamp(x + Math.cos(ang) * 4, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(y + Math.sin(ang) * 4, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      rarity: 'rare',
      label: `星晶 +${finalCrystals}`,
      isGold: false,
      gold: 0,
      isCrystal: true,
      crystals: finalCrystals,
      item: null,
      age: 0,
      magnet: false,
    })
  }

  const dropTier = this._getCurrentDropTier()
  const prefSet = this._getCurrentPreferredSetId()
  const bonusRate = this._getBonusHighRarityRate() + highTierBias
  for (let i = 0; i < itemCount; i++) {
    const ang = (i / Math.max(1, itemCount)) * Math.PI * 2 + Math.random() * 0.6
    const r = 4.2 + Math.random() * 4.8
    let forcedRarity = null
    const roll = Math.random()
    if (dropTier >= 4 && roll < Math.min(0.28, 0.05 + bonusRate * 0.7)) {
      forcedRarity = 'mythic'
    } else if (roll < Math.min(0.55, 0.25 + bonusRate)) {
      forcedRarity = 'legendary'
    } else {
      forcedRarity = 'epic'
    }
    const item = generateItem(dropTier, forcedRarity, null, bonusRate, prefSet)
    this.lootDrops.push({
      id: nextId('loot'),
      x: clamp(x + Math.cos(ang) * r, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(y + Math.sin(ang) * r, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      rarity: item.rarity,
      label: item.name,
      isGold: false,
      gold: 0,
      isCrystal: false,
      crystals: 0,
      item,
      age: 0,
      magnet: false,
    })
  }
}

/** @this {GameEngine} */
export function _openChest(chest) {
  if (!chest || chest.opened) return
  chest.opened = true
  const idx = this.chests.findIndex((c) => c.id === chest.id)
  if (idx >= 0) this.chests.splice(idx, 1)

  soundEngine.playChest()
  this._flashScreen('#ffd670', 0.28)
  this._addShake(0.45)
  this._spawnVfx({ type: 'nova', x: chest.x, y: chest.y, radius: 13, color: '#ffd670', duration: 0.48 })
  this._spawnParticles(chest.x, chest.y, 26, '#ffd670', 'diamond', 24)
  this._spawnFloatingText('✦ 秘寶噴泉開啟！ ✦', chest.x, chest.y - 5, '#ffd870', 17, true, true)

  const dropTier = this._getCurrentDropTier()
  const count = chest.itemCount ?? 2 + Math.floor(Math.random() * 2) // 2..3 items
  const goldTotal = (120 + dropTier * 35) * ECONOMY.killGoldMult
  const crystalTotal = (26 + dropTier * 8) * ECONOMY.killCrystalMult
  const bias = chest.itemCount != null ? 0 : chest.rarity === 'mythic' ? 0.2 : 0.1
  this._spawnLootFountain(chest.x, chest.y, count, goldTotal, crystalTotal, bias)
}

/** @this {GameEngine} */
export function _activateShrine(shrine) {
  if (!shrine || shrine.used) return
  shrine.used = true
  const idx = this.shrines.findIndex((s) => s.id === shrine.id)
  if (idx >= 0) this.shrines.splice(idx, 1)

  if (shrine.kind === 'fury') {
    this._furyShrineTimer = 10.0
    soundEngine.playBlessing()
    this._flashScreen('#ff835c', 0.24)
    this._spawnVfx({ type: 'nova', x: shrine.x, y: shrine.y, radius: 14, color: '#ff835c', duration: 0.48 })
    this._spawnParticles(shrine.x, shrine.y, 22, '#ff835c', 'spark', 22)
    this._spawnFloatingText('🔥 狂暴星柱：攻擊+40% 急速+40% (10s)', shrine.x, shrine.y - 5, '#ff945e', 15, true, true)
    this._notify('啟動【狂暴星柱】！10 秒內攻擊力與急速大幅提升！', '#ff835c')
  } else if (shrine.kind === 'heal') {
    const stats = this._computeStats()
    const healAmt = Math.round(this.hero.maxHp * 0.45)
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
    const shieldAmt = Math.round(this.hero.maxHp * 0.35 * stats.shieldMult)
    this.hero.shield = Math.max(this.hero.shield, shieldAmt)
    this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
    this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 6.5)
    soundEngine.playHeal()
    this._spawnVfx({ type: 'heal', x: shrine.x, y: shrine.y, radius: 15, color: '#71e0a0', duration: 0.55 })
    this._spawnParticles(shrine.x, shrine.y, 20, '#71e0a0', 'cross', 18)
    this._spawnFloatingText(`✚ 治癒星泉：+${healAmt} HP & 護盾`, shrine.x, shrine.y - 5, '#71e0a0', 15, true, true)
    this._notify('啟動【治癒星泉】！回復 45% 生命並展開護盾！', '#71e0a0')
  } else if (shrine.kind === 'bomb') {
    soundEngine.playNova()
    this._flashScreen('#72ebff', 0.32)
    this._addShake(0.7)
    this._spawnVfx({ type: 'nova', x: shrine.x, y: shrine.y, radius: 22, color: '#72ebff', duration: 0.55 })
    this._spawnParticles(shrine.x, shrine.y, 30, '#72ebff', 'diamond', 28)
    this._spawnFloatingText('💥 裂隙爆晶引爆！', shrine.x, shrine.y - 5, '#72ebff', 17, true, true)
    for (const mob of this.mobs) {
      if (mob.alive && dist(shrine.x, shrine.y, mob.x, mob.y) <= 22 + mob.radius) {
        this._damageMob(mob, 2.8, {
          isSkill: true,
          isProc: true,
          staggerDmg: 45,
          color: '#72ebff',
        })
      }
    }
  }
}

// ==================== DAMAGE & COMBAT ====================

/** @this {GameEngine} */
export function _dropMeteorAt(x, y, mult = 1.3, color = '#ff945e', radius = 12, burnStacks = 0) {
  this._spawnVfx({
    type: 'meteor',
    x,
    y,
    radius,
    color,
    duration: 0.55,
  })
  this._spawnParticles(x, y, 18, color, 'spark', 22)
  this._addShake(0.36)
  soundEngine.playNova()
  for (const mob of this.mobs) {
    if (mob.alive && dist(x, y, mob.x, mob.y) <= radius + mob.radius) {
      this._damageMob(mob, mult, {
        isSkill: true,
        isProc: true,
        staggerDmg: 16,
        color,
        statuses: burnStacks > 0 ? { burn: burnStacks } : null,
      })
    }
  }
}

/** @this {GameEngine} */
export function _handleMobDeath(mob) {
  if (!mob.alive) return
  mob.alive = false
  this.statsTotals.totalKills += 1
  this.stageKills += 1
  if (this.bestiary) {
    const bKey = mob.kind === 'boss' && !mob._isZoneElite && mob.bossId ? `boss_${mob.bossId}` : mob.kind
    this.bestiary[bKey] = (this.bestiary[bKey] || 0) + 1
  }
  this._incrementQuest('slay_mobs', 1)
  this._onDeathPassives(mob)
  if (mob.kind === 'spore_nest') {
    this._incrementQuest('break_nest', 1)
    this._spawnFloatingText('孢囊巢擊破！', mob.x, mob.y - mob.radius - 3, '#d59bff', 15, true, false, 'status')
  }
  if (mob._isZoneElite && this._flawlessEliteId === mob.id) {
    if (!this._flawlessEliteHit) {
      this._incrementQuest('flawless_elite', 1)
      this._spawnFloatingText('✦ 無傷擊破菁英！', mob.x, mob.y - mob.radius - 6, '#ffe27a', 17, true, true, 'status')
    }
    this._flawlessEliteId = null
  }

  // Execute Aspect: refund 0.9s off all skill CDs
  if (this._hasAspect('execute')) this._reduceSkillCooldowns(0.9)

  // Vampiric Nova Blessing: +5% HP & +3 resonance per stack
  const vampStacks = this._getBlessingStacks('vampiric_nova')
  if (vampStacks > 0 && !this.hero.isDead) {
    const healAmt = Math.round(this.hero.maxHp * 0.05 * vampStacks)
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
    this._gainResonance(3 * vampStacks)
  }

  // Crawler death burst: a small telegraphed blast where it died (punishes standing in the pile)
  if (mob.kind === 'crawler' && !this.hero.isDead) {
    const DB = MOB_ATTACKS.crawler.deathBurst
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'circle',
      x: mob.x,
      y: mob.y,
      radius: DB.radius * (mob._isMini ? 0.75 : 1),
      elapsed: 0,
      duration: DB.windup,
      color: '#c06bff',
      ownerId: null,
      _dmg: mob._baseAtk * DB.dmg,
      _kind: 'deathBurst',
    })
  }

  // Splitter Elite Affix
  if (mob.affix === 'splitter' && !mob._isMini) {
    this._spawnFloatingText('分裂！', mob.x, mob.y - 3, '#ff70a0', 13, false, false)
    const baseOpts = this._isZoneScaledMode()
        ? { scaleMode: this.stageModeId, hpMult: 0.42, scale: 0.72, isMini: true }
        : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth, hpMult: 0.42, scale: 0.72, isMini: true }
    this.mobs.push(this._spawnMob('crawler', mob.x - 4, mob.y + 3, baseOpts))
    this.mobs.push(this._spawnMob('crawler', mob.x + 4, mob.y - 3, baseOpts))
  }

  if (mob.kind === 'boss' && mob._isZoneElite) {
    // Explore zone elite (every 3rd wave): not the real zone boss, so no 討伐 wording or boss quest credit
    soundEngine.setBossIntensity(false)
    this._flashScreen('#ffd670', 0.22)
    this._addShake(0.6)
    if (Math.random() < EXPLORE_DROPS.eliteChestChance) {
      this._notify(`擊退「${mob.name}」！遺落了一個秘寶箱！`, '#ffd870')
      this._spawnChest(mob.x, mob.y, 'legendary', { itemCount: 1 + (Math.random() < EXPLORE_DROPS.eliteChestItems - 1 ? 1 : 0) })
    } else {
      this._notify(`擊退「${mob.name}」！`, '#ffd870')
    }
  } else if (mob.kind === 'boss') {
    this.statsTotals.bossesSlain += 1
    this._incrementQuest('slay_boss', 1)
    soundEngine.setBossIntensity(false)
    this._flashScreen('#ffd670', 0.36)
    this._addShake(0.9)
    this._notify(`已討伐「${mob.name}」！秘寶箱與戰利品降臨戰場！`, '#ffd870')
    const chestRarity =
      this.stageModeId === 'boss_rush' || this._getCurrentDropTier() >= 6 ? 'mythic' : 'legendary'
    this._spawnChest(mob.x, mob.y, chestRarity)
  }

  this._spawnParticles(
    mob.x,
    mob.y,
    mob.kind === 'boss' ? 32 : 14,
    mob.color,
    'diamond',
    mob.kind === 'boss' ? 28 : 18
  )
  this._grantExp(mob._exp)
  this._gainResonance(mob.kind === 'boss' ? SKILL_TUNING.killResonanceBoss : SKILL_TUNING.killResonanceMob)

  // v4: zone materials go straight into the stash (explore only)
  if (this.stageModeId === 'explore') {
    const zone = this._getZone(this.activeZoneId)
    let mats = rollKillMaterials(zone, mob.kind, Boolean(mob.affix), Math.random)
    if (this._passiveOn('scavenger')) mats = this._scaleMaterials(mats, PASSIVE_TUNING.scavengerMats)
    this._addMaterials(mats, { track: true, x: mob.x, y: mob.y })
    if (this.farmSession) {
      this.farmSession.kills += 1
      this.farmSession.exp += mob._exp
    }
  }

  if (mob.kind === 'treasure_imp') {
    soundEngine.playChest()
    this._flashScreen('#ffd670', 0.25)
    this._spawnFloatingText('💎 星盜秘寶噴發！', mob.x, mob.y - 5, '#ffd870', 16, true, true)
    if (this.stageModeId === 'explore') {
      // Explore imps: a gold/crystal burst and sometimes one regular-rarity item
      this._spawnLootFountain(mob.x, mob.y, 0, mob._gold * 1.8, mob._crystals * 1.6, 0)
      if (Math.random() < EXPLORE_DROPS.impItem) this._dropRegularItem(mob)
    } else {
      const count = 2 + (Math.random() < 0.5 ? 1 : 0)
      this._spawnLootFountain(mob.x, mob.y, count, mob._gold * 1.8, mob._crystals * 1.6, 0.14)
    }
  } else {
    const goldMult = this._getGoldDropMult()
    const goldAmount = Math.max(1, Math.round(mob._gold * goldMult))
    this.lootDrops.push({
      id: nextId('loot'),
      x: clamp(mob.x + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(mob.y + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      rarity: 'legendary',
      label: `+${goldAmount}G`,
      isGold: true,
      gold: goldAmount,
      isCrystal: false,
      crystals: 0,
      item: null,
      age: 0,
      magnet: false,
    })

    // Crystal drop on Guardians, Bosses, or 45% of normal mobs
    if (mob.kind === 'boss' || mob.kind === 'guardian' || Math.random() < 0.45) {
      const crystalAmount = Math.max(
        1,
        Math.round(mob._crystals * (1 + this._getBlessingStacks('loot_fortune') * 0.25))
      )
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(mob.x + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(mob.y + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: 'rare',
        label: `星晶 +${crystalAmount}`,
        isGold: false,
        gold: 0,
        isCrystal: true,
        crystals: crystalAmount,
        item: null,
        age: 0,
        magnet: false,
      })
    }

    const lootLvl = this.guildBuffLevels.lootMatrix || 0
    const fortuneStacks = this._getBlessingStacks('loot_fortune')
    const elixirDropMult = this._hasCombatElixir('elixir_fortune') ? 1.45 : 1.0
    const inExplore = this.stageModeId === 'explore'
    const baseDropChance = inExplore
      ? (mob.kind === 'boss'
        ? EXPLORE_DROPS.eliteItem
        : mob.kind === 'guardian'
          ? EXPLORE_DROPS.guardianItem * (1 + fortuneStacks * 0.2)
          : EXPLORE_DROPS.normalItem * (1 + lootLvl * 0.1))
      : mob.kind === 'boss'
        ? 1.0
        : mob.kind === 'guardian'
          ? 0.45 + fortuneStacks * 0.08
          : 0.2 + lootLvl * 0.02 + (this.anomalyId === 'golden_tide' ? 0.1 : 0)
    const finalDropChance = Math.min(1.0, baseDropChance * elixirDropMult)

    if (Math.random() < finalDropChance) {
      const dropTier = this._getCurrentDropTier()
      const bonusRate = this._getBonusHighRarityRate()
      const prefSet = this._getCurrentPreferredSetId()
      let forcedRarity = null
      if (mob.kind === 'boss' && !mob._isZoneElite) {
        if (this.stageModeId === 'boss_rush') {
          forcedRarity = Math.random() < Math.min(0.45, 0.24 + bonusRate) ? 'mythic' : 'legendary'
        } else {
          const roll = Math.random()
          if (dropTier >= 4 && roll < Math.min(0.25, 0.06 + bonusRate)) forcedRarity = 'mythic'
          else if (roll < 0.52 + bonusRate) forcedRarity = 'legendary'
          else forcedRarity = 'epic'
        }
      }
      const item = generateItem(dropTier, forcedRarity, null, bonusRate, prefSet)
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(mob.x + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(mob.y + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: item.rarity,
        label: item.name,
        isGold: false,
        gold: 0,
        isCrystal: false,
        crystals: 0,
        item,
        age: 0,
        magnet: false,
      })
    }
  }

  this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)

  if (this.targetId === mob.id) {
    this._ensureValidTarget()
  }
}

// 餘燼 (burn spreads on death) and 烙印 (mark jumps to the nearest enemy). Statuses are still on the corpse.
/** @this {GameEngine} */
export function _onDeathPassives(mob) {
  if (!mob.statuses || this.passives.every((p) => !p)) return
  const stats = this._computeStats()
  const burn = mob.statuses.burn
  if (stats.ember && burn) {
    for (const o of this.mobs) {
      if (o.alive && o.id !== mob.id && dist(mob.x, mob.y, o.x, o.y) <= PASSIVE_TUNING.emberSpreadRadius + o.radius) {
        this._applyStatus(o, 'burn', burn.stacks, { noReact: true, record: false })
      }
    }
  }
  if (stats.brand && mob.markTimer > 0) {
    const next = this._findNearestMob(mob.x, mob.y, 60)
    if (next && next.id !== mob.id) this._applyStatus(next, 'mark', 1, { record: false })
  }
}

// Scales material counts by a multiplier with stochastic rounding (expected value = qty * mult).
/** @this {GameEngine} */
export function _scaleMaterials(mats, mult) {
  const out = {}
  for (const [id, qty] of Object.entries(mats || {})) {
    const v = qty * mult
    const n = Math.floor(v) + (Math.random() < v - Math.floor(v) ? 1 : 0)
    if (n > 0) out[id] = n
  }
  return out
}

/** @this {GameEngine} */
export function _dropRegularItem(mob) {
  const item = generateItem(this._getCurrentDropTier(), null, null, this._getBonusHighRarityRate(), this._getCurrentPreferredSetId())
  this.lootDrops.push({
    id: nextId('loot'),
    x: clamp(mob.x + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
    y: clamp(mob.y + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
    rarity: item.rarity,
    label: item.name,
    isGold: false,
    gold: 0,
    isCrystal: false,
    crystals: 0,
    item,
    age: 0,
    magnet: false,
  })
}

/** @this {GameEngine} */
export function _getItemSellGold(item) {
  return getItemSellGold(item)
}

/** @this {GameEngine} */
export function _getItemSalvageCrystals(item) {
  return getItemSalvageCrystals(item)
}

/** @this {GameEngine} */
export function _collectLoot(loot) {
  if (loot.isGold) {
    this.gold += loot.gold
    this._trackFarm('gold', loot.gold)
    this._pushLootFeed('', '#ffd670', null, { kind: 'gold', amount: loot.gold, unit: '星幣 +' })
    soundEngine.playCoin()
    return
  }
  if (loot.isCrystal) {
    this.crystals += loot.crystals
    this._trackFarm('crystals', loot.crystals)
    this._pushLootFeed('', '#72ebff', null, { kind: 'crystal', amount: loot.crystals, unit: '星晶 +' })
    soundEngine.playLoot('rare')
    return
  }
  if (loot.item) {
    const item = loot.item
    const rarityInfo = RARITIES[item.rarity] || RARITIES.common
    this._trackFarm('items', 1)

    // Auto-Sell / Auto-Salvage Filter
    if (isAutoSold(item, this.settings.autoSellRarity)) {
      if (this.settings.autoDisposeMode === 'salvage') {
        const gain = this._getItemSalvageCrystals(item)
        this.crystals += gain
        this._trackFarm('crystals', gain)
        soundEngine.playLoot('rare')
        this._pushLootFeed(`自動分解 ${item.name} +${gain} 星晶`, '#72ebff', item.rarity)
      } else {
        const gain = this._getItemSellGold(item)
        this.gold += gain
        this._trackFarm('gold', gain)
        soundEngine.playCoin()
        this._pushLootFeed(`自動出售 ${item.name} +${gain}G`, '#ffd670', item.rarity)
      }
      return
    }

    soundEngine.playLoot(item.rarity)
    const stored = this._storeItemOrSalvage(item)
    if (!stored.stored) {
      this._trackFarm('crystals', stored.crystals)
      this._pushLootFeed(`背包已滿・自動分解 ${item.name} +${stored.crystals} 星晶`, '#72ebff', item.rarity)
    } else {
      if (stored.salvaged) {
        this._trackFarm('crystals', stored.crystals)
        this._pushLootFeed(`背包已滿・分解舊裝 +${stored.crystals} 星晶`, '#72ebff', null)
      }
      this._pushLootFeed(`[${rarityInfo.label}] ${item.name}`, rarityInfo.color, item.rarity)
      if (item.rarity === 'mythic') {
        this._notify(`✦ 獲得神話裝備：${item.name}！`, rarityInfo.color)
        this._pushChat('戰利品', `獲得神話裝備【${item.name}】！`, 'loot')
      } else if (item.rarity === 'legendary') {
        this._notify(`獲得傳說裝備：${item.name}！`, rarityInfo.color)
      }
    }
  }
}

/** @this {GameEngine} */
export function _updateChestsAndShrines(dt) {
  for (let i = this.chests.length - 1; i >= 0; i--) {
    const ch = this.chests[i]
    ch.age += dt
    if (!this.hero.isDead && dist(this.hero.x, this.hero.y, ch.x, ch.y) <= 5.0) {
      this._openChest(ch)
    }
  }
  for (let i = this.shrines.length - 1; i >= 0; i--) {
    const sh = this.shrines[i]
    sh.age += dt
    if (!this.hero.isDead && dist(this.hero.x, this.hero.y, sh.x, sh.y) <= 5.0) {
      this._activateShrine(sh)
    }
  }
}

/** @this {GameEngine} */
export function _updateLoot(dt) {
  for (let i = this.lootDrops.length - 1; i >= 0; i--) {
    const l = this.lootDrops[i]
    l.age += dt
    const d = dist(this.hero.x, this.hero.y, l.x, l.y)
    if (this.settings.pickup && l.age > 0.55 && d < 28) {
      l.magnet = true
    }
    if (l.magnet) {
      const ang = Math.atan2(this.hero.y - l.y, this.hero.x - l.x)
      l.x += Math.cos(ang) * 36 * dt
      l.y += Math.sin(ang) * 36 * dt
    }
    if (d <= 3.8) {
      this.lootDrops.splice(i, 1)
      this._collectLoot(l)
    }
  }
}
