import React from 'react'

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
