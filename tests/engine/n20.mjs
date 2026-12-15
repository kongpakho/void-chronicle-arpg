// Regression tests for v7.4 polish:
//   - One-click bulk clean-up keeps unlocked items that would be an upgrade over the worn piece
//   - Preview reports how many upgrades it keeps
//   - Research (GUILD_BUFFS) bonus text matches the engine's real numbers
//   - Passive descriptions carry no leftover development tags

import { GameEngine } from '../../src/game/engine.js'
import { GUILD_BUFFS, PASSIVE_LIBRARY, generateItem, getItemPower } from '../../src/game/constants.js'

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

console.log('--- n20: bulk clean-up upgrade guard, research readout, text hygiene ---')

// 1) Bulk clean-up never sells an upgrade
{
  const e = makeFreshEngine()
  const worn = e.equipment.helm
  // A strong epic helm (upgrade) and a weak common helm (not an upgrade)
  let up = null
  for (let i = 0; i < 200 && !up; i += 1) {
    const it = generateItem(4, 'epic', 'helm')
    if (getItemPower(it) > getItemPower(worn)) up = it
  }
  const weak = { ...generateItem(1, 'common', 'helm'), atk: 0, hp: 0, def: 0, crit: 0, haste: 0, aspect: null, setId: null }
  weak.id = 'weak_helm_test'
  e.inventory = [up, weak]
  check('fixture: strong helm is an upgrade, weak helm is not', e._isGearUpgrade(up) && !e._isGearUpgrade(weak))

  const pv = e.previewBulkDispose({ mode: 'sell', maxRarity: 'epic' })
  check('preview counts only the non-upgrade', pv.count === 1, `count=${pv.count}`)
  check('preview reports 1 protected upgrade', pv.protectedUpgrades === 1, `kept=${pv.protectedUpgrades}`)

  const g0 = e.gold
  const res = e.bulkDisposeItems({ mode: 'sell', maxRarity: 'epic' })
  check('bulk sell disposes 1 item', res.count === 1 && e.gold > g0)
  check('the upgrade stays in the bag', e.inventory.length === 1 && e.inventory[0].id === up.id)

  // Once the upgrade is worn the old piece is no longer protected
  e.equipItem?.(up.id)
  const worn2 = e.equipment.helm
  check('equipItem wears the upgrade', worn2?.id === up.id)
  const old = e.inventory.find((it) => it.id === worn.id)
  if (old) check('the replaced piece is no longer guarded', !e._isGearUpgrade(old))
}

// 2) Research readout matches the engine
{
  const e = makeFreshEngine()
  const atk = GUILD_BUFFS.find((b) => b.id === 'atkAura')
  const crit = GUILD_BUFFS.find((b) => b.id === 'critArray')
  const loot = GUILD_BUFFS.find((b) => b.id === 'lootMatrix')
  check('all research buffs have bonusText', GUILD_BUFFS.every((b) => typeof b.bonusText === 'function'))

  const base = e._computeStats()
  e.guildBuffLevels.critArray = 4
  e._tickStatsCache = null
  const boosted = e._computeStats()
  const critGain = +(boosted.critChance - base.critChance).toFixed(2)
  check('critArray Lv.4 text says +6%', crit.bonusText(4).includes('+6%'), crit.bonusText(4))
  check('critArray Lv.4 engine crit gain is 6', Math.abs(critGain - 6) < 0.01 || boosted.critChance === 75, `gain=${critGain}`)

  e.guildBuffLevels.lootMatrix = 3
  const goldMult = e._getGoldDropMult()
  check('lootMatrix Lv.3 text says 星幣 +30%', loot.bonusText(3).includes('星幣 +30%'))
  check('lootMatrix Lv.3 engine gold mult is 1.3x in the hub', Math.abs(goldMult - 1.3) < 1e-9, `mult=${goldMult}`)
  check('atkAura Lv.10 text says 攻擊 +40%', atk.bonusText(10) === '攻擊 +40%')
}

// 3) No development-phase tags in player-facing passive text
{
  const bad = PASSIVE_LIBRARY.filter((p) => /期啟用|（[A-Z] 期/.test(p.desc || ''))
  check('no "(X 期啟用)" leftovers in passive descriptions', bad.length === 0, bad.map((p) => p.id).join(','))
}

console.log(`\nResult: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
