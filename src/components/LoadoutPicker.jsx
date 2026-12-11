import React, { useMemo } from 'react'
import { GEAR_SETS } from '../game/constants.js'
import { SetIcon } from './GameIcon.jsx'

// One-click set builds: a button per set (best 4-piece build of it, topped up with loose pieces
// or a 2-piece of another set) plus "loose" (best stats, sets ignored). From engine.getSetLoadouts().
export default function LoadoutPicker({ engine, hud, onSync, compact = false }) {
  const key = `${hud.stats?.cp}|${(hud.inventory || []).map((i) => i.id).join(',').length}|${Object.values(hud.equipment || {})
    .map((i) => i?.id || '')
    .join(',')}`
  const data = useMemo(
    () => (typeof engine?.getSetLoadouts === 'function' ? engine.getSetLoadouts() : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, key]
  )
  if (!data || data.options.length === 0) return null
  const options = [...data.options].sort((a, b) => (a.kind === 'loose' ? -1 : b.kind === 'loose' ? 1 : b.cp - a.cp))

  return (
    <div className={`loadout-picker ${compact ? 'compact' : ''}`}>
      <small className="loadout-picker-title">一鍵套裝搭配（依整體戰力，含套裝效果）</small>
      <div className="loadout-picker-row">
        {options.map((o) => {
          const set = o.setId ? GEAR_SETS[o.setId] : null
          const worn = o.swaps === 0
          return (
            <button
              key={o.id}
              type="button"
              className={`loadout-btn ${o.best ? 'best' : ''} ${worn ? 'worn' : ''} ${o.kind}`}
              style={{ '--lc': set?.color || '#c9c2ee' }}
              disabled={worn}
              title={`${o.kind === 'loose' ? '散裝：每個部位挑屬性最高的裝備，不管套裝' : `${set?.name}：${o.label}`}\n戰力 ${o.cp.toLocaleString()}（${o.delta >= 0 ? '+' : ''}${o.delta.toLocaleString()}），換 ${o.swaps} 件`}
              onClick={() => {
                engine.equipLoadout?.(o.items, o.kind === 'loose' ? '散裝' : o.label)
                onSync?.()
              }}
            >
              <span className="loadout-btn-icon">{set ? <SetIcon setId={set.id} fallback={set.icon} /> : '◇'}</span>
              <span className="loadout-btn-text">
                <b>{o.kind === 'loose' ? '散裝' : set?.short}</b>
                {!compact && <small>{o.kind === 'loose' ? '最高屬性' : o.label}</small>}
              </span>
              <span className={`loadout-btn-cp ${o.delta < 0 ? 'neg' : ''}`}>
                {worn ? '已穿著' : `${o.delta >= 0 ? '+' : ''}${o.delta.toLocaleString()}`}
              </span>
              {o.best && <i className="loadout-best">最高</i>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
