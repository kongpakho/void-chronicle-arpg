// Skills v6 phase B wave 1: skill pool, loadout, 11 new/promoted skills, v4 -> v5 migration
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const SV = await import(base + 'save.js')

let failed = 0
const assert = (c, msg) => { if (!c) { failed++; console.error('FAIL:', msg) } else console.log('ok  -', msg) }
const near = (a, b, tol = 0.06) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9
const withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn() } finally { Math.random = o } }

function fresh(zone = 'frontier_obsidian') {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  e.enterExplore(zone)
  e.mobs = []; e.telegraphs = []; e.projectiles = []; e.vfx = []; e.floatingTexts = []
  return e
}
function mob(e, kind, x, y, opts = {}) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore', ...opts })
  m.hp = m.maxHp = 1e9
  e.mobs.push(m)
  return m
}
const run = (e, s, dt = 0.05) => { for (let t = 0; t < s - 1e-9; t += dt) e.update(dt) }
const unlockAll = (e) => { for (const s of C.SKILL_LIBRARY) e.unlockedSkills[s.id] = true }
const finite = (e) => Number.isFinite(e.hero.hp) && Number.isFinite(e.hero.x) && Number.isFinite(e.hero.y) && e.mobs.every((m) => Number.isFinite(m.hp) && Number.isFinite(m.x) && Number.isFinite(m.y))

// ---------------------------------------------------------------- B1 data
{
  const ids = ['slash', 'nova', 'shield', 'heal', 'summon', 'rift_pierce', 'whirl', 'meteor', 'arc_chain', 'thunder_field', 'parry', 'decoy', 'blade_orbit', 'gravity_well', 'sanctuary', 'blood_fury']
  assert(C.SKILL_LIBRARY.length === 16 && ids.every((id, i) => C.SKILL_LIBRARY[i].id === id && C.SKILL_MAP[id] === C.SKILL_LIBRARY[i]), 'SKILL_LIBRARY: 16 skills with the contract ids')
  assert(JSON.stringify(Object.keys(C.SKILL_TYPES)) === JSON.stringify(['slash', 'spell', 'guard', 'summon', 'support']), 'SKILL_TYPES keys')
  const fieldsOk = C.SKILL_LIBRARY.every((s) => s.name && s.icon && C.SKILL_TYPES[s.type] && s.color && s.cd > 0 && s.range > 0 && s.mult > 0 && s.desc && ['self', 'target', 'mouse'].includes(s.targeting) && Array.isArray(s.statuses) && s.unlock && s.unlock.label && s.unlockCost && 'sp' in s.unlockCost && 'gold' in s.unlockCost)
  assert(fieldsOk, 'every skill has the B1 fields')
  assert(C.SKILL_LIBRARY.filter((s) => s.legacyKey).map((s) => s.legacyKey + s.id).join() === '1slash,2nova,3shield,4heal,5summon', 'legacyKey 1..5')
  assert(C.SKILL_LIBRARY.filter((s) => s.unlock.kind === 'start').length === 5 && C.SKILL_LIBRARY.every((s) => s.unlock.kind !== 'start' || (s.unlockCost.sp === 0 && s.unlockCost.gold === 0)), '5 start skills are free')
  assert(C.SKILLS.length === 5 && C.SKILLS.every((s, i) => s.key === String(i + 1) && s.id), 'legacy SKILLS export kept')
  const ids2 = (id) => C.SKILL_RUNES[id].map((r) => r.id).join()
  assert(ids2('slash') === 'default,tri_wave' && ids2('shield') === 'default,flame_thorns,chrono_haste' && ids2('summon') === 'default,railgun' && ids2('meteor') === 'default' && Object.keys(C.SKILL_RUNES).length === 16, 'SKILL_RUNES keyed by skill id, promoted runes removed')
  const spec = { cd: { rift_pierce: 6, whirl: 9, meteor: 11, arc_chain: 5, thunder_field: 10, parry: 7, decoy: 12, blade_orbit: 13, gravity_well: 12, sanctuary: 14, blood_fury: 18 }, mult: { rift_pierce: 2.15, whirl: 0.37, meteor: 3.7, arc_chain: 0.6, decoy: 2.6, parry: 2.2 } }
  assert(Object.entries(spec.cd).every(([id, cd]) => C.SKILL_MAP[id].cd === cd) && Object.entries(spec.mult).every(([id, m]) => C.SKILL_MAP[id].mult === m), 'cooldowns / multipliers (§2 values, calibrated)')
  assert(['meteor', 'gravity_well'].every((id) => C.SKILL_MAP[id].targeting === 'mouse'), 'mouse-targeted skills')
}

// ---------------------------------------------------------------- B2 defaults + HUD
{
  const e = fresh()
  assert(JSON.stringify(e.loadout) === JSON.stringify(['slash', 'nova', 'shield', 'heal', 'summon']), 'default loadout')
  assert(Object.keys(e.unlockedSkills).sort().join() === 'heal,nova,shield,slash,summon', 'start skills unlocked only')
  assert(C.SKILL_LIBRARY.every((s) => e.skillLevels[s.id] === 1 && e.skillRunes[s.id] === 'default' && e.unlockedRunes[s.id].join() === 'default'), 'id-keyed levels / runes')
  const h = e.getHudSnapshot()
  assert(Array.isArray(h.loadout) && h.loadout.length === 5 && h.canEditLoadout === false, 'HUD: loadout, canEditLoadout false in combat wave')
  assert(['1', '2', '3', '4', '5', 'dash', 'ult'].every((k) => k in h.cooldowns), 'HUD cooldowns keep slot keys')
  assert(C.SKILL_LIBRARY.every((s) => h.skills[s.id] && 'unlocked' in h.skills[s.id] && 'level' in h.skills[s.id] && 'equippedSlot' in h.skills[s.id] && 'canUnlock' in h.skills[s.id] && 'lockReason' in h.skills[s.id] && 'rune' in h.skills[s.id]), 'HUD skills[id] fields')
  assert(h.skills.slash.equippedSlot === 0 && h.skills.summon.equippedSlot === 4 && h.skills.whirl.equippedSlot === -1 && h.skills.slash.lockReason === null && h.skills.whirl.lockReason.includes('Lv.8'), 'HUD equippedSlot / lockReason')
  assert(Object.keys(h.skillRunes).length === 16 && Object.keys(h.unlockedRunes).length === 16, 'HUD skillRunes / unlockedRunes keyed by id')
  e.returnToHub()
  assert(e.getHudSnapshot().canEditLoadout === true, 'HUD: canEditLoadout true in hub')
  JSON.stringify(e.getHudSnapshot())
}

// ---------------------------------------------------------------- unlocks
{
  const e = fresh()
  e.returnToHub()
  e.gold = 1e6; e.skillPoints = 20
  assert(!e.unlockSkill('arc_chain') && !e.unlockedSkills.arc_chain, 'arc_chain refused below Lv.4')
  assert(e.getSkillState('arc_chain').canUnlock === false && e.getSkillState('arc_chain').lockReason.includes('Lv.4'), 'lockReason names the condition')
  e.level = 4
  const sp0 = e.skillPoints, g0 = e.gold
  assert(e.getSkillState('arc_chain').canUnlock && e.unlockSkill('arc_chain') && e.unlockedSkills.arc_chain, 'arc_chain unlocks at Lv.4')
  assert(e.skillPoints === sp0 - 1 && e.gold === g0 - C.SKILL_MAP.arc_chain.unlockCost.gold, 'unlock spends 1 SP + gold')
  assert(!e.unlockSkill('arc_chain'), 'unlocking twice is a no-op (false)')
  assert(!e.unlockSkill('whirl'), 'whirl refused at Lv.4'); e.level = 8; assert(e.unlockSkill('whirl'), 'whirl unlocks at Lv.8')
  assert(!e.unlockSkill('rift_pierce') && !e.unlockSkill('parry'), 'zone 1 boss skills locked')
  e.zoneProgress.frontier_obsidian.cleared = true
  assert(e.unlockSkill('rift_pierce') && e.unlockSkill('parry'), 'zone 1 boss first clear unlocks 斷空突刺 / 反擊架式')
  assert(!e.unlockSkill('meteor') && !e.unlockSkill('gravity_well'), 'zone 2 skills locked')
  e.zoneProgress.frontier_azure.cleared = true
  assert(e.unlockSkill('meteor') && e.unlockSkill('gravity_well'), 'zone 2 boss clear unlocks 星隕術 / 重力井')
  e.zoneProgress.frontier_crimson.cleared = true
  assert(e.unlockSkill('decoy') && e.unlockSkill('thunder_field'), 'zone 3 boss clear unlocks 相位分身 / 雷暴場')
  assert(!e.unlockSkill('blood_fury')); e.zoneProgress.frontier_emerald.cleared = true
  assert(e.unlockSkill('blood_fury'), 'zone 4 boss clear unlocks 血怒超載')
  assert(!e.unlockSkill('blade_orbit') && !e.unlockSkill('sanctuary'), 'tower skills locked')
  e.highestTowerFloor = 10
  assert(e.unlockSkill('blade_orbit') && !e.unlockSkill('sanctuary'), 'tower floor 10 unlocks 星刃陣 only')
  e.highestTowerFloor = 20
  assert(e.unlockSkill('sanctuary'), 'tower floor 20 unlocks 星靈聖域')
  const g = fresh(); g.returnToHub(); g.level = 4; g.gold = 100; g.skillPoints = 5
  assert(!g.unlockSkill('arc_chain') && g.skillPoints === 5 && g.gold === 100, 'not enough gold: nothing spent')
  g.gold = 1e5; g.skillPoints = 0
  assert(!g.unlockSkill('arc_chain'), 'not enough SP')
}

// ---------------------------------------------------------------- equip / swap / cooldown follows the skill
{
  const e = fresh()
  unlockAll(e)
  assert(e.equipSkill(0, 'whirl') === false && e.loadout[0] === 'slash', 'equip refused during a combat wave')
  e.returnToHub()
  assert(e.equipSkill(0, 'whirl') && e.loadout.join() === 'whirl,nova,shield,heal,summon', 'equip in hub')
  assert(e.equipSkill(4, 'whirl') && e.loadout.join() === 'summon,nova,shield,heal,whirl', 'equipping an equipped skill swaps the two slots')
  assert(!e.equipSkill(0, 'nope') && !e.equipSkill(5, 'slash') && !e.equipSkill(-1, 'slash'), 'bad ids / slots refused')
  const locked = fresh(); locked.returnToHub()
  assert(!locked.equipSkill(0, 'whirl') && locked.loadout[0] === 'slash', 'locked skills cannot be equipped')
  assert(e.equipSkill(0, 'slash') && e.loadout.join() === 'slash,nova,shield,heal,whirl', 'swap back')

  // cooldown follows the skill (combat scene, between waves)
  const f = fresh(); unlockAll(f)
  mob(f, 'crawler', f.hero.x + 5, f.hero.y)
  f.castSkill('1')
  const cd1 = f.cooldowns['1']
  assert(cd1 > 3 && f.skillCooldowns.slash === cd1, 'slot cooldown mirrored in skillCooldowns[id]')
  f.waveState = 'cleared' // between waves: loadout editable
  assert(f.getHudSnapshot().canEditLoadout, 'canEditLoadout true when the wave is not in combat')
  assert(f.equipSkill(1, 'slash') && f.loadout[1] === 'slash' && f.loadout[0] === 'nova', 'swap during a cleared wave')
  assert(f.cooldowns['2'] === cd1 && f.cooldowns['1'] === 0, 'slash cooldown moved with the skill to slot 2')
  assert(f.equipSkill(0, 'whirl') && f.cooldowns['1'] === 0 && f.skillCooldowns.nova === 0, 'new skill gets its own (0) cooldown')
  f.waveState = 'combat'
  assert(f.castSkill('2') === false, 'cast blocked while slash is on cooldown in its new slot')
  f.cooldowns['2'] = 0
  assert(f.castSkill('2') === true && f.cooldowns['2'] > 3, 'cast works via the new slot')
}

// ---------------------------------------------------------------- level scaling
{
  const e = fresh()
  assert(near(e._skillLevelMult('slash'), 1) && (e.skillLevels.slash = 5, near(e._skillLevelMult('slash'), 1.32)) && (e.skillLevels.slash = 10, near(e._skillLevelMult('slash'), 1.72)), '+8% per level')
  e.skillLevels.slash = 4
  const m = mob(e, 'crawler', e.hero.x + 5, e.hero.y)
  e.castSkill('1'); const cd4 = e.cooldowns['1']
  const g = fresh(); g.skillLevels.slash = 5; mob(g, 'crawler', g.hero.x + 5, g.hero.y)
  g.castSkill('1')
  assert(near(g.cooldowns['1'] / cd4, 0.9, 0.02), 'Lv.5 cuts the cooldown by 10%')
  void m
  e.skillPoints = 5
  assert(e.upgradeSkill('slash') === true && e.skillLevels.slash === 5 && e.upgradeSkill('1') === true && e.skillLevels.slash === 6, 'upgradeSkill accepts ids and legacy keys')
  assert(!e.upgradeSkill('whirl'), 'cannot upgrade a locked skill')
  e.skillPoints = 5; e.unlockedRunes.slash.push('tri_wave')
  assert(e.setSkillRune('1', 'tri_wave') && e.skillRunes.slash === 'tri_wave' && e.setSkillRune('slash', 'default'), 'setSkillRune accepts ids and legacy keys')
  e.gold = 1e5; e.skillPoints = 5
  assert(e.unlockSkillRune('summon', 'railgun') && e.skillRunes.summon === 'railgun' && e.unlockedRunes.summon.includes('railgun'), 'unlockSkillRune by id')
  assert(!e.unlockSkillRune('slash', 'shadow_pierce'), 'promoted runes are gone')
}

// ---------------------------------------------------------------- every skill unlocks / equips / casts
{
  const hubE = fresh(); hubE.returnToHub(); unlockAll(hubE)
  let hubBlocked = 0
  for (const def of C.SKILL_LIBRARY) { hubE.equipSkill(0, def.id); if (hubE.castSkill('1') === false) hubBlocked++ }
  assert(hubBlocked === 16, 'all skills refuse to cast in the hub')
  for (const def of C.SKILL_LIBRARY) {
    const e = fresh(); unlockAll(e)
    e.returnToHub(); e.equipSkill(0, def.id); e.enterExplore('frontier_obsidian')
    e.mobs = []; e.telegraphs = []
    for (let i = 0; i < 6; i++) mob(e, 'crawler', e.hero.x + 8 + i * 2, e.hero.y + (i % 3) * 3)
    e.resonance = 0
    let err = null, ok = false, cd = 0
    try { ok = e.castSkill('1'); cd = e.cooldowns['1']; run(e, 6) } catch (x) { err = x }
    assert(!err && ok && finite(e) && cd > 0, `${def.id}: casts without errors (cd ${cd})`)
    if (err) console.error(err)
  }
}

// ---------------------------------------------------------------- 斷空突刺
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'rift_pierce'
  const x0 = e.hero.x, y0 = e.hero.y
  const a = mob(e, 'crawler', x0 + 6, y0), b = mob(e, 'crawler', x0 + 12, y0 + 1), off = mob(e, 'crawler', x0 + 8, y0 + 12)
  e.hero.aimAngle = 0
  e._ensureValidTarget(); e.targetId = a.id
  withRandom(0.999, () => e.castSkill('1'))
  assert(a.hp < 1e9 && b.hp < 1e9 && off.hp === 1e9, '斷空突刺 pierces everything on the line only')
  assert(a.statuses.shock && b.statuses.shock && !off.statuses.shock, '斷空突刺 applies 1 shock to each hit')
  assert(near(Math.hypot(e.hero.x - x0, e.hero.y - y0), 16, 0.02), '斷空突刺 dashes 16 units')
  const v = e.vfx.find((q) => q.type === 'pierce')
  assert(v && v.x1 === x0 && v.y1 === y0 && Math.abs(v.x2 - e.hero.x) < 1e-6 && v.width > 0 && v.color, 'pierce vfx fields')
}

// ---------------------------------------------------------------- 旋刃風暴
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'whirl'
  const m = mob(e, 'crawler', e.hero.x + 6, e.hero.y)
  const sp0 = e._computeStats().moveSpeedMult
  e.castSkill('1')
  assert(near(e.hero.whirlTimer, 2.5, 0.001), 'whirlTimer = 2.5 s')
  assert(near(e._computeStats().moveSpeedMult / sp0, 0.8, 0.001), 'whirl: -20% move speed')
  const w = e.vfx.find((q) => q.type === 'whirl')
  assert(w && w.radius > 0 && w.color && 'x' in w, 'whirl vfx fields')
  e.hero.x += 3
  run(e, 0.1)
  assert(Math.abs(w.x - e.hero.x) < 0.01, 'whirl vfx follows the hero')
  const hp0 = m.hp, st0 = m.stagger
  run(e, 2.5)
  assert(e.hero.whirlTimer === 0 && (hp0 - m.hp) > 0 && (st0 - m.stagger) > 0 && !e.vfx.some((q) => q.type === 'whirl' && q.elapsed < q.duration - 0.2), 'whirl ticks damage + stagger and ends')
  assert(near(e._computeStats().moveSpeedMult / sp0, 1, 0.001), 'move speed restored after the spin')
}

// ---------------------------------------------------------------- 星隕術 / 重力井: mouse targeting
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'meteor'; e.loadout[1] = 'gravity_well'
  const far = mob(e, 'crawler', 85, 85), near1 = mob(e, 'crawler', e.hero.x + 6, e.hero.y)
  e.setPointerWorld(85, 85)
  e.castSkill('1')
  const v = e.vfx.find((q) => q.type === 'meteor')
  assert(v && near(v.x, 85, 0.01) && near(v.y, 85, 0.01) && v.delay === 1 && v.duration > v.delay && v.radius > 0, 'meteor lands at the pointer; vfx has delay (1 s) and duration > delay')
  run(e, 0.9)
  assert(far.hp === 1e9, 'no damage before the 1 s delay')
  run(e, 0.3)
  assert(far.hp < 1e9 && far.statuses.burn && far.statuses.burn.stacks === 2 && !near1.statuses.burn, 'meteor hits the pointer location after 1 s with 2 burn')
  e.setPointerWorld(20, 20)
  const ghost = mob(e, 'crawler', 21, 21)
  e.castSkill('2')
  assert(e.zones.some((z) => z.kind === 'black_hole' && near(z.x, 20, 0.01)), 'gravity well opens at the pointer')
  run(e, 2.2)
  assert(ghost.statuses.chill && ghost.statuses.chill.stacks >= 1, 'gravity well applies chill each second')
  // auto aims at the densest cluster
  const a = fresh(); unlockAll(a); a.loadout[0] = 'meteor'
  mob(a, 'crawler', 30, 30)
  for (let i = 0; i < 5; i++) mob(a, 'crawler', 75 + (i % 3) * 3, 70 + i)
  a.setPointerWorld(10, 10)
  a.castSkill('1', { auto: true })
  const av = a.vfx.find((q) => q.type === 'meteor')
  assert(av && av.x > 70 && av.y > 66 && near(av.delay, 1.3, 0.01), 'auto-battle aims at the densest cluster, 0.3 s late')
}

// ---------------------------------------------------------------- 雷鏈
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'arc_chain'
  const ms = [0, 1, 2, 3, 4, 5, 6].map((i) => mob(e, 'crawler', e.hero.x + 6 + i * 4, e.hero.y + (i % 2) * 3))
  e.targetId = ms[0].id
  assert(e.castSkill('1'), 'arc_chain casts')
  const hit = ms.filter((m) => m.hp < 1e9)
  assert(hit.length === 5 && hit.every((m) => m.statuses.shock), '雷鏈 hits exactly 5 targets and shocks each')
  const hops = e.vfx.filter((q) => q.type === 'lightning' && q.chain)
  assert(hops.length === 5 && hops.every((q) => Number.isFinite(q.fromX) && Number.isFinite(q.fromY) && Number.isFinite(q.x) && Number.isFinite(q.y)), 'lightning hop vfx carry fromX/fromY + x/y')
  assert(near(hops[0].fromX, e.hero.x, 0.001) && near(hops[1].fromX, hops[0].x, 0.001), 'hops chain from one target to the next')
  const g = fresh(); unlockAll(g); g.loadout[0] = 'arc_chain'
  assert(g.castSkill('1') === false && g.cooldowns['1'] === 0, 'arc_chain with no enemy in range refuses without spending the cooldown')
  // lv.10: +2 jumps
  const h = fresh(); unlockAll(h); h.loadout[0] = 'arc_chain'; h.skillLevels.arc_chain = 10
  const hm = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => mob(h, 'crawler', h.hero.x + 6 + i * 4, h.hero.y)); h.targetId = hm[0].id
  h.castSkill('1')
  assert(hm.filter((m) => m.hp < 1e9).length === 7, 'Lv.10 雷鏈: +2 jumps')
}

// ---------------------------------------------------------------- 雷暴場 / 星刃陣 / 聖域 / 血怒 (promoted)
{
  const e = fresh(); unlockAll(e); e.loadout = ['thunder_field', 'blade_orbit', 'sanctuary', 'blood_fury', 'summon']
  const m = mob(e, 'crawler', e.hero.x + 6, e.hero.y)
  e.castSkill('1')
  assert(e.zones.some((z) => z.kind === 'thunder_field' && near(z.x, e.hero.x, 0.01)), '雷暴場 opens at the hero')
  run(e, 2); assert(m.statuses.shock && m.hp < 1e9, '雷暴場 strikes and shocks')
  e.castSkill('2'); assert(e.orbitBlades.length === 3, '星刃陣: 3 blades')
  run(e, 2); assert(m.stagger < m.maxStagger, '星刃陣 hits')
  e.hero.hp = Math.round(e.hero.maxHp * 0.5)
  e.castSkill('3'); assert(e.zones.some((z) => z.kind === 'sanctuary'), '星靈聖域 zone')
  const hpS = e.hero.hp; e.hero.iFrames = 0; run(e, 1.2); assert(e.hero.hp > hpS && e._isHeroInSanctuary(), '聖域 heals and buffs ATK inside')
  const hpB = e.hero.hp
  e.castSkill('4'); assert(e._bloodFuryTimer > 5.9 && e.hero.hp < hpB, '血怒超載: sacrifices HP and buffs')
  assert(e._computeStats().lifestealPct >= 9, '血怒超載: 9% lifesteal')
}

// ---------------------------------------------------------------- 反擊架式
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'parry'
  const m = mob(e, 'crawler', e.hero.x + 4, e.hero.y)
  const tel = { id: 'tel-test', shape: 'circle', x: e.hero.x, y: e.hero.y, radius: 6, elapsed: 0, duration: 0.35, color: '#f00', ownerId: m.id, _dmg: 500, _kind: 'slam' }
  e.telegraphs.push(tel)
  const hp0 = e.hero.hp, res0 = e.resonance
  withRandom(0.999, () => e.castSkill('1'))
  assert(e.hero.parryTimer > 0.55 && e.vfx.some((q) => q.type === 'parry_stance'), 'parryTimer + parry_stance vfx')
  const stag0 = m.stagger
  run(e, 0.5)
  assert(e.hero.hp === hp0 && e.telegraphs.length === 0, 'the telegraph was cancelled: no damage')
  assert(m.hp < 1e9 && m.markTimer > 0 && m.stagger < stag0 - 30 && e.resonance >= res0 + 15, 'counter: damage, mark, +40 stagger, +15 resonance')
  assert(e.vfx.some((q) => q.type === 'parry_success') && e.floatingTexts.some((t) => String(t.text).includes('格擋')), 'parry_success vfx + floating text')
  assert(e.cooldowns['1'] > 5, 'successful parry keeps the normal cooldown')
  // 2.2x counter
  const dmgs = []
  const f = fresh(); unlockAll(f); f.loadout[0] = 'parry'
  const t2 = mob(f, 'crawler', f.hero.x + 4, f.hero.y)
  f.telegraphs.push({ id: 'tel-2', shape: 'circle', x: f.hero.x, y: f.hero.y, radius: 6, elapsed: 0, duration: 0.3, color: '#f00', ownerId: t2.id, _dmg: 500, _kind: 'slam' })
  const mults = []
  const dm = f._damageMob.bind(f); f._damageMob = (m, mult, o) => { if (o && o.staggerDmg === 40) mults.push(mult); return dm(m, mult, o) }
  withRandom(0.999, () => { f.castSkill('1'); run(f, 0.4) })
  assert(mults.length === 1 && near(mults[0], 2.2, 0.001), `counter is 2.2x (${mults})`)
  void t2
  // projectile
  const p = fresh(); unlockAll(p); p.loadout[0] = 'parry'
  const archer = mob(p, 'archer', p.hero.x + 20, p.hero.y)
  p.castSkill('1')
  p.projectiles.push({ id: 'pr', x: p.hero.x + 2, y: p.hero.y, prevX: 0, prevY: 0, vx: -30, vy: 0, friendly: false, trail: [], _dmg: 400, _life: 2, color: '#f00', size: 2 })
  const hpp = p.hero.hp; run(p, 0.2)
  assert(p.hero.hp === hpp && p.projectiles.length === 0 && archer.hp < 1e9, 'projectiles hitting during the stance are cancelled and countered')
  // whiff: cooldown only 3 s
  const w = fresh(); unlockAll(w); w.loadout[0] = 'parry'
  w.castSkill('1'); const cd0 = w.cooldowns['1']
  run(w, 0.7)
  const cf = 1 / (1 + w._computeStats().haste / 120)
  assert(near(cd0, 7 * cf, 0.01) && Math.abs(w.cooldowns['1'] - (3 * cf - 0.7)) < 0.1 && w.hero.parryTimer === 0, `whiff: cooldown only counts 3 s from the cast (${w.cooldowns['1'].toFixed(2)} left after 0.7 s)`)
  // an attack after the stance hurts
  const q = fresh(); unlockAll(q); q.loadout[0] = 'parry'
  q.castSkill('1'); run(q, 0.75)
  q.telegraphs.push({ id: 'tel-3', shape: 'circle', x: q.hero.x, y: q.hero.y, radius: 6, elapsed: 0, duration: 0.1, color: '#f00', ownerId: null, _dmg: 100, _kind: 'slam' })
  const hq = q.hero.hp; q.hero.iFrames = 0; run(q, 0.2)
  assert(q.hero.hp < hq, 'attacks after the stance are not parried')
  // auto-battle: ~30% of telegraphs are read
  let wins = 0, N = 300
  for (let i = 0; i < N; i++) {
    const a = fresh(); unlockAll(a); a.loadout[0] = 'parry'
    a.auto = true; a._autoActive = () => true
    const am = mob(a, 'crawler', a.hero.x + 4, a.hero.y)
    a.telegraphs.push({ id: 'tel-a' + i, shape: 'circle', x: a.hero.x, y: a.hero.y, radius: 7, elapsed: 0, duration: 0.8, color: '#f00', ownerId: am.id, _dmg: 100, _kind: 'slam' })
    for (let t = 0; t < 1.4; t += 0.05) { a.hero.hp = a.hero.maxHp; a.update(0.05) }
    if (a._parryState === null && a.skillCooldowns.parry > 5) wins++
  }
  assert(wins / N > 0.2 && wins / N < 0.42, `auto-battle parries ~30% of telegraphs (${(wins / N * 100).toFixed(0)}%)`)
}

// ---------------------------------------------------------------- 相位分身
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'decoy'
  e.hero.x = 20; e.hero.y = 50
  const m = mob(e, 'crawler', 50, 50)
  m._speed = 8
  e.castSkill('1')
  assert(e.decoys.length === 1 && e.decoys[0].life > 3.9 && e.decoys[0].maxLife === e.decoys[0].life && 'x' in e.decoys[0] && 'id' in e.decoys[0], 'decoy spawned with {id,x,y,life,maxLife}')
  assert(e._decoyHasteTimer > 1.4 && e._computeStats().moveSpeedMult > 1.25, 'self +30% move speed for 1.5 s')
  e.hero.x = 20; e.hero.y = 10 // hero runs off
  const dx0 = Math.abs(m.x - 20)
  run(e, 2)
  assert(Math.abs(m.x - 20) < dx0 && Math.abs(m.y - 50) < 3, 'mobs chase the decoy, not the hero')
  const m2 = mob(e, 'crawler', 21, 52)
  run(e, 2.2)
  assert(e.decoys.length === 0 && e.vfx.some((q) => q.type === 'nova') && m2.statuses.chill && m2.statuses.chill.stacks === 2 && m2.hp < 1e9, 'decoy explodes 1.2x + 2 chill on expiry')
  // aggro: a hound line telegraph is aimed at the decoy
  const g = fresh(); unlockAll(g); g.loadout[0] = 'decoy'
  g.hero.x = 20; g.hero.y = 50
  const h = mob(g, 'guardian', 36, 50)
  g.castSkill('1'); g.hero.x = 60; g.hero.y = 90
  run(g, 1.5)
  const tel = g.telegraphs.find((t) => t.ownerId === h.id)
  assert(!tel || Math.hypot(tel.x - 20, tel.y - 50) < 12, 'enemy telegraphs are aimed at the decoy')
}

// ---------------------------------------------------------------- auto-battle uses skills regardless of slot
{
  for (const [id, setup] of [['thunder_field', null], ['whirl', null], ['arc_chain', null], ['meteor', null], ['gravity_well', null], ['decoy', null], ['blade_orbit', null], ['rift_pierce', 'far'], ['sanctuary', null], ['blood_fury', 'elite']]) {
    const e = fresh(); unlockAll(e); e.loadout = ['slash', 'nova', 'shield', 'heal', id]
    e.level = 10; e.auto = true
    const ms = []
    for (let i = 0; i < 6; i++) ms.push(mob(e, setup === 'elite' ? 'guardian' : 'crawler', e.hero.x + (setup === 'far' ? 22 : 8) + (i % 3) * 2, e.hero.y + i))
    if (setup === 'elite') for (const m of ms) m.affix = 'swift'
    e._autoActive = () => true
    e._damageHero = () => {}
    let cast = false
    for (let t = 0; t < 8 && !cast; t += 0.05) { e.update(0.05); if (e.cooldowns['5'] > 0) cast = true; for (const m of e.mobs) if (!m.alive) { /* keep */ } }
    assert(cast, `auto-battle casts ${id} from slot 5`)
  }
}

// ---------------------------------------------------------------- B6 migration v4 -> v5
{
  store.clear()
  const e0 = new GameEngine()
  const v4 = {
    version: 4, level: 14, exp: 10, gold: 7777, crystals: 55, cores: 3, skillPoints: 9, highestTowerFloor: 6, towerFloor: 3,
    equipment: e0.equipment, inventory: [],
    skillLevels: { '1': 5, '2': 3, '3': 2, '4': 7, '5': 4 },
    skillRunes: { '1': 'shadow_pierce', '2': 'black_hole', '3': 'chrono_haste', '4': 'blood_fury', '5': 'blade_orbit' },
    unlockedRunes: { '1': ['default', 'tri_wave', 'shadow_pierce'], '2': ['default', 'black_hole', 'thunder_field'], '3': ['default', 'flame_thorns', 'chrono_haste'], '4': ['default', 'sanctuary', 'blood_fury'], '5': ['default', 'railgun', 'blade_orbit'] },
    guildBuffLevels: { atkAura: 2, critArray: 1, lootMatrix: 0 }, quests: [], statsTotals: { totalKills: 321, bossesSlain: 4, maxCombo: 50, perfectDodges: 9 },
    materials: { shard_obsidian: 30 }, zoneProgress: { frontier_obsidian: { unlocked: true, cleared: true, clears: 2 } },
  }
  store.clear()
  store.set('void_chronicle_save_v4', JSON.stringify(v4))
  const e = new GameEngine()
  assert(e.gold === 7777 && e.skillPoints === 9 && e.cores === 3 && e.crystals === 55 && e.level === 14, 'migration keeps SP / gold / cores / crystals / level')
  assert(e.skillLevels.slash === 5 && e.skillLevels.nova === 3 && e.skillLevels.shield === 2 && e.skillLevels.heal === 7 && e.skillLevels.summon === 4, 'key-based levels -> ids')
  assert(['rift_pierce', 'gravity_well', 'thunder_field', 'sanctuary', 'blood_fury', 'blade_orbit'].every((id) => e.unlockedSkills[id]) && !e.unlockedSkills.whirl && !e.unlockedSkills.meteor && !e.unlockedSkills.parry, 'promoted runes -> unlocked skills')
  assert(e.unlockedRunes.slash.includes('tri_wave') && e.unlockedRunes.shield.join() === 'default,flame_thorns,chrono_haste' && e.unlockedRunes.summon.includes('railgun') && !e.unlockedRunes.slash.includes('shadow_pierce') && e.unlockedRunes.nova.join() === 'default', 'remaining runes keep their unlocks, promoted ones removed')
  assert(e.skillRunes.shield === 'chrono_haste' && e.skillRunes.slash === 'default' && e.skillRunes.summon === 'default', 'equipped runes: kept when still a rune, default when promoted')
  assert(e.loadout.join() === 'slash,nova,shield,heal,summon', 'default loadout = 5 original skills in their keys')
  assert(e.statsTotals.totalKills === 321 && e.materials.shard_obsidian === 30 && e.zoneProgress.frontier_obsidian.cleared && e.guildBuffLevels.atkAura === 2, 'everything else carried over')
  assert(SV.SAVE_VERSION === 5 && e.zoneProgress.frontier_obsidian.clears === 2, 'SAVE_VERSION 5')
  e._saveState()
  const raw = JSON.parse(store.get('void_chronicle_save_v5'))
  assert(raw.version === 5 && raw.loadout.length === 5 && raw.unlockedSkills.rift_pierce && raw.skillLevels.slash === 5 && !('1' in raw.skillLevels) && store.has('void_chronicle_save_v4'), 'v5 save written; v4 key kept as backup')
  const e2 = new GameEngine()
  assert(e2.unlockedSkills.gravity_well && e2.skillLevels.heal === 7 && e2.gold === 7777, 'v5 save round-trips')
  // loadout persists and is validated
  e2.returnToHub(); e2.equipSkill(0, 'rift_pierce'); e2.equipSkill(2, 'sanctuary')
  const e3 = new GameEngine()
  assert(e3.loadout.join() === 'rift_pierce,nova,sanctuary,heal,summon', 'loadout persists')
  const bad = JSON.parse(store.get('void_chronicle_save_v5')); bad.loadout = ['whirl', 'whirl', 'nova', 'x', 'heal']
  store.set('void_chronicle_save_v5', JSON.stringify(bad))
  assert(new GameEngine().loadout.join() === 'slash,nova,shield,heal,summon', 'invalid loadout falls back to the default')
  // v3 chain
  store.clear(); store.set('void_chronicle_save_v3', JSON.stringify({ level: 12, gold: 500, skillPoints: 4, skillLevels: { '1': 3 }, unlockedRunes: { '5': ['default', 'blade_orbit'] } }))
  const e4 = new GameEngine()
  assert(e4.level === 12 && e4.skillPoints === 4 && e4.skillLevels.slash === 3 && e4.unlockedSkills.blade_orbit, 'v3 save migrates through v4 to v5')
  // fresh player
  store.clear(); const e5 = new GameEngine()
  assert(e5.skillPoints === 1 && e5.loadout.join() === 'slash,nova,shield,heal,summon', 'new save defaults')
}

// ---------------------------------------------------------------- aspects with the new skills
{
  const e = fresh(); unlockAll(e); e.loadout[0] = 'arc_chain'; e.equipment.weapon.aspect = 'nova_echo'
  const m = mob(e, 'crawler', e.hero.x + 6, e.hero.y)
  e.castSkill('1')
  const before = m.hp
  run(e, 0.7)
  assert(m.hp < before, '裂界迴響 now echoes after spell-type skills (雷鏈)')
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exitCode = failed ? 1 : 0
