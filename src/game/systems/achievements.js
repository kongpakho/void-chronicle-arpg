import { ACHIEVEMENTS, EXPLORE_ZONES } from '../constants.js'

/**
 * Evaluates all milestone achievements against live engine progression state.
 */
export function evaluateAchievements(engine) {
  const kills = engine.statsTotals?.totalKills || 0
  const dodges = engine.statsTotals?.perfectDodges || 0
  const maxCombo = engine.statsTotals?.maxCombo || 0
  const zp = engine.zoneProgress || {}
  const totalEnh = engine.getTotalSlotEnhance()
  const runeCount = Object.values(engine.unlockedDualRunes || {}).filter((r) => r >= 1).length

  const progressOf = (id) => {
    switch (id) {
      case 'first_blood':
        return { cur: kills, goal: 50 }
      case 'slayer_1000':
        return { cur: kills, goal: 1000 }
      case 'perfect_dodger':
        return { cur: dodges, goal: 20 }
      case 'combo_sss':
        return { cur: maxCombo, goal: 50 }
      case 'clear_z1':
        return { cur: zp.frontier_obsidian?.cleared ? 1 : 0, goal: 1 }
      case 'clear_z2':
        return { cur: zp.frontier_azure?.cleared ? 1 : 0, goal: 1 }
      case 'clear_z3':
        return { cur: zp.frontier_crimson?.cleared ? 1 : 0, goal: 1 }
      case 'clear_all_zones':
        return { cur: EXPLORE_ZONES.filter((z) => zp[z.id]?.cleared).length, goal: EXPLORE_ZONES.length }
      case 'tower_10':
        return { cur: engine.highestTowerFloor || 0, goal: 10 }
      case 'tower_20':
        return { cur: engine.highestTowerFloor || 0, goal: 20 }
      case 'resonance_awake':
        return { cur: totalEnh, goal: 42 }
      case 'rune_collector':
        return { cur: runeCount, goal: 8 }
      default:
        return { cur: 0, goal: 1 }
    }
  }

  return ACHIEVEMENTS.map((def) => {
    const { cur, goal } = progressOf(def.id)
    const unlocked = cur >= goal
    const claimed = Boolean(engine.claimedAchievements?.[def.id])
    return {
      ...def,
      progress: Math.min(cur, goal),
      rawProgress: cur,
      goal,
      unlocked,
      claimed,
      claimable: unlocked && !claimed,
    }
  })
}
