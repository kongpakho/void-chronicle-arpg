import React, { useMemo } from 'react'
import { EQUIP_SLOTS, GEAR_SETS } from '../game/constants.js'
import { getGearLook, getHeroLook, heroLookLayers } from '../game/items.js'
import { ItemIcon } from './GameIcon.jsx'

const SPRITES = `${import.meta.env.BASE_URL || '/'}sprites/`

/**
 * The hero sprite with the gear-look overlay layers stacked on top (same layers the arena
 * draws). Pass `equipment` to show any loadout, e.g. a preview with one item swapped.
 */
export function HeroFigure({ equipment, className = '', alt = '' }) {
  const layers = heroLookLayers(getHeroLook(equipment))
  return (
    <span className={`hero-figure ${className}`.trim()}>
      <img src={`${SPRITES}hero.png`} alt={alt} draggable="false" />
      {layers.map((name) => (
        <img key={name} src={`${SPRITES}derived/${name}.webp`} alt="" draggable="false" />
      ))}
    </span>
  )
}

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
export default function HeroPaperdoll({ equipment = {}, slotEnhance = {}, onPickSlot, children }) {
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
        <HeroFigure equipment={equipment} className="doll-hero" />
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
