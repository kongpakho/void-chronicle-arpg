// Early content (zones 1-2): spore nest, bomber, sniper, charger, wave events, first-time wave
// milestones, new bounties, AFK target priority and the idle model's wave composition.
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const I = await import(base + 'idle.js')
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
const run = (e, s, dt = 0.05) => {
  for (let t = 0; t < s - 1e-9; t += dt) e.update(dt)
}
const origRandom = Math.random
Math.random = mulberry32(4242)

function zoneEngine(zoneId) {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
  e.enterExplore(zoneId)
  e._forceWaveEvent = false
  e.mobs = []
  e.telegraphs = []
  e.projectiles = []
  e.auto = false
  e.hero.x = 50
  e.hero.y = 45
  return e
}
const Z1 = 'frontier_obsidian'
const Z2 = 'frontier_azure'

// ---------------------------------------------------------------- 1. data
{
  for (const k of ['spore_nest', 'bomber', 'sniper', 'charger']) {
    assert(C.MOB_TEMPLATES[k]?.kind === k && C.MOB_ATTACKS[k], `${k}: template + attack tuning exist`)
  }
  const z1 = C.EXPLORE_ZONES[0]
  const z2 = C.EXPLORE_ZONES[1]
  assert(z1.mobs.includes('bomber') && z1.specialMobs.some((s) => s.kind === 'spore_nest'), 'zone 1 roster: bomber + spore nest')
  assert(z2.mobs.includes('charger') && z2.mobs.includes('sniper'), 'zone 2 roster: charger + sniper')
  assert(
    [z1, z2].every((z) => z.waveEvents.every((id) => C.EXPLORE_WAVE_EVENTS[id]?.name)),
    'every zone wave event id is defined'
  )
  const ms = C.EXPLORE_WAVE_MILESTONES.map((m) => m.wave)
  assert(ms.join(',') === '5,10,15', 'milestones at waves 5 / 10 / 15')
  const ids = C.INITIAL_QUESTS.map((q) => q.id)
  assert(['break_nest', 'wave_push', 'flawless_elite', 'punish_charger'].every((id) => ids.includes(id)), '4 new bounties')
  assert(C.INITIAL_QUESTS.find((q) => q.id === 'punish_charger').unlockZoneId === Z2, '破綻反擊 is locked to zone 2')
}

// ---------------------------------------------------------------- 2. spore nest
{
  const e = zoneEngine(Z1)
  const nest = e._spawnMob('spore_nest', 30, 40, { scaleMode: 'explore' })
  e.mobs.push(nest)
  const x0 = nest.x
  run(e, C.MOB_ATTACKS.spore_nest.firstSpawn + 0.1)
  let kids = e.mobs.filter((m) => m._parentNestId === nest.id)
  assert(kids.length === 1 && kids[0]._isMini && kids[0].name === '孢囊幼獸', 'nest hatches a mini crawler after firstSpawn')
  // keep the hero out of reach so children stay alive
  e.hero.x = 95
  e.hero.y = 80
  for (const k of kids) k._speed = 0
  for (let i = 0; i < 4; i++) {
    run(e, C.MOB_ATTACKS.spore_nest.spawnCd)
    for (const k of e.mobs) if (k._parentNestId === nest.id) k._speed = 0
  }
  kids = e.mobs.filter((m) => m.alive && m._parentNestId === nest.id)
  assert(kids.length === C.MOB_ATTACKS.spore_nest.maxChildren, `nest caps living hatchlings at ${C.MOB_ATTACKS.spore_nest.maxChildren}`)
  assert(nest.x === x0, 'nest never moves')
  const q0 = e.quests.find((q) => q.id === 'break_nest').progress
  nest.hp = 1
  e._damageMob(nest, 5)
  assert(!nest.alive && e.quests.find((q) => q.id === 'break_nest').progress === q0 + 1, 'destroying a nest advances 孢囊清除')

  const a = zoneEngine(Z1)
  const crawler = a._spawnMob('crawler', 40, 45, { scaleMode: 'explore' })
  const n2 = a._spawnMob('spore_nest', 70, 45, { scaleMode: 'explore' })
  a.mobs.push(crawler, n2)
  a.auto = true
  a.targetId = crawler.id
  a._ensureValidTarget()
  assert(a.targetId === n2.id, 'auto-battle switches to the spore nest')
}

// ---------------------------------------------------------------- 3. bomber
{
  const e = zoneEngine(Z1)
  const bomber = e._spawnMob('bomber', 70, 45, { scaleMode: 'explore' })
  const victim = e._spawnMob('hound', 52, 47, { scaleMode: 'explore' })
  victim._speed = 0
  victim._atkCd = 99
  e.mobs.push(bomber, victim)
  let lit = null
  for (let t = 0; t < 4 && !lit; t += 0.05) {
    e.update(0.05)
    lit = e.telegraphs.find((tt) => tt._kind === 'bomberBlast')
  }
  assert(lit && lit.ownerId === bomber.id && lit.shape === 'circle', 'bomber runs in and lights a circle fuse')
  assert(e.telegraphs.filter((tt) => tt._kind === 'bomberBlast').length === 1, 'the fuse lights only once')
  e.hero.iFrames = 0
  const hp0 = e.hero.hp + e.hero.shield
  const vhp0 = victim.hp
  e.hero.x = lit.x
  e.hero.y = lit.y
  run(e, C.MOB_ATTACKS.bomber.windup + 0.1)
  assert(!bomber.alive, 'bomber dies in its own blast')
  assert(e.hero.hp + e.hero.shield < hp0, 'standing in the blast hurts the hero')
  assert(!victim.alive || victim.hp <= vhp0 - Math.round(victim.maxHp * C.MOB_ATTACKS.bomber.mobDmgPct) + 1, 'the blast also hurts nearby mobs (35% max HP)')

  const k = zoneEngine(Z1)
  const b2 = k._spawnMob('bomber', 56, 45, { scaleMode: 'explore' })
  k.mobs.push(b2)
  run(k, 0.3)
  assert(k.telegraphs.some((tt) => tt._kind === 'bomberBlast'), 'second bomber lit its fuse')
  const hp1 = k.hero.hp + k.hero.shield
  b2.hp = 1
  k._damageMob(b2, 5)
  run(k, 1.2)
  assert(k.hero.hp + k.hero.shield >= hp1 && !k.telegraphs.some((tt) => tt._kind === 'bomberBlast'), 'killing a bomber during its fuse cancels the blast')
}

// ---------------------------------------------------------------- 4. sniper
{
  const e = zoneEngine(Z2)
  const sn = e._spawnMob('sniper', 58, 45, { scaleMode: 'explore' })
  sn._atkCd = 99
  e.mobs.push(sn)
  const d0 = Math.hypot(sn.x - e.hero.x, sn.y - e.hero.y)
  run(e, 0.6)
  assert(Math.hypot(sn.x - e.hero.x, sn.y - e.hero.y) > d0 + 2, 'sniper backs off when the hero is close')

  const f = zoneEngine(Z2)
  const s2 = f._spawnMob('sniper', 85, 45, { scaleMode: 'explore' })
  s2._atkCd = 0
  f.mobs.push(s2)
  f.update(0.05)
  const beam = f.telegraphs.find((tt) => tt._kind === 'sniperBeam')
  assert(beam && beam.shape === 'line' && beam.length === C.MOB_ATTACKS.sniper.length && beam.duration === C.MOB_ATTACKS.sniper.windup, 'sniper aims a long line beam with a long windup')
  const hp0 = f.hero.hp + f.hero.shield
  f.hero.iFrames = 0
  run(f, C.MOB_ATTACKS.sniper.windup + 0.05)
  assert(f.hero.hp + f.hero.shield < hp0, 'standing on the aim line gets hit')

  const g = zoneEngine(Z2)
  const s3 = g._spawnMob('sniper', 85, 45, { scaleMode: 'explore' })
  s3._atkCd = 0
  g.mobs.push(s3)
  g.update(0.05)
  g.hero.y = 70 // step off the line
  const hp2 = g.hero.hp + g.hero.shield
  run(g, C.MOB_ATTACKS.sniper.windup + 0.05)
  assert(g.hero.hp + g.hero.shield >= hp2, 'stepping off the line avoids the beam')
}

// ---------------------------------------------------------------- 5. charger
{
  const e = zoneEngine(Z2)
  const ch = e._spawnMob('charger', 75, 45, { scaleMode: 'explore' })
  ch._atkCd = 0
  e.mobs.push(ch)
  e.update(0.05)
  const rush = e.telegraphs.find((tt) => tt._kind === 'chargerRush')
  assert(rush && rush.shape === 'line', 'charger telegraphs a charge line')
  const B = C.WORLD_BOUNDS
  const onWall = rush.x2 <= B.minX + 3.01 || rush.x2 >= B.maxX - 3.01 || rush.y2 <= B.minY + 3.01 || rush.y2 >= B.maxY - 3.01
  assert(onWall, `the charge line runs to the arena wall (${rush.x2.toFixed(1)}, ${rush.y2.toFixed(1)})`)
  e.hero.y = 75 // dodge
  run(e, C.MOB_ATTACKS.charger.windup + 0.05)
  assert(Math.abs(ch.x - rush.x2) < 0.01 && ch.staggeredTimer > 1.3 && ch._staggerDmgMult === 1.5, 'charger ends at the wall, dazed and taking +50% damage')
  const q = () => e.quests.find((qq) => qq.id === 'punish_charger').progress
  const q0 = q()
  e._damageMob(ch, 0.5)
  e._damageMob(ch, 0.5)
  assert(q() === q0 + 1, '破綻反擊 counts once per daze')

  // +50% vs not dazed, same rolls
  const cmp = zoneEngine(Z2)
  const a1 = cmp._spawnMob('charger', 30, 30, { scaleMode: 'explore' })
  const a2 = cmp._spawnMob('charger', 70, 70, { scaleMode: 'explore' })
  a1.hp = a1.maxHp = a2.hp = a2.maxHp = 1e9
  a2.staggeredTimer = 1.5
  a2._staggerDmgMult = 1.5
  cmp.mobs.push(a1, a2)
  Math.random = () => 0.99
  const d1 = cmp._damageMob(a1, 1)
  const d2 = cmp._damageMob(a2, 1)
  Math.random = mulberry32(99)
  // dazed = downed: the global 處刑 rule also makes every hit crit
  const expected = 1.5 * cmp._computeStats().critMult
  assert(Math.abs(d2 / d1 - expected) < expected * 0.08, `dazed charger takes 1.5x and always crits (${d1} → ${d2}, ×${(d2 / d1).toFixed(2)} vs ×${expected.toFixed(2)})`)
}

// ---------------------------------------------------------------- 6. wave events
{
  const expect = {
    ambush: (e) => e.mobs.length === 7 && e.mobs.every((m) => Math.hypot(m.x - e.hero.x, m.y - e.hero.y) < 22),
    nest_cluster: (e) => e.mobs.filter((m) => m.kind === 'spore_nest').length === 2,
    imp_rush: (e) => e.mobs.filter((m) => m.kind === 'treasure_imp').length === 3,
    elite_duo: (e) => e.mobs.filter((m) => m.affix).length >= 2,
    charge_line: (e) => e.mobs.filter((m) => m.kind === 'charger').length >= 3,
  }
  for (const [id, check] of Object.entries(expect)) {
    const zid = id === 'charge_line' ? Z2 : Z1
    const e = zoneEngine(zid)
    e._forceWaveEvent = id
    e._spawnExploreWave(4)
    const hud = e.getHudSnapshot()
    assert(check(e) && hud.waveEvent?.id === id, `event ${id}: composition + hud.waveEvent`)
  }
  const e = zoneEngine(Z1)
  e._forceWaveEvent = 'ambush'
  e._spawnExploreWave(6)
  assert(e.waveEvent === null && e.mobs.some((m) => m._isZoneElite), 'elite waves never become events')

  const r = zoneEngine(Z1)
  r._forceWaveEvent = undefined
  let events = 0
  for (let i = 0; i < 200; i++) {
    r._spawnExploreWave(i % 3 === 2 ? 4 : 7)
    if (r.waveEvent) events++
  }
  assert(events > 30 && events < 95, `random events fire on ~30% of eligible waves (${events}/200)`)
  r._spawnExploreWave(2)
  assert(r.waveEvent === null || C.WAVE_EVENT_TUNING.minWave <= 2, 'no events before minWave')
  const z3 = zoneEngine('frontier_crimson')
  z3._forceWaveEvent = undefined
  const z3Def = C.EXPLORE_ZONES.find((z) => z.id === 'frontier_crimson')
  const savedEvents = z3Def.waveEvents
  z3Def.waveEvents = []
  let z3events = 0
  for (let i = 0; i < 60; i++) {
    z3._spawnExploreWave(7)
    if (z3.waveEvent) z3events++
  }
  z3Def.waveEvents = savedEvents
  assert(z3events === 0, 'zones without waveEvents never roll events')
}

// ---------------------------------------------------------------- 7. milestones
{
  const e = zoneEngine(Z1)
  const crystals0 = e.crystals
  const inv0 = e.inventory.length
  e._spawnExploreWave(5)
  e.mobs = []
  e.update(0.05)
  const prog = e.zoneProgress[Z1]
  assert(prog.milestones.includes(5) && e.crystals - crystals0 === 120, 'clearing wave 5 pays 120 × tier crystals once')
  const got = e.inventory.slice(0, e.inventory.length - inv0)
  assert(got.length === 1 && got[0].setId && got[0].rarity === 'epic', 'wave 5 milestone gives one epic set item')
  const c1 = e.crystals
  e.waveState = 'combat'
  e.mobs = []
  e.update(0.05)
  assert(e.crystals === c1, 'a milestone pays out only once')

  const j = zoneEngine(Z2)
  const sp0 = j.skillPoints
  const cj = j.crystals
  j._spawnExploreWave(15)
  j.mobs = []
  j.update(0.05)
  const pj = j.zoneProgress[Z2]
  assert(pj.milestones.join(',') === '5,10,15', 'resuming past milestones pays all skipped ones on the next clear')
  assert(j.crystals - cj === (120 + 260 + 450) * 2 && j.skillPoints === sp0 + 1, 'zone 2 milestones scale with tier and wave 15 adds a skill point')

  j._saveState()
  const re = new GameEngine()
  assert(re.zoneProgress[Z2].milestones.join(',') === '5,10,15', 'milestones persist through save / load')
  assert(re.getHudSnapshot().zoneProgress[Z2].milestones.length === 3, 'hud exposes milestones')
}

// ---------------------------------------------------------------- 8. bounties
{
  const e = zoneEngine(Z1)
  e._spawnExploreWave(10)
  e.mobs = []
  e.update(0.05)
  assert(e.quests.find((q) => q.id === 'wave_push').progress === 1, 'clearing wave 10+ advances 深入邊境')

  const f = zoneEngine(Z1)
  f._spawnExploreWave(3)
  const elite = f.mobs.find((m) => m._isZoneElite)
  elite.hp = 1
  f._damageMob(elite, 5)
  assert(f.quests.find((q) => q.id === 'flawless_elite').progress === 1, 'killing the elite untouched advances 無傷菁英')

  const h = zoneEngine(Z1)
  h._spawnExploreWave(3)
  const elite2 = h.mobs.find((m) => m._isZoneElite)
  h.hero.iFrames = 0
  h._damageHero(10)
  elite2.hp = 1
  h._damageMob(elite2, 5)
  assert(h.quests.find((q) => q.id === 'flawless_elite').progress === 0, 'taking a hit during the elite breaks 無傷菁英')

  store.clear()
  const old = new GameEngine()
  const payload = JSON.parse(JSON.stringify(old.quests.slice(0, 4)))
  old.quests = payload
  old._saveState()
  const loaded = new GameEngine()
  assert(loaded.quests.length === C.INITIAL_QUESTS.length && loaded.quests.some((q) => q.id === 'break_nest'), 'old saves pick up the new bounties on load')
}

// ---------------------------------------------------------------- 9. idle model
{
  const z1 = C.EXPLORE_ZONES[0]
  const per = I.expectedPerKill(z1)
  const plain = I.expectedPerKill({ ...z1, specialMobs: [] })
  assert(Number.isFinite(per.exp) && per.exp > 0 && per.exp !== plain.exp, 'idle per-kill model includes zone special mobs')
  const rate = I.estimateFarmRate({ cp: z1.recCp, zone: z1 })
  assert(Math.abs(rate.kills - I.KILLS_PER_MIN_BY_TIER[0]) < 0.5, 'zone 1 kill pace uses the recalibrated KILLS_PER_MIN_BY_TIER')
}

Math.random = origRandom
console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
