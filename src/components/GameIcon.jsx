import React from 'react'
import { GEAR_SETS, RARITIES } from '../game/constants.js'
import { itemIconName, mobIconName } from './itemArt.js'

// Eagerly bundle all CC BY 3.0 Game-icons.net SVGs at build time so icons render
// crisply at any DPI, inherit CSS `currentColor`, and work seamlessly on GitHub Pages.
const RAW_MODULES = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const ICONS = {}
for (const [path, raw] of Object.entries(RAW_MODULES)) {
  const match = path.match(/\/([^/]+)\.svg$/)
  if (match) {
    ICONS[match[1]] = raw
  }
}

const UI_PANEL_MAP = {
  傳送門: 'ui_portal',
  角色: 'ui_character',
  背包: 'ui_bag',
  素材: 'ui_materials',
  鍛造: 'ui_forge',
  商店: 'ui_shop',
  技能: 'ui_skills',
  懸賞: 'ui_bounty',
  研究: 'ui_research',
}

export function skillIconName(skillId) {
  return skillId ? `skill_${skillId}` : null
}

export function slotIconName(slotKey) {
  return slotKey ? `slot_${slotKey}` : null
}

export function setIconName(setId) {
  return setId ? `set_${setId}` : null
}

export function matIconName(matId) {
  return matId ? `mat_${matId}` : null
}

export function statusIconName(statusId) {
  return statusId ? `status_${statusId}` : null
}

export function uiPanelIconName(panelId) {
  return UI_PANEL_MAP[panelId] || null
}

/**
 * Renders a crisp vector Game-icons.net SVG tinted via CSS `currentColor`.
 * Falls back cleanly to the provided Unicode glyph if an icon key is not found.
 */
export function GameIcon({ name, fallback = '', className = '', style, title }) {
  const svg = name ? ICONS[name] : null
  if (!svg) {
    return fallback ? (
      <span className={`game-icon-fallback ${className}`.trim()} style={style} title={title} aria-hidden="true">
        {fallback}
      </span>
    ) : null
  }
  return (
    <span
      className={`game-icon ${className}`.trim()}
      style={style}
      title={title}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

export function SkillIcon({ skill, className = '' }) {
  if (!skill) return null
  return <GameIcon name={skillIconName(skill.id)} fallback={skill.icon} className={`gi-skill ${className}`.trim()} />
}

export function SlotIcon({ slotKey, fallback = '◆', className = '' }) {
  return <GameIcon name={slotIconName(slotKey)} fallback={fallback} className={`gi-slot ${className}`.trim()} />
}

export function SetIcon({ setId, fallback = '✦', className = '' }) {
  return <GameIcon name={setIconName(setId)} fallback={fallback} className={`gi-set ${className}`.trim()} />
}

export function MatIcon({ matId, fallback = '◆', className = '' }) {
  return <GameIcon name={matIconName(matId)} fallback={fallback} className={`gi-mat ${className}`.trim()} />
}

export function StatusIcon({ statusId, fallback = '◆', className = '' }) {
  return <GameIcon name={statusIconName(statusId)} fallback={fallback} className={`gi-status ${className}`.trim()} />
}

export function MenuPanelIcon({ panelId, fallback = '', className = '' }) {
  return <GameIcon name={uiPanelIconName(panelId)} fallback={fallback} className={`gi-menu ${className}`.trim()} />
}

/**
 * Framed equipment tile: base-item icon on a rarity backdrop, with a set-colour corner
 * gem and a moving sheen on legendary / mythic. size: 'sm' | 'md' | 'lg'.
 */
export function ItemIcon({ item, slotKey, size = 'md', className = '' }) {
  const rarity = item?.rarity && RARITIES[item.rarity] ? item.rarity : null
  const color = rarity ? RARITIES[rarity].color : '#8b86a8'
  const set = item?.setId ? GEAR_SETS[item.setId] : null
  const name = item ? itemIconName(item) : slotIconName(slotKey)
  return (
    <span
      className={`item-art item-art-${size} ${rarity ? `r-${rarity}` : 'r-empty'} ${className}`.trim()}
      style={{ '--rc': color, '--sc': set?.color || color }}
      aria-hidden="true"
    >
      <span className="item-art-ring" />
      <GameIcon name={name} fallback="◆" className="item-art-glyph" />
      {set && (
        <span className="item-art-set" title={set.name}>
          <GameIcon name={setIconName(set.id)} fallback={set.icon} />
        </span>
      )}
      {item?.tier > 1 && <span className="item-art-tier">T{item.tier}</span>}
    </span>
  )
}

export function MobIcon({ kind, fallback = '◆', className = '' }) {
  return <GameIcon name={mobIconName(kind)} fallback={fallback} className={`gi-mob ${className}`.trim()} />
}
