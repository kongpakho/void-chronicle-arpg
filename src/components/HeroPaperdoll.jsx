import React, { useMemo } from 'react'
import { EQUIP_SLOTS, GEAR_SETS } from '../game/constants.js'
import { getGearLook } from '../game/items.js'
import { ItemIcon } from './GameIcon.jsx'

const LEFT = ['weapon', 'helm', 'armor']
const RIGHT = ['bracer', 'ring', 'core']

function SlotTile({ slotKey, item, enhance, onPick }) {
  const slot = EQUIP_SLOTS.find((s) => s.key === slotKey)
  return (
    <button
      type="button"
      className={`doll-slot ${item ? 'filled' : 'empty'}`}
      title={item ? `${slot?.label}：${item.name}${enhance > 0 ? `（部位 +${enhance}）` : ''}` : `${slot?.label}：未裝備`}
      onClick={() => onPick?.(slotKey)}
    >
      <ItemIcon item={item} slotKey={slotKey} size="sm" />
      {enhance > 0 && <span className="doll-slot-enh">+{enhance}</span>}
    </button>
  )
}

/** Character page portrait: hero art with the equipped gear around it and a gear-tinted aura. */
export default function HeroPaperdoll({ equipment = {}, slotEnhance = {}, heroSrc, onPickSlot, children }) {
  const look = useMemo(() => getGearLook(equipment), [equipment])
  const set = look.setId ? GEAR_SETS[look.setId] : null
  return (
    <div
      className={`paperdoll ${look.rank >= 5 ? 'mythic' : look.rank >= 4 ? 'legendary' : ''}`}
      style={{ '--doll': look.color }}
    >
      <div className="doll-col">
        {LEFT.map((k) => (
          <SlotTile key={k} slotKey={k} item={equipment[k]} enhance={slotEnhance?.[k] || 0} onPick={onPickSlot} />
        ))}
      </div>
      <div className="doll-stage">
        <span className="doll-aura" />
        <span className="doll-ring" />
        <span className="doll-ring inner" />
        <img src={heroSrc} alt="" className="doll-hero" />
        <span className="doll-floor" />
        {set && (
          <span className="doll-set-tag" style={{ color: set.color }}>
            {set.short || set.name} ×{look.setCount}
          </span>
        )}
      </div>
      <div className="doll-col">
        {RIGHT.map((k) => (
          <SlotTile key={k} slotKey={k} item={equipment[k]} enhance={slotEnhance?.[k] || 0} onPick={onPickSlot} />
        ))}
      </div>
      <div className="doll-caption">{children}</div>
    </div>
  )
}
