// Skills v6 phase B wave 2: passives, core talents, loadout presets, save / migration
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const SV = await import(base + 'save.js')
const I = await import(base + 'idle.js')
const { createRng } = await import(base + 'rng.js')

let failed = 0
const assert = (c, msg) => { if (!c) { failed++; console.error('FAIL:', msg) } else console.log('ok  -', msg) }
const near = (a, b, tol = 0.03) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9
const withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn() } finally { Math.random = o } }
const run = (e, s, dt = 0.05) => { for (let t = 0; t < s - 1e-9; t += dt) e.update(dt) }

const PASSIVE_IDS = ['ember', 'permafrost', 'conductor', 'brand', 'chain_master', 'perfectionist', 'executioner', 'focus', 'undying', 'shield_convert', 'rejuvenate', 'commander', 'automation', 'scavenger', 'power_saving']
const CORE_IDS = ['glass_cannon', 'elemental_affinity', 'lone_wolf', 'night_watch', 'resonance_core']
const unlockEverything = (e) => {
  for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true
  for (const id of PASSIVE_IDS) e.unlockedPassives[id] = true
  for (const id of CORE_IDS) e.unlockedCoreTalents[id] = true
}
// engine in the hub with a fresh save
function hub() {
  store.clear()
  const e = new GameEngine()
  return e
}
// engine inside an explore wave with the given config applied directly (no equip rules involved)
function build({ passives = [], core = null, loadout = null, auto = false, zone = 'frontier_obsidian', level = null } = {}) {
  const e = hub()
  unlockEverything(e)
  if (level) e.level = level
  e.passives = [passives[0] || null, passives[1] || null, passives[2] || null]
  e.coreTalent = core
  if (loadout) e.loadout = [...loadout]
  e._syncActivePreset()
  e._recomputeMaxHp(true)
  e.enterExplore(zone)
  e.auto = auto
  e.mobs = []; e.telegraphs = []; e.projectiles = []; e.vfx = []; e.floatingTexts = []
  return e
}
function mob(e, kind, x, y, opts = {}) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore', ...opts })
  m.hp = m.maxHp = 1e9
  e.mobs.push(m)
  return m
}
const dmgOf = (e, m, mult, opts = {}) => { e.combo = 0; e._comboTimer = 4; return withRandom(0.999, () => e._damageMob(m, mult, opts)) }
const statsOf = (opts) => build(opts)._computeStats()

// ---------------------------------------------------------------- B5 data
{
  assert(C.PASSIVE_LIBRARY.length === 15 && PASSIVE_IDS.every((id, i) => C.PASSIVE_LIBRARY[i].id === id && C.PASSIVE_MAP[id] === C.PASSIVE_LIBRARY[i]), 'PASSIVE_LIBRARY: 15 passives with the contract ids')
  assert(C.CORE_TALENTS.length === 5 && CORE_IDS.every((id, i) => C.CORE_TALENTS[i].id === id), 'CORE_TALENTS: 5 talents with the contract ids')
  const cats = ['status', 'combat', 'survival', 'summon', 'afk']
  assert(C.PASSIVE_LIBRARY.every((p) => p.name && p.icon && cats.includes(p.category) && typeof p.afkOnly === 'boolean' && p.desc && p.unlock && p.unlock.label && p.unlockCost.sp === 2 && p.unlockCost.gold > 0), 'every passive has the B5 fields (2 SP unlock)')
  assert(C.CORE_TALENTS.every((t) => t.name && t.icon && t.desc && t.cost && t.unlock && t.unlock.label && t.unlockCost.sp === 2 && t.unlockCost.gold > 0), 'every core talent has the B5 fields (desc + cost text)')
  assert(C.PASSIVE_LIBRARY.filter((p) => p.afkOnly).map((p) => p.id).join() === 'automation,scavenger', 'afkOnly: automation + scavenger')
  assert(!C.PASSIVE_MAP.chain_master.desc.includes('D 期') && !C.PASSIVE_MAP.focus.desc.includes('D 期'), 'chain_master / focus are live: no phase-D tag left in their descriptions (v7.4)')
  const u = (id) => C.PASSIVE_MAP[id].unlock
  assert(u('ember').value === 6 && u('conductor').value === 12 && u('undying').value === 8 && u('rejuvenate').value === 16 && u('scavenger').value === 10 && u('brand').kind === 'start' && u('shield_convert').kind === 'start' && u('automation').kind === 'start', 'passive level / start unlocks (§5.5)')
  assert(u('permafrost').value === 'frontier_obsidian' && u('chain_master').value === 'frontier_azure' && u('executioner').value === 'frontier_crimson' && u('commander').value === 'frontier_emerald', 'passive zone-boss unlocks')
  assert(u('perfectionist').value === 5 && u('focus').value === 15 && u('power_saving').value === 10, 'passive tower unlocks')
  const t = (id) => C.CORE_TALENT_MAP[id].unlock
  assert(t('glass_cannon').kind === 'slot' && t('elemental_affinity').value === 'frontier_azure' && t('lone_wolf').value === 20 && t('night_watch').value === 'frontier_crimson' && t('resonance_core').value === 'frontier_emerald', 'core talent unlocks (§5.5)')
  assert(C.MAX_PRESETS === 3 && C.PASSIVE_SLOT_COUNT === 3, 'constants: 3 presets, 3 passive slots')
}

// ---------------------------------------------------------------- defaults + HUD + presets of a new save
{
  const e = hub()
  assert(Object.keys(e.unlockedPassives).length === 0 && e.passives.length === 3 && e.passives.every((p) => p === null) && e.coreTalent === null, 'new save: nothing unlocked / equipped')
  assert(e.coreSlotOpen === false, 'core slot closed at Lv.1')
  assert(e.presets.length === 2 && e.presets[0].name === '掛機' && e.presets[0].autoApply === 'explore' && e.presets[1].name === '討伐' && e.presets[1].autoApply === 'combat', 'new save: 掛機 (explore) + 討伐 (combat)')
  const strip = (p) => JSON.stringify({ l: p.loadout, r: p.skillRunes, p: p.passives, c: p.coreTalent })
  assert(strip(e.presets[0]) === strip(e.presets[1]) && e.presets[0].loadout.join() === 'slash,nova,shield,heal,summon', 'the two starting presets are identical')
  assert(e.activePresetId === e.presets[0].id, 'first preset is active')
  const h = e.getHudSnapshot()
  assert(Array.isArray(h.passives) && h.passives.length === 3 && h.coreTalent === null && h.coreSlotOpen === false, 'HUD: passives / coreTalent / coreSlotOpen')
  assert(PASSIVE_IDS.every((id) => h.passiveState[id] && 'unlocked' in h.passiveState[id] && 'canUnlock' in h.passiveState[id] && 'lockReason' in h.passiveState[id] && 'equippedSlot' in h.passiveState[id]), 'HUD: passiveState[id] fields')
  assert(CORE_IDS.every((id) => h.coreState[id] && 'unlocked' in h.coreState[id] && 'canUnlock' in h.coreState[id] && 'lockReason' in h.coreState[id] && 'equipped' in h.coreState[id]), 'HUD: coreState[id] fields')
  assert(h.passiveState.brand.canUnlock === false && h.passiveState.brand.lockReason.includes('2'), 'HUD: brand needs gold (starts with 1200 < ... or SP 1 < 2)')
  assert(h.passiveState.ember.lockReason.includes('Lv.6') && h.passiveState.ember.equippedSlot === -1, 'HUD: lockReason names the condition, equippedSlot -1')
  assert(h.presets.length === 2 && h.activePresetId === e.presets[0].id && h.presets[0].loadout.length === 5 && h.presets[0].passives.length === 3, 'HUD: presets / activePresetId')
  JSON.stringify(h)
  h.presets[0].loadout[0] = 'x'
  assert(e.presets[0].loadout[0] === 'slash', 'HUD presets are copies')
}

// ---------------------------------------------------------------- unlocking passives / core talents
{
  const e = hub()
  e.gold = 1e6; e.skillPoints = 40
  const note = () => e.notifications[0] && e.notifications[0].text
  e.notifications = []
  assert(e.unlockPassive('brand') === true && e.unlockedPassives.brand && e.skillPoints === 38 && e.gold === 1e6 - C.PASSIVE_MAP.brand.unlockCost.gold, 'unlockPassive: start passive, spends 2 SP + gold')
  assert(e.unlockPassive('brand') === false, 'unlocking twice -> false')
  e.notifications = []
  assert(e.unlockPassive('ember') === false && note() && note().includes('Lv.6'), 'ember refused below Lv.6 (false + notification)')
  e.level = 6; assert(e.unlockPassive('ember') === true, 'ember unlocks at Lv.6')
  e.level = 8; assert(e.unlockPassive('undying') === true, 'undying Lv.8')
  e.level = 12; assert(e.unlockPassive('conductor') === true && e.unlockPassive('scavenger') === true, 'conductor Lv.12 / scavenger Lv.10')
  e.level = 15; assert(e.unlockPassive('rejuvenate') === false); e.level = 16; assert(e.unlockPassive('rejuvenate'), 'rejuvenate Lv.16')
  assert(!e.unlockPassive('permafrost') && !e.unlockPassive('chain_master') && !e.unlockPassive('executioner') && !e.unlockPassive('commander'), 'zone passives locked')
  e.zoneProgress.frontier_obsidian.cleared = true; assert(e.unlockPassive('permafrost'), 'permafrost: zone 1 boss')
  e.zoneProgress.frontier_azure.cleared = true; assert(e.unlockPassive('chain_master'), 'chain_master: zone 2 boss')
  e.zoneProgress.frontier_crimson.cleared = true; assert(e.unlockPassive('executioner'), 'executioner: zone 3 boss')
  e.zoneProgress.frontier_emerald.cleared = true; assert(e.unlockPassive('commander'), 'commander: zone 4 boss')
  assert(!e.unlockPassive('perfectionist') && !e.unlockPassive('power_saving') && !e.unlockPassive('focus'), 'tower passives locked')
  e.highestTowerFloor = 5; assert(e.unlockPassive('perfectionist') && !e.unlockPassive('power_saving'), 'tower 5 -> perfectionist')
  e.highestTowerFloor = 10; assert(e.unlockPassive('power_saving') && !e.unlockPassive('focus'), 'tower 10 -> power_saving')
  e.highestTowerFloor = 15; assert(e.unlockPassive('focus'), 'tower 15 -> focus')
  assert(e.unlockPassive('shield_convert') && e.unlockPassive('automation') && PASSIVE_IDS.every((id) => e.unlockedPassives[id]), 'all 15 passives unlocked')
  assert(!e.unlockPassive('nope'), 'unknown id -> false')

  const g = hub(); g.skillPoints = 1; g.gold = 1e6
  g.notifications = []
  assert(g.unlockPassive('brand') === false && g.notifications[0].text.includes('技能點') && g.skillPoints === 1 && g.gold === 1e6, 'not enough SP: refused, nothing spent')
  g.skillPoints = 5; g.gold = 100; g.notifications = []
  assert(g.unlockPassive('brand') === false && g.notifications[0].text.includes('星幣') && g.skillPoints === 5, 'not enough gold: refused, nothing spent')

  // core talents
  const c = hub(); c.gold = 1e6; c.skillPoints = 40
  assert(c.unlockCoreTalent('glass_cannon') === false && c.coreSlotOpen === false, 'glass_cannon locked while the slot is closed')
  c.level = 10
  assert(c.coreSlotOpen === true && c.getHudSnapshot().coreSlotOpen === true && c.unlockCoreTalent('glass_cannon') && c.skillPoints === 38, 'Lv.10 opens the slot; glass_cannon unlocks (2 SP)')
  const d = hub(); d.zoneProgress.frontier_azure.cleared = true
  assert(d.coreSlotOpen === true, 'zone 2 boss cleared also opens the slot (below Lv.10)')
  assert(!c.unlockCoreTalent('elemental_affinity') && !c.unlockCoreTalent('lone_wolf') && !c.unlockCoreTalent('night_watch') && !c.unlockCoreTalent('resonance_core'), 'other talents locked')
  c.zoneProgress.frontier_azure.cleared = true; assert(c.unlockCoreTalent('elemental_affinity'), 'elemental_affinity: zone 2 boss')
  c.zoneProgress.frontier_crimson.cleared = true; assert(c.unlockCoreTalent('night_watch'), 'night_watch: zone 3 boss')
  c.zoneProgress.frontier_emerald.cleared = true; assert(c.unlockCoreTalent('resonance_core'), 'resonance_core: zone 4 boss')
  c.highestTowerFloor = 19; assert(!c.unlockCoreTalent('lone_wolf')); c.highestTowerFloor = 20; assert(c.unlockCoreTalent('lone_wolf'), 'lone_wolf: tower 20')
  assert(CORE_IDS.every((id) => c.unlockedCoreTalents[id]), 'all 5 core talents unlocked')
}

// ---------------------------------------------------------------- equip passives / core, out-of-combat rule
{
  const e = hub()
  for (const id of PASSIVE_IDS) e.unlockedPassives[id] = true
  for (const id of CORE_IDS) e.unlockedCoreTalents[id] = true
  e.notifications = []
  assert(e.equipPassive(0, 'ember') === true && e.passives.join() === 'ember,,' && e.presets[0].passives[0] === 'ember', 'equipPassive in the hub; the active preset follows')
  assert(e.equipPassive(1, 'brand') && e.equipPassive(2, 'undying') && e.passives.join() === 'ember,brand,undying', 'fill 3 slots')
  assert(e.equipPassive(0, 'undying') && e.passives.join() === 'undying,brand,ember', 'same passive in another slot -> swap')
  assert(e.equipPassive(1, null) && e.passives[1] === null, 'equipPassive(slot, null) unequips')
  assert(e.equipPassive(1, 'brand') && e.passives.join() === 'undying,brand,ember', 're-equip')
  // UI move pattern: unequip from, then equip to
  assert(e.equipPassive(0, null) && e.equipPassive(1, 'undying') && e.passives.join() === ',undying,ember', 'UI move pattern works')
  assert(!e.equipPassive(3, 'ember') && !e.equipPassive(-1, 'ember') && !e.equipPassive(0, 'nope'), 'bad slot / id -> false')
  const locked = hub(); locked.notifications = []
  assert(locked.equipPassive(0, 'brand') === false && locked.notifications[0].text, 'locked passive: false + notification')
  // core
  e.notifications = []
  assert(e.equipCoreTalent('glass_cannon') === false && e.notifications[0].text.includes('Lv.10'), 'core slot closed: refused with the reason')
  e.level = 10
  assert(e.equipCoreTalent('glass_cannon') === true && e.coreTalent === 'glass_cannon' && e.presets[0].coreTalent === 'glass_cannon', 'equipCoreTalent')
  assert(e.hero.maxHp === e._computeStats().maxHp, 'max HP follows the talent immediately')
  assert(e.equipCoreTalent('night_watch') && e.coreTalent === 'night_watch', 'replace core talent')
  assert(e.equipCoreTalent(null) && e.coreTalent === null, 'equipCoreTalent(null) unequips')
  assert(!hub().equipCoreTalent('night_watch'), 'locked core talent refused')

  // combat rule
  const f = build({})
  f.notifications = []
  f.level = 10
  assert(f.equipPassive(0, 'ember') === false && f.notifications[0].text.includes('戰鬥中'), 'equipPassive refused during a combat wave (false + notification)')
  assert(f.equipPassive(0, null) === false || f.passives[0] === null, 'unequip refused / no-op in combat')
  f.passives[0] = 'ember'
  assert(f.equipPassive(0, null) === false && f.passives[0] === 'ember', 'unequip refused during combat')
  f.notifications = []
  assert(f.equipCoreTalent('glass_cannon') === false && f.notifications[0].text.includes('戰鬥中'), 'equipCoreTalent refused in combat')
  f.waveState = 'cleared'
  assert(f.equipPassive(0, null) === true && f.equipCoreTalent('glass_cannon') === true, 'allowed between waves (cleared)')
}

// ---------------------------------------------------------------- lone_wolf <-> summon skills, both ways
{
  const e = hub(); unlockEverything(e); e.level = 10
  e.notifications = []
  assert(e.loadout.includes('summon') && e.equipCoreTalent('lone_wolf') === false && e.coreTalent === null && e.notifications[0].text.includes('召喚'), 'lone_wolf refused while a summon-type skill is equipped')
  assert(e.equipSkill(4, 'whirl') && e.loadout.join() === 'slash,nova,shield,heal,whirl', 'swap the summon out')
  assert(e.equipCoreTalent('lone_wolf') === true, 'lone_wolf equips with no summon skill')
  e.notifications = []
  for (const id of ['summon', 'blade_orbit', 'gravity_well']) {
    assert(e.equipSkill(4, id) === false && e.loadout[4] === 'whirl', `lone_wolf blocks equipping ${id}`)
  }
  assert(e.notifications[0].text.includes('孤狼'), 'notification names lone_wolf')
  assert(e.equipSkill(4, 'meteor') === true, 'non-summon skills still equip')
  assert(e.equipCoreTalent(null) && e.equipSkill(3, 'blade_orbit'), 'without lone_wolf summons equip again')
  assert(e.equipCoreTalent('lone_wolf') === false, 'and lone_wolf is refused again')
  // preset switching never produces lone_wolf + summon
  const p = hub(); unlockEverything(p); p.level = 10
  p.equipSkill(4, 'whirl'); p.equipCoreTalent('lone_wolf')
  p.createPreset('summoner')
  assert(p.coreTalent === 'lone_wolf', 'created preset is a copy')
  // load-time sanitising
  p._syncActivePreset(); p._saveState()
  const raw = JSON.parse(store.get('void_chronicle_save_v5')); raw.loadout = ['slash', 'nova', 'shield', 'heal', 'summon']
  store.set('void_chronicle_save_v5', JSON.stringify(raw))
  const q = new GameEngine()
  assert(q.coreTalent === null && q.unlockedCoreTalents.lone_wolf, 'load: lone_wolf dropped when the loadout holds a summon (stays unlocked)')
  assert(q.presets.every((pr) => !(pr.coreTalent === 'lone_wolf' && pr.loadout.includes('summon'))), 'load: no preset combines lone_wolf and summon')
}

// ---------------------------------------------------------------- passive effects
{
  // ember
  const e = build({ passives: ['ember'] })
  const a = mob(e, 'crawler', 60, 50); const b = mob(e, 'crawler', 64, 50)
  e._applyStatus(a, 'burn', 10)
  assert(a.statuses.burn.stacks === 7, 'ember: burn cap 5 -> 7')
  e._applyStatus(a, 'burn', 0.0001) // no-op
  const a2 = mob(e, 'crawler', 60, 60); const b2 = mob(e, 'crawler', 66, 60); const far = mob(e, 'crawler', 90, 60)
  e._applyStatus(a2, 'burn', 3, { noReact: true })
  a2.hp = 1; e._damageMob(a2, 5)
  assert(!a2.alive && b2.statuses.burn && b2.statuses.burn.stacks === 3 && !far.statuses.burn, 'ember: a dying burning enemy spreads its stacks within 8 units')
  const n = build({})
  const na = mob(n, 'crawler', 60, 60); const nb = mob(n, 'crawler', 66, 60)
  n._applyStatus(na, 'burn', 10); n._applyStatus(na, 'burn', 0)
  na.hp = 1; n._damageMob(na, 5)
  assert(n._computeStats().burnCapBonus === 0 && !nb.statuses.burn, 'no ember: cap 5, no spread')
  void b

  // permafrost
  const p = build({ passives: ['permafrost'] }); const m = mob(p, 'crawler', 60, 50)
  p._applyStatus(m, 'chill', 4)
  assert(m.frozenTimer > 1.9 && m.frozenTimer < 2.0, 'permafrost: 4 chill stacks freeze for 1.5 x 1.3 s')
  const p0 = build({}); const m0 = mob(p0, 'crawler', 60, 50)
  p0._applyStatus(m0, 'chill', 4)
  assert(!(m0.frozenTimer > 0) && m0.statuses.chill.stacks === 4, 'no permafrost: 4 stacks do not freeze')
  p0._applyStatus(m0, 'chill', 1)
  assert(near(m0.frozenTimer, 1.5, 0.001), 'no permafrost: 5 stacks freeze for 1.5 s')

  // conductor
  const setupShock = (passives) => {
    const c = build({ passives })
    const src = mob(c, 'crawler', 60, 50)
    const t1 = mob(c, 'crawler', 64, 50); const t2 = mob(c, 'crawler', 66, 50); const t3 = mob(c, 'crawler', 68, 50)
    c._applyStatus(src, 'shock', 1)
    c.vfx = []
    c._dischargeShock(src)
    return { c, src, t1, t2, t3, bolts: c.vfx.filter((v) => v.type === 'lightning').length }
  }
  assert(setupShock([]).bolts === 1 && setupShock(['conductor']).bolts === 2, 'conductor: discharge +1 target (1 -> 2)')
  {
    const c = build({ passives: ['conductor'] })
    const src = mob(c, 'crawler', 60, 50); const t = mob(c, 'crawler', 63, 50)
    c._applyStatus(src, 'shock', 1); c._applyStatus(t, 'burn', 1, { noReact: true })
    c.vfx = []
    c._dischargeShock(src)
    assert(!t.statuses.burn && !t.statuses.shock && c.vfx.some((v) => v.type === 'reaction' && v.reaction === 'overload'), 'conductor: a discharge onto a burning enemy triggers 超載')
    const c0 = build({})
    const s0 = mob(c0, 'crawler', 60, 50); const t0 = mob(c0, 'crawler', 63, 50)
    c0._applyStatus(s0, 'shock', 1); c0._applyStatus(t0, 'burn', 1, { noReact: true })
    c0._dischargeShock(s0)
    assert(t0.statuses.burn && !c0.vfx.some((v) => v.type === 'reaction'), 'no conductor: discharge triggers no reaction')
  }

  // brand
  const br = build({ passives: ['brand'] }); const bm = mob(br, 'crawler', 60, 50); const bn = mob(br, 'crawler', 70, 50)
  br._applyStatus(bm, 'mark')
  assert(bm.markTimer === 10, 'brand: mark lasts 10 s')
  bm.hp = 1; br._damageMob(bm, 5)
  assert(!bm.alive && bn.markTimer > 0, 'brand: the mark moves to the nearest enemy on death')
  const br0 = build({}); const bm0 = mob(br0, 'crawler', 60, 50); const bn0 = mob(br0, 'crawler', 70, 50)
  br0._applyStatus(bm0, 'mark'); bm0.hp = 1; br0._damageMob(bm0, 5)
  assert(bm0.markTimer === 6 || !bm0.alive, 'no brand: mark 6 s') // markTimer is 6 right after applying
  assert(bn0.markTimer === 0, 'no brand: no transfer')

  // chain_master / focus: data only (phase D)
  const cm = statsOf({ passives: ['chain_master', 'focus'] }); const cm0 = statsOf({})
  assert(cm.chainMaxStacks === 6 && cm0.chainMaxStacks === 4 && near(cm.chargeTimeMult, 0.6, 0.001) && cm0.chargeTimeMult === 1, 'chain_master / focus: phase D hooks expose 6 chain stacks / x0.6 charge time')
  const eq = hub(); eq.unlockedPassives.chain_master = true; eq.unlockedPassives.focus = true
  assert(eq.equipPassive(0, 'chain_master') && eq.equipPassive(1, 'focus'), 'chain_master / focus can be equipped')

  // perfectionist
  const pf = build({ passives: ['perfectionist'] })
  pf.cooldowns['2'] = 10
  run(pf, 1)
  assert(near(pf.cooldowns['2'], 9, 0.01), 'no timer: cooldown ticks at 1x')
  pf._perfectTimer = 3; pf.cooldowns['2'] = 10; pf.hero.hp = 1e9
  run(pf, 1)
  assert(near(pf.cooldowns['2'], 8, 0.01) && near(pf._perfectTimer, 2, 0.02), 'perfectionist: cooldowns tick at 2x while the timer runs')
  const pf2 = build({ passives: ['perfectionist'] })
  pf2.telegraphs.push({ id: 'tt1', shape: 'circle', x: pf2.hero.x, y: pf2.hero.y, radius: 12, elapsed: 0, duration: 1, color: '#f00', ownerId: null, _dmg: 1, _kind: 'slam' })
  pf2.dash()
  assert(pf2.statsTotals.perfectDodges === 1 && near(pf2._perfectTimer, 3, 0.001), 'perfectionist: a perfect dodge starts the 3 s timer')
  const pf3 = build({ passives: ['perfectionist'] }); mob(pf3, 'crawler', pf3.hero.x + 5, pf3.hero.y)
  pf3.hero.parryTimer = 0.6; pf3._parryState = { slotKey: '1', success: false, mult: 1, cdFactor: 1, dur: 0.6, color: '#fff' }
  pf3._tryParry(null)
  assert(near(pf3._perfectTimer, 3, 0.001), 'perfectionist: a parry success starts the 3 s timer')
  const pf4 = build({}); pf4.hero.parryTimer = 0.6; pf4._parryState = { slotKey: '1', success: false, mult: 1, cdFactor: 1, dur: 0.6, color: '#fff' }; mob(pf4, 'crawler', pf4.hero.x + 5, pf4.hero.y); pf4._tryParry(null)
  assert(pf4._perfectTimer === 0, 'no perfectionist: no timer')

  // executioner
  const ex = build({ passives: ['executioner'] }); const ex0 = build({})
  const xm = mob(ex, 'crawler', 60, 50); const xm0 = mob(ex0, 'crawler', 60, 50)
  xm.hp = xm.maxHp * 0.1; xm0.hp = xm0.maxHp * 0.1
  const dLow = dmgOf(ex, xm, 1); const dLow0 = dmgOf(ex0, xm0, 1)
  assert(near(dLow / dLow0, ex._computeStats().critMult, 0.04), `executioner: a target under 20% HP always crits (x${(dLow / dLow0).toFixed(2)} ~ critMult)`)
  xm.hp = xm.maxHp * 0.5; xm0.hp = xm0.maxHp * 0.5
  assert(near(dmgOf(ex, xm, 1) / dmgOf(ex0, xm0, 1), 1, 0.05), 'executioner: no bonus above 20% HP')

  // undying
  const ud = build({ passives: ['undying'] })
  ud.hero.shield = 0; ud.hero.hp = 50; ud.hero.iFrames = 0
  ud._damageHero(1e6)
  assert(ud.hero.hp === 1 && !ud.hero.isDead && ud.hero.iFrames >= 1 && ud._undyingCd === 60, 'undying: lethal hit leaves 1 HP + 1 s invulnerability + 60 s cooldown')
  ud.hero.iFrames = 0; ud._damageHero(1e6)
  assert(ud.hero.isDead, 'undying: second lethal hit within the cooldown kills')
  assert(near(ud.getHudSnapshot().hero.undyingCd, 60, 0.01), 'HUD hero.undyingCd')
  const ud2 = build({ passives: ['undying'] })
  ud2.hero.shield = 0; ud2.hero.hp = 50; ud2.hero.iFrames = 0; ud2._damageHero(1e6); ud2.hero.iFrames = 0
  const realHit = ud2._damageHero; ud2._damageHero = () => {}; run(ud2, 61); ud2._damageHero = realHit; ud2.hero.isDead = false; ud2.hero.hp = 50; ud2.hero.iFrames = 0; ud2.mobs = []
  ud2._damageHero(1e6)
  assert(ud2.hero.hp === 1 && !ud2.hero.isDead, 'undying: ready again after 60 s')
  const ud0 = build({}); ud0.hero.shield = 0; ud0.hero.hp = 50; ud0.hero.iFrames = 0; ud0._damageHero(1e6)
  assert(ud0.hero.isDead, 'no undying: dies')

  // shield_convert
  const sc = build({ passives: ['shield_convert'] })
  sc.hero.shield = 1e6; sc.resonance = 0; sc.hero.iFrames = 0
  sc._damageHero(100)
  const absorbed = 1e6 - sc.hero.shield
  assert(absorbed > 0 && near(sc.resonance, (absorbed / sc.hero.maxHp) * 100 * 0.5, 0.02), `shield_convert: ${absorbed} absorbed -> ${sc.resonance.toFixed(2)} resonance (0.5 per 1% max HP)`)
  const sc0 = build({}); sc0.hero.shield = 1e6; sc0.resonance = 0; sc0.hero.iFrames = 0; sc0._damageHero(100)
  assert(sc0.resonance === 0, 'no shield_convert: no resonance from absorbing')

  // rejuvenate
  const rj = build({ passives: ['rejuvenate'] }); const rm = mob(rj, 'crawler', 60, 50)
  rj.hero.hp = rj.hero.maxHp * 0.5
  const hp0 = rj.hero.hp
  rj._applyStatus(rm, 'burn', 1, { noReact: true }); rj._applyStatus(rm, 'chill', 1) // 融解
  assert(near(rj.hero.hp - hp0, Math.round(rj.hero.maxHp * 0.02), 0.05) && rj.vfx.some((v) => v.reaction === 'melt'), 'rejuvenate: a reaction heals 2% max HP')
  const rj0 = build({}); const rm0 = mob(rj0, 'crawler', 60, 50); rj0.hero.hp = rj0.hero.maxHp * 0.5; const h0 = rj0.hero.hp
  rj0._applyStatus(rm0, 'burn', 1, { noReact: true }); rj0._applyStatus(rm0, 'chill', 1)
  assert(rj0.hero.hp === h0, 'no rejuvenate: no heal')

  // commander
  const cd = build({ passives: ['commander'], loadout: ['summon', 'blade_orbit', 'nova', 'shield', 'heal'] }); const cd0 = build({ loadout: ['summon', 'blade_orbit', 'nova', 'shield', 'heal'] })
  assert(near(cd._computeStats().skillDmgMult, 0.9, 0.001) && cd._computeStats().summonCapBonus === 1 && cd0._computeStats().summonCapBonus === 0, 'commander: summons +1, skill damage x0.9')
  cd.castSkill('1'); cd0.castSkill('1'); cd.castSkill('2'); cd0.castSkill('2')
  assert(cd.sentinels.length === cd0.sentinels.length + 1 && cd.orbitBlades.length === cd0.orbitBlades.length + 1, 'commander: +1 sentinel and +1 blade')
  const sk = mob(cd, 'crawler', 60, 50); const sk0 = mob(cd0, 'crawler', 60, 50)
  assert(near(dmgOf(cd, sk, 1, { isSkill: true }) / dmgOf(cd0, sk0, 1, { isSkill: true }), 0.9, 0.03), 'commander: skill hits deal 10% less')

  // automation / scavenger are inactive in manual play
  const am = build({ passives: ['automation', 'scavenger'], auto: false })
  assert(am._computeStats().afkDmgMult === 1 && !am._passiveOn('automation') && !am._passiveOn('scavenger'), 'afkOnly passives inactive while auto-battle is off')
  const aa = build({ passives: ['automation', 'scavenger'], auto: true })
  assert(near(aa._computeStats().afkDmgMult, C.PASSIVE_TUNING.automationDmg, 0.001) && aa._passiveOn('scavenger'), 'afkOnly passives active while auto-battle runs')
  const sm = mob(am, 'crawler', 60, 50); const sa = mob(aa, 'crawler', 60, 50)
  assert(near(dmgOf(aa, sa, 1) / dmgOf(am, sm, 1), C.PASSIVE_TUNING.automationDmg, 0.03), 'automation: +8% damage only under auto-battle')
  for (const [eng, label, want] of [[aa, 'auto', 1.8 * C.PASSIVE_TUNING.automationWaveDelay], [am, 'manual', 1.8]]) {
    eng.mobs = []; eng.waveState = 'combat'; eng._updateWaveFlow(0.01)
    assert(eng.waveState === 'transition' && near(eng._waveTimer, want, 0.001), `automation: wave pause ${label} = ${want.toFixed(2)} s`)
  }
  assert(am._computeStats().cp === aa._computeStats().cp, 'CP ignores the AFK damage bonus (idle.js models it)')
  aa.returnToHub(); aa.auto = true
  assert(aa._computeStats().afkDmgMult === 1, 'hub: afkOnly passives off')
  // zone boss / tower never run auto-battle
  const mats = (e, n = 2500) => {
    for (let i = 0; i < n; i++) {
      const k = e._spawnMob('crawler', 60, 50, { scaleMode: 'explore' })
      e.mobs.push(k); e._handleMobDeath(k)
      if (i % 100 === 0) { e.lootDrops = []; e.mobs = []; e.floatingTexts = []; e.vfx = []; e.telegraphs = []; e.lootFeed = [] }
    }
    return Object.values(e.materials).reduce((s, v) => s + v, 0)
  }
  const mBase = mats(build({}))
  const mManual = mats(build({ passives: ['scavenger'], auto: false }))
  const mAuto = mats(build({ passives: ['scavenger'], auto: true }))
  assert(near(mManual / mBase, 1, 0.07) && near(mAuto / mBase, 1.15, 0.07), `scavenger: +15% materials only under auto-battle (manual x${(mManual / mBase).toFixed(3)}, auto x${(mAuto / mBase).toFixed(3)})`)
}

// ---------------------------------------------------------------- idle.js honours the AFK passives
{
  const z = C.EXPLORE_ZONES[1]
  const eff = I.afkPassiveEffects(['automation', 'scavenger', 'power_saving'])
  assert(eff.killMult === 1.12 && eff.matMult === 1.15 && eff.capSeconds === 16 * 3600, 'afkPassiveEffects: +12% kills, +15% materials, 16 h cap')
  const none = I.afkPassiveEffects([null, null, null])
  assert(none.killMult === 1 && none.matMult === 1 && none.capSeconds === 12 * 3600, 'afkPassiveEffects: defaults')
  const r0 = I.estimateFarmRate({ cp: z.recCp, zone: z }); const r1 = I.estimateFarmRate({ cp: z.recCp, zone: z, killMult: 1.12, matMult: 1.15 })
  assert(near(r1.kills / r0.kills, 1.12, 0.001) && near(r1.gold / r0.gold, 1.12, 0.001) && near(r1.exp / r0.exp, 1.12, 0.001), 'idle: automation scales kills / gold / exp by 1.12')
  assert(near(r1.materials[z.commonMaterial] / r0.materials[z.commonMaterial], 1.12 * 1.15, 0.001), 'idle: scavenger scales materials by 1.15 on top')
  assert(I.effectiveOfflineSeconds(20 * 3600) === I.effectiveOfflineSeconds(12 * 3600) && I.effectiveOfflineSeconds(20 * 3600, { capSeconds: 16 * 3600 }) > I.effectiveOfflineSeconds(12 * 3600), 'effectiveOfflineSeconds honours capSeconds')

  const reward = (passives, secs) => {
    const e = build({ passives, level: 10 })
    e.returnToHub(); e.auto = true
    e._rng = createRng(7)
    return e._computeIdleReward(z.id, secs, 'offline', true)
  }
  const b0 = reward([], 3600); const b1 = reward(['automation'], 3600)
  assert(near(b1.kills / b0.kills, 1.12, 0.02), `engine offline reward: automation x${(b1.kills / b0.kills).toFixed(3)} kills (same RNG seed)`)
  const m0 = reward([], 3600); const m1 = reward(['scavenger'], 3600)
  const total = (b) => Object.values(b.materials).reduce((s, v) => s + v, 0)
  assert(near(total(m1) / total(m0), 1.15, 0.05), `engine offline reward: scavenger x${(total(m1) / total(m0)).toFixed(3)} materials`)
  assert(reward([], 20 * 3600).seconds === 12 * 3600 && reward(['power_saving'], 20 * 3600).seconds === 16 * 3600, 'power_saving: offline cap 12 h -> 16 h')
  assert(reward(['power_saving'], 14 * 3600).seconds === 14 * 3600 && reward([], 14 * 3600).seconds === 12 * 3600, 'power_saving: a 14 h absence pays 14 h')
}

// ---------------------------------------------------------------- core talents
{
  const base = statsOf({}); const g = statsOf({ core: 'glass_cannon' })
  assert(near(g.atk / base.atk, 1.35, 0.01) && near(g.maxHp / base.maxHp, 0.7, 0.01), 'glass_cannon: damage +35%, max HP -30%')
  const lw = statsOf({ core: 'lone_wolf', loadout: ['slash', 'nova', 'shield', 'heal', 'whirl'] })
  assert(near(lw.atk / base.atk, 1.25, 0.01) && lw.maxHp === base.maxHp, 'lone_wolf: damage +25%')

  // elemental_affinity
  const af = build({ core: 'elemental_affinity' }); const am = mob(af, 'crawler', 60, 50); const am2 = mob(af, 'crawler', 60, 70); const am3 = mob(af, 'crawler', 60, 90)
  af._applyStatus(am, 'burn', 1); af._applyStatus(am2, 'shock', 1); af._applyStatus(am3, 'chill', 1); af._applyStatus(am3, 'mark', 1)
  assert(am.statuses.burn.stacks === 2 && am2.statuses.shock.stacks === 2 && am3.statuses.chill.stacks === 2 && am3.markTimer === 6, 'elemental_affinity: +1 stack per burn / shock / chill application (mark unchanged)')
  const f0 = build({}); const fm0 = mob(f0, 'crawler', 60, 50); const fm = mob(af, 'crawler', 60, 60)
  assert(near(dmgOf(af, fm, 1, { isBasic: true }) / dmgOf(f0, fm0, 1, { isBasic: true }), 0.85, 0.03), 'elemental_affinity: statusless hits deal 15% less')
  assert(near(dmgOf(af, fm, 1, { isSkill: true, applyMark: true }) / dmgOf(f0, fm0, 1, { isSkill: true, applyMark: true }), 1, 0.03), 'elemental_affinity: hits that apply a status are unchanged')
  assert(near(dmgOf(af, fm, 1, { isSkill: true, statuses: { burn: 1 } }) / dmgOf(f0, fm0, 1, { isSkill: true, statuses: { burn: 1 } }), 1, 0.03), 'elemental_affinity: burn-applying hits are unchanged')

  // night_watch
  const nw = build({ core: 'night_watch' }); const nw0 = build({})
  const ns = nw._computeStats(); const n0 = nw0._computeStats()
  assert(ns.critChance === 0 && n0.critChance > 0 && near(ns.staggerMult / n0.staggerMult, 1.8, 0.001), 'night_watch: crit chance 0, stagger x1.8')
  const nm = mob(nw, 'crawler', 60, 50); const nm0 = mob(nw0, 'crawler', 60, 50)
  const dn = withRandom(0, () => { nw.combo = 0; return nw._damageMob(nm, 1, { guaranteedCrit: true }) })
  const dn0 = withRandom(0, () => { nw0.combo = 0; return nw0._damageMob(nm0, 1, { guaranteedCrit: true }) })
  assert(near(dn0 / dn, n0.critMult, 0.03), 'night_watch: never crits, not even guaranteed crits (x' + (dn0 / dn).toFixed(2) + ')')
  { // 處刑 is the one crit night_watch keeps; downed targets also take +10%
    const sm = mob(nw, 'crawler', 70, 50); const sm0 = mob(nw0, 'crawler', 70, 50)
    sm.stunTimer = 2; sm0.stunTimer = 2
    const dd = withRandom(0.999, () => { nw.combo = 0; return nw._damageMob(sm, 1, {}) })
    const dd0 = withRandom(0.999, () => { nw0.combo = 0; return nw0._damageMob(sm0, 1, {}) })
    assert(near(dd / dd0, 1.1, 0.04), 'night_watch: downed targets still crit (處刑) and take +10% (x' + (dd / dd0).toFixed(2) + ' vs the same hit without the talent)')
  }
  const BA = C.MOB_ATTACKS.boss
  const bw = mob(nw, 'boss', 80, 50); bw.stagger = 1; bw.maxStagger = 100; nw._applyStaggerDamage(bw, 50)
  const bw0 = mob(nw0, 'boss', 80, 50); bw0.stagger = 1; bw0.maxStagger = 100; nw0._applyStaggerDamage(bw0, 50)
  assert(near(bw.brokenTimer, BA.brokenDuration * 1.5, 0.001) && near(bw0.brokenTimer, BA.brokenDuration, 0.001) && near(nw.getHudSnapshot().bossMob.brokenDuration, BA.brokenDuration * 1.5, 0.001), `night_watch: boss down time x1.5 (${bw.brokenTimer}s)`)
  const sw = mob(nw, 'crawler', 60, 60); sw.stagger = 1; sw.maxStagger = 100; nw._applyStaggerDamage(sw, 50)
  assert(near(sw.stunTimer, 2.1 * 1.5, 0.001), 'night_watch: normal enemies stay down x1.5 too')

  // resonance_core
  const rc = build({ core: 'resonance_core' }); const rc0 = build({})
  assert(rc.getHudSnapshot().ultCost === 50 && rc.getHudSnapshot().hero.ultCost === 50 && rc0.getHudSnapshot().ultCost === 100, 'HUD ultCost 50 (resonance_core) / 100')
  mob(rc, 'crawler', 60, 50); mob(rc0, 'crawler', 60, 50)
  rc.resonance = 40; rc0.resonance = 60
  assert(rc.castUltimate() === false && rc0.castUltimate() === false, 'ult refused below its cost')
  rc.resonance = 120 > 100 ? 100 : 100; rc.cooldowns.ult = 0
  rc.resonance = 60
  assert(rc.castUltimate() === true && near(rc.resonance, 10, 0.001) && rc._ultStrikes.length === 7 && rc._ultStrikes.every((s) => s.power === C.CORE_TUNING.resonanceCorePower), 'resonance_core: 50 resonance casts a reduced-power ult, leftover kept')
  rc.cooldowns.ult = 0; rc.resonance = 100
  assert(rc.castUltimate() === true && near(rc.resonance, 50, 0.001), '100 resonance = two casts')
  rc0.resonance = 100
  assert(rc0.castUltimate() === true && rc0.resonance === 0 && rc0._ultStrikes.every((s) => s.power === 1), 'without the talent: 100 resonance, full power')
  // strike damage
  const um = mob(rc, 'crawler', 60, 70); const um0 = mob(rc0, 'crawler', 60, 70)
  rc._ultStrikes = [{ delay: 0, x: 60, y: 70, power: C.CORE_TUNING.resonanceCorePower }]; rc0._ultStrikes = [{ delay: 0, x: 60, y: 70, power: 1 }]
  um.hp = um.maxHp = 1e9; um0.hp = um0.maxHp = 1e9
  withRandom(0.999, () => { rc.combo = 0; rc._updateUltStrikes(0.01); rc0.combo = 0; rc0._updateUltStrikes(0.01) })
  assert(near((um.maxHp - um.hp) / (um0.maxHp - um0.hp), C.CORE_TUNING.resonanceCorePower, 0.06), 'resonance_core strike deals its reduced-power damage')
  // auto-battle casts it at 50
  const ra = build({ core: 'resonance_core', auto: true }); ra._autoActive = () => true; ra._damageHero = () => {}
  mob(ra, 'crawler', ra.hero.x + 6, ra.hero.y); ra.resonance = 55
  run(ra, 0.6)
  assert(ra.cooldowns.ult > 0 && ra.resonance < 30, 'auto-battle casts the ult at 55 resonance (core talent threshold 50)')
}

// ---------------------------------------------------------------- presets
{
  const e = hub(); unlockEverything(e); e.level = 10; e.gold = 1e6; e.skillPoints = 50
  const [p1, p2] = e.presets
  assert(e.activePresetId === p1.id, 'p1 active')
  e.equipSkill(0, 'whirl'); e.equipPassive(0, 'brand'); e.equipCoreTalent('glass_cannon')
  e.unlockSkillRune('slash', 'tri_wave') // spends and equips the rune
  assert(p1.loadout[0] === 'whirl' && p1.passives[0] === 'brand' && p1.coreTalent === 'glass_cannon' && p1.skillRunes.slash === 'tri_wave', 'editing loadout / passives / core talent / runes edits the active preset')
  assert(p2.loadout[0] === 'slash' && p2.passives[0] === null && p2.coreTalent === null && p2.skillRunes.slash === 'default', 'the other preset is untouched')
  e.notifications = []
  assert(e.selectPreset('nope') === false && e.notifications[0].text, 'selectPreset(unknown) -> false + notification')
  assert(e.selectPreset(p2.id) === true && e.activePresetId === p2.id && e.loadout[0] === 'slash' && e.passives[0] === null && e.coreTalent === null && e.skillRunes.slash === 'default', 'selectPreset loads loadout / runes / passives / core talent')
  assert(e.hero.maxHp === e._computeStats().maxHp, 'max HP refreshed after switching the core talent')
  assert(e.selectPreset(p1.id) && e.loadout[0] === 'whirl' && e.passives[0] === 'brand' && e.coreTalent === 'glass_cannon' && e.skillRunes.slash === 'tri_wave', 'and back')
  assert(e.selectPreset(p1.id) === true, 'selecting the active preset is a no-op (true)')

  // rename
  assert(e.renamePreset(p2.id, '  深淵討伐  ') && p2.name === '深淵討伐', 'renamePreset trims')
  assert(e.renamePreset(p2.id, '一二三四五六七八九十') && p2.name === '一二三四五六七八', 'names are cut to 8 characters')
  e.notifications = []
  assert(e.renamePreset(p2.id, '   ') === false && p2.name === '一二三四五六七八' && e.notifications[0].text, 'empty name refused')
  assert(e.renamePreset('nope', 'x') === false, 'rename unknown id -> false')

  // auto-apply marks
  assert(e.setPresetAutoApply(p2.id, 'explore') && p2.autoApply === 'explore' && p1.autoApply === null, 'a mark lives on one preset only (explore moved to p2)')
  assert(p2.autoApply === 'explore' && e.presets.filter((p) => p.autoApply === 'explore').length === 1, 'only one explore mark')
  assert(e.setPresetAutoApply(p1.id, 'combat') && p1.autoApply === 'combat' && p2.autoApply === 'explore', 'combat mark -> p1')
  assert(e.setPresetAutoApply(p2.id, 'combat') && p2.autoApply === 'combat' && p1.autoApply === null, 'combat mark moves to p2 (explore mark of p2 replaced)')
  assert(e.setPresetAutoApply(p2.id, null) && p2.autoApply === null, 'null clears the mark')
  assert(e.setPresetAutoApply(p2.id, 'junk') && p2.autoApply === null, 'invalid mode clears')

  // create / delete / limits
  e.notifications = []
  assert(e.createPreset('配置 3') === true && e.presets.length === 3 && e.activePresetId === e.presets[2].id && e.presets[2].name === '配置 3', 'createPreset: copy, becomes active')
  const p3 = e.presets[2]
  assert(p3.loadout.join() === p1.loadout.join() && p3.coreTalent === 'glass_cannon' && p3.autoApply === null && p3.id !== p1.id && p3.id !== p2.id, 'new preset copies the active config, no mark, unique id')
  assert(e.createPreset('x') === false && e.presets.length === 3 && e.notifications[0].text.includes('3'), 'max 3 presets (false + notification)')
  assert(e.deletePreset(p3.id) === true && e.presets.length === 2 && e.activePresetId === e.presets[0].id, 'deleting the active preset activates the first one')
  assert(e.createPreset('') === true && e.presets[2].name === '配置 3' && e.presets[2].id === p3.id, 'blank name -> default; ids are reused')
  e.deletePreset(e.presets[2].id)
  assert(e.deletePreset(p2.id) === true && e.presets.length === 1, 'delete down to one')
  e.notifications = []
  assert(e.deletePreset(e.presets[0].id) === false && e.presets.length === 1 && e.notifications[0].text, 'the last preset cannot be deleted')
  assert(e.deletePreset('nope') === false, 'delete unknown -> false')
}
{
  // combat rule: select / create / delete refused; rename + marks allowed
  const e = build({ level: 10 })
  e.createPreset('tmp') // refused in combat -> false
  const ids = e.presets.map((p) => p.id)
  e.notifications = []
  assert(e.createPreset('x') === false && e.presets.length === 2 && e.notifications[0].text.includes('戰鬥'), 'createPreset refused during combat')
  e.notifications = []
  assert(e.selectPreset(ids[1]) === false && e.activePresetId === ids[0] && e.notifications[0].text.includes('戰鬥'), 'selectPreset refused during combat')
  assert(e.deletePreset(ids[1]) === false && e.presets.length === 2, 'deletePreset refused during combat')
  assert(e.renamePreset(ids[1], '改名') && e.presets[1].name === '改名', 'rename allowed during combat')
  assert(e.setPresetAutoApply(ids[1], 'explore') && e.presets[1].autoApply === 'explore' && e.presets[0].autoApply === null, 'auto-apply marks allowed during combat')
}

// ---------------------------------------------------------------- auto-apply on entering zones
{
  const e = hub(); unlockEverything(e); e.level = 12
  e.zoneProgress.frontier_azure.unlocked = true
  const [pa, pb] = e.presets // pa = 掛機/explore, pb = 討伐/combat
  // pa: AFK build; pb: boss build
  e.equipPassive(0, 'automation'); e.equipPassive(1, 'scavenger')
  e.selectPreset(pb.id)
  e.equipSkill(0, 'meteor'); e.equipSkill(1, 'arc_chain'); e.equipPassive(0, 'perfectionist'); e.equipCoreTalent('night_watch')
  e.selectPreset(pa.id)
  assert(e.loadout.join() === 'slash,nova,shield,heal,summon' && e.passives.join() === 'automation,scavenger,' && e.coreTalent === null, 'setup: two different presets')
  const zb = C.EXPLORE_ZONES[0]
  e.materials = { ...zb.bossSigilCost }
  assert(e.enterZoneBoss(zb.id) === true, 'enter zone boss')
  assert(e.activePresetId === pb.id && e.loadout.join() === 'meteor,arc_chain,shield,heal,summon' && e.passives[0] === 'perfectionist' && e.coreTalent === 'night_watch', 'entering a zone boss switches to the 討伐 preset')
  assert(e.hero.maxHp === e._computeStats().maxHp && e.cooldowns['1'] === 0, 'loadout applied before the fight starts')
  e.returnToHub()
  assert(e.activePresetId === pb.id, 'returning to the hub keeps the preset')
  assert(e.enterExplore(zb.id) === true && e.activePresetId === pa.id && e.loadout.join() === 'slash,nova,shield,heal,summon' && e.passives.join() === 'automation,scavenger,' && e.coreTalent === null, 'entering an explore zone switches to the 掛機 preset')
  e.returnToHub()
  assert(e.enterTower(1) === true && e.activePresetId === pb.id && e.loadout[0] === 'meteor', 'entering the tower switches to the 討伐 preset')
  // climbing within a run keeps the loadout
  e.highestTowerFloor = 1
  e.climbNextTowerFloor()
  assert(e.activePresetId === pb.id, 'climbing a floor keeps the loadout')
  e.returnToHub(); e.enterExplore(zb.id); e.returnToHub()
  e.gold = 1e5
  const trial = C.TRIAL_MODES[0]
  assert(e.enterTrial(trial.id) === true && e.activePresetId === pb.id, 'entering a trial switches to the 討伐 preset')
  // no mark -> nothing switches
  e.returnToHub(); e.setPresetAutoApply(pa.id, null); e.selectPreset(pb.id)
  e.enterExplore(zb.id)
  assert(e.activePresetId === pb.id && e.loadout[0] === 'meteor', 'no explore-marked preset: the active one stays')
  // marks swapped
  e.returnToHub(); e.setPresetAutoApply(pa.id, 'combat'); e.setPresetAutoApply(pb.id, 'explore')
  e.enterExplore(zb.id)
  assert(e.activePresetId === pb.id, 'explore mark on pb: stays pb')
  e.returnToHub(); e.enterTower(1)
  assert(e.activePresetId === pa.id, 'combat mark on pa: tower switches to pa')
}

// ---------------------------------------------------------------- save round trip
{
  const e = hub(); unlockEverything(e); e.level = 10; e.gold = 1e6; e.skillPoints = 30
  e.equipPassive(0, 'brand'); e.equipPassive(2, 'automation'); e.equipCoreTalent('glass_cannon'); e.equipSkill(0, 'whirl')
  e.createPreset('第三組'); e.equipPassive(1, 'ember'); e.setPresetAutoApply(e.presets[2].id, 'combat')
  const snap = () => JSON.stringify({ p: e.presets, a: e.activePresetId, ps: e.passives, c: e.coreTalent, up: e.unlockedPassives, uc: e.unlockedCoreTalents, l: e.loadout })
  const before = snap()
  e._saveState()
  const raw = JSON.parse(store.get('void_chronicle_save_v5'))
  assert(raw.version === 5 && raw.presets.length === 3 && raw.passives.length === 3 && raw.coreTalent === 'glass_cannon' && raw.unlockedPassives.brand && raw.unlockedCoreTalents.lone_wolf && raw.activePresetId === e.activePresetId, 'save v5 carries passives / core / presets')
  const e2 = new GameEngine()
  assert(JSON.stringify({ p: e2.presets, a: e2.activePresetId, ps: e2.passives, c: e2.coreTalent, up: e2.unlockedPassives, uc: e2.unlockedCoreTalents, l: e2.loadout }) === before, 'everything round-trips')
  assert(e2.presets[2].autoApply === 'combat' && e2.presets[2].name === '第三組', 'marks + names round-trip')
  // corrupted data
  const bad = JSON.parse(store.get('void_chronicle_save_v5'))
  bad.passives = ['nope', 'brand', 'brand']; bad.coreTalent = 'nope'
  bad.presets = [{ id: 'x', name: 5, autoApply: 'explore', loadout: ['slash'], passives: ['zzz', 'brand', 'brand'], coreTalent: 'glass_cannon' }, { id: 'x', name: 'dup', autoApply: 'explore' }, null, 7, {}, {}]
  bad.activePresetId = 'missing'
  store.set('void_chronicle_save_v5', JSON.stringify(bad))
  const e3 = new GameEngine()
  assert(e3.passives.join() === ',brand,' && e3.coreTalent === null, 'invalid / duplicate passives are cleaned')
  assert(e3.presets.length === 3 && new Set(e3.presets.map((p) => p.id)).size === 3 && e3.presets.filter((p) => p.autoApply === 'explore').length === 1 && e3.presets.every((p) => p.loadout.length === 5 && p.passives.length === 3 && p.name), 'invalid presets are repaired (3 max, unique ids, one mark)')
  assert(e3.presets.some((p) => p.id === e3.activePresetId), 'missing active id falls back')
  assert(e3.presets[0].passives.join() === ',brand,' && e3.presets[1].coreTalent === null && e3.presets[0].loadout.join() === e3.loadout.join(), 'preset repair: duplicates dropped, bad loadout -> current')
  e3.getHudSnapshot()
  // legit data with an unlocked check: locked skills in a preset loadout are rejected
  const e4 = hub(); e4.unlockedPassives.brand = true; e4._saveState()
  const raw4 = JSON.parse(store.get('void_chronicle_save_v5')); raw4.presets[1].loadout = ['whirl', 'nova', 'shield', 'heal', 'summon']; raw4.presets[1].passives = ['ember', 'brand', null]
  store.set('void_chronicle_save_v5', JSON.stringify(raw4))
  const e5 = new GameEngine()
  assert(e5.presets[1].loadout.join() === 'slash,nova,shield,heal,summon' && e5.presets[1].passives.join() === ',brand,', 'locked skills / passives in a preset are rejected on load')
  // reset
  e5.resetSave()
  assert(e5.presets.length === 2 && e5.passives.every((p) => !p) && Object.keys(e5.unlockedPassives).length === 0 && e5.coreTalent === null, 'resetSave restores the defaults')
}

// ---------------------------------------------------------------- migration
{
  // wave-1 v5 save without any wave-2 fields
  store.clear()
  const w1 = new GameEngine()
  w1.gold = 4321; w1.skillPoints = 7; w1.level = 9
  w1.unlockedSkills.whirl = true; w1.unlockedSkills.meteor = true
  w1.loadout = ['whirl', 'nova', 'shield', 'meteor', 'summon']
  w1.unlockedRunes.slash.push('tri_wave'); w1.skillRunes.slash = 'tri_wave'
  w1._saveState()
  const raw = JSON.parse(store.get('void_chronicle_save_v5'))
  for (const k of ['presets', 'activePresetId', 'passives', 'unlockedPassives', 'unlockedCoreTalents', 'coreTalent']) delete raw[k]
  store.set('void_chronicle_save_v5', JSON.stringify(raw))
  const e = new GameEngine()
  assert(e.presets.length === 2 && e.presets[0].name === '掛機' && e.presets[0].autoApply === 'explore' && e.presets[1].name === '討伐' && e.presets[1].autoApply === 'combat', 'wave-1 v5 save: gets 掛機 + 討伐')
  assert(e.presets.every((p) => p.loadout.join() === 'whirl,nova,shield,meteor,summon' && p.skillRunes.slash === 'tri_wave' && p.skillRunes.meteor === 'default' && p.passives.every((x) => x === null) && p.coreTalent === null), 'both presets are built from the current config (loadout + runes)')
  assert(e.gold === 4321 && e.skillPoints === 7 && e.level === 9 && e.loadout.join() === 'whirl,nova,shield,meteor,summon' && e.unlockedSkills.meteor, 'nothing lost')
  assert(e.activePresetId === e.presets[0].id && e.getHudSnapshot().presets.length === 2, 'first preset active')

  // v4 save
  store.clear()
  const e0 = new GameEngine()
  const v4 = {
    version: 4, level: 14, gold: 7777, crystals: 55, cores: 3, skillPoints: 9, highestTowerFloor: 6, equipment: e0.equipment, inventory: [],
    skillLevels: { '1': 5, '2': 3, '3': 2, '4': 7, '5': 4 },
    skillRunes: { '1': 'tri_wave', '2': 'default', '3': 'chrono_haste', '4': 'default', '5': 'railgun' },
    unlockedRunes: { '1': ['default', 'tri_wave'], '2': ['default'], '3': ['default', 'chrono_haste'], '4': ['default', 'blood_fury'], '5': ['default', 'railgun'] },
    materials: { shard_obsidian: 30 }, zoneProgress: { frontier_obsidian: { unlocked: true, cleared: true, clears: 2 } },
  }
  store.clear(); store.set('void_chronicle_save_v4', JSON.stringify(v4))
  const m = SV.migrateV4toV5(JSON.parse(JSON.stringify(v4)))
  assert(m.presets.length === 2 && m.presets[0].autoApply === 'explore' && m.presets[1].autoApply === 'combat' && m.passives.length === 3 && m.coreTalent === null && m.presets[0].skillRunes.slash === 'tri_wave', 'migrateV4toV5 itself builds the presets')
  const e4 = new GameEngine()
  assert(e4.gold === 7777 && e4.skillPoints === 9 && e4.cores === 3 && e4.unlockedSkills.blood_fury, 'v4: SP / gold / cores / promoted unlocks kept')
  assert(e4.presets.length === 2 && e4.presets[0].loadout.join() === 'slash,nova,shield,heal,summon' && e4.presets[1].loadout.join() === 'slash,nova,shield,heal,summon' && e4.presets[0].skillRunes.slash === 'tri_wave' && e4.presets[0].skillRunes.shield === 'chrono_haste' && e4.presets[0].skillRunes.summon === 'railgun', 'v4: presets built from the migrated config')
  assert(e4.presets[0].name === '掛機' && e4.presets[1].name === '討伐' && e4.passives.every((p) => !p) && e4.coreTalent === null && e4.coreSlotOpen === true, 'v4: no passives; Lv.14 opens the core slot')
  e4._saveState()
  const e5 = new GameEngine()
  assert(e5.presets.length === 2 && e5.presets[0].skillRunes.shield === 'chrono_haste', 'v4 -> v5 save round-trips')
  // v3 chain
  store.clear(); store.set('void_chronicle_save_v3', JSON.stringify({ level: 12, gold: 500, skillPoints: 4, skillLevels: { '1': 3 }, unlockedRunes: { '5': ['default', 'blade_orbit'] } }))
  const e6 = new GameEngine()
  assert(e6.presets.length === 2 && e6.unlockedSkills.blade_orbit && e6.level === 12, 'v3 chain also gets presets')
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exitCode = failed ? 1 : 0
