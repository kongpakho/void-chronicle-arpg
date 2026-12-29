// Gear v7.1: set value inside CP, loadout fit, whole-build equip preview, unified item CP weights,
// and a seeded AFK check that set CP lines up with real output (±15%) against plain-ATK builds of equal CP.
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const { mulberry32 } = await import(base + 'rng.js')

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

const SLOTS = C.EQUIP_SLOTS.map((s) => s.key)
const LOADOUTS = {
  default: ['slash', 'nova', 'shield', 'heal', 'summon'],
  reaction: ['arc_chain', 'gravity_well', 'meteor', 'thunder_field', 'shield'],
  bare: ['nova', 'shield', 'heal', 'whirl', 'sanctuary'],
}

function hub() {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true
  for (const it of Object.values(e.equipment)) if (it) { it.setId = null; it.aspect = null }
  e._recomputeMaxHp(true)
  return e
}
function wear(e, setId, pieces) {
  SLOTS.forEach((k, i) => { const it = e.equipment[k]; if (it) it.setId = i < pieces ? setId : null })
  e._recomputeMaxHp(true)
}

// ---------------------------------------------------------------- 1. getSetCpBonus (pure)
{
  const V = C.SET_CP_VALUE
  assert(C.GEAR_SET_LIST.every((s) => V[s.id]), 'every gear set has a SET_CP_VALUE entry')
  assert(
    Object.values(V).every((v) => v.two <= v.four && v.four <= v.fourR3 && v.offFit > 0 && v.offFit <= 1),
    'set values grow 2pc <= 4pc <= 4pc+III and offFit is in (0, 1]'
  )
  assert(C.getSetCpBonus({ storm: 1 }, 3).total === 0, '1 piece gives no set CP')
  assert(near(C.getSetCpBonus({ storm: 3 }, 0).total, V.storm.two), '3 pieces = 2-piece value')
  assert(near(C.getSetCpBonus({ storm: 4 }, 0).total, V.storm.four), '4 pieces at resonance 0 = four')
  assert(near(C.getSetCpBonus({ storm: 4 }, 3).total, V.storm.fourR3), '4 pieces at Awakening III = fourR3')
  const r1 = C.getSetCpBonus({ storm: 4 }, 1).total
  const r2 = C.getSetCpBonus({ storm: 4 }, 2).total
  assert(V.storm.four < r1 && r1 < r2 && r2 < V.storm.fourR3, 'resonance I / II sit between four and fourR3')
  assert(near(C.getSetCpBonus({ storm: 2 }, 1).total, V.storm.two * C.SET_CP_TWO_RES_MULT), '2-piece value ×1.25 from Resonance I')
  const unfit = C.getSetCpBonus({ fleet: 4 }, 0, () => false)
  assert(near(unfit.total, V.fleet.four * V.fleet.offFit) && unfit.parts[0].fit === false, 'unmatched loadout keeps only offFit share')
  assert(C.getSetCpBonus({ chrono: 4 }, 0, () => false).parts[0].fit === true, 'sets without needs are always fit')
  const multi = C.getSetCpBonus({ storm: 2, frost: 2, chrono: 2 }, 0)
  assert(near(multi.total, V.storm.two + V.frost.two + V.chrono.two) && multi.parts.length === 3, 'three 2-piece sets add up')
}

// ---------------------------------------------------------------- 2. hero CP with sets
{
  const e = hub()
  e.loadout = [...LOADOUTS.default]
  const plain = e._computeStats()
  assert(plain.cp === plain.statCp && plain.setCpBonus === 0, 'no set pieces: CP equals stat CP (zone recCp / idle.js calibration unchanged)')

  wear(e, 'fleet', 4)
  const fleetFit = e._computeStats()
  assert(fleetFit.setCpBonus > 0 && fleetFit.cp > fleetFit.statCp, 'fleet 4pc with 星光哨兵 adds set CP')
  e.loadout = [...LOADOUTS.reaction]
  const fleetUnfit = e._computeStats()
  assert(fleetUnfit.cp < fleetFit.cp && fleetUnfit.setCpParts[0].fit === false, 'same fleet 4pc without a sentinel skill is worth less')
  e._rawCpOnly = true
  assert(e._computeStats().cp === e._computeStats().statCp, '_rawCpOnly turns the set bonus off (measurement hook)')
  e._rawCpOnly = false

  // the original complaint: storm 4pc costs HP/DEF, so stat CP dropped below plain gear even though output rose
  const s = hub()
  s.loadout = [...LOADOUTS.reaction]
  const sPlain = s._computeStats().cp
  wear(s, 'storm', 4)
  const sSet = s._computeStats()
  assert(sSet.statCp < sPlain, `storm 4pc stat CP is below plain (${sSet.statCp} < ${sPlain}) because of its costs`)
  assert(sSet.cp > sPlain, `with set value, storm 4pc + 感電 skills now beats plain gear (${sSet.cp} > ${sPlain})`)

  // resonance raises set CP
  for (const k of SLOTS) s.slotEnhance[k] = 7
  const sR3 = s._computeStats()
  assert(near(sR3.setCpBonus, C.SET_CP_VALUE.storm.fourR3, 0.01), 'total enhance +42 → storm set CP uses fourR3')
}

// ---------------------------------------------------------------- 3. loadout fit per requirement
{
  const e = hub()
  const fit = (loadout, setId) => { e.loadout = [...loadout]; return e.getSetLoadoutFit(setId).fit }
  assert(fit(['arc_chain', 'nova', 'shield', 'heal', 'summon'], 'storm') && !fit(LOADOUTS.bare, 'storm'), 'storm needs a 感電 skill')
  assert(fit(['meteor', 'nova', 'shield', 'heal', 'summon'], 'blood') && !fit(LOADOUTS.bare, 'blood'), 'blood needs a 灼燒 skill')
  assert(fit(['slash', 'nova', 'shield', 'heal', 'whirl'], 'eclipse') && !fit(LOADOUTS.bare, 'eclipse'), 'eclipse needs a 印記 skill')
  assert(fit(['blade_orbit', 'nova', 'shield', 'heal', 'whirl'], 'fleet') && !fit(LOADOUTS.reaction, 'fleet'), 'fleet needs 星光哨兵 / 星刃陣 (not 重力井)')
  assert(fit(['rift_pierce', 'nova', 'shield', 'heal', 'whirl'], 'titan') && !fit(LOADOUTS.bare, 'titan'), 'titan needs a chargeable skill')
  assert(fit(['gravity_well', 'nova', 'shield', 'heal', 'whirl'], 'frost') && !fit(LOADOUTS.bare, 'frost'), 'frost needs a 凍結 skill')
  e.loadout = [...LOADOUTS.bare]
  wear(e, 'bastion', 4)
  assert(e.getSetLoadoutFit('frost').fit === true, 'bastion 4pc + a guard skill also counts as 凍結 for frost')
  assert(fit(LOADOUTS.bare, 'chrono') && fit(LOADOUTS.bare, 'bastion'), 'chrono / bastion have no requirement')
  const lab = e.getSetLoadoutFit('storm')
  assert(lab.needsLabel === C.SET_CP_NEEDS.shock, 'fit info carries the requirement label for the UI')
}

// ---------------------------------------------------------------- 4. whole-build equip preview
{
  const e = hub()
  e.loadout = [...LOADOUTS.reaction]
  wear(e, 'storm', 4)
  const weaponBefore = e.equipment.weapon
  const offSet = { ...weaponBefore, id: 'test-offset', setId: null, atk: weaponBefore.atk + 1, hp: weaponBefore.hp, def: weaponBefore.def }
  const sameSet = { ...weaponBefore, id: 'test-sameset', setId: 'storm', atk: weaponBefore.atk + 1 }
  e.inventory = [offSet, sameSet]
  const pOff = e.previewEquipCp('test-offset')
  assert(e.equipment.weapon === weaponBefore, 'previewEquipCp does not change equipment')
  assert(pOff.statDelta > 0 && pOff.delta < 0, `higher-stat off-set weapon that breaks storm 4pc shows a CP loss (${pOff.delta})`)
  const chg = pOff.setChanges.find((c) => c.setId === 'storm')
  assert(chg && chg.from === 4 && chg.to === 3 && chg.lost === 4 && chg.gained === 0, 'setChanges reports storm 4→3, lost 4-piece')
  const pSame = e.previewEquipCp('test-sameset')
  assert(pSame.delta > 0 && pSame.setChanges.length === 0, 'same-set upgrade keeps the set and shows a gain')

  const all = e.getEquipCpPreviews()
  assert(all['test-offset'].delta === pOff.delta && all['test-sameset'].delta === pSame.delta, 'getEquipCpPreviews matches previewEquipCp')

  const cpBefore = e._computeStats().cp
  e.equipItem('test-offset')
  assert(e._computeStats().cp - cpBefore === pOff.delta, 'preview delta equals the real CP change after equipping')

  // gaining a threshold
  const g = hub()
  g.loadout = [...LOADOUTS.reaction]
  wear(g, 'storm', 1)
  const helm = { ...g.equipment[SLOTS[1]], id: 'test-gain', setId: 'storm' }
  g.inventory = [helm]
  const pg = g.previewEquipCp('test-gain')
  assert(pg.setChanges[0].gained === 2 && pg.setBonusAfter > pg.setBonusBefore, 'second storm piece reports gained 2-piece and a higher set bonus')
  assert(g.previewEquipCp('missing') === null, 'unknown item → null')
}

// ---------------------------------------------------------------- 5. item CP uses hero stat CP weights
{
  const e = hub()
  e.loadout = [...LOADOUTS.default]
  const w = e.equipment.weapon
  const before = e._computeStats().statCp
  const plus = { ...w, id: 'test-atk', atk: w.atk + 50, hp: w.hp + 400, def: w.def + 20, crit: (w.crit || 0) + 2, haste: (w.haste || 0) + 3 }
  e.inventory = [plus]
  const itemDiff = C.getItemPower(plus) - C.getItemPower(w)
  const heroDiff = e.previewEquipCp('test-atk').statDelta
  assert(near(itemDiff, heroDiff, 0.06), `single-item CP diff (${itemDiff}) tracks hero stat CP diff (${heroDiff})`)
  assert(e._computeStats().statCp === before, 'hero stats untouched by preview')
}

// ---------------------------------------------------------------- 6. seeded AFK: set CP vs real output
{
  const ZONE = C.EXPLORE_ZONES[1]
  const N = Number(process.env.N || 3)
  const SECS = Number(process.env.SECS || 30)
  const HPK = 12
  function makeAtCp(targetCp) {
    let lo = 0.05, hi = 40, e
    for (let i = 0; i < 26; i++) {
      const m = (lo + hi) / 2
      e = hub(); e.level = 15
      for (const it of Object.values(e.equipment)) if (it) { it.atk = Math.round(it.atk * m); it.hp = Math.round(it.hp * m); it.def = Math.round(it.def * m) }
      e._recomputeMaxHp(true)
      if (e._computeStats().cp < targetCp) lo = m; else hi = m
    }
    return e
  }
  const template = makeAtCp(ZONE.recCp)
  const baseGear = Object.fromEntries(SLOTS.map((k) => [k, { ...template.equipment[k] }]))
  function build(lo, setId, atkMul = 1) {
    const e = hub(); e.level = 15
    for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
    for (const k of SLOTS) e.equipment[k] = { ...baseGear[k], atk: Math.round(baseGear[k].atk * atkMul), setId: null }
    e.loadout = [...LOADOUTS[lo]]
    if (setId) wear(e, setId, 4)
    e._syncActivePreset?.(); e._recomputeMaxHp(true)
    return e
  }
  // Neither hazards nor pickups belong in an equal-CP damage comparison.
  function prep(e) {
    e.enterExplore(ZONE.id)
    e._hazardDef = null; e.hazards = []; e.shrines = []; e.mobs = []; e.telegraphs = []
    e.auto = true; e._autoPlayStyle = 'afk'; e._damageHero = () => {}; e.exp = -1e15
  }
  function single(e) {
    prep(e)
    const b = e._spawnMob('boss', 50, 40, { scaleMode: 'tower', floor: 5 }); b.hp = b.maxHp = 1e13; e.mobs.push(b)
    e._spawnWave = () => {}
    for (let t = 0; t < SECS; t += 0.05) { e.update(0.05); e.waveState = 'combat'; e.mobs = e.mobs.filter((m) => m === b) }
    return (1e13 - b.hp) / SECS
  }
  function aoe(e) {
    prep(e)
    let packs = 0
    const cw = (v) => Math.min(88, Math.max(12, v))
    const kinds = ['crawler', 'crawler', 'crawler', 'crawler', 'crawler', 'crawler', 'hound', 'hound', 'hound', 'archer', 'archer', 'crawler', 'crawler', 'hound']
    const spawn = () => {
      e.telegraphs = []
      e.mobs = kinds.map((kind, i) => { const a = (i / kinds.length) * Math.PI * 2, r = 18 + (i % 3) * 5; const m = e._spawnMob(kind, cw(e.hero.x + Math.cos(a) * r), cw(e.hero.y + Math.sin(a) * r), { scaleMode: 'explore' }); m.hp = m.maxHp = m.maxHp * HPK; return m })
      e._packHp = e.mobs.reduce((s, m) => s + m.maxHp, 0)
    }
    e._updateWaveFlow = () => {}
    spawn()
    for (let t = 0; t < SECS; t += 0.05) { e.update(0.05); e.waveState = 'combat'; if (e.mobs.every((m) => !m.alive)) { packs++; spawn() } }
    return (packs + 1 - e.mobs.reduce((s, m) => s + (m.alive ? m.hp : 0), 0) / e._packHp) / (SECS / 60)
  }
  const { soundEngine } = await import(base + 'audio.js')
  function offense(lo, setId, atkMul) {
    // Sound playback is throttled in wall time. Even with no audio device,
    // pitch jitter would consume a variable number of seeded combat rolls.
    const originalRandom = Math.random, originalJitter = soundEngine._jitter
    let d = 0, a = 0
    try {
      soundEngine._jitter = () => 1
      for (let i = 0; i < N; i++) {
        Math.random = mulberry32(1000 + i); d += single(build(lo, setId, atkMul))
        Math.random = mulberry32(5000 + i); a += aoe(build(lo, setId, atkMul))
      }
    } finally {
      Math.random = originalRandom
      soundEngine._jitter = originalJitter
    }
    return Math.sqrt((d / N) * (a / N))
  }
  // plain build whose CP equals the set build's CP (ATK scaled)
  function atkForCp(lo, targetCp) {
    let lo2 = 0.5, hi = 6
    for (let i = 0; i < 30; i++) { const m = (lo2 + hi) / 2; if (build(lo, null, m)._computeStats().cp < targetCp) lo2 = m; else hi = m }
    return (lo2 + hi) / 2
  }
  for (const [lo, setId] of [['default', 'fleet'], ['reaction', 'storm'], ['default', 'chrono'], ['reaction', 'titan'], ['reaction', 'frost'], ['default', 'eclipse']]) {
    const setCp = build(lo, setId)._computeStats().cp
    const m = atkForCp(lo, setCp)
    const gSet = offense(lo, setId, 1)
    const gAtk = offense(lo, null, m)
    const ratio = gSet / gAtk
    assert(Math.abs(ratio - 1) <= 0.15, `${setId} 4pc (${lo}) CP ${setCp}: output vs equal-CP plain ATK ×${m.toFixed(2)} = ${ratio.toFixed(2)} (±15%)`)
  }
}

console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
