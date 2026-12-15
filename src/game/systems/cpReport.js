import { EQUIP_SLOTS, GEAR_SETS, GEAR_SET_LIST, getItemPower } from '../constants.js'

/**
 * CP system v2: breaks down CP sources and ranks concrete upgrade steps.
 */
export function buildCpReport(engine) {
  const s = engine._computeStats()
  const raw = [
    { id: 'atk', label: '攻擊', color: '#ff8a5c', value: s.atk * 3.4 },
    { id: 'hp', label: '生命', color: '#ff5f7a', value: s.maxHp * 0.42 },
    { id: 'def', label: '防禦', color: '#7fb0ff', value: s.def * 3.0 },
    { id: 'crit', label: '暴擊', color: '#ffd670', value: s.critChance * 14 + (s.critMult - 1) * 120 },
    { id: 'haste', label: '急速', color: '#6df2b0', value: s.haste * 10 },
  ]
  const rawSum = raw.reduce((a, p) => a + p.value, 0) || 1
  const parts = raw.map((p) => ({ ...p, value: Math.round((p.value / rawSum) * s.statCp) }))
  const setValue = s.cp - s.statCp
  if (setValue > 0) parts.push({ id: 'set', label: '套裝', color: '#c47dff', value: setValue })

  const advice = []
  // 1) best bag upgrade per slot (whole-build CP, sets included)
  const previews = engine.getEquipCpPreviews()
  const bestBySlot = {}
  for (const pv of Object.values(previews)) {
    if (pv.delta <= 0) continue
    if (!bestBySlot[pv.slot] || pv.delta > bestBySlot[pv.slot].delta) bestBySlot[pv.slot] = pv
  }
  for (const pv of Object.values(bestBySlot)) {
    const item = engine.inventory.find((it) => it.id === pv.itemId)
    advice.push({
      type: 'equip',
      id: `equip-${pv.itemId}`,
      itemId: pv.itemId,
      slot: pv.slot,
      gain: pv.delta,
      affordable: true,
      title: `換上 ${item?.name || '背包裝備'}`,
      detail: pv.setChanges?.some((c) => c.gained)
        ? '會啟動新的套裝效果'
        : pv.setChanges?.some((c) => c.lost)
          ? '注意：會拆掉已啟動的套裝'
          : '背包裡有更好的裝備',
    })
  }
  // 2) next slot enhancement per slot (simulated +1)
  for (const slotDef of EQUIP_SLOTS) {
    const info = engine.getEnhanceInfo(slotDef.key)
    if (!info || info.isMax) continue
    const prev = engine.slotEnhance[slotDef.key] || 0
    engine.slotEnhance[slotDef.key] = prev + 1
    let after
    try {
      after = engine._computeStats().cp
    } finally {
      engine.slotEnhance[slotDef.key] = prev
    }
    const gain = after - s.cp
    if (gain <= 0) continue
    advice.push({
      type: 'enhance',
      id: `enh-${slotDef.key}`,
      slot: slotDef.key,
      gain,
      affordable: Boolean(info.canAfford),
      successRate: info.successRate,
      title: `${slotDef.label}部位強化到 +${prev + 1}`,
      detail: `${info.costGold.toLocaleString()} 星幣 · ${info.costCrystals} 星晶${info.costCores ? ` · ${info.costCores} 核心` : ''}${info.successRate < 100 ? ` · 成功率 ${info.successRate}%` : ''}`,
    })
  }
  // 3) sets one piece away from their next threshold
  const counts = engine._getGearSetCounts()
  for (const def of GEAR_SET_LIST) {
    const c = counts[def.id] || 0
    if (c === 1 || c === 3) {
      advice.push({
        type: 'set',
        id: `set-${def.id}`,
        setId: def.id,
        gain: 0,
        affordable: false,
        title: `再 1 件${def.short}啟動 ${c + 1} 件效果`,
        detail: '去探索區刷，或到鍛造定向打造這個套裝',
      })
    }
  }
  advice.sort((a, b) => (b.affordable === a.affordable ? b.gain - a.gain : b.affordable ? 1 : -1))
  return {
    cp: s.cp,
    statCp: s.statCp,
    setPct: Math.round((s.setCpBonus || 0) * 100),
    parts,
    advice: advice.slice(0, 6),
    upgradeCount: Object.keys(bestBySlot).length,
  }
}

/**
 * One-click "wear this set" loadout solver (4+2 and loose builds).
 */
export function buildSetLoadouts(engine) {
  const cand = engine._loadoutCandidates()
  const slots = EQUIP_SLOTS.map((d) => d.key)
  const power = (it) => getItemPower(it)
  const best = (slot, pred = () => true) => {
    let pick = null
    for (const it of cand[slot]) if (pred(it) && (!pick || power(it) > power(pick))) pick = it
    return pick
  }
  const current = engine._computeStats().cp
  const describe = (map) => {
    const counts = {}
    for (const it of Object.values(map)) if (it?.setId) counts[it.setId] = (counts[it.setId] || 0) + 1
    return counts
  }
  const pack = (id, kind, map, cp) => {
    const counts = describe(map)
    const sets = Object.entries(counts)
      .filter(([, c]) => c >= 2)
      .sort((a, b) => (a[0] === id ? -1 : b[0] === id ? 1 : b[1] - a[1]))
      .map(([setId, c]) => ({ setId, count: c, short: GEAR_SETS[setId]?.short, color: GEAR_SETS[setId]?.color }))
    const swaps = slots.filter((k) => map[k] && map[k] !== engine.equipment[k]).length
    return {
      id,
      kind,
      setId: kind === 'set' ? id : null,
      label: kind === 'loose' ? '散裝' : sets.map((x) => `${x.short} ${x.count}`).join(' + '),
      sets,
      cp,
      delta: cp - current,
      swaps,
      items: Object.fromEntries(slots.map((k) => [k, map[k]?.id || null])),
    }
  }

  const options = []
  const loose = {}
  for (const k of slots) {
    const it = best(k)
    if (it) loose[k] = it
  }
  options.push(pack('loose', 'loose', loose, engine._evalLoadoutCp(loose)))

  const combos = (arr, n) => {
    if (n === 0) return [[]]
    if (arr.length < n) return []
    const [head, ...rest] = arr
    return [...combos(rest, n - 1).map((c) => [head, ...c]), ...combos(rest, n)]
  }
  for (const def of GEAR_SET_LIST) {
    const A = def.id
    const slotsA = slots.filter((k) => cand[k].some((it) => it.setId === A))
    if (slotsA.length < 2) continue
    const k = Math.min(4, slotsA.length)
    let top = null
    for (const pick of combos(slotsA, k)) {
      const base = {}
      for (const sk of pick) base[sk] = best(sk, (it) => it.setId === A)
      const rest = slots.filter((sk) => !pick.includes(sk))
      const fillers = [null, ...GEAR_SET_LIST.map((d) => d.id).filter((id) => id !== A)]
      for (const B of fillers) {
        const map = { ...base }
        let ok = true
        if (B) {
          const bSlots = rest.filter((sk) => cand[sk].some((it) => it.setId === B))
          if (bSlots.length < 2) continue
          const ranked = bSlots
            .map((sk) => ({ sk, it: best(sk, (it) => it.setId === B) }))
            .sort((x, y) => power(y.it) - power(x.it))
            .slice(0, 2)
          for (const r of ranked) map[r.sk] = r.it
        }
        for (const sk of rest) {
          if (map[sk]) continue
          map[sk] = best(sk, (it) => it.setId !== A) || best(sk)
          if (!map[sk]) ok = false
        }
        if (!ok && Object.keys(map).length === 0) continue
        const cp = engine._evalLoadoutCp(map)
        if (!top || cp > top.cp) top = { map, cp }
      }
    }
    if (top) options.push(pack(A, 'set', top.map, top.cp))
  }
  const bestCp = Math.max(...options.map((o) => o.cp))
  for (const o of options) o.best = o.cp === bestCp
  return { current, options }
}
