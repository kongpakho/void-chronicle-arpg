import { useCallback, useEffect, useRef, useState } from 'react'
import * as C from '../game/constants.js'

// ============================================================================
// Passive / core talent / preset helpers (skills v6 phase B wave 2).
// Everything degrades gracefully when the engine constants or HUD fields are
// not available yet.
// ============================================================================

export const PASSIVE_CATEGORY_LABELS = {
  status: '狀態',
  combat: '戰技',
  survival: '生存',
  summon: '召喚',
  afk: '掛機',
}
export const PASSIVE_CATEGORY_LIST = Object.keys(PASSIVE_CATEGORY_LABELS)

export const PASSIVE_LIST = Array.isArray(C.PASSIVE_LIBRARY) ? C.PASSIVE_LIBRARY : []
export const PASSIVE_BY_ID = Object.fromEntries(PASSIVE_LIST.map((p) => [p.id, p]))
export const CORE_LIST = Array.isArray(C.CORE_TALENTS) ? C.CORE_TALENTS : []
export const CORE_BY_ID = Object.fromEntries(CORE_LIST.map((p) => [p.id, p]))

export const HAS_PASSIVES = PASSIVE_LIST.length > 0 || CORE_LIST.length > 0

export const LONE_WOLF_ID = 'lone_wolf'
export const MAX_PRESETS = 3

export const AUTO_APPLY_LABELS = { explore: '探索時自動', combat: '討伐時自動' }

/** The 3 equipped passive ids. */
export function getPassiveSlots(hud) {
  const raw = Array.isArray(hud?.passives) ? hud.passives : []
  return Array.from({ length: 3 }, (_, i) => raw[i] || null)
}

export function getPassiveState(hud, id) {
  const given = hud?.passiveState?.[id]
  const slots = getPassiveSlots(hud)
  const slot = slots.indexOf(id)
  return {
    unlocked: Boolean(given?.unlocked),
    canUnlock: Boolean(given?.canUnlock),
    lockReason: given?.lockReason || null,
    equippedSlot: given?.equippedSlot ?? (slot >= 0 ? slot : -1),
  }
}

export function getCoreState(hud, id) {
  const given = hud?.coreState?.[id]
  return {
    unlocked: Boolean(given?.unlocked),
    canUnlock: Boolean(given?.canUnlock),
    lockReason: given?.lockReason || null,
    equipped: given?.equipped ?? hud?.coreTalent === id,
  }
}

export function getPresets(hud) {
  return Array.isArray(hud?.presets) ? hud.presets : []
}

export function formatCost(cost) {
  const c = cost || { sp: 0, gold: 0 }
  return `技能點 ${c.sp || 0} · 星幣 ${(c.gold || 0).toLocaleString()}`
}

/** Newest engine notification text (the engine reports refusals through `_notify`). */
export function latestNotice(engine) {
  const n = engine?.notifications?.[0]
  return n?.text || null
}

/**
 * Runs an engine action, syncs the HUD and, when the engine refused (returned
 * `false`), keeps the engine's own notice text around so the panel can show it
 * inline. `note` clears itself after a few seconds.
 */
export function useActionNote(engine, onSyncHud) {
  const [note, setNote] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = useCallback(
    (fn, fallbackMsg = '操作未能完成') => {
      let result
      try {
        result = fn()
      } catch (err) {
        console.warn(err)
        result = false
      }
      onSyncHud?.()
      clearTimeout(timer.current)
      if (result === false) {
        setNote(latestNotice(engine) || fallbackMsg)
        timer.current = setTimeout(() => setNote(null), 5000)
      } else {
        setNote(null)
      }
      return result
    },
    [engine, onSyncHud],
  )
  return [note, run]
}
