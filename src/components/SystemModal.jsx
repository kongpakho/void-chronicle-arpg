import React, { useEffect, useMemo, useState } from 'react'
import {
  MaterialCostChips,
  MaterialExchange,
  MaterialsStash,
  canAffordMaterials,
  getZoneBoss,
  getZoneBossInfo,
  getZoneMaterials,
  isZoneUnlocked,
} from './AfkUI.jsx'
import { BossAffinityChips, getBossAffinity } from './StatusUI.jsx'
import { ItemIcon, MatIcon, MobIcon, SetIcon, SlotIcon } from './GameIcon.jsx'
import ZoneArt, { ZoneRouteMap } from './ZoneArt.jsx'
import HeroPaperdoll, { HeroFigure } from './HeroPaperdoll.jsx'
import CpAnalysis from './CpAnalysis.jsx'
import LoadoutPicker from './LoadoutPicker.jsx'
import { getHeroLook } from '../game/items.js'
import SkillsPanel from './SkillsPanel.jsx'
import SaveManager from './SaveManager.jsx'
import {
  BLESSINGS,
  EQUIP_SLOTS,
  EXPLORE_WAVE_MILESTONES,
  EXPLORE_ZONES,
  GEAR_SETS,
  GEAR_SET_LIST,
  GUILD_BUFFS,
  ITEM_ASPECTS,
  ITEM_ASPECT_LIST,
  MOB_TEMPLATES,
  RARITIES,
  SET_RESONANCE_TIERS,
  SHOP_ITEMS,
  TRIAL_MODES,
  ZONE_HAZARDS,
  getItemPower,
  getSetResonanceTier,
} from '../game/constants.js'


// 4 tab groups with sub-tabs (設定 lives on its own gear icon)
const MODAL_GROUPS = [
  { id: 'sortie', label: '出擊', icon: '🌀', tabs: ['傳送門'] },
  { id: 'hero', label: '角色', icon: '♙', tabs: ['角色', '技能'] },
  { id: 'gear', label: '裝備', icon: '▦', tabs: ['背包', '素材', '鍛造'] },
  { id: 'base', label: '據點', icon: '⚖', tabs: ['商店', '研究', '懸賞'] },
]

function findModalGroup(tab) {
  return MODAL_GROUPS.find((g) => g.tabs.includes(tab)) || null
}

const SETTING_ITEMS = [
  { key: 'effects', label: '畫面特效' },
  { key: 'numbers', label: '戰鬥跳字' },
  { key: 'pickup', label: '自動撿取戰利品' },
  { key: 'sfx', label: '戰鬥音效 (SFX)' },
  { key: 'bgm', label: '背景音樂 (BGM)' },
  { key: 'shake', label: '螢幕震動回饋' },
  { key: 'cinematic', label: '電影級光影（泛光、調色、霧氣；較耗效能）' },
]

const AUTO_SELL_OPTIONS = [
  { value: 'off', label: '關閉' },
  { value: 'common', label: '自動售出普通(白)' },
  { value: 'rare', label: '自動售出精良(藍)以下' },
]

const REFORGEABLE_RARITIES = new Set(['epic', 'legendary', 'mythic'])
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic']
const BLESSING_MAP = Object.fromEntries(BLESSINGS.map((b) => [b.id, b]))
const ELIXIR_MAP = Object.fromEntries(SHOP_ITEMS.filter((i) => i.kind === 'elixir').map((i) => [i.id, i]))

function getItemSellGold(item) {
  if (!item) return 0
  const r = RARITIES[item.rarity] || RARITIES.common
  const tierMult = 1 + Math.max(0, (item.tier || 1) - 1) * 0.14
  return Math.round(r.sellGold * tierMult + (item.enhance || 0) * 28)
}

function getItemSalvageCrystals(item) {
  if (!item) return 0
  const r = RARITIES[item.rarity] || RARITIES.common
  const tierMult = 1 + Math.max(0, (item.tier || 1) - 1) * 0.12
  return Math.round(r.salvageCrystals * tierMult + (item.enhance || 0) * 8)
}

function resolveActiveAspects(hud) {
  const seen = new Set()
  const result = []
  const pushAspect = (entry) => {
    if (!entry) return
    const id = typeof entry === 'string' ? entry : entry.id
    if (!id || seen.has(id)) return
    const base = ITEM_ASPECTS[id]
    const merged = base ? { ...base, ...(typeof entry === 'object' ? entry : {}) } : typeof entry === 'object' ? entry : null
    if (merged) {
      seen.add(id)
      result.push(merged)
    }
  }

  const raw = hud?.activeAspects
  if (Array.isArray(raw)) raw.forEach(pushAspect)
  else if (raw instanceof Set) raw.forEach(pushAspect)
  else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([id, val]) => {
      if (val) pushAspect(id)
    })
  }

  if (result.length === 0 && hud?.equipment) {
    Object.values(hud.equipment).forEach((item) => {
      if (item?.aspect) pushAspect(item.aspect)
    })
  }
  return result
}

function resolveBlessings(rawBlessings) {
  if (!rawBlessings) return []
  const counts = new Map()
  const customMeta = new Map()

  if (Array.isArray(rawBlessings)) {
    rawBlessings.forEach((entry) => {
      if (!entry) return
      if (typeof entry === 'string') {
        counts.set(entry, (counts.get(entry) || 0) + 1)
      } else if (typeof entry === 'object' && entry.id) {
        const add = typeof entry.count === 'number' ? entry.count : typeof entry.stacks === 'number' ? entry.stacks : 1
        counts.set(entry.id, (counts.get(entry.id) || 0) + add)
        customMeta.set(entry.id, entry)
      }
    })
  } else if (typeof rawBlessings === 'object') {
    Object.entries(rawBlessings).forEach(([id, val]) => {
      const n = typeof val === 'number' ? val : val?.count || (val ? 1 : 0)
      if (n > 0) {
        counts.set(id, n)
        if (typeof val === 'object') customMeta.set(id, val)
      }
    })
  }

  return Array.from(counts.entries())
    .map(([id, count]) => {
      const base = BLESSING_MAP[id] || {}
      const custom = customMeta.get(id) || {}
      return {
        id,
        count,
        name: custom.name || base.name || id,
        icon: custom.icon || base.icon || '✦',
        color: custom.color || base.color || '#ffd870',
        desc: custom.desc || base.desc || '',
      }
    })
    .filter((b) => b.count > 0)
}

function resolveActiveElixirs(hud) {
  const raw = hud?.activeElixirs || hud?.elixirs
  const ids = new Set()
  if (Array.isArray(raw)) {
    raw.forEach((e) => {
      const id = typeof e === 'string' ? e : e?.id
      if (id) ids.add(id)
    })
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([id, v]) => {
      if (v) ids.add(id)
    })
  }
  return ids
}

function resolveSetCounts(hud) {
  const counts = {}
  if (hud?.equipment) {
    Object.values(hud.equipment).forEach((item) => {
      if (item?.setId && GEAR_SETS[item.setId]) {
        counts[item.setId] = (counts[item.setId] || 0) + 1
      }
    })
  }
  return counts
}

function StatDelta({ label, nextVal, curVal, suffix = '' }) {
  const diff = (nextVal || 0) - (curVal || 0)
  return (
    <div className="compare-row">
      <span>{label}</span>
      <b>
        {nextVal || 0}
        {suffix}
      </b>
      <em className={diff > 0 ? 'delta-pos' : diff < 0 ? 'delta-neg' : 'delta-zero'}>
        {diff > 0 ? `+${diff}${suffix}` : diff < 0 ? `${diff}${suffix}` : '±0'}
      </em>
    </div>
  )
}

export default function SystemModal({ activePanel, setActivePanel, hud, engine, onSyncHud }) {
  // Portal sub-tab & tower floor selector (defaults to highest reached floor: highestTowerFloor + 1)
  const [portalTab, setPortalTab] = useState('explore')
  const highestTowerFloor = Math.max(0, hud.highestTowerFloor ?? 0)
  const resumeTowerFloor = Math.max(1, highestTowerFloor + 1)
  const [selectedTowerFloor, setSelectedTowerFloor] = useState(resumeTowerFloor)

  // Inventory filters, sort & bulk cleanup
  const [slotFilter, setSlotFilter] = useState('all')
  const [rarityFilter, setRarityFilter] = useState('all')
  const [specialFilter, setSpecialFilter] = useState('all')
  const [bagSort, setBagSort] = useState('cp')
  const [bulkMode, setBulkMode] = useState('sell') // 'sell' | 'salvage'
  const [selectedBagId, setSelectedBagId] = useState(null)

  // Blacksmith sub-tabs & selections
  const [forgeTab, setForgeTab] = useState('enhance') // 'enhance' | 'craft' | 'reforge'
  const [selectedSlot, setSelectedSlot] = useState('weapon')
  const [craftSlot, setCraftSlot] = useState('weapon')
  const [craftSetId, setCraftSetId] = useState('random')
  const [lastCrafted, setLastCrafted] = useState(null)

  // Settings confirm reset
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    setConfirmReset(false)
    if (activePanel === '傳送門') {
      setSelectedTowerFloor(resumeTowerFloor)
    }
  }, [activePanel, portalTab, resumeTowerFloor])

  const gold = hud.gold ?? 0
  const crystals = hud.crystals ?? 0
  const cores = hud.cores ?? 0
  const bagExpansions = hud.shopPurchases?.bag_expand ?? 0
  const maxInventory = hud.maxInventory ?? 120 + bagExpansions * 40
  const inventory = hud.inventory || []
  const equipment = hud.equipment || {}
  const materials = hud.materials || {}

  // Tower checkpoint milestones (optional lower floors: 1F, 5F, 10F, ... up to highestTowerFloor)
  const towerCheckpoints = useMemo(() => {
    if (highestTowerFloor < 1) return []
    const list = [1]
    for (let f = 5; f <= highestTowerFloor; f += 5) {
      list.push(f)
    }
    if (highestTowerFloor > 1 && !list.includes(highestTowerFloor)) {
      list.push(highestTowerFloor)
    }
    return list
  }, [highestTowerFloor])

  // Filtered & sorted inventory
  const filteredInventory = useMemo(() => {
    let list = inventory.filter((item) => {
      if (!item) return false
      if (slotFilter !== 'all' && item.slot !== slotFilter) return false
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false
      if (specialFilter === 'aspect' && !item.aspect) return false
      if (specialFilter === 'locked' && !item.locked) return false
      if (GEAR_SETS[specialFilter] && item.setId !== specialFilter) return false
      return true
    })

    const slotOrder = Object.fromEntries(EQUIP_SLOTS.map((s, idx) => [s.key, idx]))
    list = [...list].sort((a, b) => {
      if (bagSort === 'cp') return getItemPower(b) - getItemPower(a)
      if (bagSort === 'rarity') {
        const ra = RARITIES[a.rarity]?.rank || 0
        const rb = RARITIES[b.rarity]?.rank || 0
        return rb - ra || getItemPower(b) - getItemPower(a)
      }
      if (bagSort === 'tier') return (b.tier || 1) - (a.tier || 1) || getItemPower(b) - getItemPower(a)
      if (bagSort === 'slot') {
        return (slotOrder[a.slot] ?? 99) - (slotOrder[b.slot] ?? 99) || getItemPower(b) - getItemPower(a)
      }
      return 0
    })
    return list
  }, [inventory, slotFilter, rarityFilter, specialFilter, bagSort])

  useEffect(() => {
    if (!filteredInventory.length) {
      setSelectedBagId(null)
      return
    }
    if (!filteredInventory.some((item) => item.id === selectedBagId)) {
      setSelectedBagId(filteredInventory[0].id)
    }
  }, [filteredInventory, selectedBagId])

  // Smart Bulk Cleanup Previews (exact engine.previewBulkDispose contract!)
  const bulkPreviews = useMemo(() => {
    const computeOne = ({ maxRarity, obsoleteOnly }) => {
      if (typeof engine?.previewBulkDispose === 'function') {
        const res = engine.previewBulkDispose({ mode: bulkMode, maxRarity, obsoleteOnly })
        if (res && typeof res.count === 'number') {
          return {
            count: res.count,
            gold: res.gold ?? 0,
            crystals: res.crystals ?? 0,
            payout: bulkMode === 'sell' ? (res.gold ?? 0) : (res.crystals ?? 0),
          }
        }
      }

      let count = 0
      let totalGold = 0
      let totalCrystals = 0
      for (const item of inventory) {
        if (!item || item.locked) continue
        const rRank = RARITIES[item.rarity]?.rank || 1
        const withinRarity =
          !maxRarity || maxRarity === 'all' ? true : rRank <= (RARITIES[maxRarity]?.rank || 2)
        const match = obsoleteOnly
          ? Boolean(equipment[item.slot] && getItemPower(item) < getItemPower(equipment[item.slot]) && withinRarity)
          : withinRarity
        if (match) {
          count += 1
          totalGold += getItemSellGold(item)
          totalCrystals += getItemSalvageCrystals(item)
        }
      }
      return {
        count,
        gold: totalGold,
        crystals: totalCrystals,
        payout: bulkMode === 'sell' ? totalGold : totalCrystals,
      }
    }

    return {
      rare: computeOne({ maxRarity: 'rare', obsoleteOnly: false }),
      epic: computeOne({ maxRarity: 'epic', obsoleteOnly: false }),
      lowerCp: computeOne({ maxRarity: 'all', obsoleteOnly: true }),
    }
  }, [engine, inventory, equipment, bulkMode])

  const handleBulkDispose = ({ maxRarity, obsoleteOnly }) => {
    if (typeof engine?.bulkDisposeItems === 'function') {
      engine.bulkDisposeItems({ mode: bulkMode, maxRarity, obsoleteOnly })
    } else if (bulkMode === 'salvage' && typeof engine?.salvageLowRarity === 'function') {
      engine.salvageLowRarity()
    }
    onSyncHud()
  }

  const activeAspects = useMemo(() => resolveActiveAspects(hud), [hud])
  const activeBlessings = useMemo(() => resolveBlessings(hud.blessings), [hud.blessings])
  const activeElixirIds = useMemo(() => resolveActiveElixirs(hud), [hud])
  const setCounts = useMemo(() => resolveSetCounts(hud), [hud])
  const activeSetMap = useMemo(() => {
    const map = {}
    if (Array.isArray(hud.activeSets)) {
      hud.activeSets.forEach((entry) => {
        if (entry?.id) map[entry.id] = entry
      })
    }
    return map
  }, [hud.activeSets])

  // gear v7.1: whole-build CP if each bag item were equipped (set pieces gained / lost included)
  const equipPreviews = useMemo(
    () => (activePanel === '背包' && typeof engine?.getEquipCpPreviews === 'function' ? engine.getEquipCpPreviews() : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activePanel, engine, inventory, equipment, hud.stats?.cp, hud.loadout?.join(','), hud.totalSlotEnhance]
  )

  if (!activePanel) return null

  const slotEnhanceMap = hud.slotEnhance || {}
  const getSlotEnh = (slotKey) => {
    if (typeof slotEnhanceMap[slotKey] === 'number') return slotEnhanceMap[slotKey]
    return equipment[slotKey]?.enhance || 0
  }
  const totalSlotEnhance =
    typeof hud.totalSlotEnhance === 'number'
      ? hud.totalSlotEnhance
      : EQUIP_SLOTS.reduce((sum, s) => sum + getSlotEnh(s.key), 0)
  const setResonanceTier =
    typeof hud.setResonanceTier === 'number'
      ? hud.setResonanceTier
      : getSetResonanceTier(totalSlotEnhance)
  const activeResonanceDef = SET_RESONANCE_TIERS.find((t) => t.tier === setResonanceTier) || null

  const selectedBagItem = filteredInventory.find((item) => item.id === selectedBagId) || null
  const equippedCompare = selectedBagItem ? equipment[selectedBagItem.slot] || null : null
  const selectedBagAspect = selectedBagItem?.aspect ? ITEM_ASPECTS[selectedBagItem.aspect] || null : null
  const selectedBagSet = selectedBagItem?.setId ? GEAR_SETS[selectedBagItem.setId] || null : null
  const selectedBagCp = getItemPower(selectedBagItem)
  const equippedCompareCp = getItemPower(equippedCompare)
  const cpDelta = selectedBagCp - equippedCompareCp
  const selectedPreview = selectedBagItem ? equipPreviews[selectedBagItem.id] || null : null
  const selectedSetFit = selectedBagSet ? engine?.getSetLoadoutFit?.(selectedBagSet.id) || null : null
  const selectedBagSlotEnh = selectedBagItem ? getSlotEnh(selectedBagItem.slot) : 0

  const selectedSlotDef = EQUIP_SLOTS.find((s) => s.key === selectedSlot) || EQUIP_SLOTS[0]
  const selectedSlotEnh = getSlotEnh(selectedSlot)
  const selectedEquipItem = equipment[selectedSlot] || null
  const selectedEquipAspect = selectedEquipItem?.aspect ? ITEM_ASPECTS[selectedEquipItem.aspect] || null : null
  const canReforgeAspect = Boolean(selectedEquipItem && REFORGEABLE_RARITIES.has(selectedEquipItem.rarity))

  // Unified slot enhancement info directly from hud.enhanceInfo / engine.getEnhanceInfo (works even on empty slots)
  const enhanceInfo = (() => {
    const raw = hud.enhanceInfo?.[selectedSlot] || engine?.getEnhanceInfo?.(selectedSlot)
    if (raw) {
      const cur = raw.enhance ?? selectedSlotEnh
      const max = raw.maxEnhance ?? 15
      return {
        slotKey: raw.slotKey || selectedSlot,
        slotLabel: raw.slotLabel || selectedSlotDef.label,
        current: cur,
        next: cur + 1,
        max,
        isMax: Boolean(raw.isMax ?? cur >= max),
        baseRate: raw.baseRate ?? 100,
        pityBonus: raw.pityBonus ?? 0,
        successRate: raw.successRate ?? 100,
        goldCost: raw.costGold ?? 0,
        crystalCost: raw.costCrystals ?? 0,
        coreCost: raw.costCores ?? 0,
        materials: raw.materials && typeof raw.materials === 'object' ? raw.materials : null,
        canAfford: Boolean(raw.canAfford),
      }
    }
    const enh = selectedSlotEnh
    const isMax = enh >= 15
    const baseRate = enh < 4 ? 100 : Math.max(30, 90 - (enh - 3) * 8)
    return {
      slotKey: selectedSlot,
      slotLabel: selectedSlotDef.label,
      current: enh,
      next: enh + 1,
      max: 15,
      isMax,
      baseRate,
      pityBonus: 0,
      successRate: isMax ? 0 : baseRate,
      goldCost: isMax ? 0 : Math.round(600 * (enh + 1)),
      crystalCost: isMax ? 0 : Math.round(60 + enh * 50),
      coreCost: isMax ? 0 : enh >= 9 ? 2 : enh >= 5 ? 1 : 0,
      materials: null,
      canAfford: false,
    }
  })()
  const enhanceMatsOk = canAffordMaterials(enhanceInfo?.materials, materials)

  // Reforge cost directly from hud.reforgeCosts / engine.getReforgeCost
  const reforgeCost =
    hud.reforgeCosts?.[selectedSlot] ||
    engine?.getReforgeCost?.(selectedSlot) || {
      gold: 160 + (selectedEquipItem?.reforgeCount || 0) * 90,
      crystals: 40 + (selectedEquipItem?.reforgeCount || 0) * 20,
      count: selectedEquipItem?.reforgeCount || 0,
    }

  // Craft costs directly from hud.craftCosts / engine.getCraftCost.
  // Targeted set crafting adds material costs, so ask the engine with the chosen set when one is picked.
  const craftTargetSet = craftSetId === 'random' ? null : craftSetId
  const resolveCraftCost = (mythic, fallback) => {
    if (craftTargetSet) {
      if (typeof engine?.getCraftCost === 'function') {
        try {
          const res = engine.getCraftCost(mythic, craftTargetSet)
          if (res && typeof res === 'object') return res
        } catch {
          // fall through to hud snapshot
        }
      }
      const bySet = hud.craftCosts?.bySet?.[craftTargetSet]
      if (bySet) {
        const entry = mythic ? bySet.mythic : bySet.standard
        if (entry && typeof entry === 'object') return entry
      }
    }
    return (mythic ? hud.craftCosts?.mythic : hud.craftCosts?.standard) || engine?.getCraftCost?.(mythic) || fallback
  }
  const standardCraftCost = resolveCraftCost(false, { tier: 1, gold: 315, crystals: 52, cores: 0 })
  const mythicCraftCost = resolveCraftCost(true, { tier: 1, gold: 1200, crystals: 180, cores: 3 })
  const standardMatsOk = canAffordMaterials(standardCraftCost.materials, materials)
  const mythicMatsOk = canAffordMaterials(mythicCraftCost.materials, materials)
  const craftTier = standardCraftCost.tier || Math.max(1, Math.floor(highestTowerFloor / 2) + 1)

  const quests = hud.quests || []
  const claimableQuests = quests.filter((q) => !q.claimed && q.progress >= q.goal)
  const autoSellSetting = hud.settings?.autoSellRarity ?? 'off'

  const handleCraft = (mythic) => {
    const targetSet = craftSetId === 'random' ? null : craftSetId
    const crafted =
      typeof engine?.craftEquipment === 'function'
        ? engine.craftEquipment(craftSlot, targetSet, mythic)
        : null
    if (crafted && typeof crafted === 'object' && crafted.name) {
      setLastCrafted(crafted)
    }
    onSyncHud()
  }

  return (
    <div className="panel-overlay" onClick={() => setActivePanel(null)}>
      <section
        className="system-panel panel-wide"
        role="dialog"
        aria-modal="true"
        aria-label={activePanel}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <header className="system-panel-head">
          <div>
            <small>VOID CHRONICLE 4.0 // 據點系統</small>
            <h2>{activePanel}</h2>
          </div>

          <nav className="modal-nav-groups" aria-label="系統分頁">
            <div className="modal-nav-pills modal-group-pills">
              {MODAL_GROUPS.map((group) => {
                const isActiveGroup = findModalGroup(activePanel)?.id === group.id
                return (
                  <button
                    key={group.id}
                    type="button"
                    className={isActiveGroup ? 'active' : ''}
                    onClick={() => {
                      if (!isActiveGroup) setActivePanel(group.tabs[0])
                    }}
                  >
                    <span aria-hidden="true">{group.icon}</span> {group.label}
                  </button>
                )
              })}
              <button
                type="button"
                className={`modal-settings-pill ${activePanel === '設定' ? 'active' : ''}`}
                title="系統設定"
                aria-label="系統設定"
                onClick={() => setActivePanel('設定')}
              >
                ⚙
              </button>
            </div>
            {(findModalGroup(activePanel)?.tabs.length || 0) > 1 && (
              <div className="modal-sub-tabs">
                {findModalGroup(activePanel).tabs.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={activePanel === tab ? 'active' : ''}
                    onClick={() => setActivePanel(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </nav>

          <button
            type="button"
            className="modal-close-btn"
            aria-label="關閉視窗"
            onClick={() => setActivePanel(null)}
          >
            ×
          </button>
        </header>

        {/* Body */}
        <div className="system-panel-body">
          {/* ==============================================================
              1. 傳送門 (WORLD PORTAL — 3 SUB-TABS)
              ============================================================== */}
          {activePanel === '傳送門' && (
            <div className="portal-panel">
              <div className="subtab-bar">
                <button
                  type="button"
                  className={portalTab === 'explore' ? 'active' : ''}
                  onClick={() => setPortalTab('explore')}
                >
                  🗺 探索區 (掛機 / 頭目討伐)
                </button>
                <button
                  type="button"
                  className={portalTab === 'tower' ? 'active' : ''}
                  onClick={() => setPortalTab('tower')}
                >
                  🗼 深淵高塔 (手動)
                </button>
                <button
                  type="button"
                  className={portalTab === 'trial' ? 'active' : ''}
                  onClick={() => setPortalTab('trial')}
                >
                  ⏱ 限時試煉 (手動)
                </button>
              </div>

              {portalTab === 'explore' && (
                <ZoneRouteMap
                  nodes={EXPLORE_ZONES.map((zone) => ({
                    id: zone.id,
                    name: zone.name,
                    tier: zone.tier,
                    color: zone.color,
                    themeIndex: zone.themeIndex,
                    unlocked: isZoneUnlocked(hud, zone),
                    cleared: Boolean(getZoneBossInfo(hud, engine, zone.id)?.cleared ?? hud.zoneProgress?.[zone.id]?.cleared),
                    current: hud.afkZoneId === zone.id && hud.canResumeAfk,
                  }))}
                  onPick={(zoneId) =>
                    document.getElementById(`zone-card-${zoneId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                />
              )}

              {portalTab === 'explore' && (
                <div className="portal-explore-grid">
                  {EXPLORE_ZONES.map((zone) => {
                    const cpReady = (hud.stats?.cp || 0) >= zone.recCp * 0.85
                    const unlocked = isZoneUnlocked(hud, zone)
                    const prevZone = zone.unlockAfter ? EXPLORE_ZONES.find((z) => z.id === zone.unlockAfter) : null
                    const prevBoss = getZoneBoss(prevZone)
                    const boss = getZoneBoss(zone)
                    const bossInfo = getZoneBossInfo(hud, engine, zone.id)
                    const prog = hud.zoneProgress?.[zone.id]
                    const sigilCost = bossInfo?.cost || zone.bossSigilCost || null
                    const canAffordBoss =
                      typeof bossInfo?.canAfford === 'boolean'
                        ? bossInfo.canAfford
                        : canAffordMaterials(sigilCost, materials)
                    const bossCleared = Boolean(bossInfo?.cleared ?? prog?.cleared)
                    const bossClears = bossInfo?.clears ?? prog?.clears ?? 0
                    const zoneMats = getZoneMaterials(zone.id)
                    const isAfkZone = hud.afkZoneId === zone.id && hud.canResumeAfk
                    return (
                      <article
                        key={zone.id}
                        id={`zone-card-${zone.id}`}
                        className={`portal-zone-card ${unlocked ? '' : 'locked'}`}
                        style={{ '--zone-color': zone.color }}
                      >
                        <ZoneArt themeIndex={zone.themeIndex} locked={!unlocked} cleared={bossCleared} />
                        <div className="zone-card-head">
                          <div>
                            <span className="zone-tier-tag">TIER {zone.tier}</span>
                            <h3>{zone.name}</h3>
                          </div>
                          <div className={`zone-cp-tag ${cpReady ? 'ready' : 'hard'}`}>
                            <small>建議 {zone.recLevel}</small>
                            <b>CP {zone.recCp.toLocaleString()}+</b>
                          </div>
                        </div>

                        {zone.qualityLabel && (
                          <div
                            className="zone-target-set zone-quality-row"
                            style={{ '--set-color': zone.qualityColor || zone.color }}
                          >
                            <span>掉落品質：</span>
                            <b>{zone.qualityLabel}</b>
                            <small>星幣 ×{(zone.goldBonus ?? 1).toFixed(1)}</small>
                          </div>
                        )}

                        <p className="zone-desc">{zone.desc}</p>

                        <div className="zone-mobs-row">
                          <span>出沒敵種：</span>
                          {[...zone.mobs, ...(zone.specialMobs || []).map((sp) => sp.kind)]
                            .filter((k, idx, arr) => arr.indexOf(k) === idx)
                            .map((mKey) => (
                              <em key={mKey} style={{ '--mob-color': MOB_TEMPLATES[mKey]?.color }}>
                                <MobIcon kind={mKey} fallback="" /> {MOB_TEMPLATES[mKey]?.name || mKey}
                              </em>
                            ))}
                        </div>

                        {ZONE_HAZARDS[zone.id] && (
                          <div className="zone-hazard-row" title={ZONE_HAZARDS[zone.id].desc}>
                            <span>場地機制：</span>
                            <b>
                              {ZONE_HAZARDS[zone.id].icon} {ZONE_HAZARDS[zone.id].name}
                            </b>
                            <small>{ZONE_HAZARDS[zone.id].desc}</small>
                          </div>
                        )}

                        {zoneMats.length > 0 && (
                          <div className="zone-mats-row">
                            <span>素材：</span>
                            {zoneMats.map((m) => (
                              <em
                                key={m.id}
                                className={`kind-${m.kind}`}
                                style={{ '--mat-color': m.color }}
                                title={m.kind === 'trophy' ? `${m.name}（僅頭目掉落）` : m.name}
                              >
                                <MatIcon matId={m.id} fallback={m.icon} /> {m.name} <b>{(materials[m.id] || 0).toLocaleString()}</b>
                              </em>
                            ))}
                          </div>
                        )}

                        {!unlocked ? (
                          <div className="zone-lock-box">
                            🔒 需先討伐「{prevZone?.name || '上一區'}」的頭目
                            {prevBoss ? `【${prevBoss.name}】` : ''}才能解鎖
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="primary-cta zone-enter-btn"
                              onClick={() => {
                                engine.enterExplore?.(zone.id)
                                onSyncHud()
                                setActivePanel(null)
                              }}
                            >
                              {(prog?.wave || 1) > 1
                                ? `🗺 繼續探索・${zone.name}（第 ${prog.wave} 波）`
                                : `🗺 出擊掛機・${zone.name}`}
                            </button>
                            <small className="zone-afk-hint">
                              {isAfkZone ? '⟳ 上次在此掛機 · ' : ''}進入後按 T 開啟自動戰鬥即可掛機刷素材
                            </small>

                            <div className="zone-milestones" aria-label="波次里程碑">
                              <small>首次清除波次獎勵</small>
                              {EXPLORE_WAVE_MILESTONES.map((ms) => {
                                const got = Array.isArray(prog?.milestones) && prog.milestones.includes(ms.wave)
                                const reward = `◆${(ms.crystalsPerTier * zone.tier).toLocaleString()}＋${ms.rarity === 'legendary' ? '傳說' : '史詩'}套裝${ms.skillPoints ? `＋${ms.skillPoints} 技能點` : ''}`
                                return (
                                  <span
                                    key={ms.wave}
                                    className={`zone-ms-chip ${got ? 'done' : ''}`}
                                    title={got ? `已領取：${reward}` : `首次清除第 ${ms.wave} 波：${reward}`}
                                  >
                                    第 {ms.wave} 波 {got ? '✓' : reward}
                                  </span>
                                )
                              })}
                            </div>

                            <div className={`zone-boss-box ${bossCleared ? 'cleared' : ''}`}>
                              <div className="zone-boss-head">
                                <b>⚔ 討伐戰 · {boss?.name || '區域頭目'}</b>
                                <span className={`zone-boss-status ${bossCleared ? 'done' : ''}`}>
                                  {bossCleared ? `✓ 已討伐 ×${bossClears}` : '未討伐'}
                                </span>
                              </div>
                              <BossAffinityChips affinity={getBossAffinity(bossInfo, boss, zone)} />
                              <div className="cost-strip zone-boss-cost">
                                <span className="cost-label">討伐印記：</span>
                                {sigilCost ? (
                                  <MaterialCostChips cost={sigilCost} materials={materials} />
                                ) : (
                                  <span className="lack">印記資料讀取中</span>
                                )}
                              </div>
                              <p className="zone-boss-note">
                                ✋ 只能手動挑戰（無自動戰鬥）· 倒下即失敗，印記不退還
                                {!bossCleared && ' · 首次討伐解鎖下一區'}
                              </p>
                              <button
                                type="button"
                                className="mythic-cta zone-boss-btn"
                                disabled={!canAffordBoss || !sigilCost}
                                onClick={() => {
                                  const ok = engine.enterZoneBoss?.(zone.id)
                                  onSyncHud()
                                  if (ok !== false) setActivePanel(null)
                                }}
                              >
                                {canAffordBoss ? '⚔ 鍛造印記並挑戰頭目' : '素材不足 · 先去掛機刷素材'}
                              </button>
                            </div>
                          </>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}

              {portalTab === 'tower' && (
                <div className="portal-tower-wrap">
                  <div className="tower-hero-banner">
                    <div className="tower-emblem">🗼</div>
                    <div className="tower-banner-text">
                      <small>ENDLESS ABYSS TOWER · ROGUELITE 爬塔</small>
                      <h3>無盡深淵高塔</h3>
                      <p>
                        每突破 1 層即可從 3 項星界祝福中抉擇強化本趟戰力；每 5 層鎮守強化深淵頭目，擊敗解鎖檢查點並必掉【❖ 星淵核心】！
                      </p>
                    </div>
                    <div className="tower-record-box">
                      <small>最高突破紀錄</small>
                      <strong>第 {highestTowerFloor} 層</strong>
                      <span>目前戰力 {(hud.stats?.cp || 0).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="tower-checkpoint-box">
                    <div className="tower-cp-head">
                      <b>選擇出發樓層（預設從最高進度續打）</b>
                      <small>每次進入預設直接從最高進度第 {resumeTowerFloor} 層開始，亦可自選已突破的舊檢查點重打</small>
                    </div>
                    <div className="checkpoint-pills">
                      <button
                        type="button"
                        className={`checkpoint-pill new-max ${
                          selectedTowerFloor === resumeTowerFloor ? 'active' : ''
                        }`}
                        onClick={() => setSelectedTowerFloor(resumeTowerFloor)}
                      >
                        <span>🚀 最高進度 ({resumeTowerFloor}F)</span>
                        {resumeTowerFloor % 5 === 0 && <em>BOSS</em>}
                      </button>
                      {towerCheckpoints.map((fl) => (
                        <button
                          key={fl}
                          type="button"
                          className={`checkpoint-pill ${selectedTowerFloor === fl ? 'active' : ''} ${
                            fl % 5 === 0 ? 'boss-cp' : ''
                          }`}
                          onClick={() => setSelectedTowerFloor(fl)}
                        >
                          <span>第 {fl} 層</span>
                          {fl % 5 === 0 && <em>BOSS</em>}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tower-floor-preview">
                    <div className="tower-preview-info">
                      <h4>
                        預定挑戰：第 {selectedTowerFloor} 層
                        {selectedTowerFloor % 5 === 0 && (
                          <span className="boss-warn-chip">⚠ 首領鎮守層</span>
                        )}
                      </h4>
                      <div className="tower-preview-stats">
                        <span>敵人強化：HP +{Math.round((selectedTowerFloor - 1) * 38)}%</span>
                        <span>裝備階級：T{Math.max(1, Math.floor(selectedTowerFloor / 2) + 1)}</span>
                        <span className="core-reward-hint">
                          {selectedTowerFloor % 5 === 0
                            ? '✦ 首領層必掉 ❖ 星淵核心 ×1~2 + 傳說/神話裝備！'
                            : '✦ 通關可挑選 1 項本趟爬塔祝福並繼續向上攀登'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="primary-cta tower-enter-btn"
                      onClick={() => {
                        engine.enterTower?.(selectedTowerFloor)
                        onSyncHud()
                        setActivePanel(null)
                      }}
                    >
                      🗼 進入高塔・第 {selectedTowerFloor} 層
                    </button>
                  </div>
                </div>
              )}

              {portalTab === 'trial' && (
                <div className="portal-trial-grid">
                  {TRIAL_MODES.map((trial) => {
                    const canAfford = gold >= trial.entryGold
                    return (
                      <article
                        key={trial.id}
                        className="portal-trial-card"
                        style={{ '--trial-color': trial.color }}
                      >
                        <div className="trial-card-top">
                          <span className="trial-icon-box">{trial.icon}</span>
                          <span className="trial-badge">{trial.badge}</span>
                        </div>
                        <h3>{trial.name}</h3>
                        <div className="trial-meta-row">
                          <span>⏱ 限時 {trial.duration} 秒</span>
                          <span className="trial-fee">🪙 門票 {trial.entryGold} 星幣</span>
                        </div>
                        <p className="trial-desc">{trial.desc}</p>
                        <div className="trial-reward-box">✦ {trial.rewardHint}</div>
                        <button
                          type="button"
                          className="primary-cta"
                          disabled={!canAfford}
                          onClick={() => {
                            engine.enterTrial?.(trial.id)
                            onSyncHud()
                            setActivePanel(null)
                          }}
                        >
                          {canAfford
                            ? `🪙 支付 ${trial.entryGold} 星幣入場`
                            : `星幣不足 (需 ${trial.entryGold})`}
                        </button>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==============================================================
              2. 角色 (CHARACTER BUILD SHEET)
              ============================================================== */}
          {activePanel === '角色' && (
            <div className="character-sheet-wrap">
              <div className="character-sheet">
                <div className="sheet-portrait">
                  <HeroPaperdoll
                    equipment={equipment}
                    slotEnhance={slotEnhanceMap}
                    onPickSlot={() => {
                      setForgeTab('enhance')
                      setActivePanel('鍛造')
                    }}
                  >
                    <strong>mumu</strong>
                    <small>Lv.{hud.level} 曙光劍士</small>
                    <div className="portrait-record-pill">🗼 最高高塔紀錄：第 {highestTowerFloor} 層</div>
                  </HeroPaperdoll>
                </div>

                <div className="sheet-stats-grid">
                  <div className="metric-card">
                    <small>戰力 (CP)</small>
                    <b>{(hud.stats?.cp || 0).toLocaleString()}</b>
                    {(hud.stats?.setCpBonus || 0) > 0 && (
                      <em className="cp-set-share" title="屬性戰力之外，已啟動套裝效果折算的戰力加成">
                        屬性 {(hud.stats?.statCp || 0).toLocaleString()} · 套裝 +{Math.round((hud.stats?.setCpBonus || 0) * 100)}%
                      </em>
                    )}
                  </div>
                  <div className="metric-card">
                    <small>最大生命</small>
                    <b>{Math.round(hud.hero?.maxHp || 0).toLocaleString()}</b>
                  </div>
                  <div className="metric-card">
                    <small>攻擊力</small>
                    <b>{(hud.stats?.atk || 0).toLocaleString()}</b>
                  </div>
                  <div className="metric-card">
                    <small>防禦力</small>
                    <b>{(hud.stats?.def || 0).toLocaleString()}</b>
                  </div>
                  <div className="metric-card">
                    <small>暴擊率</small>
                    <b>{hud.stats?.critChance || 0}%</b>
                  </div>
                  <div className="metric-card">
                    <small>暴擊傷害</small>
                    <b>{Math.round((hud.stats?.critMult || 1.65) * 100)}%</b>
                  </div>
                  <div className="metric-card">
                    <small>急速</small>
                    <b>{hud.stats?.haste || 0}%</b>
                  </div>
                  <div className="metric-card">
                    <small>即時 DPS</small>
                    <b>{(hud.stats?.dps || 0).toLocaleString()}/s</b>
                  </div>
                </div>
              </div>

              <CpAnalysis
                engine={engine}
                hud={hud}
                onSync={onSyncHud}
                onGoForge={(tab) => {
                  setForgeTab(tab)
                  setActivePanel('鍛造')
                }}
              />

              {/* Equipped Gear & Unified Slot Enhancement Overview */}
              <div className="char-equip-section">
                <div className="char-section-head">
                  <h4>⚔ 已裝備部位與強化槽位</h4>
                  <div className="char-section-meta">
                    <span
                      className={`resonance-tier-pill ${activeResonanceDef ? 'unlocked' : ''}`}
                      style={activeResonanceDef ? { '--res-color': activeResonanceDef.color } : undefined}
                      title={activeResonanceDef ? activeResonanceDef.desc : '全部位總強化達 +12 解鎖套裝共鳴 I'}
                    >
                      {activeResonanceDef
                        ? `✦ ${activeResonanceDef.name} (總強化 +${totalSlotEnhance})`
                        : `總強化 +${totalSlotEnhance}/12`}
                    </span>
                    <button
                      type="button"
                      className="char-goto-forge-btn"
                      onClick={() => {
                        setForgeTab('enhance')
                        setActivePanel('鍛造')
                      }}
                    >
                      ⚒ 部位強化
                    </button>
                  </div>
                </div>
                <div className="char-equip-grid">
                  {EQUIP_SLOTS.map((slot) => {
                    const item = equipment[slot.key]
                    const slotEnh = getSlotEnh(slot.key)
                    const rarityInfo = item ? RARITIES[item.rarity] || RARITIES.rare : null
                    const setInfo = item?.setId ? GEAR_SETS[item.setId] : null
                    const effCp = item ? getItemPower(item, slotEnh) : 0
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        className={`equip-slot-card char-equip-card ${item ? `rarity-${item.rarity}` : ''}`}
                        onClick={() => {
                          setSelectedSlot(slot.key)
                          setForgeTab('enhance')
                          setActivePanel('鍛造')
                        }}
                        title="點擊前往鍛造強化此部位槽位"
                      >
                        {slotEnh > 0 && <span className="enhance-badge">+{slotEnh}</span>}
                        <div
                          className="equip-slot-glyph"
                          style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}
                        >
                          <ItemIcon item={item} slotKey={slot.key} size="sm" />
                        </div>
                        <div className="equip-slot-info">
                          <small>
                            {slot.label}
                            {item ? ` · CP ${effCp.toLocaleString()}` : ' · 空欄位'}
                          </small>
                          <b style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}>
                            {item ? item.name : '未裝備'}
                          </b>
                          {setInfo && (
                            <span className="equip-slot-aspect" style={{ color: setInfo.color }}>
                              <SetIcon setId={setInfo.id} fallback={setInfo.icon} /> {setInfo.name}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 8 Archetype Gear Sets & Resonance Tiers Overview */}
              <div className="char-sets-section">
                <div className="char-section-head">
                  <h4>✦ 流派套裝與強化共鳴 ({GEAR_SET_LIST.length} 大流派)</h4>
                  <div className="res-milestones-inline">
                    {SET_RESONANCE_TIERS.map((tierDef) => {
                      const unlocked = totalSlotEnhance >= tierDef.minTotal
                      return (
                        <span
                          key={tierDef.tier}
                          className={`res-milestone-chip ${unlocked ? 'unlocked' : ''}`}
                          style={{ '--tier-color': tierDef.color }}
                          title={tierDef.desc}
                        >
                          {unlocked ? '✓' : '○'} +{tierDef.minTotal} {tierDef.name}
                        </span>
                      )
                    })}
                  </div>
                </div>
                <div className="sets-overview-grid">
                  {[...GEAR_SET_LIST]
                    .sort((a, b) => (setCounts[b.id] || 0) - (setCounts[a.id] || 0))
                    .map((setDef) => {
                      const activeEntry = activeSetMap[setDef.id] || null
                      const count = activeEntry?.count ?? setCounts[setDef.id] ?? 0
                      const twoOn = activeEntry ? Boolean(activeEntry.has2) : count >= 2
                      const fourOn = activeEntry ? Boolean(activeEntry.has4) : count >= 4
                      const res1Active = activeEntry ? Boolean(activeEntry.res1Active) : twoOn && setResonanceTier >= 1
                      const res2Active = activeEntry ? Boolean(activeEntry.res2Active) : fourOn && setResonanceTier >= 2
                      const res3Active = activeEntry ? Boolean(activeEntry.res3Active) : fourOn && setResonanceTier >= 3
                      const cardTotalEnh = activeEntry?.totalSlotEnhance ?? totalSlotEnhance
                      const cardResTier = activeEntry?.resonanceTier ?? setResonanceTier
                      const cardResDef = SET_RESONANCE_TIERS.find((t) => t.tier === cardResTier) || null
                      return (
                        <div
                          key={setDef.id}
                          className={`set-overview-card ${twoOn ? 'lit' : ''}`}
                          style={{ '--set-color': setDef.color }}
                        >
                          <div className="set-overview-head">
                            <b>
                              {setDef.icon} {setDef.name}
                            </b>
                            <div className="set-overview-badges">
                              {twoOn && (
                                <span
                                  className={`resonance-tier-pill compact ${cardResDef ? 'unlocked' : ''}`}
                                  style={cardResDef ? { '--res-color': cardResDef.color } : undefined}
                                  title={cardResDef ? cardResDef.desc : '全部位總強化達 +12 解鎖共鳴 I'}
                                >
                                  {cardResDef ? cardResDef.name : `總強化 +${cardTotalEnh}/12`}
                                </span>
                              )}
                              <span className="set-count-chip">{count} / 4 件</span>
                            </div>
                          </div>
                          <p className={`set-tier-line ${twoOn ? 'active' : ''}`}>
                            {twoOn ? '✓ ' : '○ '}
                            {setDef.twoPiece}
                          </p>
                          <p className={`set-tier-line ${fourOn ? 'active' : ''}`}>
                            {fourOn ? '✓ ' : '○ '}
                            {setDef.fourPiece}
                          </p>
                          <div className="set-resonance-lines">
                            <p
                              className={`set-res-line ${res1Active ? 'active' : ''}`}
                              style={{ '--tier-color': SET_RESONANCE_TIERS[0].color }}
                            >
                              {res1Active ? '✦ ' : '○ '}
                              {setDef.res1}
                            </p>
                            <p
                              className={`set-res-line ${res2Active ? 'active' : ''}`}
                              style={{ '--tier-color': SET_RESONANCE_TIERS[1].color }}
                            >
                              {res2Active ? '✦ ' : '○ '}
                              {setDef.res2}
                            </p>
                            <p
                              className={`set-res-line ${res3Active ? 'active' : ''}`}
                              style={{ '--tier-color': SET_RESONANCE_TIERS[2].color }}
                            >
                              {res3Active ? '✦ ' : '○ '}
                              {setDef.res3}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              {/* Active Aspects & Blessings/Elixirs */}
              <div className="build-summary-grid">
                <section className="build-summary-card">
                  <div className="build-summary-head">
                    <h4>⚡ 已啟動傳奇威能</h4>
                    <span className="summary-count-pill">{activeAspects.length} 項啟動</span>
                  </div>
                  {activeAspects.length === 0 ? (
                    <p className="summary-empty">
                      尚未啟動傳奇威能。裝備帶有詞綴的史詩以上裝備，或至「鍛造 → 詞綴重鑄」銘刻威能！
                    </p>
                  ) : (
                    <div className="summary-list">
                      {activeAspects.map((aspect) => (
                        <div
                          key={aspect.id}
                          className="summary-chip-row"
                          style={{ '--chip-color': aspect.color }}
                        >
                          <span className="summary-chip-icon">{aspect.icon}</span>
                          <div className="summary-chip-body">
                            <b>{aspect.name}</b>
                            <small>{aspect.desc}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="build-summary-card">
                  <div className="build-summary-head">
                    <h4>✦ 戰鬥合劑與爬塔祝福</h4>
                    <span className="summary-count-pill gold">
                      合劑 {activeElixirIds.size} · 祝福 {activeBlessings.reduce((s, b) => s + b.count, 0)} 層
                    </span>
                  </div>
                  {activeElixirIds.size === 0 && activeBlessings.length === 0 ? (
                    <p className="summary-empty">
                      可至「商店」購買戰鬥合劑強化下場出擊，或挑戰「深淵高塔」疊加本趟星界祝福！
                    </p>
                  ) : (
                    <div className="summary-list">
                      {Array.from(activeElixirIds).map((id) => {
                        const elx = ELIXIR_MAP[id]
                        if (!elx) return null
                        return (
                          <div
                            key={id}
                            className="summary-chip-row"
                            style={{ '--chip-color': elx.color }}
                          >
                            <span className="summary-chip-icon">{elx.icon}</span>
                            <div className="summary-chip-body">
                              <b>
                                {elx.name} <em className="stack-badge">合劑</em>
                              </b>
                              <small>{elx.desc}</small>
                            </div>
                          </div>
                        )
                      })}
                      {activeBlessings.map((blessing) => (
                        <div
                          key={blessing.id}
                          className="summary-chip-row"
                          style={{ '--chip-color': blessing.color }}
                        >
                          <span className="summary-chip-icon">{blessing.icon}</span>
                          <div className="summary-chip-body">
                            <b>
                              {blessing.name}
                              <em className="stack-badge">×{blessing.count}</em>
                            </b>
                            <small>{blessing.desc}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ==============================================================
              3. 背包 (120–200 SLOT SMART INVENTORY)
              ============================================================== */}
          {activePanel === '背包' && (
            <div className="smart-inventory-wrap">
              {/* Top Capacity + Sort Row */}
              <div className="inv-top-row">
                <div className={`inv-capacity-pill ${inventory.length >= maxInventory * 0.85 ? 'warn' : ''}`}>
                  <span>🎒 背包容量</span>
                  <b>
                    {inventory.length} / {maxInventory}
                  </b>
                  <small>顯示 {filteredInventory.length} 件</small>
                </div>

                <button type="button" className="inv-mats-link" onClick={() => setActivePanel('素材')}>
                  ⬢ 素材庫
                </button>

                <div className="inv-sort-group">
                  <span>排序：</span>
                  {[
                    { key: 'cp', label: '戰力 CP ↓' },
                    { key: 'rarity', label: '稀有度 ↓' },
                    { key: 'tier', label: '階級 ↓' },
                    { key: 'slot', label: '部位' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={bagSort === opt.key ? 'active' : ''}
                      onClick={() => setBagSort(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3-Row Compact Filter Bar */}
              <div className="inv-filters-stack">
                <div className="inv-filter-row">
                  <span className="filter-label">部位</span>
                  <div className="filter-pills">
                    <button
                      type="button"
                      className={slotFilter === 'all' ? 'active' : ''}
                      onClick={() => setSlotFilter('all')}
                    >
                      全部
                    </button>
                    {EQUIP_SLOTS.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        className={slotFilter === s.key ? 'active' : ''}
                        onClick={() => setSlotFilter(s.key)}
                      >
                        {s.icon} {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="inv-filter-row">
                  <span className="filter-label">稀有度</span>
                  <div className="filter-pills">
                    <button
                      type="button"
                      className={rarityFilter === 'all' ? 'active' : ''}
                      onClick={() => setRarityFilter('all')}
                    >
                      全部
                    </button>
                    {RARITY_ORDER.map((rKey) => {
                      const rInfo = RARITIES[rKey]
                      return (
                        <button
                          key={rKey}
                          type="button"
                          className={rarityFilter === rKey ? 'active' : ''}
                          style={{ '--pill-color': rInfo.color }}
                          onClick={() => setRarityFilter(rKey)}
                        >
                          {rInfo.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="inv-filter-row">
                  <span className="filter-label">套裝/特色</span>
                  <div className="filter-pills">
                    <button
                      type="button"
                      className={specialFilter === 'all' ? 'active' : ''}
                      onClick={() => setSpecialFilter('all')}
                    >
                      全部
                    </button>
                    {GEAR_SET_LIST.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={specialFilter === s.id ? 'active' : ''}
                        style={{ '--pill-color': s.color }}
                        onClick={() => setSpecialFilter(s.id)}
                      >
                        {s.icon} {s.short}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={specialFilter === 'aspect' ? 'active' : ''}
                      onClick={() => setSpecialFilter('aspect')}
                    >
                      ✦ 有威能
                    </button>
                    <button
                      type="button"
                      className={specialFilter === 'locked' ? 'active' : ''}
                      onClick={() => setSpecialFilter('locked')}
                    >
                      🔒 已上鎖
                    </button>
                  </div>
                </div>
              </div>

              {/* Smart Bulk Cleanup Bar */}
              <div className="bulk-cleanup-bar">
                <div className="bulk-mode-switch">
                  <button
                    type="button"
                    className={bulkMode === 'sell' ? 'active gold' : ''}
                    onClick={() => setBulkMode('sell')}
                  >
                    🪙 一鍵出售 (換星幣)
                  </button>
                  <button
                    type="button"
                    className={bulkMode === 'salvage' ? 'active crystal' : ''}
                    onClick={() => setBulkMode('salvage')}
                  >
                    ◆ 一鍵分解 (換星晶)
                  </button>
                  {(() => {
                    const n = new Set(Object.values(equipPreviews).filter((pv) => pv.delta > 0).map((pv) => pv.slot)).size
                    return n > 0 ? (
                      <button
                        type="button"
                        className="cp-auto-btn bag"
                        onClick={() => {
                          engine.autoEquipBest?.()
                          onSyncHud()
                        }}
                        title="依整體戰力（含套裝）自動換上背包裡更好的裝備"
                      >
                        ✦ 一鍵最佳裝備（{n} 個部位可提升）
                      </button>
                    ) : null
                  })()}
                  <span className="bulk-lock-note">🔒 上鎖裝備自動略過</span>
                </div>
                <div className="bag-loadout-strip">
                  <LoadoutPicker engine={engine} hud={hud} onSync={onSyncHud} compact />
                </div>

                <div className="bulk-presets-row">
                  <button
                    type="button"
                    className="bulk-preset-btn"
                    disabled={bulkPreviews.rare.count === 0}
                    onClick={() => handleBulkDispose({ maxRarity: 'rare', obsoleteOnly: false })}
                  >
                    <b>清理精良(藍)以下</b>
                    <small>
                      {bulkPreviews.rare.count} 件 · +{bulkPreviews.rare.payout.toLocaleString()}{' '}
                      {bulkMode === 'sell' ? '星幣' : '星晶'}
                    </small>
                  </button>

                  <button
                    type="button"
                    className="bulk-preset-btn"
                    disabled={bulkPreviews.epic.count === 0}
                    onClick={() => handleBulkDispose({ maxRarity: 'epic', obsoleteOnly: false })}
                  >
                    <b>清理史詩(紫)以下</b>
                    <small>
                      {bulkPreviews.epic.count} 件 · +{bulkPreviews.epic.payout.toLocaleString()}{' '}
                      {bulkMode === 'sell' ? '星幣' : '星晶'}
                    </small>
                  </button>

                  <button
                    type="button"
                    className="bulk-preset-btn smart"
                    disabled={bulkPreviews.lowerCp.count === 0}
                    onClick={() => handleBulkDispose({ maxRarity: 'all', obsoleteOnly: true })}
                  >
                    <b>✨ 智慧淘汰過時裝 (CP 低於已裝備)</b>
                    <small>
                      {bulkPreviews.lowerCp.count} 件 · +{bulkPreviews.lowerCp.payout.toLocaleString()}{' '}
                      {bulkMode === 'sell' ? '星幣' : '星晶'}
                    </small>
                  </button>
                </div>
              </div>

              {/* Inventory Grid + Inspector */}
              <div className="inventory-layout">
                <div className="inventory-grid scrollable-bag">
                  {filteredInventory.length === 0 && (
                    <div className="inspector-empty" style={{ gridColumn: '1 / -1' }}>
                      目前篩選條件下無裝備。前往「傳送門」出擊刷寶或切換篩選條件！
                    </div>
                  )}

                  {filteredInventory.map((item) => {
                    const rarityInfo = RARITIES[item.rarity] || RARITIES.common
                    const slotInfo = EQUIP_SLOTS.find((s) => s.key === item.slot)
                    const aspectInfo = item.aspect ? ITEM_ASPECTS[item.aspect] : null
                    const itemCp = getItemPower(item)
                    const preview = equipPreviews[item.id] || null
                    // Arrow = whole-build CP change (set pieces included); falls back to single-item CP
                    const buildDelta = preview ? preview.delta : itemCp - getItemPower(equipment[item.slot])
                    const isUpgrade = buildDelta > 0
                    const breaksSet = Boolean(preview?.setChanges?.some((c) => c.lost > 0))

                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`inv-item-card rarity-${item.rarity} ${
                          selectedBagItem?.id === item.id ? 'selected' : ''
                        }`}
                        onClick={() => setSelectedBagId(item.id)}
                        title={
                          `${item.name}（單件 CP ${itemCp}）
${equipment[item.slot] ? `換下：${equipment[item.slot].name}` : '此部位尚未裝備'}
換上後角色戰力 ${buildDelta >= 0 ? '+' : ''}${buildDelta}${
                            preview?.setChanges?.length
                              ? `\n${preview.setChanges.map((c) => `${c.short} ${c.from}→${c.to} 件`).join('、')}`
                              : ''
                          }`
                        }
                      >
                        {item.locked && <span className="lock-badge" title="已上鎖保護">🔒</span>}
                        {item.enhance > 0 && <span className="enhance-badge">+{item.enhance}</span>}
                        {aspectInfo && (
                          <span
                            className="aspect-dot-badge"
                            style={{ color: aspectInfo.color, borderColor: `${aspectInfo.color}66` }}
                            title={`威能：${aspectInfo.name}`}
                          >
                            {aspectInfo.icon}
                          </span>
                        )}
                        <span className="inv-item-icon" style={{ color: rarityInfo.color }}>
                          <ItemIcon item={item} size="md" />
                        </span>
                        <span className="inv-item-name" style={{ color: rarityInfo.color }}>
                          {item.name}
                        </span>
                        <span className={`inv-item-cp ${isUpgrade ? 'up' : buildDelta < 0 ? 'down' : ''}`}>
                          CP {itemCp}{' '}
                          {buildDelta > 0 ? `▲${buildDelta}` : buildDelta < 0 ? `▼${-buildDelta}` : '='}
                          {breaksSet && (
                            <span className="inv-set-break" title="換上會拆掉已啟動的套裝效果">
                              拆套
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Side-by-Side Item Inspector */}
                <aside className="inspector-card">
                  {!selectedBagItem ? (
                    <div className="inspector-empty">點擊左側裝備以檢視屬性、戰力差與操作</div>
                  ) : (
                    <>
                      <div className="inspector-head with-art">
                        <ItemIcon item={selectedBagItem} size="lg" />
                        <div className="inspector-head-body">
                        <div className="inspector-head-top">
                          <small style={{ color: (RARITIES[selectedBagItem.rarity] || RARITIES.rare).color }}>
                            {(RARITIES[selectedBagItem.rarity] || RARITIES.rare).label} ·{' '}
                            {EQUIP_SLOTS.find((s) => s.key === selectedBagItem.slot)?.label} · T
                            {selectedBagItem.tier || 1}
                          </small>
                          {selectedBagSet && (
                            <span
                              className="inspector-set-pill"
                              style={{ color: selectedBagSet.color, borderColor: `${selectedBagSet.color}66` }}
                            >
                              <SetIcon setId={selectedBagSet.id} fallback={selectedBagSet.icon} /> {selectedBagSet.name}
                            </span>
                          )}
                        </div>
                        <h3 style={{ color: (RARITIES[selectedBagItem.rarity] || RARITIES.rare).color }}>
                          {selectedBagItem.locked ? '🔒 ' : ''}
                          {selectedBagItem.name}
                          {selectedBagItem.enhance > 0 ? ` +${selectedBagItem.enhance}` : ''}
                        </h3>
                        </div>
                      </div>

                      {/* Appearance preview: only when this item changes how the hero looks */}
                      {(() => {
                        const after = { ...equipment, [selectedBagItem.slot]: selectedBagItem }
                        const a = getHeroLook(equipment)
                        const b = getHeroLook(after)
                        if (a.blade === b.blade && a.cloth === b.cloth && a.glow === b.glow) return null
                        return (
                          <div className="look-preview" title="換上後主角外觀的變化（劍刃、披風、盔甲光紋）">
                            <HeroFigure equipment={equipment} className="look-preview-fig" />
                            <span className="look-preview-arrow">→</span>
                            <HeroFigure equipment={after} className="look-preview-fig" />
                            <small>換上後外觀</small>
                          </div>
                        )
                      })()}

                      {/* CP Comparison Strip: whole-build CP (sets included) when the engine can preview */}
                      {selectedPreview ? (
                        <div className="cp-compare-banner">
                          <div>
                            <small>目前角色戰力</small>
                            <b>{selectedPreview.cpBefore.toLocaleString()}</b>
                          </div>
                          <div className="cp-vs-sep">→</div>
                          <div>
                            <small>換上後</small>
                            <b>{selectedPreview.cpAfter.toLocaleString()}</b>
                          </div>
                          <em
                            className={
                              selectedPreview.delta > 0 ? 'delta-pos' : selectedPreview.delta < 0 ? 'delta-neg' : 'delta-zero'
                            }
                          >
                            {selectedPreview.delta > 0
                              ? `+${selectedPreview.delta}`
                              : selectedPreview.delta < 0
                                ? `${selectedPreview.delta}`
                                : '±0'}
                          </em>
                        </div>
                      ) : (
                        <div className="cp-compare-banner">
                          <div>
                            <small>基礎戰力</small>
                            <b>{selectedBagCp.toLocaleString()}</b>
                          </div>
                          <div className="cp-vs-sep">VS</div>
                          <div>
                            <small>已裝備</small>
                            <b>{equippedCompareCp.toLocaleString()}</b>
                          </div>
                          <em className={cpDelta > 0 ? 'delta-pos' : cpDelta < 0 ? 'delta-neg' : 'delta-zero'}>
                            {cpDelta > 0 ? `+${cpDelta}` : cpDelta < 0 ? `${cpDelta}` : '±0'}
                          </em>
                        </div>
                      )}

                      {selectedPreview && (
                        <div className="cp-breakdown-note">
                          屬性 {selectedPreview.statDelta >= 0 ? '+' : ''}
                          {selectedPreview.statDelta}
                          {' · '}套裝加成 {Math.round((selectedPreview.setBonusBefore || 0) * 100)}% →{' '}
                          {Math.round((selectedPreview.setBonusAfter || 0) * 100)}%
                          {' · '}單件 CP {selectedBagCp} vs {equippedCompareCp}
                        </div>
                      )}

                      {selectedPreview?.setChanges?.length > 0 && (
                        <div className="set-change-list">
                          {selectedPreview.setChanges.map((c) => (
                            <span
                              key={c.setId}
                              className={`set-change-chip ${c.lost ? 'lost' : c.gained ? 'gained' : ''}`}
                              style={{ '--set-color': c.color }}
                            >
                              {c.icon} {c.short} {c.from}→{c.to} 件
                              {c.lost ? `・失去 ${c.lost} 件效果` : c.gained ? `・啟動 ${c.gained} 件效果` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {selectedSetFit && selectedSetFit.needs && !selectedSetFit.fit && (
                        <div className="set-fit-warning">
                          ⚠ 目前技能配置沒有{selectedSetFit.needsLabel}，{selectedBagSet?.short}套裝只能發揮部分價值（戰力折算已降低）
                        </div>
                      )}

                      {selectedBagSlotEnh > 0 && (
                        <div className="bag-slot-inherit-note">
                          ⚒ 換裝自動繼承部位 +{selectedBagSlotEnh}（實戰 CP{' '}
                          {getItemPower(selectedBagItem, selectedBagSlotEnh).toLocaleString()}）
                        </div>
                      )}

                      <div className="compare-table">
                        <StatDelta label="攻擊" nextVal={selectedBagItem.atk} curVal={equippedCompare?.atk} />
                        <StatDelta label="生命" nextVal={selectedBagItem.hp} curVal={equippedCompare?.hp} />
                        <StatDelta label="防禦" nextVal={selectedBagItem.def} curVal={equippedCompare?.def} />
                        <StatDelta
                          label="暴擊"
                          nextVal={selectedBagItem.crit}
                          curVal={equippedCompare?.crit}
                          suffix="%"
                        />
                        <StatDelta
                          label="急速"
                          nextVal={selectedBagItem.haste}
                          curVal={equippedCompare?.haste}
                          suffix="%"
                        />
                      </div>

                      {selectedBagSet && (
                        <div className="inspector-set-desc" style={{ borderColor: `${selectedBagSet.color}55` }}>
                          <b style={{ color: selectedBagSet.color }}>
                            <SetIcon setId={selectedBagSet.id} fallback={selectedBagSet.icon} /> {selectedBagSet.name} ({setCounts[selectedBagSet.id] || 0}/4)
                          </b>
                          <small>{selectedBagSet.twoPiece}</small>
                          <small>{selectedBagSet.fourPiece}</small>
                          {selectedBagSet.res1 && <small className="inspector-res-note">{selectedBagSet.res1}</small>}
                          {selectedBagSet.res2 && <small className="inspector-res-note">{selectedBagSet.res2}</small>}
                          {selectedBagSet.res3 && <small className="inspector-res-note">{selectedBagSet.res3}</small>}
                        </div>
                      )}

                      {selectedBagAspect && (
                        <div className="aspect-box" style={{ '--aspect-color': selectedBagAspect.color }}>
                          <div className="aspect-box-head">
                            <span>
                              {selectedBagAspect.icon} {selectedBagAspect.name}
                            </span>
                            <small>傳奇威能</small>
                          </div>
                          <p>{selectedBagAspect.desc}</p>
                        </div>
                      )}

                      <div className="inspector-actions-4">
                        <button
                          type="button"
                          className="primary-cta"
                          onClick={() => {
                            engine.equipItem?.(selectedBagItem.id)
                            onSyncHud()
                          }}
                        >
                          ⚔ 裝備
                        </button>
                        <button
                          type="button"
                          className={`lock-toggle-btn ${selectedBagItem.locked ? 'locked' : ''}`}
                          onClick={() => {
                            engine.toggleLockItem?.(selectedBagItem.id)
                            onSyncHud()
                          }}
                        >
                          {selectedBagItem.locked ? '🔓 解鎖' : '🔒 上鎖'}
                        </button>
                        <button
                          type="button"
                          className="sell-outline-btn"
                          disabled={selectedBagItem.locked}
                          onClick={() => {
                            engine.sellItem?.(selectedBagItem.id)
                            onSyncHud()
                          }}
                        >
                          🪙 出售 (+{getItemSellGold(selectedBagItem)})
                        </button>
                        <button
                          type="button"
                          className="danger-outline-btn"
                          disabled={selectedBagItem.locked}
                          onClick={() => {
                            engine.salvageItem?.(selectedBagItem.id)
                            onSyncHud()
                          }}
                        >
                          ◆ 分解 (+{getItemSalvageCrystals(selectedBagItem)})
                        </button>
                      </div>
                    </>
                  )}
                </aside>
              </div>
            </div>
          )}

          {/* ==============================================================
              4. 鍛造 (BLACKSMITH — 3 SUB-TABS)
              ============================================================== */}
          {activePanel === '鍛造' && (
            <div className="forge-panel">
              <div className="subtab-bar">
                <button
                  type="button"
                  className={forgeTab === 'enhance' ? 'active' : ''}
                  onClick={() => setForgeTab('enhance')}
                >
                  ⚒ 部位強化
                </button>
                <button
                  type="button"
                  className={forgeTab === 'craft' ? 'active' : ''}
                  onClick={() => setForgeTab('craft')}
                >
                  ✨ 定向打造
                </button>
                <button
                  type="button"
                  className={forgeTab === 'reforge' ? 'active' : ''}
                  onClick={() => setForgeTab('reforge')}
                >
                  ✦ 詞綴重鑄
                </button>
              </div>

              {/* Sub-tab 1: Unified Slot Enhancement */}
              {forgeTab === 'enhance' && (
                <div className="forge-enhance-wrap">
                  <div className="slot-resonance-banner">
                    <div className="slot-res-banner-top">
                      <div className="slot-res-total">
                        <small>UNIFIED SLOT ENHANCEMENT · 套裝共鳴進度</small>
                        <strong>全部位總強化：+{totalSlotEnhance} / 90</strong>
                      </div>
                      <div className="slot-res-milestones">
                        {SET_RESONANCE_TIERS.map((tierDef) => {
                          const unlocked = totalSlotEnhance >= tierDef.minTotal
                          return (
                            <span
                              key={tierDef.tier}
                              className={`slot-res-pill ${unlocked ? 'unlocked' : 'locked'}`}
                              style={{ '--tier-color': tierDef.color }}
                              title={tierDef.desc}
                            >
                              {unlocked ? '✓' : '○'} +{tierDef.minTotal} {tierDef.name}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                    <p className="slot-res-reassurance">
                      ✦ 強化綁定部位槽位，更換任何新裝備皆 100% 無損繼承。
                    </p>
                  </div>

                  <div className="equipment-layout">
                    <div className="equipment-slots-grid">
                      {EQUIP_SLOTS.map((slot) => {
                        const item = equipment[slot.key]
                        const slotEnh = getSlotEnh(slot.key)
                        const rarityInfo = item ? RARITIES[item.rarity] || RARITIES.rare : null
                        const setInfo = item?.setId ? GEAR_SETS[item.setId] : null
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            className={`equip-slot-card ${item ? `rarity-${item.rarity}` : ''} ${
                              selectedSlot === slot.key ? 'selected' : ''
                            }`}
                            onClick={() => setSelectedSlot(slot.key)}
                          >
                            {slotEnh > 0 && <span className="enhance-badge">+{slotEnh}</span>}
                            <div
                              className="equip-slot-glyph"
                              style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}
                            >
                              <ItemIcon item={item} slotKey={slot.key} size="sm" />
                            </div>
                            <div className="equip-slot-info">
                              <small>
                                {slot.label}
                                {item
                                  ? ` · CP ${getItemPower(item, slotEnh).toLocaleString()}`
                                  : ` · 槽位加成 +${slotEnh * 11}%`}
                              </small>
                              <b style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}>
                                {item ? item.name : '空欄位（可先強化）'}
                              </b>
                              {setInfo && (
                                <span className="equip-slot-aspect" style={{ color: setInfo.color }}>
                                  <SetIcon setId={setInfo.id} fallback={setInfo.icon} /> {setInfo.name}
                                </span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    <aside className="inspector-card">
                      {!enhanceInfo ? (
                        <div className="inspector-empty">請選擇部位槽位進行強化</div>
                      ) : (
                        <>
                          <div className="inspector-head">
                            <small
                              style={{
                                color: selectedEquipItem
                                  ? (RARITIES[selectedEquipItem.rarity] || RARITIES.rare).color
                                  : 'var(--cyan)',
                              }}
                            >
                              {selectedEquipItem
                                ? `已裝備：${selectedEquipItem.name} (T${selectedEquipItem.tier || 1})`
                                : '目前未裝備物品 · 槽位強化將永久保存'}
                            </small>
                            <h3
                              style={{
                                color: selectedEquipItem
                                  ? (RARITIES[selectedEquipItem.rarity] || RARITIES.rare).color
                                  : 'var(--gold-strong)',
                              }}
                            >
                              {enhanceInfo.isMax
                                ? `${enhanceInfo.slotLabel}槽位 +${enhanceInfo.current} (MAX)`
                                : `${enhanceInfo.slotLabel}槽位 +${enhanceInfo.current} → +${enhanceInfo.next}`}
                            </h3>
                          </div>

                          <div className="enhance-rate-box">
                            <div className="enhance-rate-top">
                              <span>強化成功率</span>
                              <strong
                                className={
                                  enhanceInfo.isMax
                                    ? 'high'
                                    : enhanceInfo.successRate >= 80
                                      ? 'high'
                                      : enhanceInfo.successRate >= 50
                                        ? 'mid'
                                        : 'low'
                                }
                              >
                                {enhanceInfo.isMax ? 'MAX' : `${enhanceInfo.successRate}%`}
                                {!enhanceInfo.isMax && enhanceInfo.pityBonus > 0 && (
                                  <em> (保底 +{enhanceInfo.pityBonus}%)</em>
                                )}
                              </strong>
                            </div>
                            <div className="rate-bar-track">
                              <i style={{ width: `${enhanceInfo.isMax ? 100 : enhanceInfo.successRate}%` }} />
                            </div>
                            <small className="pity-hint">
                              失敗不降級且每次失敗累積 +12% 保底成功率！
                              {enhanceInfo.coreCost > 0 && '（+6/+10 以上突破需消耗星淵核心）'}
                            </small>
                          </div>

                          <div className="compare-table">
                            <div className="compare-row">
                              <span>槽位倍率</span>
                              <b>+{enhanceInfo.current * 11}%</b>
                              <em className={enhanceInfo.isMax ? 'delta-zero' : 'delta-pos'}>
                                {enhanceInfo.isMax ? 'MAX' : `+11% (→ +${enhanceInfo.next * 11}%)`}
                              </em>
                            </div>
                            {selectedEquipItem && (() => {
                              const curMult = 1 + enhanceInfo.current * 0.11
                              const nextMult = 1 + (enhanceInfo.isMax ? enhanceInfo.current : enhanceInfo.next) * 0.11
                              const curAtk = Math.round((selectedEquipItem.atk || 0) * curMult)
                              const nextAtk = Math.round((selectedEquipItem.atk || 0) * nextMult)
                              const curHp = Math.round((selectedEquipItem.hp || 0) * curMult)
                              const nextHp = Math.round((selectedEquipItem.hp || 0) * nextMult)
                              const curDef = Math.round((selectedEquipItem.def || 0) * curMult)
                              const nextDef = Math.round((selectedEquipItem.def || 0) * nextMult)
                              return (
                                <>
                                  <div className="compare-row">
                                    <span>實戰攻擊</span>
                                    <b>{curAtk}</b>
                                    <em className={nextAtk > curAtk ? 'delta-pos' : 'delta-zero'}>
                                      {nextAtk > curAtk ? `+${nextAtk - curAtk}` : '±0'}
                                    </em>
                                  </div>
                                  <div className="compare-row">
                                    <span>實戰生命</span>
                                    <b>{curHp}</b>
                                    <em className={nextHp > curHp ? 'delta-pos' : 'delta-zero'}>
                                      {nextHp > curHp ? `+${nextHp - curHp}` : '±0'}
                                    </em>
                                  </div>
                                  <div className="compare-row">
                                    <span>實戰防禦</span>
                                    <b>{curDef}</b>
                                    <em className={nextDef > curDef ? 'delta-pos' : 'delta-zero'}>
                                      {nextDef > curDef ? `+${nextDef - curDef}` : '±0'}
                                    </em>
                                  </div>
                                </>
                              )
                            })()}
                          </div>

                          <div className="cost-strip">
                            <span className={gold >= enhanceInfo.goldCost ? 'ok' : 'lack'}>
                              🪙 {enhanceInfo.goldCost} 星幣
                            </span>
                            <span className={crystals >= enhanceInfo.crystalCost ? 'ok' : 'lack'}>
                              ◆ {enhanceInfo.crystalCost} 星晶
                            </span>
                            {enhanceInfo.coreCost > 0 && (
                              <span className={cores >= enhanceInfo.coreCost ? 'ok core' : 'lack'}>
                                ❖ {enhanceInfo.coreCost} 核心
                              </span>
                            )}
                            <MaterialCostChips cost={enhanceInfo.materials} materials={materials} />
                          </div>
                          {enhanceInfo.materials && Object.keys(enhanceInfo.materials).length > 0 && (
                            <p className="mat-cost-note">+11 以上的強化需要消耗頭目戰利品（討伐區域頭目取得）。</p>
                          )}

                          <button
                            type="button"
                            className="primary-cta"
                            disabled={
                              enhanceInfo.isMax ||
                              enhanceInfo.current >= (enhanceInfo.max || 15) ||
                              gold < enhanceInfo.goldCost ||
                              crystals < enhanceInfo.crystalCost ||
                              cores < enhanceInfo.coreCost ||
                              !enhanceMatsOk
                            }
                            onClick={() => {
                              engine.enhanceSlot?.(selectedSlot)
                              onSyncHud()
                            }}
                          >
                            {enhanceInfo.isMax || enhanceInfo.current >= (enhanceInfo.max || 15)
                              ? '已達最高強化 (+15)'
                              : enhanceInfo.coreCost > 0
                                ? `🔥 突破部位至 +${enhanceInfo.next}`
                                : `⚒ 強化部位至 +${enhanceInfo.next}`}
                          </button>
                        </>
                      )}
                    </aside>
                  </div>
                </div>
              )}

              {/* Sub-tab 2: Targeted Crafting */}
              {forgeTab === 'craft' && (
                <div className="craft-panel-wrap">
                  <div className="craft-config-card">
                    <div className="craft-step">
                      <h4>1. 選擇打造部位</h4>
                      <div className="craft-pills">
                        {EQUIP_SLOTS.map((slot) => (
                          <button
                            key={slot.key}
                            type="button"
                            className={craftSlot === slot.key ? 'active' : ''}
                            onClick={() => setCraftSlot(slot.key)}
                          >
                            <SlotIcon slotKey={slot.key} fallback={slot.icon} /> {slot.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="craft-step">
                      <h4>2. 指定流派套裝傾向</h4>
                      <div className="craft-pills">
                        <button
                          type="button"
                          className={craftSetId === 'random' ? 'active' : ''}
                          onClick={() => setCraftSetId('random')}
                        >
                          🎲 隨機套裝
                        </button>
                        {GEAR_SET_LIST.map((setDef) => (
                          <button
                            key={setDef.id}
                            type="button"
                            className={craftSetId === setDef.id ? 'active' : ''}
                            style={{ '--pill-color': setDef.color }}
                            onClick={() => setCraftSetId(setDef.id)}
                          >
                            <SetIcon setId={setDef.id} fallback={setDef.icon} /> {setDef.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="craft-tiers-grid">
                    <div className="craft-tier-card standard">
                      <div className="craft-tier-head">
                        <span className="craft-tag">STANDARD FORGE</span>
                        <h3>⚒ 標準定向打造 (T{craftTier})</h3>
                      </div>
                      <p>
                        依據所選部位與套裝傾向進行鍛造，產出【精良～傳說】裝備，適合補齊 2 件／4 件套裝缺口。
                      </p>
                      <div className="cost-strip">
                        <span className={gold >= standardCraftCost.gold ? 'ok' : 'lack'}>
                          🪙 {standardCraftCost.gold} 星幣
                        </span>
                        <span className={crystals >= standardCraftCost.crystals ? 'ok' : 'lack'}>
                          ◆ {standardCraftCost.crystals} 星晶
                        </span>
                        {standardCraftCost.cores > 0 && (
                          <span className={cores >= standardCraftCost.cores ? 'ok core' : 'lack'}>
                            ❖ {standardCraftCost.cores} 核心
                          </span>
                        )}
                        <MaterialCostChips cost={standardCraftCost.materials} materials={materials} />
                      </div>
                      <p className="mat-cost-note">
                        指定任一套裝需消耗任意探索區稀有素材 ×20（神話鍛造 ×40）。
                      </p>
                      <button
                        type="button"
                        className="primary-cta"
                        disabled={
                          gold < standardCraftCost.gold ||
                          crystals < standardCraftCost.crystals ||
                          cores < (standardCraftCost.cores || 0) ||
                          !standardMatsOk
                        }
                        onClick={() => handleCraft(false)}
                      >
                        ⚒ 開始標準定向打造
                      </button>
                    </div>

                    <div className="craft-tier-card mythic">
                      <div className="craft-tier-head">
                        <span className="craft-tag mythic">MYTHIC ABYSS FORGE</span>
                        <h3>✨ 神話星淵鍛造 (T{craftTier})</h3>
                      </div>
                      <p>
                        注入 3 顆稀世【星淵核心】淬鍊星核，<strong>保證產出傳說或神話品質</strong>，必附指定套裝與傳奇威能！
                      </p>
                      <div className="cost-strip">
                        <span className={gold >= mythicCraftCost.gold ? 'ok' : 'lack'}>
                          🪙 {mythicCraftCost.gold} 星幣
                        </span>
                        <span className={crystals >= mythicCraftCost.crystals ? 'ok' : 'lack'}>
                          ◆ {mythicCraftCost.crystals} 星晶
                        </span>
                        {mythicCraftCost.cores > 0 && (
                          <span className={cores >= mythicCraftCost.cores ? 'ok core' : 'lack'}>
                            ❖ {mythicCraftCost.cores} 核心
                          </span>
                        )}
                        <MaterialCostChips cost={mythicCraftCost.materials} materials={materials} />
                      </div>
                      <p className="mat-cost-note">神話鍛造需要 1 個已討伐的最高階區域的頭目戰利品。</p>
                      <button
                        type="button"
                        className="mythic-cta"
                        disabled={
                          gold < mythicCraftCost.gold ||
                          crystals < mythicCraftCost.crystals ||
                          cores < (mythicCraftCost.cores || 0) ||
                          !mythicMatsOk
                        }
                        onClick={() => handleCraft(true)}
                      >
                        ✨ 進行神話星淵鍛造 (必出傳說/神話)
                      </button>
                    </div>
                  </div>

                  {lastCrafted && (
                    <div className={`craft-result-banner rarity-${lastCrafted.rarity}`}>
                      <span>✨ 剛剛打造完成（已送入背包）：</span>
                      <strong style={{ color: (RARITIES[lastCrafted.rarity] || RARITIES.epic).color }}>
                        [{(RARITIES[lastCrafted.rarity] || RARITIES.epic).label}] {lastCrafted.name} · CP{' '}
                        {getItemPower(lastCrafted)}
                      </strong>
                      <button
                        type="button"
                        className="claim-btn"
                        onClick={() => setActivePanel('背包')}
                      >
                        前往背包查看
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 3: Aspect Reforge */}
              {forgeTab === 'reforge' && (
                <div className="equipment-layout">
                  <div className="equipment-slots-grid">
                    {EQUIP_SLOTS.map((slot) => {
                      const item = equipment[slot.key]
                      const slotEnh = getSlotEnh(slot.key)
                      const rarityInfo = item ? RARITIES[item.rarity] || RARITIES.rare : null
                      const aspectInfo = item?.aspect ? ITEM_ASPECTS[item.aspect] : null
                      const eligible = Boolean(item && REFORGEABLE_RARITIES.has(item.rarity))
                      return (
                        <button
                          key={slot.key}
                          type="button"
                          className={`equip-slot-card ${item ? `rarity-${item.rarity}` : ''} ${
                            selectedSlot === slot.key ? 'selected' : ''
                          } ${!eligible ? 'dimmed' : ''}`}
                          onClick={() => setSelectedSlot(slot.key)}
                        >
                          {slotEnh > 0 && <span className="enhance-badge">+{slotEnh}</span>}
                          <div
                            className="equip-slot-glyph"
                            style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}
                          >
                            <ItemIcon item={item} slotKey={slot.key} size="sm" />
                          </div>
                          <div className="equip-slot-info">
                            <small>
                              {slot.label} · {eligible ? '可重鑄' : '需史詩以上'}
                            </small>
                            <b style={{ color: rarityInfo ? rarityInfo.color : '#8b86a8' }}>
                              {item ? item.name : '空欄位'}
                            </b>
                            {aspectInfo && (
                              <span className="equip-slot-aspect" style={{ color: aspectInfo.color }}>
                                {aspectInfo.icon} {aspectInfo.name}
                              </span>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <aside className="inspector-card">
                    {!selectedEquipItem ? (
                      <div className="inspector-empty">選擇裝備欄位以重鑄傳奇威能</div>
                    ) : (
                      <>
                        <div className="inspector-head">
                          <small style={{ color: (RARITIES[selectedEquipItem.rarity] || RARITIES.rare).color }}>
                            {(RARITIES[selectedEquipItem.rarity] || RARITIES.rare).label} · 已重鑄{' '}
                            {selectedEquipItem.reforgeCount || 0} 次
                          </small>
                          <h3 style={{ color: (RARITIES[selectedEquipItem.rarity] || RARITIES.rare).color }}>
                            {selectedEquipItem.name}
                          </h3>
                        </div>

                        {selectedEquipAspect ? (
                          <div className="aspect-box" style={{ '--aspect-color': selectedEquipAspect.color }}>
                            <div className="aspect-box-head">
                              <span>
                                {selectedEquipAspect.icon} {selectedEquipAspect.name}
                              </span>
                              <small>目前威能</small>
                            </div>
                            <p>{selectedEquipAspect.desc}</p>
                          </div>
                        ) : (
                          <div className="aspect-box empty">
                            <div className="aspect-box-head">
                              <span>✦ 尚未銘刻傳奇威能</span>
                            </div>
                            <p>
                              {canReforgeAspect
                                ? '點擊下方按鈕為此史詩以上裝備銘刻一項全新傳奇威能！'
                                : '僅史詩、傳說、神話品質裝備可進行傳奇威能重鑄。'}
                            </p>
                          </div>
                        )}

                        {canReforgeAspect && (
                          <>
                            <div className="cost-strip">
                              <span className={gold >= reforgeCost.gold ? 'ok' : 'lack'}>
                                🪙 {reforgeCost.gold} 星幣
                              </span>
                              <span className={crystals >= reforgeCost.crystals ? 'ok' : 'lack'}>
                                ◆ {reforgeCost.crystals} 星晶
                              </span>
                            </div>

                            <button
                              type="button"
                              className="reforge-cta"
                              disabled={gold < reforgeCost.gold || crystals < reforgeCost.crystals}
                              onClick={() => {
                                engine.reforgeSlotAspect?.(selectedSlot)
                                onSyncHud()
                              }}
                            >
                              ✦ 重鑄傳奇威能
                            </button>
                          </>
                        )}

                        <div className="aspect-pool-mini">
                          <small>可抽取威能池 ({ITEM_ASPECT_LIST.length} 種)</small>
                          <div className="buff-pills">
                            {ITEM_ASPECT_LIST.map((asp) => (
                              <span
                                key={asp.id}
                                className="buff-pill"
                                style={{ borderColor: `${asp.color}55`, color: asp.color }}
                                title={asp.desc}
                              >
                                {asp.icon} {asp.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </aside>
                </div>
              )}
            </div>
          )}

          {/* ==============================================================
              5. 商店 (MERCHANT — 星港交易所)
              ============================================================== */}
          {activePanel === '商店' && (
            <div className="shop-panel-wrap">
              <div className="shop-banner">
                <span>⚖</span>
                <div>
                  <b>星港交易所 · 戰前物資與稀有兌換</b>
                  <small>戰鬥合劑於下次出擊自動生效；高階裝備箱會依據最高高塔進度生成裝備！</small>
                </div>
              </div>

              <div className="shop-items-grid">
                {SHOP_ITEMS.map((item) => {
                  const isElixirOwned = item.kind === 'elixir' && activeElixirIds.has(item.id)
                  const maxUses = item.maxPurchases || null
                  const usedCount = item.id === 'bag_expand' ? bagExpansions : 0
                  const soldOut = maxUses !== null && usedCount >= maxUses
                  const needGold = item.cost?.gold || 0
                  const needCrystals = item.cost?.crystals || 0
                  const canAfford = gold >= needGold && crystals >= needCrystals

                  return (
                    <article
                      key={item.id}
                      className={`shop-card ${isElixirOwned ? 'owned' : ''} ${soldOut ? 'soldout' : ''}`}
                      style={{ '--shop-color': item.color }}
                    >
                      <div className="shop-card-top">
                        <span className="shop-icon">{item.icon}</span>
                        <div className="shop-title-col">
                          <h4>{item.name}</h4>
                          <small>
                            {item.kind === 'elixir'
                              ? '戰前合劑'
                              : item.kind === 'box'
                                ? '隨機盲盒'
                                : item.kind === 'upgrade'
                                  ? `永久擴充 · 剩餘 ${Math.max(0, (maxUses || 0) - usedCount)}/${maxUses} 次`
                                  : '稀有資源凝聚'}
                          </small>
                        </div>
                        {isElixirOwned && <span className="shop-active-tag">✓ 已準備</span>}
                        {soldOut && <span className="shop-sold-tag">已滿額</span>}
                      </div>

                      <p className="shop-desc">{item.desc}</p>

                      <div className="shop-card-foot">
                        <div className="cost-strip compact">
                          {needGold > 0 && (
                            <span className={gold >= needGold ? 'ok' : 'lack'}>🪙 {needGold}</span>
                          )}
                          {needCrystals > 0 && (
                            <span className={crystals >= needCrystals ? 'ok' : 'lack'}>◆ {needCrystals}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          className="upgrade-btn"
                          disabled={isElixirOwned || soldOut || !canAfford}
                          onClick={() => {
                            engine.buyShopItem?.(item.id)
                            onSyncHud()
                          }}
                        >
                          {isElixirOwned ? '已啟用' : soldOut ? '已售罄' : '購買'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>

              <MaterialExchange hud={hud} engine={engine} onSyncHud={onSyncHud} />
            </div>
          )}

          {/* ==============================================================
              素材 (MATERIALS STASH — grouped by zone)
              ============================================================== */}
          {activePanel === '素材' && (
            <MaterialsStash
              hud={hud}
              onOpenPortal={() => {
                setPortalTab('explore')
                setActivePanel('傳送門')
              }}
            />
          )}

          {/* ==============================================================
              6. 技能 (SKILL TRAINER — TRADE-OFF RUNES & PROGRESSIVE UNLOCKS)
              ============================================================== */}
          {activePanel === '技能' && <SkillsPanel hud={hud} engine={engine} onSyncHud={onSyncHud} />}

          {/* ==============================================================
              7. 懸賞 (BOUNTY BOARD)
              ============================================================== */}
          {activePanel === '懸賞' && (
            <div className="bounty-panel-wrap">
              <div className="bounty-header-bar">
                <div>
                  <b>📜 星墜懸賞看板 · 循環賞金委託</b>
                  <small>完成懸賞可領取星幣、星晶、稀世星淵核心與經驗，領取後自動升級為更高階委託！</small>
                </div>
                <button
                  type="button"
                  className="primary-cta bounty-claim-all"
                  disabled={claimableQuests.length === 0}
                  onClick={() => {
                    claimableQuests.forEach((q) => engine.claimQuest?.(q.id))
                    onSyncHud()
                  }}
                >
                  一鍵領取全部 ({claimableQuests.length})
                </button>
              </div>

              <div className="bounty-cards-grid">
                {quests.map((q) => {
                  const done = !q.claimed && q.progress >= q.goal
                  const pct = Math.min(100, (q.progress / Math.max(1, q.goal)) * 100)
                  const lockedZone = q.unlockZoneId && !hud.zoneProgress?.[q.unlockZoneId]?.unlocked
                    ? EXPLORE_ZONES.find((z) => z.id === q.unlockZoneId)
                    : null
                  return (
                    <article key={q.id} className={`bounty-card ${done ? 'completed' : ''} ${lockedZone ? 'locked' : ''}`}>
                      <div className="bounty-card-top">
                        <span className="bounty-tier-chip">TIER {q.tier || 1}</span>
                        <b>{q.title}</b>
                        <span className="bounty-progress-num">
                          {q.progress} / {q.goal}
                        </span>
                      </div>
                      <p>{q.desc}</p>
                      {lockedZone && <p className="quest-lock-note">🔒 解鎖「{lockedZone.name}」後開放</p>}
                      <div className="quest-bar">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      <div className="bounty-card-foot">
                        <div className="bounty-reward-chips">
                          {q.rewardGold > 0 && <span className="gold">🪙 {q.rewardGold}</span>}
                          {q.rewardCrystals > 0 && <span className="crystal">◆ {q.rewardCrystals}</span>}
                          {q.rewardCores > 0 && <span className="core">❖ {q.rewardCores} 核心</span>}
                          {q.rewardExp > 0 && <span className="exp">+{q.rewardExp} EXP</span>}
                        </div>
                        <button
                          type="button"
                          className="upgrade-btn"
                          disabled={!done}
                          onClick={() => {
                            engine.claimQuest?.(q.id)
                            onSyncHud()
                          }}
                        >
                          {done ? '領取賞金' : '進行中'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )}

          {/* ==============================================================
              8. 研究 (OBSERVATORY RESEARCH — permanent account buffs)
              ============================================================== */}
          {activePanel === '研究' && (
            <div>
              <div className="guild-banner">
                <div className="guild-emblem">✦</div>
                <div>
                  <b>星墜觀測站 · 據點研究</b>
                  <small>投入星幣與星晶，永久提升攻擊、暴擊與掉寶效率</small>
                </div>
              </div>

              <div className="guild-buffs-grid">
                {GUILD_BUFFS.map((buff) => {
                  const lvl = hud.guildBuffLevels?.[buff.id] || 0
                  const goldCost = (buff.baseGold || 200) * (lvl + 1)
                  const crystalCost = (buff.baseCrystals || 30) * (lvl + 1)
                  const maxed = lvl >= buff.maxLevel
                  const canAfford = gold >= goldCost && crystals >= crystalCost
                  return (
                    <div key={buff.id} className="guild-buff-card">
                      <div className="guild-buff-top">
                        <b>
                          {buff.icon} {buff.name}
                        </b>
                        <span>
                          Lv.{lvl}/{buff.maxLevel}
                        </span>
                      </div>
                      <p>{buff.desc}</p>
                      <button
                        type="button"
                        className="upgrade-btn"
                        disabled={maxed || !canAfford}
                        onClick={() => {
                          engine.upgradeGuildBuff?.(buff.id)
                          onSyncHud()
                        }}
                      >
                        {maxed ? '已滿級' : `升級 (🪙${goldCost} · ◆${crystalCost})`}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* ==============================================================
              9. 設定 (SETTINGS + AUTO-SELL TRASH FILTER)
              ============================================================== */}
          {activePanel === '設定' && (
            <div>
              <div className="settings-list">
                {SETTING_ITEMS.map((item) => {
                  const enabled = Boolean(hud.settings?.[item.key])
                  return (
                    <div key={item.key} className="setting-row">
                      <span>{item.label}</span>
                      <button
                        type="button"
                        className={`toggle-pill ${enabled ? 'on' : ''}`}
                        onClick={() => {
                          engine.updateSetting?.(item.key, !enabled)
                          onSyncHud()
                        }}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  )
                })}

                {/* Auto-Sell Trash Filter */}
                <div className="setting-row autosell-row">
                  <div>
                    <span>自動出售低階掉落戰利品</span>
                    <small className="setting-sub">拾取時自動將符合條件的低階裝備轉化為星幣</small>
                  </div>
                  <div className="segmented-pills">
                    {AUTO_SELL_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={autoSellSetting === opt.value ? 'active' : ''}
                        onClick={() => {
                          engine.updateSetting?.('autoSellRarity', opt.value)
                          onSyncHud()
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="controls-ref-box">
                <h4>鍵盤與戰場操作說明</h4>
                <div className="controls-grid">
                  <div>
                    <kbd>WASD</kbd>自由移動英雄
                  </div>
                  <div>
                    <kbd>Space</kbd>虛空閃現 / 完美閃避
                  </div>
                  <div>
                    <kbd>1 - 5</kbd>施放主動技能
                  </div>
                  <div>
                    <kbd>R</kbd>星穹審判 (終極技能)
                  </div>
                  <div>
                    <kbd>T</kbd>自動戰鬥掛機（僅探索區）
                  </div>
                  <div>
                    <kbd>Tab</kbd>切換鎖定目標
                  </div>
                </div>
              </div>

              <SaveManager engine={engine} />

              <div className="reset-zone">
                <span>清除本地存檔並重新開始據點紀元 4.0 進度</span>
                {!confirmReset ? (
                  <button
                    type="button"
                    className="danger-outline-btn"
                    onClick={() => setConfirmReset(true)}
                  >
                    重置存檔
                  </button>
                ) : (
                  <div className="reset-actions">
                    <button
                      type="button"
                      className="danger-outline-btn"
                      onClick={() => {
                        engine.resetSave?.()
                        setConfirmReset(false)
                        onSyncHud()
                      }}
                    >
                      確認重置
                    </button>
                    <button
                      type="button"
                      className="cancel-btn"
                      onClick={() => setConfirmReset(false)}
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer with 3-Currency Balance */}
        <footer className="system-panel-foot">
          <div className="foot-currencies">
            <span className="foot-gold">🪙 {gold.toLocaleString()} 星幣</span>
            <span className="foot-crystals">◆ {crystals.toLocaleString()} 星晶</span>
            <span className="foot-cores">❖ {cores.toLocaleString()} 核心</span>
          </div>
          <button
            type="button"
            className="foot-close-btn"
            onClick={() => setActivePanel(null)}
          >
            關閉視窗 (ESC)
          </button>
        </footer>
      </section>
    </div>
  )
}
