import React from 'react'
import * as C from '../game/constants.js'
import { StatusIcon } from './GameIcon.jsx'

// ============================================================================
// Status / reaction / boss affinity UI (skills v6 phase A).
// Reads STATUS_DEFS / REACTION_DEFS / BOSS_AFFINITIES from constants when they
// exist; local fallbacks keep the UI working (and the build passing) otherwise.
// ============================================================================

const STATUS_ORDER = ['mark', 'burn', 'shock', 'chill', 'break']

const FALLBACK_STATUS = {
  mark: { name: '印記', icon: '✦', color: '#ffd38a', maxStacks: 1, duration: 6, desc: '' },
  burn: { name: '灼燒', icon: '🔥', color: '#ff7a3d', maxStacks: 5, duration: 4, desc: '' },
  shock: { name: '感電', icon: '⚡', color: '#6ceeff', maxStacks: 3, duration: 5, desc: '' },
  chill: { name: '凍結', icon: '❄', color: '#8fd8ff', maxStacks: 5, duration: 4, desc: '' },
  break: { name: '破韌', icon: '⬡', color: '#ffb35c', maxStacks: 0, duration: 0, desc: '' },
}

const FREEZE_META = {
  id: 'freeze',
  name: '冰封',
  icon: '🧊',
  color: '#c8f1ff',
  duration: 1.5,
  desc: '被冰封的目標無法行動；對冰封目標的命中必定暴擊（處刑）。',
}

const FALLBACK_REACTION = {
  shatter: { name: '碎裂', color: '#9fe8ff', requires: ['chill', 'shock'], desc: '' },
  detonate: { name: '引爆', color: '#ff9a4d', requires: ['mark', 'burn'], desc: '' },
  overload: { name: '超載', color: '#ffe36c', requires: ['burn', 'shock'], desc: '' },
  melt: { name: '融解', color: '#ff7ab0', requires: ['chill', 'burn'], desc: '' },
}
const REACTION_ORDER = ['shatter', 'detonate', 'overload', 'melt']

/** Merged status definition: constants first, local fallback for gaps. */
export function getStatusMeta(id) {
  if (id === 'freeze') return FREEZE_META
  const fb = FALLBACK_STATUS[id] || { name: id || '狀態', icon: '◆', color: '#c4bddb', maxStacks: 0, duration: 0, desc: '' }
  const def = (C.STATUS_DEFS || {})[id] || {}
  return {
    id,
    name: def.name || fb.name,
    icon: def.icon || fb.icon,
    color: def.color || fb.color,
    desc: def.desc || fb.desc,
    maxStacks: def.maxStacks ?? fb.maxStacks,
    duration: def.duration ?? fb.duration,
  }
}

export function getReactionMeta(id) {
  const fb = FALLBACK_REACTION[id] || { name: id, color: '#c4bddb', requires: [], desc: '' }
  const def = (C.REACTION_DEFS || {})[id] || {}
  return {
    id,
    name: def.name || fb.name,
    color: def.color || fb.color,
    desc: def.desc || fb.desc,
    requires: Array.isArray(def.requires) && def.requires.length >= 2 ? def.requires : fb.requires,
  }
}

function num(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Build the list of active status entries on a mob (target or boss). */
export function collectStatusEntries(mob) {
  if (!mob) return []
  const out = []
  const push = (id, stacks, timer, extra = {}) => {
    const meta = extra.meta || getStatusMeta(id)
    out.push({
      id,
      meta,
      stacks,
      timer,
      pct: meta.duration > 0 ? Math.max(0, Math.min(100, (timer / meta.duration) * 100)) : 100,
      showStacks: (meta.maxStacks || 0) > 1 || stacks > 1,
    })
  }
  const mark = num(mob.markTimer)
  if (mark > 0) push('mark', 1, mark)
  const st = mob.statuses || {}
  ;['burn', 'shock', 'chill'].forEach((id) => {
    const s = st[id]
    if (!s) return
    const stacks = Math.max(0, Math.round(num(s.stacks)))
    const timer = num(s.timer)
    if (stacks > 0 && timer > 0) push(id, stacks, timer)
  })
  const frozen = num(mob.frozenTimer)
  if (frozen > 0) push('freeze', 1, frozen, { meta: FREEZE_META })
  return out
}

function fmtTime(t) {
  return t >= 10 ? `${Math.round(t)}s` : `${t.toFixed(1)}s`
}

/**
 * Status icons with stack count and draining ring. Tooltip on hover / focus
 * (tap focuses the chip on touch screens).
 * @param {{mob: object, align?: 'start'|'end'}} props
 */
export function StatusChips({ mob, align = 'start', className = '' }) {
  const entries = collectStatusEntries(mob)
  if (entries.length === 0) return null
  return (
    <div className={`status-chips align-${align} ${className}`} aria-label="目標狀態">
      {entries.map((e) => (
        <span
          key={e.id}
          className={`status-chip ${e.id === 'freeze' ? 'is-freeze' : ''}`}
          style={{ '--st-color': e.meta.color, '--st-pct': `${e.pct}%` }}
          tabIndex={0}
          role="img"
          aria-label={`${e.meta.name}${e.showStacks ? ` ${e.stacks} 層` : ''} 剩餘 ${fmtTime(e.timer)}`}
        >
          <span className="status-chip-ring" aria-hidden="true">
            <span className="status-chip-icon">
              <StatusIcon statusId={e.id} fallback={e.meta.icon} />
            </span>
          </span>
          {e.showStacks && <b className="status-chip-stacks">{e.stacks}</b>}
          <span className="status-tip" role="tooltip">
            <strong style={{ color: e.meta.color }}>
              <StatusIcon statusId={e.id} fallback={e.meta.icon} /> {e.meta.name}
              {e.showStacks ? ` ×${e.stacks}${e.meta.maxStacks > 1 ? `/${e.meta.maxStacks}` : ''}` : ''}
            </strong>
            <em>剩餘 {fmtTime(e.timer)}</em>
            {e.meta.desc && <span>{e.meta.desc}</span>}
          </span>
        </span>
      ))}
    </div>
  )
}

// ============================================================================
// Glossary: 5 statuses + 4 reactions
// ============================================================================

function statusFootnote(meta) {
  const bits = []
  if (meta.maxStacks > 1) bits.push(`最多 ${meta.maxStacks} 層`)
  else if (meta.maxStacks === 1) bits.push('不疊層')
  if (meta.duration > 0) bits.push(`${meta.duration} 秒`)
  return bits.join(' · ')
}

export function StatusTag({ id }) {
  const m = getStatusMeta(id)
  return (
    <span className="glossary-tag" style={{ '--st-color': m.color }}>
      <StatusIcon statusId={id} fallback={m.icon} /> {m.name}
    </span>
  )
}

/** Compact reference body (no wrapper chrome). */
export function StatusGlossaryBody() {
  const defs = C.STATUS_DEFS || {}
  const reactions = C.REACTION_DEFS || {}
  const statusIds = [...STATUS_ORDER.filter((id) => defs[id] || FALLBACK_STATUS[id]), ...Object.keys(defs).filter((id) => !STATUS_ORDER.includes(id))]
  const reactionIds = [
    ...REACTION_ORDER.filter((id) => reactions[id] || FALLBACK_REACTION[id]),
    ...Object.keys(reactions).filter((id) => !REACTION_ORDER.includes(id)),
  ]
  return (
    <div className="status-glossary">
      <div className="glossary-block">
        <h5>狀態</h5>
        <ul className="glossary-status-list">
          {statusIds.map((id) => {
            const m = getStatusMeta(id)
            return (
              <li key={id} style={{ '--st-color': m.color }}>
                <span className="glossary-ico">
                  <StatusIcon statusId={id} fallback={m.icon} />
                </span>
                <div>
                  <b>{m.name}</b>
                  {statusFootnote(m) && <em>{statusFootnote(m)}</em>}
                  {m.desc && <p>{m.desc}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="glossary-block">
        <h5>連鎖反應</h5>
        <p className="glossary-note">對已有 A 狀態的目標施加 B 狀態時觸發並消耗兩者；每個目標每種反應有短暫冷卻。</p>
        <ul className="glossary-reaction-list">
          {reactionIds.map((id) => {
            const r = getReactionMeta(id)
            const [a, b] = r.requires
            return (
              <li key={id} style={{ '--st-color': r.color }}>
                <div className="glossary-formula">
                  <StatusTag id={a} />
                  <i>+</i>
                  <StatusTag id={b} />
                  <i>→</i>
                  <b className="glossary-result">{r.name}</b>
                </div>
                {r.desc && <p>{r.desc}</p>}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

/** Collapsible 「狀態與反應」 reference. */
export function StatusGlossary({ defaultOpen = false, className = '' }) {
  return (
    <details className={`status-glossary-box ${className}`} open={defaultOpen}>
      <summary>
        <span>✦ 狀態與反應</span>
        <small>印記 · 灼燒 · 感電 · 凍結 · 破韌 + 4 種連鎖反應</small>
      </summary>
      <StatusGlossaryBody />
    </details>
  )
}

// ============================================================================
// Boss affinity chips
// ============================================================================

function normalizeAffinityList(list) {
  if (!list) return []
  const arr = Array.isArray(list)
    ? list
    : typeof list === 'object'
      ? Object.entries(list).map(([status, v]) => (typeof v === 'object' ? { status, ...v } : { status, label: String(v) }))
      : []
  return arr
    .map((entry) => {
      if (!entry) return null
      if (typeof entry === 'string') return { status: entry, label: getStatusMeta(entry).name, desc: '' }
      const status = entry.status || entry.id || ''
      return { status, label: entry.label || getStatusMeta(status).name, desc: entry.desc || '' }
    })
    .filter(Boolean)
}

/** Resolve affinity for a boss from zoneBossInfo first, constants second. */
export function getBossAffinity(bossInfo, boss, zone) {
  const raw =
    bossInfo?.affinity ||
    (C.BOSS_AFFINITIES || {})[boss?.id] ||
    (C.BOSS_AFFINITIES || {})[zone?.id] ||
    null
  if (!raw) return null
  const resist = normalizeAffinityList(raw.resist)
  const weak = normalizeAffinityList(raw.weak)
  if (resist.length === 0 && weak.length === 0) return null
  return { resist, weak }
}

function AffinityChip({ entry, kind }) {
  const m = getStatusMeta(entry.status)
  return (
    <span
      className={`affinity-chip ${kind}`}
      style={{ '--st-color': m.color }}
      tabIndex={0}
    >
      <span className="affinity-chip-ico">{m.icon}</span>
      <span className="affinity-chip-label">{entry.label}</span>
      {entry.desc && (
        <span className="status-tip" role="tooltip">
          <strong style={{ color: m.color }}>
            {m.icon} {entry.label}
          </strong>
          <span>{entry.desc}</span>
        </span>
      )}
    </span>
  )
}

/** 抗性 / 弱點 chips colored by status. */
export function BossAffinityChips({ affinity, className = '' }) {
  if (!affinity) return null
  const { resist = [], weak = [] } = affinity
  if (resist.length === 0 && weak.length === 0) return null
  return (
    <div className={`affinity-row ${className}`}>
      {resist.length > 0 && (
        <div className="affinity-group resist">
          <span className="affinity-kicker">🛡 抗性</span>
          {resist.map((e, i) => (
            <AffinityChip key={`r-${e.status}-${i}`} entry={e} kind="resist" />
          ))}
        </div>
      )}
      {weak.length > 0 && (
        <div className="affinity-group weak">
          <span className="affinity-kicker">⚔ 弱點</span>
          {weak.map((e, i) => (
            <AffinityChip key={`w-${e.status}-${i}`} entry={e} kind="weak" />
          ))}
        </div>
      )}
    </div>
  )
}
