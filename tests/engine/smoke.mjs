const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const { estimateFarmRate } = await import(base + 'idle.js')
const { EXPLORE_ZONES, EQUIP_SLOTS, getItemPower } = await import(base + 'constants.js')

const assert = (c, msg) => { if (!c) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('ok  -', msg) }
const run = (e, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) e.update(dt) }
const equipBest = (e) => {
  for (const s of EQUIP_SLOTS) {
    const cands = e.inventory.filter((i) => i.slot === s.key)
    const best = cands.sort((a, b) => getItemPower(b) - getItemPower(a))[0]
    if (best && getItemPower(best) > getItemPower(e.equipment[s.key])) e.equipItem(best.id)
  }
}

const e = new GameEngine()
console.log('starter cp', e._computeStats().cp, 'zones recCp', EXPLORE_ZONES.map((z) => z.recCp).join('/'))
assert(e.toggleAuto() === false && e.auto === false, 'toggleAuto refused in hub')
assert(e.enterExplore('frontier_azure') === false, 'zone 2 locked at start')
assert(e.enterExplore('frontier_obsidian') === true, 'enter zone 1')
assert(e.toggleAuto() === true, 'toggleAuto on in explore')

const MIN = Number(process.env.FARM_MIN || 12)
const t0 = { gold: e.gold, crystals: e.crystals, kills: e.statsTotals.totalKills }
run(e, MIN * 60)
const hud = e.getHudSnapshot()
const fs = hud.farmSession
console.log(`live ${MIN}min: kills ${fs.kills} exp ${fs.exp} gold ${fs.gold} crystals ${fs.crystals} items ${fs.items} deaths ${fs.deaths} mats`, fs.materials, 'level', e.level, 'wave', e.wave)
assert(fs.kills > 0 && Object.keys(fs.materials).length > 0, 'kills and materials go up')
const cp = e._computeStats().cp
const rate = estimateFarmRate({ cp: e._computeStats().cp, zone: EXPLORE_ZONES[0], lootLevel: 0 })
const scale = (MIN)
console.log('idle model for same time @cp', cp, ':', {
  kills: Math.round(rate.kills * scale), exp: Math.round(rate.exp * scale), gold: Math.round(rate.gold * scale),
  crystals: Math.round(rate.crystals * scale), items: Math.round((rate.itemRolls + rate.chestItemRolls) * scale),
  mats: Object.fromEntries(Object.entries(rate.materials).map(([k, v]) => [k, Math.round(v * scale)])),
})
const ratio = (a, b) => (b ? (a / b).toFixed(2) : 'n/a')
console.log('live/idle ratio kills', ratio(fs.kills, rate.kills * scale), 'gold', ratio(fs.gold, rate.gold * scale), 'exp', ratio(fs.exp, rate.exp * scale),
  'common', ratio(fs.materials.shard_obsidian || 0, rate.materials.shard_obsidian * scale), 'rare', ratio(fs.materials.core_storm || 0, rate.materials.core_storm * scale))

// Gear up and fight the zone 1 boss
e.returnToHub()
equipBest(e)
// spend gold on enhancement (cheap levels) on weapon/armor
for (let i = 0; i < 40; i++) {
  const slots = ['weapon', 'core', 'armor', 'helm', 'bracer', 'ring']
  const s = slots[i % slots.length]
  const info = e.getEnhanceInfo(s)
  if (info.canAfford && info.enhance < 6) e.enhanceSlot(s)
}
console.log('after gear-up: cp', e._computeStats().cp, 'gold', e.gold, 'crystals', e.crystals, 'mats', e.materials, 'enh', EQUIP_SLOTS.map((s) => e.equipment[s.key].enhance).join(','))
const info = e.getZoneBossInfo('frontier_obsidian')
console.log('zone boss info', info)
console.log('sigil affordable from farming alone:', info.canAfford)
// Use the auto AI as a stand-in for decent manual play in the boss fight
const tries = []
for (let attempt = 0; attempt < 3; attempt++) {
  if (attempt > 0 || !e.getZoneBossInfo('frontier_obsidian').canAfford) e._addMaterials(EXPLORE_ZONES[0].bossSigilCost)
  assert(e.enterZoneBoss('frontier_obsidian'), `enter zone boss (attempt ${attempt + 1})`)
  assert(e.toggleAuto() === false, 'toggleAuto refused in zone boss')
  e._autoActive = () => true; e._autoPlayStyle = process.env.STYLE || 'expert'
  let t = 0
  while (t < 240 && e.waveState === 'combat') { e.update(0.05); t += 0.05 }
  delete e._autoActive
  const boss = e.mobs.find((m) => m.kind === 'boss')
  tries.push({ result: e.waveState, seconds: Math.round(t), bossHpLeft: boss ? Math.round((boss.hp / boss.maxHp) * 100) + '%' : 'n/a' })
  if (e.waveState === 'cleared') break
  e.returnToHub()
}
console.log('zone boss attempts (auto AI as manual stand-in):', tries)
if (e.waveState !== 'cleared') {
  // force a clear to test the clear path
  e._addMaterials(EXPLORE_ZONES[0].bossSigilCost)
  e.enterZoneBoss('frontier_obsidian')
  for (const m of [...e.mobs]) if (m.alive) e._handleMobDeath(m)
  e.update(0.05)
}
assert(e.waveState === 'cleared', 'zone boss cleared')
console.log('lastClearSummary', { ...e.lastClearSummary, trophyItem: e.lastClearSummary.trophyItem?.name })
assert(e.getHudSnapshot().zoneProgress.frontier_azure.unlocked, 'zone 2 unlocked after clear')
e.returnToHub()

// crafting & enhance sinks
const setCost = e.getCraftCost(false, 'storm')
console.log('craft storm cost', setCost)
const mythicCost = e.getCraftCost(true, null)
console.log('craft mythic cost', mythicCost)
e.gold += 100000; e.crystals += 10000; e.cores += 5; e.inventory.length = 0
e._addMaterials({ core_storm: 25 }) // farm RNG: 12 min gives 75-90 rare, the sigil takes 60 (made deterministic)
const stormBefore = e.materials.core_storm || 0, trophyBefore = e.materials.trophy_forgelord || 0
assert(Boolean(e.craftEquipment('weapon', 'storm', false)), 'targeted set craft spends rare mats')
assert(Boolean(e.craftEquipment('ring', null, true)) && e.materials.core_storm === stormBefore - 20 && (e.materials.trophy_forgelord || 0) === trophyBefore - 1, 'set craft spent 20 rare, mythic craft spent 1 trophy')
e.equipment.weapon.enhance = 10
const enh = e.getEnhanceInfo('weapon')
console.log('enhance +11 info materials', enh.materials, 'canAfford', enh.canAfford)
e._addMaterials({ shard_obsidian: 25 })
e.gold += 1e5; e.crystals += 1e4
const before = e.materials.core_storm || 0
assert(e.exchangeMaterial('shard_obsidian') && (e.materials.core_storm || 0) === before + 1, 'material exchange 10→1')

// Background reward
e.enterExplore('frontier_obsidian'); if (!e.auto) e.toggleAuto()
e.setPageHidden(true)
assert(e._hiddenAt != null, 'hidden while farming records timestamp')
const killsBefore = e.farmSession.kills
run(e, 5)
assert(e.farmSession.kills === killsBefore, 'no live sim while hidden')
e._hiddenAt -= 30 * 60 * 1000
e.setPageHidden(false)
const bg = e.getHudSnapshot().pendingOfflineReward
console.log('background 30min reward', bg && { ...bg, items: bg.items.length })
assert(bg && bg.source === 'background' && bg.kills > 0, 'background reward queued')
const claimed = e.claimOfflineReward()
assert(claimed && !e.pendingOfflineReward, 'background reward claimed')

// Offline reward: save while farming, fake lastSeen 3h ago, reload
e._saveState()
const raw = JSON.parse(store.get('void_chronicle_save_v5'))
assert(raw.afkState && raw.afkState.zoneId === 'frontier_obsidian', 'afkState saved while farming')
raw.lastSeen = Date.now() - 3 * 3600 * 1000
store.set('void_chronicle_save_v5', JSON.stringify(raw))
const e2 = new GameEngine()
const h2 = e2.getHudSnapshot()
console.log('offline 3h reward', h2.pendingOfflineReward && { ...h2.pendingOfflineReward, items: h2.pendingOfflineReward.items.length, sampleItem: h2.pendingOfflineReward.items[0] })
assert(h2.pendingOfflineReward && h2.pendingOfflineReward.source === 'offline', 'offline reward on load')
assert(h2.pendingOfflineReward.effectiveSeconds < h2.pendingOfflineReward.seconds, 'reduced rate after 2h')
assert(h2.canResumeAfk && h2.afkZoneId === 'frontier_obsidian', 'can resume AFK')
const reraw = JSON.parse(store.get('void_chronicle_save_v5'))
assert(!reraw.afkState && reraw.pendingOfflineReward, 'no double payout: afkState cleared, reward persisted')
const e3 = new GameEngine()
assert(e3.pendingOfflineReward && e3.pendingOfflineReward.kills === e2.pendingOfflineReward.kills, 'pending reward survives reload, not recomputed')
const lv = e3.level
e3.claimOfflineReward()
console.log('claimed offline: level', lv, '->', e3.level, 'inventory', e3.inventory.length, '/', e3.maxInventory)
assert(e3.resumeAfk() && e3._autoActive(), 'resumeAfk enters zone with auto')

// v3 migration
store.clear()
store.set('void_chronicle_save_v3', JSON.stringify({ level: 20, gold: 999, equipment: e.equipment, auto: true }))
const e4 = new GameEngine()
console.log('v3 migrated: level', e4.level, 'gold', e4.gold, 'cp', e4._computeStats().cp, 'zoneProgress', JSON.stringify(e4.getHudSnapshot().zoneProgress))
assert(e4.level === 20 && store.has('void_chronicle_save_v5'), 'v3 → v5 chain')

// HUD
const json = JSON.stringify(e3.getHudSnapshot())
assert(json.length > 1000, `HUD snapshot serializes (${json.length} bytes)`)
for (const k of ['materials', 'zoneProgress', 'autoAllowed', 'farmSession', 'pendingOfflineReward', 'canResumeAfk', 'afkZoneId', 'zoneBossInfo']) {
  assert(k in e3.getHudSnapshot(), `hud.${k}`)
}
console.log('done, exitCode', process.exitCode || 0)
