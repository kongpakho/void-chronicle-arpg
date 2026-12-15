// Regression tests for v7.3 architecture refactor & UX upgrades:
//   - Tick-scoped _computeStats() zero-drift cache
//   - Mythic craft pity (40% -> 60% -> 80% -> 100% guarantee) & save persistence
//   - Custom keybinds (rebind, conflict swap, Escape rejection, reset, persistence)
//   - Analog setMoveVector (Hub + Combat) & GamepadBridge safety
//   - Boss stagger-break camera zoom pulse + decay
//   - Extracted domain modules (deathRecap, achievements, cpReport)

import { GameEngine } from '../../src/game/engine.js'
import { DEFAULT_KEYBINDS, EXPLORE_ZONES } from '../../src/game/constants.js'
import { applySaveData, buildSavePayload } from '../../src/game/save.js'
import { GamepadBridge } from '../../src/game/gamepad.js'

let passed = 0
let failed = 0
function check(label, cond, extra = '') {
  if (cond) {
    passed += 1
    console.log(`  PASS  ${label}`)
  } else {
    failed += 1
    console.error(`  FAIL  ${label}${extra ? ` — ${extra}` : ''}`)
  }
}

function makeFreshEngine() {
  const e = new GameEngine()
  e._saveBlocked = true
  return e
}

console.log('--- m19: architecture refactor, stats cache, mythic pity, keybinds & controls ---')

// 1) Zero-drift tick-scoped _computeStats() cache
{
  const e = makeFreshEngine()
  e.enterExplore('frontier_obsidian')
  e._inTick = true
  e._tickStatsCache = null
  const s1 = e._computeStats()
  const s2 = e._computeStats()
  check('tick cache returns identical reference on unchanged tick state', s1 === s2)

  // Mutating bloodFuryTimer flips bitmask -> invalidates cache cleanly
  e._bloodFuryTimer = 4
  const sFury = e._computeStats()
  const sFuryUncached = e._computeStatsUncached()
  check('tick cache invalidates on _bloodFuryTimer', sFury !== s1 && sFury.atk === sFuryUncached.atk && sFury.def === sFuryUncached.def)

  // Dropping hero HP below 55% flips lowHp bits -> invalidates cleanly
  e.hero.hp = Math.max(1, Math.floor(e.hero.maxHp * 0.3))
  const sLow = e._computeStats()
  const sLowUncached = e._computeStatsUncached()
  check('tick cache invalidates on low HP threshold crossing', sLow !== sFury && sLow.cp === sLowUncached.cp)

  // Shield toggle invalidates cleanly
  e.hero.shield = 200
  const sSh = e._computeStats()
  const sShUncached = e._computeStatsUncached()
  check('tick cache invalidates on hero shield change', sSh !== sLow && sSh.dmgTakenMult === sShUncached.dmgTakenMult)

  // Outside tick, direct unit-test mutations always compute fresh
  e._inTick = false
  e._tickStatsCache = null
  const beforeCp = e._computeStats().cp
  e.slotEnhance.weapon = (e.slotEnhance.weapon || 0) + 2
  const afterCp = e._computeStats().cp
  check('outside tick, direct slotEnhance mutation immediately updates CP', afterCp > beforeCp, `${beforeCp} -> ${afterCp}`)
}

// 2) Mythic craft pity (40% -> 60% -> 80% -> 100% guaranteed) + save persistence
{
  const e = makeFreshEngine()
  const z1 = EXPLORE_ZONES[0]
  e.zoneProgress[z1.id].cleared = true
  e.gold = 9999999
  e.crystals = 9999999
  e.cores = 999
  e.materials[z1.trophyMaterial] = 20

  const c0 = e.getCraftCost(true)
  check('initial mythic craft rate is 40% with pity 0', c0.mythicRate === 40 && c0.mythicPity === 0, JSON.stringify({ rate: c0.mythicRate, pity: c0.mythicPity }))

  const origRandom = Math.random
  try {
    Math.random = () => 0.99 // always miss unless rate === 100%
    const r1 = e.craftEquipment('weapon', null, true)
    const c1 = e.getCraftCost(true)
    const r2 = e.craftEquipment('weapon', null, true)
    const c2 = e.getCraftCost(true)
    const r3 = e.craftEquipment('weapon', null, true)
    const c3 = e.getCraftCost(true)
    check('3 mythic misses climb pity 1->2->3 and rate 60->80->100',
      r1?.rarity === 'legendary' && c1.mythicPity === 1 && c1.mythicRate === 60 &&
      r2?.rarity === 'legendary' && c2.mythicPity === 2 && c2.mythicRate === 80 &&
      r3?.rarity === 'legendary' && c3.mythicPity === 3 && c3.mythicRate === 100
    )

    // Verify pity persists across save/load before 4th craft
    const saved = buildSavePayload(e)
    const e2 = makeFreshEngine()
    applySaveData(e2, saved)
    check('mythicCraftPity persists across save/load', e2.mythicCraftPity === 3 && e2.getCraftCost(true).mythicRate === 100)

    // 4th craft is guaranteed mythic even when random === 0.99, and resets pity to 0
    const r4 = e2.craftEquipment('weapon', null, true)
    check('4th mythic craft guarantees mythic and resets pity to 0', r4?.rarity === 'mythic' && e2.mythicCraftPity === 0, `${r4?.rarity}, pity=${e2.mythicCraftPity}`)
  } finally {
    Math.random = origRandom
  }
}

// 3) Custom keybinds: rebind, conflict swap, Escape rejection, persistence, reset
{
  const e = makeFreshEngine()
  check('default keybinds loaded', e.settings.keybinds.ult === DEFAULT_KEYBINDS.ult && e.settings.keybinds.dash === ' ')
  check('rebind ult to q succeeds', e.updateKeybind('ult', 'Q') === true && e.settings.keybinds.ult === 'q')
  check('conflict swap moves displaced key cleanly', e.updateKeybind('dash', 'q') === true && e.settings.keybinds.dash === 'q' && e.settings.keybinds.ult === ' ')
  check('Escape and modifier keys are rejected', e.updateKeybind('ult', 'Escape') === false && e.updateKeybind('ult', 'Shift') === false)

  const payload = buildSavePayload(e)
  const e2 = makeFreshEngine()
  applySaveData(e2, payload)
  check('custom keybinds persist across save/load', e2.settings.keybinds.dash === 'q' && e2.settings.keybinds.ult === ' ')

  e2.resetKeybinds()
  check('resetKeybinds restores defaults', e2.settings.keybinds.dash === ' ' && e2.settings.keybinds.ult === 'r')
}

// 4) Analog movement (setMoveVector) & GamepadBridge headless safety
{
  const e = makeFreshEngine()
  const startHubX = e.hero.x
  e.setMoveVector(1, 0)
  for (let i = 0; i < 10; i++) e.update(0.05)
  check('setMoveVector moves hero in Hub', e.hero.x > startHubX + 3, `${startHubX} -> ${e.hero.x}`)
  e.setMoveVector(0, 0)

  e.enterExplore('frontier_obsidian')
  const startCombatX = e.hero.x
  e.setMoveVector(-1, 0)
  for (let i = 0; i < 10; i++) e.update(0.05)
  check('setMoveVector moves hero in Combat', e.hero.x < startCombatX - 3, `${startCombatX} -> ${e.hero.x}`)
  e.setMoveVector(0, 0)

  const gp = new GamepadBridge()
  check('GamepadBridge.poll returns false safely in headless Node', gp.poll(e) === false)
}

// 5) Stagger-break zoom pulse & extracted domain modules (cpReport, achievements, deathRecap)
{
  const e = makeFreshEngine()
  const z1 = EXPLORE_ZONES[0]
  e.materials[z1.bossSigilCost ? Object.keys(z1.bossSigilCost)[0] : 'obsidian_shard'] = 9999
  for (const [k, v] of Object.entries(z1.bossSigilCost || {})) e.materials[k] = v * 2
  e.enterZoneBoss(z1.id)
  const boss = e.mobs.find((m) => m.kind === 'boss')
  check('zone boss spawned for break test', Boolean(boss))
  if (boss) {
    e._applyStaggerDamage(boss, boss.maxStagger + 10)
    check('boss stagger break triggers cameraZoomPulse == 1.0', e._cameraZoomPulse === 1.0, `pulse=${e._cameraZoomPulse}`)
    e.update(0.08)
    check('cameraZoomPulse decays smoothly on update', e._cameraZoomPulse < 1.0 && e._cameraZoomPulse > 0.5, `pulse=${e._cameraZoomPulse}`)
  }

  const report = e.getCpReport()
  const loadouts = e.getSetLoadouts()
  const achs = e.getAchievementList()
  const recap = e._buildDeathRecap({ name: '星艦審判長', attack: 'orbitalSweep' }, 420)
  check('extracted cpReport module works', report && report.cp > 0 && Array.isArray(report.parts))
  check('extracted setLoadouts module works', loadouts && Array.isArray(loadouts.options) && loadouts.options.length >= 1)
  check('extracted achievements module works', Array.isArray(achs) && achs.length === 12)
  check('extracted deathRecap module works', recap && recap.attack === '軌道雙光束' && recap.tip.includes('軌道雙光束'))
}

console.log(`\nResult: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
