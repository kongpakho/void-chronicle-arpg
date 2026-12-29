import { CORE_TUNING, EQUIP_SLOTS, EXPLORE_ZONES, MANUAL_TECH_TUNING, PASSIVE_TUNING, DUAL_RUNE_TUNING, SKILL_TUNING, STATUS_DEFS, clamp, expForLevel, getSetResonanceTier, getSetCpBonus, SET_CP_VALUE } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _isHeroInSanctuary() {
  for (const z of this.zones) {
    if (z.kind === 'sanctuary' && dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius) {
      return true
    }
  }
  return false
}

/** @this {GameEngine} */
export function _gainResonance(baseAmount) {
  if (baseAmount <= 0) return
  const ultStacks = this._getBlessingStacks('ult_overcharge')
  const setCounts = this._getGearSetCounts()
  let mult = 1 + ultStacks * 0.35
  if ((setCounts.chrono || 0) >= 2) mult *= 1.2 // 時潮 2件: 共鳴獲取 +20%
  if (this.anomalyId === 'resonance_surge') {
    mult *= 1.5
  }
  this.resonance = clamp(this.resonance + baseAmount * mult, 0, 100)
}

/** @this {GameEngine} */
export function _getBonusHighRarityRate() {
  const lootLvl = this.guildBuffLevels.lootMatrix || 0
  const fortuneStacks = this._getBlessingStacks('loot_fortune')
  const anomalyBonus = this.anomalyId === 'golden_tide' ? 0.05 : 0
  const elixirBonus = this._hasCombatElixir('elixir_fortune') ? 0.07 : 0
  return lootLvl * 0.008 + fortuneStacks * 0.04 + anomalyBonus + elixirBonus
}

/** @this {GameEngine} */
export function _getGoldDropMult() {
  const lootLvl = this.guildBuffLevels.lootMatrix || 0
  const fortuneStacks = this._getBlessingStacks('loot_fortune')
  const anomalyMult = this.anomalyId === 'golden_tide' ? 1.45 : 1.0
  const elixirMult = this._hasCombatElixir('elixir_fortune') ? 1.45 : 1.0
  const zoneBonus =
    this._isZoneScaledMode()
      ? (EXPLORE_ZONES.find((z) => z.id === this.activeZoneId)?.goldBonus || 1.0)
      : 1.0
  return (1 + lootLvl * 0.1) * (1 + fortuneStacks * 0.3) * anomalyMult * elixirMult * zoneBonus
}

/** @this {GameEngine} */
export function _buildLightningPoints(x1, y1, x2, y2, segments = 6, jitter = 2.4) {
  const pts = [{ x: x1, y: y1 }]
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.max(0.01, Math.hypot(dx, dy))
  const px = -dy / len
  const py = dx / len
  for (let i = 1; i < segments; i++) {
    const t = i / segments
    const offset = (Math.random() - 0.5) * 2 * jitter
    pts.push({
      x: x1 + dx * t + px * offset,
      y: y1 + dy * t + py * offset,
    })
  }
  pts.push({ x: x2, y: y2 })
  return pts
}

// ==================== GROUNDED 3.0 ARPG STATS & TRADE-OFFS ====================

/** @this {GameEngine} */
export function _computeStatsTickKey() {
  const h = this.hero
  const lowHp = h.maxHp > 0 ? (h.hp < h.maxHp * 0.55 ? 2 : h.hp < h.maxHp * 0.7 ? 1 : 0) : 0
  const inSanc = this._isHeroInSanctuary()
  let sancMult = 0
  if (inSanc) {
    const sz = this.zones.find((z) => z.kind === 'sanctuary' && dist(h.x, h.y, z.x, z.y) <= z.radius)
    sancMult = sz?._powerMult || 1
  }
  const bits =
    (lowHp & 3) |
    ((h.shield > 0 ? 1 : 0) << 2) |
    ((inSanc ? 1 : 0) << 3) |
    ((this._bloodFuryTimer > 0 ? 1 : 0) << 4) |
    ((this._furyShrineTimer > 0 ? 1 : 0) << 5) |
    ((this._chronoUltBuffTimer > 0 ? 1 : 0) << 6) |
    ((this._critBuffTimer > 0 ? 1 : 0) << 7) |
    ((this._dashCritTimer > 0 ? 1 : 0) << 8) |
    ((this._flameThornsTimer > 0 && this._thornsLegacy ? 1 : 0) << 9) |
    ((this._swiftGuardTimer > 0 ? 1 : 0) << 10) |
    ((h.speedBoostTimer > 0 ? 1 : 0) << 11) |
    ((h.whirlTimer > 0 ? 1 : 0) << 12) |
    ((this._chargeState ? 1 : 0) << 13) |
    ((this._decoyHasteTimer > 0 ? 1 : 0) << 14) |
    ((this._heroInBog ? 1 : 0) << 15) |
    ((this._shadowVulnTimer > 0 ? 1 : 0) << 16) |
    ((this._shareSummonTimer > 0 ? 1 : 0) << 17)
  return `${this.level}|${this._gearRev}|${bits}|${sancMult}|${this._bloodFuryPowerMult || 1}|${this._swiftGuardBonus || 0}|${this._shareSummonBonus || 0}`
}

/** @this {GameEngine} */
export function _computeStats() {
  if (this._inTick && !this._rawCpOnly) {
    const key = this._computeStatsTickKey()
    if (this._tickStatsCache && this._tickStatsKey === key) return this._tickStatsCache
    const res = this._computeStatsUncached()
    this._tickStatsCache = res
    this._tickStatsKey = key
    return res
  }
  return this._computeStatsUncached()
}

/** @this {GameEngine} */
export function _computeStatsUncached() {
  let eqAtk = 0
  let eqHp = 0
  let eqDef = 0
  let eqCrit = 0
  let eqHaste = 0
  let setBonusCount = 0

  for (const slotDef of EQUIP_SLOTS) {
    const item = this.equipment[slotDef.key]
    if (!item) continue
    const enhMult = 1 + this.getSlotEnhance(slotDef.key) * 0.11
    eqAtk += (item.atk || 0) * enhMult
    eqHp += (item.hp || 0) * enhMult
    eqDef += (item.def || 0) * enhMult
    eqCrit += item.crit || 0
    eqHaste += item.haste || 0
    if (item.setId) setBonusCount += 1
  }

  const setCounts = this._getGearSetCounts()
  const totalSlotEnhance = this.getTotalSlotEnhance()
  const resTier = getSetResonanceTier(totalSlotEnhance)
  const r1 = resTier >= 1
  const r2 = resTier >= 2
  const r3 = resTier >= 3

  const storm2 = (setCounts.storm || 0) >= 2
  const storm4 = (setCounts.storm || 0) >= 4
  const blood2 = (setCounts.blood || 0) >= 2
  const blood4 = (setCounts.blood || 0) >= 4
  const bastion2 = (setCounts.bastion || 0) >= 2
  const bastion4 = (setCounts.bastion || 0) >= 4
  const fleet2 = (setCounts.fleet || 0) >= 2
  const fleet4 = (setCounts.fleet || 0) >= 4
  const frost2 = (setCounts.frost || 0) >= 2
  const frost4 = (setCounts.frost || 0) >= 4
  const eclipse2 = (setCounts.eclipse || 0) >= 2
  const eclipse4 = (setCounts.eclipse || 0) >= 4
  const titan2 = (setCounts.titan || 0) >= 2
  const titan4 = (setCounts.titan || 0) >= 4
  const chrono2 = (setCounts.chrono || 0) >= 2
  const chrono4 = (setCounts.chrono || 0) >= 4

  const lowHpThreshold = blood4 && r2 ? 0.7 : 0.55
  const isLowHp = this.hero.maxHp > 0 && this.hero.hp < this.hero.maxHp * lowHpThreshold
  const isShielded = this.hero.shield > 0

  // Base Lv.1 Hero stats (grounded progression)
  const baseHp = 340 + (this.level - 1) * 26
  const baseAtk = 26 + (this.level - 1) * 4.5
  const baseDef = 10 + (this.level - 1) * 2

  // Multipliers & Trade-off Cons
  const core = this.coreTalent
  const P = (id) => this._passiveOn(id)
  let atkMult = 1 + (this.guildBuffLevels.atkAura || 0) * 0.04
  if (core === 'glass_cannon') atkMult *= CORE_TUNING.glassCannonDmg // 玻璃大砲: +35% damage ...
  if (core === 'lone_wolf') atkMult *= CORE_TUNING.loneWolfDmg // 孤狼: +25% damage (no summon skills)
  atkMult *= 1 + this._getBlessingStacks('atk_surge') * 0.14
  if (this._hasCombatElixir('elixir_fury')) atkMult *= 1.22

  let combatAtkBonus = 1.0
  if (this._isHeroInSanctuary()) {
    const sz = this.zones.find((z) => z.kind === 'sanctuary' && dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius)
    combatAtkBonus += SKILL_TUNING.sanctuaryAtk * (sz?._powerMult || 1)
  }
  if (this._bloodFuryTimer > 0) combatAtkBonus += SKILL_TUNING.bloodFuryAtk * (this._bloodFuryPowerMult || 1)
  if (this._furyShrineTimer > 0) combatAtkBonus += 0.4
  if (this._chronoUltBuffTimer > 0) combatAtkBonus += 0.2 // 時潮覺醒 III: 終極技後 4s +20% 全傷害
  const atk = Math.max(1, Math.round((baseAtk + eqAtk) * atkMult * combatAtkBonus))

  let hpMult = 1 + this._getBlessingStacks('vital_aegis') * 0.18
  if (core === 'glass_cannon') hpMult *= CORE_TUNING.glassCannonHp // ... -30% max HP
  if (storm2) hpMult *= r1 ? 0.96 : 0.92 // Storm 2pc Con: -8% maxHp (halved at Resonance I)
  if (eclipse2) hpMult *= r1 ? 0.96 : 0.92 // Eclipse 2pc Con: -8% maxHp (halved at Resonance I)
  if (bastion2) hpMult *= 1.22 // Bastion 2pc Pro: +22% maxHp
  if (this._hasCombatElixir('elixir_bastion')) hpMult *= 1.25
  const maxHp = Math.max(100, Math.round((baseHp + eqHp) * hpMult))

  let defMult = 1.0
  if (storm4 && !r3) defMult *= 0.85 // Storm 4pc Con: -15% DEF (removed at Awakening III)
  if (frost4 && !r3) defMult *= 0.9 // Frost 4pc Con: -10% DEF (removed at Awakening III)
  if (titan2 && r1) defMult *= 1.15 // Titan Resonance I: +15% DEF
  if (this._bloodFuryTimer > 0) defMult *= 0.75 // Blood Fury Con: -25% DEF
  if (this._hasCombatElixir('elixir_bastion')) defMult *= 1.25
  const def = Math.max(0, Math.round((baseDef + eqDef) * defMult))

  // Crit Chance: capped at 75% unless temporary Perfect Dodge / Dash Master buff pushes higher!
  const critArrayLvl = this.guildBuffLevels.critArray || 0
  const critStormStacks = this._getBlessingStacks('crit_storm')
  const anomalyCrit = this.anomalyId === 'crit_festival' ? 12 : 0
  const staticCrit = clamp(
    8 + eqCrit + critArrayLvl * 1.5 + critStormStacks * 6 + anomalyCrit,
    5,
    75
  )
  const tempCrit = (this._critBuffTimer > 0 ? 35 : 0) + (this._dashCritTimer > 0 ? 25 : 0)
  const noCrit = core === 'night_watch' // 守夜人: cannot crit
  const naturalCrit = clamp(staticCrit + tempCrit, 5, 100)
  const critChance = noCrit ? 0 : naturalCrit

  const anomalyCritMult = this.anomalyId === 'crit_festival' ? 0.25 : 0
  const rawCritMult =
    1.55 +
    critArrayLvl * 0.05 +
    critStormStacks * 0.18 +
    anomalyCritMult +
    (this._hasCombatElixir('elixir_fury') ? 0.25 : 0) +
    (this._bloodFuryTimer > 0 ? SKILL_TUNING.bloodFuryCritDmg * (this._bloodFuryPowerMult || 1) : 0) -
    (bastion4 && !r3 ? 0.18 : 0) // Bastion 4pc Con: -18% critMult (removed at Awakening III)
  const critMult = Number(Math.max(1.2, rawCritMult).toFixed(2))

  const cdAccelStacks = this._getBlessingStacks('cd_accel')
  const shrineHaste = this._furyShrineTimer > 0 ? 40 : 0
  const setHaste =
    (fleet2 ? 12 : 0) +
    (fleet4 && r2 ? 6 : 0) +
    (chrono2 ? 18 + (r1 ? 10 : 0) : 0)
  const haste = Math.min(120, Math.round(eqHaste + setHaste + cdAccelStacks * 18 + shrineHaste))

  // Secondary Build Modifiers
  let shieldMult = 1 + this._getBlessingStacks('vital_aegis') * 0.28
  if (blood2) shieldMult *= r1 ? 0.875 : 0.75 // Blood 2pc Con: -25% shieldMult (halved at Resonance I)
  if (chrono4 && !r3) shieldMult *= 0.85 // Chrono 4pc Con: -15% shieldMult (removed at Awakening III)
  if (bastion2) shieldMult *= r1 ? 1.45 : 1.3 // Bastion 2pc Pro: +30% (+45% at Resonance I)
  if (this._hasCombatElixir('elixir_bastion')) shieldMult *= 1.3

  let moveSpeedMult = 1.0
  if (storm4) moveSpeedMult *= 1.15 // Storm 4pc Pro: +15% speed
  if (bastion2) moveSpeedMult *= r1 ? 0.96 : 0.92 // Bastion 2pc Con: -8% speed (halved at Resonance I)
  if (titan2) moveSpeedMult *= r1 ? 0.97 : 0.94 // Titan 2pc Con: -6% speed (halved at Resonance I)
  if (this._flameThornsTimer > 0 && this._thornsLegacy && isShielded) moveSpeedMult *= 0.88 // Legacy Flame Thorns Con
  if (this._swiftGuardTimer > 0) moveSpeedMult *= 1 + (this._swiftGuardBonus || DUAL_RUNE_TUNING.swiftGuardMoveBonus)
  if (this.hero.speedBoostTimer > 0) moveSpeedMult *= 1.16
  if (this.hero.whirlTimer > 0) moveSpeedMult *= 0.8 // 旋刃風暴: -20% move speed while spinning
  if (this._chargeState) moveSpeedMult *= MANUAL_TECH_TUNING.chargeMoveSpeedMult // v6 phase D: slower while charging
  if (this._decoyHasteTimer > 0) moveSpeedMult *= 1.3 // 相位分身: +30% for 1.5 s
  if (this.anomalyId === 'hyper_gravity') moveSpeedMult *= 1.2
  if (this._heroInBog && this._hazardDef?.kind === 'bog') moveSpeedMult *= this._hazardDef.slow // 孢子沼澤

  let dmgTakenMult = 1.0
  if (blood4 && !r3) dmgTakenMult *= 1.12 // Blood 4pc Con: +12% dmg taken (removed at Awakening III)
  if (eclipse4 && !r3) dmgTakenMult *= 1.1 // Eclipse 4pc Con: +10% dmg taken (removed at Awakening III)
  if (bastion4 && r2 && isShielded) dmgTakenMult *= 0.9 // Bastion Resonance II: -10% dmg taken while shielded
  if (this._shadowVulnTimer > 0) dmgTakenMult *= 1.15 // Shadow Pierce Con: +15% dmg taken for 2s

  let lifestealPct = 0
  if (blood2) lifestealPct += 0.05 + (blood4 && r2 ? 0.03 : 0)
  if (this._hasAspect('lifesteal')) lifestealPct += 0.05
  if (this._bloodFuryTimer > 0) lifestealPct += SKILL_TUNING.bloodFuryLifesteal * (this._bloodFuryPowerMult || 1)

  const skillDmgMult =
    (1 + (storm2 ? 0.1 : 0) + (storm4 && r3 ? 0.12 : 0)) *
    (chrono2 ? (r1 ? 0.97 : 0.94) : 1) *
    (P('commander') ? PASSIVE_TUNING.commanderSkillDmg : 1)
  const basicDmgMult = (fleet2 ? (r1 ? 0.925 : 0.85) : 1.0) * (frost2 ? (r1 ? 0.95 : 0.9) : 1.0)
  const skill1DmgMult = fleet4 && !r3 ? 0.85 : 1.0 // Fleet 4pc Con: -15% skill 1 dmg (removed at Awakening III)
  const shareMult = this._shareSummonTimer > 0 ? 1 + (this._shareSummonBonus || DUAL_RUNE_TUNING.shareSummonBonus) : 1.0
  const summonDmgMult = (fleet2 ? 1.32 + (fleet4 && r2 ? 0.22 : 0) : 1.0) * (1 + this._getBlessingStacks('sentinel_fleet') * 0.22) * shareMult
  const summonCapBonus = (fleet4 ? 1 + (r3 ? 1 : 0) : 0) + this._getBlessingStacks('sentinel_fleet') + (P('commander') ? PASSIVE_TUNING.commanderSummonBonus : 0)
  const summonDurMult = fleet2 && r1 ? 1.2 : 1.0
  const lowHpDmgMult = 1.0
  const staggerMult =
    (1 +
      this._getBlessingStacks('shatter_breaker') * 0.35 +
      (bastion4 ? 0.45 + (r3 ? 0.3 : 0) : 0) +
      (titan2 ? 0.3 : 0)) *
    (core === 'night_watch' ? CORE_TUNING.nightWatchStagger : 1)
  const bastionThornsActive = false // v6: Bastion 4pc no longer has a thorns pulse
  // v6/v7 status & reaction modifiers
  const burnCapBonus = (blood2 ? 2 : 0) + this._getBlessingStacks('ember_core') * 2 + (P('ember') ? PASSIVE_TUNING.emberBurnCap : 0)
  const affinityStatusMult = core === 'elemental_affinity' ? CORE_TUNING.affinityStatusDmgMult : 1
  const burnDmgMult = affinityStatusMult * (blood2 && r1 ? 1.25 : 1.0)
  const dischargeDmgMult = (storm2 ? 1.4 + (r1 ? 0.25 : 0) : 1.0) * affinityStatusMult
  const dischargeCrit = this._getBlessingStacks('storm_conduit') > 0
  const chillStackBonus = this._getBlessingStacks('deep_freeze') + (frost2 ? 1 : 0)
  const reactionDmgMult = (1 + this._getBlessingStacks('chain_catalyst') * 0.25) * affinityStatusMult
  const bloodReactionMult = blood4 && isLowHp ? (r3 ? 1.9 : 1.6) : 1.0
  const stormOverloadOnCrit = storm4
  const stormOverloadResBonus = storm4 && r2 ? 6 : 0
  const stormExtraTargets = storm4 && r2 ? 1 : 0
  const stormShockedCritBonus = storm4 && r3 ? 12 : 0
  const bloodCritHealPct = blood4 && r3 ? 0.02 : 0
  const bastionChillOnDefense = bastion4
  const bastionChillStacks = bastion4 && r2 ? 3 : 2
  const bastionBreakShieldPct = bastion4 && r3 ? 0.12 : 0
  const fleetStatusShare = fleet4
  const fleetSummonCritBonus = fleet4 && r3 ? 15 : 0
  const frostShatterMult = frost2 ? 1.35 + (r1 ? 0.2 : 0) : 1.0
  const frostVsChilledDmgMult = frost4 ? 1.22 : 1.0
  const frostShatterStaggerBonus = frost4 && r2 ? 18 : 0
  const frostFrozenCritMultBonus = frost4 && r2 ? 0.25 : 0
  const eclipseMarkCritBonus = eclipse2 ? 12 : 0
  const eclipseMarkCritMultBonus = eclipse2 ? 0.22 : 0
  const eclipseExecuteDmgMult = eclipse4 ? 1.25 : 1.0
  const eclipseCritAppliesMark = eclipse4 && r2
  const eclipseFullChainCritMultBonus = eclipse4 && r3 ? 0.3 : 0
  const chainDmgPerStackBonus = eclipse4 ? 0.04 : 0
  const titanFullChargeDmgMult = titan4 ? 1.28 : 1.0
  const titanCdPenaltyMult = titan4 && !r3 ? 1.08 : 1.0
  const titanFullChargeStaggerBonus = titan4 && r2 ? 20 : 0
  const titanParryDmgMult = titan4 && r2 ? 1.35 : 1.0
  const titanFullChargeAwaken = titan4 && r3
  const chronoCancelCdRefund = chrono4 ? 0.8 : 0
  const chronoSpellSupportCdMult = chrono4 ? 0.88 : 1.0
  const chronoCastRefundChance = chrono4 && r2 ? 0.25 : 0
  const chronoUltCdMult = chrono4 && r3 ? 0.8 : 1.0
  const chronoUltBuffOnCast = chrono4 && r3
  // v6 wave 2 passives / core talents (CP deliberately ignores the AFK-only damage bonus: idle.js models it)
  const markDuration = (P('brand') ? PASSIVE_TUNING.brandMarkDuration : STATUS_DEFS.mark.duration) + (eclipse2 && r1 ? 3 : 0)
  const chillFreezeAt = Math.min(
    P('permafrost') ? PASSIVE_TUNING.permafrostFreezeAt : STATUS_DEFS.chill.maxStacks,
    frost4 && r3 ? 4 : STATUS_DEFS.chill.maxStacks
  )
  const chillFreezeMult = (P('permafrost') ? PASSIVE_TUNING.permafrostFreezeMult : 1) * (frost4 ? 1.35 : 1)
  const conductorExtra = P('conductor') ? PASSIVE_TUNING.conductorExtraTargets : 0
  const afkDmgMult = P('automation') ? PASSIVE_TUNING.automationDmg : 1
  const plainDmgMult = core === 'elemental_affinity' ? CORE_TUNING.affinityPlainDmg : 1
  const extraStatusStacks = core === 'elemental_affinity' ? CORE_TUNING.affinityExtraStacks : 0
  const statusedTargetDmgMult = core === 'elemental_affinity' ? CORE_TUNING.affinityStatusedTargetDmg : 1
  const downTimeMult = core === 'night_watch' ? CORE_TUNING.nightWatchDownTime : 1
  const downedDmgMult = (core === 'night_watch' ? CORE_TUNING.nightWatchDownedDmg : 1) * (titan4 ? 1.25 : 1)
  // phase D + gear v7: chain cap & charge time multiplier
  const chainMaxStacks =
    MANUAL_TECH_TUNING.chainBaseCap +
    (P('chain_master') ? PASSIVE_TUNING.chainMasterCap - MANUAL_TECH_TUNING.chainBaseCap : 0) +
    (eclipse4 && r2 ? 1 : 0)
  const chargeTimeMult = (P('focus') ? PASSIVE_TUNING.focusChargeTime : 1) * (titan2 ? 0.8 : 1)

  const statCp = Math.round(atk * 3.4 + maxHp * 0.42 + def * 3.0 + (noCrit ? naturalCrit : critChance) * 14 + haste * 10 + (critMult - 1) * 120)
  // gear v7.1: active sets add their calibrated value on top of stat CP (see SET_CP_VALUE)
  const setCp = this._rawCpOnly
    ? { total: 0, parts: [] }
    : getSetCpBonus(setCounts, resTier, (needs) => this._loadoutCanTrigger(needs, { bastion4 }))
  const cp = Math.round(statCp * (1 + setCp.total))

  const cutoff = this.time - 5.0
  this._dpsSamples = this._dpsSamples.filter((s) => s.t >= cutoff)
  const dmgSum = this._dpsSamples.reduce((acc, s) => acc + s.dmg, 0)
  const dps = Math.round(dmgSum / 5)

  return {
    cp,
    statCp,
    setCpBonus: Number(setCp.total.toFixed(3)),
    setCpParts: setCp.parts.map((p) => ({ ...p, value: Number(p.value.toFixed(3)) })),
    atk,
    def,
    maxHp,
    critChance: Number(critChance.toFixed(1)),
    critMult,
    haste,
    dps,
    shieldMult: Number(shieldMult.toFixed(2)),
    moveSpeedPct: Math.round(moveSpeedMult * 100),
    moveSpeedMult,
    dmgTakenMult,
    dmgTakenPct: Math.round(dmgTakenMult * 100),
    lifestealPct: Number((lifestealPct * 100).toFixed(1)),
    lifestealRate: lifestealPct,
    skillDmgMult,
    basicDmgMult,
    skill1DmgMult,
    summonDmgMult,
    summonCapBonus,
    summonDurMult,
    lowHpDmgMult,
    staggerMult,
    bastionThornsActive,
    burnCapBonus,
    burnDmgMult,
    dischargeDmgMult,
    dischargeCrit,
    chillStackBonus,
    reactionDmgMult,
    bloodReactionMult,
    stormOverloadOnCrit,
    stormOverloadResBonus,
    stormExtraTargets,
    stormShockedCritBonus,
    bloodCritHealPct,
    bastionChillOnDefense,
    bastionChillStacks,
    bastionBreakShieldPct,
    fleetStatusShare,
    fleetSummonCritBonus,
    frostShatterMult,
    frostVsChilledDmgMult,
    frostShatterStaggerBonus,
    frostFrozenCritMultBonus,
    eclipseMarkCritBonus,
    eclipseMarkCritMultBonus,
    eclipseExecuteDmgMult,
    eclipseCritAppliesMark,
    eclipseFullChainCritMultBonus,
    chainDmgPerStackBonus,
    titanFullChargeDmgMult,
    titanCdPenaltyMult,
    titanFullChargeStaggerBonus,
    titanParryDmgMult,
    titanFullChargeAwaken,
    chronoCancelCdRefund,
    chronoSpellSupportCdMult,
    chronoCastRefundChance,
    chronoUltCdMult,
    chronoUltBuffOnCast,
    totalSlotEnhance,
    setResonanceTier: resTier,
    markDuration,
    chillFreezeAt,
    chillFreezeMult,
    conductorExtra,
    afkDmgMult,
    plainDmgMult,
    extraStatusStacks,
    statusedTargetDmgMult,
    downTimeMult,
    downedDmgMult,
    noCrit,
    chainMaxStacks,
    chargeTimeMult,
    executioner: P('executioner'),
    ember: P('ember'),
    brand: P('brand'),
    rejuvenate: P('rejuvenate'),
    shieldConvert: P('shield_convert'),
    undying: P('undying'),
    perfectionist: P('perfectionist'),
    conductor: P('conductor'),
    totalKills: this.statsTotals.totalKills,
    bossesSlain: this.statsTotals.bossesSlain,
    maxCombo: this.statsTotals.maxCombo,
    perfectDodges: this.statsTotals.perfectDodges,
    setBonusCount,
  }
}

/** @this {GameEngine} */
export function _recomputeMaxHp(fullHeal = false) {
  const stats = this._computeStats()
  const prevMax = this.hero.maxHp || stats.maxHp
  this.hero.maxHp = stats.maxHp
  if (fullHeal) {
    this.hero.hp = stats.maxHp
  } else if (prevMax > 0) {
    const ratio = this.hero.hp / prevMax
    this.hero.hp = clamp(Math.round(ratio * stats.maxHp), 1, stats.maxHp)
  }
}

/** @this {GameEngine} */
export function _grantExp(amount) {
  if (amount <= 0) return
  this.exp += amount
  let leveled = false
  while (this.exp >= this.expMax) {
    this.exp -= this.expMax
    this.level += 1
    this.skillPoints += 1
    this.expMax = expForLevel(this.level)
    leveled = true
  }
  if (leveled) {
    this._recomputeMaxHp(true)
    soundEngine.playLevelUp()
    this._spawnFloatingText(`LEVEL UP! Lv.${this.level}`, this.hero.x, this.hero.y - 6, '#ffd870', 18, true, true)
    this._spawnParticles(this.hero.x, this.hero.y, 24, '#ffd870', 'diamond', 22)
    this._notify(`等級提升至 Lv.${this.level}！獲得 +1 技能點`, '#ffd870')
    this._pushChat('系統', `恭喜升級至 Lv.${this.level}，生命已完全恢復並獲得 1 點技能點！`, 'system')
  }
}

/** @this {GameEngine} */
export function _incrementQuest(questId, delta = 1) {
  for (const q of this.quests) {
    if (q.id === questId && !q.claimed) {
      q.progress = Math.min(q.goal, q.progress + delta)
    }
  }
}
