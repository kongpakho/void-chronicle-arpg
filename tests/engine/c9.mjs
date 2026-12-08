// Skills v6 phase C: dual rune slots (15 form + 9 effect), drops, ranking 1..3, live combat, migration & /runes
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const SV = await import(base + 'save.js')

let failed = 0
const assert = (c, msg) => { if (!c) { failed++; console.error('FAIL:', msg) } else console.log('ok  -', msg) }
const near = (a, b, tol = 0.03) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9
const withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn() } finally { Math.random = o } }
const run = (e, s, dt = 0.05) => { for (let t = 0; t < s - 1e-9; t += dt) e.update(dt) }

function hub() {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  return e
}

function unlockAllSkillsAndRunes(e, rank = 1) {
  for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true
  for (const r of C.DUAL_RUNE_LIST) e.unlockedDualRunes[r.id] = rank
}

function combat({ loadout = null, formRunes = {}, effectRunes = {}, rank = 1, zone = 'frontier_obsidian', fleet4 = false } = {}) {
  const e = hub()
  unlockAllSkillsAndRunes(e, rank)
  if (loadout) e.loadout = [...loadout]
  for (const [sid, fid] of Object.entries(formRunes)) {
    if (!e.skillDualRunes[sid]) e.skillDualRunes[sid] = { form: null, effect: null }
    e.skillDualRunes[sid].form = fid
  }
  for (const [sid, eid] of Object.entries(effectRunes)) {
    if (!e.skillDualRunes[sid]) e.skillDualRunes[sid] = { form: null, effect: null }
    e.skillDualRunes[sid].effect = eid
  }
  if (fleet4) {
    const slots = Object.keys(e.equipment)
    for (let i = 0; i < slots.length; i++) e.equipment[slots[i]].setId = i < 4 ? 'fleet' : null
  } else {
    for (const sl of Object.keys(e.equipment)) e.equipment[sl].setId = null
  }
  e._syncActivePreset()
  e._recomputeMaxHp(true)
  e.enterExplore(zone)
  e.auto = false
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
  e._basicAtkTimer = 999 // keep basic attacks out of deterministic skill assertions
  return e
}

function mob(e, kind, x, y, opts = {}) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore', ...opts })
  m.hp = m.maxHp = opts.hp ?? 1e9
  m.stagger = m.maxStagger = opts.stagger ?? 1000
  e.mobs.push(m)
  return m
}

// ============================================================================
// 1. Data contract
// ============================================================================
{
  const skillTypes = Object.keys(C.SKILL_TYPES)
  assert(skillTypes.join(',') === 'slash,spell,guard,summon,support', 'SKILL_TYPES has 5 expected types')
  assert(C.FORM_RUNES.length === 15, 'FORM_RUNES has 15 entries')
  for (const t of skillTypes) {
    const list = C.FORM_RUNES.filter((r) => r.skillType === t)
    assert(list.length === 3 && C.FORM_RUNES_BY_TYPE[t].length === 3, `FORM_RUNES has 3 entries for skillType=${t}`)
  }
  assert(C.EFFECT_RUNES.length === 9, 'EFFECT_RUNES has 9 entries')
  assert(C.DUAL_RUNE_LIST.length === 24, 'DUAL_RUNE_LIST has 24 entries')
  const ids = C.DUAL_RUNE_LIST.map((r) => r.id)
  assert(new Set(ids).size === 24 && Object.keys(C.DUAL_RUNE_MAP).length === 24, '24 unique dual rune ids matching DUAL_RUNE_MAP')
  assert(C.DUAL_RUNE_LIST.every((r) => C.DUAL_RUNE_MAP[r.id] === r && r.name && r.icon && r.color && r.tag && r.pro && r.con && r.sourceLabel), 'all 24 dual runes match map & metadata fields')
  assert(C.RUNE_MAX_RANK === 3, 'RUNE_MAX_RANK === 3')
  assert(JSON.stringify(C.RUNE_RANK_MULT) === '[1,1.25,1.5]', 'RUNE_RANK_MULT is [1, 1.25, 1.5]')
  assert(C.RUNE_OVERFLOW_CRYSTALS === 120, 'RUNE_OVERFLOW_CRYSTALS === 120')
  const zoneIds = C.EXPLORE_ZONES.map((z) => z.id)
  assert(zoneIds.length === 4 && zoneIds.every((id) => C.ZONE_RUNE_POOLS[id] && C.EFFECT_RUNES.every((r) => C.ZONE_RUNE_POOLS[id][r.id] > 0)), 'ZONE_RUNE_POOLS covers all 4 explore zones with positive weights for all 9 effect runes')
}

// ============================================================================
// 2. Global unlock, equip, unequip, multi-skill reuse & restrictions
// ============================================================================
{
  const e = hub()
  for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true

  assert(Object.keys(e.unlockedDualRunes).length === 0 && e.getDualRuneRank('tri_wave') === 0, 'fresh save has no unlocked dual runes')
  assert(e.equipSkillRune('slash', 'form', 'tri_wave') === false && e.getSkillDualRunes('slash').form === null, 'locked rune cannot be equipped')

  e.grantRuneDrop('tri_wave')
  e.grantRuneDrop('spread')
  e.grantRuneDrop('haste')
  e.grantRuneDrop('burn')

  assert(e.equipSkillRune('slash', 'form', 'spread') === false && e.getSkillDualRunes('slash').form === null, 'wrong-type form rune (spell spread on slash) is refused')
  assert(e.equipSkillRune('slash', 'effect', 'tri_wave') === false && e.equipSkillRune('slash', 'form', 'burn') === false, 'wrong-slot rune is refused')
  assert(e.equipSkillRune('unknown_skill', 'form', 'tri_wave') === false && e.equipSkillRune('slash', 'bad_slot', 'tri_wave') === false, 'invalid skill or slot returns false')

  // Multi-skill reuse: same form rune on slash + rift_pierce; same effect rune on multiple skills
  assert(e.equipSkillRune('slash', 'form', 'tri_wave') === true, 'equip tri_wave on slash in hub')
  assert(e.equipSkillRune('rift_pierce', 'form', 'tri_wave') === true, 'equip tri_wave simultaneously on rift_pierce')
  assert(e.getSkillDualRunes('slash').form === 'tri_wave' && e.getSkillDualRunes('rift_pierce').form === 'tri_wave', 'both slash and rift_pierce hold tri_wave simultaneously')

  assert(e.equipSkillRune('slash', 'effect', 'haste') === true && e.equipSkillRune('nova', 'effect', 'haste') === true && e.equipSkillRune('shield', 'effect', 'haste') === true, 'equip haste simultaneously on slash, nova, shield')
  assert(e.equipSkillRune('heal', 'effect', 'burn') === true && e.equipSkillRune('summon', 'effect', 'burn') === true, 'equip burn simultaneously on heal and summon')

  // Combat restriction vs non-combat
  e.enterExplore('frontier_obsidian')
  assert(e.waveState === 'combat' && e.getHudSnapshot().canEditLoadout === false, 'canEditLoadout is false during combat wave')
  assert(e.equipSkillRune('slash', 'form', 'whirlwind') === false && e.equipSkillRune('slash', 'form', null) === false, 'cannot equip or unequip during combat wave')
  assert(e.getSkillDualRunes('slash').form === 'tri_wave', 'combat refusal preserves existing rune')

  // Non-combat waveState ('transition' / 'cleared') allows editing
  e.mobs.forEach((m) => { m.alive = false })
  e.update(0.05)
  assert(e.waveState === 'transition' && e.getHudSnapshot().canEditLoadout === true, 'canEditLoadout is true in transition state')
  assert(e.equipSkillRune('slash', 'form', null) === true && e.getSkillDualRunes('slash').form === null, 'unequipping with null in non-combat clears form slot')
  assert(e.getSkillDualRunes('slash').effect === 'haste' && e.getSkillDualRunes('rift_pierce').form === 'tri_wave', 'clearing slash.form keeps slash.effect and rift_pierce.form intact')

  e.returnToHub()
  assert(e.getHudSnapshot().canEditLoadout === true && e.equipSkillRune('slash', 'effect', null) === true && e.getSkillDualRunes('slash').effect === null, 'unequipping in hub clears slot')

  // HUD snapshot clean copies
  const hud = e.getHudSnapshot()
  assert(hud.unlockedDualRunes.tri_wave === 1 && hud.skillDualRunes.rift_pierce.form === 'tri_wave' && hud.skillDualRunes.nova.effect === 'haste', 'HUD exposes unlockedDualRunes and skillDualRunes')
  hud.unlockedDualRunes.tri_wave = 99
  hud.skillDualRunes.rift_pierce.form = 'hacked'
  assert(e.getDualRuneRank('tri_wave') === 1 && e.getSkillDualRunes('rift_pierce').form === 'tri_wave', 'HUD unlockedDualRunes & skillDualRunes are clean copies')
}

// ============================================================================
// 3. Drops, ranking (1->2->3), max-rank overflow, rank scaling & drop sources
// ============================================================================
{
  const e = hub()
  const c0 = e.crystals

  const d1 = e.grantRuneDrop('spread')
  assert(d1 && d1.runeId === 'spread' && d1.slot === 'form' && d1.prevRank === 0 && d1.newRank === 1 && d1.isNew === true && d1.overflowCrystals === 0 && e.getDualRuneRank('spread') === 1, 'grantRuneDrop 0->1: isNew=true')

  const d2 = e.grantRuneDrop('spread')
  assert(d2.prevRank === 1 && d2.newRank === 2 && d2.isNew === false && d2.overflowCrystals === 0 && e.getDualRuneRank('spread') === 2, 'grantRuneDrop 1->2')

  const d3 = e.grantRuneDrop('spread')
  assert(d3.prevRank === 2 && d3.newRank === 3 && d3.isNew === false && d3.overflowCrystals === 0 && e.getDualRuneRank('spread') === 3, 'grantRuneDrop 2->3')

  const d4 = e.grantRuneDrop('spread')
  assert(d4.prevRank === 3 && d4.newRank === 3 && d4.isNew === false && d4.overflowCrystals === 120 && e.crystals === c0 + 120, 'grantRuneDrop 3->3: overflowCrystals=120 and +120 crystals')
  assert(e.grantRuneDrop('nonexistent_rune') === null, 'grantRuneDrop unknown id returns null')

  // Rank scaling via getEffectiveSkillMods (rank 2 = +25%, rank 3 = +50%, trade-offs constant)
  const checkMods = (skillId, slot, runeId, fn) => {
    const t = hub()
    t.unlockedSkills[skillId] = true
    t.unlockedDualRunes[runeId] = 1
    t.equipSkillRune(skillId, slot, runeId)
    const m1 = t.getEffectiveSkillMods(skillId)
    t.unlockedDualRunes[runeId] = 2
    const m2 = t.getEffectiveSkillMods(skillId)
    t.unlockedDualRunes[runeId] = 3
    const m3 = t.getEffectiveSkillMods(skillId)
    fn(m1, m2, m3)
  }

  checkMods('nova', 'form', 'spread', (m1, m2, m3) => {
    assert(near(m1.rangeMult, 1.4) && near(m2.rangeMult, 1.5) && near(m3.rangeMult, 1.6), 'spread rank scaling: rangeMult 1.4 -> 1.5 -> 1.6')
    assert(m1.dmgMult === 0.8 && m2.dmgMult === 0.8 && m3.dmgMult === 0.8, 'spread trade-off stays constant (dmgMult=0.8)')
  })
  checkMods('nova', 'form', 'focus_cast', (m1, m2, m3) => {
    assert(near(m1.dmgMult, 1.45) && near(m2.dmgMult, 1.5625) && near(m3.dmgMult, 1.675), 'focus_cast rank scaling: dmgMult 1.45 -> 1.5625 -> 1.675')
    assert(near(m1.staggerMult, 1.5) && near(m2.staggerMult, 1.625) && near(m3.staggerMult, 1.75), 'focus_cast rank scaling: staggerMult 1.5 -> 1.625 -> 1.75')
    assert(m1.rangeMult === 0.6 && m2.rangeMult === 0.6 && m3.rangeMult === 0.6, 'focus_cast trade-off stays constant (rangeMult=0.6)')
  })
  checkMods('nova', 'effect', 'haste', (m1, m2, m3) => {
    assert(near(m1.cdMult, 0.8) && near(m2.cdMult, 0.75) && near(m3.cdMult, 0.7), 'haste rank scaling: cdMult 0.8 -> 0.75 -> 0.7')
    assert(m1.dmgMult === 0.85 && m2.dmgMult === 0.85 && m3.dmgMult === 0.85, 'haste trade-off stays constant (dmgMult=0.85)')
  })
  checkMods('nova', 'effect', 'leech', (m1, m2, m3) => {
    assert(near(m1.leechPct, 0.06) && near(m2.leechPct, 0.075) && near(m3.leechPct, 0.09), 'leech rank scaling: 6% -> 7.5% -> 9%')
  })
  checkMods('nova', 'effect', 'feedback', (m1, m2, m3) => {
    assert(near(m1.feedbackRefund, 1.0) && near(m2.feedbackRefund, 1.25) && near(m3.feedbackRefund, 1.5), 'feedback rank scaling: 1.0s -> 1.25s -> 1.5s')
  })
  checkMods('nova', 'effect', 'breaker', (m1, m2, m3) => {
    assert(near(m1.staggerMult, 1.4) && near(m2.staggerMult, 1.5) && near(m3.staggerMult, 1.6), 'breaker rank scaling: staggerMult 1.4 -> 1.5 -> 1.6')
  })
  checkMods('nova', 'effect', 'resonance', (m1, m2, m3) => {
    assert(near(m1.resonanceMult, 1.5) && near(m2.resonanceMult, 1.625) && near(m3.resonanceMult, 1.75), 'resonance rank scaling: resonanceMult 1.5 -> 1.625 -> 1.75')
  })

  // Zone boss victory drops an effect rune
  const zbEngine = hub()
  const z0 = C.EXPLORE_ZONES[0]
  zbEngine.materials = { ...z0.bossSigilCost }
  assert(zbEngine.enterZoneBoss(z0.id) === true, 'enter zone boss for rune drop check')
  zbEngine._triggerZoneBossCleared()
  assert(zbEngine.lastClearSummary && zbEngine.lastClearSummary.runeDrop && zbEngine.lastClearSummary.runeDrop.slot === 'effect' && zbEngine.lastClearSummary.runeDrop.isNew === true && zbEngine.getDualRuneRank(zbEngine.lastClearSummary.runeDrop.runeId) === 1, 'zone boss victory drops an effect rune into lastClearSummary.runeDrop')

  // Tower floor 4 drops null, floor 5 (isBossFloor) drops a form rune
  const twEngine = hub()
  twEngine.highestTowerFloor = 4
  assert(twEngine.enterTower(4) === true, 'enter tower floor 4')
  twEngine.mobs.forEach((m) => { m.alive = false })
  twEngine.update(0.05) // wave 1 -> transition
  run(twEngine, 1.7)    // wait out 1.6s transition -> wave 2 spawned
  twEngine.mobs.forEach((m) => { m.alive = false })
  twEngine.update(0.05) // wave 2 -> floor 4 cleared
  assert(twEngine.waveState === 'cleared' && twEngine.lastClearSummary.isBossFloor === false && twEngine.lastClearSummary.runeDrop === null, 'tower floor 4 drops null runeDrop')

  twEngine.returnToHub()
  assert(twEngine.enterTower(5) === true, 'enter tower floor 5')
  twEngine.mobs.forEach((m) => { m.alive = false })
  twEngine.update(0.05)
  run(twEngine, 1.7)
  twEngine.mobs.forEach((m) => { m.alive = false })
  twEngine.update(0.05)
  assert(twEngine.waveState === 'cleared' && twEngine.lastClearSummary.isBossFloor === true && twEngine.lastClearSummary.runeDrop && twEngine.lastClearSummary.runeDrop.slot === 'form' && twEngine.getDualRuneRank(twEngine.lastClearSummary.runeDrop.runeId) === 1, 'tower floor 5 drops a form rune into lastClearSummary.runeDrop')

  // Trial victories (survival / treasure / boss_rush) drop a form rune
  for (const trialId of ['survival', 'treasure', 'boss_rush']) {
    const tr = hub()
    tr.gold = 1e6
    assert(tr.enterTrial(trialId) === true, `enter trial ${trialId}`)
    if (trialId === 'survival') {
      tr.stageTimer = 0.02
      tr.update(0.05)
    } else if (trialId === 'treasure') {
      tr.mobs.forEach((m) => { m.alive = false })
      tr.chests = []
      tr.update(0.05)
    } else if (trialId === 'boss_rush') {
      tr.mobs.forEach((m) => { m.alive = false })
      tr.update(0.05)
    }
    assert(tr.waveState === 'cleared' && tr.lastClearSummary.mode === trialId && tr.lastClearSummary.runeDrop && tr.lastClearSummary.runeDrop.slot === 'form' && tr.getDualRuneRank(tr.lastClearSummary.runeDrop.runeId) >= 1, `trial ${trialId} victory drops a form rune`)
  }
}

// ============================================================================
// 4. Live combat verification of ALL 15 Form Runes
// ============================================================================
// 4.1 tri_wave (slash): 3 piercing crescent projectiles
{
  const e = combat({ formRunes: { slash: 'tri_wave' } })
  const m1 = mob(e, 'crawler', 60, 50)
  const m2 = mob(e, 'crawler', 70, 50)
  e.targetId = m1.id
  assert(withRandom(0.999, () => e.castSkill('1')) === true, 'tri_wave cast succeeds')
  assert(e.projectiles.length === 3 && e.projectiles.every((p) => p.kind === 'crescent' && p.piercing === true && p.friendly === true), 'tri_wave spawns 3 piercing crescent projectiles')
  withRandom(0.999, () => run(e, 0.7))
  assert(m1.hp < 1e9 && m2.hp < 1e9, 'tri_wave piercing crescent hits multiple lined-up mobs')
}

// 4.2 heavy_strike (slash): higher damage + 1.3x cooldown
{
  const baseE = combat()
  const baseM = mob(baseE, 'crawler', 58, 50)
  baseE.targetId = baseM.id
  withRandom(0.999, () => baseE.castSkill('1'))
  const baseDmg = 1e9 - baseM.hp
  const baseCd = baseE.cooldowns['1']

  const heavyE = combat({ formRunes: { slash: 'heavy_strike' } })
  const heavyM = mob(heavyE, 'crawler', 58, 50)
  heavyE.targetId = heavyM.id
  withRandom(0.999, () => heavyE.castSkill('1'))
  const heavyDmg = 1e9 - heavyM.hp
  const heavyCd = heavyE.cooldowns['1']

  assert(near(heavyCd, baseCd * 1.3, 0.01), `heavy_strike increases cooldown 1.3x (${baseCd} -> ${heavyCd})`)
  assert(near(heavyDmg, baseDmg * 1.45, 0.02), `heavy_strike deals 1.45x damage (${baseDmg} -> ${heavyDmg})`)
}

// 4.3 whirlwind (slash): 360 deg hits enemy behind hero, spawns whirlwind_slash VFX, reduced damage
{
  const baseE = combat()
  const baseFront = mob(baseE, 'crawler', 60, 50)
  const baseRear = mob(baseE, 'crawler', 36, 50) // 14 units behind (>8 melee wrap, <19 range)
  baseE.targetId = baseFront.id
  withRandom(0.999, () => baseE.castSkill('1'))
  const baseDmg = 1e9 - baseFront.hp
  assert(baseFront.hp < 1e9 && baseRear.hp === 1e9, 'baseline slash misses mob directly behind hero')

  const wE = combat({ formRunes: { slash: 'whirlwind' } })
  const wFront = mob(wE, 'crawler', 60, 50)
  const wRear = mob(wE, 'crawler', 36, 50)
  wE.targetId = wFront.id
  withRandom(0.999, () => wE.castSkill('1'))
  const wFrontDmg = 1e9 - wFront.hp
  const wRearDmg = 1e9 - wRear.hp
  assert(wRearDmg > 0, 'whirlwind hits enemy standing directly behind hero (360°)')
  assert(wE.vfx.some((v) => v.type === 'whirlwind_slash'), 'whirlwind spawns whirlwind_slash VFX')
  assert(near(wFrontDmg, baseDmg * 0.85, 0.02), `whirlwind reduces damage to 0.85x (${baseDmg} -> ${wFrontDmg})`)
}

// 4.4 spread (spell): hits mob outside base nova range, less damage per hit
{
  const baseE = combat()
  const baseNear = mob(baseE, 'crawler', 58, 50)
  const baseFar = mob(baseE, 'crawler', 78, 50) // dist 28 > base nova range 22 + 3.4 = 25.4
  withRandom(0.999, () => baseE.castSkill('2'))
  const baseDmg = 1e9 - baseNear.hp
  assert(baseNear.hp < 1e9 && baseFar.hp === 1e9, 'baseline nova misses mob outside base range (dist 28)')

  const spE = combat({ formRunes: { nova: 'spread' } })
  const spNear = mob(spE, 'crawler', 58, 50)
  const spFar = mob(spE, 'crawler', 78, 50) // within 22 * 1.4 + 3.4 = 34.2
  withRandom(0.999, () => spE.castSkill('2'))
  const spDmg = 1e9 - spNear.hp
  assert(spFar.hp < 1e9, 'spread hits mob outside base nova range within expanded range')
  assert(near(spDmg, baseDmg * 0.8, 0.02), `spread deals 0.8x damage per hit (${baseDmg} -> ${spDmg})`)
}

// 4.5 focus_cast (spell): smaller radius, +45% dmg & +50% stagger
{
  const baseE = combat()
  const baseNear = mob(baseE, 'crawler', 56, 50)
  const baseMid = mob(baseE, 'crawler', 69, 50) // dist 19: inside base 22+3.4, outside focus 13.2+3.4=16.6
  withRandom(0.999, () => baseE.castSkill('2'))
  const baseDmg = 1e9 - baseNear.hp
  const baseStagger = 1000 - baseNear.stagger
  assert(baseMid.hp < 1e9 && baseStagger === 30, 'baseline nova hits mid-range mob and deals 30 stagger')

  const fcE = combat({ formRunes: { nova: 'focus_cast' } })
  const fcNear = mob(fcE, 'crawler', 56, 50)
  const fcMid = mob(fcE, 'crawler', 69, 50)
  withRandom(0.999, () => fcE.castSkill('2'))
  const fcDmg = 1e9 - fcNear.hp
  const fcStagger = 1000 - fcNear.stagger
  assert(fcMid.hp === 1e9, 'focus_cast smaller radius misses mid-range mob')
  assert(near(fcDmg, baseDmg * 1.45, 0.02), `focus_cast deals +45% damage (${baseDmg} -> ${fcDmg})`)
  assert(fcStagger === 45, `focus_cast deals +50% stagger (${baseStagger} -> ${fcStagger})`)
}

// 4.6 aftershock (spell): spawns aftershock VFX & deals second hit after ~0.55 s
{
  const e = combat({ formRunes: { nova: 'aftershock' } })
  const m = mob(e, 'crawler', 56, 50)
  withRandom(0.999, () => e.castSkill('2'))
  const firstDmg = 1e9 - m.hp
  assert(firstDmg > 0 && e.vfx.some((v) => v.type === 'aftershock'), 'aftershock spawns initial aftershock VFX')
  withRandom(0.999, () => run(e, 0.35))
  assert(1e9 - m.hp === firstDmg, 'aftershock has not triggered yet at 0.35 s')
  withRandom(0.999, () => run(e, 0.30)) // total 0.65 s > 0.55 s
  const totalDmg = 1e9 - m.hp
  const secondDmg = totalDmg - firstDmg
  assert(near(secondDmg, firstDmg * 0.65, 0.03), `aftershock deals second hit ~0.65x after ~0.55 s (${firstDmg} + ${secondDmg})`)
}

// 4.7 burst_guard (guard): shield expiry triggers guard_burst VFX & AoE damage scaling with remaining shield
{
  const eFull = combat({ formRunes: { shield: 'burst_guard' } })
  const mFull = mob(eFull, 'crawler', 60, 50) // dist 10 <= burstGuardRadius 16
  mFull.stunTimer = 10 // keep mob from breaking shield or moving during 6.5s wait
  withRandom(0.999, () => eFull.castSkill('3'))
  const initHitFull = 1e9 - mFull.hp
  assert(eFull.hero.shield > 0, 'shield applied with burst_guard')
  withRandom(0.999, () => run(eFull, 6.6))
  const burstDmgFull = (1e9 - mFull.hp) - initHitFull
  assert(eFull.vfx.some((v) => v.type === 'guard_burst'), 'burst_guard shield expiry spawns guard_burst VFX')
  assert(burstDmgFull > 0, `burst_guard deals AoE damage on expiry (${burstDmgFull})`)

  const ePart = combat({ formRunes: { shield: 'burst_guard' } })
  const mPart = mob(ePart, 'crawler', 60, 50)
  mPart.stunTimer = 10
  withRandom(0.999, () => ePart.castSkill('3'))
  const initHitPart = 1e9 - mPart.hp
  ePart.hero.shield = Math.round(ePart.hero.shield * 0.25)
  withRandom(0.999, () => run(ePart, 6.6))
  const burstDmgPart = (1e9 - mPart.hp) - initHitPart
  assert(burstDmgPart > 0 && near(burstDmgPart, burstDmgFull * 0.25, 0.05), `burst_guard scales with remaining shield (${burstDmgPart} vs full ${burstDmgFull})`)
}

// 4.8 thorns (guard): guard skill applies burn stacks to nearby mobs over time
{
  const e = combat({ formRunes: { shield: 'thorns' } })
  const m = mob(e, 'crawler', 60, 50) // dist 10 <= thornsRadius 15
  withRandom(0.999, () => e.castSkill('3'))
  assert(!m.statuses.burn, 'no burn immediately on cast')
  withRandom(0.999, () => run(e, 2.7))
  assert(m.statuses.burn && m.statuses.burn.stacks >= 2, `thorns applies burn stacks over time (got ${m.statuses.burn?.stacks || 0})`)
}

// 4.9 swift_guard (guard): guard skill boosts moveSpeedMult by +25%
{
  const e = combat({ formRunes: { shield: 'swift_guard' } })
  assert(e._computeStats().moveSpeedMult === 1.0, 'baseline moveSpeedMult is 1.0')
  withRandom(0.999, () => e.castSkill('3'))
  assert(near(e._computeStats().moveSpeedMult, 1.25, 0.001), `swift_guard boosts moveSpeedMult by +25% (${e._computeStats().moveSpeedMult})`)
}

// 4.10 railgun (summon): summon fires piercing beam VFX on 1.5 s cadence
{
  const e = combat({ formRunes: { summon: 'railgun' } })
  const m1 = mob(e, 'crawler', 64, 50)
  const m2 = mob(e, 'crawler', 70, 50)
  m1.stunTimer = 10
  m2.stunTimer = 10
  withRandom(0.999, () => e.castSkill('5'))
  assert(e.sentinels.length === 1 && e.sentinels[0].mode === 'railgun', 'railgun spawns railgun-mode sentinel')
  withRandom(0.999, () => run(e, 0.4)) // initial _fireTimer = 0.3 -> fires 1st beam
  const beamCount1 = e.vfx.filter((v) => v.type === 'beam').length
  assert(beamCount1 === 1 && m1.hp < 1e9 && m2.hp < 1e9, 'railgun fires piercing beam VFX hitting both lined-up mobs')
  e.vfx = []
  withRandom(0.999, () => run(e, 1.1)) // < 1.5 s since 1st shot
  assert(e.vfx.filter((v) => v.type === 'beam').length === 0, 'railgun waits full 1.5 s cadence before next beam')
  withRandom(0.999, () => run(e, 0.5)) // >= 1.5 s since 1st shot
  assert(e.vfx.filter((v) => v.type === 'beam').length === 1, 'railgun fires second beam on 1.5 s cadence')
}

// 4.11 swarm (summon): +1 sentinel / blade / gravity well with 0.7x per-unit damage
{
  const baseE = combat()
  baseE.castSkill('5')
  const baseSentDmg = baseE.sentinels[0]._dmgMult

  const swE = combat({ formRunes: { summon: 'swarm' } })
  swE.castSkill('5')
  assert(swE.sentinels.length === 2, `swarm spawns +1 sentinel (1 -> ${swE.sentinels.length})`)
  assert(near(swE.sentinels[0]._dmgMult, baseSentDmg * 0.7, 0.001), 'swarm sentinel deals 0.7x per-unit damage')

  const gwBase = combat({ loadout: ['slash', 'nova', 'shield', 'heal', 'gravity_well'] })
  gwBase.castSkill('5', { aim: { x: 60, y: 50 } })
  const gwBaseDmg = gwBase.zones[0]._dmgMult

  const gwSw = combat({ loadout: ['slash', 'nova', 'shield', 'heal', 'gravity_well'], formRunes: { gravity_well: 'swarm' } })
  gwSw.castSkill('5', { aim: { x: 60, y: 50 } })
  const wells = gwSw.zones.filter((z) => z.kind === 'black_hole')
  assert(wells.length === 2 && near(wells[0]._dmgMult, gwBaseDmg * 0.7, 0.001), 'swarm spawns +1 gravity well with 0.7x per-unit damage')

  const boBase = combat({ loadout: ['slash', 'nova', 'shield', 'heal', 'blade_orbit'] })
  boBase.castSkill('5')
  const boSw = combat({ loadout: ['slash', 'nova', 'shield', 'heal', 'blade_orbit'], formRunes: { blade_orbit: 'swarm' } })
  boSw.castSkill('5')
  assert(boSw.orbitBlades.length === boBase.orbitBlades.length + 1 && near(boSw.orbitBlades[0]._dmgMult, boBase.orbitBlades[0]._dmgMult * 0.7, 0.001), 'swarm spawns +1 orbit blade with 0.7x per-unit damage')
}

// 4.12 guardian_summon (summon): sentinel carries taunt:true and nearby mob chases sentinel instead of hero
{
  const baseE = combat()
  baseE.time = 0
  baseE.castSkill('5') // sentinel spawns at (57, 50)
  const baseMob = mob(baseE, 'crawler', 57, 68) // dist to hero(50,50)=19.3 > basic range 17.9; dist to sentinel(57,50)=18
  baseE.update(0.05)
  assert(baseE.sentinels[0].taunt === false && baseE._mobFocus === baseE.hero && baseMob.vx < 0, 'without guardian_summon mob chases hero (vx < 0)')

  const gE = combat({ formRunes: { summon: 'guardian_summon' } })
  gE.time = 0
  gE.castSkill('5') // sentinel at (57, 50) with taunt:true
  const gMob = mob(gE, 'crawler', 57, 68)
  gE.update(0.05)
  assert(gE.sentinels[0].taunt === true && gE._mobFocus === gE.sentinels[0] && gMob.vx > 0, 'guardian_summon sentinel carries taunt:true and mob chases sentinel instead of hero (vx > 0)')
}

// 4.13 endure (support): blood_fury / sanctuary lasts +50% longer with 0.75x power
{
  const bfBase = combat({ loadout: ['slash', 'nova', 'shield', 'blood_fury', 'summon'] })
  const rawAtk = bfBase._computeStats().atk
  bfBase.castSkill('4')
  const baseAtkBonus = bfBase._computeStats().atk

  const bfEndure = combat({ loadout: ['slash', 'nova', 'shield', 'blood_fury', 'summon'], formRunes: { blood_fury: 'endure' } })
  bfEndure.castSkill('4')
  assert(bfEndure._bloodFuryTimer === 9.0 && bfEndure._bloodFuryPowerMult === 0.75, 'endure: blood_fury lasts +50% (6s -> 9s) with 0.75x power')
  assert(bfEndure._computeStats().atk < baseAtkBonus && near(bfEndure._computeStats().atk, Math.round(rawAtk * 1.18), 0.02), `endure: blood_fury ATK bonus scaled to 0.75x (+18%: ${rawAtk} -> ${bfEndure._computeStats().atk})`)

  const scEndure = combat({ loadout: ['slash', 'nova', 'shield', 'sanctuary', 'summon'], formRunes: { sanctuary: 'endure' } })
  scEndure.castSkill('4')
  const sz = scEndure.zones.find((z) => z.kind === 'sanctuary')
  assert(sz && sz.life === 7.5 && sz._powerMult === 0.75, 'endure: sanctuary lasts +50% (5s -> 7.5s) with 0.75x power')
}

// 4.14 surge (support): blood_fury / sanctuary / heal lasts 50% duration with +40% power
{
  const bfSurge = combat({ loadout: ['slash', 'nova', 'shield', 'blood_fury', 'summon'], formRunes: { blood_fury: 'surge' } })
  const rawAtk = bfSurge._computeStats().atk
  bfSurge.castSkill('4')
  assert(bfSurge._bloodFuryTimer === 3.0 && bfSurge._bloodFuryPowerMult === 1.4, 'surge: blood_fury lasts 50% (6s -> 3s) with 1.4x power')
  assert(near(bfSurge._computeStats().atk, Math.round(rawAtk * (1 + 0.24 * 1.4)), 0.02), `surge: blood_fury ATK bonus scaled to 1.4x (+33.6%: ${rawAtk} -> ${bfSurge._computeStats().atk})`)

  const scSurge = combat({ loadout: ['slash', 'nova', 'shield', 'sanctuary', 'summon'], formRunes: { sanctuary: 'surge' } })
  scSurge.castSkill('4')
  const sz = scSurge.zones.find((z) => z.kind === 'sanctuary')
  assert(sz && sz.life === 2.5 && sz._powerMult === 1.4, 'surge: sanctuary lasts 50% (5s -> 2.5s) with 1.4x power')

  const hSurge = combat({ formRunes: { heal: 'surge' } })
  hSurge.hero.hp = 1
  hSurge.castSkill('4')
  const expectedHeal = Math.round(hSurge.hero.maxHp * 0.28 * 1.4)
  assert(hSurge.hero.hp === 1 + expectedHeal && hSurge._healHotTimer === 0, `surge: heal recovers +40% HP (${expectedHeal}) with no HoT`)
}

// 4.15 share (support): casting support skill with active sentinel spawns support_share VFX and increases summonDmgMult
{
  const e = combat({ formRunes: { heal: 'share' } })
  e.castSkill('5')
  assert(e.sentinels.length === 1 && e._computeStats().summonDmgMult === 1.0, 'baseline summonDmgMult is 1.0 before share')
  e.vfx = []
  e.castSkill('4')
  assert(e.vfx.some((v) => v.type === 'support_share'), 'share spawns support_share VFX linking hero to active sentinel')
  assert(near(e._computeStats().summonDmgMult, 1.3, 0.001), `share increases summonDmgMult by +30% (${e._computeStats().summonDmgMult})`)
}

// ============================================================================
// 5. Live combat verification of ALL 9 Effect Runes + Fleet 4pc synergy
// ============================================================================
// Baseline nova damage for effect-rune comparisons
const baseNovaE = combat()
const baseNovaM = mob(baseNovaE, 'crawler', 56, 50)
withRandom(0.999, () => baseNovaE.castSkill('2'))
const BASE_NOVA_DMG = 1e9 - baseNovaM.hp
const BASE_NOVA_CD = baseNovaE.cooldowns['2']

// 5.1 burn, shock, chill, mark on statusless skill (nova), rank 1 + rank 3
for (const [eid, statusId, r1Stacks, r3Stacks] of [
  ['burn', 'burn', 1, 2],
  ['shock', 'shock', 1, 2],
  ['chill', 'chill', 2, 3],
]) {
  const e1 = combat({ effectRunes: { nova: eid }, rank: 1 })
  const m1 = mob(e1, 'crawler', 56, 50)
  withRandom(0.999, () => e1.castSkill('2'))
  const dmg1 = 1e9 - m1.hp
  assert(m1.statuses[statusId] && m1.statuses[statusId].stacks === r1Stacks, `${eid} rank 1 applies ${r1Stacks} stack(s) of ${statusId} on nova`)
  assert(near(dmg1, BASE_NOVA_DMG * 0.9, 0.02), `${eid} applies -10% damage penalty (${BASE_NOVA_DMG} -> ${dmg1})`)

  const e3 = combat({ effectRunes: { nova: eid }, rank: 3 })
  const m3 = mob(e3, 'crawler', 56, 50)
  withRandom(0.999, () => e3.castSkill('2'))
  assert(m3.statuses[statusId] && m3.statuses[statusId].stacks === r3Stacks, `${eid} rank 3 applies ${r3Stacks} stack(s) of ${statusId}`)
}

// mark: applies mark on statusless skill (whirl / nova) + +10% CD + rank 3 duration bonus
{
  const e1 = combat({ effectRunes: { nova: 'mark' }, rank: 1 })
  const m1 = mob(e1, 'crawler', 56, 50)
  withRandom(0.999, () => e1.castSkill('2'))
  const dmg1 = 1e9 - m1.hp
  assert(m1.markTimer === 6 && near(e1.cooldowns['2'], BASE_NOVA_CD * 1.1, 0.01), `mark rank 1 applies 6s mark and +10% CD (${BASE_NOVA_CD} -> ${e1.cooldowns['2']})`)
  assert(dmg1 === BASE_NOVA_DMG, 'mark does not apply a -10% damage penalty')

  const e3 = combat({ effectRunes: { nova: 'mark' }, rank: 3 })
  const m3 = mob(e3, 'crawler', 56, 50)
  withRandom(0.999, () => e3.castSkill('2'))
  assert(m3.markTimer === 9, `mark rank 3 extends mark duration to 9s (got ${m3.markTimer})`)
}

// 5.2 leech: heals hero by ~6% of skill damage
{
  const e = combat({ effectRunes: { nova: 'leech' }, rank: 1 })
  e.hero.hp = 100
  const m = mob(e, 'crawler', 56, 50)
  withRandom(0.999, () => e.castSkill('2'))
  const dmg = 1e9 - m.hp
  const healed = e.hero.hp - 100
  assert(healed === Math.max(1, Math.round(dmg * 0.06)), `leech heals hero by ~6% of skill damage (${healed} vs round(${dmg}*0.06)=${Math.round(dmg * 0.06)})`)
}

// 5.3 feedback: killing a mob refunds 1.0 s cooldown on that skill
{
  const e = combat({ effectRunes: { nova: 'feedback' }, rank: 1 })
  mob(e, 'crawler', 56, 50, { hp: 1 })
  withRandom(0.999, () => e.castSkill('2'))
  assert(near(e.cooldowns['2'], BASE_NOVA_CD - 1.0, 0.01), `feedback refunds 1.0s CD on kill (${BASE_NOVA_CD} -> ${e.cooldowns['2']})`)
}

// 5.4 resonance: hitting a mob grants extra resonance (+50% of skill resonance)
{
  const e = combat({ effectRunes: { nova: 'resonance' }, rank: 1 })
  mob(e, 'crawler', 56, 50)
  mob(e, 'crawler', 60, 50)
  e.resonance = 0
  withRandom(0.999, () => e.castSkill('2'))
  const expected = C.SKILL_MAP.nova.resonance * 1.5 // 8 * 1.5 = 12 (applied once per cast even with 2 hits)
  assert(e.resonance === expected, `resonance grants +50% extra resonance on hit (${e.resonance} === ${expected})`)
}

// 5.5 breaker: deals +40% stagger damage
{
  const e = combat({ effectRunes: { nova: 'breaker' }, rank: 1 })
  const m = mob(e, 'crawler', 56, 50)
  withRandom(0.999, () => e.castSkill('2'))
  const staggerDealt = 1000 - m.stagger
  assert(staggerDealt === 42, `breaker deals +40% stagger damage (30 -> ${staggerDealt})`)
}

// 5.6 haste: reduces cooldown by 20% and reduces damage by 15%
{
  const e = combat({ effectRunes: { nova: 'haste' }, rank: 1 })
  const m = mob(e, 'crawler', 56, 50)
  withRandom(0.999, () => e.castSkill('2'))
  const dmg = 1e9 - m.hp
  assert(near(e.cooldowns['2'], Number((BASE_NOVA_CD * 0.8).toFixed(2)), 0.01), `haste reduces cooldown by 20% (${BASE_NOVA_CD} -> ${e.cooldowns['2']})`)
  assert(near(dmg, BASE_NOVA_DMG * 0.85, 0.02), `haste reduces damage by 15% (${BASE_NOVA_DMG} -> ${dmg})`)
}

// 5.7 Fleet 4pc + effect rune (burn on nova): summon applies burn on subsequent hit via _lastStatusId
{
  const e = combat({ effectRunes: { nova: 'burn' }, fleet4: true })
  assert(e._computeStats().fleetStatusShare === true, 'Fleet 4pc fleetStatusShare active')
  const mNova = mob(e, 'crawler', 56, 50)
  withRandom(0.999, () => e.castSkill('2'))
  assert(e._lastStatusId === 'burn' && mNova.statuses.burn?.stacks === 1, 'nova with burn rune records _lastStatusId = burn')

  // Remove first mob and spawn a fresh untouched mob for the sentinel to hit
  e.mobs = []
  const mSummon = mob(e, 'crawler', 68, 50)
  e.castSkill('5')
  withRandom(0.999, () => run(e, 1.0)) // sentinel fires homing bolt and hits mSummon
  assert(mSummon.statuses.burn && mSummon.statuses.burn.stacks >= 1, 'Fleet 4pc summon applies burn on subsequent hit via _lastStatusId')
}

// 5.8 Default (non-piercing) sentinel projectile propagates sourceSkillId effect rune
{
  const e = combat({ effectRunes: { summon: 'burn' }, rank: 1 })
  const m = mob(e, 'crawler', 66, 50)
  e.castSkill('5')
  withRandom(0.999, () => run(e, 1.0))
  assert(m.hp < 1e9 && m.statuses.burn && m.statuses.burn.stacks >= 1, 'default sentinel projectile applies its equipped burn effect rune')
}

// ============================================================================
// 6. Save migration, presets & /runes command
// ============================================================================
// 6.1 Legacy v4 save migration
{
  store.clear()
  const seed = new GameEngine()
  const v4 = {
    version: 4,
    level: 12,
    gold: 8888,
    crystals: 222,
    cores: 4,
    skillPoints: 11,
    highestTowerFloor: 7,
    equipment: seed.equipment,
    inventory: [],
    skillLevels: { '1': 5, '2': 3, '3': 4, '4': 2, '5': 6 },
    unlockedRunes: {
      '1': ['default', 'tri_wave'],
      '2': ['default'],
      '3': ['default', 'flame_thorns', 'chrono_haste'],
      '4': ['default'],
      '5': ['default', 'railgun'],
    },
    skillRunes: { '1': 'tri_wave', '2': 'default', '3': 'flame_thorns', '4': 'default', '5': 'railgun' },
    materials: { shard_obsidian: 50 },
    zoneProgress: { frontier_obsidian: { unlocked: true, cleared: true, clears: 1 } },
  }
  store.set('void_chronicle_save_v4', JSON.stringify(v4))
  const e = new GameEngine()
  assert(e.gold === 8888 && e.skillPoints === 11 && e.cores === 4 && e.skillLevels.slash === 5 && e.skillLevels.summon === 6, 'v4 migration keeps SP, gold, cores and skill levels')
  assert(e.unlockedDualRunes.tri_wave === 1 && e.unlockedDualRunes.thorns === 1 && e.unlockedDualRunes.railgun === 1 && e.unlockedDualRunes.haste === 1, 'v4 migration unlocks dual runes rank 1 for tri_wave, thorns, railgun, haste')
  assert(e.skillDualRunes.slash.form === 'tri_wave' && e.skillDualRunes.shield.form === 'thorns' && e.skillDualRunes.summon.form === 'railgun', 'v4 migration equips migrated dual form runes')
  assert(e.presets.every((p) => p.skillDualRunes.slash.form === 'tri_wave' && p.skillDualRunes.shield.form === 'thorns' && p.skillDualRunes.summon.form === 'railgun'), 'v4 migration builds presets with migrated skillDualRunes')

  // Also test v4 save with chrono_haste equipped in slot 3
  store.clear()
  v4.skillRunes['3'] = 'chrono_haste'
  store.set('void_chronicle_save_v4', JSON.stringify(v4))
  const eChrono = new GameEngine()
  assert(eChrono.skillDualRunes.shield.effect === 'haste' && eChrono.unlockedDualRunes.haste === 1, 'v4 migration equips chrono_haste as effect rune haste')
}

// 6.2 v5 save round-trip + per-preset skillDualRunes
{
  const e = hub()
  unlockAllSkillsAndRunes(e, 1)
  e.unlockedDualRunes.tri_wave = 1
  e.unlockedDualRunes.spread = 2
  e.unlockedDualRunes.haste = 3
  e.unlockedDualRunes.burn = 2

  const p1Id = e.presets[0].id
  const p2Id = e.presets[1].id
  assert(e.equipSkillRune('slash', 'form', 'tri_wave') && e.equipSkillRune('nova', 'effect', 'haste'), 'equip dual runes in preset 1')
  assert(e.createPreset('符文組3') === true, 'create preset 3 copying preset 1 dual runes')
  const p3Id = e.activePresetId
  assert(e.equipSkillRune('nova', 'form', 'spread') && e.equipSkillRune('nova', 'effect', 'burn'), 'edit dual runes in preset 3')
  assert(e.selectPreset(p2Id) === true, 'switch to preset 2')
  assert(e.skillDualRunes.slash.form === null && e.skillDualRunes.nova.form === null && e.skillDualRunes.nova.effect === null, 'preset 2 keeps its own clean skillDualRunes')
  assert(e.selectPreset(p3Id) === true && e.skillDualRunes.nova.form === 'spread' && e.skillDualRunes.nova.effect === 'burn', 'switching back to preset 3 restores its skillDualRunes')
  assert(e.selectPreset(p1Id) === true && e.skillDualRunes.slash.form === 'tri_wave' && e.skillDualRunes.nova.effect === 'haste' && e.skillDualRunes.nova.form === null, 'switching to preset 1 restores its skillDualRunes')

  e._saveState()
  const eReload = new GameEngine()
  assert(eReload.unlockedDualRunes.tri_wave === 1 && eReload.unlockedDualRunes.spread === 2 && eReload.unlockedDualRunes.haste === 3 && eReload.unlockedDualRunes.burn === 2, 'v5 round-trip preserves unlockedDualRunes ranks 1..3')
  assert(eReload.skillDualRunes.slash.form === 'tri_wave' && eReload.skillDualRunes.nova.effect === 'haste', 'v5 round-trip preserves live skillDualRunes')
  assert(eReload.selectPreset(p3Id) === true && eReload.skillDualRunes.nova.form === 'spread' && eReload.skillDualRunes.nova.effect === 'burn', 'v5 round-trip preserves per-preset skillDualRunes across reload')
}

// 6.3 /runes chat command
{
  const e = hub()
  e.sendChat('/runes')
  assert(C.DUAL_RUNE_LIST.every((r) => e.getDualRuneRank(r.id) === 1), '/runes unlocks all 24 dual runes to rank 1')
  e.sendChat('/runes')
  assert(C.DUAL_RUNE_LIST.every((r) => e.getDualRuneRank(r.id) === 2), 'calling /runes again bumps all 24 dual runes to rank 2')
  e.sendChat('/runes')
  assert(C.DUAL_RUNE_LIST.every((r) => e.getDualRuneRank(r.id) === 3), 'calling /runes a 3rd time bumps all 24 dual runes to rank 3')
  e.sendChat('/runes')
  assert(C.DUAL_RUNE_LIST.every((r) => e.getDualRuneRank(r.id) === 3), 'calling /runes at max rank keeps all runes capped at rank 3')
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exitCode = failed ? 1 : 0
