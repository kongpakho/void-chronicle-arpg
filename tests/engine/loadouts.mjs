// Loadout balance: single-target DPS vs a boss dummy and AoE clear rate under auto-battle.
// env: N (repetitions, default 4), SECS (default 60), LV (skill level, default 1), ONLY (comma list of loadout names), STYLE
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = process.env.BASE || new URL('../../src/game/', import.meta.url).href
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
export const LOADOUTS = {
  default: ['slash', 'nova', 'shield', 'heal', 'summon'],
  reaction: ['arc_chain', 'gravity_well', 'meteor', 'thunder_field', 'shield'],
  melee: ['whirl', 'rift_pierce', 'blade_orbit', 'shield', 'heal'],
  caster: ['meteor', 'nova', 'thunder_field', 'decoy', 'shield'],
  support: ['slash', 'whirl', 'blood_fury', 'sanctuary', 'summon'],
  mixed: ['slash', 'parry', 'arc_chain', 'meteor', 'heal'],
}
if (process.env.TUNE) { const t = JSON.parse(process.env.TUNE); for (const id of Object.keys(t)) Object.assign(id === 'TUNING' ? C.SKILL_TUNING : C.SKILL_MAP[id], t[id]) }
const names = (process.env.ONLY || Object.keys(LOADOUTS).join(',')).split(',')
const N = Number(process.env.N || 4)
const SECS = Number(process.env.SECS || 60)
const LV = Number(process.env.LV || 1)
const ZONE = C.EXPLORE_ZONES[1]

function build(loadout) {
  const e = makeAtCp(ZONE.recCp, 15)
  for (const s of C.SKILL_LIBRARY) { e.unlockedSkills[s.id] = true; e.skillLevels[s.id] = LV }
  e.loadout = [...loadout]
  e._notify = () => {}
  e.enterExplore(ZONE.id)
  e._hazardDef = null // DPS measurement: no zone field hazards
  e.hazards = []
  e.mobs = []; e.telegraphs = []
  e._autoActive = () => true
  e._autoPlayStyle = process.env.STYLE || 'afk'
  e._damageHero = () => {}
  e.exp = -1e15
  return e
}
function single(loadout) {
  const e = build(loadout)
  const b = e._spawnMob('boss', 50, 40, { scaleMode: 'tower', floor: 5 })
  b.hp = b.maxHp = 1e13; e.mobs.push(b)
  e._spawnWave = () => {}
  for (let t = 0; t < SECS; t += 0.05) { e.update(0.05); if (e.mobs.length === 0 || !e.mobs[0].alive) break; e.waveState = 'combat'; e.mobs = e.mobs.filter((m) => m === b) }
  return (1e13 - b.hp) / SECS
}
function aoe(loadout) {
  const e = build(loadout)
  const HPK = Number(process.env.HPK || 5)
  let packs = 0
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
  const clampW = (v) => Math.min(88, Math.max(12, v))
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
  for (let i = 0; i < N; i++) { s += single(LOADOUTS[n]); a += aoe(LOADOUTS[n]) }
  res[n] = { single: s / N, aoe: a / N }
}
const ref = res[names[0]]
for (const n of names) console.log(n.padEnd(9), 'single dps', Math.round(res[n].single).toString().padStart(7), (res[n].single / ref.single).toFixed(2), '| packs/min', res[n].aoe.toFixed(2).padStart(7), (res[n].aoe / ref.aoe).toFixed(2))
const sv = names.map((n) => res[n].single), av = names.map((n) => res[n].aoe)
const spread = (a) => ((Math.max(...a) / Math.min(...a) - 1) * 100).toFixed(0) + '% spread (max/min)'
console.log('single:', spread(sv), '| aoe:', spread(av))
