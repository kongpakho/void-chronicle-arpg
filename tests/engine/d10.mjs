// Skills v6 phase D: manual techniques (chain combo, charge, dash-cancel) & AFK AI strategy editor/runtime
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const SV = await import(base + 'save.js')

let passed = 0
let failed = 0
const assert = (c, msg) => {
  if (!c) {
    failed++
    console.error('FAIL:', msg)
  } else {
    passed++
    console.log('ok  -', msg)
  }
}
const near = (a, b, tol = 0.03) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9
const withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn() } finally { Math.random = o } }
const run = (e, s, dt = 0.05) => { for (let t = 0; t < s - 1e-9; t += dt) e.update(dt) }

function hub() {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  return e
}

function unlockAll(e, runeRank = 1) {
  for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true
  for (const r of C.DUAL_RUNE_LIST) e.unlockedDualRunes[r.id] = runeRank
  for (const p of C.PASSIVE_LIBRARY) e.unlockedPassives[p.id] = true
}

function combat({
  loadout = null,
  formRunes = {},
  effectRunes = {},
  rank = 1,
  passives = [],
  auto = false,
  zone = 'frontier_obsidian',
} = {}) {
  const e = hub()
  unlockAll(e, rank)
  if (loadout) e.loadout = [...loadout]
  for (const [sid, fid] of Object.entries(formRunes)) {
    if (!e.skillDualRunes[sid]) e.skillDualRunes[sid] = { form: null, effect: null }
    e.skillDualRunes[sid].form = fid
  }
  for (const [sid, eid] of Object.entries(effectRunes)) {
    if (!e.skillDualRunes[sid]) e.skillDualRunes[sid] = { form: null, effect: null }
    e.skillDualRunes[sid].effect = eid
  }
  e.passives = [passives[0] || null, passives[1] || null, passives[2] || null]
  for (const sl of Object.keys(e.equipment)) e.equipment[sl].setId = null
  e._syncActivePreset()
  e._recomputeMaxHp(true)
  e.enterExplore(zone)
  // Compare casts with the same stats. A randomly placed rage shrine can buff
  // just one of the two fixtures by 40% as soon as update() is called.
  e.shrines = []
  e.auto = auto
  e.mobs = []
  e.telegraphs = []
  e.projectiles = []
  e.vfx = []
  e.floatingTexts = []
  e.sentinels = []
  e.orbitBlades = []
  e.zones = []
  e.decoys = []
  e.hero.x = 50
  e.hero.y = 50
  e._basicAtkTimer = 999
  return e
}

function mob(e, kind, x, y, opts = {}) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore', ...opts })
  m.hp = m.maxHp = opts.hp ?? 1e9
  m.stagger = m.maxStagger = opts.stagger ?? 1000
  if (opts.affix) m.affix = opts.affix
  if (opts.pin) {
    m._speed = 0
    m._atkCd = 999
  }
  e.mobs.push(m)
  return m
}

// ============================================================================
// 1. Data Contract
// ============================================================================
{
  const T = C.MANUAL_TECH_TUNING
  const requiredFields = [
    'chainWindow',
    'chainDecay',
    'chainBaseCap',
    'chainDmgPerStack',
    'chargeMaxTime',
    'chargeTapThreshold',
    'chargeHoldAutoRelease',
    'chargeMoveSpeedMult',
    'riftPierceChargeRangeBonus',
    'riftPierceChargeDmgMult',
    'meteorChargeRadiusBonus',
    'cancelResonance',
    'cancelMinRecovery',
  ]
  assert(
    T && requiredFields.every((k) => typeof T[k] === 'number' && Number.isFinite(T[k]) && T[k] > 0),
    'MANUAL_TECH_TUNING has all 13 required positive numeric fields'
  )
  assert(
    T.chainWindow === 0.8 &&
      T.chainDecay === 2.5 &&
      T.chainBaseCap === 4 &&
      T.chainDmgPerStack === 0.06 &&
      T.chargeMaxTime === 1.0 &&
      T.chargeTapThreshold === 0.12 &&
      T.chargeHoldAutoRelease === 2.0 &&
      T.chargeMoveSpeedMult === 0.55 &&
      T.riftPierceChargeRangeBonus === 0.5 &&
      T.riftPierceChargeDmgMult === 1.5 &&
      T.meteorChargeRadiusBonus === 0.4 &&
      T.cancelResonance === 5,
    'MANUAL_TECH_TUNING values match phase D contract'
  )
  assert(
    C.DUAL_RUNE_TUNING.heavyStrikeMult === 1.45 && C.DUAL_RUNE_TUNING.heavyStrikeFullMult === 1.8,
    'DUAL_RUNE_TUNING heavyStrikeMult=1.45 & heavyStrikeFullMult=1.8'
  )
  assert(C.AI_STRATEGY_MAX_RULES === 6, 'AI_STRATEGY_MAX_RULES === 6')

  const condIds = C.AI_CONDITION_DEFS.map((c) => c.id)
  assert(
    C.AI_CONDITION_DEFS.length === 7 &&
      ['hp_below', 'has_shield', 'no_shield', 'nearby_gte', 'target_is', 'target_has_status', 'resonance_full'].every((id) =>
        condIds.includes(id)
      ) &&
      Object.keys(C.AI_CONDITION_MAP).length === 7,
    'AI_CONDITION_DEFS has all 7 required conditions matching AI_CONDITION_MAP'
  )

  const actIds = C.AI_ACTION_DEFS.map((a) => a.id)
  assert(
    C.AI_ACTION_DEFS.length === 4 &&
      ['cast_slot', 'skip_slot', 'focus_target', 'hold_ult_elite'].every((id) => actIds.includes(id)) &&
      Object.keys(C.AI_ACTION_MAP).length === 4,
    'AI_ACTION_DEFS has all 4 required actions matching AI_ACTION_MAP'
  )

  const presetIds = C.AI_STRATEGY_PRESETS.map((p) => p.id)
  assert(
    C.AI_STRATEGY_PRESETS.length === 3 &&
      presetIds.join(',') === 'balanced,safe,burst' &&
      C.AI_STRATEGY_PRESET_MAP.balanced.rules.length === 0 &&
      C.AI_STRATEGY_PRESET_MAP.safe.retreatHpPct === 0.45 &&
      C.AI_STRATEGY_PRESET_MAP.safe.rules.length === 3 &&
      C.AI_STRATEGY_PRESET_MAP.burst.rules.length === 3,
    'AI_STRATEGY_PRESETS has balanced, safe (retreat 45%), burst presets'
  )
}

// ============================================================================
// 2. Chain Combo (連攜)
// ============================================================================
{
  // Baseline nova damage at 0 chain stacks
  const baseE = combat()
  const baseM = mob(baseE, 'crawler', 56, 50)
  baseE.combo = 0
  withRandom(0.999, () => baseE.castSkill('2'))
  const baseNovaDmg = 1e9 - baseM.hp
  assert(baseNovaDmg > 0 && baseE.getHudSnapshot().chain.stacks === 0, `baseline nova hit deals ${baseNovaDmg} at 0 chain stacks`)

  // Chaining different skill types within 0.8s increments stacks 0 -> 1 -> 2 -> 3 -> 4 and caps at 4
  const e = combat()
  const measureNovaAtCurrentChain = () => {
    e.sentinels = []
    e.mobs = []
    e.cooldowns['2'] = 0
    e.combo = 0
    const m = mob(e, 'crawler', 56, 50)
    withRandom(0.999, () => e.castSkill('2'))
    return 1e9 - m.hp
  }

  // Step 0: guard (shield) -> stacks 0
  e.castSkill('3')
  assert(e.getHudSnapshot().chain.stacks === 0 && e.getHudSnapshot().chain.lastType === 'guard', 'first cast sets lastType=guard with stacks=0')

  // Step 1: within 0.8s, spell (nova) -> stacks 1 (+6% dmg)
  run(e, 0.2)
  const dmg1 = measureNovaAtCurrentChain()
  assert(e.getHudSnapshot().chain.stacks === 1 && e.getHudSnapshot().chain.dmgBonusPct === 6, 'chain 0 -> 1 within 0.8s (+6% dmg)')
  assert(near(dmg1, baseNovaDmg * 1.06, 0.015), `stack 1 measured mob HP loss is 1.06x (${baseNovaDmg} -> ${dmg1})`)

  // Step 2: within 0.8s, support (heal) -> stacks 2
  run(e, 0.2)
  e.castSkill('4')
  assert(e.getHudSnapshot().chain.stacks === 2, 'chain 1 -> 2 (spell -> support)')

  // Step 3: within 0.8s, summon -> stacks 3
  run(e, 0.2)
  e.castSkill('5')
  e.sentinels = []
  assert(e.getHudSnapshot().chain.stacks === 3, 'chain 2 -> 3 (support -> summon)')

  // Step 4: within 0.8s, spell (nova) -> stacks 4 (+24% dmg)
  run(e, 0.2)
  const dmg4 = measureNovaAtCurrentChain()
  assert(
    e.getHudSnapshot().chain.stacks === 4 && e.getHudSnapshot().chain.maxStacks === 4 && e.getHudSnapshot().chain.dmgBonusPct === 24,
    'chain 3 -> 4 reaches base cap 4 (+24% dmg)'
  )
  assert(near(dmg4, baseNovaDmg * 1.24, 0.015), `stack 4 measured mob HP loss is 1.24x (${baseNovaDmg} -> ${dmg4})`)

  // Cap check without chain_master: chaining another different type stays capped at 4
  run(e, 0.2)
  e.cooldowns['3'] = 0
  e.castSkill('3')
  assert(e.getHudSnapshot().chain.stacks === 4, 'without chain_master, chain stacks cap at 4')

  // Same skill type within 0.8s does NOT increment stacks
  const eSame = combat({ loadout: ['slash', 'rift_pierce', 'shield', 'heal', 'summon'] })
  eSame.castSkill('3') // guard -> 0
  run(eSame, 0.2)
  eSame.castSkill('1') // slash -> 1
  assert(eSame.getHudSnapshot().chain.stacks === 1 && eSame.getHudSnapshot().chain.lastType === 'slash', 'guard -> slash increments to 1')
  run(eSame, 0.2)
  eSame.castSkill('2') // rift_pierce is ALSO type 'slash'
  assert(eSame.getHudSnapshot().chain.stacks === 1, 'chaining SAME skill type (slash -> rift_pierce) within 0.8s does NOT increment stacks')

  // Waiting > 0.8s and < 2.5s keeps current stacks without incrementing; > 2.5s resets to 0
  const eTime = combat()
  eTime.castSkill('3') // guard -> 0
  run(eTime, 0.2)
  eTime.castSkill('4') // support -> 1
  run(eTime, 0.2)
  eTime.castSkill('5') // summon -> 2
  eTime.sentinels = []
  assert(eTime.getHudSnapshot().chain.stacks === 2, 'built 2 chain stacks before timing test')

  run(eTime, 1.0) // > 0.8s window, < 2.5s decay
  assert(
    eTime.getHudSnapshot().chain.stacks === 2 && eTime.getHudSnapshot().chain.windowTimer === 0 && eTime.getHudSnapshot().chain.timer > 0,
    'after 1.0s (> 0.8s, < 2.5s): stacks preserved at 2, windowTimer=0, decay timer > 0'
  )
  eTime.combo = 0
  const mKeep = mob(eTime, 'crawler', 56, 50)
  withRandom(0.999, () => eTime.castSkill('2')) // spell after window expired -> keeps 2 stacks, does not increment to 3
  const dmgKeep = 1e9 - mKeep.hp
  assert(eTime.getHudSnapshot().chain.stacks === 2, 'casting after > 0.8s and < 2.5s keeps stacks at 2 without incrementing')
  assert(near(dmgKeep, baseNovaDmg * 1.12, 0.015), `kept 2 stacks still applies 1.12x damage (${baseNovaDmg} -> ${dmgKeep})`)

  run(eTime, 2.6) // > 2.5s decay
  assert(
    eTime.getHudSnapshot().chain.stacks === 0 && eTime.getHudSnapshot().chain.timer === 0 && eTime.getHudSnapshot().chain.lastType === null,
    'waiting > 2.5s resets chain stacks to 0 and clears lastType'
  )

  // Passive chain_master raises cap 4 -> 6 (+36% dmg)
  const eCM = combat({ passives: ['chain_master'] })
  assert(eCM.getHudSnapshot().chain.maxStacks === 6, 'chain_master raises hud.chain.maxStacks from 4 to 6')
  const seq = ['3', '4', '5', '3', '4', '5'] // guard -> support -> summon -> guard -> support -> summon (0->1->2->3->4->5)
  for (let i = 0; i < seq.length; i++) {
    eCM.cooldowns[seq[i]] = 0
    eCM.castSkill(seq[i])
    eCM.sentinels = []
    run(eCM, 0.2)
  }
  assert(eCM.getHudSnapshot().chain.stacks === 5, 'chain_master reaches 5 stacks on 6th alternating cast')
  eCM.combo = 0
  const mCM = mob(eCM, 'crawler', 56, 50)
  withRandom(0.999, () => eCM.castSkill('2')) // 7th alternating cast -> 6 stacks (+36%)
  const dmg6 = 1e9 - mCM.hp
  assert(eCM.getHudSnapshot().chain.stacks === 6 && eCM.getHudSnapshot().chain.dmgBonusPct === 36, 'chain_master caps at 6 stacks (+36%)')
  assert(near(dmg6, baseNovaDmg * 1.36, 0.015), `chain_master 6 stacks deals 1.36x damage (${baseNovaDmg} -> ${dmg6})`)
  // 8th cast stays capped at 6
  run(eCM, 0.2)
  eCM.cooldowns['3'] = 0
  eCM.castSkill('3')
  assert(eCM.getHudSnapshot().chain.stacks === 6, 'chain_master caps at 6 stacks and does not exceed 6')
}

// ============================================================================
// 3. Charge Mechanics (蓄力)
// ============================================================================
{
  // 3.1 isSkillChargeable checks
  const eNoRune = combat({ loadout: ['slash', 'nova', 'shield', 'rift_pierce', 'meteor'] })
  assert(eNoRune.isSkillChargeable('rift_pierce') === true && eNoRune.isSkillChargeable('4') === true, 'isSkillChargeable: true for rift_pierce (id & slot)')
  assert(eNoRune.isSkillChargeable('meteor') === true && eNoRune.isSkillChargeable('5') === true, 'isSkillChargeable: true for meteor (id & slot)')
  assert(eNoRune.isSkillChargeable('slash') === false && eNoRune.isSkillChargeable('whirl') === false, 'isSkillChargeable: false for slash/whirl without heavy_strike')
  assert(eNoRune.isSkillChargeable('nova') === false && eNoRune.isSkillChargeable('shield') === false, 'isSkillChargeable: false for nova and shield')

  const eHeavy = combat({
    loadout: ['slash', 'whirl', 'nova', 'shield', 'summon'],
    formRunes: { slash: 'heavy_strike', whirl: 'heavy_strike' },
  })
  assert(
    eHeavy.isSkillChargeable('slash') === true && eHeavy.isSkillChargeable('1') === true && eHeavy.isSkillChargeable('whirl') === true,
    'isSkillChargeable: true for slash and whirl with heavy_strike form rune'
  )
  assert(eHeavy.isSkillChargeable('nova') === false && eHeavy.isSkillChargeable('shield') === false, 'isSkillChargeable: still false for nova/shield')

  // 3.2 beginSkillInput + update + releaseSkillInput: short tap (<0.12s), full 1.0s hold, moveSpeedMult, cancel, dash-cancel, auto-release
  // Short tap (< 0.12s) -> 0% charge
  const eTap = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  eTap.hero.x = 20
  eTap.hero.y = 50
  const mTap = mob(eTap, 'crawler', 30, 50, { pin: true })
  eTap.targetId = mTap.id
  assert(eTap.beginSkillInput('1') === true && eTap._chargeState !== null, 'beginSkillInput starts charging rift_pierce')
  eTap.update(0.05) // 0.05s < 0.12s tap threshold
  eTap.vfx = []
  const tapHpBefore = mTap.hp
  assert(withRandom(0.999, () => eTap.releaseSkillInput('1')) === true, 'releaseSkillInput after 0.05s casts skill')
  const tapDist = eTap.hero.x - 20
  const tapDmg = tapHpBefore - mTap.hp
  assert(
    near(tapDist, 16, 0.01) && !eTap.vfx.some((v) => v.type === 'charge_release'),
    `short tap (<0.12s) casts with 0% charge (travel=${tapDist.toFixed(2)}, no charge_release VFX)`
  )

  // Full 1.0s hold + moveSpeedMult + charge_release VFX + rift_pierce +50% dist (16->24) & 1.5x dmg
  const eFull = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  eFull.hero.x = 20
  eFull.hero.y = 50
  const mFull = mob(eFull, 'crawler', 30, 50, { pin: true })
  eFull.targetId = mFull.id
  const baseMoveMult = eFull._computeStats().moveSpeedMult
  assert(near(baseMoveMult, 1.0, 0.001), 'baseline moveSpeedMult is 1.0 before charging')
  eFull.beginSkillInput('1')
  assert(
    near(eFull._computeStats().moveSpeedMult, C.MANUAL_TECH_TUNING.chargeMoveSpeedMult, 0.001),
    `charging reduces moveSpeedMult to ${C.MANUAL_TECH_TUNING.chargeMoveSpeedMult} (got ${eFull._computeStats().moveSpeedMult})`
  )
  run(eFull, 1.0)
  const hudFull = eFull.getHudSnapshot()
  assert(
    hudFull.charge &&
      hudFull.charge.ratio === 1 &&
      hudFull.charge.full === true &&
      eFull.hero.chargeRatio === 1 &&
      eFull.hero.chargeFull === true,
    'holding 1.0s reaches full charge (hud.charge.ratio===1, full===true, hero.chargeRatio===1)'
  )
  eFull.vfx = []
  // Measure only the release hit: during the 1.0s hold the zone can still chip the target
  // (hazards / random procs), which made this check flaky.
  const hpBeforeRelease = mFull.hp
  assert(withRandom(0.999, () => eFull.releaseSkillInput('1')) === true, 'releasing full charge casts rift_pierce')
  const fullDist = eFull.hero.x - 20
  const fullDmg = hpBeforeRelease - mFull.hp
  assert(
    eFull.vfx.some((v) => v.type === 'charge_release') && eFull._chargeState === null && eFull.hero.chargeRatio === 0,
    'releasing full charge spawns charge_release VFX and resets charge state'
  )
  assert(near(fullDist, 24, 0.01), `rift_pierce full charge travels +50% distance (${tapDist.toFixed(1)} -> ${fullDist.toFixed(1)})`)
  assert(near(fullDmg, tapDmg * 1.5, 0.02), `rift_pierce full charge deals 1.5x damage (${tapDmg} -> ${fullDmg})`)

  // cancelSkillCharge() clears charge without putting skill on cooldown
  const eCancel = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  eCancel.beginSkillInput('1')
  run(eCancel, 0.4)
  assert(eCancel._chargeState !== null && eCancel.getHudSnapshot().charge !== null, 'charge active before cancelSkillCharge')
  assert(
    eCancel.cancelSkillCharge() === true &&
      eCancel._chargeState === null &&
      eCancel.hero.chargeRatio === 0 &&
      (eCancel.cooldowns['1'] || 0) === 0,
    'cancelSkillCharge() clears charge without triggering cooldown'
  )

  // dash() cancels an active charge without putting skill on cooldown
  const eDashCancelCharge = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  eDashCancelCharge.beginSkillInput('1')
  run(eDashCancelCharge, 0.4)
  assert(eDashCancelCharge._chargeState !== null, 'charge active before dash()')
  assert(
    eDashCancelCharge.dash() === true &&
      eDashCancelCharge._chargeState === null &&
      eDashCancelCharge.hero.chargeRatio === 0 &&
      (eDashCancelCharge.cooldowns['1'] || 0) === 0,
    'dash() cancels active charge without putting skill on cooldown'
  )

  // Holding past chargeHoldAutoRelease (2.0s after full) auto-releases safely
  const eAutoRel = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  eAutoRel.beginSkillInput('1')
  run(eAutoRel, 1.0)
  assert(eAutoRel._chargeState !== null && eAutoRel._chargeState.full === true, 'at 1.0s charge is full and still held')
  eAutoRel.vfx = []
  run(eAutoRel, 2.05) // past 2.0s holdAfterFull
  assert(
    eAutoRel._chargeState === null &&
      eAutoRel.cooldowns['1'] > 0 &&
      eAutoRel.vfx.some((v) => v.type === 'charge_release'),
    'holding past chargeHoldAutoRelease (2.0s after full) auto-releases safely with charge_release VFX'
  )

  // 3.3 meteor full charge: +40% AoE radius hits a mob outside uncharged radius
  // Base meteor range = 13 (+ mob radius 3.4 = 16.4); full charge = 13 * 1.4 = 18.2 (+ 3.4 = 21.6)
  const eMetBase = combat({ loadout: ['slash', 'meteor', 'shield', 'heal', 'summon'] })
  const mMetBase = mob(eMetBase, 'crawler', 69, 50, { pin: true })
  withRandom(0.999, () => eMetBase.castSkill('2', { aim: { x: 50, y: 50 }, chargeRatio: 0 }))
  withRandom(0.999, () => run(eMetBase, 1.15))
  assert(mMetBase.hp === 1e9, 'uncharged meteor misses mob at dist 19 (> 13 + 3.4)')

  const eMetFull = combat({ loadout: ['slash', 'meteor', 'shield', 'heal', 'summon'] })
  const mMetFull = mob(eMetFull, 'crawler', 69, 50, { pin: true })
  eMetFull.beginSkillInput('2')
  run(eMetFull, 1.0)
  withRandom(0.999, () => eMetFull.releaseSkillInput('2', { aim: { x: 50, y: 50 } }))
  withRandom(0.999, () => run(eMetFull, 1.15))
  assert(mMetFull.hp < 1e9, 'full-charged meteor (+40% radius) hits mob at dist 19 (< 18.2 + 3.4)')

  // 3.4 heavy_strike form rune: uncharged tap 1.45x, full charge rank 1 = 1.8x, rank 3 = 2.2x
  const eSlashBase = combat()
  const mSlashBase = mob(eSlashBase, 'crawler', 58, 50)
  eSlashBase.targetId = mSlashBase.id
  withRandom(0.999, () => eSlashBase.castSkill('1'))
  const baseSlashDmg = 1e9 - mSlashBase.hp

  const eHsTap = combat({ formRunes: { slash: 'heavy_strike' }, rank: 1 })
  const mHsTap = mob(eHsTap, 'crawler', 58, 50, { pin: true })
  eHsTap.targetId = mHsTap.id
  eHsTap.beginSkillInput('1')
  eHsTap.update(0.05) // tap < 0.12s
  withRandom(0.999, () => eHsTap.releaseSkillInput('1'))
  const hsTapDmg = 1e9 - mHsTap.hp
  assert(near(hsTapDmg, baseSlashDmg * 1.45, 0.02), `heavy_strike rank 1 uncharged tap deals 1.45x (${baseSlashDmg} -> ${hsTapDmg})`)

  const eHsR1 = combat({ formRunes: { slash: 'heavy_strike' }, rank: 1 })
  const mHsR1 = mob(eHsR1, 'crawler', 58, 50, { pin: true })
  eHsR1.targetId = mHsR1.id
  eHsR1.beginSkillInput('1')
  run(eHsR1, 1.0)
  withRandom(0.999, () => eHsR1.releaseSkillInput('1'))
  const hsR1Dmg = 1e9 - mHsR1.hp
  assert(near(hsR1Dmg, baseSlashDmg * 1.8, 0.02), `heavy_strike rank 1 full charge deals 1.8x (${baseSlashDmg} -> ${hsR1Dmg})`)

  const eHsR3 = combat({ formRunes: { slash: 'heavy_strike' }, rank: 3 })
  const mHsR3 = mob(eHsR3, 'crawler', 58, 50, { pin: true })
  eHsR3.targetId = mHsR3.id
  eHsR3.beginSkillInput('1')
  run(eHsR3, 1.0)
  withRandom(0.999, () => eHsR3.releaseSkillInput('1'))
  const hsR3Dmg = 1e9 - mHsR3.hp
  assert(near(hsR3Dmg, baseSlashDmg * 2.2, 0.02), `heavy_strike rank 3 full charge deals 2.2x (${baseSlashDmg} -> ${hsR3Dmg})`)

  // 3.5 Passive focus (蓄能): full charge time drops 1.0s -> 0.6s, full-charge hit adds +30 extra stagger
  const eNoFocus = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'] })
  assert(eNoFocus.getSkillChargeMaxTime() === 1.0, 'without focus passive, charge max time is 1.0s')
  eNoFocus.hero.x = 20
  eNoFocus.hero.y = 50
  const mNoFocus = mob(eNoFocus, 'crawler', 30, 50, { pin: true })
  eNoFocus.targetId = mNoFocus.id
  eNoFocus.beginSkillInput('1')
  run(eNoFocus, 1.0)
  withRandom(0.999, () => eNoFocus.releaseSkillInput('1'))
  const basePierceStagger = 1000 - mNoFocus.stagger

  const eFocus = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'], passives: ['focus'] })
  assert(eFocus.getSkillChargeMaxTime() === 0.6, 'with focus passive, charge max time drops 1.0s -> 0.6s')
  eFocus.hero.x = 20
  eFocus.hero.y = 50
  const mFocus = mob(eFocus, 'crawler', 30, 50, { pin: true })
  eFocus.targetId = mFocus.id
  eFocus.beginSkillInput('1')
  run(eFocus, 0.6)
  assert(
    eFocus.getHudSnapshot().charge?.full === true && eFocus.getHudSnapshot().charge?.ratio === 1,
    'with focus passive, 0.6s hold reaches full charge'
  )
  withRandom(0.999, () => eFocus.releaseSkillInput('1'))
  const focusPierceStagger = 1000 - mFocus.stagger
  assert(
    focusPierceStagger === basePierceStagger + 30,
    `focus passive full-charge hit adds +30 extra stagger (${basePierceStagger} -> ${focusPierceStagger})`
  )
}

// ============================================================================
// 4. Dash Cancel (取消)
// ============================================================================
{
  // 4.1 Dash right after casting a skill cancels recovery, +5 resonance, statsTotals.dashCancels++, dash_cancel VFX
  const e = combat()
  e.resonance = 10
  e.statsTotals.dashCancels = 0
  e.castSkill('1')
  assert(
    e._skillRecoveryTimer > 0 && e.getHudSnapshot().canCancel === true,
    'casting skill opens recovery window (hud.canCancel===true, _skillRecoveryTimer > 0)'
  )
  const resBefore = e.resonance
  e.vfx = []
  assert(e.dash() === true, 'dash() during recovery window succeeds')
  assert(
    e._skillRecoveryTimer === 0 &&
      e.resonance === resBefore + C.MANUAL_TECH_TUNING.cancelResonance &&
      e.statsTotals.dashCancels === 1 &&
      e.vfx.some((v) => v.type === 'dash_cancel'),
    `dash-cancel clears recovery, grants +5 resonance (${resBefore} -> ${e.resonance}), increments dashCancels (1), spawns dash_cancel VFX`
  )

  // 4.2 Dash after recovery window expires does NOT grant cancel bonus
  const eLate = combat()
  eLate.resonance = 10
  eLate.statsTotals.dashCancels = 0
  eLate.castSkill('1')
  run(eLate, 0.5) // recovery window (~0.36s) expired
  assert(eLate._skillRecoveryTimer === 0 && eLate.getHudSnapshot().canCancel === false, 'after 0.5s recovery window expires (canCancel===false)')
  const resLateBefore = eLate.resonance
  eLate.vfx = []
  assert(eLate.dash() === true, 'late dash() succeeds')
  assert(
    eLate.resonance === resLateBefore &&
      eLate.statsTotals.dashCancels === 0 &&
      !eLate.vfx.some((v) => v.type === 'dash_cancel'),
    'dash after recovery window expires grants NO cancel bonus or dash_cancel VFX'
  )

  // 4.3 AFK auto-battle dash ({ noPerfect: true, noCancel: true }) does NOT grant cancel bonus
  const eAuto = combat()
  eAuto.resonance = 10
  eAuto.statsTotals.dashCancels = 0
  eAuto.castSkill('1')
  assert(eAuto._skillRecoveryTimer > 0, 'recovery active before AFK dash')
  const resAutoBefore = eAuto.resonance
  eAuto.vfx = []
  assert(eAuto.dash({ noPerfect: true, noCancel: true }) === true, 'AFK dash({ noPerfect: true, noCancel: true }) succeeds')
  assert(
    eAuto.resonance === resAutoBefore &&
      eAuto.statsTotals.dashCancels === 0 &&
      !eAuto.vfx.some((v) => v.type === 'dash_cancel'),
    'AFK auto-battle dash with noCancel:true grants NO cancel bonus or dash_cancel VFX'
  )
}

// ============================================================================
// 5. AFK AI Strategy Editor & Runtime Evaluation
// ============================================================================
{
  // 5.1 Presets & HUD clean copy
  const e = hub()
  assert(e.setAiStrategyPreset('balanced') === true && e.getHudSnapshot().aiStrategy.preset === 'balanced' && e.getHudSnapshot().aiStrategy.rules.length === 0, 'setAiStrategyPreset(balanced) sets 0 rules')
  assert(e.setAiStrategyPreset('safe') === true && e.getHudSnapshot().aiStrategy.preset === 'safe' && e.getHudSnapshot().aiStrategy.rules.length === 3, 'setAiStrategyPreset(safe) sets 3 rules')
  assert(e.setAiStrategyPreset('burst') === true && e.getHudSnapshot().aiStrategy.preset === 'burst' && e.getHudSnapshot().aiStrategy.rules.length === 3, 'setAiStrategyPreset(burst) sets 3 rules')
  assert(e.setAiStrategyPreset('nonexistent_preset') === false && e.aiStrategy.preset === 'burst', 'invalid preset returns false and preserves current strategy')

  const hudStrat = e.getHudSnapshot().aiStrategy
  hudStrat.preset = 'hacked'
  hudStrat.rules.push({ id: 'evil' })
  assert(e.aiStrategy.preset === 'burst' && e.aiStrategy.rules.length === 3, 'HUD aiStrategy is a clean defensive copy')

  // 5.2 Rule CRUD: add up to 6 (7th false), update, move, remove, setAiStrategyRules -> all switch preset to 'custom'
  e.setAiStrategyPreset('balanced')
  for (let i = 0; i < 6; i++) {
    assert(
      e.addAiRule({
        condition: { type: 'hp_below', value: 40 + i * 5 },
        action: { type: 'cast_slot', value: String((i % 5) + 1) },
      }) === true,
      `addAiRule #${i + 1} succeeds`
    )
  }
  assert(e.aiStrategy.preset === 'custom' && e.aiStrategy.rules.length === 6, 'adding rules switches preset to custom and reaches 6 rules')
  assert(e.addAiRule() === false && e.aiStrategy.rules.length === 6, '7th addAiRule returns false and stays at max 6 rules')

  const id0 = e.aiStrategy.rules[0].id
  const id1 = e.aiStrategy.rules[1].id
  assert(
    e.updateAiRule(0, {
      condition: { type: 'nearby_gte', value: 5 },
      action: { type: 'skip_slot', value: '2' },
      enabled: false,
    }) === true,
    'updateAiRule updates condition, action and enabled flag'
  )
  assert(
    e.aiStrategy.rules[0].condition.type === 'nearby_gte' &&
      e.aiStrategy.rules[0].condition.value === 5 &&
      e.aiStrategy.rules[0].action.type === 'skip_slot' &&
      e.aiStrategy.rules[0].action.value === '2' &&
      e.aiStrategy.rules[0].enabled === false &&
      e.aiStrategy.preset === 'custom',
    'updateAiRule persisted exact fields and preset=custom'
  )

  assert(e.moveAiRule(0, -1) === false && e.moveAiRule(5, 1) === false, 'moveAiRule out-of-bounds returns false')
  assert(
    e.moveAiRule(0, 1) === true && e.aiStrategy.rules[0].id === id1 && e.aiStrategy.rules[1].id === id0,
    'moveAiRule(0, +1) swaps rule 0 and rule 1 priority'
  )
  assert(
    e.moveAiRule(1, -1) === true && e.aiStrategy.rules[0].id === id0 && e.aiStrategy.rules[1].id === id1,
    'moveAiRule(1, -1) swaps rule 1 back to index 0'
  )

  assert(
    e.removeAiRule(0) === true && e.aiStrategy.rules.length === 5 && e.aiStrategy.rules[0].id === id1 && e.aiStrategy.preset === 'custom',
    'removeAiRule removes rule 0 and shifts remaining rules'
  )
  assert(
    e.setAiStrategyRules([{ condition: { type: 'no_shield' }, action: { type: 'cast_slot', value: '3' } }]) === true &&
      e.aiStrategy.preset === 'custom' &&
      e.aiStrategy.rules.length === 1,
    'setAiStrategyRules replaces rules and sets preset=custom'
  )

  // 5.3 All 7 conditions verified
  const eCond = combat()
  const mNormal = mob(eCond, 'crawler', 58, 50)
  const mBoss = mob(eCond, 'boss', 60, 50)
  const mPriest = mob(eCond, 'warden', 62, 50)
  const mElite = mob(eCond, 'crawler', 64, 50, { affix: 'swift' })

  assert(
    eCond._evalAiCondition({ type: 'hp_below', value: 50 }, { hpPct: 0.49 }) === true &&
      eCond._evalAiCondition({ type: 'hp_below', value: 50 }, { hpPct: 0.5 }) === false,
    'condition hp_below evaluates strictly below percentage threshold'
  )
  assert(
    eCond._evalAiCondition({ type: 'has_shield' }, { hasShield: true }) === true &&
      eCond._evalAiCondition({ type: 'has_shield' }, { hasShield: false }) === false,
    'condition has_shield evaluates hero shield presence'
  )
  assert(
    eCond._evalAiCondition({ type: 'no_shield' }, { hasShield: false }) === true &&
      eCond._evalAiCondition({ type: 'no_shield' }, { hasShield: true }) === false,
    'condition no_shield evaluates hero shield absence'
  )
  assert(
    eCond._evalAiCondition({ type: 'nearby_gte', value: 3 }, { nearbyCount: 3 }) === true &&
      eCond._evalAiCondition({ type: 'nearby_gte', value: 3 }, { nearbyCount: 2 }) === false,
    'condition nearby_gte evaluates nearby enemy count >='
  )
  assert(
    eCond._evalAiCondition({ type: 'target_is', value: 'boss' }, { target: mBoss }) === true &&
      eCond._evalAiCondition({ type: 'target_is', value: 'boss' }, { target: mNormal }) === false &&
      eCond._evalAiCondition({ type: 'target_is', value: 'priest' }, { target: mPriest }) === true &&
      eCond._evalAiCondition({ type: 'target_is', value: 'priest' }, { target: mBoss }) === false &&
      eCond._evalAiCondition({ type: 'target_is', value: 'elite_plus' }, { target: mBoss }) === true &&
      eCond._evalAiCondition({ type: 'target_is', value: 'elite_plus' }, { target: mPriest }) === true &&
      eCond._evalAiCondition({ type: 'target_is', value: 'elite_plus' }, { target: mElite }) === true &&
      eCond._evalAiCondition({ type: 'target_is', value: 'elite_plus' }, { target: mNormal }) === false,
    'condition target_is evaluates boss, priest (warden), and elite_plus accurately'
  )

  // target_has_status for all 5 statuses: mark, burn, shock, chill, frozen
  const mStat = mob(eCond, 'crawler', 55, 50)
  for (const st of ['mark', 'burn', 'shock', 'chill', 'frozen']) {
    assert(
      eCond._evalAiCondition({ type: 'target_has_status', value: st }, { target: mStat }) === false,
      `condition target_has_status(${st}) is false when absent`
    )
  }
  mStat.markTimer = 5
  mStat.statuses = {
    burn: { stacks: 1, timer: 4 },
    shock: { stacks: 1, timer: 4 },
    chill: { stacks: 2, timer: 4 },
  }
  mStat.frozenTimer = 1.5
  for (const st of ['mark', 'burn', 'shock', 'chill', 'frozen']) {
    assert(
      eCond._evalAiCondition({ type: 'target_has_status', value: st }, { target: mStat }) === true,
      `condition target_has_status(${st}) is true when present`
    )
  }

  assert(
    eCond._evalAiCondition({ type: 'resonance_full' }, { resonanceFull: true }) === true &&
      eCond._evalAiCondition({ type: 'resonance_full' }, { resonanceFull: false }) === false,
    'condition resonance_full evaluates ultimate readiness'
  )

  // 5.4 All 4 actions verified in live auto-combat
  // Action 1: cast_slot forces priority cast of specified slot when condition matches
  {
    const eCast = combat({ auto: true })
    const m = mob(eCast, 'crawler', 58, 50)
    eCast.hero.hp = Math.round(eCast.hero.maxHp * 0.8) // above default heal threshold (55%)
    eCast.hero.shield = 500 // prevent default shield from firing
    eCast.setAiStrategyRules([
      { condition: { type: 'hp_below', value: 90 }, action: { type: 'cast_slot', value: '4' } },
    ])
    eCast._autoCastSkills(m, false)
    assert(
      eCast.cooldowns['4'] > 0 && eCast.hero.hp > Math.round(eCast.hero.maxHp * 0.8),
      'action cast_slot forces priority cast of slot 4 (heal) at 80% HP when hp_below 90 matches'
    )
  }

  // Action 2: skip_slot suppresses specified ready slot when condition matches
  {
    const eSkip = combat({ auto: true })
    const m = mob(eSkip, 'crawler', 58, 50)
    eSkip.hero.shield = 0
    // Default AI would cast '3' (shield) when hero.shield <= 0 && d <= 22
    eSkip.setAiStrategyRules([
      { condition: { type: 'no_shield' }, action: { type: 'skip_slot', value: '3' } },
    ])
    eSkip._autoCastSkills(m, false)
    assert(
      (eSkip.cooldowns['3'] || 0) === 0 && eSkip.hero.shield === 0,
      'action skip_slot suppresses ready slot 3 (shield) when no_shield matches'
    )
  }

  // Action 3: focus_target switches target to matching warden (priest), boss, or elite_plus
  {
    const eFocus = combat({ auto: true })
    const mCrawler = mob(eFocus, 'crawler', 55, 50)
    const mWarden = mob(eFocus, 'warden', 70, 50)
    const mBoss = mob(eFocus, 'boss', 75, 50)
    eFocus.targetId = mCrawler.id

    // focus_target: boss overrides even warden auto-target
    eFocus.setAiStrategyRules([
      { condition: { type: 'nearby_gte', value: 1 }, action: { type: 'focus_target', value: 'boss' } },
    ])
    const tBoss = eFocus._ensureValidTarget()
    assert(tBoss && tBoss.id === mBoss.id && eFocus.targetId === mBoss.id, 'action focus_target(boss) switches target to boss')

    // focus_target: priest switches target to warden
    eFocus.targetId = mCrawler.id
    eFocus.setAiStrategyRules([
      { condition: { type: 'nearby_gte', value: 1 }, action: { type: 'focus_target', value: 'priest' } },
    ])
    const tPriest = eFocus._ensureValidTarget()
    assert(tPriest && tPriest.id === mWarden.id && eFocus.targetId === mWarden.id, 'action focus_target(priest) switches target to warden')

    // focus_target: elite_plus switches target to affixed elite over closer normal crawler
    eFocus.mobs = []
    const mClose = mob(eFocus, 'crawler', 54, 50)
    const mAffix = mob(eFocus, 'crawler', 72, 50, { affix: 'shielded' })
    eFocus.targetId = mClose.id
    eFocus.setAiStrategyRules([
      { condition: { type: 'nearby_gte', value: 1 }, action: { type: 'focus_target', value: 'elite_plus' } },
    ])
    const tElite = eFocus._ensureValidTarget()
    assert(tElite && tElite.id === mAffix.id && eFocus.targetId === mAffix.id, 'action focus_target(elite_plus) switches target to affixed elite')
  }

  // Action 4: hold_ult_elite blocks ult at 100 resonance vs normal crawler, allows ult vs boss/elite
  {
    const eUlt = combat({ auto: true })
    const mNorm = mob(eUlt, 'crawler', 58, 50)
    eUlt.resonance = 100
    eUlt.cooldowns.ult = 0
    eUlt.setAiStrategyRules([
      { condition: { type: 'resonance_full' }, action: { type: 'hold_ult_elite' } },
    ])
    eUlt._autoCastSkills(mNorm, false)
    assert(
      eUlt.cooldowns.ult === 0 && eUlt.resonance === 100,
      'action hold_ult_elite prevents casting ult at 100 resonance vs normal crawler'
    )

    const mBoss = mob(eUlt, 'boss', 58, 50)
    eUlt._autoCastSkills(mBoss, false)
    assert(
      eUlt.cooldowns.ult > 0 && eUlt.resonance < 100,
      'action hold_ult_elite allows casting ult at 100 resonance vs boss'
    )
  }

  // 5.5 safe preset retreats away from close enemy when hero HP < 45% during explore auto-battle
  {
    const eSafe = combat({ auto: true })
    eSafe.setAiStrategyPreset('safe')
    eSafe.hero.x = 50
    eSafe.hero.y = 50
    eSafe.hero.hp = Math.round(eSafe.hero.maxHp * 0.3) // 30% < 45%
    for (const k of ['1', '2', '3', '4', '5']) eSafe.cooldowns[k] = 99 // isolate movement behavior
    const mClose = mob(eSafe, 'crawler', 58, 50, { pin: true }) // dist = 8 < 15
    eSafe.targetId = mClose.id
    eSafe.update(0.1)
    assert(
      eSafe.hero.x < 50 && eSafe.hero.vx < 0,
      `safe preset retreats away from close enemy when HP < 45% (hero.x: 50 -> ${eSafe.hero.x.toFixed(2)})`
    )

    // Compare against balanced preset: does not retreat at 30% HP
    const eBal = combat({ auto: true })
    eBal.setAiStrategyPreset('balanced')
    eBal.hero.x = 50
    eBal.hero.y = 50
    eBal.hero.hp = Math.round(eBal.hero.maxHp * 0.3)
    for (const k of ['1', '2', '3', '4', '5']) eBal.cooldowns[k] = 99
    const mCloseBal = mob(eBal, 'crawler', 58, 50, { pin: true })
    eBal.targetId = mCloseBal.id
    eBal.update(0.1)
    assert(eBal.hero.x === 50 && eBal.hero.vx === 0, 'balanced preset does not retreat at 30% HP')
  }
}

// ============================================================================
// 6. Save & Preset Persistence
// ============================================================================
{
  // 6.1 Switching presets preserves distinct aiStrategy per preset
  const e = hub()
  const p1Id = e.presets[0].id
  const p2Id = e.presets[1].id
  assert(e.setAiStrategyPreset('safe') === true, 'preset 1 applies safe strategy')
  assert(e.selectPreset(p2Id) === true, 'switch to preset 2')
  assert(e.setAiStrategyPreset('burst') === true, 'preset 2 applies burst strategy')
  assert(e.addAiRule({ condition: { type: 'hp_below', value: 40 }, action: { type: 'cast_slot', value: '4' } }) === true, 'customize preset 2 strategy (+1 rule -> 4 custom rules)')
  assert(e.selectPreset(p1Id) === true && e.aiStrategy.preset === 'safe' && e.aiStrategy.rules.length === 3, 'switching back to preset 1 restores safe strategy')
  assert(e.selectPreset(p2Id) === true && e.aiStrategy.preset === 'custom' && e.aiStrategy.rules.length === 4, 'switching back to preset 2 restores custom 4-rule strategy')

  // 6.2 Full buildSavePayload -> applySaveData round-trip preserves live & per-preset aiStrategy
  const payload = SV.buildSavePayload(e)
  const eApplied = hub()
  SV.applySaveData(eApplied, payload)
  assert(
    eApplied.activePresetId === p2Id && eApplied.aiStrategy.preset === 'custom' && eApplied.aiStrategy.rules.length === 4,
    'buildSavePayload -> applySaveData preserves live aiStrategy'
  )
  assert(
    eApplied.selectPreset(p1Id) === true && eApplied.aiStrategy.preset === 'safe' && eApplied.aiStrategy.rules.length === 3,
    'buildSavePayload -> applySaveData preserves preset 1 aiStrategy'
  )
  assert(
    eApplied.selectPreset(p2Id) === true && eApplied.aiStrategy.preset === 'custom' && eApplied.aiStrategy.rules.length === 4,
    'buildSavePayload -> applySaveData preserves preset 2 aiStrategy'
  )

  // Also test storage reload via _saveState() -> new GameEngine()
  e._saveState()
  const eReload = new GameEngine()
  assert(
    eReload.aiStrategy.preset === 'custom' &&
      eReload.aiStrategy.rules.length === 4 &&
      eReload.selectPreset(p1Id) === true &&
      eReload.aiStrategy.preset === 'safe' &&
      eReload.aiStrategy.rules.length === 3,
    '_saveState -> new GameEngine() preserves live and per-preset aiStrategy'
  )

  // 6.3 Loading a legacy v5 save missing aiStrategy cleanly initializes balanced without errors
  const legacyPayload = JSON.parse(JSON.stringify(payload))
  delete legacyPayload.aiStrategy
  if (Array.isArray(legacyPayload.presets)) {
    for (const pr of legacyPayload.presets) delete pr.aiStrategy
  }
  const eLegacy = hub()
  SV.applySaveData(eLegacy, legacyPayload)
  assert(
    eLegacy.aiStrategy.preset === 'balanced' &&
      Array.isArray(eLegacy.aiStrategy.rules) &&
      eLegacy.aiStrategy.rules.length === 0 &&
      eLegacy.presets.every((pr) => pr.aiStrategy && pr.aiStrategy.preset === 'balanced' && pr.aiStrategy.rules.length === 0),
    'legacy v5 save missing aiStrategy cleanly initializes balanced on live engine and all presets'
  )
}

console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
