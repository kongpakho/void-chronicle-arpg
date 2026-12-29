import { MOB_ATTACKS, PASSIVE_TUNING, STATUS_RULES, clamp, getComboRank } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { HAZARD_ATTACKS, buildDeathRecap } from '../../systems/deathRecap.js'
import { EXPLORE_PULLBACK, nextId, dist, angleDiff } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _damageMob(
  mob,
  mult,
  {
    isSkill = false,
    isBasic = false,
    isSummon = false,
    isSkill1 = false,
    isProc = false,
    staggerDmg = 10,
    color = '#ffd870',
    applyMark = false,
    isCounter = false,
    guaranteedCrit = false,
    bonusCritChance = 0,
    isUlt = false,
    srcX = null,
    srcY = null,
    statuses: applyStatuses = null, // { burn: 1, shock: 1, chill: 2, mark: 1 } applied after the hit
    isReaction = false, // reaction explosion: never discharges / applies statuses / chains
    isDischarge = false, // shock discharge: never discharges / applies statuses / chains
    sourceSkillId = null, // v6 phase C: owning skill id for effect runes (breaker / status / leech / feedback)
  } = {}
) {
  if (!mob || !mob.alive || this.scene !== 'combat') return 0
  if (mob.invulnTimer > 0) {
    this._spawnFloatingText('無敵', mob.x, mob.y - mob.radius - 2, '#c4bddb', 12, false, false, 'status')
    return 0
  }
  // 破綻反擊: the first hit on a dazed charger counts once per daze
  if (mob.kind === 'charger' && mob.staggeredTimer > 0 && !mob._punishCounted) {
    mob._punishCounted = true
    this._incrementQuest('punish_charger', 1)
    this._spawnFloatingText('破綻反擊！', mob.x, mob.y - mob.radius - 4, '#ffd36b', 14, true, false, 'status')
  }
  const stats = this._computeStats()
  const rankInfo = getComboRank(this.combo)
  const comboMult = 1 + rankInfo.bonusPct / 100
  const mods = this._getAffinityMods(mob)
  const markMult = mob.markTimer > 0 ? 1 + (mods.markDmgTaken ?? STATUS_RULES.markDmgTaken) : 1.0
  const meltMult = mob.meltTimer > 0 ? 1 + STATUS_RULES.melt.dmgTaken : 1.0
  const downed = this._isDowned(mob) // 處刑: broken / stunned / frozen targets always crit
  const hadShock = Boolean(mob.statuses && mob.statuses.shock)
  const shatterStacks = this._getBlessingStacks('shatter_breaker')
  const BA = MOB_ATTACKS.boss
  const stunMult = mob.brokenTimer > 0
    ? BA.brokenDmgTaken + shatterStacks * 0.25
    : mob.stunTimer > 0 ? 1.45 + shatterStacks * 0.25 : 1.0
  const executeMult = this._hasAspect('execute') && downed ? 1.38 : 1.0
  const staggeredMult = mob.staggeredTimer > 0 ? mob._staggerDmgMult || MOB_ATTACKS.hound.staggerDmgTaken : 1.0
  const ultBrokenMult = isUlt && mob.brokenTimer > 0 ? BA.brokenUltBonus : 1.0
  // Guardian frontal guard (dropped while stunned): hits from the guarded side are reduced
  let guardMult = 1.0
  let guarded = false
  if (mob.guardActive) {
    const sx = srcX ?? this.hero.x
    const sy = srcY ?? this.hero.y
    const ang = Math.atan2(sy - mob.y, sx - mob.x)
    if (Math.abs(angleDiff(ang, mob.guardAngle)) <= (mob.guardArc || MOB_ATTACKS.guardian.frontArc) / 2) {
      guardMult = MOB_ATTACKS.guardian.frontDmg
      guarded = true
    }
  }

  // Gear set damage specialization & trade-offs
  let sourceMult = stats.lowHpDmgMult
  if (isSkill && !isSummon) sourceMult *= stats.skillDmgMult
  if (isBasic) sourceMult *= stats.basicDmgMult
  if (isSkill1) sourceMult *= stats.skill1DmgMult
  if (stats.afkDmgMult !== 1) sourceMult *= stats.afkDmgMult // 自動化協議 (auto-battle only)
  if (downed && stats.downedDmgMult !== 1) sourceMult *= stats.downedDmgMult // 守夜人 / 星鑄 4件
  if (stats.frostVsChilledDmgMult !== 1 && (mob.frozenTimer > 0 || (mob.statuses && mob.statuses.chill))) {
    sourceMult *= stats.frostVsChilledDmgMult // 永霜 4件: 對凍結/冰封目標 +22%
  }
  if (stats.eclipseExecuteDmgMult !== 1 && mob.maxHp > 0 && mob.hp < mob.maxHp * 0.35) {
    sourceMult *= stats.eclipseExecuteDmgMult // 影蝕 4件: 對低於 35% 生命目標 +25%
  }
  // 元素親和: hits that carry no status are weaker (reaction / discharge blasts and the ultimate are exempt);
  // hits against enemies already afflicted by burn / shock / chill deal bonus elemental damage.
  const runeCarriesStatus = Boolean(sourceSkillId && this.getEffectiveSkillMods(sourceSkillId).effectStatusId)
  if (stats.plainDmgMult !== 1 && !applyMark && !applyStatuses && !runeCarriesStatus && !isReaction && !isDischarge && !isUlt) sourceMult *= stats.plainDmgMult
  if (stats.statusedTargetDmgMult !== 1 && !isReaction && !isDischarge && mob.statuses && (mob.statuses.burn || mob.statuses.shock || mob.statuses.chill)) {
    sourceMult *= stats.statusedTargetDmgMult
  }

  const setCritBonus =
    (hadShock ? stats.stormShockedCritBonus || 0 : 0) +
    (mob.markTimer > 0 ? stats.eclipseMarkCritBonus || 0 : 0) +
    (isSummon ? stats.fleetSummonCritBonus || 0 : 0)
  const effectiveCritChance = clamp(stats.critChance + bonusCritChance + setCritBonus, 0, 100)
  // 處刑者: execute rule also covers targets under 20% HP. 守夜人 loses every other crit source (only 處刑 still crits).
  const lowHpExecute = stats.executioner && mob.maxHp > 0 && mob.hp < mob.maxHp * PASSIVE_TUNING.executionerHpPct
  const isCrit = downed || lowHpExecute || (!stats.noCrit && (guaranteedCrit || isCounter || Math.random() * 100 < effectiveCritChance))
  const setCritMultBonus =
    (mob.markTimer > 0 ? stats.eclipseMarkCritMultBonus || 0 : 0) +
    (mob.frozenTimer > 0 ? stats.frostFrozenCritMultBonus || 0 : 0) +
    (isSkill && this._chainStacks >= stats.chainMaxStacks ? stats.eclipseFullChainCritMultBonus || 0 : 0)
  const critFactor = isCrit ? stats.critMult + setCritMultBonus : 1.0
  const variance = 0.94 + Math.random() * 0.12

  const dmg = Math.max(
    1,
    Math.round(
      stats.atk * mult * sourceMult * comboMult * markMult * meltMult * stunMult * executeMult * critFactor * variance *
        staggeredMult * ultBrokenMult * guardMult
    )
  )
  // Warden shields soak damage first
  let hpDmg = dmg
  if (mob.wardShield > 0) {
    const soak = Math.min(mob.wardShield, hpDmg)
    mob.wardShield -= soak
    hpDmg -= soak
    if (mob.wardShield <= 0) {
      mob.wardShield = 0
      mob.wardShieldTimer = 0
      this._spawnParticles(mob.x, mob.y, 8, '#8f7bff', 'diamond', 16)
    }
  }
  mob.hp = Math.max(0, mob.hp - hpDmg)
  mob.hitFlash = 0.16
  mob.hurtTimer = 0.18
  if (isCrit && mob.kind === 'boss' && !isProc) this._hitStop()

  // Lifesteal (Blood 2pc +5%, Lifesteal Aspect +5% with shield overflow, Blood Fury +9%)
  if (stats.lifestealRate > 0 && !this.hero.isDead) {
    const healRaw = Math.max(1, Math.round(dmg * stats.lifestealRate))
    const missingHp = Math.max(0, this.hero.maxHp - this.hero.hp)
    const hpGain = Math.min(missingHp, healRaw)
    this.hero.hp += hpGain
    const overflow = healRaw - hpGain
    if (this._hasAspect('lifesteal') && overflow > 0) {
      const cap = Math.round(this.hero.maxHp * 0.45 * stats.shieldMult)
      if (this.hero.shield < cap) {
        this.hero.shield = Math.min(cap, this.hero.shield + overflow)
        this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
        this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 5.0)
      }
    }
  }

  // Stagger mechanic (boosted by Shatter Breaker blessing, Bastion 4pc, and phase C breaker/focus runes)
  const runeStaggerMult = sourceSkillId && !isReaction && !isDischarge ? this.getEffectiveSkillMods(sourceSkillId).staggerMult : 1
  this._applyStaggerDamage(mob, staggerDmg * stats.staggerMult * runeStaggerMult)

  // Boss Phase 2 transition at <= 50% HP
  if (mob.kind === 'boss' && mob.phase === 1 && mob.hp > 0 && mob.hp <= mob.maxHp * 0.5) {
    mob.phase = 2
    mob.color = mob._phase2Color || '#ff3864'
    soundEngine.playBossRoar()
    this._flashScreen(mob.color, 0.34)
    this._addShake(0.8)
    this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 0.65)
    // Phase shift: brief invulnerability, a telegraphed shockwave, then the new phase
    mob.invulnTimer = BA.phaseShiftInvuln
    mob.stunTimer = 0
    mob.brokenTimer = 0
    mob.windupTimer = BA.phaseShiftInvuln
    mob.windupDuration = BA.phaseShiftInvuln
    mob._patternCd = BA.phaseShiftInvuln + 1.2
    this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'circle',
      x: mob.x,
      y: mob.y,
      radius: BA.phaseShockRadius,
      elapsed: 0,
      duration: BA.phaseShiftInvuln,
      color: mob.color,
      ownerId: mob.id,
      _dmg: mob._baseAtk * BA.phaseShockDmg,
      _kind: 'phaseShock',
    })
    this._setBanner(`⚠ ${mob.name}｜狂暴二階段！`, '震波即將爆發・頭目攻勢強化並召喚裂隙援軍！', 2.8, true)
    this._spawnFloatingText('狂暴二階段覺醒！', mob.x, mob.y - mob.radius - 5, mob.color, 18, true, true, 'status')
    const scaleOpts = this._isZoneScaledMode()
      ? { scaleMode: this.stageModeId }
      : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth }
    const phaseAdds =
      mob.bossId === 'flagship'
        ? ['sniper', 'archer']
        : mob.bossId === 'devourer'
          ? ['bomber', 'crawler']
          : mob.bossId === 'arbiter'
            ? ['archer', 'hound']
            : ['bomber', 'crawler']
    this.mobs.push(this._spawnMob(phaseAdds[0], mob.x - 10, mob.y + 8, scaleOpts))
    this.mobs.push(this._spawnMob(phaseAdds[1], mob.x + 10, mob.y - 8, scaleOpts))
  }

  this.combo += 1
  this._comboTimer = 4.2
  if (this.combo > this.statsTotals.maxCombo) {
    this.statsTotals.maxCombo = this.combo
  }
  this._dpsSamples.push({ t: this.time, dmg })

  const textColor = guarded ? '#9aa3c4' : isCrit ? '#ffd666' : isSkill ? color : '#ffffff'
  const textLabel = isCrit ? `✦ ${dmg}` : guarded ? `🛡${dmg}` : `${dmg}`
  this._spawnFloatingText(textLabel, mob.x, mob.y - mob.radius - 1, textColor, isCrit ? 16 : 13, isCrit, false, isCrit ? 'crit' : 'dmg')
  this._spawnParticles(mob.x, mob.y, isCrit ? 8 : 4, textColor, isCrit ? 'spark' : 'dot', isCrit ? 19 : 13)
  soundEngine.playHit(isCrit)

  if (mob.hp > 0 && !isReaction && !isDischarge) {
    // 1) 感電 discharge: a skill hit on a target that was shocked before the hit
    if (isSkill && hadShock) this._dischargeShock(mob)
    // 2) statuses applied by this hit (can trigger reactions)
    if (applyMark) this._applyStatus(mob, 'mark', 1, { record: !isSummon })
    if (applyStatuses) {
      for (const sid of Object.keys(applyStatuses)) {
        if (mob.alive) this._applyStatus(mob, sid, applyStatuses[sid], { record: !isSummon })
      }
    }
    // 2b) v6 phase C: effect rune statuses (burn / shock / chill / mark)
    if (sourceSkillId && mob.alive) {
      const sMods = this.getEffectiveSkillMods(sourceSkillId)
      if (sMods.extraMark && mob.alive) {
        this._applyStatus(mob, 'mark', 1, { record: !isSummon })
        if (sMods.markDurationBonus > 0 && mob.markTimer > 0) mob.markTimer += sMods.markDurationBonus
      }
      if (sMods.extraStatuses && mob.alive) {
        for (const sid of Object.keys(sMods.extraStatuses)) {
          if (mob.alive) this._applyStatus(mob, sid, sMods.extraStatuses[sid], { record: !isSummon })
        }
      }
    }
    if (isCrit && !isProc && mob.alive && this._getBlessingStacks('crit_storm') > 0) {
      this._applyStatus(mob, 'shock', 1, { record: !isSummon })
    }
    // Fleet 4pc: summon attacks carry the last status the hero applied
    if (isSummon && mob.alive && stats.fleetStatusShare && this._lastStatusId) {
      this._applyStatus(mob, this._lastStatusId, 1, { record: false })
    }
    // Storm 4pc: crit on a shocked target triggers Overload even without burn
    if (isCrit && mob.alive && stats.stormOverloadOnCrit && mob.statuses.shock) {
      this._triggerReaction(mob, 'overload', { forced: true })
    }
    // Blood 4pc Awakening III: crit heals 2% max HP
    if (isCrit && stats.bloodCritHealPct > 0 && !this.hero.isDead) {
      const bHeal = Math.max(1, Math.round(this.hero.maxHp * stats.bloodCritHealPct))
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + bHeal)
    }
    // Eclipse 4pc Resonance II: skill crit applies mark (3 s CD)
    if (isCrit && isSkill && mob.alive && stats.eclipseCritAppliesMark && (this._eclipseMarkCd || 0) <= 0) {
      this._eclipseMarkCd = 3.0
      this._applyStatus(mob, 'mark', 1, { record: !isSummon })
    }
  }

  // v6 phase C: effect rune on-hit leech / resonance / kill-refund cooldown
  if (sourceSkillId && !isReaction && !isDischarge) {
    const sMods = this.getEffectiveSkillMods(sourceSkillId)
    if (sMods.leechPct > 0 && !this.hero.isDead && dmg > 0) {
      const leechHeal = Math.max(1, Math.round(dmg * sMods.leechPct))
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + leechHeal)
    }
    if (this._castResonancePending && this._castResonancePending.skillId === sourceSkillId && this._castResonancePending.bonus > 0) {
      this._gainResonance(this._castResonancePending.bonus)
      this._castResonancePending = null
    }
    if (mob.hp <= 0 && sMods.feedbackRefund > 0) {
      const slotKey = this._slotKeyOf(sourceSkillId)
      if (slotKey && this.cooldowns[slotKey] > 0) {
        this.cooldowns[slotKey] = Math.max(0, Number((this.cooldowns[slotKey] - sMods.feedbackRefund).toFixed(2)))
        this.skillCooldowns[sourceSkillId] = this.cooldowns[slotKey]
      } else if (this.skillCooldowns[sourceSkillId] > 0) {
        this.skillCooldowns[sourceSkillId] = Math.max(0, Number((this.skillCooldowns[sourceSkillId] - sMods.feedbackRefund).toFixed(2)))
      }
    }
  }

  if (mob.hp <= 0) {
    this._handleMobDeath(mob)
  }
  return dmg
}

// Who / what hit the hero, for the death recap ({ name, kind, attack, elite }).
/** @this {GameEngine} */
export function _damageSource(owner, attackKind) {
  const hazard = HAZARD_ATTACKS[attackKind]
  if (hazard) return { name: hazard, kind: 'hazard', attack: attackKind, elite: false }
  return {
    name: owner?.name || null,
    kind: owner?.kind || null,
    attack: attackKind || null,
    elite: Boolean(owner?.affix || owner?.elite),
  }
}

/** @this {GameEngine} */
export function _damageHero(rawDmg, source = null) {
  if (this.scene !== 'combat' || this.hero.isDead || this.hero.iFrames > 0) return
  if (this._deflect()) return
  if (this.duel.guard > 0) rawDmg *= .35
  if (this._flawlessEliteId) this._flawlessEliteHit = true

  const stats = this._computeStats()
  const scaledRaw = rawDmg * stats.dmgTakenMult
  const mitigated = Math.max(2, Math.round(scaledRaw * (100 / (100 + stats.def * 1.3))))

  const wasShielded = this.hero.shield > 0
  let absorbed = 0
  let hpDmg = mitigated
  if (this.hero.shield > 0) {
    absorbed = Math.min(this.hero.shield, mitigated)
    this.hero.shield -= absorbed
    hpDmg = mitigated - absorbed
    if (this.hero.shield <= 0) {
      this.hero.shield = 0
      this.hero.shieldTimer = 0
    }
  }

  // Flame Thorns Rune counter-bolts whenever hit!
  if (this._flameThornsTimer > 0 && wasShielded) {
    const levelMult = this._skillLevelMult('shield')
    const nearby = this.mobs
      .filter((m) => m.alive)
      .sort((a, b) => dist(this.hero.x, this.hero.y, a.x, a.y) - dist(this.hero.x, this.hero.y, b.x, b.y))
      .slice(0, 2)
    for (const target of nearby) {
      const ang = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
      this.projectiles.push({
        id: nextId('proj'),
        x: this.hero.x,
        y: this.hero.y,
        prevX: this.hero.x,
        prevY: this.hero.y,
        vx: Math.cos(ang) * 44,
        vy: Math.sin(ang) * 44,
        color: '#ff8a5c',
        size: 2.5,
        friendly: true,
        trail: [],
        _targetId: target.id,
        _mult: 0.72 * levelMult,
        _stagger: 9,
        _life: 1.5,
      })
    }
  }

  // 護盾轉化: absorbed damage becomes resonance (0.5 per 1% of max HP)
  if (absorbed > 0 && stats.shieldConvert && this.hero.maxHp > 0) {
    this._gainResonance((absorbed / this.hero.maxHp) * 100 * PASSIVE_TUNING.shieldConvertPerMaxHpPct)
  }
  // 不屈: a lethal hit leaves 1 HP and 1 s of invulnerability (60 s cooldown)
  if (hpDmg > 0 && stats.undying && this._undyingCd <= 0 && this.hero.hp - hpDmg <= 0) {
    hpDmg = Math.max(0, this.hero.hp - 1)
    this._undyingCd = PASSIVE_TUNING.undyingCd
    this.hero.iFrames = Math.max(this.hero.iFrames, PASSIVE_TUNING.undyingInvuln)
    this._flashScreen('#ffd670', 0.3)
    this._spawnFloatingText('♥ 不屈！', this.hero.x, this.hero.y - 6, '#ffd670', 17, true, true, 'status')
  }

  soundEngine.playPlayerHit(hpDmg === 0)

  if (absorbed > 0 && hpDmg === 0) {
    this._spawnFloatingText(`護盾吸收 ${absorbed}`, this.hero.x, this.hero.y - 4.5, '#5ed8e8', 13, false, false)
    this._spawnParticles(this.hero.x, this.hero.y, 8, '#5ed8e8', 'spark', 15)
  } else if (hpDmg > 0) {
    this.hero.hp = Math.max(0, this.hero.hp - hpDmg)
    this.hero.hitFlash = 0.25
    this.hero.hurtTimer = 0.18
    this.hero.action = 'hit'
    this.hero.actionTimer = 0.2
    this.hero.actionDuration = 0.2
    this._addShake(0.32)
    this._flashScreen('#ff3858', 0.22)
    const label = absorbed > 0 ? `-${hpDmg} (盾-${absorbed})` : `-${hpDmg}`
    this._spawnFloatingText(label, this.hero.x, this.hero.y - 4.5, '#ff5f7a', 14, false, false)
  }
  if (hpDmg > 0) {
    // recent hits (last 5 s) for the death recap
    this._recentHits = (this._recentHits || []).filter((h) => this.time - h.time < 5)
    this._recentHits.push({ ...(source || {}), dmg: hpDmg, time: this.time })
    if (this._recentHits.length > 8) this._recentHits.shift()
  }

  if (this.hero.hp <= 0) {
    this.hero.isDead = true
    this.hero.action = 'hit'
    this.combo = 0
    this.lastDeath = this._buildDeathRecap(source, hpDmg)
    if (this.stageModeId === 'zone_boss') {
      // Resolved in _updateWaveFlow: never clear entity arrays from inside their update loops
      this._zoneBossFailPending = true
      return
    }
    if (this.activeTrialId) {
      this._trialFailPending = true
      this._reviveTimer = 0
      return
    }
    if (this.stageModeId === 'tower') {
      // Tower forbids free auto-revive corpse-running; player retries the floor or returns to hub
      this._reviveTimer = 0
      const rec = this.lastDeath
      this._setBanner(`高塔落敗｜${rec.byText}`, rec.tip, 4.5, true)
      this._pushChat('系統', `於深淵高塔第 ${this.towerFloor} 層落敗：${rec.byText}`, 'combat')
      return
    }
    if (this.farmSession && this.stageModeId === 'explore') this.farmSession.deaths += 1
    this._reviveTimer = 4.5
    const rec = this.lastDeath
    const pullback = this.stageModeId === 'explore' ? this._noteExploreDeath() : null
    if (pullback) rec.pullbackText = pullback
    this._setBanner(
      `意識中斷｜${rec.byText}`,
      `${rec.tip}${pullback ? `　·　${pullback}` : ''}　·　4.5 秒後重塑`,
      4.5,
      true
    )
    this._pushChat('系統', '英雄戰敗，正在啟動緊急星穹重塑...', 'combat')
  }
}

/** @this {GameEngine} */
export function _buildDeathRecap(source, lethalDmg) {
  return buildDeathRecap(this, source, lethalDmg)
}

// Level design: an explore wave the hero keeps dying on is a wall, not a challenge.
// Two deaths on the same wave pull the run back 2 waves (never below wave 1, never past
// already-earned milestones), so AFK farming settles at a wave the build can hold.
/** @this {GameEngine} */
export function _noteExploreDeath() {
  const wave = this.wave || 1
  if (this._deathWave === wave) this._deathsOnWave = (this._deathsOnWave || 0) + 1
  else {
    this._deathWave = wave
    this._deathsOnWave = 1
  }
  if (this._deathsOnWave < EXPLORE_PULLBACK.deaths || wave <= 1) return null
  const target = Math.max(1, wave - EXPLORE_PULLBACK.waves)
  this._pendingPullback = target
  this._deathWave = null
  this._deathsOnWave = 0
  return `連續在第 ${wave} 波倒下，重塑後退回第 ${target} 波`
}
