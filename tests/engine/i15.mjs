// Zone field mechanics (ZONE_HAZARDS): spore bog slow, fault eruption lines, magma vents, volatile pods.
// Explore only; hazards hit mobs too; zone boss / tower / hub have none.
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
const run = (e, s, dt = 0.05) => {
  for (let t = 0; t < s - 1e-9; t += dt) e.update(dt)
}
const origRandom = Math.random
Math.random = mulberry32(1515)
const H = C.ZONE_HAZARDS
const B = C.WORLD_BOUNDS

function zoneEngine(zoneId, wave = 1) {
  store.clear()
  const e = new GameEngine()
  e._notify = () => {}
  for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
  e.enterExplore(zoneId)
  e._forceWaveEvent = false
  e._spawnExploreWave(wave)
  e.mobs = []
  e.telegraphs = []
  e.projectiles = []
  e.auto = false
  return e
}
function dummy(e, kind, x, y) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore' })
  m._speed = 0
  m._atkCd = 999
  m._spawnCd = 999
  e.mobs.push(m)
  return m
}

// ---------------------------------------------------------------- 1. data + layout
{
  const kinds = C.EXPLORE_ZONES.map((z) => H[z.id]?.kind)
  assert(kinds.join(',') === 'bog,fault,vent,pod', 'each zone has its own field mechanic (bog / fault / vent / pod)')
  assert(Object.values(H).every((h) => h.name && h.desc && h.icon), 'every hazard has a name, icon and description')
  const expectCount = { bog: H.frontier_obsidian.count, vent: H.frontier_crimson.count, pod: H.frontier_emerald.count }
  for (const z of C.EXPLORE_ZONES) {
    const e = zoneEngine(z.id)
    e._setupHazards(z)
    const k = H[z.id].kind
    const list = e.hazards.filter((h) => h.kind === k)
    if (k === 'fault') {
      assert(e.hazards.length === 0 && e._hazardTimer > 0, `${z.id}: fault is a timer, no placed objects`)
    } else {
      assert(list.length === expectCount[k], `${z.id}: ${list.length} ${k} placed`)
      assert(
        list.every((h) => h.x >= B.minX + 12 && h.x <= B.maxX - 12 && h.y >= B.minY + 12 && h.y <= B.maxY - 12),
        `${z.id}: hazards stay inside the arena`
      )
    }
    assert(e.getHudSnapshot().hazard?.name === H[z.id].name, `${z.id}: hud.hazard exposes the mechanic`)
  }
  const e = zoneEngine('frontier_obsidian')
  const first = e.hazards.map((h) => `${h.x.toFixed(1)},${h.y.toFixed(1)}`).join('|')
  e._spawnExploreWave(2)
  const second = e.hazards.map((h) => `${h.x.toFixed(1)},${h.y.toFixed(1)}`).join('|')
  assert(first !== second, 'hazards are laid out again each wave')
  assert(e.chat.some((c) => (c.text || c.msg || '').includes('孢子沼澤')), 'entering the zone announces its mechanic in the combat log')
}

// ---------------------------------------------------------------- 2. spore bog
{
  const e = zoneEngine('frontier_obsidian')
  e.hazards = [{ id: 'hz-test', kind: 'bog', x: 50, y: 50, radius: H.frontier_obsidian.radius }]
  e.hero.x = 80
  e.hero.y = 80
  e.update(0.05)
  const fast = e._computeStats().moveSpeedMult
  e.hero.x = 50
  e.hero.y = 50
  e.update(0.05)
  const slow = e._computeStats().moveSpeedMult
  assert(Math.abs(slow / fast - H.frontier_obsidian.slow) < 0.01, `hero in the bog moves at ×${H.frontier_obsidian.slow}`)

  const m = zoneEngine('frontier_obsidian')
  m.hazards = [{ id: 'hz-test', kind: 'bog', x: 30, y: 50, radius: 8 }]
  m.hero.x = 80
  m.hero.y = 50
  const inBog = dummy(m, 'hound', 30, 50)
  const outBog = dummy(m, 'hound', 30, 75)
  inBog._speed = outBog._speed = 10
  inBog._preferredDist = outBog._preferredDist = 1
  const x0a = inBog.x
  const x0b = outBog.x
  m.update(0.1)
  const da = inBog.x - x0a
  const db = Math.hypot(outBog.x - x0b, outBog.y - 75)
  assert(da > 0 && da < db * 0.8, `mobs in the bog are slowed too (${da.toFixed(2)} vs ${db.toFixed(2)})`)
}

// ---------------------------------------------------------------- 3. fault eruption
{
  const e = zoneEngine('frontier_azure')
  e.hero.x = 50
  e.hero.y = 50
  e._hazardTimer = 0.01
  e.update(0.05)
  const line = e.telegraphs.find((t) => t._kind === 'faultEruption')
  assert(line && line.shape === 'line' && line.ownerId === null && line.duration === H.frontier_azure.windup, 'fault timer opens a telegraphed line')
  const onEdge = (x, y) => x <= B.minX + 0.5 || x >= B.maxX - 0.5 || y <= B.minY + 0.5 || y >= B.maxY - 0.5
  assert(onEdge(line.x, line.y) && onEdge(line.x2, line.y2), 'the fault line spans wall to wall')

  // put mobs on / off the line, the hero on the line
  const mid = { x: (line.x + line.x2) / 2, y: (line.y + line.y2) / 2 }
  const on = dummy(e, 'hound', mid.x, mid.y)
  const ox = mid.x + Math.cos(line.angle + Math.PI / 2) * 20
  const oy = mid.y + Math.sin(line.angle + Math.PI / 2) * 20
  const off = dummy(e, 'hound', Math.min(B.maxX - 3, Math.max(B.minX + 3, ox)), Math.min(B.maxY - 3, Math.max(B.minY + 3, oy)))
  const imp = dummy(e, 'treasure_imp', mid.x, mid.y)
  e._spawnExploreWave(3)
  const elite = e.mobs.find((m) => m._isZoneElite)
  e.mobs = [on, off, imp, elite]
  elite.x = mid.x
  elite.y = mid.y
  elite._speed = 0
  elite._patternCd = 999
  elite._atkCd = 999
  e.telegraphs = [line]
  line.elapsed = 0
  e.hero.x = mid.x
  e.hero.y = mid.y
  e.hero.iFrames = 0
  const hp0 = e.hero.hp + e.hero.shield
  const onHp = on.hp
  const offHp = off.hp
  const impHp = imp.hp
  const eliteHp = elite.hp
  e._hazardTimer = 999
  run(e, H.frontier_azure.windup + 0.05)
  assert(e.hero.hp + e.hero.shield < hp0, 'standing on the fault line hurts the hero')
  assert(onHp - on.hp === Math.round(on.maxHp * H.frontier_azure.mobPct), 'mobs on the line lose 25% max HP')
  assert(off.hp === offHp, 'mobs off the line are untouched')
  assert(imp.hp === impHp, 'treasure imps are immune to field hazards')
  // the hero (standing on the line next to it) also auto-attacks the elite, so check the hazard share is small
  assert(eliteHp - elite.hp >= Math.round(elite.maxHp * H.frontier_azure.elitePct) && eliteHp - elite.hp < Math.round(elite.maxHp * H.frontier_azure.mobPct) * 0.5, 'zone elites take only a small share (elitePct), not mobPct')
}

// ---------------------------------------------------------------- 4. magma vent
{
  const e = zoneEngine('frontier_crimson')
  e.hazards = [{ id: 'hz-v', kind: 'vent', x: 40, y: 40, radius: H.frontier_crimson.radius, cd: 1.0, charge: 0 }]
  e.hero.x = 80
  e.hero.y = 80
  const m = dummy(e, 'hound', 41, 40)
  run(e, 0.5)
  assert(e.hazards[0].charge > 0 && e.hazards[0].charge < 1, 'vent charge glow rises before it erupts')
  run(e, 0.6)
  const tel = e.telegraphs.find((t) => t._kind === 'ventEruption')
  assert(tel && tel.x === 40 && tel.y === 40 && tel.radius === H.frontier_crimson.radius, 'vent erupts with a circle telegraph at its position')
  const hp0 = m.hp
  run(e, H.frontier_crimson.windup + 0.05)
  assert(hp0 - m.hp >= Math.round(m.maxHp * H.frontier_crimson.mobPct), 'vent blast hurts mobs (20% max HP)')
  assert((m.statuses.burn?.stacks || 0) >= 1, 'vent blast sets mobs on fire (灼燒)')
  assert(e.hazards[0].cd > 3, 'vent rearms on its interval')
}

// ---------------------------------------------------------------- 5. volatile pod
{
  const e = zoneEngine('frontier_emerald')
  const P = H.frontier_emerald
  e.hazards = [{ id: 'hz-p', kind: 'pod', x: 50, y: 50, radius: P.radius, armed: false }]
  // mobs must be alive or the wave ends (hazards only tick during combat)
  const near = dummy(e, 'hound', 52, 51)
  const far = dummy(e, 'hound', 50 - P.blastRadius - 6, 50) // opposite side from where the hero retreats
  e.hero.x = 50 + P.triggerDist + 5
  e.hero.y = 50
  e.update(0.05)
  assert(!e.hazards[0].armed && !e.telegraphs.some((t) => t._kind === 'podBlast'), 'pods stay idle while the hero is away')
  e.hero.x = 50 + P.triggerDist - 1
  e.update(0.05)
  const blast = e.telegraphs.find((t) => t._kind === 'podBlast')
  assert(e.hazards[0].armed && blast && blast.radius === P.blastRadius && blast.duration === P.fuse, 'walking up to a pod arms a telegraphed blast')
  // step out of the blast
  e.hero.x = 50 + P.blastRadius + 3
  e.hero.iFrames = 0
  const heroHp = e.hero.hp + e.hero.shield
  const nearHp = near.hp
  const farHp = far.hp
  run(e, P.fuse + 0.05)
  assert(e.hazards.length === 0, 'the pod is gone after it blows')
  assert(nearHp - near.hp >= Math.round(near.maxHp * P.mobPct) || !near.alive, 'mobs in the blast lose (at least) 45% max HP')
  assert(far.hp === farHp, 'mobs outside the blast are untouched')
  assert(e.hero.hp + e.hero.shield >= heroHp, 'a hero who stepped out takes no damage')

  const k = zoneEngine('frontier_emerald')
  k.hazards = [{ id: 'hz-p2', kind: 'pod', x: 50, y: 50, radius: P.radius, armed: false }]
  const weak = dummy(k, 'hound', 51, 50)
  weak.hp = 5
  const kills0 = k.statsTotals.totalKills
  k.hero.x = 54
  k.hero.y = 50
  k.update(0.05)
  run(k, P.fuse + 0.05)
  assert(!weak.alive && k.statsTotals.totalKills === kills0 + 1, 'hazard kills count as kills (rewards and quests)')
}

// ---------------------------------------------------------------- 6. mode isolation
{
  const e = zoneEngine('frontier_azure')
  for (const [id, n] of Object.entries(C.EXPLORE_ZONES[1].bossSigilCost)) e.materials[id] = n
  assert(e.enterZoneBoss('frontier_azure') !== false, 'zone boss fight started')
  run(e, 12)
  assert(e.hazards.length === 0 && !e.telegraphs.some((t) => /Eruption|podBlast/.test(t._kind || '')), 'zone boss fights have no field hazards')
  const t = zoneEngine('frontier_crimson')
  t.enterTower(1)
  run(t, 10)
  assert(t.hazards.length === 0 && !t.telegraphs.some((x) => x._kind === 'ventEruption'), 'the tower has no field hazards')
  const h = zoneEngine('frontier_obsidian')
  h.returnToHub()
  assert(h.hazards.length === 0 && h.getHudSnapshot().hazard === null && !h._heroInBog, 'returning to the hub clears hazards')
}

Math.random = origRandom
console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
