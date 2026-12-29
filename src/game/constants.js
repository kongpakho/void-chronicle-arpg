export const WORLD_BOUNDS = {
  minX: 6,
  maxX: 94,
  minY: 12,
  maxY: 88,
}

export function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}

export function worldToScreen(wx, wy, width, height, camera = { x: 50, y: 50 }) {
  return {
    x: ((wx - camera.x + 50) / 100) * width,
    y: ((wy - camera.y + 50) / 100) * height,
  }
}

export function screenToWorld(sx, sy, width, height, camera = { x: 50, y: 50 }) {
  return {
    x: camera.x + (sx / Math.max(1, width)) * 100 - 50,
    y: camera.y + (sy / Math.max(1, height)) * 100 - 50,
  }
}

// ============================================================================
// HUB SANCTUARY STATIONS (Interactive NPC / Facilities in Safe Hub)
// ============================================================================
export const HUB_STATIONS = [
  {
    id: 'portal',
    panel: '傳送門',
    name: '星界傳送門',
    sub: '出擊探索 / 深淵高塔 / 限時試煉',
    icon: '🌀',
    color: '#72ebff',
    x: 50,
    y: 26,
    radius: 9,
  },
  {
    id: 'blacksmith',
    panel: '鍛造',
    name: '星穹鍛造爐',
    sub: '強化突破 / 定向打造 / 詞綴重鑄',
    icon: '⚒',
    color: '#ff9d5c',
    x: 24,
    y: 46,
    radius: 7.5,
  },
  {
    id: 'merchant',
    panel: '商店',
    name: '星港交易所',
    sub: '戰鬥合劑 / 盲盒 / 擴充背包',
    icon: '⚖',
    color: '#ffd670',
    x: 27,
    y: 72,
    radius: 7.5,
  },
  {
    id: 'trainer',
    panel: '技能',
    name: '星靈導師',
    sub: '解鎖流派符文 / 技能升級 / 洗點',
    icon: '✦',
    color: '#c47dff',
    x: 76,
    y: 46,
    radius: 7.5,
  },
  {
    id: 'bounty',
    panel: '懸賞',
    name: '懸賞看板',
    sub: '接取任務 / 領取星幣與星淵核心',
    icon: '📜',
    color: '#71e0a0',
    x: 73,
    y: 72,
    radius: 7.5,
  },
]

// ============================================================================
// ZONE THEMES & 4 OPEN-FRONTIER EXPLORATION ZONES (Targeted Set Farming)
// ============================================================================
export const ZONE_THEMES = [
  {
    id: 'obsidian-rift',
    name: '紫曜裂谷',
    sector: 'SECTOR 07',
    bg: '#080c1c',
    nebulaA: '#282c68',
    nebulaB: '#532d7a',
    gridA: '#927fd4',
    gridB: '#5cd7ec',
    riftA: '#aa6bff',
    riftB: '#f08dff',
    riftC: '#57dbf0',
    crystalPalette: ['#9f75ff', '#74e1ff', '#c27cff', '#5ae0ed'],
  },
  {
    id: 'azure-fault',
    name: '蒼穹斷層',
    sector: 'SECTOR 11',
    bg: '#070f21',
    nebulaA: '#1d4473',
    nebulaB: '#2d5f78',
    gridA: '#64a9ec',
    gridB: '#f2c86b',
    riftA: '#5bc7ff',
    riftB: '#ffcf76',
    riftC: '#8bf5e2',
    crystalPalette: ['#5ed0ff', '#f5cb73', '#84f3e0', '#6d9dff'],
  },
  {
    id: 'crimson-abyss',
    name: '緋紅星淵',
    sector: 'SECTOR 19',
    bg: '#130816',
    nebulaA: '#541b40',
    nebulaB: '#7a2540',
    gridA: '#da6493',
    gridB: '#956eff',
    riftA: '#ff5d8e',
    riftB: '#ff9c6e',
    riftC: '#b774ff',
    crystalPalette: ['#ff6899', '#ff9d6b', '#ba74ff', '#ffd27a'],
  },
  {
    id: 'emerald-ruins',
    name: '翡翠星遺',
    sector: 'SECTOR 24',
    bg: '#071416',
    nebulaA: '#184e4c',
    nebulaB: '#2d5940',
    gridA: '#57d4a5',
    gridB: '#e8d074',
    riftA: '#56e8a6',
    riftB: '#8af7ff',
    riftC: '#f0ce73',
    crystalPalette: ['#62eba8', '#7beeff', '#f2cf72', '#49c89f'],
  },
]

export function getZoneTheme(index = 1) {
  return ZONE_THEMES[(Math.max(1, index) - 1) % ZONE_THEMES.length]
}

export const EXPLORE_ZONES = [
  {
    id: 'frontier_obsidian',
    unlockAfter: null,
    commonMaterial: 'shard_obsidian',
    rareMaterial: 'core_storm',
    trophyMaterial: 'trophy_forgelord',
    bossSigilCost: { shard_obsidian: 600, core_storm: 60 },
    eliteName: '鑄王先鋒',
    themeIndex: 1,
    tier: 1,
    name: '紫曜外圍荒野',
    recLevel: 'Lv.1 - 8',
    recCp: 1100,
    targetSet: null,
    qualityLabel: '全套裝 · 普通～史詩（低傳說率）',
    qualityColor: '#5ed8ff',
    color: '#9f75ff',
    desc: '裂界邊緣地帶，出沒爬獸、獵犬與會自爆的爆裂爬獸，孢囊巢不斷孵出幼獸；全系列 8 大套裝皆可掉落，適合初期開荒與部位強化起步。',
    mobs: ['crawler', 'hound', 'archer', 'bomber'],
    // early content: extra spawns on normal waves + wave events (EXPLORE_WAVE_EVENTS)
    specialMobs: [{ kind: 'spore_nest', chance: 0.4, minWave: 2 }],
    waveEvents: ['ambush', 'nest_cluster', 'imp_rush', 'elite_duo'],
    bossId: 'forgelord',
    goldBonus: 1.0,
    dropTier: 1,
  },
  {
    id: 'frontier_azure',
    unlockAfter: 'frontier_obsidian',
    commonMaterial: 'quartz_azure',
    rareMaterial: 'seal_arbiter',
    trophyMaterial: 'trophy_arbiter',
    bossSigilCost: { quartz_azure: 900, seal_arbiter: 90 },
    eliteName: '審判前哨',
    themeIndex: 2,
    tier: 2,
    name: '蒼穹斷層遺跡',
    recLevel: 'Lv.8 - 16',
    recCp: 2300,
    targetSet: null,
    qualityLabel: '全套裝 · T3 史詩為主（傳說 10% / 開放神話）',
    qualityColor: '#c47dff',
    color: '#5bc7ff',
    desc: '殘響守衛、遠距狙擊與撞牆衝鋒者盤據的高壓遺跡，全套裝掉落品質躍升至 T3 並開放高機率傳說與神話。',
    mobs: ['hound', 'guardian', 'charger', 'sniper'],
    specialMobs: [{ kind: 'archer', chance: 0.45, minWave: 1 }],
    waveEvents: ['ambush', 'charge_line', 'imp_rush', 'elite_duo'],
    bossId: 'arbiter',
    goldBonus: 1.05,
    dropTier: 3,
  },
  {
    id: 'frontier_crimson',
    unlockAfter: 'frontier_azure',
    commonMaterial: 'blood_crystal',
    rareMaterial: 'devourer_fang',
    trophyMaterial: 'trophy_devourer',
    bossSigilCost: { blood_crystal: 1200, devourer_fang: 120 },
    eliteName: '噬星幼體',
    themeIndex: 3,
    tier: 3,
    name: '緋紅星淵裂口',
    recLevel: 'Lv.16 - 26',
    recCp: 4000,
    targetSet: null,
    qualityLabel: '全套裝 · T6 高機率傳說（18%）與神話（5%）',
    qualityColor: '#ffc966',
    color: '#ff5d8e',
    desc: '狂暴敵群盤踞的星淵前線，敵人攻勢兇猛，全系列套裝皆以 T6 高品質與高傳說／神話機率產出。',
    mobs: ['crawler', 'hound', 'guardian', 'warden'],
    specialMobs: [{ kind: 'bomber', chance: 0.45, minWave: 1 }],
    waveEvents: ['ambush', 'crimson_snipers', 'imp_rush', 'elite_duo'],
    bossId: 'devourer',
    goldBonus: 1.45,
    dropTier: 6,
  },
  {
    id: 'frontier_emerald',
    unlockAfter: 'frontier_crimson',
    commonMaterial: 'hull_alloy',
    rareMaterial: 'ship_chip',
    trophyMaterial: 'trophy_flagship',
    bossSigilCost: { hull_alloy: 1500, ship_chip: 150 },
    eliteName: '旗艦護衛艦',
    themeIndex: 4,
    tier: 4,
    name: '翡翠古星艦骸',
    recLevel: 'Lv.26+',
    recCp: 6500,
    targetSet: null,
    qualityLabel: '全套裝 · T10 精良保底・高傳說（28%）＆神話（12%）',
    qualityColor: '#ff5e95',
    color: '#56e8a6',
    desc: '古代星艦核心廢墟，不再掉落普通白裝，全 8 大套裝以最高 T10 數值與極高傳說／神話機率爆發產出！',
    mobs: ['hound', 'guardian', 'archer', 'warden'],
    specialMobs: [{ kind: 'sniper', chance: 0.4, minWave: 1 }, { kind: 'charger', chance: 0.35, minWave: 2 }],
    waveEvents: ['void_phalanx', 'charge_line', 'imp_rush', 'elite_duo'],
    bossId: 'flagship',
    goldBonus: 1.35,
    dropTier: 10,
  },
]

export const ECLIPSE_TRIAL = {
  id: 'eclipse', name: '星蝕突圍', badge: 'ECLIPSE', icon: '◐', color: '#ffd79b',
  entryGold: 0, duration: 90,
  desc: '穿越三座戰場，逐波挑選星印。完美閃避會引落星隕，限時內消滅頭目及其援軍！',
  rewardHint: '頭目寶箱 · 星幣與星晶 · 個人紀錄',
}

export const EXPEDITION = {
  id:'expedition', name:'裂隙遠征', badge:'RIFT', icon:'✧', color:'#8dffea', duration:180, entryGold:0,
  desc:'穿越四重深境。每次清場後，在回復生命與挑戰強敵之間選擇，集齊三枚星印再迎戰首領。',
  rewardHint:'通關獲 1000 星幣、150 星晶。選兩次險途可額外獲得核心。',
}

export const TRIAL_MODES = [
  EXPEDITION,
  ECLIPSE_TRIAL,
  {
    id: 'survival',
    name: '30秒狂潮試煉',
    badge: 'SURVIVAL',
    icon: '⏱',
    color: '#6ceeff',
    entryGold: 1200,
    duration: 30,
    desc: '在不斷湧入的菁英怪潮中存活 30 秒，依擊殺數發放巨額星幣與高階裝備！',
    rewardHint: '海量經驗 · 連殺星幣與星晶',
  },
  {
    id: 'treasure',
    name: '星穹財寶秘境',
    badge: 'VAULT',
    icon: '💎',
    color: '#ffd670',
    entryGold: 3000,
    duration: 24,
    desc: '消耗星幣開啟秘境傳送門！限時 24 秒追殺高速虛空星盜與開啟黃金秘寶箱！',
    rewardHint: '裝備噴泉 · 極高傳說/神話機率',
  },
  {
    id: 'boss_rush',
    name: '深淵首領限時強襲',
    badge: 'BOSS TRIAL',
    icon: '☠',
    color: '#ff5e8e',
    entryGold: 2200,
    duration: 60,
    desc: '限時 60 秒內擊倒強化深淵頭目！考驗流派爆發與閃避操作，通關必獲【星淵核心】！',
    rewardHint: '必掉 ❖ 星淵核心 ×2 · 傳說/神話裝備',
  },
]

export const STAGE_MODES = {
  expedition: EXPEDITION,
  eclipse: ECLIPSE_TRIAL,
  hub: { id: 'hub', name: '星墜觀測據點', badge: 'SANCTUARY', icon: '🏰', color: '#ffd670', desc: '安全整備據點' },
  explore: { id: 'explore', name: '自由探索區', badge: 'FRONTIER', icon: '🗺', color: '#71e0a0', desc: '可開啟自動戰鬥掛機，刷取區域素材與流派套裝；離線與背景分頁也會累積收益。' },
  tower: { id: 'tower', name: '無盡深淵高塔', badge: 'TOWER', icon: '🗼', color: '#b17bff', desc: '層層遞上的高壓挑戰，每 5 層鎮守頭目並掉落星淵核心！' },
  survival: { id: 'survival', name: '30秒狂潮試煉', badge: 'TRIAL', icon: '⏱', color: '#6ceeff', desc: '限時生存清怪計分挑戰。' },
  treasure: { id: 'treasure', name: '星穹財寶秘境', badge: 'VAULT', icon: '💎', color: '#ffd670', desc: '限時追擊虛空星盜與開啟秘寶箱！' },
  zone_boss: { id: 'zone_boss', name: '區域討伐戰', badge: 'BOSS HUNT', icon: '⚔', color: '#ff9d5c', desc: '消耗討伐印記親手挑戰區域頭目，首次擊破開放下一區域！' },
  boss_rush: { id: 'boss_rush', name: '首領限時強襲', badge: 'BOSS TRIAL', icon: '☠', color: '#ff5e8e', desc: '限時 60 秒正面討伐強化深淵頭目！' },
}

// ============================================================================
// GEAR v7: 8 BUILD ARCHETYPE GEAR SETS + TOTAL SLOT ENHANCEMENT RESONANCE TIERS
// ============================================================================
export const SET_RESONANCE_TIERS = [
  {
    tier: 1,
    minTotal: 12,
    name: '共鳴 I',
    short: 'I階',
    color: '#72ebff',
    desc: '6 部位總強化達 +12：強化 2 件套核心數值，並減半 2 件負面代價。',
  },
  {
    tier: 2,
    minTotal: 24,
    name: '共鳴 II',
    short: 'II階',
    color: '#c47dff',
    desc: '6 部位總強化達 +24：強化 4 件套核心機制與聯動觸發。',
  },
  {
    tier: 3,
    minTotal: 42,
    name: '完全覺醒',
    short: '覺醒',
    color: '#ffd670',
    desc: '6 部位總強化達 +42：移除 4 件負面代價，解鎖終極套裝覺醒特效！',
  },
]

export function getSetResonanceTier(totalSlotEnhance = 0) {
  let tier = 0
  for (const def of SET_RESONANCE_TIERS) {
    if ((totalSlotEnhance || 0) >= def.minTotal) tier = def.tier
  }
  return tier
}

export const GEAR_SETS = {
  storm: {
    id: 'storm',
    name: '星雷套裝',
    short: '星雷',
    icon: '⚡',
    color: '#6ceeff',
    twoPiece: '2件：「感電」放電傷害 +40%、技能傷害 +10%（代價：最大生命 -8%）',
    fourPiece: '4件：對「感電」目標暴擊時直接觸發「超載」（不需要灼燒）；移動速度 +15%（代價：防禦力 -15%）',
    res1: '共鳴 I（總強化 +12）：2 件生命代價減半（-4%），感電放電傷害額外 +25%',
    res2: '共鳴 II（總強化 +24）：4 件觸發「超載」額外回復 +6 共鳴，放電目標 +1',
    res3: '覺醒 III（總強化 +42）：移除 4 件防禦代價；技能傷害再 +12%、對感電目標暴擊率 +12%',
  },
  blood: {
    id: 'blood',
    name: '血蝕套裝',
    short: '血蝕',
    icon: '🩸',
    color: '#ff5e8e',
    twoPiece: '2件：「灼燒」層數上限 +2、攻擊吸血 +5%（代價：護盾強度 -25%）',
    fourPiece: '4件：生命低於 55% 時，「引爆」與「融解」傷害 +60%（代價：受到傷害 +12%）',
    res1: '共鳴 I（總強化 +12）：2 件護盾代價減半（-12.5%），灼燒傷害 +25%',
    res2: '共鳴 II（總強化 +24）：4 件低血門檻放寬至 70%，攻擊吸血額外 +3%',
    res3: '覺醒 III（總強化 +42）：移除 4 件承傷代價；「引爆」與「融解」傷害再 +30%，暴擊回復 2% 最大生命',
  },
  bastion: {
    id: 'bastion',
    name: '聖域套裝',
    short: '聖域',
    icon: '🛡',
    color: '#71e0a0',
    twoPiece: '2件：最大生命 +22%、護盾強度 +30%（代價：移動速度 -8%）',
    fourPiece: '4件：施放防禦技能時對周圍敵人施加 2 層「凍結」，破韌效率 +45%（代價：暴擊傷害 -18%）',
    res1: '共鳴 I（總強化 +12）：2 件移速代價減半（-4%），護盾強度額外 +15%',
    res2: '共鳴 II（總強化 +24）：4 件防禦技改施加 3 層「凍結」，持有護盾時承傷 -10%',
    res3: '覺醒 III（總強化 +42）：移除 4 件暴傷代價；破韌效率再 +30%，擊破目標時回復 12% 護盾',
  },
  fleet: {
    id: 'fleet',
    name: '星艦套裝',
    short: '星艦',
    icon: '✹',
    color: '#ffc966',
    twoPiece: '2件：召喚哨兵與光劍威力 +32%、冷卻縮減 +12%（代價：本體普攻傷害 -15%）',
    fourPiece: '4件：召喚物的攻擊會施加你最後施加的狀態；哨兵與光劍數量上限 +1（代價：斬擊技能威力 -15%）',
    res1: '共鳴 I（總強化 +12）：2 件普攻代價減半（-7.5%），召喚物持續時間 +20%',
    res2: '共鳴 II（總強化 +24）：4 件召喚物威力再 +22%，冷卻縮減額外 +6%',
    res3: '覺醒 III（總強化 +42）：移除 4 件斬擊代價；召喚上限再 +1，召喚物暴擊率 +15%',
  },
  frost: {
    id: 'frost',
    name: '永霜套裝',
    short: '永霜',
    icon: '❄',
    color: '#88f0ff',
    twoPiece: '2件：「凍結」施加層數 +1、「碎裂」反應傷害 +35%（代價：本體普攻傷害 -10%）',
    fourPiece: '4件：對「凍結」或「冰封」目標傷害 +22%，「冰封」持續時間 +35%（代價：防禦力 -10%）',
    res1: '共鳴 I（總強化 +12）：2 件普攻代價減半（-5%），「碎裂」傷害額外 +20%',
    res2: '共鳴 II（總強化 +24）：4 件「碎裂」額外破韌 +18，對「冰封」目標暴擊傷害 +25%',
    res3: '覺醒 III（總強化 +42）：移除 4 件防禦代價；「凍結」4 層即可直接觸發「冰封」',
  },
  eclipse: {
    id: 'eclipse',
    name: '影蝕套裝',
    short: '影蝕',
    icon: '✦',
    color: '#d49cff',
    twoPiece: '2件：對帶「印記」目標暴擊率 +12%、暴擊傷害 +22%（代價：最大生命 -8%）',
    fourPiece: '4件：連攜每層額外傷害 +4%（6% → 10%），對生命低於 35% 目標傷害 +25%（代價：受到傷害 +10%）',
    res1: '共鳴 I（總強化 +12）：2 件生命代價減半（-4%），「印記」持續時間 +3 秒',
    res2: '共鳴 II（總強化 +24）：4 件連攜上限 +1 層，技能暴擊時為目標施加「印記」',
    res3: '覺醒 III（總強化 +42）：移除 4 件承傷代價；連攜滿層時全技能暴擊傷害 +30%',
  },
  titan: {
    id: 'titan',
    name: '星鑄套裝',
    short: '星鑄',
    icon: '⛨',
    color: '#ffad5c',
    twoPiece: '2件：破韌效率 +30%、蓄力時間 -20%（代價：移動速度 -6%）',
    fourPiece: '4件：滿蓄力技能傷害 +28%、對倒地目標傷害 +25%（代價：技能冷卻 +8%）',
    res1: '共鳴 I（總強化 +12）：2 件移速代價減半（-3%），防禦力 +15%',
    res2: '共鳴 II（總強化 +24）：4 件滿蓄力額外破韌 +20，反擊架式反擊傷害 +35%',
    res3: '覺醒 III（總強化 +42）：移除 4 件冷卻代價；滿蓄力必定暴擊並回復 10 共鳴',
  },
  chrono: {
    id: 'chrono',
    name: '時潮套裝',
    short: '時潮',
    icon: '⏱',
    color: '#7ef2c8',
    twoPiece: '2件：技能急速 +18、共鳴獲取 +20%（代價：技能基礎傷害 -6%）',
    fourPiece: '4件：閃現取消成功時額外返還全技能 0.8 秒冷卻；法術與輔助冷卻 -12%（代價：護盾強度 -15%）',
    res1: '共鳴 I（總強化 +12）：2 件傷害代價減半（-3%），技能急速再 +10',
    res2: '共鳴 II（總強化 +24）：4 件施放主動技有 25% 機率立即返還 15% 該技能冷卻',
    res3: '覺醒 III（總強化 +42）：移除 4 件護盾代價；終極技冷卻 -20%，施放終極技後 4 秒全傷害 +20%',
  },
}

export const GEAR_SET_LIST = Object.values(GEAR_SETS)

// ---- gear v7.1: set value inside CP ----
// Stat CP (ATK / HP / DEF / crit / haste) cannot see set multipliers (skill, summon, reaction damage) but does
// see their HP / DEF costs, so off-set pieces with bigger numbers always looked better. Each active set now adds
// a CP fraction on top of stat CP. Full value when the loadout can trigger the set (`needs`), `offFit` share
// otherwise. Calibration (seeded AFK sims, zone 2, default + reaction loadouts): value = CP a plain build needs
// (via ATK) to match the set's measured offense, minus the set's haste that stat CP already counts, over the
// set build's stat CP. HP / DEF pros and cons stay in stat CP as survival. Blood is a design estimate (its value
// is lifesteal / low-HP burst, which immortal sims can't see). Checked by tests/engine/f12.mjs (±15%).
// two: 2-piece value; four: total at 4 pieces (includes two); fourR3: total at 4 pieces + Awakening III.
export const SET_CP_NEEDS = {
  shock: '感電技能',
  chill: '凍結技能',
  burn: '灼燒技能',
  mark: '印記技能',
  sentinel: '星光哨兵或星刃陣',
  charge: '可蓄力技能',
}
export const SET_CP_VALUE = {
  storm: { needs: 'shock', offFit: 0.25, two: 0.04, four: 0.115, fourR3: 0.37 },
  blood: { needs: 'burn', offFit: 0.5, two: 0.025, four: 0.05, fourR3: 0.09 },
  bastion: { needs: null, offFit: 1, two: 0, four: 0.025, fourR3: 0.055 },
  fleet: { needs: 'sentinel', offFit: 0.1, two: 0, four: 0.055, fourR3: 0.24 },
  frost: { needs: 'chill', offFit: 0.1, two: 0.02, four: 0.06, fourR3: 0.12 },
  eclipse: { needs: 'mark', offFit: 0.5, two: 0.025, four: 0.055, fourR3: 0.14 },
  titan: { needs: 'charge', offFit: 0.35, two: 0.01, four: 0.115, fourR3: 0.22 },
  chrono: { needs: null, offFit: 1, two: 0, four: 0.02, fourR3: 0.185 },
}
// Share of the four → fourR3 gap reached at each resonance tier (0..3); 2-piece value ×1.25 from Resonance I.
export const SET_CP_RES_STEPS = [0, 0.25, 0.6, 1]
export const SET_CP_TWO_RES_MULT = 1.25

/**
 * CP fraction added by gear sets.
 * @param {Object<string, number>} setCounts  pieces per set id
 * @param {number} resonanceTier  0..3
 * @param {(needs: string) => boolean} canTrigger  whether the current loadout can trigger a requirement
 * @returns {{ total: number, parts: Array<{ setId, pieces, value, fit, needs, needsLabel }> }}
 */
export function getSetCpBonus(setCounts = {}, resonanceTier = 0, canTrigger = () => true) {
  const parts = []
  let total = 0
  const tier = Math.max(0, Math.min(3, Math.floor(resonanceTier || 0)))
  for (const [setId, def] of Object.entries(SET_CP_VALUE)) {
    const pieces = setCounts[setId] || 0
    if (pieces < 2) continue
    let raw
    if (pieces >= 4) raw = def.four + (def.fourR3 - def.four) * SET_CP_RES_STEPS[tier]
    else raw = def.two * (tier >= 1 ? SET_CP_TWO_RES_MULT : 1)
    const fit = !def.needs || Boolean(canTrigger(def.needs))
    const value = raw * (fit ? 1 : def.offFit)
    total += value
    parts.push({ setId, pieces, value, fit, needs: def.needs, needsLabel: def.needs ? SET_CP_NEEDS[def.needs] : null })
  }
  return { total, parts }
}

// ============================================================================
// SKILLS v6 (phase B): 16-skill pool, 5-slot loadout, id-keyed runes
// ============================================================================
export const SKILL_TYPES = { slash: '斬擊', spell: '法術', guard: '防禦', summon: '召喚', support: '輔助' }

// Skill numbers are level 1. Each level adds +8% damage / effect; Lv.5 cuts the cooldown by 10%.
// targeting: 'self' (around the hero) | 'target' (the current target) | 'mouse' (pointer position)
export const SKILL_LIBRARY = [
  {
    id: 'slash',
    legacyKey: '1',
    name: '星蝕斬',
    icon: '✦',
    type: 'slash',
    color: '#f4b860',
    cd: 3.4,
    range: 19,
    mult: 2.35,
    resonance: 6,
    targeting: 'target',
    statuses: ['mark'],
    unlock: { kind: 'start', value: null, label: '初始技能' },
    unlockCost: { sp: 0, gold: 0 },
    desc: '前方扇形星輝斬擊 2.35x，命中的敵人獲得 6 秒「印記」（承受傷害 +18%）。主力填充技。',
  },
  {
    id: 'nova',
    legacyKey: '2',
    name: '裂界爆',
    icon: '◈',
    type: 'spell',
    color: '#b17bff',
    cd: 6.8,
    range: 22,
    mult: 2.75,
    resonance: 8,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'start', value: null, label: '初始技能' },
    unlockCost: { sp: 0, gold: 0 },
    desc: '以自身為中心引爆重力裂界 2.75x 並累積破韌；命中帶「印記」的敵人會引爆印記，額外 +1.15x 傷害（裂界爆專屬效果，不算連鎖反應）。',
  },
  {
    id: 'shield',
    legacyKey: '3',
    name: '虛空盾',
    icon: '♢',
    type: 'guard',
    color: '#5ed8e8',
    cd: 10.5,
    range: 14,
    mult: 0.34,
    resonance: 5,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'start', value: null, label: '初始技能' },
    unlockCost: { sp: 0, gold: 0 },
    desc: '展開吸收傷害的六角虛空護盾（34% 最大生命，持續 6.5 秒），並震退周圍敵人。',
  },
  {
    id: 'heal',
    legacyKey: '4',
    name: '靈能脈衝',
    icon: '✚',
    type: 'support',
    color: '#71e0a0',
    cd: 9.5,
    range: 17,
    mult: 0.28,
    resonance: 5,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'start', value: null, label: '初始技能' },
    unlockCost: { sp: 0, gold: 0 },
    desc: '立刻恢復 28% 最大生命，並釋放翠綠衝擊波擊退周遭敵人。',
  },
  {
    id: 'summon',
    legacyKey: '5',
    name: '星光哨兵',
    icon: '✹',
    type: 'summon',
    color: '#ff7a95',
    cd: 14.5,
    range: 34,
    mult: 0.66,
    resonance: 7,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'start', value: null, label: '初始技能' },
    unlockCost: { sp: 0, gold: 0 },
    desc: '召喚自主懸浮的星光哨兵 12 秒，鎖定敵人射擊星光彈。',
  },
  {
    id: 'rift_pierce',
    name: '斷空突刺',
    icon: '➶',
    type: 'slash',
    color: '#ff79b0',
    cd: 6,
    range: 16,
    mult: 2.15,
    resonance: 7,
    targeting: 'target',
    statuses: ['shock'],
    unlock: { kind: 'boss', value: 'frontier_obsidian', label: '第 1 區頭目首殺' },
    unlockCost: { sp: 1, gold: 2600 },
    desc: '向前直線突進 16 單位，穿透路徑上的敵人 2.15x，每個命中的敵人獲得 1 層「感電」。適合拉近距離。',
  },
  {
    id: 'whirl',
    name: '旋刃風暴',
    icon: '❂',
    type: 'slash',
    color: '#7bf0ff',
    cd: 9,
    range: 13,
    mult: 0.37,
    resonance: 7,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'level', value: 8, label: '角色 Lv.8' },
    unlockCost: { sp: 1, gold: 3200 },
    desc: '持續旋轉 2.5 秒，每 0.25 秒對周圍敵人 0.37x 並大量累積破韌；旋轉期間移動速度 -20%，可邊轉邊走位閃預警。',
  },
  {
    id: 'meteor',
    name: '星隕術',
    icon: '☄',
    type: 'spell',
    color: '#ff945e',
    cd: 11,
    range: 13,
    mult: 3.7,
    resonance: 8,
    targeting: 'mouse',
    statuses: ['burn'],
    unlock: { kind: 'boss', value: 'frontier_azure', label: '第 2 區頭目首殺' },
    unlockCost: { sp: 1, gold: 4200 },
    desc: '在滑鼠位置標記落點，1 秒後星隕墜下造成大範圍 3.7x，並施加 2 層「灼燒」。自動戰鬥會對準最大的怪群。',
  },
  {
    id: 'arc_chain',
    name: '雷鏈',
    icon: '⚡',
    type: 'spell',
    color: '#6ceeff',
    cd: 5,
    range: 34,
    mult: 0.6,
    resonance: 6,
    targeting: 'target',
    statuses: ['shock'],
    unlock: { kind: 'level', value: 4, label: '角色 Lv.4' },
    unlockCost: { sp: 1, gold: 1800 },
    desc: '閃電在最多 5 個目標間跳躍，每跳 0.6x 並施加 1 層「感電」（無處可跳時回彈同一目標，威力減半）。與「凍結」搭配可打出碎裂。Lv.10：跳躍 +2 次。',
  },
  {
    id: 'thunder_field',
    name: '雷暴場',
    icon: '☈',
    type: 'spell',
    color: '#66e4ff',
    cd: 10,
    range: 21,
    mult: 2.05,
    resonance: 7,
    targeting: 'self',
    statuses: ['shock'],
    unlock: { kind: 'boss', value: 'frontier_crimson', label: '第 3 區頭目首殺' },
    unlockCost: { sp: 1, gold: 5600 },
    desc: '在腳下展開 4 秒落雷領域，隨機劈落高暴擊星霆天雷，被劈中的敵人獲得 1 層「感電」；敵人移出法陣外即失去傷害。',
  },
  {
    id: 'parry',
    name: '反擊架式',
    icon: '⛨',
    type: 'guard',
    color: '#ffe08a',
    cd: 7,
    range: 12,
    mult: 2.2,
    resonance: 4,
    targeting: 'self',
    statuses: ['mark'],
    unlock: { kind: 'boss', value: 'frontier_obsidian', label: '第 1 區頭目首殺' },
    unlockCost: { sp: 1, gold: 2600 },
    desc: '0.6 秒的格擋架式。期間被預警攻擊或投射物命中 → 完全抵消，反擊 2.2x、+15 共鳴、破韌 +40 並附加「印記」；沒擋到任何東西時冷卻只算 3 秒。自動戰鬥只有 30% 機率抓對時機。',
  },
  {
    id: 'decoy',
    name: '相位分身',
    icon: '❖',
    type: 'guard',
    color: '#88d8ff',
    cd: 12,
    range: 12,
    mult: 2.6,
    resonance: 6,
    targeting: 'self',
    statuses: ['chill'],
    unlock: { kind: 'boss', value: 'frontier_crimson', label: '第 3 區頭目首殺' },
    unlockCost: { sp: 1, gold: 5600 },
    desc: '原地留下分身 4 秒吸引敵人攻擊，自身移速 +30% 持續 1.5 秒；分身消失時爆炸 2.6x 並施加 2 層「凍結」。用來甩開包圍、把怪聚在一起。',
  },
  {
    id: 'blade_orbit',
    name: '星刃陣',
    icon: '✧',
    type: 'summon',
    color: '#7bf0ff',
    cd: 13,
    range: 12,
    mult: 0.85,
    resonance: 7,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'tower', value: 10, label: '高塔第 10 層' },
    unlockCost: { sp: 1, gold: 5000 },
    desc: '召喚 3 把星能光劍繞身高速切割敵人並造成高破韌，必須貼近敵人才能命中。適合貼身流。',
  },
  {
    id: 'gravity_well',
    name: '重力井',
    icon: '◉',
    type: 'summon',
    color: '#9d66ff',
    cd: 12,
    range: 18,
    mult: 0.48,
    resonance: 7,
    targeting: 'mouse',
    statuses: ['chill'],
    unlock: { kind: 'boss', value: 'frontier_azure', label: '第 2 區頭目首殺' },
    unlockCost: { sp: 1, gold: 4200 },
    desc: '在滑鼠位置生成 3.6 秒黑洞，拉扯聚怪並持續傷害，每秒對範圍內敵人施加 1 層「凍結」；體型龐大的頭目不吃拉扯。先聚怪再接範圍技。',
  },
  {
    id: 'sanctuary',
    name: '星靈聖域',
    icon: '✺',
    type: 'support',
    color: '#8cf5c8',
    cd: 14,
    range: 15,
    mult: 0.06,
    resonance: 5,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'tower', value: 20, label: '高塔第 20 層' },
    unlockCost: { sp: 1, gold: 6400 },
    desc: '部署 5 秒聖域法陣，站在裡面每秒回復 6% 最大生命並使攻擊 +18%；離開法陣即失去效果，考驗站位。',
  },
  {
    id: 'blood_fury',
    name: '血怒超載',
    icon: '♨',
    type: 'support',
    color: '#ff5d85',
    cd: 18,
    range: 14,
    mult: 0.18,
    resonance: 5,
    targeting: 'self',
    statuses: [],
    unlock: { kind: 'boss', value: 'frontier_emerald', label: '第 4 區頭目首殺' },
    unlockCost: { sp: 1, gold: 6800 },
    desc: '獻祭 18% 當前生命，6 秒內攻擊 +24%、暴擊傷害 +35%、吸血 9%，但防禦 -25%。留給破韌窗口或頭目倒地時使用。',
  },
]
// Balance knobs that are not plain skill numbers (calibrated with the loadout simulations).
export const SKILL_TUNING = {
  bloodFuryAtk: 0.24,
  bloodFuryCritDmg: 0.35,
  bloodFuryLifesteal: 0.09,
  sanctuaryAtk: 0.18,
  whirlStagger: 6,
  ultStrikeMult: 0.62,
  ultStrikeStagger: 12,
  basicMultBase: 0.78,
  basicMultStep: 0.1,
  basicResonance: 2.5,
  killResonanceMob: 2.5,
  killResonanceBoss: 20,
}
export const SKILL_MAP = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, s]))
export const DEFAULT_LOADOUT = ['slash', 'nova', 'shield', 'heal', 'summon']
export const LEGACY_SKILL_KEYS = Object.fromEntries(
  SKILL_LIBRARY.filter((s) => s.legacyKey).map((s) => [s.legacyKey, s.id])
)

// Legacy export: the 5 original skills (with `key`). New code uses SKILL_LIBRARY / SKILL_MAP.
export const SKILLS = SKILL_LIBRARY.filter((s) => s.legacyKey).map((s) => ({
  key: s.legacyKey,
  id: s.id,
  icon: s.icon,
  name: s.name,
  type: SKILL_TYPES[s.type],
  color: s.color,
  cd: s.cd,
  range: s.range,
  mult: s.mult,
  resonance: s.resonance,
  desc: s.desc,
}))

// Old (v4) rune ids that became skills in v6; used by the save migration.
export const PROMOTED_RUNES = {
  shadow_pierce: { from: '1', skillId: 'rift_pierce' },
  black_hole: { from: '2', skillId: 'gravity_well' },
  thunder_field: { from: '2', skillId: 'thunder_field' },
  sanctuary: { from: '4', skillId: 'sanctuary' },
  blood_fury: { from: '4', skillId: 'blood_fury' },
  blade_orbit: { from: '5', skillId: 'blade_orbit' },
}

// Runes keyed by skill id. Only the old runes that were not promoted to skills remain
// (phase C replaces this with dual rune slots).
const DEFAULT_RUNE = (skill, tag, name, pro, con) => ({
  id: 'default',
  tag,
  name,
  color: SKILL_MAP[skill].color,
  pro,
  con,
  unlockCost: null,
})
export const SKILL_RUNES = {
  slash: [
    {
      id: 'default',
      tag: '平衡',
      name: '星蝕印記',
      color: '#f4b860',
      pro: '穩定近戰扇形斬擊，並施加 6 秒「印記」（承傷 +18%）。',
      con: '攻擊距離較短，需貼近敵群。',
      unlockCost: null,
    },
    {
      id: 'tri_wave',
      tag: '遠程風箏',
      name: '三連劍氣波',
      color: '#6ceeff',
      pro: '遠程連發 3 道穿透黃金劍氣，清怪範圍大幅延伸！',
      con: '單道威力降為 0.72x、不再施加「印記」，冷卻 +0.8s。',
      unlockCost: { sp: 1, gold: 2600, cores: 0 },
    },
  ],
  nova: [DEFAULT_RUNE('nova', '印記爆破', '碎裂新星', '瞬發重力爆發；命中帶「印記」的敵人時引爆印記，造成 +1.15x 額外傷害。', '需先掛「印記」才發揮全力。')],
  shield: [
    {
      id: 'default',
      tag: '穩健防禦',
      name: '反震虛空盾',
      color: '#5ed8e8',
      pro: '展開 34% 最大生命厚盾並震退周圍敵人，施放後短暫加速。',
      con: '缺乏主動輸出與冷卻增益。',
      unlockCost: null,
    },
    {
      id: 'flame_thorns',
      tag: '站樁反傷',
      name: '星炎荊棘盾',
      color: '#ff8a5c',
      pro: '護盾期間每秒對周遭敵人施加 1 層「灼燒」，受擊自動反射追蹤火彈！',
      con: '護盾期間移動速度 -12%，冷卻 +1.5s。',
      unlockCost: { sp: 1, gold: 3000, cores: 0 },
    },
    {
      id: 'chrono_haste',
      tag: '極速玻璃砲',
      name: '時空加速盾',
      color: '#88f7ff',
      pro: '獲得 6 秒攻速 +40%、全技能冷卻運轉 1.75 倍！',
      con: '護盾量減半為 16% 最大生命，容錯率顯著降低。',
      unlockCost: { sp: 2, gold: 5600, cores: 1 },
    },
  ],
  heal: [DEFAULT_RUNE('heal', '應急治療', '治癒脈衝', '瞬間恢復 28% 生命並擊退貼身敵人。', '無增傷或持續回血效果。')],
  summon: [
    {
      id: 'default',
      tag: '均衡砲台',
      name: '星光浮游砲',
      color: '#ff7a95',
      pro: '召喚自主追蹤射擊的星光哨兵，穩定補充遠程輸出。',
      con: '單發傷害普通且缺乏穿透能力。',
      unlockCost: null,
    },
    {
      id: 'railgun',
      tag: '貫穿重砲',
      name: '軌道重砲塔',
      color: '#ffd26b',
      pro: '發射貫穿全場直線敵人的粉金軌道雷射，清線威力極強！',
      con: '射擊間隔拉長至 1.5s，且冷卻 +2.5s。',
      unlockCost: { sp: 1, gold: 3600, cores: 0 },
    },
  ],
  rift_pierce: [DEFAULT_RUNE('rift_pierce', '突進貫穿', '斷空突刺', '直線突進並穿透路徑上所有敵人，附加「感電」。', '突進後位置前移，可能深入敵群。')],
  whirl: [DEFAULT_RUNE('whirl', '旋轉絞殺', '旋刃風暴', '2.5 秒持續旋轉切割，破韌極高。', '旋轉期間移速 -20%。')],
  meteor: [DEFAULT_RUNE('meteor', '延遲轟炸', '星隕術', '指定落點，1 秒後大範圍轟炸並施加 2 層「灼燒」。', '落點有 1 秒延遲，移動目標容易打空。')],
  arc_chain: [DEFAULT_RUNE('arc_chain', '連鎖閃電', '雷鏈', '閃電在 5 個目標間跳躍並施加「感電」。', '單體傷害偏低。')],
  thunder_field: [DEFAULT_RUNE('thunder_field', '雷暴持續', '雷暴場', '4 秒落雷領域，被劈中的敵人附加「感電」。', '沒有破韌爆發，敵人移出法陣即失去傷害。')],
  parry: [DEFAULT_RUNE('parry', '時機格擋', '反擊架式', '成功格擋時完全抵消並反擊。', '需要抓準敵人攻擊落下的瞬間。')],
  decoy: [DEFAULT_RUNE('decoy', '誘敵脫身', '相位分身', '留下分身吸引敵人，消失時爆炸並施加「凍結」。', '分身只能吸引、無法承受傷害。')],
  blade_orbit: [DEFAULT_RUNE('blade_orbit', '貼身劍陣', '星刃陣', '3 把光劍繞身高速切割並造成高破韌。', '必須貼近敵人才能命中。')],
  gravity_well: [DEFAULT_RUNE('gravity_well', '聚怪控場', '重力井', '黑洞拉扯聚怪並每秒施加「凍結」。', '頭目不吃拉扯。')],
  sanctuary: [DEFAULT_RUNE('sanctuary', '陣地聖域', '星靈聖域', '法陣內每秒回血 6% 並 +18% 攻擊。', '離開法陣範圍即失去增益。')],
  blood_fury: [DEFAULT_RUNE('blood_fury', '狂戰獻祭', '血怒超載', '攻擊 +24%、暴擊傷害 +35%、吸血 9%。', '獻祭 18% 當前生命且防禦 -25%。')],
}

// ============================================================================
// SKILLS v6 (phase C): Dual Rune Slots — global unlock, 15 Form + 9 Effect, rank 1..3
// ============================================================================
export const RUNE_MAX_RANK = 3
export const RUNE_RANK_MULT = [1, 1.25, 1.5] // 1階 100%, 2階 +25%, 3階 +50% (trade-offs unchanged)
export const RUNE_OVERFLOW_CRYSTALS = 120

export const RUNE_LEGACY_MAP = {
  tri_wave: { slot: 'form', id: 'tri_wave' },
  flame_thorns: { slot: 'form', id: 'thorns' },
  railgun: { slot: 'form', id: 'railgun' },
  chrono_haste: { slot: 'effect', id: 'haste' },
}

export const DUAL_RUNE_TUNING = {
  // Form runes (1-rank base values; positive effects scale with RUNE_RANK_MULT[rank - 1])
  triWaveMult: 0.72,
  heavyStrikeMult: 1.45, // uncharged tap baseline; full 1 s charge scales up to 1.8x (phase D)
  heavyStrikeFullMult: 1.8,
  heavyStrikeCdMult: 1.3,
  whirlwindRadiusBonus: 0.15,
  whirlwindDmgMult: 0.85,
  spreadRadiusBonus: 0.4,
  spreadDmgMult: 0.8,
  focusRadiusMult: 0.6,
  focusDmgBonus: 0.45,
  focusStaggerBonus: 0.5,
  aftershockDelay: 0.55,
  aftershockMult: 0.65,
  burstGuardShieldMult: 1.0,
  burstGuardFallbackMult: 1.4,
  burstGuardRadius: 16,
  thornsRadius: 15,
  thornsTickMult: 0.4,
  swiftGuardMoveBonus: 0.25,
  railgunInterval: 1.5,
  railgunMult: 1.45,
  swarmExtraCount: 1,
  swarmDmgMult: 0.7,
  swarmDurBonusPerRank: 0.25,
  guardianTauntRadius: 24,
  endureDurBonus: 0.5,
  endurePowerMult: 0.75,
  surgeDurMult: 0.5,
  surgePowerBonus: 0.4,
  shareSummonBonus: 0.3,
  // Effect runes (1-rank base values)
  statusDmgPenalty: 0.9, // -10% skill damage for burn / shock / chill
  markCdPenalty: 1.1, // +10% CD for mark
  leechPct: 0.06,
  feedbackCdRefund: 1.0,
  resonanceBonus: 0.5,
  breakerStaggerBonus: 0.4,
  hasteCdReduction: 0.2,
  hasteDmgPenalty: 0.85,
}

export const FORM_RUNES = [
  // 斬擊 (slash)
  {
    id: 'tri_wave', slot: 'form', skillType: 'slash', name: '三連劍氣', icon: '⫸', color: '#6ceeff', tag: '遠程穿透',
    pro: '改為遠程穿透 3 道劍氣，每道 0.72× 威力（隨階級提升）。',
    con: '單道倍率較低且轉為直線投射。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'heavy_strike', slot: 'form', skillType: 'slash', name: '重擊', icon: '⛨', color: '#ffad5c', tag: '重劈蓄力',
    pro: '傷害 ×1.45，長按蓄力 1 秒最高達 ×1.8（隨階級提升）。',
    con: '冷卻 +30%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'whirlwind', slot: 'form', skillType: 'slash', name: '迴旋', icon: '◎', color: '#86f2ff', tag: '360° 全向',
    pro: '攻擊範圍變成 360° 全向斬擊，半徑 +15%（隨階級擴大）。',
    con: '傷害 -15%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  // 法術 (spell)
  {
    id: 'spread', slot: 'form', skillType: 'spell', name: '擴散', icon: '◌', color: '#b78cff', tag: '廣域覆蓋',
    pro: '法術範圍 +40%（隨階級擴大）。',
    con: '傷害 -20%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'focus_cast', slot: 'form', skillType: 'spell', name: '集中', icon: '◉', color: '#ff70a6', tag: '高傷破韌',
    pro: '法術傷害 +45%、破韌 +50%（隨階級提升）。',
    con: '範圍 -40%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'aftershock', slot: 'form', skillType: 'spell', name: '迴響', icon: '◈', color: '#d49cff', tag: '延遲餘震',
    pro: '0.55 秒後追加一次 65% 威力的餘震（隨階級提升）。',
    con: '餘震有延遲，移動目標可能躲開。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  // 防禦 (guard)
  {
    id: 'burst_guard', slot: 'form', skillType: 'guard', name: '爆裂', icon: '✹', color: '#ffd166', tag: '護盾震爆',
    pro: '效果結束時爆炸，傷害 = 剩餘護盾量 ×1.0（無護盾技保底 1.4× ATK；隨階級提升）。',
    con: '需保留護盾至結束才達最大威力。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'thorns', slot: 'form', skillType: 'guard', name: '荊棘', icon: '🔥', color: '#ff8a5c', tag: '灼燒反制',
    pro: '防禦效果期間每秒對周圍敵人施加 1 層「灼燒」並造成反傷。',
    con: '需貼近敵群才發揮效果。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'swift_guard', slot: 'form', skillType: 'guard', name: '疾行', icon: '➤', color: '#72f2d0', tag: '機動閃避',
    pro: '防禦效果期間移動速度 +25%（隨階級提升）。',
    con: '無額外輸出加成。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  // 召喚 (summon)
  {
    id: 'railgun', slot: 'form', skillType: 'summon', name: '重砲', icon: '⚡', color: '#ffd26b', tag: '貫穿雷射',
    pro: '召喚物改射貫穿直線雷射（間隔 1.5 秒；威力隨階級提升）。',
    con: '射擊間隔拉長至 1.5 秒。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'swarm', slot: 'form', skillType: 'summon', name: '群集', icon: '✦', color: '#ff8fab', tag: '多體覆蓋',
    pro: '召喚數量 +1（2/3 階額外延長持續時間）。',
    con: '單體傷害 -30%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'guardian_summon', slot: 'form', skillType: 'summon', name: '守護', icon: '⛨', color: '#88d8ff', tag: '嘲諷護衛',
    pro: '召喚物吸引周圍敵人攻擊，為主角分擔火力（範圍隨階級擴大）。',
    con: '無額外傷害加成。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  // 輔助 (support)
  {
    id: 'endure', slot: 'form', skillType: 'support', name: '持久', icon: '⏳', color: '#7ee8c0', tag: '延長持續',
    pro: '效果持續時間 +50%（隨階級延長）。',
    con: '效果強度 -25%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'surge', slot: 'form', skillType: 'support', name: '爆發', icon: '💥', color: '#ff6b94', tag: '極限強化',
    pro: '效果強度 +40%（隨階級提升）。',
    con: '效果持續時間 -50%。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
  {
    id: 'share', slot: 'form', skillType: 'support', name: '共享', icon: '✧', color: '#a8f0ff', tag: '召喚連動',
    pro: '範圍內的召喚物同步獲得輔助增益（威力 +30%，隨階級提升）。',
    con: '未帶召喚物時無額外收益。',
    sourceLabel: '高塔每 5 層 / 限時試煉',
  },
]

export const EFFECT_RUNES = [
  {
    id: 'burn', slot: 'effect', name: '灼燒', icon: '🔥', color: '#ff8a5c', tag: '火傷疊層', statusId: 'burn',
    pro: '命中施加 1 層「灼燒」（3 階改為 2 層）。',
    con: '技能傷害 -10%。',
    sourceLabel: '區域頭目掉落（偏紫曜外圍）',
  },
  {
    id: 'shock', slot: 'effect', name: '感電', icon: '⚡', color: '#6ceeff', tag: '連鎖放電', statusId: 'shock',
    pro: '命中施加 1 層「感電」（3 階 2 層）。',
    con: '技能傷害 -10%。',
    sourceLabel: '區域頭目掉落（偏蒼穹斷層）',
  },
  {
    id: 'chill', slot: 'effect', name: '凍結', icon: '❄', color: '#88f0ff', tag: '減速冰封', statusId: 'chill',
    pro: '命中施加 2 層「凍結」（3 階 3 層）。',
    con: '技能傷害 -10%。',
    sourceLabel: '區域頭目掉落（偏緋紅星淵）',
  },
  {
    id: 'mark', slot: 'effect', name: '印記', icon: '✦', color: '#d49cff', tag: '易傷標記', statusId: 'mark',
    pro: '命中施加「印記」（2/3 階延長持續時間）。',
    con: '冷卻 +10%。',
    sourceLabel: '區域頭目掉落（偏蒼穹斷層）',
  },
  {
    id: 'leech', slot: 'effect', name: '吸血', icon: '🩸', color: '#ff6b8b', tag: '續戰回復',
    pro: '技能傷害的 6% 回復為生命（隨階級提升至 7.5% / 9%）。',
    con: '無額外代價。',
    sourceLabel: '區域頭目掉落（偏紫曜 / 緋紅）',
  },
  {
    id: 'feedback', slot: 'effect', name: '回饋', icon: '↺', color: '#7ee8c0', tag: '擊殺減冷卻',
    pro: '擊殺敵人返還該技能 1.0 秒冷卻（隨階級提升至 1.25s / 1.5s）。',
    con: '無額外代價。',
    sourceLabel: '區域頭目掉落（偏緋紅星淵）',
  },
  {
    id: 'resonance', slot: 'effect', name: '共鳴', icon: '✴', color: '#ffd670', tag: '終極加速',
    pro: '命中時共鳴獲取 +50%（隨階級提升至 +62.5% / +75%）。',
    con: '無額外代價。',
    sourceLabel: '區域頭目掉落（偏蒼穹 / 翡翠）',
  },
  {
    id: 'breaker', slot: 'effect', name: '破韌', icon: '⬡', color: '#72ebff', tag: '快速破防',
    pro: '技能破韌量 +40%（隨階級提升至 +50% / +60%）。',
    con: '無額外代價。',
    sourceLabel: '區域頭目掉落（偏紫曜 / 翡翠）',
  },
  {
    id: 'haste', slot: 'effect', name: '時序', icon: '⏱', color: '#88f7ff', tag: '極速循環',
    pro: '技能冷卻 -20%（隨階級提升至 -25% / -30%）。',
    con: '技能傷害 -15%。',
    sourceLabel: '區域頭目掉落（偏翡翠艦骸）',
  },
]

export const DUAL_RUNE_LIST = [...FORM_RUNES, ...EFFECT_RUNES]
export const DUAL_RUNE_MAP = Object.fromEntries(DUAL_RUNE_LIST.map((r) => [r.id, r]))
export const FORM_RUNES_BY_TYPE = Object.fromEntries(
  Object.keys(SKILL_TYPES).map((t) => [t, FORM_RUNES.filter((r) => r.skillType === t)])
)

// Zone boss effect-rune weighted drop pools (favors each zone's theme while keeping all 9 reachable).
export const ZONE_RUNE_POOLS = {
  frontier_obsidian: { burn: 4, breaker: 3, leech: 3, mark: 1, shock: 1, chill: 1, feedback: 1, resonance: 1, haste: 1 },
  frontier_azure: { shock: 4, mark: 3, resonance: 3, burn: 1, chill: 1, leech: 1, feedback: 1, breaker: 1, haste: 1 },
  frontier_crimson: { chill: 4, feedback: 3, leech: 3, burn: 1, shock: 1, mark: 1, resonance: 1, breaker: 1, haste: 1 },
  frontier_emerald: { haste: 4, resonance: 3, breaker: 3, burn: 1, shock: 1, chill: 1, mark: 1, leech: 1, feedback: 1 },
}

// ============================================================================
// SKILLS v6 (phase B wave 2): passives, core talents, loadout presets (SKILLS_V6.md §5.5)
// ============================================================================
export const PASSIVE_SLOT_COUNT = 3
export const MAX_PRESETS = 3
export const PRESET_NAME_MAX = 8
// The core talent slot opens at this character level or after clearing this zone's boss (whichever comes first).
export const CORE_SLOT_RULE = { level: 10, zoneId: 'frontier_azure', label: 'Lv.10 或第 2 區頭目首殺' }
// New saves start with these two presets (identical contents); autoApply: 'explore' | 'combat'
export const DEFAULT_PRESETS = [
  { name: '掛機', autoApply: 'explore' },
  { name: '討伐', autoApply: 'combat' },
]
export const PRESET_AUTO_LABELS = { explore: '探索區自動套用', combat: '討伐戰 / 高塔 / 試煉自動套用' }

// Numbers behind the passives and core talents (the engine and idle.js read these; tests may tweak them).
export const PASSIVE_TUNING = {
  emberBurnCap: 2,
  emberSpreadRadius: 8,
  permafrostFreezeAt: 4,
  permafrostFreezeMult: 1.3,
  conductorExtraTargets: 1,
  brandMarkDuration: 10,
  chainMasterCap: 6, // phase D: chain cap 4 -> 6
  perfectionistDuration: 3,
  perfectionistCdRate: 2,
  executionerHpPct: 0.2,
  focusChargeTime: 0.6, // phase D: charge time x0.6, full charge +30 stagger
  focusStagger: 30,
  undyingInvuln: 1,
  undyingCd: 60,
  shieldConvertPerMaxHpPct: 0.5, // resonance per 1% of max HP absorbed by the shield
  rejuvenateHealPct: 0.02,
  commanderSummonBonus: 1,
  commanderSkillDmg: 0.9,
  // 自動化協議 live effect (AFK only, not part of CP): a bit more damage plus a shorter pause between explore waves
  automationDmg: 1.08,
  automationWaveDelay: 0.5, // x the 1.8 s pause between explore waves
  automationKills: 1.12, // idle.js kill-rate multiplier
  scavengerMats: 1.15,
  powerSavingCapSeconds: 16 * 3600,
}
export const CORE_TUNING = {
  glassCannonDmg: 1.35,
  glassCannonHp: 0.7,
  affinityExtraStacks: 1,
  affinityPlainDmg: 0.85,
  affinityStatusDmgMult: 1.75,
  affinityStatusedTargetDmg: 1.4,
  loneWolfDmg: 1.25,
  nightWatchStagger: 1.8,
  nightWatchDownTime: 1.5,
  nightWatchDownedDmg: 1.1, // extra damage on downed targets (the 處刑 crit is the only crit it keeps)
  // idle.js residual kill-rate multiplier per core talent (fitted to live auto-battle after CP is accounted for)
  idleKillMult: { glass_cannon: 1.08, night_watch: 1.05, resonance_core: 1.1 },
  resonanceCoreCost: 50,
  resonanceCorePower: 0.9,
}

// category: 'status' | 'combat' | 'survival' | 'summon' | 'afk'. afkOnly = only active while auto-battle is running.
// unlock.kind: 'start' | 'level' | 'boss' (value = zone id) | 'tower' (value = floor). Unlock cost: 2 SP + gold.
const PASSIVE_COST = (gold) => ({ sp: 2, gold })
export const PASSIVE_LIBRARY = [
  {
    id: 'ember', name: '餘燼', icon: '🔥', category: 'status', afkOnly: false,
    desc: '「灼燒」層數上限 +2；帶「灼燒」的敵人死亡時，把灼燒層數擴散給 8 單位內的敵人。',
    unlock: { kind: 'level', value: 6, label: '角色 Lv.6' }, unlockCost: PASSIVE_COST(2400),
  },
  {
    id: 'permafrost', name: '永凍', icon: '❄', category: 'status', afkOnly: false,
    desc: '4 層「凍結」即冰封，冰封時間 +30%。',
    unlock: { kind: 'boss', value: 'frontier_obsidian', label: '第 1 區頭目首殺' }, unlockCost: PASSIVE_COST(3000),
  },
  {
    id: 'conductor', name: '導體', icon: '⚡', category: 'status', afkOnly: false,
    desc: '「感電」放電多 1 個目標；放電命中帶「灼燒」或 3 層以上「凍結」的敵人時，也能觸發連鎖反應。',
    unlock: { kind: 'level', value: 12, label: '角色 Lv.12' }, unlockCost: PASSIVE_COST(4200),
  },
  {
    id: 'brand', name: '烙印', icon: '✦', category: 'status', afkOnly: false,
    desc: '「印記」持續 10 秒；帶「印記」的敵人死亡時，印記轉移到最近的敵人。',
    unlock: { kind: 'start', value: null, label: '初始被動' }, unlockCost: PASSIVE_COST(1200),
  },
  {
    id: 'chain_master', name: '連攜大師', icon: '⛓', category: 'combat', afkOnly: false,
    desc: '連攜上限從 4 層變 6 層。',
    unlock: { kind: 'boss', value: 'frontier_azure', label: '第 2 區頭目首殺' }, unlockCost: PASSIVE_COST(4800),
  },
  {
    id: 'perfectionist', name: '完美主義', icon: '✧', category: 'combat', afkOnly: false,
    desc: '完美閃避或格擋成功後 3 秒，所有冷卻以 2 倍速運轉。',
    unlock: { kind: 'tower', value: 5, label: '高塔第 5 層' }, unlockCost: PASSIVE_COST(3600),
  },
  {
    id: 'executioner', name: '處刑者', icon: '☠', category: 'combat', afkOnly: false,
    desc: '「處刑」必暴規則也適用於生命低於 20% 的目標。',
    unlock: { kind: 'boss', value: 'frontier_crimson', label: '第 3 區頭目首殺' }, unlockCost: PASSIVE_COST(6200),
  },
  {
    id: 'focus', name: '蓄能', icon: '◎', category: 'combat', afkOnly: false,
    desc: '蓄力時間 -40%，滿蓄力額外破韌 +30。',
    unlock: { kind: 'tower', value: 15, label: '高塔第 15 層' }, unlockCost: PASSIVE_COST(5400),
  },
  {
    id: 'undying', name: '不屈', icon: '♥', category: 'survival', afkOnly: false,
    desc: '受到致命傷時保留 1 點生命並獲得 1 秒無敵，冷卻 60 秒。',
    unlock: { kind: 'level', value: 8, label: '角色 Lv.8' }, unlockCost: PASSIVE_COST(3200),
  },
  {
    id: 'shield_convert', name: '護盾轉化', icon: '⛨', category: 'survival', afkOnly: false,
    desc: '護盾吸收的傷害轉為共鳴：每吸收 10% 最大生命，獲得 5 共鳴。',
    unlock: { kind: 'start', value: null, label: '初始被動' }, unlockCost: PASSIVE_COST(1200),
  },
  {
    id: 'rejuvenate', name: '回春', icon: '✚', category: 'survival', afkOnly: false,
    desc: '每次觸發連鎖反應，回復 2% 最大生命。',
    unlock: { kind: 'level', value: 16, label: '角色 Lv.16' }, unlockCost: PASSIVE_COST(5000),
  },
  {
    id: 'commander', name: '指揮官', icon: '⚑', category: 'summon', afkOnly: false,
    desc: '召喚物數量 +1，自身技能傷害 -10%。',
    unlock: { kind: 'boss', value: 'frontier_emerald', label: '第 4 區頭目首殺' }, unlockCost: PASSIVE_COST(7200),
  },
  {
    id: 'automation', name: '自動化協議', icon: '⚙', category: 'afk', afkOnly: true,
    desc: '只在自動戰鬥時有效：擊殺效率 +12%（離線收益同樣計入）。',
    unlock: { kind: 'start', value: null, label: '初始被動' }, unlockCost: PASSIVE_COST(1500),
  },
  {
    id: 'scavenger', name: '拾荒者', icon: '♻', category: 'afk', afkOnly: true,
    desc: '只在自動戰鬥時有效：素材掉落 +15%（離線收益同樣計入）。',
    unlock: { kind: 'level', value: 10, label: '角色 Lv.10' }, unlockCost: PASSIVE_COST(3000),
  },
  {
    id: 'power_saving', name: '節能模式', icon: '☾', category: 'afk', afkOnly: false,
    desc: '離線收益上限 +4 小時（12 小時 → 16 小時）。',
    unlock: { kind: 'tower', value: 10, label: '高塔第 10 層' }, unlockCost: PASSIVE_COST(4000),
  },
]
export const PASSIVE_MAP = Object.fromEntries(PASSIVE_LIBRARY.map((p) => [p.id, p]))
export const PASSIVE_CATEGORIES = { status: '狀態', combat: '戰技', survival: '生存', summon: '召喚', afk: '掛機' }

// unlock.kind 'slot' = available as soon as the core talent slot opens (CORE_SLOT_RULE).
export const CORE_TALENTS = [
  {
    id: 'glass_cannon', name: '玻璃大砲', icon: '💥',
    desc: '傷害 +35%。', cost: '最大生命 -30%。',
    unlock: { kind: 'slot', value: null, label: '核心天賦槽開放時' }, unlockCost: { sp: 2, gold: 4000 },
  },
  {
    id: 'elemental_affinity', name: '元素親和', icon: '❂',
    desc: '施加「灼燒」「感電」「凍結」層數 +1，狀態與連鎖反應傷害 +75%，對帶元素狀態的敵人傷害 +40%。', cost: '不帶狀態的傷害 -15%。',
    unlock: { kind: 'boss', value: 'frontier_azure', label: '第 2 區頭目首殺' }, unlockCost: { sp: 2, gold: 6000 },
  },
  {
    id: 'lone_wolf', name: '孤狼', icon: '🐺',
    desc: '自身傷害 +25%。', cost: '不能帶召喚類技能（星光哨兵、星刃陣、重力井）。',
    unlock: { kind: 'tower', value: 20, label: '高塔第 20 層' }, unlockCost: { sp: 2, gold: 7500 },
  },
  {
    id: 'night_watch', name: '守夜人', icon: '☾',
    desc: '破韌效果 +80%，倒地時間 +50%，倒地的敵人額外承受 10% 傷害。', cost: '無法暴擊（只有對倒地或冰封目標的「處刑」仍會暴擊）。',
    unlock: { kind: 'boss', value: 'frontier_crimson', label: '第 3 區頭目首殺' }, unlockCost: { sp: 2, gold: 8000 },
  },
  {
    id: 'resonance_core', name: '共鳴核心', icon: '◉',
    desc: '每 50 共鳴就能放一次 90% 威力的終極技（冷卻減半）。', cost: '無法放出完整的終極技。',
    unlock: { kind: 'boss', value: 'frontier_emerald', label: '第 4 區頭目首殺' }, unlockCost: { sp: 2, gold: 9000 },
  },
]
export const CORE_TALENT_MAP = Object.fromEntries(CORE_TALENTS.map((t) => [t.id, t]))

// Notification texts for the loadout / passive / preset actions (engine pushes these via _notify).
export const LOADOUT_TEXT = {
  inCombat: '戰鬥中無法更換配置，請在據點或戰鬥間隔調整',
  passiveLocked: '被動尚未解鎖',
  coreLocked: '核心天賦尚未解鎖',
  coreSlotClosed: `核心天賦槽尚未開放（${CORE_SLOT_RULE.label}）`,
  loneWolfBlocksSummon: '孤狼天賦下不能帶召喚類技能',
  loneWolfNeedsNoSummon: '裝備孤狼前請先卸下召喚類技能',
  presetMax: `最多只能保存 ${MAX_PRESETS} 組配置`,
  presetLast: '至少要保留一組配置',
  presetBadName: '請輸入配置名稱',
  presetMissing: '找不到該配置',
}

// ============================================================================
// SKILLS v6 (phase D): manual techniques (chain, charge, dash-cancel) & AFK AI strategy
// ============================================================================
export const MANUAL_TECH_TUNING = {
  chainWindow: 0.8, // seconds after casting to chain a different skill type (+1 stack)
  chainDecay: 2.5, // seconds before chain stacks reset to 0
  chainBaseCap: 4, // base max stacks (chain_master raises to PASSIVE_TUNING.chainMasterCap = 6)
  chainDmgPerStack: 0.06, // +6% next skill damage per chain stack
  chargeMaxTime: 1.0, // base full-charge time in seconds (focus passive multiplies by 0.6)
  chargeTapThreshold: 0.12, // hold shorter than this counts as uncharged tap (0%)
  chargeHoldAutoRelease: 2.0, // safety auto-release after holding full charge this long
  chargeMoveSpeedMult: 0.55, // hero move speed multiplier while charging
  riftPierceChargeRangeBonus: 0.5, // full charge: +50% distance (16 -> 24)
  riftPierceChargeDmgMult: 1.5, // full charge: 1.6x -> 2.4x
  meteorChargeRadiusBonus: 0.4, // full charge: +40% AoE radius
  cancelResonance: 5, // resonance gained when dash-cancelling skill recovery
  cancelMinRecovery: 0.28, // minimum dash-cancelable recovery window after a skill cast
}

export const AI_STRATEGY_MAX_RULES = 6

export const AI_TARGET_TYPES = [
  { id: 'elite_plus', label: '精英 / 頭目 / 護法' },
  { id: 'boss', label: '頭目' },
  { id: 'priest', label: '護法 / 祭司' },
]

export const AI_FOCUS_TARGETS = [
  ...AI_TARGET_TYPES,
  { id: 'nearest', label: '最近敵人' },
]

export const AI_STATUS_OPTIONS = [
  { id: 'mark', label: '印記' },
  { id: 'burn', label: '灼燒' },
  { id: 'shock', label: '感電' },
  { id: 'chill', label: '凍結' },
  { id: 'frozen', label: '冰封' },
]

export const AI_CONDITION_DEFS = [
  { id: 'hp_below', label: '自身血量低於', valueKind: 'pct', defaultValue: 55, min: 10, max: 95, step: 5, unit: '%' },
  { id: 'has_shield', label: '自身有護盾', valueKind: 'none', defaultValue: null },
  { id: 'no_shield', label: '自身沒有護盾', valueKind: 'none', defaultValue: null },
  { id: 'nearby_gte', label: '附近敵人數量 ≥', valueKind: 'count', defaultValue: 3, min: 1, max: 8, step: 1, unit: '隻' },
  { id: 'target_is', label: '目標類型為', valueKind: 'target_type', defaultValue: 'elite_plus' },
  { id: 'target_has_status', label: '目標帶有狀態', valueKind: 'status', defaultValue: 'mark' },
  { id: 'resonance_full', label: '共鳴已滿（可施放終極技）', valueKind: 'none', defaultValue: null },
]
export const AI_CONDITION_MAP = Object.fromEntries(AI_CONDITION_DEFS.map((c) => [c.id, c]))

export const AI_ACTION_DEFS = [
  { id: 'cast_slot', label: '優先施放技能格', valueKind: 'slot', defaultValue: '1' },
  { id: 'skip_slot', label: '暫停施放技能格', valueKind: 'slot', defaultValue: '5' },
  { id: 'focus_target', label: '優先攻擊目標', valueKind: 'focus_target', defaultValue: 'elite_plus' },
  { id: 'hold_ult_elite', label: '保留終極技給精英以上', valueKind: 'none', defaultValue: null },
]
export const AI_ACTION_MAP = Object.fromEntries(AI_ACTION_DEFS.map((a) => [a.id, a]))

export const AI_STRATEGY_PRESETS = [
  {
    id: 'balanced',
    name: '均衡',
    icon: '⚖',
    desc: '維持標準自動戰鬥節奏與均衡輸出，與掛機收益估算完全一致。',
    retreatHpPct: 0,
    rules: [],
  },
  {
    id: 'safe',
    name: '安全',
    icon: '🛡',
    desc: '優先保持護盾與治療，血量低於 45% 時自動拉開距離規避圍攻。',
    retreatHpPct: 0.45,
    rules: [
      { id: 'safe_1', enabled: true, condition: { type: 'hp_below', value: 70 }, action: { type: 'cast_slot', value: '4' } },
      { id: 'safe_2', enabled: true, condition: { type: 'no_shield', value: null }, action: { type: 'cast_slot', value: '3' } },
      { id: 'safe_3', enabled: true, condition: { type: 'nearby_gte', value: 4 }, action: { type: 'cast_slot', value: '3' } },
    ],
  },
  {
    id: 'burst',
    name: '爆發',
    icon: '⚡',
    desc: '優先鎖定精英、頭目與護法集火，並保留終極技給精英以上目標。',
    retreatHpPct: 0,
    rules: [
      { id: 'burst_1', enabled: true, condition: { type: 'nearby_gte', value: 1 }, action: { type: 'focus_target', value: 'elite_plus' } },
      { id: 'burst_2', enabled: true, condition: { type: 'resonance_full', value: null }, action: { type: 'hold_ult_elite', value: null } },
      { id: 'burst_3', enabled: true, condition: { type: 'target_has_status', value: 'mark' }, action: { type: 'cast_slot', value: '2' } },
    ],
  },
]
export const AI_STRATEGY_PRESET_MAP = Object.fromEntries(AI_STRATEGY_PRESETS.map((p) => [p.id, p]))
export const DEFAULT_AI_STRATEGY = { preset: 'balanced', rules: [] }

export const EXTRA_SKILLS = {
  dash: {
    key: 'Space',
    id: 'dash',
    icon: '➤',
    name: '虛空閃現',
    type: '閃避',
    color: '#72ebff',
    cd: 2.5,
    desc: '瞬移並獲得 0.28s 無敵幀；預警區內閃現觸發「完美閃避」，技能收招時閃現可取消硬直並回復 +5 共鳴！',
  },
  ult: {
    key: 'R',
    id: 'ult',
    icon: '✴',
    name: '星穹審判',
    type: '終極',
    color: '#ffd670',
    cd: 7,
    desc: '消耗 100% 星辰共鳴，召喚 7 道軌道光柱連續轟擊戰場與巨量破韌！',
  },
}

// ============================================================================
// 5 RARITIES & 8 LEGENDARY/MYTHIC ITEM ASPECTS
// ============================================================================
export const RARITIES = {
  common: { id: 'common', label: '普通', color: '#aeb3c9', mult: 0.78, sellGold: 22, salvageCrystals: 4, rank: 1 },
  rare: { id: 'rare', label: '精良', color: '#5ed8ff', mult: 1.0, sellGold: 55, salvageCrystals: 11, rank: 2 },
  epic: { id: 'epic', label: '史詩', color: '#c47dff', mult: 1.28, sellGold: 135, salvageCrystals: 26, rank: 3 },
  legendary: { id: 'legendary', label: '傳說', color: '#ffc966', mult: 1.62, sellGold: 320, salvageCrystals: 62, rank: 4 },
  mythic: { id: 'mythic', label: '神話', color: '#ff5e95', mult: 2.05, sellGold: 780, salvageCrystals: 150, rank: 5 },
}

export const ITEM_ASPECTS = {
  chain_lightning: {
    id: 'chain_lightning',
    name: '雷霆連鎖',
    icon: '⚡',
    color: '#6ceeff',
    desc: '「感電」放電額外跳 2 個目標。',
  },
  meteor_proc: {
    id: 'meteor_proc',
    name: '星墜天罰',
    icon: '☄',
    color: '#ff945e',
    desc: '施放主動技能時 35% 機率召喚星隕轟擊目標，造成 1.3x 範圍爆發並施加 2 層「灼燒」。',
  },
  lifesteal: {
    id: 'lifesteal',
    name: '血蝕星汲',
    icon: '🩸',
    color: '#ff6690',
    desc: '傷害的 5% 轉化為生命恢復，滿血時溢出治療轉為虛空護盾。',
  },
  execute: {
    id: 'execute',
    name: '終焉處決',
    icon: '☠',
    color: '#ffd066',
    desc: '對倒地或冰封的目標傷害 +38%，擊殺返還全技能 0.9 秒冷卻。',
  },
  nova_echo: {
    id: 'nova_echo',
    name: '裂界迴響',
    icon: '◈',
    color: '#c47dff',
    desc: '施放法術（範圍）技能後 0.55 秒觸發一次 65% 威力的二次餘震。',
  },
  sentinel_overdrive: {
    id: 'sentinel_overdrive',
    name: '哨兵超載',
    icon: '✹',
    color: '#ff85b3',
    desc: '哨兵／光劍傷害 +28% 且攻擊頻率提升 25%。',
  },
  dash_bomb: {
    id: 'dash_bomb',
    name: '閃現星雷',
    icon: '✦',
    color: '#72ebff',
    desc: '「虛空閃現」在起點布設引力星雷，引爆造成 1.45x 範圍傷害與高破韌，並施加 3 層「凍結」。',
  },
  frost_shatter: {
    id: 'frost_shatter',
    name: '極霜碎裂',
    icon: '❄',
    color: '#88f0ff',
    desc: '「碎裂」反應傷害 +50%、範圍 +30%。',
  },
}

export const ITEM_ASPECT_LIST = Object.values(ITEM_ASPECTS)

// ============================================================================
// HUB MERCHANT SHOP ITEMS (Gold / Crystal / Core Sinks!)
// ============================================================================
export const SHOP_ITEMS = [
  {
    id: 'elixir_fury',
    kind: 'elixir',
    name: '星炎狂怒合劑',
    icon: '🧪',
    color: '#ff7a70',
    cost: { gold: 1200 },
    desc: '下一場戰鬥全期：攻擊力 +22%、暴擊傷害 +25%（無法疊加同種）。',
  },
  {
    id: 'elixir_bastion',
    kind: 'elixir',
    name: '堅壁星盾合劑',
    icon: '🛡',
    color: '#5ed8e8',
    cost: { gold: 1000 },
    desc: '下一場戰鬥全期：最大生命 +25%、防禦 +25%、護盾量 +30%。',
  },
  {
    id: 'elixir_fortune',
    kind: 'elixir',
    name: '尋寶星運合劑',
    icon: '🍀',
    color: '#ffd670',
    cost: { gold: 1600 },
    desc: '下一場戰鬥全期：裝備掉落率 +45%、星幣與高階稀有度機率大幅提升！',
  },
  {
    id: 'mystery_box',
    kind: 'box',
    name: '未鑑定高階裝備箱',
    icon: '🎁',
    color: '#c47dff',
    cost: { gold: 9000 },
    desc: '立刻開出 1 件符合當前最高進度的【史詩～神話】隨機裝備（必帶套裝或威能）！',
  },
  {
    id: 'bag_expand',
    kind: 'upgrade',
    name: '空間折疊背包擴容 (+40格)',
    icon: '🎒',
    color: '#71e0a0',
    cost: { gold: 12000 },
    maxPurchases: 2,
    desc: '永久擴充背包上限 40 格（最高擴充至 200 格）。',
  },
  {
    id: 'core_bundle',
    kind: 'exchange',
    name: '凝聚星淵核心 (×1)',
    icon: '❖',
    color: '#ff5e95',
    cost: { gold: 9000, crystals: 600 },
    desc: '將大量星幣與星晶壓縮凝聚為 1 顆稀有【星淵核心】用於高階突破與神話打造！',
  },
]

// ============================================================================
// ROGUELITE TOWER BLESSINGS (Run-scoped, reset when returning to Hub!)
// ============================================================================
export const BLESSINGS = [
  { id: 'atk_surge', name: '星辰破軍', icon: '⚔', color: '#ffd275', desc: '本趟爬塔攻擊力 +14%' },
  { id: 'crit_storm', name: '雷霆狂潮', icon: '⚡', color: '#6ceeff', desc: '暴擊率 +6%、爆傷 +18%，暴擊時對目標施加 1 層「感電」' },
  { id: 'dash_master', name: '時空幻步', icon: '➤', color: '#84f3ff', desc: '閃現冷卻 -25%，閃現後 2 秒暴擊 +25%' },
  { id: 'sword_aura', name: '萬劍歸宗', icon: '✦', color: '#f4b860', desc: '每第 3 次普攻斬出穿透黃金星辰劍氣！' },
  { id: 'ult_overcharge', name: '星核共振', icon: '✴', color: '#ffe07d', desc: '共鳴獲取 +35%，終極技威力 +35%' },
  { id: 'sentinel_fleet', name: '星艦支援', icon: '✹', color: '#ff7aa8', desc: '哨兵與光劍數量 +1、威力 +22%' },
  { id: 'vital_aegis', name: '聖域壁壘', icon: '♢', color: '#5ed8e8', desc: '最大生命 +18%、護盾強度 +28%' },
  { id: 'cd_accel', name: '時序加速', icon: '⌛', color: '#c48bff', desc: '急速 +18%，全技能冷卻運轉加快' },
  { id: 'loot_fortune', name: '星運降臨', icon: '◆', color: '#ffc966', desc: '星幣與高階裝備掉落機率大幅提升' },
  { id: 'shatter_breaker', name: '崩星破韌', icon: '⬡', color: '#ff9d5c', desc: '破韌效率 +35%，破韌期間增傷 +25%' },
  { id: 'vampiric_nova', name: '星血共鳴', icon: '✚', color: '#71e0a0', desc: '擊殺敵人回復 5% 生命並獲 +3 共鳴' },
  { id: 'meteor_rain', name: '群星隕落', icon: '☄', color: '#ff6e94', desc: '每 4 秒自動降下一顆星隕轟擊敵人' },
  // v6 keyword blessings (status / reaction build-arounds)
  { id: 'ember_core', name: '餘燼核心', icon: '🔥', color: '#ff8a5c', desc: '「灼燒」層數上限 +2' },
  { id: 'storm_conduit', name: '導電迴路', icon: '⚡', color: '#6ceeff', desc: '「感電」放電必定暴擊' },
  { id: 'deep_freeze', name: '永凍寒流', icon: '❄', color: '#88f0ff', desc: '每次施加「凍結」多 +1 層' },
  { id: 'chain_catalyst', name: '連鎖催化', icon: '✺', color: '#d49cff', desc: '連鎖反應（碎裂、引爆、超載、融解）傷害 +25%' },
]

export const RIFT_ANOMALIES = [
  { id: 'none', name: '穩定星域', icon: '◈', color: '#9e95c4', desc: '標準環境，無異常詞綴。' },
  { id: 'resonance_surge', name: '星能湧動', icon: '✴', color: '#ffd670', desc: '共鳴獲取 +50%，終極技更快就緒！' },
  { id: 'hyper_gravity', name: '超頻重力', icon: '⚡', color: '#6ceeff', desc: '敵我移速與攻速同步 +20%！' },
  { id: 'crit_festival', name: '星耀暴擊潮', icon: '✦', color: '#ff8ec7', desc: '全場暴擊率 +12%、暴傷 +25%！' },
  { id: 'golden_tide', name: '黃金星潮', icon: '◆', color: '#ffc966', desc: '星幣與掉寶率大幅提升，額外出現秘寶箱！' },
]

export const ELITE_AFFIXES = [
  { id: 'swift', label: '迅捷', color: '#6ceeff', speedMult: 1.32, hpMult: 1.3 },
  { id: 'shielded', label: '護盾', color: '#8ef5ff', speedMult: 1.0, hpMult: 1.75 },
  { id: 'vortex', label: '引力', color: '#c07dff', speedMult: 1.0, hpMult: 1.48 },
  { id: 'storm', label: '雷能', color: '#ffe070', speedMult: 1.05, hpMult: 1.45 },
  { id: 'splitter', label: '分裂', color: '#ff70a0', speedMult: 1.1, hpMult: 1.4 },
]

export const BOSS_ROSTER = [
  {
    id: 'forgelord',
    name: '深淵鑄王',
    title: 'Abyssal Forgelord',
    color: '#e34a7b',
    phase2Color: '#ff3864',
    patterns: ['meteors', 'beam', 'ringNova'],
  },
  {
    id: 'arbiter',
    name: '蒼穹審判者',
    title: 'Aether Arbiter',
    color: '#4fc3ff',
    phase2Color: '#ffd45c',
    patterns: ['crossBeam', 'safeZone', 'homingOrbs'],
  },
  {
    id: 'devourer',
    name: '緋紅噬星者',
    title: 'Crimson Devourer',
    color: '#ff4d7d',
    phase2Color: '#c94cff',
    patterns: ['spiralBarrage', 'vortexBurst', 'meteors'],
  },
  {
    id: 'flagship',
    name: '星艦審判長',
    title: 'Emerald Flagship Sovereign',
    color: '#56e8a6',
    phase2Color: '#ffd670',
    patterns: ['orbitalSweep', 'coreOverload', 'turretBarrage'],
  },
]

export function getBossConfig(index = 1, forcedId = null) {
  if (forcedId) {
    const found = BOSS_ROSTER.find((b) => b.id === forcedId)
    if (found) return found
  }
  return BOSS_ROSTER[(Math.max(1, index) - 1) % BOSS_ROSTER.length]
}

// ============================================================================
// v6 STATUS KEYWORDS, REACTIONS AND BOSS AFFINITIES (skills v6 phase A)
// Runtime: mob.markTimer (印記), mob.statuses = { burn?, shock?, chill?: { stacks, timer } },
// mob.frozenTimer (冰封), mob.stagger / stunTimer / brokenTimer (破韌).
// ============================================================================
export const STATUS_DEFS = {
  mark: { id: 'mark', name: '印記', icon: '✦', color: '#d49cff', desc: '承受傷害 +18%。', maxStacks: 1, duration: 6 },
  burn: { id: 'burn', name: '灼燒', icon: '🔥', color: '#ff8a5c', desc: '每層每秒造成 12% 攻擊力的傷害。每次施加刷新持續時間。', maxStacks: 5, duration: 4 },
  shock: { id: 'shock', name: '感電', icon: '⚡', color: '#6ceeff', desc: '被技能命中時，向附近敵人放電（35% 攻擊力，每 0.5 秒最多一次）；層數 = 放電目標數。', maxStacks: 3, duration: 5 },
  chill: { id: 'chill', name: '凍結', icon: '❄', color: '#88f0ff', desc: '每層減速 12%。疊滿 5 層變為冰封：一般怪定身 1.5 秒、精英 0.75 秒；頭目不會冰封，改為破韌 +20。', maxStacks: 5, duration: 4 },
  break: { id: 'break', name: '破韌', icon: '⬡', color: '#72ebff', desc: '多數技能都會累積破韌；打滿後敵人倒地（頭目倒地 4 秒、承傷 +50%）。對倒地或冰封的目標，命中必定暴擊（處刑）。', maxStacks: 1, duration: 0 },
}

export const REACTION_DEFS = {
  shatter: { id: 'shatter', name: '碎裂', color: '#9fe8ff', requires: ['chill', 'shock'], desc: '對已有 3 層以上「凍結」的目標施加「感電」（或反之）：以目標為中心爆炸，造成 1.6× 攻擊力範圍傷害，破韌 +25。' },
  detonate: { id: 'detonate', name: '引爆', color: '#ffb066', requires: ['mark', 'burn'], desc: '「印記」與「灼燒」同時存在：立刻結算剩餘灼燒傷害 ×1.5，並把 2 層灼燒擴散給 10 單位內的敵人。' },
  overload: { id: 'overload', name: '超載', color: '#ffe36c', requires: ['burn', 'shock'], desc: '「灼燒」與「感電」同時存在：造成 0.9× 攻擊力小範圍爆炸並擊退敵人，回復 8 共鳴。' },
  melt: { id: 'melt', name: '融解', color: '#ff9fd0', requires: ['chill', 'burn'], desc: '「凍結」與「灼燒」同時存在：造成 1.2× 攻擊力傷害，目標 3 秒內承受傷害 +15%（可與「印記」疊加）。' },
}

// Numbers behind STATUS_DEFS / REACTION_DEFS (the engine reads these; tests may tweak them)
export const STATUS_RULES = {
  markDmgTaken: 0.18,
  burn: { dpsPct: 0.12, tick: 0.5 },
  shock: { dischargeMult: 0.35, interval: 0.5, range: 22 },
  chill: { slowPerStack: 0.12, freezeNormal: 1.5, freezeElite: 0.75, bossStagger: 20 },
  reactionCooldown: 1.0,
  shatter: { mult: 1.6, stagger: 25, radius: 12, minChill: 3 },
  detonate: { burnMult: 1.5, spreadStacks: 2, spreadRadius: 10, radius: 7 },
  overload: { mult: 0.9, radius: 9, knockback: 5, resonance: 8 },
  melt: { mult: 1.2, dmgTaken: 0.15, duration: 3, radius: 7 },
}

// Zone-boss affinities (§7). `mods` is what the engine applies:
//   burnDmg / shockDmg x per-tick or per-discharge damage, chillSlow x slow strength and the boss
//   freeze stagger, chillStacks x stacks gained per application, markDmgTaken = mark damage taken,
//   shockExtraTargets = extra discharge targets, noPull = black-hole pull has no effect.
// 'flagship' is the zone 4 boss (an arbiter variant); other boss ids are shared with the tower and
// trials. `status` is a STATUS_DEFS key, or 'pull' for the gravity-pull immunity.
export const BOSS_AFFINITIES = {
  forgelord: {
    resist: [{ status: 'burn', label: '灼燒效果 -50%', desc: '「灼燒」每層造成的傷害減半。' }],
    weak: [{ status: 'chill', label: '凍結 2 倍累積', desc: '每次施加「凍結」獲得雙倍層數，更快累積到破韌。' }],
    mods: { burnDmg: 0.5, chillStacks: 2 },
  },
  arbiter: {
    resist: [{ status: 'shock', label: '感電效果 -50%', desc: '「感電」放電傷害減半。' }],
    weak: [{ status: 'burn', label: '灼燒傷害 +30%', desc: '「灼燒」每層造成的傷害增加 30%。' }],
    mods: { shockDmg: 0.5, burnDmg: 1.3 },
  },
  devourer: {
    resist: [{ status: 'pull', label: '不會被拉扯', desc: '重力井／黑洞對牠無效。' }],
    weak: [{ status: 'mark', label: '印記承傷 +30%', desc: '「印記」的承傷加成由 +18% 提高到 +30%。' }],
    mods: { noPull: true, markDmgTaken: 0.3 },
  },
  flagship: {
    resist: [{ status: 'chill', label: '凍結效果 -50%', desc: '「凍結」的減速與破韌效果減半。' }],
    weak: [{ status: 'shock', label: '感電放電 +2 目標', desc: '「感電」放電額外跳 2 個目標。' }],
    mods: { chillSlow: 0.5, shockExtraTargets: 2 },
  },
}

// ============================================================================
// EQUIPMENT SLOTS & GROUNDED ARPG ITEM GENERATION
// ============================================================================
export const EQUIP_SLOTS = [
  { key: 'weapon', label: '武器', icon: '⚔', statName: '攻擊力', baseAtk: 28, baseHp: 0, baseDef: 0, baseCrit: 3 },
  { key: 'helm', label: '頭盔', icon: '⌂', statName: '生命值', baseAtk: 5, baseHp: 75, baseDef: 6, baseCrit: 1 },
  { key: 'armor', label: '胸甲', icon: '◇', statName: '防禦力', baseAtk: 4, baseHp: 115, baseDef: 11, baseCrit: 0 },
  { key: 'bracer', label: '護腕', icon: '♢', statName: '暴擊率', baseAtk: 13, baseHp: 35, baseDef: 4, baseCrit: 4 },
  { key: 'ring', label: '星戒', icon: '○', statName: '急速/爆擊', baseAtk: 15, baseHp: 25, baseDef: 3, baseCrit: 3 },
  { key: 'core', label: '星核', icon: '✹', statName: '全能核心', baseAtk: 20, baseHp: 60, baseDef: 7, baseCrit: 2 },
]

const ITEM_PREFIXES = {
  common: ['舊式', '制式', '磨損', '鍛鐵'],
  rare: ['裂界', '微光', '星塵', '秩序'],
  epic: ['紫曜', '虛空', '星墜', '時序'],
  legendary: ['太初', '星穹', '永晝', '終焉'],
  mythic: ['創世', '無盡星海', '原初神諭', '超新星'],
}

// Each noun is a base item with its own icon (ITEM_BASE_ICONS in src/components/itemArt.js).
// Rename or add a noun there too.
export const ITEM_NOUNS = {
  weapon: ['光刃', '星蝕劍', '裁決巨劍', '斬星刃', '相位鐮刀', '裂空長槍', '虛空戰斧', '雙子星刃'],
  helm: ['觀測盔', '星冕', '折躍頭罩', '神域王冠', '獸角戰盔', '機甲面罩', '守望重盔', '星武兜鍪'],
  armor: ['戰鎧', '星紋胸甲', '聖域外裝', '星神聖鎧', '棘刺戰甲', '獵影皮甲', '秘紋法袍', '巨像重甲'],
  bracer: ['脈衝腕甲', '裂隙護手', '迴響護腕', '天罰臂鎧', '雷神拳套', '霜握手套', '破甲拳甲', '織星手套'],
  ring: ['星核指環', '共鳴戒', '蒼穹印戒', '永恆星環', '永霜指環', '誓約之戒', '星輝墜飾', '星鏈護符'],
  core: ['異界核心', '黎明反應爐', '星脈心核', '奇點爐心', '浮晶聚能核', '不穩定星珠', '凝神星球', '龍魂寶珠'],
}

// Single-item power (bag sorting, auto-salvage). Stat weights match hero stat CP (engine _computeStats);
// the real equip decision uses engine.previewEquipCp, which also counts set pieces gained / lost.
export function getItemPower(item, slotEnhance = null) {
  if (!item) return 0
  const enhLevel = slotEnhance != null ? Math.max(0, Number(slotEnhance) || 0) : item.enhance || 0
  const enh = 1 + enhLevel * 0.11
  const atk = (item.atk || 0) * enh
  const hp = (item.hp || 0) * enh
  const def = (item.def || 0) * enh
  const crit = item.crit || 0
  const haste = item.haste || 0
  const aspectBonus = item.aspect ? 38 : 0
  const setBonus = item.setId ? 22 : 0
  return Math.round(atk * 3.4 + hp * 0.42 + def * 3.0 + crit * 14 + haste * 10 + aspectBonus + setBonus)
}

export function createStarterEquipment() {
  return {
    weapon: {
      id: 'starter-weapon',
      slot: 'weapon',
      name: '制式星光刃',
      rarity: 'rare',
      tier: 1,
      enhance: 0,
      atk: 30,
      hp: 0,
      def: 0,
      crit: 3,
      haste: 2,
      aspect: null,
      setId: null,
      locked: false,
      reforgeCount: 0,
    },
    helm: {
      id: 'starter-helm',
      slot: 'helm',
      name: '舊式觀測盔',
      rarity: 'common',
      tier: 1,
      enhance: 0,
      atk: 4,
      hp: 62,
      def: 5,
      crit: 1,
      haste: 1,
      aspect: null,
      setId: null,
      locked: false,
      reforgeCount: 0,
    },
    armor: {
      id: 'starter-armor',
      slot: 'armor',
      name: '制式輕型戰鎧',
      rarity: 'common',
      tier: 1,
      enhance: 0,
      atk: 3,
      hp: 94,
      def: 9,
      crit: 0,
      haste: 1,
      aspect: null,
      setId: null,
      locked: false,
      reforgeCount: 0,
    },
    bracer: {
      id: 'starter-bracer',
      slot: 'bracer',
      name: '舊式脈衝腕甲',
      rarity: 'common',
      tier: 1,
      enhance: 0,
      atk: 10,
      hp: 28,
      def: 3,
      crit: 3,
      haste: 2,
      aspect: null,
      setId: null,
      locked: false,
      reforgeCount: 0,
    },
    ring: {
      id: 'starter-ring',
      slot: 'ring',
      name: '星塵學徒戒',
      rarity: 'common',
      tier: 1,
      enhance: 0,
      atk: 12,
      hp: 20,
      def: 2,
      crit: 2,
      haste: 2,
      aspect: null,
      setId: null,
      locked: false,
      reforgeCount: 0,
    },
    core: {
      id: 'starter-core',
      slot: 'core',
      name: '微光反應爐',
      rarity: 'rare',
      tier: 1,
      enhance: 0,
      atk: 20,
      hp: 58,
      def: 7,
      crit: 2,
      haste: 2,
      aspect: null,
      setId: 'storm',
      locked: false,
      reforgeCount: 0,
    },
  }
}

export function rollRandomAspect(excludeId = null, rand = Math.random) {
  const pool = ITEM_ASPECT_LIST.filter((a) => a.id !== excludeId)
  return pool[Math.floor(rand() * pool.length)]?.id || 'chain_lightning'
}

export function generateItem(
  tier = 1,
  forcedRarity = null,
  forcedSlot = null,
  bonusHighRate = 0,
  preferredSetId = null,
  rand = Math.random
) {
  const slotDef = forcedSlot
    ? EQUIP_SLOTS.find((s) => s.key === forcedSlot) || EQUIP_SLOTS[0]
    : EQUIP_SLOTS[Math.floor(rand() * EQUIP_SLOTS.length)]

  let rarity = forcedRarity
  if (!rarity) {
    const roll = rand()
    // v7 progressive quality curve: higher zones / tiers drop dramatically better rarities across ALL sets
    let mythicChance = 0
    let legChance = 0.03
    let epicChance = 0.18
    let rareChance = 0.38
    if (tier >= 9) {
      // Zone 4 (T10) & high tower: zero common white drops, high legendary & mythic
      mythicChance = Math.min(0.22, 0.12 + bonusHighRate * 0.6)
      legChance = Math.min(0.36, 0.28 + bonusHighRate * 0.8)
      epicChance = 0.38
      rareChance = 1.0 // floor: never drops common
    } else if (tier >= 5) {
      // Zone 3 (T6)
      mythicChance = Math.min(0.14, 0.05 + bonusHighRate * 0.5)
      legChance = Math.min(0.28, 0.18 + bonusHighRate * 0.9)
      epicChance = 0.36 + bonusHighRate * 0.4
      rareChance = 0.33
    } else if (tier >= 2) {
      // Zone 2 (T3)
      mythicChance = Math.min(0.06, 0.015 + bonusHighRate * 0.3)
      legChance = Math.min(0.2, 0.1 + bonusHighRate * 0.8)
      epicChance = 0.3 + bonusHighRate * 0.6
      rareChance = 0.4
    } else {
      // Zone 1 (T1)
      mythicChance = 0
      legChance = Math.min(0.12, 0.03 + bonusHighRate * 0.6)
      epicChance = Math.min(0.32, 0.18 + bonusHighRate * 0.8)
      rareChance = 0.38
    }
    if (roll < mythicChance) rarity = 'mythic'
    else if (roll < mythicChance + legChance) rarity = 'legendary'
    else if (roll < mythicChance + legChance + epicChance) rarity = 'epic'
    else if (roll < mythicChance + legChance + epicChance + rareChance) rarity = 'rare'
    else rarity = 'common'
  }

  const rarityInfo = RARITIES[rarity] || RARITIES.rare
  // Grounded tier scaling (+18% per tier, no runaway explosion!)
  const tierScale = 1 + (Math.max(1, tier) - 1) * 0.18
  const variance = () => 0.9 + rand() * 0.2
  const prefixes = ITEM_PREFIXES[rarity] || ITEM_PREFIXES.rare
  const nouns = ITEM_NOUNS[slotDef.key]

  // Roll Gear Set (Rare 30%, Epic 75%, Legendary/Mythic 100%; uniform across all 8 sets unless explicitly preferred)
  let setId = null
  const setRollChance = rarity === 'mythic' || rarity === 'legendary' ? 1.0 : rarity === 'epic' ? 0.75 : rarity === 'rare' ? 0.3 : 0
  if (rand() < setRollChance) {
    if (preferredSetId && GEAR_SETS[preferredSetId] && rand() < 0.72) {
      setId = preferredSetId
    } else {
      setId = GEAR_SET_LIST[Math.floor(rand() * GEAR_SET_LIST.length)].id
    }
  }

  const setPrefix = setId ? `${GEAR_SETS[setId].short}·` : ''
  const name = `${setPrefix}${prefixes[Math.floor(rand() * prefixes.length)]}${nouns[Math.floor(rand() * nouns.length)]}`

  // Epic 40%, Legendary/Mythic 100% have a Legendary Aspect
  let aspect = null
  if (rarity === 'mythic' || rarity === 'legendary' || (rarity === 'epic' && rand() < 0.42)) {
    aspect = rollRandomAspect(null, rand)
  }

  return {
    id: `item-${Date.now().toString(36)}-${Math.floor(rand() * 1e9).toString(36)}`,
    slot: slotDef.key,
    name,
    rarity,
    tier: Math.max(1, tier),
    enhance: 0,
    atk: Math.round(slotDef.baseAtk * rarityInfo.mult * tierScale * variance()),
    hp: Math.round(slotDef.baseHp * rarityInfo.mult * tierScale * variance()),
    def: Math.round(slotDef.baseDef * rarityInfo.mult * tierScale * variance()),
    crit: Math.min(18, Math.round((slotDef.baseCrit * rarityInfo.mult + tier * 0.25) * variance())),
    haste: Math.min(16, Math.round((1.5 + tier * 0.3) * rarityInfo.mult * variance())),
    aspect,
    setId,
    locked: false,
    reforgeCount: 0,
  }
}

export const GUILD_BUFFS = [
  {
    id: 'atkAura',
    name: '星墜攻擊共鳴',
    icon: '⚔',
    desc: '每級提升攻擊力 +4%（最高 Lv.10）',
    baseGold: 2200,
    baseCrystals: 210,
    maxLevel: 10,
    // Shown in the research panel; must match engine.js (_computeStats atkMult).
    bonusText: (lvl) => `攻擊 +${lvl * 4}%`,
  },
  {
    id: 'critArray',
    name: '觀測暴擊星陣',
    icon: '✦',
    desc: '每級提升暴擊率 +1.5%、爆傷 +5%（最高 Lv.10）',
    baseGold: 2600,
    baseCrystals: 240,
    maxLevel: 10,
    bonusText: (lvl) => `暴擊 +${+(lvl * 1.5).toFixed(1)}%・爆傷 +${lvl * 5}%`,
  },
  {
    id: 'lootMatrix',
    name: '裂界尋寶矩陣',
    icon: '◆',
    desc: '每級提升星幣掉落 +10% 與裝備掉率 +8%（最高 Lv.10）',
    baseGold: 2000,
    baseCrystals: 180,
    maxLevel: 10,
    bonusText: (lvl) => `星幣 +${lvl * 10}%・裝備掉率 +${lvl * 8}%`,
  },
]

export const INITIAL_QUESTS = [
  {
    id: 'slay_mobs',
    title: '懸賞｜邊境巡邏',
    desc: '於任意戰鬥地區擊敗異界造物。',
    goal: 12,
    progress: 0,
    rewardGold: 1560,
    rewardCrystals: 225,
    rewardCores: 0,
    rewardExp: 1200,
    tier: 1,
    claimed: false,
  },
  {
    id: 'perfect_dodge',
    title: '試煉｜極限閃現',
    desc: '於敵方預警區內觸發「完美閃避」，磨練操作身法。',
    goal: 3,
    progress: 0,
    rewardGold: 2040,
    rewardCrystals: 300,
    rewardCores: 1,
    rewardExp: 1500,
    tier: 1,
    claimed: false,
  },
  {
    id: 'clear_tower',
    title: '征討｜深淵高塔突破',
    desc: '在「無盡深淵高塔」成功突破樓層並擊退鎮守敵軍。',
    goal: 2,
    progress: 0,
    rewardGold: 2880,
    rewardCrystals: 400,
    rewardCores: 1,
    rewardExp: 1900,
    tier: 1,
    claimed: false,
  },
  {
    id: 'slay_boss',
    title: '討伐｜深淵頭目獵殺',
    desc: '擊敗任意區域頭目或首領強襲試煉頭目。',
    goal: 1,
    progress: 0,
    rewardGold: 3120,
    rewardCrystals: 450,
    rewardCores: 2,
    rewardExp: 2200,
    tier: 1,
    claimed: false,
  },
  // ---- early content bounties ----
  {
    id: 'break_nest',
    title: '懸賞｜孢囊清除',
    desc: '在紫曜外圍荒野擊破孢囊巢，阻止幼獸繼續孵化。',
    goal: 3,
    progress: 0,
    rewardGold: 1800,
    rewardCrystals: 260,
    rewardCores: 0,
    rewardExp: 1300,
    tier: 1,
    claimed: false,
  },
  {
    id: 'wave_push',
    title: '推進｜深入邊境',
    desc: '在任一探索區清除第 10 波（含）以後的波次。',
    goal: 3,
    progress: 0,
    rewardGold: 2400,
    rewardCrystals: 340,
    rewardCores: 1,
    rewardExp: 1700,
    tier: 1,
    claimed: false,
  },
  {
    id: 'flawless_elite',
    title: '試煉｜無傷菁英',
    desc: '區域菁英出現後，在完全不受到傷害的情況下擊敗它。',
    goal: 1,
    progress: 0,
    rewardGold: 2600,
    rewardCrystals: 380,
    rewardCores: 1,
    rewardExp: 1800,
    tier: 1,
    claimed: false,
  },
  {
    id: 'punish_charger',
    title: '試煉｜破綻反擊',
    desc: '在裂地衝鋒者撞牆暈眩時擊中它（每次暈眩計 1 次）。',
    goal: 3,
    progress: 0,
    rewardGold: 3000,
    rewardCrystals: 420,
    rewardCores: 1,
    rewardExp: 2000,
    tier: 1,
    claimed: false,
    unlockZoneId: 'frontier_azure',
  },
]

// Grounded Mob Templates tuned for real combat tension (3-5 hits for mobs, real threat from Elites & Bosses!)
export const MOB_TEMPLATES = {
  crawler: {
    name: '裂痕爬獸',
    kind: 'crawler',
    color: '#9c4aff',
    baseHp: 220,
    baseAtk: 28,
    speed: 11.8,
    preferredDist: 9,
    radius: 3.4,
    exp: 18,
    gold: 16,
    crystals: 3,
  },
  hound: {
    name: '黯晶獵犬',
    kind: 'hound',
    color: '#47c8d0',
    baseHp: 275,
    baseAtk: 34,
    speed: 14.5,
    preferredDist: 10,
    radius: 3.6,
    exp: 24,
    gold: 22,
    crystals: 4,
  },
  guardian: {
    name: '殘響守衛',
    kind: 'guardian',
    color: '#ee8a4a',
    baseHp: 620,
    baseAtk: 48,
    speed: 8.6,
    preferredDist: 14,
    radius: 4.4,
    exp: 44,
    gold: 42,
    crystals: 9,
  },
  boss: {
    name: '深淵鑄王',
    kind: 'boss',
    color: '#e34a7b',
    baseHp: 3200,
    baseAtk: 74,
    speed: 7.2,
    preferredDist: 18,
    radius: 6.4,
    exp: 160,
    gold: 210,
    crystals: 38,
  },
  archer: {
    name: '星痕射手',
    kind: 'archer',
    color: '#ffb35c',
    baseHp: 190,
    baseAtk: 30,
    speed: 12.5,
    preferredDist: 22,
    radius: 3.3,
    exp: 22,
    gold: 20,
    crystals: 4,
  },
  warden: {
    name: '虛空祭司',
    kind: 'warden',
    color: '#8f7bff',
    baseHp: 300,
    baseAtk: 26,
    speed: 9.5,
    preferredDist: 20,
    radius: 3.6,
    exp: 30,
    gold: 28,
    crystals: 6,
  },
  treasure_imp: {
    name: '虛空星盜',
    kind: 'treasure_imp',
    color: '#ffd670',
    baseHp: 460,
    baseAtk: 10,
    speed: 17.5,
    preferredDist: 32,
    radius: 3.6,
    exp: 60,
    gold: 140,
    crystals: 28,
  },
  // ---- early content (zones 1-2) ----
  // 孢囊巢: stationary, hatches small crawlers until destroyed (teaches target priority)
  spore_nest: {
    name: '孢囊巢',
    kind: 'spore_nest',
    color: '#b45cff',
    baseHp: 520,
    baseAtk: 12,
    speed: 0,
    preferredDist: 0,
    radius: 4.8,
    exp: 30,
    gold: 26,
    crystals: 5,
  },
  // 爆裂爬獸: rushes in, lights a 1 s fuse circle, then explodes (hurts other mobs too)
  bomber: {
    name: '爆裂爬獸',
    kind: 'bomber',
    color: '#ff7a3d',
    baseHp: 150,
    baseAtk: 30,
    speed: 16.5,
    preferredDist: 4,
    radius: 3.2,
    exp: 16,
    gold: 14,
    crystals: 3,
  },
  // 斷層狙擊手: keeps its distance, long aim line then a piercing beam (step off the line)
  sniper: {
    name: '斷層狙擊手',
    kind: 'sniper',
    color: '#7ff0ff',
    baseHp: 210,
    baseAtk: 32,
    speed: 11,
    preferredDist: 30,
    radius: 3.3,
    exp: 26,
    gold: 24,
    crystals: 5,
  },
  // 裂地衝鋒者: telegraphed charge to the wall, then dazed and vulnerable (punish window)
  charger: {
    name: '裂地衝鋒者',
    kind: 'charger',
    color: '#ff9d4a',
    baseHp: 480,
    baseAtk: 42,
    speed: 9.2,
    preferredDist: 18,
    radius: 4.4,
    exp: 40,
    gold: 38,
    crystals: 8,
  },
}

// ============================================================================
// v5 MOB ATTACKS: every enemy hit has a windup + telegraph (see engine.js header
// for the telegraph data shapes). Damage multipliers are × mob._baseAtk.
// ============================================================================
export const MOB_ATTACKS = {
  crawler: {
    windup: 0.35, cd: 1.9, trigger: 5.5, coneRange: 9.5, arc: 1.5, dmg: 1.0,
    deathBurst: { windup: 0.6, radius: 5.5, dmg: 0.7 },
  },
  hound: {
    windup: 0.5, cd: 2.6, trigger: 20, width: 4.4, overshoot: 7, maxLength: 28, dmg: 1.2,
    staggerOnMiss: 1.2, staggerDmgTaken: 1.3,
  },
  guardian: {
    windup: 1.15, cd: 2.6, trigger: 18, radius: 6.8, dmg: 1.35,
    // frontal guard: hits from within ±frontArc/2 of guardAngle take frontDmg; guardTurn rad/s
    frontArc: (120 * Math.PI) / 180, frontDmg: 0.4, guardTurn: 1.5,
  },
  archer: {
    windup: 0.45, cd: 2.4, trigger: 34, aimLength: 30, aimWidth: 2.6, shots: 3, spread: 0.24,
    projSpeed: 26, projLife: 1.7, dmg: 0.75, retreatDist: 14,
  },
  warden: {
    windup: 0.9, cd: 3.4, trigger: 30, radius: 5.0, dmg: 0.9,
    shieldCd: 6, shieldRadius: 18, shieldPct: 0.25, shieldDuration: 5, behindDist: 8,
  },
  boss: {
    meleeWindup: 0.55, meleeTrigger: 15, coneRange: 17, arc: 1.6, dmg: 1.0, meleeCd: 1.8,
    phaseShiftInvuln: 1.5, phaseShockRadius: 16, phaseShockDmg: 1.2,
    brokenDuration: 4, brokenDmgTaken: 1.5, brokenUltBonus: 1.5,
    enrageAt: 150, enrageAtk: 1.4, enragePatternCd: 0.75,
  },
  spore_nest: { firstSpawn: 2.5, spawnCd: 6.0, maxChildren: 3, childHpMult: 0.45, childScale: 0.7 },
  bomber: { trigger: 6.5, windup: 1.0, radius: 7.5, dmg: 2.2, mobDmgPct: 0.35 },
  sniper: { windup: 1.35, cd: 3.8, trigger: 48, length: 64, width: 3.4, dmg: 1.9, retreatDist: 18 },
  charger: { windup: 1.1, cd: 4.2, trigger: 38, width: 5.4, dmg: 1.6, stunOnWall: 1.5, stunDmgTaken: 1.5 },
  // Auto-battle (AFK) reaction: how long it stands in a telegraph before stepping out
  autoReaction: 0.25,
  autoDashChance: 0.5,
  // Hit-stop: heavy hits briefly slow the sim to hitStopScale for hitStop seconds (real time)
  hitStop: 0.065,
  hitStopScale: 0.05,
}

// ============================================================================
// Early content: explore wave events + first-time wave milestones
// ============================================================================
// Zones list their events in EXPLORE_ZONES[].waveEvents; from WAVE_EVENT_TUNING.minWave on, a normal
// (non-elite) wave turns into an event with WAVE_EVENT_TUNING.chance.
export const EXPLORE_WAVE_EVENTS = {
  ambush: { id: 'ambush', name: '伏擊', desc: '異獸從四面八方包圍上來！', color: '#ff7a95' },
  nest_cluster: { id: 'nest_cluster', name: '孢囊巢穴', desc: '兩座孢囊巢正在孵化，先拆巢！', color: '#b45cff' },
  imp_rush: { id: 'imp_rush', name: '星盜潮', desc: '一群虛空星盜帶著秘寶出沒！', color: '#ffd670' },
  elite_duo: { id: 'elite_duo', name: '菁英雙人組', desc: '兩隻帶詞綴的菁英聯手出擊！', color: '#ffad5c' },
  charge_line: { id: 'charge_line', name: '衝鋒陣列', desc: '裂地衝鋒者列陣衝來，閃開後趁暈眩反擊！', color: '#ff9d4a' },
  crimson_snipers: { id: 'crimson_snipers', name: '緋紅狙擊陣', desc: '斷層狙擊手與虛空祭司組成交叉火力網，優先切後排！', color: '#ff5d8e' },
  void_phalanx: { id: 'void_phalanx', name: '星艦方陣', desc: '殘響守衛掩護祭司與狙擊手推進，繞背或破韌瓦解陣形！', color: '#56e8a6' },
}
export const WAVE_EVENT_TUNING = { minWave: 4, chance: 0.3 }

// Zone field mechanics (explore only; zone boss fights, tower and trials have none).
// Damage to the hero is `dmg` × a zone mob's attack (hound reference) at the current wave; hazards that
// say mobPct also hit mobs for that share of their max HP (elitePct for zone elites), so luring pays off.
export const ZONE_HAZARDS = {
  frontier_obsidian: {
    kind: 'bog',
    name: '孢子沼澤',
    icon: '🍄',
    desc: '地上的孢子沼澤會讓踩進去的人和怪都減速 35%。把怪引進沼澤，或自己繞開。',
    count: 3,
    radius: 7.5,
    slow: 0.65,
  },
  frontier_azure: {
    kind: 'fault',
    name: '斷層噴發',
    icon: '⚡',
    desc: '每隔幾秒，地面裂縫會沿著一條直線噴發，敵我都會受傷（怪物扣 25% 最大生命）。',
    interval: 7.5,
    windup: 1.4,
    width: 6,
    dmg: 1.4,
    mobPct: 0.25,
    elitePct: 0.06,
  },
  frontier_crimson: {
    kind: 'vent',
    name: '岩漿裂口',
    icon: '🌋',
    desc: '場上的岩漿裂口會輪流爆發，敵我都會受傷，怪物還會被施加 2 層「灼燒」。',
    count: 3,
    radius: 7,
    interval: 6.5,
    windup: 1.2,
    dmg: 1.5,
    mobPct: 0.2,
    elitePct: 0.05,
    burnStacks: 2,
  },
  frontier_emerald: {
    kind: 'pod',
    name: '不穩定殘骸艙',
    icon: '💥',
    desc: '靠近殘骸艙會啟動 1.4 秒引爆，炸傷範圍內的怪物（45% 最大生命）。把怪引過去，啟動後記得退開。',
    count: 2,
    radius: 3.5,
    triggerDist: 6,
    fuse: 1.4,
    blastRadius: 9.5,
    dmg: 1.6,
    mobPct: 0.45,
    elitePct: 0.12,
  },
}

// First time a zone's wave N is cleared: crystals (× zone tier), one guaranteed set item, maybe a skill point.
// Clearing any later wave also pays out milestones that were skipped (e.g. saves that resume past wave 10).
export const EXPLORE_WAVE_MILESTONES = [
  { wave: 5, crystalsPerTier: 120, rarity: 'epic', skillPoints: 0 },
  { wave: 10, crystalsPerTier: 260, rarity: 'legendary', skillPoints: 0 },
  { wave: 15, crystalsPerTier: 450, rarity: 'legendary', skillPoints: 1 },
]

// Fake MMO allies were removed in v4 (single-player). Kept as an empty export for compatibility.
export const ALLY_CONFIGS = []

export function getComboRank(combo) {
  if (combo >= 50) return { rank: 'SSS', color: '#ffd870', bonusPct: 18 }
  if (combo >= 34) return { rank: 'SS', color: '#ff8ec7', bonusPct: 14 }
  if (combo >= 22) return { rank: 'S', color: '#d395ff', bonusPct: 10 }
  if (combo >= 12) return { rank: 'A', color: '#70e8ff', bonusPct: 7 }
  if (combo >= 5) return { rank: 'B', color: '#78ebb2', bonusPct: 4 }
  return { rank: 'C', color: '#c4bddb', bonusPct: 0 }
}

// ============================================================================
// v4 ZONE MATERIALS (AFK farming → Zone Boss sigils → high-end crafting)
// ============================================================================
export const MATERIALS = {
  shard_obsidian: { id: 'shard_obsidian', name: '紫曜碎晶', icon: '◆', color: '#9f75ff', tier: 1, zoneId: 'frontier_obsidian', kind: 'common', desc: '紫曜外圍荒野異獸體內凝結的碎晶，鍛造討伐印記的基礎素材。' },
  core_storm: { id: 'core_storm', name: '雷核殘片', icon: '⚡', color: '#6ceeff', tier: 1, zoneId: 'frontier_obsidian', kind: 'rare', desc: '帶有星雷餘能的核心殘片，用於鍛造討伐印記與定向打造全 8 大套裝。' },
  trophy_forgelord: { id: 'trophy_forgelord', name: '鑄王熔心', icon: '♨', color: '#e34a7b', tier: 1, zoneId: 'frontier_obsidian', kind: 'trophy', desc: '深淵鑄王的熔融心核。用於神話打造與 +11 以上強化。' },

  quartz_azure: { id: 'quartz_azure', name: '蒼穹石英', icon: '◆', color: '#5bc7ff', tier: 2, zoneId: 'frontier_azure', kind: 'common', desc: '蒼穹斷層遺跡中隨處可見的高純度石英。' },
  seal_arbiter: { id: 'seal_arbiter', name: '審判徽記', icon: '⚖', color: '#ffd45c', tier: 2, zoneId: 'frontier_azure', kind: 'rare', desc: '殘響守衛佩戴的審判徽記，用於鍛造討伐印記與定向打造全 8 大套裝。' },
  trophy_arbiter: { id: 'trophy_arbiter', name: '審判者光環', icon: '☼', color: '#4fc3ff', tier: 2, zoneId: 'frontier_azure', kind: 'trophy', desc: '蒼穹審判者的光環碎片。用於神話打造與 +11 以上強化。' },

  blood_crystal: { id: 'blood_crystal', name: '緋紅血晶', icon: '◆', color: '#ff5d8e', tier: 3, zoneId: 'frontier_crimson', kind: 'common', desc: '星淵裂口滲出的血色結晶。' },
  devourer_fang: { id: 'devourer_fang', name: '噬星之牙', icon: '🦷', color: '#ff9c6e', tier: 3, zoneId: 'frontier_crimson', kind: 'rare', desc: '噬星眷屬的利牙，用於鍛造討伐印記與定向打造全 8 大套裝。' },
  trophy_devourer: { id: 'trophy_devourer', name: '噬星者心臟', icon: '❤', color: '#c94cff', tier: 3, zoneId: 'frontier_crimson', kind: 'trophy', desc: '緋紅噬星者仍在跳動的心臟。用於神話打造與 +11 以上強化。' },

  hull_alloy: { id: 'hull_alloy', name: '古艦合金', icon: '◆', color: '#56e8a6', tier: 4, zoneId: 'frontier_emerald', kind: 'common', desc: '古代星艦殘骸剝落的合金板。' },
  ship_chip: { id: 'ship_chip', name: '星艦晶片', icon: '▣', color: '#f0ce73', tier: 4, zoneId: 'frontier_emerald', kind: 'rare', desc: '仍可運作的艦載晶片，用於鍛造討伐印記與定向打造全 8 大套裝。' },
  trophy_flagship: { id: 'trophy_flagship', name: '旗艦星核', icon: '✹', color: '#ffd670', tier: 4, zoneId: 'frontier_emerald', kind: 'trophy', desc: '旗艦型審判者的動力星核。用於神話打造與 +11 以上強化。' },
}

export const MATERIAL_LIST = Object.values(MATERIALS)

// Merchant exchange: 10 common → 1 rare of the same zone
export const MATERIAL_EXCHANGE = EXPLORE_ZONES.map((z) => ({
  fromId: z.commonMaterial,
  toId: z.rareMaterial,
  ratio: 10,
  zoneId: z.id,
}))

// Gear set → targeted set crafting rare material requirement (v7: any zone's rare material can craft any of the 8 sets)
export const SET_CRAFT_MATERIAL = Object.fromEntries(
  GEAR_SET_LIST.map((s) => [s.id, { materialId: 'core_storm', qty: 20, anyRare: true }])
)

// Zone Boss (討伐戰) tuning per zone. Calibrated with a headless sim (auto AI as a stand-in
// for decent manual play): at CP = recCp × 1.0 the boss wins; at recCp × 1.3 the player wins
// in ~50-60 s. recBossCpMult is what the UI should show as the recommended CP for the fight.
// v5: telegraphed boss attacks can be dodged, so zone bosses got more HP / damage; the fight is
// gated by DPS (enrage at MOB_ATTACKS.boss.enrageAt) as much as by survival.
export const ZONE_BOSS_CONFIG = {
  frontier_obsidian: { hpMult: 20, atkMult: 4.1, nameSuffix: '', goldReward: 6000, crystalReward: 900, recBossCpMult: 1.3 },
  frontier_azure: { hpMult: 30, atkMult: 4.3, nameSuffix: '', goldReward: 13000, crystalReward: 1800, recBossCpMult: 1.3 },
  frontier_crimson: { hpMult: 31, atkMult: 7.6, nameSuffix: '', goldReward: 26000, crystalReward: 3400, recBossCpMult: 1.3 },
  frontier_emerald: { hpMult: 36, atkMult: 9.0, nameSuffix: '', affinityId: 'flagship', goldReward: 46000, crystalReward: 5600, recBossCpMult: 1.3 },
}

export const OFFLINE_REWARD_RULES = {
  minOfflineSeconds: 60,
  minBackgroundSeconds: 15,
  capSeconds: 12 * 3600, // 節能模式 (power_saving) raises this to PASSIVE_TUNING.powerSavingCapSeconds
  fullRateSeconds: 2 * 3600,
  reducedRate: 0.7,
}

// ============================================================================
// v4.1 ECONOMY (balance pass). Costs scale with gear tier via econScale(tier);
// income per kill is scaled with the multipliers below. Tower / trials / zone
// bosses share the same per-kill values.
// ============================================================================
export const ECONOMY = {
  killGoldMult: 0.25,
  killCrystalMult: 0.22,
  killExpMult: 1.0,
  // Explore-only mob toughness (zone bosses, tower and trials are unaffected)
  exploreHpMult: 2.0,
  exploreAtkMult: 1.6,
  // extra explore-only damage growth per zone: × (recCp / zone1 recCp) ^ exploreAtkZoneExp
  exploreAtkZoneExp: 0.55,
  respecGold: 2000,
}

// Cost multiplier for a gear / zone tier (dropTier 1, 3, 6, 10 → 1, 2.2, 4, 6.4)
export function econScale(tier = 1) {
  return 1 + (Math.max(1, tier) - 1) * 0.6
}

// Exp needed to go from `level` to `level + 1`. Steeper past Lv.15 so Lv.26+ is a multi-day goal.
export function expForLevel(level = 1) {
  const L = Math.max(1, Math.floor(level))
  if (L <= 15) return Math.round(2500 * Math.pow(1.25, L - 1))
  return Math.round(2500 * Math.pow(1.25, 14) * Math.pow(1.5, L - 15))
}

// Explore gear-drop table (live combat and the idle model both read this).
// Elite = the every-3rd-wave zone elite (kind 'boss' in explore).
export const EXPLORE_DROPS = {
  normalItem: 0.004,
  guardianItem: 0.008,
  impItem: 0.12,
  eliteItem: 0.06,
  eliteChestChance: 0.05,
  eliteChestItems: 1, // 1 epic+ item
}

// ============================================================================
// v7.2 ACHIEVEMENTS & BESTIARY (Completion, Lore & Tactical Reference)
// ============================================================================
export const ACHIEVEMENTS = [
  {
    id: 'first_blood',
    name: '初入星淵',
    icon: '⚔',
    color: '#71e0a0',
    desc: '累計擊敗 50 隻異界敵人',
    reward: { gold: 1500, crystals: 150, cores: 0 },
  },
  {
    id: 'slayer_1000',
    name: '千敵斬滅',
    icon: '🔥',
    color: '#ff9d5c',
    desc: '累計擊敗 1,000 隻異界敵人',
    reward: { gold: 6000, crystals: 600, cores: 1 },
  },
  {
    id: 'perfect_dodger',
    name: '幽影舞者',
    icon: '✧',
    color: '#72ebff',
    desc: '累計觸發 20 次「完美閃避」',
    reward: { gold: 3000, crystals: 350, cores: 1 },
  },
  {
    id: 'combo_sss',
    name: '星穹狂潮',
    icon: '⚡',
    color: '#ffd670',
    desc: '達成 50 連擊（SSS 評價）',
    reward: { gold: 3500, crystals: 400, cores: 1 },
  },
  {
    id: 'clear_z1',
    name: '鑄王終結者',
    icon: '☠',
    color: '#9f75ff',
    desc: '首次討伐第 1 區頭目【深淵鑄王】',
    reward: { gold: 3000, crystals: 300, cores: 1 },
  },
  {
    id: 'clear_z2',
    name: '斷層破壁者',
    icon: '⚖',
    color: '#5bc7ff',
    desc: '首次討伐第 2 區頭目【蒼穹審判者】',
    reward: { gold: 6000, crystals: 600, cores: 1 },
  },
  {
    id: 'clear_z3',
    name: '星淵獵手',
    icon: '🩸',
    color: '#ff5d8e',
    desc: '首次討伐第 3 區頭目【緋紅噬星者】',
    reward: { gold: 10000, crystals: 1000, cores: 2 },
  },
  {
    id: 'clear_all_zones',
    name: '遺跡戰線制霸',
    icon: '👑',
    color: '#ffd670',
    desc: '討伐全部 4 區頭目，擊破【星艦審判長】',
    reward: { gold: 25000, crystals: 2500, cores: 4 },
  },
  {
    id: 'tower_10',
    name: '深淵攀登者',
    icon: '🗼',
    color: '#b17bff',
    desc: '突破無盡深淵高塔第 10 層',
    reward: { gold: 5000, crystals: 500, cores: 2 },
  },
  {
    id: 'tower_20',
    name: '虛空行者',
    icon: '🌌',
    color: '#6ceeff',
    desc: '突破無盡深淵高塔第 20 層',
    reward: { gold: 12000, crystals: 1200, cores: 3 },
  },
  {
    id: 'resonance_awake',
    name: '完全覺醒',
    icon: '✦',
    color: '#ffad5c',
    desc: '6 部位總強化達到 +42（解鎖套裝覺醒 III）',
    reward: { gold: 15000, crystals: 1500, cores: 3 },
  },
  {
    id: 'rune_collector',
    name: '符文學者',
    icon: '⬡',
    color: '#d49cff',
    desc: '解鎖至少 8 顆雙槽技能符文',
    reward: { gold: 6000, crystals: 800, cores: 2 },
  },
]

export const BESTIARY_ENTRIES = [
  { kind: 'crawler', name: '裂痕爬獸', role: '蜂群近戰', lore: '從星際裂縫湧出的基礎蟲群，單體脆弱但死後體內星能會短暫膨脹引爆。', tip: '擊殺後留意腳下 0.6 秒自爆圈，及時移步。' },
  { kind: 'hound', name: '黯晶獵犬', role: '高速突襲', lore: '背脊嵌滿晶刺的星淵掠食者，習慣蓄力直線撲殺獵物。', tip: '側向閃避直線預警後，牠會踉蹌 1.2 秒並承傷 +30% 且必吃暴擊。' },
  { kind: 'guardian', name: '殘響守衛', role: '重裝盾衛', lore: '古代遺跡的自動防衛構裝體，正面裝甲能吸收大量衝擊。', tip: '正面攻擊減傷 60%！繞到背後或先打滿破韌條再爆發。' },
  { kind: 'archer', name: '星痕射手', role: '遠程壓制', lore: '擅長保持距離並齊射三連星痕箭的遠距異種。', tip: '利用突進或閃現拉近距離，或側向走位穿過扇形彈道間隙。' },
  { kind: 'warden', name: '虛空祭司', role: '護盾支援', lore: '潛伏於陣線後方的能量操縱者，定期為周遭友軍展開 25% 生命護盾。', tip: '優先集火目標！別讓牠反覆幫前排補盾拖長戰鬥。' },
  { kind: 'spore_nest', name: '孢囊巢', role: '孵化巢穴', lore: '紮根於裂谷岩層的活體孵化囊，每隔 6 秒孵出一隻幼獸。', tip: '不會移動但會不斷增兵，進場第一時間優先拆除。' },
  { kind: 'bomber', name: '爆裂爬獸', role: '自爆工兵', lore: '背部鼓脹高熱星核囊的突變爬獸，貼身後點燃 1 秒引信自爆。', tip: '引爆也會炸傷周圍敵人 35% 最大生命！可引怪同歸於盡，或在引爆前搶殺取消。' },
  { kind: 'sniper', name: '斷層狙擊手', role: '長距狙殺', lore: '架設超遠距星能光束的精銳射手，鎖定後發射貫穿全場的致命光束。', tip: '看到細長雷射瞄準線（1.35 秒）立刻垂直走開，切忌直線後退。' },
  { kind: 'charger', name: '裂地衝鋒者', role: '破陣重騎', lore: '覆蓋角質重甲的巨獸，蓄力後會筆直猛衝直到撞上邊界牆壁。', tip: '閃開衝鋒路徑，牠撞牆後會暈眩 1.5 秒、承傷 +50% 且必吃暴擊！' },
  { kind: 'treasure_imp', name: '虛空星盜', role: '秘寶逃犯', lore: '背負大量星幣與高階裝備的狡猾小鬼，見到行者只會拚命逃跑。', tip: '不會還手，善用突進、凍結減速或加速技能全力追殺！' },
  { kind: 'boss_forgelord', name: '深淵鑄王', role: '第 1 區頭目', lore: '盤據紫曜裂谷的熔爐巨像，擅長隕星轟擊、裂界光束與環形新星。', tip: '抗灼燒、弱凍結（2× 疊層）。環形新星內圈安全，可貼身輸出。' },
  { kind: 'boss_arbiter', name: '蒼穹審判者', role: '第 2 區頭目', lore: '蒼穹斷層的裁決兵器，能施放十字雷射、追蹤光球與全場審判。', tip: '抗感電、弱灼燒（+30%）。全場審判務必站進綠色安全圈，還能回復 +12 共鳴。' },
  { kind: 'boss_devourer', name: '緋紅噬星者', role: '第 3 區頭目', lore: '吞噬星核的深淵巨獸，以重力漩渦拉扯獵物並傾瀉螺旋彈幕。', tip: '免疫拉扯、弱印記（承傷 +30%）。遇到漩渦拉扯請扣好閃現逃出爆圈。' },
  { kind: 'boss_flagship', name: '星艦審判長', role: '第 4 區最終頭目', lore: '沉睡於翡翠古星艦骸核心的旗艦級主宰，操控軌道雙光束、炮火齊射與星核超載。', tip: '抗凍結、弱感電（放電 +2 目標）。利用感電連鎖同時清掉展開的護衛與炮陣，並抓準星核超載安全圈反打！' },
]

export const DEFAULT_KEYBINDS = {
  skill1: '1',
  skill2: '2',
  skill3: '3',
  skill4: '4',
  skill5: '5',
  dash: ' ',
  ult: 'r',
  auto: 't',
  target: 'Tab',
  strike: 'j',
  guard: 'k',
}

export const KEYBIND_ACTIONS = [
  { id: 'strike', label: '三段連擊' },
  { id: 'guard', label: '精準格擋' },
  { id: 'skill1', label: '技能槽 1' },
  { id: 'skill2', label: '技能槽 2' },
  { id: 'skill3', label: '技能槽 3' },
  { id: 'skill4', label: '技能槽 4' },
  { id: 'skill5', label: '技能槽 5' },
  { id: 'dash', label: '閃現 / 閃避' },
  { id: 'ult', label: '終極技' },
  { id: 'auto', label: '切換自動掛機' },
  { id: 'target', label: '切換鎖定目標' },
]

export function normalizeKeybindKey(rawKey) {
  if (typeof rawKey !== 'string' || !rawKey.length) return null
  if (rawKey === 'Escape' || rawKey === 'Meta' || rawKey === 'OS' || rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Shift') {
    return null
  }
  if (rawKey === ' ' || rawKey === 'Spacebar' || rawKey.toLowerCase() === 'space') return ' '
  if (rawKey === 'Tab' || rawKey.toLowerCase() === 'tab') return 'Tab'
  if (rawKey.length === 1) return rawKey.toLowerCase()
  if (/^F([1-9]|1[0-2])$/i.test(rawKey)) return rawKey.toUpperCase()
  return null
}

export function formatKeybindLabel(key) {
  if (key === ' ') return 'Space'
  if (key === 'Tab') return 'Tab'
  if (!key) return '—'
  return String(key).toUpperCase()
}
