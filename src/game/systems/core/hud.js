import { BLESSINGS, BOSS_ROSTER, CORE_SLOT_RULE, CORE_TALENTS, DEFAULT_KEYBINDS, EQUIP_SLOTS, EXPLORE_ZONES, GEAR_SET_LIST, HUB_STATIONS, MANUAL_TECH_TUNING, MAX_PRESETS, MOB_ATTACKS, PASSIVE_LIBRARY, RIFT_ANOMALIES, SHOP_ITEMS, SKILL_LIBRARY, SKILL_TUNING, STAGE_MODES, TRIAL_MODES, getBossConfig, getComboRank, getSetResonanceTier, getZoneTheme } from '../../constants.js'
import { itemSummary } from '../../items.js'
import { cloneAiStrategy, cloneDualRunes } from '../../save.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== HUD SNAPSHOT (3.0 SHARED INTERFACE CONTRACT) ====================

// What the player should work toward next (UI progress bar). items[].id are material ids.
/** @this {GameEngine} */
export function _getNextGoal(cp) {
  const target = EXPLORE_ZONES.find((z) => this._isZoneUnlocked(z.id) && !this.zoneProgress[z.id]?.cleared)
  if (target) {
    const cost = target.bossSigilCost || {}
    const items = Object.entries(cost).map(([id, need]) => ({ id, have: this.materials[id] || 0, need }))
    const pct = items.length
      ? items.reduce((sum, it) => sum + Math.min(1, it.have / Math.max(1, it.need)), 0) / items.length
      : 1
    const bossName = getBossConfig(target.tier, target.bossId)?.name || '區域頭目'
    if (pct >= 1) {
      return {
        kind: 'boss',
        zoneId: target.id,
        label: `討伐戰已就緒：${target.name}・${bossName}`,
        items,
        pct: 1,
        cp,
        recCp: Math.round(target.recCp * 1.3),
      }
    }
    return {
      kind: 'sigil',
      zoneId: target.id,
      label: `鍛造討伐印記：${target.name}`,
      items,
      pct: Number(pct.toFixed(3)),
      cp,
      recCp: Math.round(target.recCp * 1.3),
    }
  }
  const last = EXPLORE_ZONES[EXPLORE_ZONES.length - 1]
  const need = Math.round(last.recCp * 1.3)
  return {
    kind: 'zone',
    zoneId: last.id,
    label: '全區域已討伐・提升戰力挑戰更高的深淵高塔',
    items: [],
    pct: Number(Math.min(1, cp / Math.max(1, need)).toFixed(3)),
    cp,
    recCp: need,
  }
}

/** @this {GameEngine} */
export function getHudSnapshot() {
  const stats = this._computeStats()
  const target = this.scene === 'combat' ? this.mobs.find((m) => m.id === this.targetId && m.alive) || null : null
  const boss = this.scene === 'combat' ? this.mobs.find((m) => m.kind === 'boss' && m.alive) || null : null

  const activeBuffs = []
  if (this.hero.shield > 0 && this.hero.shieldTimer > 0) {
    activeBuffs.push({ id: 'shield', label: '虛空護盾', timer: Number(this.hero.shieldTimer.toFixed(1)), color: '#5ed8e8' })
  }
  if (this._critBuffTimer > 0) {
    activeBuffs.push({ id: 'crit', label: '極限暴擊 +35%', timer: Number(this._critBuffTimer.toFixed(1)), color: '#72ebff' })
  }
  if (this._dashCritTimer > 0) {
    activeBuffs.push({ id: 'dash_crit', label: '幻步暴擊 +25%', timer: Number(this._dashCritTimer.toFixed(1)), color: '#84f3ff' })
  }
  if (this._chronoUltBuffTimer > 0) {
    activeBuffs.push({ id: 'chrono_ult', label: '時潮覺醒 +20% 傷害', timer: Number(this._chronoUltBuffTimer.toFixed(1)), color: '#7ef2c8' })
  }
  if (this.hero.speedBoostTimer > 0) {
    activeBuffs.push({ id: 'speed', label: '星馳加速', timer: Number(this.hero.speedBoostTimer.toFixed(1)), color: '#71e0a0' })
  }
  if (this._flameThornsTimer > 0) {
    activeBuffs.push({ id: 'flame_thorns', label: '星炎荊棘 (-12%速)', timer: Number(this._flameThornsTimer.toFixed(1)), color: '#ff8a5c' })
  }
  if (this._chronoTimer > 0) {
    activeBuffs.push({ id: 'chrono_haste', label: '時空超頻 1.75x', timer: Number(this._chronoTimer.toFixed(1)), color: '#88f7ff' })
  }
  if (this._bloodFuryTimer > 0) {
    activeBuffs.push({ id: 'blood_fury', label: '血怒超載 (-25%防)', timer: Number(this._bloodFuryTimer.toFixed(1)), color: '#ff5d85' })
  }
  if (this._shadowVulnTimer > 0) {
    activeBuffs.push({ id: 'shadow_vuln', label: '破綻 (+15%承傷)', timer: Number(this._shadowVulnTimer.toFixed(1)), color: '#ff79b0' })
  }
  if (this._furyShrineTimer > 0) {
    activeBuffs.push({ id: 'fury_shrine', label: '狂暴星柱', timer: Number(this._furyShrineTimer.toFixed(1)), color: '#ff945e' })
  }
  if (this._perfectTimer > 0) {
    activeBuffs.push({ id: 'perfectionist', label: '完美主義 (冷卻 2x)', timer: Number(this._perfectTimer.toFixed(1)), color: '#ffe08a' })
  }
  if (this._isHeroInSanctuary()) {
    activeBuffs.push({ id: 'sanctuary', label: `星靈聖域 +${Math.round(SKILL_TUNING.sanctuaryAtk * 100)}%攻`, timer: 1.0, color: '#8cf5c8' })
  }
  for (const elId of this.combatElixirs) {
    const def = SHOP_ITEMS.find((s) => s.id === elId)
    if (def) {
      activeBuffs.push({ id: def.id, label: def.name, timer: null, color: def.color })
    }
  }

  const blessingsList = BLESSINGS.filter((b) => (this.blessings[b.id] || 0) > 0).map((b) => ({
    ...b,
    stacks: this.blessings[b.id],
    count: this.blessings[b.id],
  }))

  const enhanceInfo = {}
  const reforgeCosts = {}
  for (const s of EQUIP_SLOTS) {
    enhanceInfo[s.key] = this.getEnhanceInfo(s.key)
    reforgeCosts[s.key] = this.getReforgeCost(s.key)
  }

  const unlockedRunesCopy = {}
  for (const k of Object.keys(this.unlockedRunes)) {
    unlockedRunesCopy[k] = [...this.unlockedRunes[k]]
  }
  const skillsState = {}
  for (const def of SKILL_LIBRARY) skillsState[def.id] = this.getSkillState(def.id)

  return {
    scene: this.scene,
    stageModeId: this.stageModeId,
    stageMode: STAGE_MODES[this.stageModeId] || STAGE_MODES.hub,
    activeZoneId: this.activeZoneId,
    activeZone: EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || null,
    activeTrialId: this.activeTrialId,
    duel: { ...this.duel },
    passages: this.waveState === 'passage' ? this.routeChoices : [],
    peril: this.peril || 0,
    eclipseBest: this.statsTotals.eclipseBest || 0,
    eclipseDodges: this.stageModeId === 'eclipse' ? this.eclipseDodges : 0,
    activeTrial: TRIAL_MODES.find((t) => t.id === this.activeTrialId) || null,
    towerFloor: this.towerFloor,
    highestTowerFloor: this.highestTowerFloor,
    riftDepth: this.riftDepth,
    zoneThemeIndex: this.zoneThemeIndex,
    zoneTheme: getZoneTheme(this.zoneThemeIndex),
    stageTimer: Number(Math.max(0, this.stageTimer).toFixed(1)),
    stageKills: this.stageKills,
    anomaly: RIFT_ANOMALIES.find((a) => a.id === this.anomalyId) || RIFT_ANOMALIES[0],
    wave: this.wave,
    waveEvent: this.waveEvent || null,
    hazard: this._hazardDef ? { kind: this._hazardDef.kind, name: this._hazardDef.name, icon: this._hazardDef.icon, desc: this._hazardDef.desc } : null,
    maxWave: this.maxWave,
    waveState: this.waveState,
    lastClearSummary: this.lastClearSummary ? { ...this.lastClearSummary } : null,
    bannerText: this.bannerText,
    bannerSub: this.bannerSub,
    level: this.level,
    exp: this.exp,
    expMax: this.expMax,
    auto: this._autoActive(),
    autoPreference: this.auto,
    autoAllowed: this.stageModeId === 'explore',
    gold: this.gold,
    crystals: this.crystals,
    cores: this.cores,
    skillPoints: this.skillPoints,
    maxInventory: this.maxInventory,
    inventoryCount: this.inventory.length,
    activeElixirs: [...this.activeElixirs],
    combatElixirs: [...this.combatElixirs],
    shopPurchases: { ...this.shopPurchases },
    enhancePity: { ...this.enhancePity },
    mythicCraftPity: this.mythicCraftPity || 0,
    enhanceInfo,
    reforgeCosts,
    craftCosts: {
      standard: this.getCraftCost(false),
      mythic: this.getCraftCost(true),
      sets: Object.fromEntries(
        GEAR_SET_LIST.map((g) => [g.id, { standard: this.getCraftCost(false, g.id), mythic: this.getCraftCost(true, g.id) }])
      ),
    },
    bossRosterCount: BOSS_ROSTER.length,
    hero: {
      hp: this.hero.hp,
      maxHp: this.hero.maxHp,
      shield: this.hero.shield,
      maxShield: this.hero.maxShield,
      resonance: Math.round(this.resonance),
      ultCost: this._ultCost(),
      undyingCd: Number((this._undyingCd || 0).toFixed(1)),
      whirlTimer: Number((this.hero.whirlTimer || 0).toFixed(2)),
      parryTimer: Number((this.hero.parryTimer || 0).toFixed(2)),
      isDead: this.hero.isDead,
      x: this.hero.x,
      y: this.hero.y,
    },
    stats,
    activeSets: this.getActiveSets(),
    lastDeath: this.lastDeath || null,
    activeAspects: this.getActiveAspects(),
    combo: this.combo,
    comboRank: getComboRank(this.combo),
    cooldowns: { ...this.cooldowns },
    cooldownMax: { ...this._cooldownMax }, // last full cooldown of each slot (haste / Lv.5 included)
    loadout: [...this.loadout],
    skills: skillsState,
    canEditLoadout: this._canEditLoadout(),
    // v6 phase B wave 2
    passives: [...this.passives],
    coreTalent: this.coreTalent,
    coreSlotOpen: this.coreSlotOpen,
    coreSlotRule: CORE_SLOT_RULE.label,
    passiveState: Object.fromEntries(PASSIVE_LIBRARY.map((d) => [d.id, this.getPassiveState(d.id)])),
    coreState: Object.fromEntries(CORE_TALENTS.map((d) => [d.id, this.getCoreState(d.id)])),
    presets: this.presets.map((pr) => ({
      ...pr,
      loadout: [...pr.loadout],
      skillRunes: { ...pr.skillRunes },
      skillDualRunes: cloneDualRunes(pr.skillDualRunes),
      passives: [...pr.passives],
      aiStrategy: cloneAiStrategy(pr.aiStrategy),
    })),
    activePresetId: this.activePresetId,
    maxPresets: MAX_PRESETS,
    // v6 phase D: manual tech & AFK AI strategy
    chain: {
      stacks: this._chainStacks,
      maxStacks: stats.chainMaxStacks,
      timer: Number((this._chainTimer || 0).toFixed(2)),
      maxTimer: MANUAL_TECH_TUNING.chainDecay,
      windowTimer: Number((this._chainWindow || 0).toFixed(2)),
      lastType: this._chainLastType,
      dmgBonusPct: Math.round(
        this._chainStacks * (MANUAL_TECH_TUNING.chainDmgPerStack + (stats.chainDmgPerStackBonus || 0)) * 100
      ),
    },
    charge: this._chargeState
      ? {
          key: this._chargeState.key,
          skillId: this._chargeState.skillId,
          ratio: Number(this._chargeState.ratio.toFixed(3)),
          full: Boolean(this._chargeState.full),
          maxTime: this._chargeState.maxTime,
          color: this._chargeState.color,
        }
      : null,
    canCancel: this._skillRecoveryTimer > 0 && this.cooldowns.dash <= 0,
    aiStrategy: cloneAiStrategy(this.aiStrategy),
    ultCost: this._ultCost(),
    skillLevels: { ...this.skillLevels },
    skillRunes: { ...this.skillRunes },
    unlockedRunes: unlockedRunesCopy,
    unlockedDualRunes: { ...this.unlockedDualRunes },
    skillDualRunes: cloneDualRunes(this.skillDualRunes),
    blessings: blessingsList,
    pendingBlessings: this.pendingBlessings.map((b) => ({ ...b })),
    routeChoices: this.routeChoices.map((r) => ({ ...r })),
    hubStations: HUB_STATIONS,
    chestsCount: this.chests.length,
    shrinesCount: this.shrines.length,
    orbitBladesCount: this.orbitBlades.length,
    decoysCount: this.decoys.length,
    sentinelsCount: this.sentinels.length,
    targetMob: target
      ? {
          id: target.id,
          name: target.name,
          kind: target.kind,
          level: target.level,
          hp: target.hp,
          maxHp: target.maxHp,
          stagger: target.stagger,
          maxStagger: target.maxStagger,
          stunTimer: Number(target.stunTimer.toFixed(1)),
          markTimer: Number(target.markTimer.toFixed(1)),
          frostTimer: Number((target.frostTimer || 0).toFixed(1)),
          statuses: this._statusSnapshot(target),
          frozenTimer: Number((target.frozenTimer || 0).toFixed(1)),
          meltTimer: Number((target.meltTimer || 0).toFixed(1)),
          affinity: target.affinityId ? this.getBossAffinity(target.affinityId) : null,
          affix: target.affix,
          affixLabel: target.affixLabel,
          affixColor: target.affixColor,
          color: target.color,
          staggered: Boolean(target.staggered),
          guardActive: Boolean(target.guardActive),
          wardShield: Math.round(target.wardShield || 0),
          wardShieldMax: Math.round(target.wardShieldMax || 0),
          brokenTimer: Number((target.brokenTimer || 0).toFixed(1)),
        }
      : null,
    bossMob: boss
      ? {
          id: boss.id,
          bossId: boss.bossId,
          bossTitle: boss.bossTitle,
          name: boss.name,
          kind: boss.kind,
          level: boss.level,
          hp: boss.hp,
          maxHp: boss.maxHp,
          stagger: boss.stagger,
          maxStagger: boss.maxStagger,
          stunTimer: Number(boss.stunTimer.toFixed(1)),
          phase: boss.phase,
          markTimer: Number(boss.markTimer.toFixed(1)),
          statuses: this._statusSnapshot(boss),
          frozenTimer: Number((boss.frozenTimer || 0).toFixed(1)),
          meltTimer: Number((boss.meltTimer || 0).toFixed(1)),
          affinity: boss.affinityId ? this.getBossAffinity(boss.affinityId) : null,
          color: boss.color,
          brokenTimer: Number((boss.brokenTimer || 0).toFixed(1)),
          brokenDuration: boss.brokenDuration || MOB_ATTACKS.boss.brokenDuration,
          invulnTimer: Number((boss.invulnTimer || 0).toFixed(1)),
          enraged: Boolean(boss.enraged),
          enrageIn:
            boss._isZoneBoss && !boss.enraged
              ? Number(Math.max(0, MOB_ATTACKS.boss.enrageAt - this._bossFightTime).toFixed(0))
              : null,
          wardShield: Math.round(boss.wardShield || 0),
        }
      : null,
    mobsMini: this.mobs
      .filter((m) => m.alive)
      .map((m) => ({
        id: m.id,
        kind: m.kind,
        x: m.x,
        y: m.y,
        color: m.color,
        affix: m.affix,
        wardShield: Math.round(m.wardShield || 0),
      })),
    alliesMini: this.allies.map((a) => ({ id: a.id, name: a.name, x: a.x, y: a.y, color: a.color })),
    lootMini: this.lootDrops.map((l) => ({
      id: l.id,
      x: l.x,
      y: l.y,
      rarity: l.rarity,
      isGold: Boolean(l.isGold),
      isCrystal: Boolean(l.isCrystal),
    })),
    chestsMini: this.chests.map((c) => ({ id: c.id, x: c.x, y: c.y, rarity: c.rarity })),
    shrinesMini: this.shrines.map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, color: s.color })),
    activeBuffs,
    equipment: { ...this.equipment },
    slotEnhance: Object.fromEntries(EQUIP_SLOTS.map((s) => [s.key, this.getSlotEnhance(s.key)])),
    totalSlotEnhance: this.getTotalSlotEnhance(),
    setResonanceTier: this.getSetResonanceTier(),
    inventory: [...this.inventory],
    guildBuffLevels: { ...this.guildBuffLevels },
    quests: this.quests.map((q) => ({ ...q })),
    chat: [...this.chat],
    settings: { ...this.settings, keybinds: { ...DEFAULT_KEYBINDS, ...(this.settings.keybinds || {}) } },
    notifications: this.notifications.map(({ id, text, color, time }) => ({ id, text, color, time })),
    // v4
    materials: { ...this.materials },
    zoneProgress: Object.fromEntries(
      EXPLORE_ZONES.map((z) => {
        const p = this.zoneProgress[z.id] || {}
        return [
          z.id,
          {
            unlocked: this._isZoneUnlocked(z.id),
            cleared: Boolean(p.cleared),
            clears: p.clears || 0,
            wave: Math.max(1, Math.floor(Number(p.wave) || 1)),
            milestones: Array.isArray(p.milestones) ? [...p.milestones] : [],
          },
        ]
      })
    ),
    zoneBossInfo: Object.fromEntries(EXPLORE_ZONES.map((z) => [z.id, this.getZoneBossInfo(z.id)])),
    farmSession: this._getFarmSessionSnapshot(),
    pendingOfflineReward: this.pendingOfflineReward
      ? {
          source: this.pendingOfflineReward.source,
          seconds: this.pendingOfflineReward.seconds,
          effectiveSeconds: this.pendingOfflineReward.effectiveSeconds,
          kills: this.pendingOfflineReward.kills,
          exp: this.pendingOfflineReward.exp,
          gold: this.pendingOfflineReward.gold,
          crystals: this.pendingOfflineReward.crystals,
          materials: { ...(this.pendingOfflineReward.materials || {}) },
          items: (this.pendingOfflineReward.items || []).map(itemSummary),
          itemsFound: this.pendingOfflineReward.itemsFound || 0,
          soldCount: this.pendingOfflineReward.soldCount || 0,
          soldGold: this.pendingOfflineReward.soldGold || 0,
          salvagedCount: this.pendingOfflineReward.salvagedCount || 0,
          salvagedCrystals: this.pendingOfflineReward.salvagedCrystals || 0,
          zoneId: this.pendingOfflineReward.zoneId,
          efficiency: this.pendingOfflineReward.efficiency,
        }
      : null,
    canResumeAfk: this.scene === 'hub' && Boolean(this.afkZoneId) && this._isZoneUnlocked(this.afkZoneId),
    afkZoneId: this.afkZoneId,
    // v5
    lootFeed: this.lootFeed.map(({ id, text, color, rarity, kind, ttl }) => ({ id, text, color, rarity, kind, ttl: Number(ttl.toFixed(1)) })),
    nextGoal: this._getNextGoal(stats.cp),
    // v7.2 polish: custom name, cache revisions, onboarding, achievements & bestiary
    heroName: this.heroName || '星界行者',
    bagRev: this._bagRev || 0,
    gearRev: this._gearRev || 0,
    onboarding: {
      ...this.onboarding,
      kills: this.statsTotals?.totalKills || 0,
      allCleared: EXPLORE_ZONES.every((z) => this.zoneProgress[z.id]?.cleared),
    },
    achievementsClaimable: this.getAchievementList().filter((a) => a.claimable).length,
    victorySeen: Boolean(this.victorySeen),
    bestiary: { ...(this.bestiary || {}) },
  }
}
