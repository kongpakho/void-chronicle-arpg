// Item art: each base item (the noun at the end of an item name, ITEM_NOUNS in constants.js)
// maps to its own Game-icons.net SVG (CC BY 3.0, see CREDITS.md). Names are matched by
// suffix, so old saves and set-prefixed names ("星雷·太初光刃") resolve without migration.

const ITEM_BASE_ICONS = {
  weapon: {
    光刃: 'item_w_energy',
    星蝕劍: 'item_w_rune',
    裁決巨劍: 'item_w_great',
    斬星刃: 'item_w_crescent',
    相位鐮刀: 'item_w_scythe',
    裂空長槍: 'item_w_spear',
    虛空戰斧: 'item_w_axe',
    雙子星刃: 'item_w_twin',
  },
  helm: {
    觀測盔: 'item_h_astro',
    星冕: 'item_h_crown',
    折躍頭罩: 'item_h_hood',
    神域王冠: 'item_h_imperial',
    獸角戰盔: 'item_h_horned',
    機甲面罩: 'item_h_mecha',
    守望重盔: 'item_h_heavy',
    星武兜鍪: 'item_h_samurai',
  },
  armor: {
    戰鎧: 'item_a_chest',
    星紋胸甲: 'item_a_layered',
    聖域外裝: 'item_a_cape',
    星神聖鎧: 'item_a_heart',
    棘刺戰甲: 'item_a_spiked',
    獵影皮甲: 'item_a_leather',
    秘紋法袍: 'item_a_robe',
    巨像重甲: 'item_a_shoulder',
  },
  bracer: {
    脈衝腕甲: 'item_b_bracers',
    裂隙護手: 'item_b_gauntlet',
    迴響護腕: 'item_b_bracer',
    天罰臂鎧: 'item_b_mailed',
    雷神拳套: 'item_b_thor',
    霜握手套: 'item_b_winter',
    破甲拳甲: 'item_b_punch',
    織星手套: 'item_b_gloves',
  },
  ring: {
    星核指環: 'item_r_power',
    共鳴戒: 'item_r_diamond',
    學徒戒: 'item_r_diamond',
    蒼穹印戒: 'item_r_globe',
    永恆星環: 'item_r_orb',
    永霜指環: 'item_r_frozen',
    誓約之戒: 'item_r_engage',
    星輝墜飾: 'item_r_pendant',
    星鏈護符: 'item_r_chain',
  },
  core: {
    異界核心: 'item_c_atom',
    反應爐: 'item_c_reactor',
    星脈心核: 'item_c_battery',
    奇點爐心: 'item_c_planet',
    浮晶聚能核: 'item_c_crystal',
    不穩定星珠: 'item_c_unstable',
    凝神星球: 'item_c_focus',
    龍魂寶珠: 'item_c_dragon',
  },
}

// Longest suffix first so "黎明反應爐" and "微光反應爐" both land on 反應爐.
const SUFFIXES = Object.fromEntries(
  Object.entries(ITEM_BASE_ICONS).map(([slot, map]) => [
    slot,
    Object.keys(map).sort((a, b) => b.length - a.length),
  ])
)

const cache = new Map()

export function itemIconName(item) {
  if (!item) return null
  const slot = item.slot
  const name = String(item.name || '').replace(/\s*\+\d+$/, '')
  const key = `${slot}|${name}`
  if (cache.has(key)) return cache.get(key)
  const map = ITEM_BASE_ICONS[slot]
  let icon = null
  if (map) {
    const hit = SUFFIXES[slot].find((suffix) => name.endsWith(suffix))
      || SUFFIXES[slot].find((suffix) => name.includes(suffix))
    if (hit) icon = map[hit]
  }
  const result = icon || (slot ? `slot_${slot}` : null)
  cache.set(key, result)
  return result
}

// Monster icons (codex chips, zone cards, target frame).
export function mobIconName(kind) {
  return kind ? `mob_${kind}` : null
}
