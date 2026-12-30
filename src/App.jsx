import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GameEngine } from './game/engine.js'
import ThreeArena from './components/ThreeArena.jsx'
import { VoyagerHud, Passages, DuelKeys } from './components/VoyagerHud.jsx'
const PixiArena = React.lazy(() => import('./game/PixiArena.jsx'))
import {
  ACHIEVEMENTS,
  BESTIARY_ENTRIES,
  BLESSINGS,
  DEFAULT_KEYBINDS,
  EXPLORE_ZONES,
  EXTRA_SKILLS,
  GEAR_SETS,
  GEAR_SET_LIST,
  ITEM_ASPECTS,
  RIFT_ANOMALIES,
  SET_RESONANCE_TIERS,
  SHOP_ITEMS,
  STAGE_MODES,
  TRIAL_MODES,
  formatKeybindLabel,
  getSetResonanceTier,
  normalizeKeybindKey,
} from './game/constants.js'
import { EclipseEntry, EclipseDraft, EclipseScore } from './components/EclipseTrial.jsx'
import SystemModal from './components/SystemModal.jsx'
import {
  FarmSessionWidget,
  OfflineRewardModal,
  canAffordMaterials,
  getMaterialDef,
  getZoneBoss,
  getZoneBossInfo,
  getZoneMaterials,
  isZoneUnlocked,
} from './components/AfkUI.jsx'
import { CollapsedLeftRail, LootFeed, NextGoalBar } from './components/CombatUI.jsx'
import { Crest, IntroTitleOverlay, MobileQuickBar, OnboardingBar, TouchJoystick } from './components/OnboardingUI.jsx'
import { claimTabLock, releaseTabLock } from './game/save.js'
import { BossAffinityChips, StatusChips, StatusGlossary, StatusTag, getBossAffinity } from './components/StatusUI.jsx'
import { MatIcon, MenuPanelIcon, SetIcon, SkillIcon } from './components/GameIcon.jsx'
import {
  SKILL_BY_ID,
  SKILL_TYPE_LABELS,
  effectiveCd,
  getEquippedDualRuneDetails,
  getLoadout,
  getSkillRunes,
  getSkillState,
} from './components/skillData.js'

const MOVEMENT_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']

const SYSTEM_MENU = [
  { id: '傳送門', icon: '🌀', accent: '#72ebff' },
  { id: '角色', icon: '♙', accent: '#ffd670' },
  { id: '背包', icon: '▦', accent: '#c47dff' },
  { id: '素材', icon: '⬢', accent: '#62eba8' },
  { id: '鍛造', icon: '⚒', accent: '#ff9d5c' },
  { id: '商店', icon: '⚖', accent: '#ffd670' },
  { id: '技能', icon: '✦', accent: '#b17bff' },
  { id: '懸賞', icon: '📜', accent: '#71e0a0' },
  { id: '研究', icon: '◇', accent: '#6ae6f7' },
]

// Battle log filters (system log only — no player channels)
const LOG_FILTERS = [
  { label: '全部', key: 'all' },
  { label: '戰鬥', key: 'combat' },
  { label: '系統', key: 'system' },
]

const KIND_LABELS = {
  crawler: '裂痕爬獸',
  hound: '黯晶獵犬',
  guardian: '殘響守衛',
  archer: '星痕射手',
  warden: '虛空祭司',
  boss: '深淵頭目',
  treasure_imp: '虛空星盜',
  spore_nest: '孢囊巢',
  bomber: '爆裂爬獸',
  sniper: '斷層狙擊手',
  charger: '裂地衝鋒者',
  turret: '星砲台',
}

const SPRITE_BASE = `${import.meta.env.BASE_URL || '/'}sprites/`

// Death recap on failure screens: what killed the hero, who did the most damage, how to avoid it
function DeathRecap({ death }) {
  if (!death) return null
  return (
    <div className="death-recap">
      <div className="death-recap-head">
        <span className="death-recap-icon">☠</span>
        <b>{death.byText}</b>
      </div>
      {death.topSource && death.hits > 1 && (
        <small>
          最後 5 秒受到 {death.hits} 次攻擊、共 {death.burst.toLocaleString()} 傷害，主要來自【{death.topSource.name}】
        </small>
      )}
      <p>💡 {death.tip}</p>
    </div>
  )
}

const TARGET_SPRITE_MAP = {
  crawler: `${SPRITE_BASE}crawler.png`,
  hound: `${SPRITE_BASE}hound.png`,
  guardian: `${SPRITE_BASE}guardian.png`,
  archer: `${SPRITE_BASE}archer.png`,
  warden: `${SPRITE_BASE}warden.png`,
  boss: `${SPRITE_BASE}boss.png`,
  treasure_imp: `${SPRITE_BASE}treasure_imp.png`,
  turret: `${SPRITE_BASE}sentinel.png`,
  bomber: `${SPRITE_BASE}bomber.png`,
  charger: `${SPRITE_BASE}charger.png`,
  sniper: `${SPRITE_BASE}sniper.png`,
  spore_nest: `${SPRITE_BASE}spore_nest.png`,
}

const CHANNEL_TAG_MAP = {
  combat: '戰鬥',
  loot: '戰利',
  system: '系統',
}

const BLESSING_MAP = Object.fromEntries(BLESSINGS.map((b) => [b.id, b]))
const ELIXIR_MAP = Object.fromEntries(SHOP_ITEMS.filter((i) => i.kind === 'elixir').map((i) => [i.id, i]))
const EXPLORE_ZONE_MAP = Object.fromEntries(EXPLORE_ZONES.map((z) => [z.id, z]))
const TRIAL_MODE_MAP = Object.fromEntries(TRIAL_MODES.map((t) => [t.id, t]))

function normalizeBlessings(rawBlessings) {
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

function normalizeActiveSets(hud) {
  const fallbackTotalEnh =
    typeof hud?.totalSlotEnhance === 'number'
      ? hud.totalSlotEnhance
      : Object.values(hud?.slotEnhance || {}).reduce((s, v) => s + (Number(v) || 0), 0)
  const fallbackResTier =
    typeof hud?.setResonanceTier === 'number'
      ? hud.setResonanceTier
      : getSetResonanceTier(fallbackTotalEnh)

  const entriesById = {}
  const raw = hud?.activeSets
  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      if (!entry) return
      const id = typeof entry === 'string' ? entry : entry.id || entry.setId
      if (id && GEAR_SETS[id]) {
        const prevCount = entriesById[id]?.count || 0
        entriesById[id] = {
          ...(typeof entry === 'object' ? entry : {}),
          count: typeof entry.count === 'number' ? entry.count : prevCount + 1,
        }
      }
    })
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([id, val]) => {
      if (!GEAR_SETS[id]) return
      const c = typeof val === 'number' ? val : val?.count || 0
      if (c > 0) {
        entriesById[id] = {
          ...(typeof val === 'object' && val ? val : {}),
          count: c,
        }
      }
    })
  }

  if (Object.keys(entriesById).length === 0 && hud?.equipment) {
    Object.values(hud.equipment).forEach((item) => {
      if (item?.setId && GEAR_SETS[item.setId]) {
        const prev = entriesById[item.setId]?.count || 0
        entriesById[item.setId] = { count: prev + 1 }
      }
    })
  }

  return GEAR_SET_LIST.map((setDef) => {
    const entry = entriesById[setDef.id]
    if (!entry) return null
    const count = entry.count || 0
    if (count <= 0) return null
    const has2 = typeof entry.has2 === 'boolean' ? entry.has2 : count >= 2
    const has4 = typeof entry.has4 === 'boolean' ? entry.has4 : count >= 4
    const totalSlotEnhance = typeof entry.totalSlotEnhance === 'number' ? entry.totalSlotEnhance : fallbackTotalEnh
    const resonanceTier = typeof entry.resonanceTier === 'number' ? entry.resonanceTier : fallbackResTier
    const res1Active = typeof entry.res1Active === 'boolean' ? entry.res1Active : has2 && resonanceTier >= 1
    const res2Active = typeof entry.res2Active === 'boolean' ? entry.res2Active : has4 && resonanceTier >= 2
    const res3Active = typeof entry.res3Active === 'boolean' ? entry.res3Active : has4 && resonanceTier >= 3
    return {
      ...setDef,
      ...entry,
      count,
      has2,
      has4,
      twoActive: has2,
      fourActive: has4,
      totalSlotEnhance,
      resonanceTier,
      res1Active,
      res2Active,
      res3Active,
    }
  })
    .filter(Boolean)
    .sort((a, b) => b.count - a.count)
}

function normalizeActiveElixirs(hud, isHub) {
  const raw = isHub ? hud?.activeElixirs : (hud?.combatElixirs?.length ? hud.combatElixirs : hud?.activeElixirs)
  const ids = []
  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      if (!entry) return
      const id = typeof entry === 'string' ? entry : entry.id
      if (id && !ids.includes(id)) ids.push(id)
    })
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([id, val]) => {
      if (val && !ids.includes(id)) ids.push(id)
    })
  }
  return ids.map((id) => ELIXIR_MAP[id]).filter(Boolean)
}

function normalizeActiveAspects(hud) {
  const seen = new Set()
  const list = []
  const push = (entry) => {
    if (!entry) return
    const id = typeof entry === 'string' ? entry : entry.id
    if (!id || seen.has(id)) return
    const base = ITEM_ASPECTS[id]
    if (base) {
      seen.add(id)
      list.push(base)
    }
  }
  const raw = hud?.activeAspects
  if (Array.isArray(raw)) raw.forEach(push)
  else if (raw instanceof Set) raw.forEach(push)
  else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([id, v]) => {
      if (v) push(id)
    })
  }
  if (list.length === 0 && hud?.equipment) {
    Object.values(hud.equipment).forEach((item) => {
      if (item?.aspect) push(item.aspect)
    })
  }
  return list
}

function collectRadarInteractables(hud) {
  const seen = new Set()
  const items = []
  const addList = (list, fallbackKind) => {
    if (!Array.isArray(list)) return
    list.forEach((entry, idx) => {
      if (!entry || entry.opened || entry.used || entry.collected) return
      if (typeof entry.x !== 'number' || typeof entry.y !== 'number') return
      const id = entry.id || `${fallbackKind}-${idx}-${Math.round(entry.x)}-${Math.round(entry.y)}`
      if (seen.has(id)) return
      seen.add(id)
      items.push({
        id,
        x: entry.x,
        y: entry.y,
        kind: entry.kind || entry.type || fallbackKind,
      })
    })
  }

  addList(hud.chestsMini, 'chest')
  addList(hud.shrinesMini, 'shrine')
  addList(hud.interactablesMini, 'chest')
  addList(hud.chests, 'chest')
  addList(hud.shrines, 'shrine')

  return items
}

function RuneDropBanner({ drop }) {
  if (!drop) return null
  const slotLabel = drop.slot === 'form' ? '形態符文' : '效果符文'
  const isOverflow = (drop.overflowCrystals || 0) > 0
  let text
  if (isOverflow) {
    text = `💠 ${drop.name} 已滿階 → +${drop.overflowCrystals} 星晶`
  } else if (drop.isNew) {
    text = `${drop.icon || '◈'} 新符文：${drop.name}（1階）`
  } else {
    text = `${drop.icon || '◈'} 符文升階：${drop.name}（${drop.prevRank} → ${drop.newRank}階）`
  }
  return (
    <div
      className={`result-rune-drop ${isOverflow ? 'overflow' : drop.isNew ? 'new' : 'rankup'}`}
      style={{ '--rune-color': drop.color || '#d49cff' }}
    >
      <span className="result-rune-slot-tag">{slotLabel}</span>
      <b>{text}</b>
    </div>
  )
}

export default function App() {
  const engineRef = useRef(null)
  if (!engineRef.current) {
    engineRef.current = new GameEngine()
  }
  const engine = engineRef.current

  // Single active tab: the id survives reloads of this tab (sessionStorage) so a reload never locks itself out
  const tabIdRef = useRef(null)
  if (!tabIdRef.current) {
    let id = null
    try {
      id = sessionStorage.getItem('void_chronicle_tab_id')
      if (!id) {
        id = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
        sessionStorage.setItem('void_chronicle_tab_id', id)
      }
    } catch {
      id = `tab-${Math.random().toString(36).slice(2, 10)}`
    }
    tabIdRef.current = id
  }
  const [tabBlocked, setTabBlocked] = useState(false)

  const [classic, setClassic] = useState(() => {
    try { return localStorage.getItem('void.view') === 'classic' } catch { return false }
  })
  const changeView = next => {
    try { localStorage.setItem('void.view', next ? 'classic' : '3d') } catch {}
    setClassic(next)
  }
  const ArenaView = classic ? PixiArena : ThreeArena
  const [hud, setHud] = useState(() => engine.getHudSnapshot())
  const showIntroOverlay = Boolean(hud.onboarding && !hud.onboarding.introSeen && !hud.onboarding.done && !hud.onboarding.dismissed)
  const [leftTab, setLeftTab] = useState('懸賞')
  const [logFilter, setLogFilter] = useState('all')
  const [chatInput, setChatInput] = useState('')
  const [activePanel, setActivePanel] = useState(null)
  const [returning, setReturning] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  // Combat: left rail collapses to a narrow status strip so the arena gets the space
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [leftRailOpen, setLeftRailOpen] = useState(false)

  const chatLogRef = useRef(null)
  const activePanelRef = useRef(activePanel)
  const showHelpRef = useRef(showHelp)
  const offlineOpenRef = useRef(false)
  activePanelRef.current = activePanel
  showHelpRef.current = showHelp
  offlineOpenRef.current = Boolean(hud.pendingOfflineReward)

  const syncHud = useCallback(() => {
    setHud(engine.getHudSnapshot())
  }, [engine])

  // Smooth rAF HUD sync while holding a chargeable skill; pause 15Hz polling while charging to avoid double ticks
  const isCharging = Boolean(hud.charge)
  useEffect(() => {
    if (isCharging) {
      let rafId = 0
      const tick = () => {
        setHud(engine.getHudSnapshot())
        rafId = requestAnimationFrame(tick)
      }
      rafId = requestAnimationFrame(tick)
      return () => cancelAnimationFrame(rafId)
    }
    const timer = setInterval(() => {
      setHud(engine.getHudSnapshot())
    }, 66)
    return () => clearInterval(timer)
  }, [engine, isCharging])

  // Tab lock: claim on start, heartbeat every 4 s; losing it stops saving in this tab for good
  useEffect(() => {
    const id = tabIdRef.current
    const lose = () => {
      engine.blockSaves?.()
      setTabBlocked(true)
    }
    if (!claimTabLock(id)) lose()
    engine.setSaveGuard?.(() => {
      const ok = claimTabLock(id)
      if (!ok) setTabBlocked(true)
      return ok
    })
    const timer = setInterval(() => {
      if (engine.isSaveBlocked?.()) return
      if (!claimTabLock(id)) lose()
    }, 4000)
    return () => clearInterval(timer)
  }, [engine])

  const takeOverTab = () => {
    claimTabLock(tabIdRef.current, undefined, Date.now(), true)
    // reload so this tab picks up the other tab's latest saved progress before it starts saving
    window.location.reload()
  }

  // Background tab + unload hooks for offline / background AFK rewards
  useEffect(() => {
    const onVisibility = () => {
      engine.setPageHidden?.(document.hidden)
      setHud(engine.getHudSnapshot())
    }
    const onUnload = () => {
      engine.markUnload?.()
      // release only after the final save (saving re-claims the lock through the save guard)
      releaseTabLock(tabIdRef.current)
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', onUnload)
    window.addEventListener('pagehide', onUnload)
    if (document.hidden) engine.setPageHidden?.(true)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', onUnload)
      window.removeEventListener('pagehide', onUnload)
    }
  }, [engine])

  // Clear stuck movement keys when opening modals/help
  useEffect(() => {
    if (activePanel || showHelp) {
      engine.duel.held = false
      MOVEMENT_KEYS.forEach((k) => engine.setKey(k, false))
      engine.cancelSkillCharge?.()
    }
  }, [engine, activePanel, showHelp])

  // Keyboard controls & focus-safe hotkeys (strictly ignores <input> & <textarea>)
  useEffect(() => {
    const clearMovementKeys = () => {
      engine.duel.held = false
      MOVEMENT_KEYS.forEach((k) => engine.setKey(k, false))
      engine.cancelSkillCharge?.()
    }

    const onKeyDown = (event) => {
      if (showIntroOverlay || returning || tabBlocked) return
      const activeTag = document.activeElement?.tagName
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || document.activeElement?.isContentEditable

      if (event.key === 'Escape') {
        if (isTyping) {
          document.activeElement.blur()
        } else if (showHelpRef.current) {
          setShowHelp(false)
        } else if (activePanelRef.current) {
          setActivePanel(null)
        } else if (!event.repeat && engine.scene === 'combat' && engine.waveState === 'combat' && !engine._autoActive()) {
          setShowHelp(true)
        }
        return
      }

      if (isTyping || activePanelRef.current || showHelpRef.current || offlineOpenRef.current || engine.waveState === 'draft') return

      const lower = event.key.toLowerCase()
      if (lower === 'e' && !event.repeat) {
        const station = engine.nearbyStation()
        if (station) {
          event.preventDefault()
          setActivePanel(station.panel)
          return
        }
      }
      if (MOVEMENT_KEYS.includes(lower)) {
        event.preventDefault()
        engine.setKey(lower, true)
        return
      }

      const kb = engine.settings?.keybinds || DEFAULT_KEYBINDS
      const normKey = normalizeKeybindKey(event.code === 'Space' ? ' ' : event.key)
      if (!normKey) return

      if (engine.scene === 'combat' && engine.waveState === 'combat' && !engine._autoActive() && (normKey === kb.strike || normKey === kb.guard)) {
        event.preventDefault()
        if (event.repeat) return
        if (normKey === kb.strike) {
          engine.duel.held = true
          engine.strike()
        } else engine.guard()
        syncHud()
        return
      }
      for (let i = 1; i <= 5; i += 1) {
        if (normKey === kb[`skill${i}`]) {
          if (event.repeat) return
          if (normKey === ' ' || normKey === 'Tab') event.preventDefault()
          const slotStr = String(i)
          if (typeof engine.beginSkillInput === 'function') {
            engine.beginSkillInput(slotStr)
          } else {
            engine.castSkill(slotStr)
          }
          syncHud()
          return
        }
      }

      if (normKey === kb.dash) {
        event.preventDefault()
        engine.dash()
        syncHud()
        return
      }

      if (normKey === kb.ult) {
        if (normKey === ' ' || normKey === 'Tab') event.preventDefault()
        engine.castUltimate()
        syncHud()
        return
      }

      if (normKey === kb.auto) {
        if (normKey === ' ' || normKey === 'Tab') event.preventDefault()
        engine.toggleAuto()
        syncHud()
        return
      }

      if (normKey === kb.target) {
        event.preventDefault()
        engine.cycleTarget()
        syncHud()
      }
    }

    const onKeyUp = (event) => {
      const lower = event.key.toLowerCase()
      if (MOVEMENT_KEYS.includes(lower)) {
        engine.setKey(lower, false)
        return
      }
      const kb = engine.settings?.keybinds || DEFAULT_KEYBINDS
      const normKey = normalizeKeybindKey(event.code === 'Space' ? ' ' : event.key)
      if (!normKey) return
      if (normKey === kb.strike) engine.duel.held = false
      for (let i = 1; i <= 5; i += 1) {
        if (normKey === kb[`skill${i}`]) {
          engine.releaseSkillInput?.(String(i))
          syncHud()
          return
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clearMovementKeys)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clearMovementKeys)
    }
  }, [engine, syncHud, showIntroOverlay, returning, tabBlocked])

  const filteredChat = useMemo(() => {
    const list = hud.chat || []
    if (logFilter === 'all') return list
    if (logFilter === 'system') return list.filter((msg) => msg.channel === 'system')
    return list.filter((msg) => msg.channel !== 'system')
  }, [hud.chat, logFilter])

  useEffect(() => {
    if (chatLogRef.current) {
      chatLogRef.current.scrollTop = chatLogRef.current.scrollHeight
    }
  }, [filteredChat.length, logFilter])

  // Command input (e.g. /help) — plain text is not sent anywhere
  const handleChatSubmit = (event) => {
    event.preventDefault()
    const text = chatInput.trim()
    if (!text) return
    if (text.startsWith('/') && typeof engine.sendChat === 'function') {
      engine.sendChat(text, 'system')
    }
    setChatInput('')
    syncHud()
  }

  const handleOpenPanel = useCallback((panelName) => {
    if (!panelName) return
    setActivePanel(panelName)
  }, [])

  // Derive 3.0 Hub vs Combat State & Currencies
  const stageMode =
    typeof hud.stageMode === 'object' && hud.stageMode
      ? hud.stageMode
      : STAGE_MODES[hud.stageMode] || STAGE_MODES.hub

  const scene = hud.scene || (stageMode.id === 'hub' ? 'hub' : 'combat')
  const isHub = scene === 'hub'
  const isExplore = !isHub && stageMode.id === 'explore'
  const isTower = !isHub && stageMode.id === 'tower'
  const isTrial = !isHub && Boolean(TRIAL_MODE_MAP[stageMode.id])
  const isEclipse = stageMode.id === 'eclipse'
  const drafting = isEclipse && hud.waveState === 'draft'
  const startEclipse = () => {
    engine.enterTrial('eclipse')
    syncHud()
  }
  const isZoneBoss = !isHub && (stageMode.id === 'zone_boss' || hud.stageModeId === 'zone_boss')
  const autoAllowed = typeof hud.autoAllowed === 'boolean' ? hud.autoAllowed : isExplore
  const autoBlockedTip = '自動戰鬥只能在探索區使用；頭目討伐戰、深淵高塔與限時試煉必須親手操作。'
  const materials = hud.materials || {}

  const gold = hud.gold ?? 0
  const crystals = hud.crystals ?? 0
  const cores = hud.cores ?? 0
  const bagExpansions = hud.shopPurchases?.bag_expand ?? 0
  const maxInventory = hud.maxInventory ?? 120 + bagExpansions * 40
  const towerFloor = hud.towerFloor ?? hud.riftDepth ?? 1
  const highestTowerFloor = hud.highestTowerFloor ?? Math.max(1, towerFloor)

  const activeExploreZone =
    hud.activeZone ||
    EXPLORE_ZONE_MAP[hud.activeZoneId] ||
    EXPLORE_ZONES[0]

  const activeTrialDef = hud.activeTrial || TRIAL_MODE_MAP[hud.activeTrialId || stageMode.id] || null
  const activeZoneBoss = isZoneBoss ? getZoneBoss(activeExploreZone) : null
  const activeZoneBossInfo = isZoneBoss ? getZoneBossInfo(hud, engine, activeExploreZone?.id) : null
  const totalSlotEnhance =
    typeof hud.totalSlotEnhance === 'number'
      ? hud.totalSlotEnhance
      : Object.values(hud.slotEnhance || {}).reduce((s, v) => s + (Number(v) || 0), 0)
  const setResonanceTier =
    typeof hud.setResonanceTier === 'number'
      ? hud.setResonanceTier
      : getSetResonanceTier(totalSlotEnhance)
  const activeResonanceDef = SET_RESONANCE_TIERS.find((t) => t.tier === setResonanceTier) || null

  const locationLabel = isHub
    ? '🏰 星墜觀測據點'
    : isExplore
      ? `🗺 ${activeExploreZone.name}`
      : isZoneBoss
        ? `⚔ 討伐戰 · ${activeZoneBoss?.name || activeExploreZone.name}`
        : isTower
          ? `🗼 深淵高塔 F-${towerFloor}`
          : `${stageMode.icon || '⏱'} ${stageMode.name}`

  const locationColor = isHub
    ? '#ffd670'
    : isExplore
      ? activeExploreZone.color || '#71e0a0'
      : isZoneBoss
        ? activeZoneBoss?.color || stageMode.color || '#ff5e8e'
        : stageMode.color || '#b17bff'

  const anomaly =
    typeof hud.anomaly === 'object' && hud.anomaly
      ? hud.anomaly
      : RIFT_ANOMALIES.find((a) => a.id === hud.anomaly) || RIFT_ANOMALIES[0]

  const stageTimer = typeof hud.stageTimer === 'number' ? hud.stageTimer : 0
  const stageKills = typeof hud.stageKills === 'number' ? hud.stageKills : 0
  const isTimedStage = !isHub && (stageTimer > 0 || isTrial)

  const activeSets = useMemo(() => normalizeActiveSets(hud), [hud])
  const activatedSetsOnly = useMemo(() => activeSets.filter((s) => s.twoActive), [activeSets])
  const activeElixirs = useMemo(() => normalizeActiveElixirs(hud, isHub), [hud, isHub])
  const activeAspects = useMemo(() => normalizeActiveAspects(hud), [hud])
  const activeBlessings = useMemo(() => normalizeBlessings(hud.blessings), [hud.blessings])
  const totalBlessingStacks = useMemo(
    () => activeBlessings.reduce((sum, b) => sum + b.count, 0),
    [activeBlessings]
  )
  const blessingCountsMap = useMemo(
    () => Object.fromEntries(activeBlessings.map((b) => [b.id, b.count])),
    [activeBlessings]
  )

  const pendingBlessings = useMemo(() => {
    if (!Array.isArray(hud.pendingBlessings)) return []
    return hud.pendingBlessings
      .map((entry) => {
        if (!entry) return null
        if (typeof entry === 'string') return BLESSING_MAP[entry] || null
        return { ...(BLESSING_MAP[entry.id] || {}), ...entry }
      })
      .filter(Boolean)
  }, [hud.pendingBlessings])

  const radarInteractables = useMemo(() => collectRadarInteractables(hud), [hud])

  // CP change popup: any change to whole-build CP (equip, enhance, research, level) pops a
  // "戰力 A → B ▲N" banner for 2.4 s. The first value after load is not announced.
  const cpNow = hud.stats?.cp || 0
  const cpPrevRef = useRef(null)
  const [cpToast, setCpToast] = useState(null)
  useEffect(() => {
    const prev = cpPrevRef.current
    cpPrevRef.current = cpNow
    if (prev == null || prev === cpNow || !cpNow) return undefined
    setCpToast({ from: prev, to: cpNow, delta: cpNow - prev, key: Date.now() })
    const t = setTimeout(() => setCpToast(null), 2400)
    return () => clearTimeout(t)
  }, [cpNow])

  const quests = hud.quests || []
  const claimableQuests = quests.filter((q) => !q.claimed && q.progress >= q.goal).length
  const claimableTotal = claimableQuests + (hud.achievementsClaimable || 0)

  // Progressive disclosure: hide advanced hub tabs (素材/鍛造/商店/研究) for brand-new Lv.1 players until 5 kills or Lv.2 (or toggled on)
  const beginnerSimplified =
    !hud.settings?.showAllSystems &&
    !hud.onboarding?.done &&
    hud.level <= 1 &&
    (hud.onboarding?.kills || 0) < 5 &&
    !hud.zoneProgress?.frontier_obsidian?.cleared
  const CORE_BEGINNER_TABS = new Set(['傳送門', '角色', '背包', '技能', '懸賞'])
  const visibleSystemMenu = beginnerSimplified
    ? SYSTEM_MENU.filter((m) => CORE_BEGINNER_TABS.has(m.id))
    : SYSTEM_MENU
  const hpPct = Math.max(0, Math.min(100, (hud.hero.hp / Math.max(1, hud.hero.maxHp)) * 100))
  const shieldDenom = Math.max(1, hud.hero.maxShield || hud.hero.maxHp)
  const shieldPct = Math.max(0, Math.min(100, (hud.hero.shield / shieldDenom) * 100))
  const expPct = Math.max(0, Math.min(100, (hud.exp / Math.max(1, hud.expMax)) * 100))
  const dashCd = hud.cooldowns?.dash || 0
  const ultPct = Math.max(0, Math.min(100, hud.hero.resonance || 0))
  // The 共鳴核心 core talent lowers the cost (50); the orb fills relative to the cost.
  const ultCost = hud.ultCost || hud.hero?.ultCost || 100
  const ultReady = ultPct >= ultCost
  const ultFill = Math.min(100, (ultPct / ultCost) * 100)
  const ultLevel = hud.ultLevel ?? hud.skillLevels?.ult ?? 1

  // Combat end-state overlays
  const showTowerBlessingDraft =
    !isHub && !hud.hero.isDead && isTower && hud.waveState === 'cleared' && pendingBlessings.length > 0
  const showTowerFloorCleared =
    !isHub && !hud.hero.isDead && isTower && hud.waveState === 'cleared' && pendingBlessings.length === 0
  const showTrialResult =
    !isHub && isTrial && (hud.waveState === 'cleared' || hud.waveState === 'failed')
  // Zone boss: death ends the fight as failed (no revive) — one result card for win / loss
  const showZoneBossResult =
    isZoneBoss && (hud.waveState === 'cleared' || hud.waveState === 'failed' || hud.hero.isDead)
  const zoneBossFailed = isZoneBoss && (hud.waveState === 'failed' || hud.hero.isDead)
  const showHeroDefeated = !isHub && hud.hero.isDead && !isZoneBoss && !(isTrial && hud.waveState === 'failed')
  const showFarmWidget = isExplore && hud.auto && !hud.hero.isDead
  const leftRailCollapsed = !isHub && !leftRailOpen
  const nextGoal = hud.nextGoal || null

  const handleReturnToHub = () => {
    if (typeof engine.returnToHub === 'function') {
      engine.returnToHub()
    }
    syncHud()
  }

  const handleRetryCurrent = () => {
    if (isZoneBoss && activeExploreZone && typeof engine.enterZoneBoss === 'function') {
      engine.enterZoneBoss(activeExploreZone.id)
    } else if (isTrial && activeTrialDef && typeof engine.enterTrial === 'function') {
      engine.enterTrial(activeTrialDef.id)
    } else if (isTower && typeof engine.enterTower === 'function') {
      engine.enterTower(towerFloor)
    } else if (isExplore && activeExploreZone && typeof engine.enterExplore === 'function') {
      engine.enterExplore(activeExploreZone.id)
    } else if (typeof engine.revive === 'function') {
      engine.revive()
    }
    syncHud()
  }

  const clearSummary = hud.lastClearSummary || null
  const zoneBossRetryCost = activeZoneBossInfo?.cost || activeExploreZone?.bossSigilCost || null
  const canRetryZoneBoss =
    typeof activeZoneBossInfo?.canAfford === 'boolean'
      ? activeZoneBossInfo.canAfford
      : canAffordMaterials(zoneBossRetryCost, materials)
  const summaryMaterials = Object.entries(clearSummary?.materials || {}).filter(([, q]) => q > 0)

  const toggleAutoSafe = () => {
    engine.toggleAuto()
    syncHud()
  }

  const pendingOfflineReward = hud.pendingOfflineReward || null
  const handleClaimOffline = (resume) => {
    if (typeof engine.claimOfflineReward === 'function') engine.claimOfflineReward()
    else engine.dismissOfflineReward?.()
    if (resume) {
      engine.resumeAfk?.()
      setActivePanel(null)
    }
    syncHud()
  }

  // Hub rail: show materials of unlocked zones
  const hubMaterialRows = EXPLORE_ZONES.filter((z) => isZoneUnlocked(hud, z)).flatMap((z) =>
    getZoneMaterials(z.id).map((m) => ({ ...m, qty: materials[m.id] || 0 }))
  )

  return (
    <main className={`game-shell ${classic?'classic':'immersive'} ${isHub ? 'sanctuary' : 'in-battle'} ${!isHub && !detailsOpen ? 'compact' : ''} ${isEclipse ? 'eclipse' : ''}`}>
      <div className="top-glow" />

      {tabBlocked && (
        <div className="tab-lock-overlay" role="alertdialog" aria-modal="true" aria-labelledby="tab-lock-title">
          <div className="tab-lock-card">
            <h3 id="tab-lock-title">遊戲已在另一個分頁開啟</h3>
            <p>為了避免兩個分頁互相覆蓋進度，這個分頁已停止存檔。請回到原本的分頁繼續玩，或關閉這個分頁。</p>
            <button type="button" className="save-btn primary" onClick={takeOverTab}>
              改在這個分頁玩（另一個分頁會停止存檔）
            </button>
            <small>會先重新載入，讀取另一個分頁最後存下的進度。</small>
          </div>
        </div>
      )}

      {/* Topbar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            {isHub ? <button title="返回標題" onClick={() => setReturning(true)}><Crest /></button> : <Crest />}
            <div>
              <strong>VOID CHRONICLE // 遺跡戰線</strong>
              <small>STARFALL FRONTIER</small>
            </div>
          </div>

          <div
            className={`location-pill ${isHub ? 'hub' : 'combat'}`}
            style={{ '--loc-color': locationColor }}
            title={isHub ? '安全整備據點，點擊設施即可使用' : stageMode.desc}
          >
            <span className="pulse-dot" />
            <b>{locationLabel}</b>
            {isTower && towerFloor % 5 === 0 && <em className="boss-floor-tag">BOSS層</em>}
            {isExplore && activeExploreZone && (
              <em
                className="zone-set-tag"
                style={{ color: activeExploreZone.qualityColor || activeExploreZone.color || '#72ebff' }}
                title={activeExploreZone.qualityLabel || ''}
              >
                T{activeExploreZone.dropTier ?? activeExploreZone.tier ?? 1} 全套裝
              </em>
            )}
          </div>
        </div>

        {/* 3-Currency Strip — always prominently visible */}
        <div className="currency-strip" aria-label="持有貨幣">
          <div className="currency-pill gold" title="星幣：用於商店、試煉入場、鍛造與符文解鎖">
            <span className="curr-ico">🪙</span>
            <b>{gold.toLocaleString()}</b>
            <small>星幣</small>
          </div>
          <div className="currency-pill crystal" title="星晶：裝備分解獲得，用於強化、打造與詞綴重鑄">
            <span className="curr-ico">◆</span>
            <b>{crystals.toLocaleString()}</b>
            <small>星晶</small>
          </div>
          <div className="currency-pill core" title="星淵核心：頭目與高塔 5F 掉落，用於高階突破、神話鍛造與符文解鎖">
            <span className="curr-ico">❖</span>
            <b>{cores.toLocaleString()}</b>
            <small>核心</small>
          </div>
        </div>

        {/* Context Action Button + Audio / Help / Settings */}
        <div className="top-actions">
          {isHub && <a className="echo-entry" href="?v=11" title="前往新版星界聖所，使用獨立存檔。聖所選單可返回 v10.9">V11.22 星界聖所</a>}
          <button className="icon-btn" title="切換立體畫面（主要畫面，新內容只做在 3D）" onClick={() => changeView(false)}>3D</button>
          {isHub ? (
            <button
              type="button"
              className="portal-cta-btn"
              onClick={() => setActivePanel('傳送門')}
            >
              <span>🌀</span>
              <b>星界傳送門 (出擊)</b>
            </button>
          ) : (
            <button
              type="button"
              className="return-hub-btn"
              onClick={handleReturnToHub}
            >
              <span>🏰</span>
              <b>返回據點</b>
            </button>
          )}

          <button
            type="button"
            className={`icon-btn ${hud.settings?.sfx ? 'active' : ''}`}
            title="切換戰鬥音效 (SFX)"
            onClick={() => {
              engine.updateSetting('sfx', !hud.settings?.sfx)
              syncHud()
            }}
          >
            {hud.settings?.sfx ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            className={`icon-btn ${hud.settings?.bgm ? 'active' : ''}`}
            title="切換背景音樂 (BGM)"
            onClick={() => {
              engine.updateSetting('bgm', !hud.settings?.bgm)
              syncHud()
            }}
          >
            ♫
          </button>
          <button
            type="button"
            className={`icon-btn ${showHelp ? 'active' : ''}`}
            title={!isHub && !hud.auto ? "暫停與操作指南 (Esc)" : "操作指南"}
            onClick={() => setShowHelp((prev) => !prev)}
          >
            ?
          </button>
          <button
            type="button"
            className={`icon-btn gear ${activePanel === '設定' ? 'active' : ''}`}
            title="系統設定"
            onClick={() => setActivePanel((prev) => (prev === '設定' ? null : '設定'))}
          >
            ⚙
          </button>
        </div>
      </header>

      {/* Non-intrusive 4-Step Beginner Onboarding Strip */}
      {(classic || isHub) && <OnboardingBar hud={hud} engine={engine} compact={!classic}
        onOpenPanel={setActivePanel} onSyncHud={syncHud} />}

      {/* Mobile / Narrow-Screen Quick Bar (shown <= 880px when rails collapse) */}
      <MobileQuickBar
        hud={hud}
        hpPct={hpPct}
        shieldPct={shieldPct}
        activePanel={activePanel}
        onOpenPanel={setActivePanel}
        claimableTotal={claimableTotal}
      />

      {/* Main 3-Column Layout */}
      <section className={`game-grid ${leftRailCollapsed ? 'left-collapsed' : ''}`}>
        {/* Left Rail (collapsible in combat) */}
        {leftRailCollapsed ? (
          <CollapsedLeftRail
            level={hud.level}
            hpPct={hpPct}
            shieldPct={shieldPct}
            hp={hud.hero.hp}
            maxHp={hud.hero.maxHp}
            claimable={claimableQuests}
            onExpand={() => setLeftRailOpen(true)}
          />
        ) : (
        <aside className={`left-rail ${!isHub ? 'combat-expanded' : ''}`}>
          {!isHub && (
            <button
              type="button"
              className="rail-collapse-btn"
              onClick={() => setLeftRailOpen(false)}
              title="收起左側面板，放大戰場"
            >
              ◂ 收起
            </button>
          )}
          <section className="panel profile-panel">
            <div className="profile-row">
              <div className="avatar">
                <img src={`${SPRITE_BASE}hero.png`} alt="曙光劍士" className="portrait-img" />
              </div>
              <div className="profile-identity">
                <b>{hud.heroName || '星界行者'}</b>
                <small>Lv.{hud.level} 曙光劍士</small>
              </div>
              <button
                type="button"
                className={`sets-mini-badge ${activatedSetsOnly.length > 0 ? 'active' : ''}`}
                title="查看已啟動套裝共鳴"
                onClick={() => setActivePanel('角色')}
              >
                {activatedSetsOnly.length > 0
                  ? activatedSetsOnly.map((s) => `${s.icon}${s.count}`).join(' ')
                  : '無套裝'}
              </button>
            </div>

            <div className="bars-stack">
              <div className="stat-bar">
                <div className="stat-bar-fill hp" style={{ width: `${hpPct}%` }} />
                <div className="stat-bar-text">
                  <span>生命</span>
                  <span>
                    {Math.round(hud.hero.hp).toLocaleString()} /{' '}
                    {Math.round(hud.hero.maxHp).toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="stat-bar">
                <div className="stat-bar-fill shield" style={{ width: `${shieldPct}%` }} />
                <div className="stat-bar-text">
                  <span>虛空護盾</span>
                  <span>
                    {Math.round(hud.hero.shield).toLocaleString()} /{' '}
                    {Math.round(hud.hero.maxShield || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="profile-metrics">
              <div className="mini-stat">
                <small>戰力 CP</small>
                <b>{(hud.stats?.cp || 0).toLocaleString()}</b>
              </div>
              <div className="mini-stat">
                <small>攻擊 ATK</small>
                <b>{(hud.stats?.atk || 0).toLocaleString()}</b>
              </div>
              <div className="mini-stat">
                <small>暴擊 CRIT</small>
                <b>{hud.stats?.critChance || 0}%</b>
              </div>
            </div>
          </section>

          <section className="panel tabs-panel">
            <div className="tabs-header">
              {['懸賞', '流派', '戰績'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={leftTab === tab ? 'active' : ''}
                  onClick={() => setLeftTab(tab)}
                >
                  {tab}
                  {tab === '懸賞' && claimableQuests > 0 ? ` (${claimableQuests})` : ''}
                </button>
              ))}
            </div>

            <div className="tabs-body">
              {leftTab === '懸賞' && (
                <div className="quest-list">
                  {quests.map((q) => {
                    const done = !q.claimed && q.progress >= q.goal
                    const pct = Math.min(100, (q.progress / Math.max(1, q.goal)) * 100)
                    const lockedZone = q.unlockZoneId && !hud.zoneProgress?.[q.unlockZoneId]?.unlocked
                      ? EXPLORE_ZONES.find((z) => z.id === q.unlockZoneId)
                      : null
                    return (
                      <div key={q.id} className={`quest-card ${done ? 'completed' : ''} ${lockedZone ? 'locked' : ''}`}>
                        <div className="quest-top">
                          <b>
                            {q.title} · T{q.tier || 1}
                          </b>
                          <span>
                            {q.progress} / {q.goal}
                          </span>
                        </div>
                        <p className="quest-desc">{q.desc}</p>
                        {lockedZone && <p className="quest-lock-note">🔒 解鎖「{lockedZone.name}」後開放</p>}
                        <div className="quest-bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <div className="quest-foot">
                          <span className="quest-rewards-inline">
                            {q.rewardGold > 0 && <em>🪙{q.rewardGold}</em>}
                            {q.rewardCrystals > 0 && <em>◆{q.rewardCrystals}</em>}
                            {q.rewardCores > 0 && <em className="core">❖{q.rewardCores}</em>}
                          </span>
                          {done && (
                            <button
                              type="button"
                              className="claim-btn"
                              onClick={() => {
                                engine.claimQuest(q.id)
                                syncHud()
                              }}
                            >
                              領取
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {leftTab === '流派' && (
                <div className="build-rail-box">
                  <div className="build-mini-section">
                    <div className="mini-section-head">
                      <small>已穿戴套裝</small>
                      <span
                        className={`mini-res-badge ${activeResonanceDef ? 'unlocked' : ''}`}
                        style={activeResonanceDef ? { '--res-color': activeResonanceDef.color } : undefined}
                        title={activeResonanceDef ? activeResonanceDef.desc : '全部位總強化達 +12 解鎖共鳴 I'}
                      >
                        {activeResonanceDef ? activeResonanceDef.name : `總強化 +${totalSlotEnhance}/12`}
                      </span>
                    </div>
                    {activeSets.length === 0 ? (
                      <div className="mini-empty-note">尚未穿戴任何流派套裝，可於探索區或鍛造爐獲取。</div>
                    ) : (
                      activeSets.map((setInfo) => (
                        <div
                          key={setInfo.id}
                          className={`mini-set-row ${setInfo.twoActive ? 'lit' : ''}`}
                          style={{ '--set-color': setInfo.color }}
                          title={`${setInfo.twoPiece}\n${setInfo.fourPiece}\n${setInfo.res1}\n${setInfo.res2}\n${setInfo.res3}`}
                        >
                          <div className="mini-set-main">
                            <span>
                              <SetIcon setId={setInfo.id} fallback={setInfo.icon} /> {setInfo.name}
                            </span>
                            <b>
                              {setInfo.count}/4 {setInfo.fourActive ? '【4件】' : setInfo.twoActive ? '【2件】' : ''}
                            </b>
                          </div>
                          {setInfo.twoActive && (
                            <div className="mini-set-res-lines">
                              <small className={setInfo.res1Active ? 'on' : ''}>
                                {setInfo.res1Active ? '✦ ' : '○ '}
                                {setInfo.res1}
                              </small>
                              <small className={setInfo.res2Active ? 'on' : ''}>
                                {setInfo.res2Active ? '✦ ' : '○ '}
                                {setInfo.res2}
                              </small>
                              <small className={setInfo.res3Active ? 'on' : ''}>
                                {setInfo.res3Active ? '✦ ' : '○ '}
                                {setInfo.res3}
                              </small>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="build-mini-section">
                    <small>啟動中傳奇威能 ({activeAspects.length})</small>
                    {activeAspects.length === 0 ? (
                      <div className="mini-empty-note">裝備史詩以上或於鍛造爐重鑄即可啟動威能。</div>
                    ) : (
                      <div className="buff-pills">
                        {activeAspects.map((asp) => (
                          <span
                            key={asp.id}
                            className="buff-pill"
                            style={{ borderColor: `${asp.color}77`, color: asp.color }}
                            title={asp.desc}
                          >
                            {asp.icon} {asp.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {leftTab === '戰績' && (
                <div className="records-grid">
                  <div className="kv-row">
                    <span>高塔最高紀錄</span>
                    <b>第 {highestTowerFloor} 層</b>
                  </div>
                  <div className="kv-row">
                    <span>即時 DPS</span>
                    <b>{(hud.stats?.dps || 0).toLocaleString()}/s</b>
                  </div>
                  <div className="kv-row">
                    <span>累計擊殺</span>
                    <b>{(hud.stats?.totalKills || 0).toLocaleString()}</b>
                  </div>
                  <div className="kv-row">
                    <span>頭目討伐</span>
                    <b>{hud.stats?.bossesSlain || 0}</b>
                  </div>
                  <div className="kv-row">
                    <span>最高連擊</span>
                    <b>{hud.stats?.maxCombo || 0} HIT</b>
                  </div>
                  <div className="kv-row">
                    <span>完美閃避</span>
                    <b>{hud.stats?.perfectDodges || 0} 次</b>
                  </div>
                  <div className="kv-row">
                    <span>閃現取消</span>
                    <b>{hud.statsTotals?.dashCancels || 0} 次</b>
                  </div>
                  <div className="kv-row">
                    <span>套裝共鳴</span>
                    <b>
                      {hud.setResonanceTier > 0
                        ? SET_RESONANCE_TIERS.find((t) => t.tier === hud.setResonanceTier)?.name || `階 ${hud.setResonanceTier}`
                        : `未覺醒 (+${hud.totalSlotEnhance || 0})`}
                    </b>
                  </div>
                  <div className="kv-row">
                    <span>成就完成</span>
                    <b>
                      {engine.getAchievementList().filter((a) => a.unlocked).length} / {ACHIEVEMENTS.length}
                    </b>
                  </div>
                  <div className="kv-row">
                    <span>怪物圖鑑</span>
                    <b>
                      {BESTIARY_ENTRIES.filter((b) => (hud.bestiary?.[b.kind] || 0) > 0).length} / {BESTIARY_ENTRIES.length}
                    </b>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="panel chat-panel battle-log-panel">
            <div className="chat-head">
              <b className="battle-log-title">戰鬥紀錄</b>
              <div className="chat-tabs">
                {LOG_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={logFilter === f.key ? 'active' : ''}
                    onClick={() => setLogFilter(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="chat-messages" ref={chatLogRef}>
              {filteredChat.length === 0 && <p className="chat-line log-empty">尚無紀錄</p>}
              {filteredChat.map((line) => {
                const tag = CHANNEL_TAG_MAP[line.channel] || '紀錄'
                const showSender = line.sender && line.sender !== '系統'
                return (
                  <p key={line.id} className="chat-line">
                    <span className={`chat-tag ch-${tag}`}>[{tag}]</span>
                    {showSender && <b className="log-sender">{line.sender}：</b>}
                    {line.text}
                  </p>
                )
              })}
            </div>

            <form className="chat-form" onSubmit={handleChatSubmit}>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="輸入 / 指令（/help）"
                aria-label="指令輸入"
              />
              <button type="submit" className="chat-send-btn">
                執行
              </button>
            </form>
          </section>
        </aside>
        )}

        {/* Center Arena */}
        <section className="arena">
          {!showIntroOverlay && !returning && <React.Suspense fallback={null}><ArenaView
            onFallback={() => { setClassic(true); engine._notify('無法啟用 3D，已切換到經典畫面') }}
            engine={engine} onSyncHud={syncHud} onOpenPanel={handleOpenPanel}
            menuOpen={Boolean(activePanel || showHelp || tabBlocked || hud.pendingOfflineReward)}
          /></React.Suspense>}
          {!classic && <VoyagerHud claimable={claimableTotal} hud={hud} engine={engine} menu={SYSTEM_MENU} sync={syncHud}
            open={handleOpenPanel} help={()=>setShowHelp(true)} classic={()=>changeView(true)}
            title={()=>setReturning(true)} power={cpNow} back={handleReturnToHub} />}
          {hud.waveState === 'passage' && <Passages hud={hud} choose={id => {engine.choosePassage(id);syncHud()}} />}
          {cpToast && (classic || isHub || activePanel) &&
            createPortal(
            <div key={cpToast.key} className={`cp-toast ${cpToast.delta > 0 ? 'up' : 'down'}`} role="status">
              <small>戰力</small>
              <span>{cpToast.from.toLocaleString()}</span>
              <i>→</i>
              <b>{cpToast.to.toLocaleString()}</b>
              <em>
                {cpToast.delta > 0 ? '▲' : '▼'}
                {Math.abs(cpToast.delta).toLocaleString()}
              </em>
            </div>,
              document.body
            )}
          {/* Cinematic overlay: vignette, light sweep and film grain; red heartbeat edge at low HP */}
          <div
            className={`arena-cinema ${hud.settings?.cinematic === false ? 'off' : ''} ${
              !isHub && hpPct > 0 && hpPct <= 30 ? 'danger' : ''
            } ${isHub ? 'hub' : 'combat'}`}
            aria-hidden="true"
          />

          {/* HUB OVERLAYS */}
          {isHub && (
            <>
              <EclipseEntry best={hud.eclipseBest} onStart={startEclipse} />
              <div className="arena-top-left hub-header-strip">
                <div className="area-badge hub-sanctuary-badge">
                  <i>🏰</i>
                  <span>星墜觀測據點 · 安全整備區</span>
                </div>
                <span className="hub-hint-pill">點擊設施即可使用</span>
              </div>

              {activeElixirs.length > 0 && (
                <div className="hub-elixir-strip">
                  <span className="elixir-strip-label">🧪 已準備合劑</span>
                  {activeElixirs.map((elx) => (
                    <span
                      key={elx.id}
                      className="elixir-active-pill"
                      style={{ '--elixir-color': elx.color }}
                      title={elx.desc}
                    >
                      {elx.icon} {elx.name}
                    </span>
                  ))}
                </div>
              )}

            </>
          )}

          {/* COMBAT OVERLAYS */}
          {!isHub && (
            <>
              {drafting && <EclipseDraft hud={hud} onPick={id => {
                engine.chooseEclipseSeal(id)
                syncHud()
              }} />}
              {/* Top-left Combat Header Row */}
              <div className="arena-top-left">
                <div className="area-badge" style={{ '--mode-color': locationColor }}>
                  <i>{stageMode.icon || '⚔'}</i>
                  <span>
                    {isExplore
                      ? `${activeExploreZone.name} · T${activeExploreZone.tier}`
                      : isZoneBoss
                        ? `討伐戰 · ${activeZoneBoss?.name || '區域頭目'} · ${activeExploreZone.name}`
                        : isTower
                          ? `無盡深淵高塔 · 第 ${towerFloor} 層${towerFloor % 5 === 0 ? ' (首領層)' : ''}`
                          : isEclipse ? `星蝕突圍 · ${hud.wave}/3` : stageMode.name}
                  </span>
                </div>

                {(isExplore || stageMode.id === 'expedition') && hud.hazard && (
                  <div className="hazard-arena-pill" title={hud.hazard.desc}>
                    {hud.hazard.icon} {hud.hazard.name}
                  </div>
                )}
                {isExplore && hud.auto && (
                  <div className="afk-arena-pill" title="自動戰鬥掛機中，切到背景或關閉分頁仍會累積收益">
                    <span className="pulse-dot" />
                    <b>掛機中</b>
                  </div>
                )}
                {!isExplore && !isEclipse && (
                  <div className="manual-only-pill" title={autoBlockedTip}>
                    ✋ 手動挑戰
                  </div>
                )}

                {isTimedStage && (
                  <div className={`stage-timer-pill arena-timer ${stageTimer <= 6 ? 'urgent' : ''}`}>
                    <span className="timer-icon">⏱</span>
                    <strong>{stageTimer.toFixed(1)}s</strong>
                    <span className="timer-sep">·</span>
                    <span className="timer-kills">{isEclipse ? `完美閃避 × ${hud.eclipseDodges}` : `擊殺 ${stageKills}`}</span>
                  </div>
                )}

                {anomaly && anomaly.id !== 'none' && (
                  <div
                    className="anomaly-pill arena-anomaly"
                    style={{ '--anomaly-color': anomaly.color || '#9e95c4' }}
                    title={`${anomaly.name}：${anomaly.desc}`}
                  >
                    <span>{anomaly.icon}</span>
                    <b>{anomaly.name}</b>
                    <div className="anomaly-tooltip">
                      <strong style={{ color: anomaly.color }}>
                        {anomaly.icon} 裂隙異象 · {anomaly.name}
                      </strong>
                      <p>{anomaly.desc}</p>
                    </div>
                  </div>
                )}

                {activeElixirs.map((elx) => (
                  <span
                    key={elx.id}
                    className="elixir-active-pill combat"
                    style={{ '--elixir-color': elx.color }}
                    title={elx.desc}
                  >
                    {elx.icon} {elx.name}
                  </span>
                ))}
              </div>

              {/* Next goal (explore) + loot feed */}
              {/* Hidden while a boss/elite HP bar is up, which occupies the same top strip */}
              {isExplore && nextGoal && !hud.bossMob && (
                <div className="arena-goal-slot">
                  <NextGoalBar goal={nextGoal} compact onOpen={() => setActivePanel('傳送門')} />
                </div>
              )}
              <LootFeed feed={hud.lootFeed} />

              {/* Top-center Boss Status Bar */}
              {hud.bossMob && (() => {
                const zIdx = hud.zoneThemeIndex || 1
                const bossThumbSrc = zIdx >= 2 && zIdx <= 4 ? `${SPRITE_BASE}derived/boss_z${zIdx}.webp` : `${SPRITE_BASE}boss.png`
                return (
                <div className="boss-bar-wrap">
                  <div className="boss-head">
                    <div className="boss-name-group">
                      <img
                        src={bossThumbSrc}
                        onError={(e) => { e.currentTarget.src = `${SPRITE_BASE}boss.png` }}
                        alt={hud.bossMob.name}
                        className="boss-thumb"
                      />
                      <strong>
                        {hud.bossMob.name} · Lv.{hud.bossMob.level}
                      </strong>
                      {hud.bossMob.phase >= 2 && (
                        <span className="boss-phase-badge">PHASE II 狂暴</span>
                      )}
                      {hud.bossMob.stunTimer > 0 && (
                        <span className="boss-phase-badge break">
                          BREAK! 破韌暈眩 ({hud.bossMob.stunTimer}s)
                        </span>
                      )}
                    </div>
                    <span className="boss-hp-num">
                      {Math.round(hud.bossMob.hp).toLocaleString()} /{' '}
                      {Math.round(hud.bossMob.maxHp).toLocaleString()}
                    </span>
                  </div>
                  <div className="boss-hp-track">
                    <i
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.bossMob.hp / Math.max(1, hud.bossMob.maxHp)) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="boss-stagger-track">
                    <i
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.bossMob.stagger / Math.max(1, hud.bossMob.maxStagger)) * 100))}%`,
                      }}
                    />
                  </div>
                  <StatusChips mob={hud.bossMob} className="boss-status-chips" />
                </div>
                )
              })()}

              {/* Center-Top Alert Banner */}
              {hud.bannerText && !drafting &&
                hud.waveState !== 'passage' && !showTowerBlessingDraft &&
                !showTowerFloorCleared &&
                !showTrialResult &&
                !showZoneBossResult &&
                !showHeroDefeated && (
                  <div className="alert-banner" aria-live="polite">
                    <strong>{hud.bannerText}</strong>
                    {hud.bannerSub && <small>{hud.bannerSub}</small>}
                  </div>
                )}

              {/* Tower Blessing 3-Choose-1 Draft */}
              {showTowerBlessingDraft && (
                <div className="blessing-draft-overlay" role="dialog" aria-label="選擇深淵高塔祝福">
                  <div className="draft-header">
                    <small>ABYSS TOWER · 第 {towerFloor} 層淨化獎賞</small>
                    <h3>✦ 選擇一項本趟爬塔祝福</h3>
                    <p>祝福將於本次爬塔全程疊加生效，返回據點時重置。</p>
                    <RuneDropBanner drop={clearSummary?.runeDrop} />
                  </div>

                  <div className="blessing-cards-grid">
                    {pendingBlessings.map((b) => {
                      const ownedStacks = blessingCountsMap[b.id] || 0
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className="blessing-card"
                          style={{ '--card-color': b.color || '#ffd870' }}
                          onClick={() => {
                            engine.pickBlessing?.(b.id)
                            syncHud()
                          }}
                        >
                          <div className="blessing-card-top">
                            <span className="blessing-icon-ring">{b.icon}</span>
                            {ownedStacks > 0 ? (
                              <span className="blessing-stack-tag">
                                ×{ownedStacks} → ×{ownedStacks + 1}
                              </span>
                            ) : (
                              <span className="blessing-stack-tag new">NEW 祝福</span>
                            )}
                          </div>
                          <h4>{b.name}</h4>
                          <p>{b.desc}</p>
                          <span className="blessing-pick-cta">選擇此祝福</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Tower Floor Cleared Card */}
              {showTowerFloorCleared && (
                <div className="arena-result-card tower-clear">
                  <small>TOWER FLOOR CLEARED</small>
                  <h3>🗼 第 {towerFloor} 層突破成功！</h3>
                  <p>
                    {towerFloor % 5 === 0
                      ? '已擊敗深淵鎮守頭目並解鎖新檢查點！可繼續向上衝刺或見好就收返回據點。'
                      : `下層為第 ${towerFloor + 1} 層${(towerFloor + 1) % 5 === 0 ? '（⚠ 首領鎮守層）' : ''}，選擇你的下一步行動。`}
                  </p>
                  {clearSummary && (
                    <div className="result-stats-row">
                      <div>
                        <small>星幣</small>
                        <b>+{clearSummary.gold || 0}</b>
                      </div>
                      <div>
                        <small>星晶</small>
                        <b>+{clearSummary.crystals || 0}</b>
                      </div>
                      {clearSummary.cores > 0 && (
                        <div>
                          <small>星淵核心</small>
                          <b style={{ color: '#ff85b3' }}>+{clearSummary.cores}</b>
                        </div>
                      )}
                    </div>
                  )}
                  <RuneDropBanner drop={clearSummary?.runeDrop} />
                  <div className="result-actions-stack">
                    <button
                      type="button"
                      className="primary-cta"
                      onClick={() => {
                        if (typeof engine.climbNextTowerFloor === 'function') {
                          engine.climbNextTowerFloor()
                        } else {
                          engine.enterTower?.(towerFloor + 1)
                        }
                        syncHud()
                      }}
                    >
                      🗼 挑戰第 {towerFloor + 1} 層
                    </button>
                    <button
                      type="button"
                      className="secondary-cta"
                      onClick={handleReturnToHub}
                    >
                      🏰 見好就收・返回據點
                    </button>
                  </div>
                </div>
              )}

              {/* Trial Clear / Failed Card */}
              {showTrialResult && (
                <div className={`arena-result-card ${hud.waveState === 'failed' ? 'defeated' : 'victory'}`}>
                  <small>{hud.waveState === 'failed' ? 'TRIAL FAILED' : 'TRIAL COMPLETED'}</small>
                  <h3>
                    {hud.waveState === 'failed'
                      ? `${stageMode.name} 挑戰失敗`
                      : `✦ ${stageMode.name} 結算完成`}
                  </h3>
                  <p>
                    {hud.waveState === 'failed'
                      ? hud.hero.isDead
                        ? '挑戰中星穹核心受損！請檢視下方死因提示並強化裝備後再戰。'
                        : '未能於限時內擊倒目標，可撤回據點強化裝備與流派後再次挑戰！'
                      : clearSummary?.trophyItem
                        ? `討伐成功！獲得專屬戰利品【${clearSummary.trophyItem.name}】並已收入背包！`
                        : '已將所有試煉結算獎勵自動收入行囊與資源庫。'}
                  </p>
                  {stageMode.id === 'expedition' && <p>深境 {hud.wave} / 4　·　險途 {hud.peril} 次</p>}
                  {isEclipse && clearSummary?.score && <EclipseScore result={clearSummary} best={hud.eclipseBest} />}
                  {hud.waveState === 'failed' && hud.hero.isDead && hud.lastDeath && <DeathRecap death={hud.lastDeath} />}
                  <div className="result-stats-row">
                    <div>
                      <small>擊殺敵人</small>
                      <b>{clearSummary?.kills ?? stageKills}</b>
                    </div>
                    {clearSummary?.gold > 0 && (
                      <div>
                        <small>獲得星幣</small>
                        <b>+{clearSummary.gold}</b>
                      </div>
                    )}
                    {clearSummary?.crystals > 0 && (
                      <div>
                        <small>獲得星晶</small>
                        <b>+{clearSummary.crystals}</b>
                      </div>
                    )}
                    {clearSummary?.cores > 0 && (
                      <div>
                        <small>獲得核心</small>
                        <b style={{ color: '#ff85b3' }}>+{clearSummary.cores}</b>
                      </div>
                    )}
                  </div>
                  {hud.waveState !== 'failed' && <RuneDropBanner drop={clearSummary?.runeDrop} />}
                  <div className="result-actions-stack">
                    {activeTrialDef && (
                      <button
                        type="button"
                        className="primary-cta"
                        disabled={gold < activeTrialDef.entryGold}
                        onClick={handleRetryCurrent}
                      >
                        {!activeTrialDef.entryGold ? '免費再次挑戰' : `再次挑戰（${activeTrialDef.entryGold} 星幣）`}
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary-cta"
                      onClick={handleReturnToHub}
                    >
                      🏰 返回據點整備
                    </button>
                  </div>
                </div>
              )}

              {/* Zone Boss 討伐戰 Result Card */}
              {showZoneBossResult && (
                <div className={`arena-result-card ${zoneBossFailed ? 'defeated' : 'victory'}`}>
                  <small>{zoneBossFailed ? 'CONQUEST FAILED' : 'CONQUEST COMPLETE'}</small>
                  <h3>
                    {zoneBossFailed
                      ? `討伐失敗 · ${activeZoneBoss?.name || '區域頭目'}`
                      : `⚔ 討伐成功 · ${activeZoneBoss?.name || '區域頭目'}`}
                  </h3>
                  <p>
                    {zoneBossFailed
                      ? '討伐印記已消耗。回到探索區掛機補足素材、強化裝備後再來挑戰！'
                      : clearSummary?.campaignCleared
                        ? '👑 恭喜！你已擊破全 4 區頭目，制霸【遺跡戰線】全星域！終局挑戰「無盡深淵高塔」與成就圖鑑已全面開放。'
                        : clearSummary?.unlockedZoneId || clearSummary?.firstClear
                          ? '首次討伐！已解鎖下一個探索區，頭目戰利品與保底傳說裝備已入庫。'
                          : '頭目戰利品與保底傳說裝備已收入素材庫與背包。'}
                  </p>
                  {!zoneBossFailed && clearSummary?.campaignCleared && (
                    <div className="campaign-clear-ribbon">
                      <b>🏆 遺跡戰線 · 全區域制霸通關</b>
                      <small>
                        累計擊殺 {(hud.statsTotals?.totalKills || 0).toLocaleString()} · 完美閃避 {hud.statsTotals?.perfectDodges || 0} · 最高連擊 {hud.statsTotals?.maxCombo || 0} · 目前戰力 {(hud.stats?.cp || 0).toLocaleString()}
                      </small>
                    </div>
                  )}
                  {zoneBossFailed && hud.lastDeath && <DeathRecap death={hud.lastDeath} />}
                  <BossAffinityChips
                    className="result-affinity"
                    affinity={getBossAffinity(activeZoneBossInfo, activeZoneBoss, activeExploreZone)}
                  />
                  {!zoneBossFailed && clearSummary && (
                    <div className="result-stats-row">
                      {clearSummary.gold > 0 && (
                        <div>
                          <small>星幣</small>
                          <b>+{clearSummary.gold}</b>
                        </div>
                      )}
                      {clearSummary.crystals > 0 && (
                        <div>
                          <small>星晶</small>
                          <b>+{clearSummary.crystals}</b>
                        </div>
                      )}
                      {summaryMaterials.map(([id, qty]) => {
                        const def = getMaterialDef(id)
                        return (
                          <div key={id}>
                            <small>{def.name}</small>
                            <b style={{ color: def.color }}>
                              {def.icon} +{qty}
                            </b>
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {!zoneBossFailed && <RuneDropBanner drop={clearSummary?.runeDrop} />}
                  {zoneBossFailed && zoneBossRetryCost && (
                    <div className="cost-strip result-cost-strip">
                      {Object.entries(zoneBossRetryCost).map(([id, need]) => {
                        const def = getMaterialDef(id)
                        const have = materials[id] || 0
                        return (
                          <span key={id} className={have >= need ? 'ok' : 'lack'}>
                            {def.icon} {def.name} {have}/{need}
                          </span>
                        )
                      })}
                    </div>
                  )}
                  <div className="result-actions-stack">
                    <button
                      type="button"
                      className="primary-cta"
                      disabled={!canRetryZoneBoss}
                      onClick={handleRetryCurrent}
                      title={canRetryZoneBoss ? '' : '素材不足，無法鍛造討伐印記'}
                    >
                      {canRetryZoneBoss ? '⚔ 再次討伐（消耗印記素材）' : '素材不足 · 無法再次討伐'}
                    </button>
                    <button
                      type="button"
                      className="secondary-cta"
                      onClick={() => {
                        engine.enterExplore?.(activeExploreZone.id)
                        syncHud()
                      }}
                    >
                      🗺 回到 {activeExploreZone.name} 掛機
                    </button>
                    <button type="button" className="secondary-cta" onClick={handleReturnToHub}>
                      🏰 返回據點整備
                    </button>
                  </div>
                </div>
              )}

              {/* AFK Farming Widget (explore) */}
              {showFarmWidget && <FarmSessionWidget session={hud.farmSession} auto={hud.auto} />}

              {/* Hero Defeated Overlay */}
              {showHeroDefeated && (
                <div className="arena-result-card defeated">
                  <small>SIGNAL CRITICAL</small>
                  <h3>星穹核心受損</h3>
                  <p>
                    {isTower
                      ? `於深淵高塔第 ${towerFloor} 層落敗（高塔無法原地復活）。可返航據點強化裝備，或重新挑戰本層！`
                      : hud.lastDeath?.pullbackText
                        ? `${hud.lastDeath.pullbackText}。4.5 秒後將自動重塑，或立即手動重戰。`
                        : '英雄於戰鬥中暫時倒下，可立即重整戰線或返回據點進行強化整備。'}
                  </p>
                  {hud.lastDeath && <DeathRecap death={hud.lastDeath} />}
                  <div className="result-actions-stack">
                    <button
                      type="button"
                      className="primary-cta"
                      onClick={() => {
                        if (isExplore) {
                          engine.revive?.()
                        } else {
                          handleRetryCurrent()
                        }
                        syncHud()
                      }}
                    >
                      {isExplore ? '⚡ 原地復活重戰' : '🔄 再次挑戰'}
                    </button>
                    <button
                      type="button"
                      className="secondary-cta"
                      onClick={handleReturnToHub}
                    >
                      🏰 返回據點整備
                    </button>
                  </div>
                </div>
              )}

              {/* Right Arena HUD Stack (Radar + Target Lock + Combo Rank) */}
              <div className="arena-right-stack">
                <div className="minimap">
                  <div className="map-head">
                    <b>{isExplore || isZoneBoss ? activeExploreZone.name : hud.zoneTheme?.name || '深淵戰域'}</b>
                    <span>{isTower ? `F-${towerFloor}` : isExplore ? `T${activeExploreZone.tier}` : stageMode.badge}</span>
                  </div>
                  <div className="map-field">
                    {radarInteractables.map((obj) => (
                      <span
                        key={obj.id}
                        className={`radar-dot interactable ${obj.kind === 'shrine' ? 'shrine' : 'chest'}`}
                        style={{ left: `${obj.x}%`, top: `${obj.y}%` }}
                      />
                    ))}
                    {(hud.lootMini || []).map((loot) => (
                      <span
                        key={loot.id}
                        className="radar-dot loot"
                        style={{ left: `${loot.x}%`, top: `${loot.y}%` }}
                      />
                    ))}
                    {(hud.mobsMini || []).map((mob) => (
                      <span
                        key={mob.id}
                        className={`radar-dot mob ${mob.kind === 'boss' ? 'boss' : ''} ${
                          mob.kind === 'treasure_imp' ? 'treasure' : ''
                        }`}
                        style={{ left: `${mob.x}%`, top: `${mob.y}%` }}
                      />
                    ))}
                    <span
                      className="radar-dot hero"
                      style={{ left: `${hud.hero.x}%`, top: `${hud.hero.y}%` }}
                    />
                  </div>
                  <div className="map-coords">
                    ⌖ {Math.round(hud.hero.x)}, {Math.round(hud.hero.y)}
                  </div>
                </div>

                {hud.targetMob && (
                  <div className="target-panel">
                    <div className="target-kicker">
                      <span>目標鎖定</span>
                      <i>{KIND_LABELS[hud.targetMob.kind] || hud.targetMob.kind}</i>
                    </div>
                    <div className="target-head-row">
                      <img
                        src={TARGET_SPRITE_MAP[hud.targetMob.kind] || `${SPRITE_BASE}crawler.png`}
                        alt={hud.targetMob.name}
                        className="target-thumb"
                      />
                      <div>
                        <strong>{hud.targetMob.name}</strong>
                        <small>
                          Lv.{hud.targetMob.level}
                          {hud.targetMob.stunTimer > 0 ? ` · 破韌 (${hud.targetMob.stunTimer}s)` : ''}
                        </small>
                      </div>
                    </div>
                    <StatusChips mob={hud.targetMob} align="end" />
                    <div className="target-meter">
                      <i
                        style={{
                          width: `${Math.max(0, Math.min(100, (hud.targetMob.hp / Math.max(1, hud.targetMob.maxHp)) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="target-stagger">
                      <i
                        style={{
                          width: `${Math.max(0, Math.min(100, (hud.targetMob.stagger / Math.max(1, hud.targetMob.maxStagger)) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="target-meta">
                      <span>HP</span>
                      <b>
                        {Math.round(hud.targetMob.hp).toLocaleString()} /{' '}
                        {Math.round(hud.targetMob.maxHp).toLocaleString()}
                      </b>
                    </div>
                  </div>
                )}

                {hud.combo > 0 && hud.comboRank && (
                  <div className="combo-meter" aria-live="polite">
                    <div className="combo-top">
                      <span className="combo-rank" style={{ color: hud.comboRank.color }}>
                        {hud.comboRank.rank}
                      </span>
                      <span className="combo-hits">{hud.combo} HIT</span>
                    </div>
                    <div className="combo-bonus">共鳴增傷 +{hud.comboRank.bonusPct}%</div>
                  </div>
                )}
              </div>

              {/* Combat Chain Counter (Phase D) */}
              {!isHub && (hud.chain?.stacks || 0) > 0 && (() => {
                const chain = hud.chain
                const stacks = chain.stacks || 0
                const maxStacks = chain.maxStacks || 4
                const timer = chain.timer || 0
                const maxTimer = Math.max(0.01, chain.maxTimer || 2.5)
                const pct = Math.max(0, Math.min(100, (timer / maxTimer) * 100))
                const windowOpen = (chain.windowTimer || 0) > 0
                return (
                  <div className={`chain-hud-pill ${windowOpen ? 'window-open' : ''}`} aria-live="polite">
                    <div className="chain-hud-row">
                      <span className="chain-hud-tag">CHAIN</span>
                      <strong className="chain-hud-stacks">
                        連攜 ×{stacks}/{maxStacks}
                      </strong>
                      <span className="chain-hud-bonus">+{chain.dmgBonusPct || 0}%</span>
                      {windowOpen && <span className="chain-hud-window">續接</span>}
                    </div>
                    <div className="chain-hud-bar" aria-hidden="true">
                      <i style={{ width: `${pct.toFixed(1)}%` }} />
                    </div>
                  </div>
                )
              })()}

              {/* Bottom-center Sleek Control Legend */}
              <div className="control-legend">
                {(() => {
                  const kb = hud.settings?.keybinds || DEFAULT_KEYBINDS
                  const sKeys = [1, 2, 3, 4, 5].map((n) => formatKeybindLabel(kb[`skill${n}`])).join('/')
                  return `WASD 移動 · ${formatKeybindLabel(kb.dash)} 閃避 · ${sKeys} 技能 · ${formatKeybindLabel(kb.ult)} 終極 · ${formatKeybindLabel(kb.target)} 切目標${isExplore ? ` · ${formatKeybindLabel(kb.auto)} 掛機` : ''}`
                })()}
              </div>
              <TouchJoystick engine={engine} visible={!isHub && !hud.hero?.isDead && !activePanel && !drafting && !showTrialResult} />
            </>
          )}

          {/* Non-blocking System & Combat Notifications */}
          {hud.notifications && hud.notifications.length > 0 && (
            <div className={`toast-stack ${isHub ? 'in-hub' : ''}`} aria-live="polite">
              {hud.notifications.map((note) => (
                <div
                  key={note.id}
                  className="toast-item"
                  style={{ '--toast-color': note.color || '#ffd870' }}
                >
                  <i />
                  <span>{note.text}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Rail */}
        <aside className="right-rail">
          {!isHub && <button className="rail-toggle" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}>
            {detailsOpen ? '收起戰備  ▸' : '◂ 戰備'}
          </button>}
          {/* System Menu Grid (progressive disclosure for brand-new Lv.1 players) */}
          <section className={`panel menu-icons menu-grid-8 menu-grid-9 ${beginnerSimplified ? 'simplified' : ''}`}>
            {visibleSystemMenu.map((item) => {
              let badge = null
              let badgeClass = ''
              if (item.id === '技能' && hud.skillPoints > 0) {
                badge = hud.skillPoints
                badgeClass = 'gold'
              }
              if (item.id === '背包') {
                badge = `${(hud.inventory || []).length}/${maxInventory}`
                badgeClass = (hud.inventory || []).length >= maxInventory * 0.85 ? 'warn' : 'muted'
              }
              if (item.id === '懸賞' && claimableTotal > 0) {
                badge = claimableTotal
                badgeClass = 'emerald'
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`menu-icon-btn ${activePanel === item.id ? 'selected' : ''} ${
                    item.id === '傳送門' && isHub ? 'portal-highlight' : ''
                  }`}
                  style={{ '--menu-accent': item.accent }}
                  onClick={() => setActivePanel((prev) => (prev === item.id ? null : item.id))}
                >
                  {badge !== null && <span className={`nav-badge ${badgeClass}`}>{badge}</span>}
                  <span className="menu-icon-glyph">
                    <MenuPanelIcon panelId={item.id} fallback={item.icon} />
                  </span>
                  <small>{item.id}</small>
                </button>
              )
            })}
            {beginnerSimplified && (
              <button
                type="button"
                className="menu-icon-btn expand-all-btn"
                title="展開鍛造、商店、素材、研究等進階系統（達 Lv.2 或 5 殺亦會自動展開）"
                onClick={() => {
                  engine.updateSetting?.('showAllSystems', true)
                  syncHud()
                }}
              >
                <span className="menu-icon-glyph">⋯</span>
                <small>進階 +4</small>
              </button>
            )}
          </section>

          {isHub && <EclipseEntry best={hud.eclipseBest} onStart={startEclipse} />}

          {/* Active Gear Set Resonance + Elixirs / Blessings / Combat Buffs */}
          <section className="panel squad-panel">
            <div className="panel-head-row">
              <span>套裝共鳴與戰備</span>
              <div className="panel-head-pills">
                <button
                  type="button"
                  className={`blessing-count-pill ${totalBlessingStacks > 0 ? 'active' : ''}`}
                  title="查看流派與祝福詳情"
                  onClick={() => setActivePanel('角色')}
                >
                  ✦ 祝福 ×{totalBlessingStacks}
                </button>
                {!isHub && (
                  <span className={`sentinel-pill ${hud.sentinelsCount > 0 ? 'active' : ''}`}>
                    哨兵 ×{hud.sentinelsCount || 0}
                  </span>
                )}
              </div>
            </div>

            {/* Active Gear Set Summary */}
            <div className="rail-sets-list">
              {activeSets.length === 0 ? (
                <button
                  type="button"
                  className="rail-empty-link"
                  onClick={() => setActivePanel('鍛造')}
                >
                  尚未啟動套裝共鳴 · 前往打造或探索 →
                </button>
              ) : (
                activeSets.map((s) => {
                  const resDef = SET_RESONANCE_TIERS.find((t) => t.tier === s.resonanceTier) || null
                  return (
                    <div
                      key={s.id}
                      className={`rail-set-card ${s.twoActive ? 'active' : ''}`}
                      style={{ '--set-color': s.color }}
                      title={`${s.twoPiece}\n${s.fourPiece}\n${s.res1}\n${s.res2}\n${s.res3}`}
                      onClick={() => setActivePanel('角色')}
                    >
                      <div className="rail-set-top">
                        <b>
                          <SetIcon setId={s.id} fallback={s.icon} /> {s.name}
                        </b>
                        <div className="rail-set-top-right">
                          {s.twoActive && (
                            <span
                              className={`rail-res-tier-pill ${resDef ? 'unlocked' : ''}`}
                              style={resDef ? { '--res-color': resDef.color } : undefined}
                            >
                              {resDef ? resDef.name : `+${s.totalSlotEnhance}/12`}
                            </span>
                          )}
                          <span className="rail-set-count">{s.count} / 4 件</span>
                        </div>
                      </div>
                      <div className="rail-set-tiers">
                        <em className={s.twoActive ? 'on' : ''}>2件 {s.twoActive ? '✓' : '○'}</em>
                        <em className={s.fourActive ? 'on' : ''}>4件 {s.fourActive ? '✓' : '○'}</em>
                        <span className="rail-res-chips">
                          <i
                            className={`rail-res-chip ${s.res1Active ? 'on' : ''}`}
                            style={{ '--res-color': SET_RESONANCE_TIERS[0].color }}
                            title={s.res1}
                          >
                            {SET_RESONANCE_TIERS[0].short}
                          </i>
                          <i
                            className={`rail-res-chip ${s.res2Active ? 'on' : ''}`}
                            style={{ '--res-color': SET_RESONANCE_TIERS[1].color }}
                            title={s.res2}
                          >
                            {SET_RESONANCE_TIERS[1].short}
                          </i>
                          <i
                            className={`rail-res-chip ${s.res3Active ? 'on' : ''}`}
                            style={{ '--res-color': SET_RESONANCE_TIERS[2].color }}
                            title={s.res3}
                          >
                            {SET_RESONANCE_TIERS[2].short}
                          </i>
                        </span>
                      </div>
                      {(() => {
                        const part = (hud.stats?.setCpParts || []).find((p) => p.setId === s.id)
                        if (!part) return null
                        return (
                          <div className={`rail-set-cp ${part.fit ? '' : 'unfit'}`}>
                            戰力 +{Math.round((part.value || 0) * 100)}%
                            {!part.fit && part.needsLabel ? ` · 缺少${part.needsLabel}，效果減弱` : ''}
                          </div>
                        )
                      })()}
                    </div>
                  )
                })
              )}
            </div>

            {/* Active Elixirs */}
            <div className="buffs-section">
              <small>已啟用戰鬥合劑 ({activeElixirs.length})</small>
              <div className="buff-pills">
                {activeElixirs.length === 0 ? (
                  <button
                    type="button"
                    className="buff-pill empty clickable"
                    onClick={() => setActivePanel('商店')}
                  >
                    尚未購買合劑 · 前往商店
                  </button>
                ) : (
                  activeElixirs.map((elx) => (
                    <span
                      key={elx.id}
                      className="buff-pill"
                      style={{ borderColor: `${elx.color}88`, color: elx.color }}
                      title={elx.desc}
                    >
                      {elx.icon} {elx.name}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Active Tower Blessings */}
            {activeBlessings.length > 0 && (
              <div className="buffs-section blessings-rail-section">
                <small>本趟爬塔祝福 ({totalBlessingStacks} 層)</small>
                <div className="buff-pills">
                  {activeBlessings.map((b) => (
                    <span
                      key={b.id}
                      className="buff-pill blessing-rail-chip"
                      style={{ borderColor: `${b.color}77`, color: b.color }}
                      title={`${b.name} ×${b.count}：${b.desc}`}
                    >
                      {b.icon} {b.name} ×{b.count}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Live Buffs (Combat) or Sanctuary Allies (Hub) */}
            {!isHub ? (
              <div className="buffs-section">
                <small>作用中戰鬥增益</small>
                <div className="buff-pills">
                  {(hud.activeBuffs || []).length === 0 ? (
                    <span className="buff-pill empty">目前無臨時增益</span>
                  ) : (
                    hud.activeBuffs.map((buff) => (
                      <span
                        key={buff.id}
                        className="buff-pill"
                        style={{ borderColor: `${buff.color}88`, color: buff.color }}
                      >
                        {buff.label}
                        {buff.timer != null ? ` ${buff.timer}s` : ''}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="buffs-section">
                <small>素材庫存</small>
                {hubMaterialRows.length === 0 ? (
                  <button type="button" className="buff-pill empty clickable" onClick={() => setActivePanel('傳送門')}>
                    前往探索區掛機刷素材
                  </button>
                ) : (
                  <button type="button" className="rail-mat-list" onClick={() => setActivePanel('素材')} title="開啟素材庫">
                    {hubMaterialRows.map((m) => (
                      <span key={m.id} className={`rail-mat-chip kind-${m.kind}`} style={{ '--mat-color': m.color }}>
                        <MatIcon matId={m.id} fallback={m.icon} /> {m.name} <b>{m.qty.toLocaleString()}</b>
                      </span>
                    ))}
                  </button>
                )}
                {Array.isArray(hud.presets) && hud.presets.length > 0 && (
                  <div className="rail-preset" role="group" aria-label="配置預設快速切換">
                    <small>
                      配置：
                      <b>{(hud.presets.find((p) => p.id === hud.activePresetId) || hud.presets[0])?.name}</b>
                    </small>
                    <div className="rail-preset-btns">
                      {hud.presets.map((p) => {
                        const on = p.id === (hud.activePresetId ?? hud.presets[0]?.id)
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className={`rail-preset-btn ${on ? 'on' : ''}`}
                            disabled={hud.canEditLoadout === false && !on}
                            aria-pressed={on}
                            title={
                              p.autoApply
                                ? `${p.name}（${p.autoApply === 'explore' ? '探索自動' : '討伐自動'}）`
                                : p.name
                            }
                            onClick={() => {
                              if (on) return
                              engine.selectPreset?.(p.id)
                              syncHud()
                            }}
                          >
                            {p.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                {hud.canResumeAfk && hud.afkZoneId && (
                  <button
                    type="button"
                    className="quick-btn resume-afk-btn"
                    onClick={() => {
                      engine.resumeAfk?.()
                      syncHud()
                    }}
                  >
                    <span>⟳ 繼續掛機 · {EXPLORE_ZONE_MAP[hud.afkZoneId]?.name || '探索區'}</span>
                    <em>AFK</em>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Bottom Quick Actions Panel */}
          <section className="panel quick-actions-panel">
            {isHub ? (
              <>
                <button
                  type="button"
                  className="quick-btn"
                  onClick={() => setActivePanel('背包')}
                >
                  <span>▦ 智慧整理背包</span>
                  <em>
                    {(hud.inventory || []).length}/{maxInventory}
                  </em>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`quick-btn ${hud.auto && autoAllowed ? 'active' : ''} ${autoAllowed ? '' : 'locked'}`}
                  disabled={!autoAllowed}
                  title={autoAllowed ? '自動戰鬥掛機刷素材 (T)' : autoBlockedTip}
                  onClick={toggleAutoSafe}
                >
                  <span>{autoAllowed ? 'AUTO 掛機刷素材 (T)' : '✋ 手動挑戰 · 不可自動'}</span>
                  <em>{autoAllowed ? (hud.auto ? 'ON' : 'OFF') : 'LOCK'}</em>
                </button>
                <button
                  type="button"
                  className="quick-btn return-accent"
                  onClick={handleReturnToHub}
                >
                  <span>撤回觀測據點</span>
                  <em>HUB</em>
                </button>
              </>
            )}
          </section>
        </aside>
      </section>

      {/* Footer Action Dock */}
      <footer className="footer">
        <div className="exp-wrap">
          <div className="exp-head">
            <b>Lv.{hud.level}</b>
            <span>{Math.round(expPct)}% EXP</span>
            {hud.skillPoints > 0 && (
              <button
                type="button"
                className="sp-pill"
                onClick={() => setActivePanel('技能')}
              >
                +{hud.skillPoints} 技能點
              </button>
            )}
          </div>
          <div className="exp-bar">
            <i style={{ width: `${expPct}%` }} />
          </div>
        </div>

        {isHub ? (
          <div className="hub-footer-cta-wrap">
            {nextGoal ? (
              <NextGoalBar goal={nextGoal} onOpen={() => setActivePanel('傳送門')} />
            ) : (
              <div className="next-goal-placeholder">前往星界傳送門出擊，掛機刷素材準備討伐戰</div>
            )}
          </div>
        ) : (
          <div className="auto-controls">
            <button
              type="button"
              className={`pill-toggle ${hud.auto && autoAllowed ? 'afk-on' : ''} ${autoAllowed ? '' : 'locked'}`}
              disabled={!autoAllowed}
              title={autoAllowed ? '自動戰鬥掛機刷素材 (T)' : autoBlockedTip}
              onClick={toggleAutoSafe}
            >
              {autoAllowed ? `AUTO (T) ${hud.auto ? 'ON' : 'OFF'}` : '✋ 手動'}
            </button>
          </div>
        )}

        <div className={`hotbar ${isHub ? 'hub-preview' : ''}`}>
          {!isHub && hud.waveState==='combat' && <DuelKeys engine={engine} hud={hud} sync={syncHud} />}
          {/* Dash Slot (Combat) */}
          {!isHub && (
            <button
              type="button"
              className={`skill-slot ${dashCd > 0 ? 'cooling' : ''} ${hud.canCancel ? 'cancel-ready' : ''}`}
              style={{ '--skill': EXTRA_SKILLS.dash.color }}
              onClick={() => {
                engine.dash()
                syncHud()
              }}
            >
              <span className="skill-key">{formatKeybindLabel((hud.settings?.keybinds || DEFAULT_KEYBINDS).dash)}</span>
              {hud.canCancel && <span className="skill-cancel-badge">取消</span>}
              <span className="skill-glyph">
                <SkillIcon skill={{ id: 'dash', icon: EXTRA_SKILLS.dash.icon }} />
              </span>
              <span className="skill-lv">閃現</span>
              {dashCd > 0 && <span className="skill-cd-overlay">{dashCd.toFixed(1)}</span>}
              <div className="skill-tooltip">
                <strong>{EXTRA_SKILLS.dash.name}</strong>
                <span>
                  {EXTRA_SKILLS.dash.type} · 冷卻 {EXTRA_SKILLS.dash.cd}s
                </span>
                <p>{EXTRA_SKILLS.dash.desc}</p>
              </div>
            </button>
          )}

          {/* 5 loadout slots (keys 1-5 <-> hud.loadout[0..4]; Preview in Hub -> opens 技能 modal) */}
          {getLoadout(hud).map((skillId, slotIndex) => {
            const key = String(slotIndex + 1)
            const skill = skillId ? SKILL_BY_ID[skillId] : null
            if (!skill) {
              return (
                <button
                  key={key}
                  type="button"
                  className="skill-slot empty-slot"
                  onClick={() => {
                    if (isHub) setActivePanel('技能')
                  }}
                >
                  <span className="skill-key">{formatKeybindLabel((hud.settings?.keybinds || DEFAULT_KEYBINDS)[`skill${key}`])}</span>
                  <span className="skill-glyph">＋</span>
                </button>
              )
            }
            const cd = isHub ? 0 : hud.cooldowns?.[key] || 0
            const st = getSkillState(hud, skillId)
            const lv = st.level
            const dual = getEquippedDualRuneDetails(hud, skillId)
            const hasDual = Boolean(dual.form || dual.effect)
            const runes = getSkillRunes(skillId)
            const activeRune = runes.find((r) => r.id === st.rune) || runes[0] || null
            const isCustomRune = !hasDual && Boolean(activeRune && activeRune.id !== 'default')
            const hasAnyRune = hasDual || isCustomRune
            const accentColor =
              dual.form?.def?.color || dual.effect?.def?.color || (isCustomRune ? activeRune.color : skill.color)
            const isChargeable =
              typeof hud.skills?.[skillId]?.chargeable === 'boolean'
                ? hud.skills[skillId].chargeable
                : skillId === 'rift_pierce' || skillId === 'meteor' || dual.form?.def?.id === 'heavy_strike'
            const activeCharge = !isHub && hud.charge?.key === key ? hud.charge : null
            const chargeRatio = activeCharge ? Math.max(0, Math.min(1, activeCharge.ratio || 0)) : 0
            const chargeFull = Boolean(activeCharge?.full)

            return (
              <button
                key={key}
                type="button"
                className={`skill-slot ${cd > 0 ? 'cooling' : ''} ${hasAnyRune ? 'rune-mod' : ''} ${
                  activeCharge ? 'charging' : ''
                } ${chargeFull ? 'charge-full' : ''}`}
                style={{
                  '--skill': accentColor,
                  '--rune-color': accentColor,
                }}
                onPointerDown={(event) => {
                  if (isHub) return
                  if (event.pointerType === 'mouse' && event.button !== 0) return
                  event.preventDefault()
                  if (typeof engine.beginSkillInput === 'function') {
                    engine.beginSkillInput(key)
                  } else {
                    engine.castSkill(key)
                  }
                  syncHud()
                }}
                onPointerUp={() => {
                  if (isHub) return
                  engine.releaseSkillInput?.(key)
                  syncHud()
                }}
                onPointerLeave={() => {
                  if (!isHub && hud.charge?.key === key) {
                    engine.cancelSkillCharge?.()
                    syncHud()
                  }
                }}
                onPointerCancel={() => {
                  if (!isHub && hud.charge?.key === key) {
                    engine.cancelSkillCharge?.()
                    syncHud()
                  }
                }}
                onClick={() => {
                  if (isHub) {
                    setActivePanel('技能')
                  }
                }}
              >
                <span className="skill-key">{formatKeybindLabel((hud.settings?.keybinds || DEFAULT_KEYBINDS)[`skill${key}`])}</span>
                {hasDual ? (
                  <span className="skill-rune-dots" aria-hidden="true">
                    {dual.form && (
                      <i
                        className="skill-rune-dot-item"
                        style={{ '--rune-color': dual.form.def.color }}
                        title={`形態符文：${dual.form.def.name}（${dual.form.rank}階）`}
                      />
                    )}
                    {dual.effect && (
                      <i
                        className="skill-rune-dot-item"
                        style={{ '--rune-color': dual.effect.def.color }}
                        title={`效果符文：${dual.effect.def.name}（${dual.effect.rank}階）`}
                      />
                    )}
                  </span>
                ) : (
                  isCustomRune && <span className="skill-rune-dot" title={`符文：${activeRune.name}`} />
                )}
                {isChargeable && (
                  <span className="skill-charge-badge" title="可長按蓄力">
                    蓄
                  </span>
                )}
                {activeCharge && (
                  <svg
                    className={`skill-charge-ring ${chargeFull ? 'full' : ''}`}
                    viewBox="0 0 54 54"
                    aria-hidden="true"
                  >
                    <circle className="skill-charge-track" cx="27" cy="27" r="23" />
                    <circle
                      className="skill-charge-progress"
                      cx="27"
                      cy="27"
                      r="23"
                      stroke={chargeFull ? '#ffe066' : activeCharge.color || accentColor}
                      strokeDasharray={144.51}
                      strokeDashoffset={144.51 * (1 - chargeRatio)}
                    />
                  </svg>
                )}
                <span className="skill-glyph">
                  <SkillIcon skill={skill} />
                </span>
                <span className="skill-lv">Lv.{lv}</span>
                {cd > 0 && <span className="skill-cd-overlay">{cd.toFixed(1)}</span>}
                <div className="skill-tooltip">
                  <strong>
                    {skill.name} (Lv.{lv})
                  </strong>
                  <span>
                    {SKILL_TYPE_LABELS[skill.type] || skill.type} · 冷卻 {effectiveCd(skill, hud).toFixed(1)}s
                    {skill.resonance ? ` · 共鳴 +${skill.resonance}` : ''}
                    {skill.targeting === 'mouse' ? ' · 滑鼠指定' : ''}
                    {isChargeable ? ' · 可長按蓄力' : ''}
                  </span>
                  <p>{skill.desc}</p>
                  {skill.statuses?.length > 0 && (
                    <div className="tooltip-status-row">
                      {skill.statuses.map((sid) => (
                        <StatusTag key={sid} id={sid} />
                      ))}
                    </div>
                  )}
                  {dual.form && (
                    <>
                      <div className="tooltip-rune-row" style={{ color: dual.form.def.color }}>
                        ◈ 形態：{dual.form.def.icon} {dual.form.def.name}（{dual.form.rank}階）
                      </div>
                      {dual.form.def.pro && <p className="tooltip-pro">✓ {dual.form.def.pro}</p>}
                      {dual.form.def.con && <p className="tooltip-con">✕ {dual.form.def.con}</p>}
                    </>
                  )}
                  {dual.effect && (
                    <>
                      <div className="tooltip-rune-row" style={{ color: dual.effect.def.color }}>
                        ◈ 效果：{dual.effect.def.icon} {dual.effect.def.name}（{dual.effect.rank}階）
                      </div>
                      {dual.effect.def.pro && <p className="tooltip-pro">✓ {dual.effect.def.pro}</p>}
                      {dual.effect.def.con && <p className="tooltip-con">✕ {dual.effect.def.con}</p>}
                    </>
                  )}
                  {isCustomRune && (
                    <div className="tooltip-rune-row" style={{ color: activeRune.color }}>
                      ◈ 符文：{activeRune.name}（{activeRune.tag}）
                    </div>
                  )}
                  {isCustomRune && activeRune.pro && <p className="tooltip-pro">✓ {activeRune.pro}</p>}
                  {isCustomRune && activeRune.con && <p className="tooltip-con">✕ {activeRune.con}</p>}
                  {isHub && <p className="tooltip-hub-hint">點擊開啟技能頁更換配置</p>}
                </div>
              </button>
            )
          })}

          {/* Resonance Ultimate Orb */}
          <button
            type="button"
            className={`ult-orb-btn ${!isHub && ultReady ? 'ready' : ''}`}
            style={{ '--ult-pct': isHub ? 100 : ultFill }}
            onClick={() => {
              if (isHub) {
                setActivePanel('技能')
              } else {
                engine.castUltimate()
                syncHud()
              }
            }}
          >
            <span className="ult-hotkey">{formatKeybindLabel((hud.settings?.keybinds || DEFAULT_KEYBINDS).ult)}</span>
            <div className="ult-orb-inner">
              <span>
                <SkillIcon skill={{ id: 'ult', icon: EXTRA_SKILLS.ult.icon }} />
              </span>
              <small>{isHub ? `Lv.${ultLevel}` : `${ultPct}%`}</small>
            </div>
            <div className="skill-tooltip">
              <strong>
                {EXTRA_SKILLS.ult.name} (Lv.{ultLevel})
              </strong>
              <span>終極共鳴技能 · 需 {ultCost}% 共鳴</span>
              <p>{EXTRA_SKILLS.ult.desc}</p>
            </div>
          </button>
        </div>
      </footer>

      {/* System Modal */}
      <SystemModal
        activePanel={activePanel}
        setActivePanel={setActivePanel}
        hud={hud}
        engine={engine}
        onSyncHud={syncHud}
      />

      {/* Controls Help Overlay */}
      {showHelp && (
        <div className="panel-overlay" onClick={() => setShowHelp(false)}>
          <section
            className="system-panel help-modal"
            role="dialog"
            aria-modal="true"
            aria-label="操作指南"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="system-panel-head">
              <div>
                <small>VOID CHRONICLE // GUIDE</small>
                <h2>{!isHub && !hud.auto ? '戰鬥暫停 · 按 Esc 繼續' : '遺跡戰線 攻略指南'}</h2>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="關閉操作指南"
                onClick={() => setShowHelp(false)}
              >
                ×
              </button>
            </header>
            <div className="system-panel-body">
              <div className="controls-ref-box" style={{ marginTop: 0 }}>
                <h4>核心操作熱鍵</h4>
                <div className="controls-grid">
                  <div>
                    <kbd>WASD</kbd>自由移動角色
                  </div>
                  <div>
                    <kbd>方向鍵</kbd>自由移動角色
                  </div>
                  <div>
                    <kbd>Space</kbd>虛空閃現 / 完美閃避
                  </div>
                  <div>
                    <kbd>1 - 5</kbd>施放配置的 5 個主動技能（可在技能頁更換）
                  </div>
                  <div>
                    <kbd>R</kbd>星穹審判 (100% 共鳴)
                  </div>
                  <div>
                    <kbd>T</kbd>切換自動戰鬥（僅限探索區）
                  </div>
                  <div>
                    <kbd>Tab</kbd>循環鎖定敵方目標
                  </div>
                  <div>
                    <kbd>Esc</kbd>暫停手動戰鬥或關閉視窗
                  </div>
                </div>
              </div>
              <div className="controls-ref-box">
                <StatusGlossary defaultOpen />
              </div>
              <div className="controls-ref-box">
                <h4>核心循環：掛機刷素材 × 親手討伐</h4>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: 'var(--text-muted)' }}>
                  1. <strong style={{ color: 'var(--emerald)' }}>探索區掛機</strong>：從「星界傳送門」進入探索區後按 T 開啟自動戰鬥，持續刷取該區專屬素材、星幣、經驗與套裝裝備。切到背景分頁或關閉遊戲也會累積收益（離線最多 12 小時），回來時領取。
                  <br />
                  2. <strong style={{ color: '#ff8ec7' }}>區域頭目討伐戰</strong>：用該區的常見＋稀有素材鍛造討伐印記，親手挑戰區域頭目（不能自動、倒下即失敗）。首次討伐解鎖下一個探索區並取得頭目戰利品。
                  <br />
                  3. <strong style={{ color: 'var(--gold-strong)' }}>素材用途</strong>：任意探索區稀有素材皆可用於定向打造全 8 大套裝；頭目戰利品用於神話鍛造與 +11 以上部位強化；商店可將 10 個常見素材兌換成 1 個稀有素材。
                  <br />
                  按住 {formatKeybindLabel(hud.settings.keybinds.strike)} 連擊，第三擊會橫掃四周。按 {formatKeybindLabel(hud.settings.keybinds.guard)} 格擋，在命中前 0.23 秒內擋下攻擊，再用連擊鍵反擊。
                  <br />4. <strong style={{ color: 'var(--cyan)' }}>手動挑戰模式</strong>：深淵高塔與限時試煉同樣必須親手操作，考驗閃避與流派爆發。
                </p>
              </div>
            </div>
            <footer className="system-panel-foot">
              <span>據點內點擊設施光柱亦可直接開啟對應系統</span>
              <button
                type="button"
                className="foot-close-btn"
                onClick={() => setShowHelp(false)}
              >
                了解 (ESC)
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* Offline / Background AFK Reward Popup */}
      {pendingOfflineReward && (
        <OfflineRewardModal
          reward={pendingOfflineReward}
          canResume={Boolean(hud.canResumeAfk) && isHub}
          onClaim={() => handleClaimOffline(false)}
          onClaimResume={() => handleClaimOffline(true)}
        />
      )}

      {/* First-Visit Title Screen (fresh saves only) */}
      {(showIntroOverlay || returning) && !tabBlocked && (
        <IntroTitleOverlay returning={returning} engine={engine}
          defaultName={hud.heroName || '星界行者'}
          onStart={(name) => {
            setReturning(false)
            if (!returning) engine.completeIntro?.(name)
            syncHud()
          }}
        />
      )}
    </main>
  )
}
