const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const sets = ['storm', 'blood', 'bastion', 'fleet']
const aspects = ['chain_lightning', 'meteor_proc', 'execute', 'frost_shatter', 'dash_bomb', 'nova_echo', 'sentinel_overdrive']
let reactions = {}, statusSeen = {}, maxStacks = {}
for (const setId of sets) {
  for (const rune2 of ['default', 'black_hole', 'thunder_field']) {
    store.clear()
    const e = new GameEngine()
    for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
    const slots = Object.keys(e.equipment)
    slots.forEach((sl, i) => { e.equipment[sl].setId = i < 4 ? setId : null; e.equipment[sl].atk *= 3; e.equipment[sl].hp *= 3; e.equipment[sl].def *= 3 })
    e.equipment.weapon.aspect = aspects[(sets.indexOf(setId) * 3 + ['default', 'black_hole', 'thunder_field'].indexOf(rune2)) % aspects.length]
    e.level = 15; e._recomputeMaxHp(true)
    e.skillRunes.shield = 'flame_thorns'; e.unlockedSkills.gravity_well = e.unlockedSkills.thunder_field = e.unlockedSkills.blade_orbit = true; e.loadout = ['slash', rune2 === 'black_hole' ? 'gravity_well' : rune2 === 'thunder_field' ? 'thunder_field' : 'nova', 'shield', 'heal', setId === 'fleet' ? 'blade_orbit' : 'summon']
    e.unlockedRunes = e.unlockedRunes || {}
    e.enterExplore('frontier_azure'); e.auto = true
    const origVfx = e._spawnVfx.bind(e)
    e._spawnVfx = (v) => { if (v.type === 'reaction') reactions[v.reaction] = (reactions[v.reaction] || 0) + 1; return origVfx(v) }
    for (let t = 0; t < 240; t += 0.05) {
      e.update(0.05)
      for (const m of e.mobs) {
        if (!Number.isFinite(m.hp) || !Number.isFinite(m.x)) throw new Error('NaN mob ' + setId)
        for (const k of Object.keys(m.statuses)) { statusSeen[k] = (statusSeen[k] || 0) + 1; maxStacks[k] = Math.max(maxStacks[k] || 0, m.statuses[k].stacks) }
        if (m.frozenTimer > 0) statusSeen.frozen = (statusSeen.frozen || 0) + 1
      }
      if (e.hero.isDead) e.revive && e.revive()
    }
    console.log(setId, rune2, e.equipment.weapon.aspect, 'kills', e.farmSession.kills, 'hp ok', Number.isFinite(e.hero.hp))
  }
}
console.log('reactions', reactions, 'status samples', statusSeen, 'max stacks', maxStacks)
// tower with blessings
store.clear()
{
  const e = new GameEngine()
  e.blessings = { ember_core: 2, storm_conduit: 1, deep_freeze: 1, chain_catalyst: 2, crit_storm: 1 }
  e.equipment.weapon.atk *= 6
  e._recomputeMaxHp(true)
  e.highestTowerFloor = 9
  e.enterTower ? e.enterTower(10) : null
  console.log('tower', e.stageModeId)
  for (let t = 0; t < 60; t += 0.05) e.update(0.05)
  console.log('tower ok', e.mobs.map((m) => m.kind + ':' + (m.affinityId || '-')).join(','))
}
