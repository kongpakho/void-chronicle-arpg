// Balance for wave 2: default-loadout / reaction-loadout AFK DPS with each passive / core talent.
// env: N, SECS, ONLY (comma list of config names), LOADOUT (default|reaction), REAL=1 keeps hero damage on
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
function makeAtCp(targetCp, level) {
  let lo = 0.05, hi = 40, e
  for (let i = 0; i < 26; i++) {
    const m = (lo + hi) / 2
    store.clear(); e = new GameEngine(); e.level = level
    for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
    for (const it of Object.values(e.equipment)) { it.atk = Math.round(it.atk * m); it.hp = Math.round(it.hp * m); it.def = Math.round(it.def * m) }
    e._recomputeMaxHp(true)
    if (e._computeStats().cp < targetCp) lo = m; else hi = m
  }
  return e
}
const LOADOUTS = {
  default: ['slash', 'nova', 'shield', 'heal', 'summon'],
  reaction: ['arc_chain', 'gravity_well', 'meteor', 'thunder_field', 'shield'],
  nosummon: ['slash', 'nova', 'shield', 'heal', 'whirl'],
  elemental: ['arc_chain', 'meteor', 'thunder_field', 'rift_pierce', 'shield'],
}
const CONFIGS = { base: {} }
for (const id of C.PASSIVE_LIBRARY.map((p) => p.id)) CONFIGS[id] = { passives: [id] }
for (const id of C.CORE_TALENTS.map((t) => t.id)) CONFIGS[id] = { core: id }
const names = (process.env.ONLY || Object.keys(CONFIGS).join(',')).split(',')
if (!names.includes('base')) names.unshift('base')
const LO = process.env.LOADOUT || 'default'
const N = Number(process.env.N || 4)
const SECS = Number(process.env.SECS || 60)
const ZONE = C.EXPLORE_ZONES[1]
const real = process.env.REAL === '1'
function build(cfg) {
  const e = makeAtCp(ZONE.recCp, 15)
  for (const s of C.SKILL_LIBRARY) { e.unlockedSkills[s.id] = true; e.skillLevels[s.id] = 1 }
  for (const p of C.PASSIVE_LIBRARY) e.unlockedPassives[p.id] = true
  for (const t of C.CORE_TALENTS) e.unlockedCoreTalents[t.id] = true
  e.loadout = [...(cfg.loadout || LOADOUTS[LO])]
  e.passives = [cfg.passives?.[0] || null, null, null]
  e.coreTalent = cfg.core || null
  e._syncActivePreset(); e._recomputeMaxHp(true)
  e._notify = () => {}
  e.enterExplore(ZONE.id)
  e._hazardDef = null // DPS measurement: no zone field hazards
  e.hazards = []
  e.mobs = []; e.telegraphs = []
  e.auto = true
  e._autoPlayStyle = 'afk'
  if (!real) e._damageHero = () => {}
  e.exp = -1e15
  return e
}
function single(cfg) {
  const e = build(cfg)
  const b = e._spawnMob('boss', 50, 40, { scaleMode: 'tower', floor: 5 })
  b.hp = b.maxHp = 1e13; e.mobs.push(b)
  e._spawnWave = () => {}
  for (let t = 0; t < SECS; t += 0.05) { e.update(0.05); if (e.mobs.length === 0 || !e.mobs[0].alive) break; e.waveState = 'combat'; e.mobs = e.mobs.filter((m) => m === b) }
  return (1e13 - b.hp) / SECS
}
function aoe(cfg) {
  const e = build(cfg)
  const HPK = Number(process.env.HPK || 5)
  let packs = 0
  const clampW = (v) => Math.min(88, Math.max(12, v))
  const spawn = () => {
    e.telegraphs = []
    const kinds = ['crawler', 'crawler', 'crawler', 'crawler', 'crawler', 'crawler', 'hound', 'hound', 'hound', 'archer', 'archer', 'crawler', 'crawler', 'hound']
    const mobs = []
    kinds.forEach((kind, i) => {
      const a = (i / kinds.length) * Math.PI * 2
      const r = 18 + (i % 3) * 5
      const m = e._spawnMob(kind, clampW(e.hero.x + Math.cos(a) * r), clampW(e.hero.y + Math.sin(a) * r), { scaleMode: 'explore' })
      m.hp = m.maxHp = m.maxHp * HPK
      mobs.push(m)
    })
    e.mobs = mobs
    e._packHp = mobs.reduce((s, m) => s + m.maxHp, 0)
  }
  e._updateWaveFlow = () => {}
  spawn()
  for (let t = 0; t < SECS; t += 0.05) {
    e.update(0.05)
    e.waveState = 'combat'
    if (e.mobs.every((m) => !m.alive)) { packs += 1; spawn() }
  }
  const partial = 1 - e.mobs.reduce((s, m) => s + (m.alive ? m.hp : 0), 0) / e._packHp
  return (packs + partial) / (SECS / 60)
}
const res = {}
for (const n of names) {
  let s = 0, a = 0
  for (let i = 0; i < N; i++) { s += single(CONFIGS[n]); a += aoe(CONFIGS[n]) }
  res[n] = { single: s / N, aoe: a / N }
}
const ref = res.base
console.log(`loadout ${LO}  N=${N} SECS=${SECS}`)
for (const n of names) console.log(n.padEnd(20), 'single dps', Math.round(res[n].single).toString().padStart(7), (res[n].single / ref.single).toFixed(2), '| packs/min', res[n].aoe.toFixed(2).padStart(7), (res[n].aoe / ref.aoe).toFixed(2))
