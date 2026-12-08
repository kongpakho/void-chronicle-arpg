// Gear v7: 8 build archetype sets, unified slot enhancement, set resonance I/II/III, progressive quality drops & universal targeted craft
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

function makeRng(seed = 123456789) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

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

const SLOT_KEYS = C.EQUIP_SLOTS.map((s) => s.key)

function setSlotTotal(e, total) {
  let rem = Math.max(0, Math.floor(total))
  for (const key of SLOT_KEYS) {
    const take = Math.min(15, rem)
    e.slotEnhance[key] = take
    if (e.equipment[key]) e.equipment[key].enhance = 0
    rem -= take
  }
  e._recomputeMaxHp(true)
}

function equipSet(e, setId, count = 4) {
  for (let i = 0; i < SLOT_KEYS.length; i++) {
    const key = SLOT_KEYS[i]
    if (e.equipment[key]) {
      e.equipment[key].setId = i < count ? setId : null
      e.equipment[key].aspect = null
      e.equipment[key].enhance = 0
    }
  }
  e._recomputeMaxHp(true)
}

function combat({
  loadout = null,
  setId = null,
  setCount = 0,
  slotTotal = 0,
  auto = false,
  zone = 'frontier_obsidian',
} = {}) {
  const e = hub()
  unlockAll(e, 1)
  if (loadout) e.loadout = [...loadout]
  equipSet(e, setId, setCount)
  setSlotTotal(e, slotTotal)
  e._syncActivePreset()
  e._recomputeMaxHp(true)
  e.enterExplore(zone)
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
  const expectedSets = ['storm', 'blood', 'bastion', 'fleet', 'frost', 'eclipse', 'titan', 'chrono']
  const actualIds = C.GEAR_SET_LIST.map((s) => s.id)
  assert(
    C.GEAR_SET_LIST.length === 8 &&
      Object.keys(C.GEAR_SETS).length === 8 &&
      expectedSets.every((id) => Boolean(C.GEAR_SETS[id]) && actualIds.includes(id)),
    'GEAR_SETS and GEAR_SET_LIST contain all 8 archetype sets'
  )

  const allSetFieldsPresent = expectedSets.every((id) => {
    const s = C.GEAR_SETS[id]
    return ['twoPiece', 'fourPiece', 'res1', 'res2', 'res3'].every((k) => typeof s[k] === 'string' && s[k].trim().length > 0)
  })
  assert(allSetFieldsPresent, 'every gear set defines non-empty twoPiece, fourPiece, res1, res2, res3')

  const milestones = C.SET_RESONANCE_TIERS.map((t) => t.minTotal)
  assert(
    C.SET_RESONANCE_TIERS.length === 3 && milestones.join(',') === '12,24,42',
    'SET_RESONANCE_TIERS has 3 milestones at 12, 24, 42'
  )

  const boundaryCases = [
    [0, 0],
    [11, 0],
    [12, 1],
    [23, 1],
    [24, 2],
    [41, 2],
    [42, 3],
    [90, 3],
  ]
  assert(
    boundaryCases.every(([total, expected]) => C.getSetResonanceTier(total) === expected),
    'getSetResonanceTier returns exact 0/1/2/3 at boundaries 0, 11, 12, 23, 24, 41, 42, 90'
  )

  assert(
    C.EXPLORE_ZONES.length === 4 &&
      C.EXPLORE_ZONES.every((z) => z.targetSet === null && typeof z.qualityLabel === 'string' && z.qualityLabel.trim().length > 0),
    'all 4 EXPLORE_ZONES have targetSet === null and non-empty qualityLabel'
  )
}

// ============================================================================
// 2. Unified Slot Enhancement & Migration
// ============================================================================
{
  // 2.1 enhanceSlot('weapon') increments slotEnhance.weapon, keeps item.enhance === 0, raises ATK cleanly
  const e = hub()
  e.gold = 999999
  e.crystals = 999999
  e.cores = 999
  const atkBefore = e._computeStats().atk
  const infoBefore = e.getEnhanceInfo('weapon')
  assert(infoBefore.enhance === 0 && infoBefore.successRate === 100, 'initial weapon slot enhance is +0 with 100% rate')

  const res1 = withRandom(0.0, () => e.enhanceSlot('weapon'))
  const res2 = withRandom(0.0, () => e.enhanceSlot('weapon'))
  const res3 = withRandom(0.0, () => e.enhanceSlot('weapon'))
  const atkAfter = e._computeStats().atk
  assert(
    res1.ok && res1.success && res2.success && res3.success &&
      e.slotEnhance.weapon === 3 &&
      e.getSlotEnhance('weapon') === 3 &&
      e.getTotalSlotEnhance() === 3 &&
      e.equipment.weapon.enhance === 0,
    'enhanceSlot("weapon") increments slotEnhance.weapon to +3 while keeping equipment.weapon.enhance === 0'
  )
  assert(atkAfter > atkBefore, `weapon slot enhancement increases hero ATK (${atkBefore} -> ${atkAfter})`)

  // 2.2 Equipping a brand-new +0 higher-tier weapon inherits 100% of slotEnhance.weapon
  const highTierWeapon = {
    id: 'test-t10-weapon',
    slot: 'weapon',
    name: '星穹巨劍',
    rarity: 'legendary',
    tier: 10,
    enhance: 0,
    atk: 120,
    hp: 0,
    def: 0,
    crit: 8,
    haste: 4,
    aspect: null,
    setId: null,
    locked: false,
    reforgeCount: 0,
  }
  const oldWeaponId = e.equipment.weapon.id
  e.inventory.push(highTierWeapon)
  const equipped = e.equipItem(highTierWeapon.id)
  const atkWithNewWeapon = e._computeStats().atk
  // Expected ATK gain over unenhanced weapon: weapon base 120 * 1.33 = 159.6 vs base 120 (+39.6)
  const eRef = hub()
  eRef.equipment.weapon = { ...highTierWeapon, enhance: 0 }
  const unenhancedNewAtk = eRef._computeStats().atk
  assert(
    equipped === true &&
      e.equipment.weapon.id === highTierWeapon.id &&
      e.equipment.weapon.enhance === 0 &&
      e.slotEnhance.weapon === 3 &&
      e.getSlotEnhance('weapon') === 3 &&
      e.inventory.some((it) => it.id === oldWeaponId && it.enhance === 0),
    'equipping a brand-new +0 higher-tier weapon inherits 100% of slotEnhance.weapon without resetting it'
  )
  assert(
    atkWithNewWeapon > atkAfter && atkWithNewWeapon > unenhancedNewAtk,
    `inherited +3 slot enhance multiplies new weapon ATK (${unenhancedNewAtk} base -> ${atkWithNewWeapon} enhanced)`
  )

  // 2.3 getItemPower(item) vs getItemPower(item, slotEnh)
  const pBase = C.getItemPower(highTierWeapon)
  const pZero = C.getItemPower(highTierWeapon, 0)
  const pEnh5 = C.getItemPower(highTierWeapon, 5)
  // gear v7.1: item weights match hero stat CP (ATK 3.4, crit 14, haste 10)
  const expectedBase = Math.round(120 * 3.4 + 8 * 14 + 4 * 10)
  const expectedEnh5 = Math.round(120 * (1 + 5 * 0.11) * 3.4 + 8 * 14 + 4 * 10)
  assert(
    pBase === expectedBase && pZero === expectedBase && pEnh5 === expectedEnh5 && pEnh5 > pBase,
    `getItemPower(item) compares pure base (${pBase}) while getItemPower(item, 5) applies slot multiplier (${pEnh5})`
  )

  // 2.4 Legacy v5 save migration (equipment.*.enhance -> slotEnhance, totalSlotEnhance, setResonanceTier, zeroes item.enhance)
  const legacySave = SV.buildSavePayload(hub())
  delete legacySave.slotEnhance
  legacySave.equipment.weapon.enhance = 7
  legacySave.equipment.armor.enhance = 5
  const eMig = hub()
  SV.applySaveData(eMig, legacySave)
  const allEquipZero = SLOT_KEYS.every((k) => eMig.equipment[k].enhance === 0)
  assert(
    eMig.slotEnhance.weapon === 7 &&
      eMig.slotEnhance.armor === 5 &&
      eMig.getTotalSlotEnhance() === 12 &&
      eMig.getSetResonanceTier() === 1 &&
      allEquipZero,
    'legacy v5 save with weapon +7 & armor +5 migrates to slotEnhance (total 12, Resonance I) and zeroes equipment.*.enhance'
  )

  // 2.5 Full buildSavePayload -> applySaveData round-trip & storage reload preserves slotEnhance / total / resonanceTier
  const eSave = hub()
  setSlotTotal(eSave, 26)
  const payload = SV.buildSavePayload(eSave)
  const eLoaded = hub()
  SV.applySaveData(eLoaded, payload)
  assert(
    SLOT_KEYS.every((k) => eLoaded.slotEnhance[k] === eSave.slotEnhance[k]) &&
      eLoaded.getTotalSlotEnhance() === 26 &&
      eLoaded.getSetResonanceTier() === 2 &&
      eLoaded.getHudSnapshot().totalSlotEnhance === 26 &&
      eLoaded.getHudSnapshot().setResonanceTier === 2,
    'buildSavePayload -> applySaveData round-trip preserves slotEnhance, totalSlotEnhance (26), and setResonanceTier (2)'
  )

  eSave._saveState()
  const eReload = new GameEngine()
  eReload._notify = () => {}
  assert(
    SLOT_KEYS.every((k) => eReload.slotEnhance[k] === eSave.slotEnhance[k]) &&
      eReload.getTotalSlotEnhance() === 26 &&
      eReload.getSetResonanceTier() === 2,
    '_saveState -> new GameEngine() reload preserves slotEnhance, totalSlotEnhance, and setResonanceTier'
  )
}

// ============================================================================
// 3. Total Slot Enhancement -> Resonance I / II / III on Original 4 Sets
// ============================================================================
// 3.1 Storm
{
  const makePair = (total) => {
    const baseE = combat({ setId: null, setCount: 0, slotTotal: total })
    const setE = combat({ setId: 'storm', setCount: 4, slotTotal: total })
    return { baseE, setE, b: baseE._computeStats(), s: setE._computeStats() }
  }
  const t0 = makePair(0)
  const t1 = makePair(12)
  const t2 = makePair(24)
  const t3 = makePair(42)

  assert(
    near(t0.s.maxHp, t0.b.maxHp * 0.92, 0.015) &&
      near(t0.s.def, t0.b.def * 0.85, 0.025) &&
      near(t0.s.dischargeDmgMult, 1.4, 0.001) &&
      near(t0.s.skillDmgMult, 1.1, 0.001) &&
      t0.s.stormOverloadResBonus === 0 &&
      t0.s.stormExtraTargets === 0 &&
      t0.s.stormShockedCritBonus === 0,
    'storm Tier 0: -8% HP, -15% DEF, discharge 1.4x, skillDmg 1.1x, no resonance bonuses'
  )

  assert(
    near(t1.s.maxHp, t1.b.maxHp * 0.96, 0.015) &&
      near(t1.s.dischargeDmgMult, 1.65, 0.001) &&
      t1.setE.getActiveSets().some((x) => x.id === 'storm' && x.res1Active && !x.res2Active && !x.res3Active),
    'storm Tier 1 (+12): HP penalty halved (-8% -> -4%), dischargeDmgMult 1.4 -> 1.65'
  )

  assert(
    t2.s.stormOverloadResBonus === 6 &&
      t2.s.stormExtraTargets === 1 &&
      t2.setE.getActiveSets().some((x) => x.id === 'storm' && x.res1Active && x.res2Active && !x.res3Active),
    'storm Tier 2 (+24): stormOverloadResBonus === 6, stormExtraTargets === 1'
  )

  // Live combat Storm Tier 2: discharge hits 2 targets (1 stack + 1 extra) and Overload grants 8 + 6 = 14 resonance
  {
    const e = t2.setE
    e.resonance = 0
    const src = mob(e, 'crawler', 55, 50, { pin: true })
    const n1 = mob(e, 'crawler', 60, 50, { pin: true })
    const n2 = mob(e, 'crawler', 62, 52, { pin: true })
    const n3 = mob(e, 'crawler', 65, 54, { pin: true })
    e._applyStatus(src, 'shock', 1)
    withRandom(0.999, () => e._dischargeShock(src))
    const hitCount = [n1, n2, n3].filter((m) => m.hp < m.maxHp).length
    assert(hitCount === 2, `storm Tier 2 live discharge hits 1+1=2 nearby targets (got ${hitCount})`)

    e.resonance = 0
    e._triggerReaction(src, 'overload', { forced: true })
    assert(near(e.resonance, 14, 0.001), `storm Tier 2 live Overload grants 8+6=14 resonance (got ${e.resonance})`)
  }

  assert(
    t3.s.def === t3.b.def &&
      near(t3.s.skillDmgMult, 1.22, 0.001) &&
      t3.s.stormShockedCritBonus === 12 &&
      t3.setE.getActiveSets().some((x) => x.id === 'storm' && x.res1Active && x.res2Active && x.res3Active),
    'storm Tier 3 (+42): DEF penalty removed, skillDmgMult === 1.22, stormShockedCritBonus === 12'
  )
}

// 3.2 Blood
{
  const makeBlood = (total) => combat({ setId: 'blood', setCount: 4, slotTotal: total })
  const e0 = makeBlood(0)
  const e1 = makeBlood(12)
  const e2 = makeBlood(24)
  const e3 = makeBlood(42)

  // At 65% HP, Tier 0 should NOT trigger low-HP reaction (threshold 55%), while at 50% HP it triggers 1.6x
  e0.hero.hp = Math.round(e0.hero.maxHp * 0.65)
  const s0At65 = e0._computeStats()
  e0.hero.hp = Math.round(e0.hero.maxHp * 0.5)
  const s0At50 = e0._computeStats()
  assert(
    near(s0At65.shieldMult, 0.75, 0.005) &&
      near(s0At65.burnDmgMult, 1.0, 0.001) &&
      near(s0At65.lifestealPct, 5, 0.001) &&
      near(s0At65.dmgTakenMult, 1.12, 0.001) &&
      near(s0At65.bloodReactionMult, 1.0, 0.001) &&
      near(s0At50.bloodReactionMult, 1.6, 0.001),
    'blood Tier 0: shieldMult 0.75, burnDmgMult 1.0, lifesteal 5%, dmgTaken 1.12, low-HP reaction inactive at 65% and 1.6x at 50%'
  )

  // Tier 1 (+12): shield penalty halved 0.75 -> 0.875 (rounded to 0.88 by toFixed(2)), burnDmgMult === 1.25
  const s1 = e1._computeStats()
  assert(
    near(s1.shieldMult, 0.875, 0.01) && near(s1.burnDmgMult, 1.25, 0.001),
    `blood Tier 1 (+12): shieldMult halved (~0.875, got ${s1.shieldMult}), burnDmgMult === 1.25`
  )

  // Tier 2 (+24): lifesteal 8%, low-HP reaction triggers at 65% HP (threshold relaxed to 70%)
  e2.hero.hp = Math.round(e2.hero.maxHp * 0.65)
  const s2At65 = e2._computeStats()
  assert(
    near(s2At65.lifestealPct, 8, 0.001) &&
      near(s2At65.lifestealRate, 0.08, 0.001) &&
      near(s2At65.bloodReactionMult, 1.6, 0.001),
    'blood Tier 2 (+24): lifesteal 8%, low-HP reaction triggers at 65% HP (threshold 70%)'
  )

  // Tier 3 (+42): dmgTakenMult === 1.0, bloodReactionMult === 1.9, crit heals 2% maxHP in live combat
  e3.hero.hp = Math.round(e3.hero.maxHp * 0.5)
  const s3 = e3._computeStats()
  assert(
    near(s3.dmgTakenMult, 1.0, 0.001) &&
      near(s3.bloodReactionMult, 1.9, 0.001) &&
      near(s3.bloodCritHealPct, 0.02, 0.001),
    'blood Tier 3 (+42): dmgTakenMult === 1.0, bloodReactionMult === 1.9, bloodCritHealPct === 0.02'
  )

  {
    const m = mob(e3, 'crawler', 55, 50, { pin: true })
    e3.hero.hp = Math.round(e3.hero.maxHp * 0.4)
    const hpBefore = e3.hero.hp
    const dmg = withRandom(0.5, () => e3._damageMob(m, 1.0, { isSkill: true, guaranteedCrit: true }))
    const expectedLifesteal = Math.max(1, Math.round(dmg * s3.lifestealRate))
    const expectedCritHeal = Math.max(1, Math.round(e3.hero.maxHp * 0.02))
    const actualHeal = e3.hero.hp - hpBefore
    assert(
      actualHeal === expectedLifesteal + expectedCritHeal,
      `blood Tier 3 live crit heals lifesteal (${expectedLifesteal}) + 2% maxHP (${expectedCritHeal}) = ${actualHeal}`
    )
  }
}

// 3.3 Bastion
{
  const makeBastion = (total) => combat({ setId: 'bastion', setCount: 4, slotTotal: total })
  const e0 = makeBastion(0)
  const e1 = makeBastion(12)
  const e2 = makeBastion(24)
  const e3 = makeBastion(42)

  const s0 = e0._computeStats()
  assert(
    near(s0.moveSpeedMult, 0.92, 0.001) &&
      near(s0.shieldMult, 1.3, 0.001) &&
      near(s0.critMult, 1.37, 0.001) &&
      near(s0.staggerMult, 1.45, 0.001) &&
      s0.bastionChillStacks === 2,
    'bastion Tier 0: moveSpeed 0.92, shieldMult 1.3, critMult 1.37 (-0.18), staggerMult 1.45, chillStacks 2'
  )

  const s1 = e1._computeStats()
  assert(
    near(s1.moveSpeedMult, 0.96, 0.001) && near(s1.shieldMult, 1.45, 0.001),
    'bastion Tier 1 (+12): moveSpeedMult 0.92 -> 0.96, shieldMult 1.3 -> 1.45'
  )

  // Tier 2 (+24): shield cast applies 3 chill, dmgTakenMult 0.9 while shielded
  {
    const m = mob(e2, 'crawler', 55, 50, { pin: true })
    assert(near(e2._computeStats().dmgTakenMult, 1.0, 0.001), 'bastion Tier 2: dmgTakenMult is 1.0 before shielding')
    withRandom(0.999, () => e2.castSkill('3'))
    const s2Shielded = e2._computeStats()
    assert(
      e2.hero.shield > 0 &&
        near(s2Shielded.dmgTakenMult, 0.9, 0.001) &&
        m.statuses.chill?.stacks === 3,
      `bastion Tier 2 (+24): shield cast applies 3 chill (got ${m.statuses.chill?.stacks}) & grants dmgTakenMult 0.9 while shielded`
    )
  }

  // Tier 3 (+42): critMult penalty removed (1.55), staggerMult 1.75, breaking mob grants 12% shield
  {
    const s3 = e3._computeStats()
    assert(
      near(s3.critMult, 1.55, 0.001) &&
        near(s3.staggerMult, 1.75, 0.001) &&
        near(s3.bastionBreakShieldPct, 0.12, 0.001),
      'bastion Tier 3 (+42): critMult penalty removed (1.55), staggerMult === 1.75, bastionBreakShieldPct === 0.12'
    )
    const m = mob(e3, 'crawler', 55, 50, { pin: true, stagger: 50 })
    e3.hero.shield = 0
    e3._applyStaggerDamage(m, 50)
    const expectedShield = Math.round(e3.hero.maxHp * 0.12 * s3.shieldMult)
    assert(
      m.stunTimer > 0 && e3.hero.shield === expectedShield && e3.hero.shield > 0,
      `bastion Tier 3 (+42): breaking mob grants ${expectedShield} shield (got ${e3.hero.shield})`
    )
  }
}

// 3.4 Fleet
{
  const baseHaste = combat({ setId: null, setCount: 0, slotTotal: 0 })._computeStats().haste
  const e0 = combat({ setId: 'fleet', setCount: 4, slotTotal: 0 })
  const e1 = combat({ setId: 'fleet', setCount: 4, slotTotal: 12 })
  const e2 = combat({ setId: 'fleet', setCount: 4, slotTotal: 24 })
  const e3 = combat({ setId: 'fleet', setCount: 4, slotTotal: 42 })

  const s0 = e0._computeStats()
  assert(
    near(s0.basicDmgMult, 0.85, 0.001) &&
      near(s0.summonDmgMult, 1.32, 0.001) &&
      near(s0.summonDurMult, 1.0, 0.001) &&
      near(s0.skill1DmgMult, 0.85, 0.001) &&
      s0.haste === baseHaste + 12 &&
      s0.summonCapBonus === 1 &&
      s0.fleetSummonCritBonus === 0,
    'fleet Tier 0: basicDmgMult 0.85, summonDmgMult 1.32, haste +12, skill1DmgMult 0.85, summonCapBonus 1'
  )

  const s1 = e1._computeStats()
  e1.castSkill('5')
  assert(
    near(s1.basicDmgMult, 0.925, 0.001) &&
      near(s1.summonDurMult, 1.2, 0.001) &&
      e1.sentinels.length === 2 &&
      near(e1.sentinels[0].maxLife, 14.4, 0.01),
    `fleet Tier 1 (+12): basicDmgMult 0.925, summonDurMult 1.2 (2 sentinels, maxLife ${e1.sentinels[0]?.maxLife}s)`
  )

  const s2 = e2._computeStats()
  assert(
    near(s2.summonDmgMult, 1.54, 0.001) && s2.haste === baseHaste + 18,
    `fleet Tier 2 (+24): summonDmgMult === 1.54, haste +18 (${baseHaste} -> ${s2.haste})`
  )

  const s3 = e3._computeStats()
  assert(
    near(s3.skill1DmgMult, 1.0, 0.001) &&
      s3.summonCapBonus === 2 &&
      s3.fleetSummonCritBonus === 15,
    'fleet Tier 3 (+42): skill1DmgMult === 1.0, summonCapBonus === 2, fleetSummonCritBonus === 15'
  )
}

// ============================================================================
// 4. 4 New Gear Sets (frost, eclipse, titan, chrono) at Tier 0 / I / II / III
// ============================================================================

// 4.1 Frost (永霜套裝)
{
  const b0 = combat({ setId: null, setCount: 0, slotTotal: 0 })._computeStats()
  const f2_0 = combat({ setId: 'frost', setCount: 2, slotTotal: 0 })
  const s2_0 = f2_0._computeStats()
  assert(
    s2_0.chillStackBonus === 1 &&
      near(s2_0.frostShatterMult, 1.35, 0.001) &&
      near(s2_0.basicDmgMult, 0.9, 0.001),
    'frost 2pc Tier 0: chillStackBonus +1, frostShatterMult 1.35, basicDmgMult 0.9'
  )

  const f4_0 = combat({ setId: 'frost', setCount: 4, slotTotal: 0 })
  const s4_0 = f4_0._computeStats()
  assert(
    near(s4_0.frostVsChilledDmgMult, 1.22, 0.001) &&
      near(s4_0.chillFreezeMult, 1.35, 0.001) &&
      near(s4_0.def, b0.def * 0.9, 0.025),
    'frost 4pc Tier 0: frostVsChilledDmgMult 1.22, chillFreezeMult 1.35, DEF -10%'
  )

  const f4_1 = combat({ setId: 'frost', setCount: 4, slotTotal: 12 })
  const s4_1 = f4_1._computeStats()
  assert(
    near(s4_1.basicDmgMult, 0.95, 0.001) && near(s4_1.frostShatterMult, 1.55, 0.001),
    'frost Res I (+12): basicDmgMult 0.95, frostShatterMult 1.55'
  )

  const f4_2 = combat({ setId: 'frost', setCount: 4, slotTotal: 24 })
  const s4_2 = f4_2._computeStats()
  assert(
    s4_2.frostShatterStaggerBonus === 18 && near(s4_2.frostFrozenCritMultBonus, 0.25, 0.001),
    'frost Res II (+24): frostShatterStaggerBonus === 18, frostFrozenCritMultBonus === 0.25'
  )

  const b3 = combat({ setId: null, setCount: 0, slotTotal: 42 })
  const f4_3 = combat({ setId: 'frost', setCount: 4, slotTotal: 42 })
  const s4_3 = f4_3._computeStats()
  assert(
    s4_3.def === b3._computeStats().def && s4_3.chillFreezeAt === 4,
    'frost Res III (+42): DEF penalty removed, chillFreezeAt === 4'
  )

  // Live combat Frost Res III: 4 chill stacks triggers freeze (with 1.35x duration), and shatter deals boosted dmg + extra stagger
  {
    const mFreeze = mob(f4_3, 'crawler', 55, 50, { pin: true })
    f4_3._applyStatus(mFreeze, 'chill', 1) // 1 + 1 = 2 stacks
    assert(mFreeze.statuses.chill?.stacks === 2 && mFreeze.frozenTimer === 0, 'frost live: 1st chill applies 2 stacks (not yet frozen)')
    f4_3._applyStatus(mFreeze, 'chill', 1) // +2 -> 4 stacks -> freeze!
    assert(
      mFreeze.frozenTimer > 0 && near(mFreeze.frozenTimer, 1.5 * 1.35, 0.01),
      `frost Res III live: 4 chill stacks triggers freeze with 1.35x duration (${mFreeze.frozenTimer}s)`
    )

    // Compare live Shatter damage & stagger: Frost Res III vs no-set baseline at same total enhance (42)
    const mBase = mob(b3, 'crawler', 55, 50, { pin: true, stagger: 1000 })
    const mFrost = mob(f4_3, 'crawler', 55, 50, { pin: true, stagger: 1000 })
    // Set chill directly to 3 stacks on both so shock triggers shatter cleanly
    mBase.statuses.chill = { stacks: 3, timer: 4 }
    mFrost.statuses.chill = { stacks: 3, timer: 4 }
    withRandom(0.999, () => b3._applyStatus(mBase, 'shock', 1))
    withRandom(0.999, () => f4_3._applyStatus(mFrost, 'shock', 1))
    const baseShatterDmg = mBase.maxHp - mBase.hp
    const frostShatterDmg = mFrost.maxHp - mFrost.hp
    const baseShatterStagger = mBase.maxStagger - mBase.stagger
    const frostShatterStagger = mFrost.maxStagger - mFrost.stagger
    assert(
      near(frostShatterDmg, baseShatterDmg * 1.55, 0.02) &&
        near(baseShatterStagger, 25, 0.01) &&
        near(frostShatterStagger, 25 + 18, 0.01),
      `frost Res III live shatter: dmg 1.55x (${baseShatterDmg} -> ${frostShatterDmg}), stagger 25 -> 43 (${frostShatterStagger})`
    )
  }
}

// 4.2 Eclipse (影蝕套裝)
{
  const b0 = combat({ setId: null, setCount: 0, slotTotal: 0 })._computeStats()
  const e2_0 = combat({ setId: 'eclipse', setCount: 2, slotTotal: 0 })
  const s2_0 = e2_0._computeStats()
  assert(
    s2_0.eclipseMarkCritBonus === 12 &&
      near(s2_0.eclipseMarkCritMultBonus, 0.22, 0.001) &&
      near(s2_0.maxHp, b0.maxHp * 0.92, 0.015),
    'eclipse 2pc Tier 0: eclipseMarkCritBonus 12, eclipseMarkCritMultBonus 0.22, HP -8%'
  )

  const e4_0 = combat({ setId: 'eclipse', setCount: 4, slotTotal: 0 })
  const s4_0 = e4_0._computeStats()
  assert(
    near(s4_0.chainDmgPerStackBonus, 0.04, 0.001) &&
      near(s4_0.eclipseExecuteDmgMult, 1.25, 0.001) &&
      near(s4_0.dmgTakenMult, 1.1, 0.001),
    'eclipse 4pc Tier 0: chainDmgPerStackBonus 0.04, eclipseExecuteDmgMult 1.25, dmgTaken +10%'
  )

  // Live combat Eclipse 4pc: chain combo +10%/stack & execute +25% vs <35% HP
  {
    const mHigh = mob(e4_0, 'crawler', 56, 50, { pin: true, hp: 100000 })
    e4_0.combo = 0
    const dmgHigh = withRandom(0.999, () => e4_0._damageMob(mHigh, 2.0, { isSkill: true }))
    const mLow = mob(e4_0, 'crawler', 56, 50, { pin: true, hp: 100000 })
    mLow.hp = 30000 // 30% HP (< 35%)
    e4_0.combo = 0
    const dmgLow = withRandom(0.999, () => e4_0._damageMob(mLow, 2.0, { isSkill: true }))
    assert(
      near(dmgLow, dmgHigh * 1.25, 0.015),
      `eclipse 4pc live execute deals 1.25x vs <35% HP (${dmgHigh} -> ${dmgLow})`
    )

    // Chain +10%/stack
    const eChain = combat({ setId: 'eclipse', setCount: 4, slotTotal: 0 })
    const m0 = mob(eChain, 'crawler', 56, 50, { pin: true })
    eChain.combo = 0
    withRandom(0.999, () => eChain.castSkill('2')) // nova at 0 stacks
    const nova0 = m0.maxHp - m0.hp

    eChain.mobs = []
    eChain.cooldowns['2'] = 0
    eChain.cooldowns['3'] = 0
    eChain._chainStacks = 0
    eChain._chainWindow = 0
    eChain._chainTimer = 0
    eChain._chainLastType = null
    eChain.combo = 0
    eChain.castSkill('3') // guard -> sets lastType=guard with 0 stacks
    run(eChain, 0.2)
    const m1 = mob(eChain, 'crawler', 56, 50, { pin: true })
    withRandom(0.999, () => eChain.castSkill('2')) // spell -> 1 chain stack (+10%!)
    const nova1 = m1.maxHp - m1.hp
    assert(
      eChain.getHudSnapshot().chain.stacks === 1 &&
        eChain.getHudSnapshot().chain.dmgBonusPct === 10 &&
        near(nova1, nova0 * 1.1, 0.015),
      `eclipse 4pc live chain gives +10%/stack (HUD ${eChain.getHudSnapshot().chain.dmgBonusPct}%, dmg ${nova0} -> ${nova1})`
    )
  }

  // Res I (+12): HP penalty halved (-4%), markDuration +3s (6 -> 9s)
  {
    const b1 = combat({ setId: null, setCount: 0, slotTotal: 12 })._computeStats()
    const e4_1 = combat({ setId: 'eclipse', setCount: 4, slotTotal: 12 })
    const s4_1 = e4_1._computeStats()
    const m = mob(e4_1, 'crawler', 55, 50, { pin: true })
    e4_1._applyStatus(m, 'mark', 1)
    assert(
      near(s4_1.maxHp, b1.maxHp * 0.96, 0.015) &&
        s4_1.markDuration === 9 &&
        near(m.markTimer, 9, 0.01),
      `eclipse Res I (+12): HP penalty halved (-4%), markDuration +3s (${m.markTimer}s)`
    )
  }

  // Res II (+24): chainMaxStacks +1 (5), skill crit applies mark
  {
    const e4_2 = combat({ setId: 'eclipse', setCount: 4, slotTotal: 24 })
    const s4_2 = e4_2._computeStats()
    const m = mob(e4_2, 'crawler', 55, 50, { pin: true })
    assert(m.markTimer === 0, 'unmarked mob starts with markTimer === 0')
    withRandom(0.5, () => e4_2._damageMob(m, 1.5, { isSkill: true, guaranteedCrit: true }))
    assert(
      s4_2.chainMaxStacks === 5 &&
        s4_2.eclipseCritAppliesMark === true &&
        m.markTimer > 0,
      `eclipse Res II (+24): chainMaxStacks === 5, skill crit applies mark (markTimer=${m.markTimer}s)`
    )
  }

  // Res III (+42): dmgTaken restored (1.0), eclipseFullChainCritMultBonus === 0.3
  {
    const e4_3 = combat({ setId: 'eclipse', setCount: 4, slotTotal: 42 })
    const s4_3 = e4_3._computeStats()
    const mA = mob(e4_3, 'crawler', 55, 50, { pin: true })
    e4_3._chainStacks = 0
    e4_3.combo = 0
    const critNoFull = withRandom(0.5, () => e4_3._damageMob(mA, 2.0, { isSkill: true, guaranteedCrit: true }))

    const mB = mob(e4_3, 'crawler', 55, 50, { pin: true })
    e4_3._chainStacks = s4_3.chainMaxStacks // 5 stacks = full chain
    e4_3.combo = 0
    const critFull = withRandom(0.5, () => e4_3._damageMob(mB, 2.0, { isSkill: true, guaranteedCrit: true }))
    const expectedRatio = (s4_3.critMult + 0.3) / s4_3.critMult
    assert(
      near(s4_3.dmgTakenMult, 1.0, 0.001) &&
        near(s4_3.eclipseFullChainCritMultBonus, 0.3, 0.001) &&
        near(critFull / critNoFull, expectedRatio, 0.02),
      `eclipse Res III (+42): dmgTakenMult 1.0, full-chain skill crit bonus +0.3x (${critNoFull} -> ${critFull})`
    )
  }
}

// 4.3 Titan (星鑄套裝)
{
  const t2_0 = combat({ setId: 'titan', setCount: 2, slotTotal: 0 })
  const s2_0 = t2_0._computeStats()
  assert(
    near(s2_0.staggerMult, 1.3, 0.001) &&
      near(s2_0.chargeTimeMult, 0.8, 0.001) &&
      t2_0.getSkillChargeMaxTime() === 0.8 &&
      near(s2_0.moveSpeedMult, 0.94, 0.001),
    'titan 2pc Tier 0: staggerMult 1.3, chargeTimeMult 0.8 (getSkillChargeMaxTime() === 0.8), moveSpeed -6%'
  )

  const t4_0 = combat({ setId: 'titan', setCount: 4, slotTotal: 0 })
  const s4_0 = t4_0._computeStats()
  assert(
    near(s4_0.titanFullChargeDmgMult, 1.28, 0.001) &&
      near(s4_0.downedDmgMult, 1.25, 0.001) &&
      near(s4_0.titanCdPenaltyMult, 1.08, 0.001),
    'titan 4pc Tier 0: titanFullChargeDmgMult 1.28, downedDmgMult 1.25, titanCdPenaltyMult 1.08'
  )

  // Res I (+12): moveSpeed -3% (0.97), DEF +15%
  {
    const b1 = combat({ setId: null, setCount: 0, slotTotal: 12 })._computeStats()
    const t4_1 = combat({ setId: 'titan', setCount: 4, slotTotal: 12 })
    const s4_1 = t4_1._computeStats()
    assert(
      near(s4_1.moveSpeedMult, 0.97, 0.001) && near(s4_1.def, b1.def * 1.15, 0.025),
      `titan Res I (+12): moveSpeed 0.97, DEF +15% (${b1.def} -> ${s4_1.def})`
    )
  }

  // Res II (+24): titanFullChargeStaggerBonus 20, titanParryDmgMult 1.35 (live parry counter check)
  {
    const b2 = combat({ loadout: ['slash', 'nova', 'parry', 'heal', 'summon'], setId: null, setCount: 0, slotTotal: 24 })
    const t4_2 = combat({ loadout: ['slash', 'nova', 'parry', 'heal', 'summon'], setId: 'titan', setCount: 4, slotTotal: 24 })
    const s4_2 = t4_2._computeStats()
    const mBase = mob(b2, 'crawler', 55, 50, { pin: true })
    const mTitan = mob(t4_2, 'crawler', 55, 50, { pin: true })
    b2.castSkill('3')
    t4_2.castSkill('3')
    withRandom(0.999, () => b2._tryParry(mBase.id))
    withRandom(0.999, () => t4_2._tryParry(mTitan.id))
    const baseParryDmg = mBase.maxHp - mBase.hp
    const titanParryDmg = mTitan.maxHp - mTitan.hp
    assert(
      s4_2.titanFullChargeStaggerBonus === 20 &&
        near(s4_2.titanParryDmgMult, 1.35, 0.001) &&
        near(titanParryDmg, baseParryDmg * 1.35, 0.02),
      `titan Res II (+24): fullChargeStaggerBonus 20, parry dmg 1.35x (${baseParryDmg} -> ${titanParryDmg})`
    )
  }

  // Res III (+42): CD penalty removed, full-charge casts guarantee crit & grant +10 extra resonance
  {
    const t4_3 = combat({ loadout: ['rift_pierce', 'nova', 'shield', 'heal', 'summon'], setId: 'titan', setCount: 4, slotTotal: 42 })
    const s4_3 = t4_3._computeStats()
    assert(
      near(s4_3.titanCdPenaltyMult, 1.0, 0.001) && s4_3.titanFullChargeAwaken === true,
      'titan Res III (+42): titanCdPenaltyMult === 1.0, titanFullChargeAwaken === true'
    )

    // Compare full-charge rift_pierce at Tier 3 (guaranteed crit + 10 extra resonance) vs uncharged
    const mFull = mob(t4_3, 'crawler', 58, 50, { pin: true, stagger: 1000 })
    t4_3.resonance = 0
    t4_3.combo = 0
    t4_3.floatingTexts = []
    // With random = 0.999, normal crit roll fails (99.9 >= critChance), so crit ONLY occurs if guaranteedCrit is true
    withRandom(0.999, () => t4_3.castSkill('1', { chargeRatio: 1.0 }))
    const hasCritText = t4_3.floatingTexts.some((ft) => ft.cat === 'crit')
    const expectedRes = C.SKILL_MAP.rift_pierce.resonance + 10 // 7 + 10 = 17
    const staggerDealt = mFull.maxStagger - mFull.stagger
    const expectedStagger = (14 + 20) * s4_3.staggerMult // (base 14 + 20 fullChargeStaggerBonus) * 1.3
    assert(
      hasCritText &&
        near(t4_3.resonance, expectedRes, 0.001) &&
        near(staggerDealt, expectedStagger, 0.01),
      `titan Res III (+42): full-charge guarantees crit (${hasCritText}), grants +10 extra resonance (${t4_3.resonance}), stagger ${staggerDealt.toFixed(1)}`
    )
  }
}

// 4.4 Chrono (時潮套裝)
{
  const baseHaste = combat({ setId: null, setCount: 0, slotTotal: 0 })._computeStats().haste

  // 2pc Tier 0: haste +18, resonance gain x1.2, skillDmgMult 0.94
  const c2_0 = combat({ setId: 'chrono', setCount: 2, slotTotal: 0 })
  const s2_0 = c2_0._computeStats()
  c2_0.resonance = 0
  c2_0._gainResonance(10)
  assert(
    s2_0.haste === baseHaste + 18 &&
      near(c2_0.resonance, 12, 0.001) &&
      near(s2_0.skillDmgMult, 0.94, 0.001),
    `chrono 2pc Tier 0: haste +18 (${s2_0.haste}), resonance gain x1.2 (10 -> ${c2_0.resonance}), skillDmgMult 0.94`
  )

  // 4pc Tier 0: dash cancel refunds 0.8s all skill CDs, spell/support CD x0.88, shieldMult 0.85
  {
    const c4_0 = combat({ setId: 'chrono', setCount: 4, slotTotal: 0 })
    const s4_0 = c4_0._computeStats()
    assert(
      near(s4_0.chronoCancelCdRefund, 0.8, 0.001) &&
        near(s4_0.chronoSpellSupportCdMult, 0.88, 0.001) &&
        near(s4_0.shieldMult, 0.85, 0.001),
      'chrono 4pc Tier 0: chronoCancelCdRefund 0.8, chronoSpellSupportCdMult 0.88, shieldMult 0.85'
    )

    // Verify spell (nova) & support (heal) CD get x0.88
    const cdFactor = 1 / (1 + s4_0.haste / 120)
    const expectedNovaCd = Number((C.SKILL_MAP.nova.cd * 0.88 * cdFactor).toFixed(2))
    const expectedHealCd = Number((C.SKILL_MAP.heal.cd * 0.88 * cdFactor).toFixed(2))
    c4_0.castSkill('2')
    c4_0.castSkill('4')
    assert(
      near(c4_0.cooldowns['2'], expectedNovaCd, 0.01) && near(c4_0.cooldowns['4'], expectedHealCd, 0.01),
      `chrono 4pc live: nova CD ${c4_0.cooldowns['2']} (exp ${expectedNovaCd}), heal CD ${c4_0.cooldowns['4']} (exp ${expectedHealCd})`
    )

    // Dash-cancel during recovery refunds 0.8s all skill CDs
    const cd2Before = c4_0.cooldowns['2']
    const cd4Before = c4_0.cooldowns['4']
    c4_0._skillRecoveryTimer = 0.25
    c4_0.cooldowns.dash = 0
    const dashed = c4_0.dash({ dir: { dx: 1, dy: 0 } })
    assert(
      dashed === true &&
        near(c4_0.cooldowns['2'], Math.max(0, cd2Before - 0.8), 0.02) &&
        near(c4_0.cooldowns['4'], Math.max(0, cd4Before - 0.8), 0.02),
      `chrono 4pc live dash-cancel refunds 0.8s CDs (nova ${cd2Before} -> ${c4_0.cooldowns['2']}, heal ${cd4Before} -> ${c4_0.cooldowns['4']})`
    )
  }

  // Res I (+12): skillDmgMult 0.97, haste +28
  {
    const c4_1 = combat({ setId: 'chrono', setCount: 4, slotTotal: 12 })
    const s4_1 = c4_1._computeStats()
    assert(
      near(s4_1.skillDmgMult, 0.97, 0.001) && s4_1.haste === baseHaste + 28,
      `chrono Res I (+12): skillDmgMult 0.97, haste +28 (${baseHaste} -> ${s4_1.haste})`
    )
  }

  // Res II (+24): chronoCastRefundChance 0.25 triggers -15% CD with deterministic RNG
  {
    const c4_2 = combat({ setId: 'chrono', setCount: 4, slotTotal: 24 })
    const s4_2 = c4_2._computeStats()
    withRandom(0.9, () => c4_2.castSkill('1')) // >= 0.25 -> no refund
    const normalCd = c4_2.cooldowns['1']
    c4_2.cooldowns['1'] = 0
    withRandom(0.1, () => c4_2.castSkill('1')) // < 0.25 -> -15% CD refund
    const refundedCd = c4_2.cooldowns['1']
    assert(
      near(s4_2.chronoCastRefundChance, 0.25, 0.001) &&
        near(refundedCd, Number((normalCd * 0.85).toFixed(2)), 0.01),
      `chrono Res II (+24): 25% proc triggers -15% CD (${normalCd}s -> ${refundedCd}s)`
    )
  }

  // Res III (+42): shield restored (1.0), ult CD x0.8, sets _chronoUltBuffTimer = 4.0 granting +20% ATK
  {
    const c4_3 = combat({ setId: 'chrono', setCount: 4, slotTotal: 42 })
    const sBefore = c4_3._computeStats()
    c4_3.resonance = 100
    c4_3.cooldowns.ult = 0
    const castOk = c4_3.castUltimate()
    const sAfter = c4_3._computeStats()
    const expectedUltCd = Number((C.EXTRA_SKILLS.ult.cd * 0.8).toFixed(2))
    assert(
      castOk === true &&
        near(sBefore.shieldMult, 1.0, 0.001) &&
        near(sBefore.chronoUltCdMult, 0.8, 0.001) &&
        near(c4_3.cooldowns.ult, expectedUltCd, 0.01) &&
        near(c4_3._chronoUltBuffTimer, 4.0, 0.01) &&
        near(sAfter.atk, sBefore.atk * 1.2, 0.015),
      `chrono Res III (+42): shieldMult 1.0, ult CD ${c4_3.cooldowns.ult}s (0.8x), _chronoUltBuffTimer 4.0s, ATK +20% (${sBefore.atk} -> ${sAfter.atk})`
    )
  }
}

// ============================================================================
// 5. All-Set Drops, Progressive Quality Curve & Universal Targeted Craft
// ============================================================================
{
  const sampleItems = (tier, count = 800, seed = 20261208) => {
    const rng = makeRng(seed)
    const rarities = { common: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 }
    const sets = Object.fromEntries(C.GEAR_SET_LIST.map((s) => [s.id, 0]))
    for (let i = 0; i < count; i++) {
      const it = C.generateItem(tier, null, null, 0, null, rng)
      rarities[it.rarity] = (rarities[it.rarity] || 0) + 1
      if (it.setId) sets[it.setId] = (sets[it.setId] || 0) + 1
    }
    return { rarities, sets }
  }

  const t1 = sampleItems(1, 800, 11111)
  const t10 = sampleItems(10, 800, 22222)
  const all8InT1 = C.GEAR_SET_LIST.every((s) => t1.sets[s.id] > 0)
  const all8InT10 = C.GEAR_SET_LIST.every((s) => t10.sets[s.id] > 0)
  const t1HighPct = (t1.rarities.legendary + t1.rarities.mythic) / 800
  const t10HighPct = (t10.rarities.legendary + t10.rarities.mythic) / 800

  assert(all8InT1, `Tier 1 (Zone 1) 800-drop sample rolls all 8 sets: ${JSON.stringify(t1.sets)}`)
  assert(all8InT10, `Tier 10 (Zone 4) 800-drop sample rolls all 8 sets: ${JSON.stringify(t10.sets)}`)
  assert(
    t10.rarities.common === 0 && t1.rarities.common > 0,
    `Tier 10 has 0 common drops (rare floor! T1 common=${t1.rarities.common}, T10 common=${t10.rarities.common})`
  )
  assert(
    t10.rarities.mythic > 0 && t1.rarities.mythic === 0 && t10HighPct > t1HighPct * 5,
    `Tier 10 legendary+mythic rate (${(t10HighPct * 100).toFixed(1)}%, mythic=${t10.rarities.mythic}) far exceeds Tier 1 (${(t1HighPct * 100).toFixed(1)}%, mythic=${t1.rarities.mythic})`
  )

  // Universal targeted crafting for all 4 new sets using non-zone-1 rare materials (seal_arbiter & ship_chip)
  const craftCases = [
    { setId: 'frost', slot: 'weapon', mat: 'seal_arbiter' },
    { setId: 'eclipse', slot: 'helm', mat: 'seal_arbiter' },
    { setId: 'titan', slot: 'armor', mat: 'ship_chip' },
    { setId: 'chrono', slot: 'core', mat: 'ship_chip' },
  ]
  for (const tc of craftCases) {
    const eCraft = hub()
    eCraft.gold = 999999
    eCraft.crystals = 999999
    eCraft.cores = 99
    eCraft.materials = { [tc.mat]: 25 } // core_storm intentionally absent!
    const cost = eCraft.getCraftCost(false, tc.setId)
    assert(
      cost.canAfford === true && cost.materials[tc.mat] === 20,
      `getCraftCost("${tc.setId}") accepts ${tc.mat} x20 when core_storm is 0`
    )
    const crafted = withRandom(0.999, () => eCraft.craftEquipment(tc.slot, tc.setId, false))
    assert(
      crafted !== null &&
        crafted.slot === tc.slot &&
        crafted.setId === tc.setId &&
        eCraft.materials[tc.mat] === 5,
      `craftEquipment("${tc.slot}", "${tc.setId}") succeeds with ${tc.mat} and guarantees setId === "${tc.setId}"`
    )
  }
}

// ============================================================================
// 6. Tower default resume from highest reached floor (highestTowerFloor + 1)
// ============================================================================
{
  const eTower = hub()
  eTower.enterTower()
  assert(eTower.towerFloor === 1, 'enterTower() on fresh save starts at floor 1')
  eTower.returnToHub()
  eTower.highestTowerFloor = 8
  eTower.enterTower()
  assert(eTower.towerFloor === 9, 'enterTower() without args resumes from highestTowerFloor + 1 (floor 9)')
  eTower.returnToHub()
  eTower.enterTower(5)
  assert(eTower.towerFloor === 5, 'enterTower(5) still allows explicitly selecting an earlier checkpoint')

  // Explore zone wave persistence & resume across hub returns and save/reload
  const eExp = hub()
  eExp.enterExplore('frontier_obsidian')
  assert(eExp.wave === 1, 'fresh explore zone starts at wave 1')
  eExp._spawnExploreWave(7)
  assert(
    eExp.zoneProgress.frontier_obsidian.wave === 7 && eExp.getHudSnapshot().zoneProgress.frontier_obsidian.wave === 7,
    'reaching wave 7 records zoneProgress.wave === 7'
  )
  eExp.returnToHub()
  eExp.enterExplore('frontier_obsidian')
  assert(eExp.wave === 7, 're-entering explore zone resumes from saved wave 7')
  eExp._saveState()
  const eExpReloaded = new GameEngine()
  eExpReloaded.enterExplore('frontier_obsidian')
  assert(eExpReloaded.wave === 7, 'explore wave progress persists across save/reload')
}

console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
