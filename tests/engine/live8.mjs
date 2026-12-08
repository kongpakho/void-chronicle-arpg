// Live explore kills/min vs idle.js, with / without AFK passives. env: MIN, N, ZONES, EFFS, CONFIGS (name:passives|core)
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const I = await import(base + 'idle.js')
if (process.env.TUNE) Object.assign(C.PASSIVE_TUNING, JSON.parse(process.env.TUNE))
function makeAtCp(targetCp, level) {
  let lo = 0.05, hi = 40, e
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2
    store.clear(); e = new GameEngine(); e.level = level
    for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
    for (const it of Object.values(e.equipment)) { it.atk = Math.round(it.atk * m); it.hp = Math.round(it.hp * m); it.def = Math.round(it.def * m) }
    e._recomputeMaxHp(true)
    if (e._computeStats().cp < targetCp) lo = m; else hi = m
  }
  return e
}
const MIN = Number(process.env.MIN || 4)
const N = Number(process.env.N || 3)
const lvlFor = { frontier_obsidian: 1, frontier_azure: 10, frontier_crimson: 18, frontier_emerald: 26 }
const zones = (process.env.ZONES || 'frontier_obsidian,frontier_azure,frontier_crimson,frontier_emerald').split(',')
const effs = (process.env.EFFS || '1').split(',').map(Number)
const cfgs = { none: {}, automation: { passives: ['automation'] }, scavenger: { passives: ['scavenger'] }, both: { passives: ['automation', 'scavenger'] }, glass: { core: 'glass_cannon' }, wolf: { core: 'lone_wolf', loadout: ['slash', 'nova', 'shield', 'heal', 'whirl'] }, night: { core: 'night_watch' }, affinity: { core: 'elemental_affinity' }, rcore: { core: 'resonance_core' } }
const names = (process.env.CONFIGS || 'none,automation,scavenger').split(',')
for (const zid of zones) {
  const zone = C.EXPLORE_ZONES.find((z) => z.id === zid)
  for (const eff of effs) {
    const rows = {}
    for (const n of names) {
      let kills = 0, mats = 0, deaths = 0, ratioK = 0, ratioM = 0
      for (let i = 0; i < N; i++) {
        const e = makeAtCp(zone.recCp * eff, lvlFor[zid])
        const cfg = cfgs[n]
        for (const p of C.PASSIVE_LIBRARY) e.unlockedPassives[p.id] = true
        for (const t of C.CORE_TALENTS) e.unlockedCoreTalents[t.id] = true
        e.passives = [cfg.passives?.[0] || null, cfg.passives?.[1] || null, null]
        e.coreTalent = cfg.core || null
        if (cfg.loadout) e.loadout = [...cfg.loadout]
        e._syncActivePreset(); e._recomputeMaxHp(true)
        e.exp = -1e12
        const stats = e._computeStats()
        e.enterExplore(zid); e.auto = true
        for (let t = 0; t < MIN * 60; t += 0.05) e.update(0.05)
        const fs = e.farmSession
        kills += fs.kills / MIN
        mats += ((fs.materials[zone.commonMaterial] || 0) + (fs.materials[zone.rareMaterial] || 0)) / MIN
        deaths += fs.deaths
        const afk = I.afkPassiveEffects(e.passives, e.coreTalent)
        const rate = I.estimateFarmRate({ cp: stats.cp, zone, killMult: afk.killMult, matMult: afk.matMult })
        ratioK += rate.kills / (fs.kills / MIN)
        ratioM += (rate.materials[zone.commonMaterial] + rate.materials[zone.rareMaterial]) / (((fs.materials[zone.commonMaterial] || 0) + (fs.materials[zone.rareMaterial] || 0)) / MIN)
      }
      rows[n] = { kpm: kills / N, mpm: mats / N, deaths: deaths / N, idleOverLiveK: ratioK / N, idleOverLiveM: ratioM / N }
    }
    const b = rows[names[0]]
    for (const n of names) console.log(`${zid} eff ${eff} ${n.padEnd(10)} live kpm ${rows[n].kpm.toFixed(1)} (x${(rows[n].kpm / b.kpm).toFixed(2)}) mats/min ${rows[n].mpm.toFixed(1)} (x${(rows[n].mpm / b.mpm).toFixed(2)}) deaths ${rows[n].deaths.toFixed(1)} | idle/live kills ${rows[n].idleOverLiveK.toFixed(2)} mats ${rows[n].idleOverLiveM.toFixed(2)}`)
  }
}
