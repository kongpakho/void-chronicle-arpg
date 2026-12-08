// Combat v5 checks: telegraph-only enemy damage, mob roles, loot feed, nextGoal
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')

const assert = (c, msg) => { if (!c) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('ok  -', msg) }
const run = (e, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) e.update(dt) }

// Instrument: every hero damage must come from a telegraph resolving or an enemy projectile hit
function instrument(e) {
  const log = { viaTelegraph: {}, viaProjectile: 0, illegal: 0, illegalStacks: [] }
  let ctx = null
  const origTel = e._updateTelegraphs.bind(e)
  const origProj = e._updateProjectiles.bind(e)
  const origDmg = e._damageHero.bind(e)
  let currentKind = null
  e._updateTelegraphs = (dt) => { ctx = 'tel'; try { origTel(dt) } finally { ctx = null } }
  e._updateProjectiles = (dt) => { ctx = 'proj'; try { origProj(dt) } finally { ctx = null } }
  // capture telegraph kind as it resolves
  const origPush = e.telegraphs.push
  e._damageHero = (raw) => {
    if (ctx === 'tel') {
      const k = e._lastResolvedKind || 'tel'
      log.viaTelegraph[k] = (log.viaTelegraph[k] || 0) + 1
    } else if (ctx === 'proj') log.viaProjectile += 1
    else { log.illegal += 1; if (log.illegalStacks.length < 3) log.illegalStacks.push(new Error().stack.split('\n').slice(2, 5).join(' | ')) }
    return origDmg(raw)
  }
  void origPush; void currentKind
  return log
}

function unlockAll(e) { for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true }

// ---- 1. Telegraph-only damage across all zones (AFK auto)
const kindsSeen = new Set()
const attackKinds = new Set()
for (const zone of C.EXPLORE_ZONES) {
  store.clear()
  const e = new GameEngine()
  unlockAll(e)
  // weak-ish gear so mobs actually land hits
  e.enterExplore(zone.id); e.auto = true
  const log = instrument(e)
  const kindsTel = {}
  for (let t = 0; t < 120; t += 0.05) {
    for (const tel of e.telegraphs) kindsTel[tel._kind] = (kindsTel[tel._kind] || 0) + 0
    for (const tel of e.telegraphs) attackKinds.add(tel._kind)
    for (const m of e.mobs) if (m.alive) kindsSeen.add(m.kind)
    e.update(0.05)
  }
  console.log(`${zone.id}: hero hits via telegraph`, JSON.stringify(log.viaTelegraph), 'via projectile', log.viaProjectile, 'illegal', log.illegal, log.illegalStacks)
  assert(log.illegal === 0, `${zone.id}: no un-telegraphed hero damage`)
}
console.log('mob kinds seen', [...kindsSeen].join(','), '| telegraph kinds seen', [...attackKinds].join(','))
for (const k of ['crawler', 'hound', 'guardian', 'archer', 'warden', 'boss']) assert(kindsSeen.has(k), `kind ${k} appears in explore`)
for (const k of ['bite', 'houndDash', 'slam', 'archerAim', 'wardenOrb', 'deathBurst', 'bossMelee']) assert(attackKinds.has(k), `telegraph ${k} used`)

// zone boss + tower with expert play also telegraph-only
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  for (const it of Object.values(e.equipment)) { it.atk *= 3; it.hp *= 3; it.def *= 3 }
  e._recomputeMaxHp(true)
  e._addMaterials(C.EXPLORE_ZONES[0].bossSigilCost)
  e.enterZoneBoss('frontier_obsidian')
  e._autoActive = () => true; e._autoPlayStyle = 'expert'
  const log = instrument(e)
  const kinds = new Set()
  for (let t = 0; t < 120 && e.waveState === 'combat'; t += 0.05) { for (const tel of e.telegraphs) kinds.add(tel._kind); e.update(0.05) }
  console.log('zone boss: telegraph kinds', [...kinds].join(','), 'illegal', log.illegal, 'result', e.waveState)
  assert(log.illegal === 0, 'zone boss: no un-telegraphed hero damage')
  assert(kinds.has('bossMelee') || kinds.has('volley') || kinds.has('meteor'), 'boss uses telegraphed attacks')
}

// ---- 2. Hound stagger on miss
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  e.enterExplore('frontier_obsidian')
  e.mobs = []
  e.telegraphs = []
  e.hero.x = 50; e.hero.y = 50
  const h = e._spawnMob('hound', 35, 50, { scaleMode: 'explore' })
  h._atkCd = 0
  e.mobs.push(h)
  e.update(0.05)
  const tel = e.telegraphs.find((t) => t._kind === 'houndDash')
  assert(tel && tel.shape === 'line' && typeof tel.angle === 'number' && tel.width > 0, 'hound starts a line dash telegraph')
  e.hero.y = 30 // step out of the line
  for (let i = 0; i < 20 && e.telegraphs.length; i++) { e.hero.y = 30; e._updateTelegraphs(0.05); e._updateMobs(0.0001) }
  assert(h.staggered === true && h.staggeredTimer > 0, `hound staggered after missing (${h.staggeredTimer?.toFixed(2)}s)`)
  const before = h.hp
  const dmgStag = e._damageMob(h, 1.0, { guaranteedCrit: false })
  h.staggeredTimer = 0; h.staggered = false
  h.hp = before
  // compare average of many hits to remove variance
  let a = 0, b = 0
  for (let i = 0; i < 200; i++) { h.hp = h.maxHp; h.staggeredTimer = 1; a += e._damageMob(h, 1, {}) ; h.hp = h.maxHp; h.staggeredTimer = 0; b += e._damageMob(h, 1, {}) }
  console.log('staggered/normal damage ratio', (a / b).toFixed(2), 'first hit', dmgStag)
  assert(a / b > 1.2 && a / b < 1.4, 'staggered hound takes ~+30% damage')
}

// ---- 3. Warden shields
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  e.enterExplore('frontier_crimson')
  e.mobs = []; e.telegraphs = []
  const w = e._spawnMob('warden', 70, 50, { scaleMode: 'explore' })
  const c = e._spawnMob('crawler', 65, 52, { scaleMode: 'explore' })
  w._shieldCd = 0.01
  e.mobs.push(w, c)
  e.hero.x = 20; e.hero.y = 50
  e.update(0.05)
  assert(c.wardShield > 0 && c.wardShieldTimer > 0 && c.wardShieldSourceId === w.id, `warden shields allies (${c.wardShield} hp, ${c.wardShieldTimer}s)`)
  const hp0 = c.hp
  e._damageMob(c, 0.01, {})
  assert(c.hp === hp0, 'small hit is soaked by the ward shield')
  e.auto = true
  e.targetId = c.id
  assert(e._ensureValidTarget().kind === 'warden', 'auto-targeting switches to the warden')
}

// ---- 4. Archer projectiles
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  e.enterExplore('frontier_obsidian')
  e.mobs = []; e.telegraphs = []; e.projectiles = []
  e.hero.x = 30; e.hero.y = 50
  const a = e._spawnMob('archer', 56, 50, { scaleMode: 'explore' })
  a._atkCd = 0
  e.mobs.push(a)
  let sawAim = false, arrows = 0
  for (let i = 0; i < 40; i++) {
    e.hero.x = 30; e.hero.y = 50
    e._updateMobs(0.05); e._updateTelegraphs(0.05)
    if (e.telegraphs.some((t) => t._kind === 'archerAim' && t.noDamage)) sawAim = true
    arrows = Math.max(arrows, e.projectiles.filter((p) => !p.friendly && p.kind === 'arrow').length)
  }
  assert(sawAim, 'archer shows an aim line (noDamage) before firing')
  assert(arrows === C.MOB_ATTACKS.archer.shots, `archer fires a ${arrows}-shot spread`)
  // retreat when the hero is close
  e.projectiles = []; e.telegraphs = []; a.windupTimer = 0; a._atkCd = 5
  e.hero.x = a.x - 6; e.hero.y = a.y
  const x0 = a.x
  e._updateMobs(0.2)
  assert(a.x > x0, 'archer backs off when the hero is close')
}

// ---- 5. Guardian frontal guard
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  e.enterExplore('frontier_azure')
  e.mobs = []; e.telegraphs = []
  const g = e._spawnMob('guardian', 50, 50, { scaleMode: 'explore' })
  e.mobs.push(g)
  g.guardAngle = Math.PI // facing left
  let front = 0, back = 0
  for (let i = 0; i < 200; i++) {
    g.hp = g.maxHp; g.stagger = g.maxStagger
    e.hero.x = 40; e.hero.y = 50; front += e._damageMob(g, 1, {})
    g.hp = g.maxHp; g.stagger = g.maxStagger
    e.hero.x = 60; e.hero.y = 50; back += e._damageMob(g, 1, {})
  }
  console.log('guardian front/back damage ratio', (front / back).toFixed(2))
  assert(Math.abs(front / back - C.MOB_ATTACKS.guardian.frontDmg) < 0.05, 'guardian front takes reduced damage, back full')
  g.stunTimer = 1; e._updateMobs(0.01)
  assert(g.guardActive === false, 'guard drops while stunned')
}

// ---- 6. Boss broken, phase shift, enrage
{
  store.clear()
  const e = new GameEngine(); unlockAll(e)
  e._addMaterials(C.EXPLORE_ZONES[0].bossSigilCost)
  e.enterZoneBoss('frontier_obsidian')
  const boss = e.mobs.find((m) => m.kind === 'boss')
  boss.stagger = 1
  e._damageMob(boss, 1, { staggerDmg: 50 })
  assert(boss.brokenTimer > 0 && boss.stunTimer > 0, `boss broken (${boss.brokenTimer}s)`)
  let normal = 0, ult = 0
  for (let i = 0; i < 100; i++) { boss.hp = boss.maxHp; normal += e._damageMob(boss, 1, {}); boss.hp = boss.maxHp; ult += e._damageMob(boss, 1, { isUlt: true }) }
  assert(ult / normal > 1.4, `ult during break hits harder (${(ult / normal).toFixed(2)}x)`)
  boss.brokenTimer = 0; boss.stunTimer = 0
  boss.hp = boss.maxHp * 0.51
  e._damageMob(boss, 30, {})
  assert(boss.phase === 2 && boss.invulnTimer > 0, 'phase 2 starts with invulnerability')
  assert(e.telegraphs.some((t) => t._kind === 'phaseShock'), 'phase shift shockwave is telegraphed')
  const hpInv = boss.hp
  e._damageMob(boss, 5, {})
  assert(boss.hp === hpInv, 'invulnerable during phase shift')
  e._bossFightTime = C.MOB_ATTACKS.boss.enrageAt + 1
  boss.invulnTimer = 0; boss.windupTimer = 0
  e._updateMobs(0.05)
  assert(boss.enraged === true, 'zone boss enrages after the timer')
  assert(e.getHudSnapshot().bossMob.enraged === true, 'hud.bossMob.enraged')
}

// ---- 7. Loot feed, floating text categories, nextGoal, anim states
{
  store.clear()
  const e = new GameEngine()
  e.enterExplore('frontier_obsidian'); e.auto = true
  const cats = new Set()
  let lootLike = 0
  let feedMax = 0
  const anims = new Set()
  const heroAnims = new Set()
  for (let t = 0; t < 90; t += 0.05) {
    e.update(0.05)
    for (const ft of e.floatingTexts) { cats.add(ft.cat); if (/星幣|星晶 \+|獲得 \[|\+\d+G/.test(ft.text)) lootLike++ }
    feedMax = Math.max(feedMax, e.lootFeed.length)
    for (const m of e.mobs) anims.add(m.animState)
    heroAnims.add(e.hero.animState)
  }
  const hud = e.getHudSnapshot()
  console.log('floating text cats', [...cats].join(','), '| loot feed sample', hud.lootFeed.slice(0, 3).map((f) => f.text), '| mob anims', [...anims].join(','), '| hero anims', [...heroAnims].join(','))
  assert([...cats].every((c) => ['dmg', 'crit', 'heal', 'status'].includes(c)), 'floating texts all have a non-loot cat')
  assert(lootLike === 0, 'no loot text floats')
  assert(feedMax > 0 && Array.isArray(hud.lootFeed), 'lootFeed populated')
  assert(hud.lootFeed.every((f) => f.id && f.text && f.color), 'lootFeed entries have id/text/color')
  assert(anims.has('windup') && anims.has('attack') && anims.has('hurt'), 'mob animStates include windup/attack/hurt')
  assert(heroAnims.has('attack') && heroAnims.has('idle'), 'hero animState set')
  const g = hud.nextGoal
  console.log('nextGoal', JSON.stringify(g))
  assert(g && g.kind === 'sigil' && g.items.length === 2 && g.items.every((it) => C.MATERIALS[it.id]) && g.pct >= 0 && g.pct <= 1, 'nextGoal points at the zone 1 sigil')
  e._addMaterials(C.EXPLORE_ZONES[0].bossSigilCost)
  assert(e.getHudSnapshot().nextGoal.kind === 'boss', 'nextGoal switches to boss when the sigil is affordable')
  // banner queue: one at a time
  e._bannerTimer = 0; e.bannerText = ''; e._bannerQueue = []
  e._setBanner('A', 'a', 2); e._setBanner('B', 'b', 2); e._setBanner('C', 'c', 2)
  assert(e.bannerText === 'A' && e._bannerQueue.length === 2, 'banners queue behind the current one')
  e._setBanner('URGENT', 'u', 2, true)
  assert(e.bannerText === 'URGENT' && e._bannerQueue.length === 0, 'urgent banner replaces and clears the queue')
}
console.log('done, exitCode', process.exitCode || 0)
