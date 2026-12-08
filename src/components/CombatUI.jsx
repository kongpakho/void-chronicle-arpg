import React from 'react'
import { RARITIES } from '../game/constants.js'
import { getMaterialDef } from './AfkUI.jsx'

const GOAL_KIND_META = {
  sigil: { icon: '⚔', tag: '討伐印記' },
  boss: { icon: '☠', tag: '頭目討伐' },
  zone: { icon: '🗺', tag: '下一區域' },
}

/**
 * Next-goal progress bar (hud.nextGoal).
 * Shape: { label, zoneId, kind: 'sigil'|'boss'|'zone', items: [{ id, have, need }], pct }
 */
export function NextGoalBar({ goal, compact = false, onOpen }) {
  if (!goal || !goal.label) return null
  const meta = GOAL_KIND_META[goal.kind] || GOAL_KIND_META.sigil
  const items = Array.isArray(goal.items) ? goal.items : []
  const rawPct = typeof goal.pct === 'number' ? goal.pct : null
  // pct may arrive as 0..1 or 0..100
  const pct = Math.max(0, Math.min(100, rawPct == null ? 0 : rawPct <= 1 ? rawPct * 100 : rawPct))
  const done = pct >= 100

  return (
    <button
      type="button"
      className={`next-goal-bar ${compact ? 'compact' : ''} ${done ? 'done' : ''}`}
      onClick={onOpen}
      title={done ? `${goal.label}：已可挑戰！` : `下一個目標：${goal.label}`}
    >
      <div className="next-goal-head">
        <span className="next-goal-kicker">
          {meta.icon} {done ? '可挑戰' : '下一目標'}
        </span>
        <b className="next-goal-label">{goal.label}</b>
        <em className="next-goal-pct">{Math.floor(pct)}%</em>
      </div>
      <div className="next-goal-track">
        <i style={{ width: `${pct}%` }} />
      </div>
      {!compact && items.length > 0 && (
        <div className="next-goal-items">
          {items.map((it) => {
            const def = it.id ? getMaterialDef(it.id) : null
            const have = Number(it.have) || 0
            const need = Number(it.need) || 0
            const ok = need > 0 && have >= need
            return (
              <span
                key={it.id || it.label}
                className={`next-goal-chip ${ok ? 'ok' : ''}`}
                style={{ '--mat-color': def?.color || '#9e95c4' }}
              >
                {def?.icon || '◆'} {def?.name || it.label || it.id}
                <b>
                  {have.toLocaleString()}/{need.toLocaleString()}
                </b>
              </span>
            )
          })}
        </div>
      )}
    </button>
  )
}

/** Side feed of recent loot pickups (hud.lootFeed). */
export function LootFeed({ feed }) {
  const list = Array.isArray(feed) ? feed.slice(-8) : []
  if (list.length === 0) return null
  return (
    <div className="loot-feed" aria-live="polite" aria-label="戰利品紀錄">
      {list.map((entry) => {
        const rarityColor = entry.rarity ? RARITIES[entry.rarity]?.color : null
        const color = entry.color || rarityColor || '#ffd670'
        return (
          <div
            key={entry.id}
            className={`loot-feed-item ${entry.rarity ? `rarity-${entry.rarity}` : ''}`}
            style={{ '--loot-color': color }}
          >
            <i />
            <span>{entry.text}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Narrow left rail used in combat when the full rail is collapsed. */
export function CollapsedLeftRail({ level, hpPct, shieldPct, hp, maxHp, claimable, onExpand }) {
  return (
    <aside className="left-rail collapsed" aria-label="角色狀態（精簡）">
      <button type="button" className="rail-expand-btn" onClick={onExpand} title="展開左側面板（懸賞 / 戰鬥紀錄）">
        <span aria-hidden="true">▸</span>
        {claimable > 0 && <em className="rail-expand-badge">{claimable}</em>}
      </button>
      <div className="rail-mini-avatar">
        <img src={`${import.meta.env.BASE_URL || '/'}sprites/hero.png`} alt="曙光劍士" />
        <small>Lv.{level}</small>
      </div>
      <div className="rail-mini-meters" title={`生命 ${Math.round(hp)} / ${Math.round(maxHp)}`}>
        <div className="rail-mini-meter hp">
          <i style={{ height: `${hpPct}%` }} />
        </div>
        <div className="rail-mini-meter shield">
          <i style={{ height: `${shieldPct}%` }} />
        </div>
      </div>
      <small className="rail-mini-hp">{Math.round(hpPct)}%</small>
    </aside>
  )
}
