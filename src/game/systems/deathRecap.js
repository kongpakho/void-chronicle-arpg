// Pure domain helpers for death recap formatting, source labels, and combat tips.

export const HAZARD_ATTACKS = {
  faultEruption: '斷層噴發',
  ventEruption: '岩漿裂口',
  podBlast: '不穩定殘骸艙',
}

export const DEATH_ATTACK_LABELS = {
  bite: '撲咬',
  houndDash: '衝刺撲擊',
  slam: '重擊',
  archerAim: '連射箭矢',
  projectile: '彈幕',
  beam: '光束',
  sniperBeam: '貫穿光束',
  chargerRush: '直線衝鋒',
  bomberBlast: '自爆',
  deathBurst: '死亡爆裂',
  wardenOrb: '虛空法球',
  bossMelee: '頭目重擊',
  ringNova: '環形新星',
  meteor: '隕星',
  storm: '風暴',
  vortexBurst: '漩渦爆發',
  phaseShock: '相位衝擊',
  volley: '彈幕齊射',
  orbitalSweep: '軌道雙光束',
  coreOverload: '星核超載',
  turretBarrage: '艦載炮火齊射',
  faultEruption: '斷層噴發',
  ventEruption: '岩漿噴發',
  podBlast: '殘骸艙爆炸',
}

export const DEATH_TIPS = {
  sniperBeam: '狙擊手瞄準線出現後 1.35 秒發射：橫向閃開，或躲到其他怪物後面',
  chargerRush: '衝鋒者會直線衝到牆邊：往側面閃，撞牆暈眩時必定暴擊',
  bomberBlast: '爆裂爬獸的引信圈出現就離開，或在引爆前擊殺它',
  archerAim: '射手的箭會沿預警線飛來：拉開角度或用虛空盾擋',
  houndDash: '獵犬蓄力後直線撲擊：預警出現時往側邊閃現',
  bossMelee: '頭目重擊有明顯前搖：預警出現時用閃現躲開，或練習完美閃避',
  orbitalSweep: '軌道雙光束會封鎖十字與斜向通道：看準夾角空隙再閃現穿越',
  coreOverload: '星核超載爆發前務必站進綠色安全區，成功躲過還能獲得共鳴獎勵',
  turretBarrage: '艦載炮陣會朝你齊射能量彈幕：保持橫向繞圈移動或用護盾吸收',
  ringNova: '環形新星的安全區在環內或環外，看清預警再移動',
  faultEruption: '斷層噴發會從牆到牆：看到預警線就橫向離開',
  ventEruption: '岩漿裂口輪流爆發：避開正在發光的裂口',
  podBlast: '靠近殘骸艙會啟動引信：繞開或引怪過去炸',
  deathBurst: '某些怪物死亡時會爆裂：擊殺後先退開',
}

export function buildDeathRecap(engine, source, lethalDmg) {
  const hits = (engine._recentHits || []).filter((h) => engine.time - h.time < 5)
  const total = hits.reduce((a, h) => a + h.dmg, 0)
  const src = source || {}
  const attackName = DEATH_ATTACK_LABELS[src.attack] || '攻擊'
  const who = src.kind === 'hazard' ? src.name : src.name ? `${src.elite ? '菁英 ' : ''}${src.name}` : null
  const byText = who ? `被【${who}】的「${attackName}」擊倒（-${lethalDmg}）` : `被「${attackName}」擊倒（-${lethalDmg}）`
  // biggest contributor in the last 5 s
  const byName = {}
  for (const h of hits) {
    const key = h.kind === 'hazard' ? h.name : h.name || DEATH_ATTACK_LABELS[h.attack] || '攻擊'
    byName[key] = (byName[key] || 0) + h.dmg
  }
  const top = Object.entries(byName).sort((a, b) => b[1] - a[1])[0] || null
  const tip =
    DEATH_TIPS[src.attack] ||
    (hits.length >= 4 ? '同時被多個敵人圍攻：先閃現拉開距離，再用範圍技能清場' : '注意紅色預警範圍，看到預警就閃避或拉開距離')
  return {
    byText,
    by: who,
    attack: attackName,
    attackId: src.attack || null,
    lethal: lethalDmg,
    burst: total,
    hits: hits.length,
    topSource: top ? { name: top[0], dmg: top[1] } : null,
    tip,
    wave: engine.wave || 0,
    stage: engine.stageModeId,
  }
}
