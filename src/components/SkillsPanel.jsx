import React, { useEffect, useRef, useState } from 'react'
import { ECONOMY, EXTRA_SKILLS } from '../game/constants.js'
import { StatusGlossary, StatusTag } from './StatusUI.jsx'
import { SkillIcon } from './GameIcon.jsx'
import SkillGuide from './SkillGuide.jsx'
import PresetBar from './PresetBar.jsx'
import PassivesSection from './PassivesSection.jsx'
import AiStrategySection from './AiStrategySection.jsx'
import { LONE_WOLF_ID, useActionNote } from './passiveData.js'
import {
  EFFECT_RUNES,
  FORM_RUNES_BY_TYPE,
  RUNE_MAX_RANK,
  RUNE_RANK_MULT,
  SKILL_BY_ID,
  SKILL_LIST,
  SKILL_TYPE_LABELS,
  SKILL_TYPE_LIST,
  effectiveCd,
  getDualRuneRank,
  getEquippedDualRuneDetails,
  getLoadout,
  getSkillState,
} from './skillData.js'

const RESPEC_COST = ECONOMY?.respecGold ?? 2000

const SLOT_KEYS = ['1', '2', '3', '4', '5']
const MAX_SKILL_LEVEL = 10

function UnlockLabel({ skill }) {
  const cost = skill.unlockCost || { sp: 0, gold: 0 }
  return `解鎖（技能點 ${cost.sp || 0} · 星幣 ${(cost.gold || 0).toLocaleString()}）`
}

function SkillStatusTags({ skill }) {
  if (!skill.statuses?.length) return null
  return (
    <span className="skill-status-tags" aria-label="施加狀態">
      {skill.statuses.map((id) => (
        <StatusTag key={id} id={id} />
      ))}
    </span>
  )
}

function MouseTag({ skill }) {
  if (skill.targeting !== 'mouse') return null
  return (
    <span className="skill-mouse-tag" title="施放位置由滑鼠指標決定（自動戰鬥時瞄準最密集的敵群）">
      滑鼠指定
    </span>
  )
}

function isSkillChargeable(hud, skill) {
  if (!skill) return false
  const live = hud?.skills?.[skill.id]?.chargeable
  if (typeof live === 'boolean') return live
  if (skill.id === 'rift_pierce' || skill.id === 'meteor') return true
  const dual = getEquippedDualRuneDetails(hud, skill.id)
  return dual.form?.def?.id === 'heavy_strike'
}

function ChargeableTag({ chargeable }) {
  if (!chargeable) return null
  return (
    <span className="skill-charge-tag" title="長按技能鍵或熱鍵按鈕可蓄力強化（最長 1 秒）">
      可蓄力
    </span>
  )
}

function formatRankStars(rank) {
  const n = Math.max(0, Math.min(RUNE_MAX_RANK, rank || 0))
  return '★'.repeat(n) + '☆'.repeat(RUNE_MAX_RANK - n)
}

function formatRankBadge(rank) {
  if (rank < 1) return '🔒 未解鎖'
  if (rank === 1) return '1階'
  const bonusPct = Math.round(((RUNE_RANK_MULT[rank - 1] ?? 1) - 1) * 100)
  return `${rank}階 +${bonusPct}%`
}

function DualRuneSection({ skill, hud, engine, onSyncHud, canEdit }) {
  const [activeSlot, setActiveSlot] = useState('form')
  const [runeNote, runRune] = useActionNote(engine, onSyncHud)

  const dual = getEquippedDualRuneDetails(hud, skill.id)
  const formRunes = FORM_RUNES_BY_TYPE[skill.type] || []
  const effectRunes = EFFECT_RUNES || []

  const slotDefs = [
    { key: 'form', label: '形態槽', emptyHint: '選擇形態符文', info: dual.form },
    { key: 'effect', label: '效果槽', emptyHint: '選擇效果符文', info: dual.effect },
  ]

  const handleEquipRune = (slot, runeId) => {
    if (!canEdit) return
    runRune(() => engine?.equipSkillRune?.(skill.id, slot, runeId), runeId ? '無法裝備符文' : '無法卸下符文')
  }

  const drawerRunes = activeSlot === 'form' ? formRunes : activeSlot === 'effect' ? effectRunes : []
  const equippedId = activeSlot === 'form' ? dual.form?.def?.id : activeSlot === 'effect' ? dual.effect?.def?.id : null
  const typeLabel = SKILL_TYPE_LABELS[skill.type] || skill.type

  return (
    <div className="dual-rune-section">
      <div className="dual-rune-head">
        <b>雙符文槽</b>
        {!canEdit && <span className="loadout-lock-tag">戰鬥中無法更換符文</span>}
      </div>

      <div className="dual-rune-slots-strip" role="group" aria-label={`${skill.name}雙符文槽`}>
        {slotDefs.map(({ key, label, emptyHint, info }) => {
          const isOpen = activeSlot === key
          const rune = info?.def || null
          const rank = info?.rank || 0
          return (
            <div
              key={key}
              className={`dual-rune-slot-wrap ${rune ? 'filled' : ''} ${isOpen ? 'open' : ''}`}
              style={{ '--rune-color': rune?.color || skill.color }}
            >
              <button
                type="button"
                className={`dual-rune-slot-btn ${rune ? 'filled' : 'empty'} ${isOpen ? 'open' : ''}`}
                aria-expanded={isOpen}
                title={rune ? `${label}：${rune.name}（${rank}階）` : `${label}：${emptyHint}`}
                onClick={() => setActiveSlot((cur) => (cur === key ? null : key))}
              >
                <span className="dual-rune-slot-top">
                  <span className="dual-rune-slot-label">{label}</span>
                  <span className="dual-rune-slot-chevron">{isOpen ? '▾' : '▸'}</span>
                </span>
                {rune ? (
                  <span className="dual-rune-slot-main">
                    <span className="dual-rune-slot-icon">{rune.icon}</span>
                    <span className="dual-rune-slot-name">{rune.name}</span>
                    <span className="dual-rune-slot-rank" title={`${rank}階`}>
                      {formatRankStars(rank)} {rank}階
                    </span>
                  </span>
                ) : (
                  <span className="dual-rune-slot-empty">空</span>
                )}
              </button>
              {rune && canEdit && (
                <button
                  type="button"
                  className="dual-rune-slot-x"
                  aria-label={`卸下${label}：${rune.name}`}
                  title={`卸下${rune.name}`}
                  onClick={() => handleEquipRune(key, null)}
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
      </div>

      <small className="dual-rune-global-note">
        符文全域解鎖，可同時裝備於多個技能；重複獲得可升階（最高 {RUNE_MAX_RANK} 階，強化效果提升、代價不變）。
      </small>

      {runeNote && <p className="passive-note warn">{runeNote}</p>}

      {activeSlot && (
        <div className="dual-rune-drawer">
          <div className="dual-rune-drawer-head">
            <span>
              {activeSlot === 'form'
                ? `形態符文（${typeLabel}類專屬 · ${formRunes.length} 種）`
                : `效果符文（全技能通用 · ${effectRunes.length} 種）`}
            </span>
          </div>
          <div className="rune-cards-grid skill-detail-runes" role="group" aria-label={`${skill.name}${activeSlot === 'form' ? '形態' : '效果'}符文選擇`}>
            {drawerRunes.map((rune) => {
              const rank = getDualRuneRank(hud, rune.id)
              const isUnlocked = rank >= 1
              const isEquipped = equippedId === rune.id
              return (
                <div
                  key={rune.id}
                  className={`rune-tradeoff-card ${isEquipped ? 'active' : ''} ${!isUnlocked ? 'locked' : ''}`}
                  style={{ '--rune-color': rune.color }}
                >
                  <div className="rune-card-head">
                    <b className="rune-card-title">
                      <span className="rune-card-icon">{rune.icon}</span>
                      <span>{rune.name}</span>
                    </b>
                    <div className="rune-card-badges">
                      <small className="rune-tag-pill">{rune.tag}</small>
                      <span className={`rune-rank-badge ${isUnlocked ? `rank-${Math.min(rank, RUNE_MAX_RANK)}` : 'locked'}`}>
                        {isUnlocked ? `${formatRankStars(rank)} ${formatRankBadge(rank)}` : '🔒 未解鎖'}
                      </span>
                    </div>
                  </div>
                  <div className="rune-pro-line">
                    <span>✓ 優點</span>
                    <p>{rune.pro}</p>
                  </div>
                  <div className="rune-con-line">
                    <span>✕ 代價</span>
                    <p>{rune.con}</p>
                  </div>
                  {!isUnlocked && rune.sourceLabel && (
                    <div className="rune-source-hint">📍 掉落來源：{rune.sourceLabel}</div>
                  )}
                  {!isUnlocked ? (
                    <button type="button" className="rune-action-btn locked" disabled>
                      🔒 未解鎖
                    </button>
                  ) : isEquipped ? (
                    <button
                      type="button"
                      className="rune-action-btn equipped"
                      disabled={!canEdit}
                      title={canEdit ? `卸下 ${rune.name}` : '戰鬥中無法更換符文'}
                      onClick={() => handleEquipRune(activeSlot, null)}
                    >
                      ✓ 已裝備（卸下）
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rune-action-btn"
                      disabled={!canEdit}
                      title={canEdit ? `裝備 ${rune.name}` : '戰鬥中無法更換符文'}
                      onClick={() => handleEquipRune(activeSlot, rune.id)}
                    >
                      裝備符文
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/** Detail block shown inside the selected library card. */
function SkillDetail({ skill, st, hud, engine, onSyncHud, loadout, canEdit, loneBlocked }) {
  const sp = hud?.skillPoints ?? 0
  const level = st.level
  const maxed = level >= MAX_SKILL_LEVEL

  return (
    <div className="skill-detail">
      <p className="skill-detail-desc">{skill.desc}</p>
      <div className="skill-detail-facts">
        <span>冷卻 {effectiveCd(skill, hud).toFixed(1)}s</span>
        {Number.isFinite(skill.range) && skill.range > 0 && <span>射程 {skill.range}</span>}
        {Number.isFinite(skill.mult) && skill.mult > 0 && <span>倍率 {skill.mult}x</span>}
        <span>{SKILL_TYPE_LABELS[skill.type] || skill.type}</span>
        <MouseTag skill={skill} />
        <ChargeableTag chargeable={isSkillChargeable(hud, skill)} />
        <SkillStatusTags skill={skill} />
      </div>

      {!st.unlocked ? (
        <div className="skill-detail-lock">
          <b>🔒 尚未解鎖</b>
          <span>{st.lockReason || skill.unlock?.label || '條件未達成'}</span>
          <button
            type="button"
            className="upgrade-btn"
            disabled={!st.canUnlock}
            onClick={() => {
              engine?.unlockSkill?.(skill.id)
              onSyncHud?.()
            }}
          >
            <UnlockLabel skill={skill} />
          </button>
        </div>
      ) : (
        <>
          <div className="skill-detail-actions">
            <button
              type="button"
              className="upgrade-btn"
              disabled={sp <= 0 || maxed}
              onClick={() => {
                engine?.upgradeSkill?.(skill.id)
                onSyncHud?.()
              }}
            >
              {maxed ? '已滿級' : `升級技能 Lv.${level} → ${level + 1}（-1 技能點）`}
            </button>
            <div className="skill-equip-row" role="group" aria-label="裝備到配置格">
              <small>{loneBlocked ? "🐺 孤狼：無法裝備召喚技能" : "裝備到按鍵"}</small>
              {SLOT_KEYS.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  className={`skill-equip-btn ${loadout[i] === skill.id ? 'on' : ''}`}
                  disabled={!canEdit || loneBlocked || loadout[i] === skill.id}
                  title={loadout[i] === skill.id ? `已在 ${key} 鍵` : `裝備到 ${key} 鍵`}
                  onClick={() => {
                    engine?.equipSkill?.(i, skill.id)
                    onSyncHud?.()
                  }}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
          <small className="skill-detail-note">
            Lv.5 冷卻 -10%；Lv.10 解鎖專屬強化。每級傷害 / 效果 +8%。
          </small>

          <DualRuneSection skill={skill} hud={hud} engine={engine} onSyncHud={onSyncHud} canEdit={canEdit} />
        </>
      )}
    </div>
  )
}


/** One row of the active loadout (left column): everything about the equipped skill at a glance. */
function LoadoutRow({ slotKey, index, skillId, hud, armed, selected, canEdit, sp, onClick, onUpgrade }) {
  const skill = skillId ? SKILL_BY_ID[skillId] : null
  if (!skill) {
    return (
      <button
        type="button"
        className={`loadout-row empty ${armed ? 'armed' : ''}`}
        disabled={!canEdit}
        aria-pressed={armed}
        onClick={() => onClick(index)}
      >
        <span className="loadout-row-key">{slotKey}</span>
        <span className="loadout-row-icon">＋</span>
        <span className="loadout-row-body">
          <strong>空格</strong>
          <span className="loadout-row-meta">點這格，再從右側選一個技能放進來</span>
        </span>
      </button>
    )
  }
  const st = getSkillState(hud, skillId)
  const level = st?.level ?? 1
  const dual = getEquippedDualRuneDetails(hud, skillId)
  const canUpgrade = sp > 0 && level < MAX_SKILL_LEVEL
  return (
    <div
      className={`loadout-row ${armed ? 'armed' : ''} ${selected ? 'selected' : ''}`}
      style={{ '--skill': skill.color }}
    >
      <button
        type="button"
        className="loadout-row-main"
        aria-pressed={armed}
        title={canEdit ? `點選後從右側換成其他技能（${slotKey} 鍵）` : '戰鬥中無法更換技能'}
        onClick={() => onClick(index)}
      >
        <span className="loadout-row-key">{slotKey}</span>
        <span className="loadout-row-icon">
          <SkillIcon skill={skill} />
        </span>
        <span className="loadout-row-body">
          <strong>
            {skill.name}
            <span className="lv-tag">Lv.{level}</span>
          </strong>
          <span className="loadout-row-meta">
            <span>{SKILL_TYPE_LABELS[skill.type] || skill.type}</span>
            <span>冷卻 {effectiveCd(skill, hud).toFixed(1)}s</span>
            <MouseTag skill={skill} />
            <ChargeableTag chargeable={isSkillChargeable(hud, skill)} />
            <SkillStatusTags skill={skill} />
          </span>
          {!dual.form && !dual.effect && !Object.values(hud?.unlockedDualRunes || {}).some((r) => r > 0) ? (
            <span className="loadout-row-runes">
              <span title="每個技能有「形態」和「效果」2 個符文槽。符文從高塔每 5 層、試煉與區域頭目取得。">符文：尚未取得</span>
            </span>
          ) : (
          <span className="loadout-row-runes">
            <span className={dual.form ? 'on' : ''} style={dual.form ? { '--rune-color': dual.form.def.color } : undefined}>
              形態：{dual.form ? `${dual.form.def.icon} ${dual.form.def.name} ${dual.form.rank}階` : '未裝備'}
            </span>
            <span className={dual.effect ? 'on' : ''} style={dual.effect ? { '--rune-color': dual.effect.def.color } : undefined}>
              效果：{dual.effect ? `${dual.effect.def.icon} ${dual.effect.def.name} ${dual.effect.rank}階` : '未裝備'}
            </span>
          </span>
          )}
        </span>
      </button>
      {canUpgrade && (
        <button
          type="button"
          className="loadout-row-upgrade"
          title={`升級 ${skill.name}：Lv.${level} → ${level + 1}（-1 技能點）\n效果 +8%${level === 4 ? '，並且冷卻 -10%' : ''}`}
          onClick={() => onUpgrade(skillId)}
        >
          升級
          <small>
            Lv.{level}→{level + 1}
          </small>
          <em>{level === 4 ? '+8%・冷卻-10%' : '效果 +8%'}</em>
        </button>
      )}
    </div>
  )
}

const SKILL_TABS = [
  { id: 'active', label: '主動技能' },
  { id: 'passive', label: '被動與天賦' },
  { id: 'ai', label: '掛機 AI' },
]

/**
 * 技能 panel: shared preset bar + SP header, then 3 tabs.
 * 主動技能: loadout rows (left, sticky) + skill library with the selected skill's detail (right).
 * Interaction: click a slot then a skill (or a skill then a slot) to equip.
 */
export default function SkillsPanel({ hud, engine, onSyncHud }) {
  const [tab, setTab] = useState('active')
  const [selectedId, setSelectedId] = useState(null)
  // pending equip intent: { kind: 'slot', index } | { kind: 'skill', id } | null
  const [pending, setPending] = useState(null)
  const detailRef = useRef(null)

  // the detail card sits at the top of the right column: bring it into view when a skill is picked
  useEffect(() => {
    if (selectedId) detailRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  const loadout = getLoadout(hud)
  const canEdit = hud?.canEditLoadout !== false
  const gold = hud?.gold ?? 0
  const cores = hud?.cores ?? 0
  const sp = hud?.skillPoints ?? 0

  const [equipNote, runEquip] = useActionNote(engine, onSyncHud)
  const loneWolf = hud?.coreTalent === LONE_WOLF_ID
  const isLoneBlocked = (skill) => loneWolf && skill.type === 'summon'

  const equip = (slotIndex, id) => {
    setPending(null)
    runEquip(() => engine?.equipSkill?.(slotIndex, id), '無法裝備技能')
  }

  const upgrade = (id) => {
    engine?.upgradeSkill?.(id)
    onSyncHud?.()
  }

  const onSlotClick = (i) => {
    if (!canEdit) {
      const id = loadout[i]
      if (id) setSelectedId(id)
      return
    }
    if (pending?.kind === 'skill') {
      equip(i, pending.id)
      return
    }
    if (pending?.kind === 'slot') {
      if (pending.index === i) {
        setPending(null)
        return
      }
      // slot -> slot : equipping a skill that sits in another slot swaps them
      const from = loadout[pending.index]
      if (from) equip(i, from)
      else setPending(null)
      return
    }
    setPending({ kind: 'slot', index: i })
    if (loadout[i]) setSelectedId(loadout[i])
  }

  const onCardClick = (skill, st) => {
    const blocked = isLoneBlocked(skill)
    if (canEdit && st.unlocked && !blocked && pending?.kind === 'slot') {
      equip(pending.index, skill.id)
      setSelectedId(skill.id)
      return
    }
    if (selectedId === skill.id) {
      setSelectedId(null)
      setPending(null)
      return
    }
    setSelectedId(skill.id)
    setPending(canEdit && st.unlocked && !blocked ? { kind: 'skill', id: skill.id } : null)
  }

  let hint = '點左邊的格子，再點右邊的技能就能換上；也可以先點技能再點格子。'
  if (!canEdit) hint = '戰鬥中無法更換技能'
  else if (pending?.kind === 'skill') hint = `已選取「${SKILL_BY_ID[pending.id]?.name || ''}」：點左邊的格子把它放進去`
  else if (pending?.kind === 'slot') hint = `已選取 ${pending.index + 1} 鍵：點右邊的技能換上（點另一格可互換）`

  const groups = SKILL_TYPE_LIST.map((typeKey) => ({
    typeKey,
    label: SKILL_TYPE_LABELS[typeKey],
    skills: SKILL_LIST.filter((s) => s.type === typeKey),
  })).filter((g) => g.skills.length > 0)

  const ult = EXTRA_SKILLS?.ult
  const selectedSkill = selectedId ? SKILL_BY_ID[selectedId] : null
  const selectedState = selectedSkill ? getSkillState(hud, selectedSkill.id) : null
  const passivesOn = (hud?.passives || []).filter(Boolean).length
  const upgradable = sp > 0 && loadout.some((id) => id && (getSkillState(hud, id)?.level ?? 1) < MAX_SKILL_LEVEL)

  return (
    <div className="skills-sheet-list skills-panel">
      {/* presets are an advanced feature: folded by default, the summary names the active one */}
      <details className="preset-fold">
        <summary>
          <span>⚙ 配置預設</span>
          <small>
            目前：{(hud?.presets || []).find((p) => p.id === hud?.activePresetId)?.name || '預設'} · 每組記住技能、符文、被動與掛機 AI，可依地點自動切換（點開管理）
          </small>
        </summary>
        <PresetBar hud={hud} engine={engine} onSyncHud={onSyncHud} />
      </details>

      <div className="skills-tabbar">
        <div className="skills-tabs" role="tablist" aria-label="技能頁分頁">
          {SKILL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`skills-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'active' && upgradable && <span className="skills-tab-dot" title="有技能點可以升級技能" />}
              {t.id === 'passive' && <small>{passivesOn}/3</small>}
            </button>
          ))}
        </div>
        <div className="trainer-resources">
          <span title="升級技能、解鎖技能與被動會用到">
            技能點 <b className="gold">{sp} SP</b>
          </span>
          <span>
            🪙 <b className="gold">{gold.toLocaleString()}</b>
          </span>
          <span>
            ❖ <b className="core">{cores}</b>
          </span>
          <button
            type="button"
            className="respec-btn"
            disabled={gold < RESPEC_COST}
            title="退回所有已花費的技能點"
            onClick={() => {
              engine?.respecSkills?.()
              onSyncHud?.()
            }}
          >
            🔄 重置技能點（{RESPEC_COST.toLocaleString()} 星幣）
          </button>
        </div>
      </div>

      {tab === 'passive' && <PassivesSection hud={hud} engine={engine} onSyncHud={onSyncHud} />}

      {tab === 'ai' && <AiStrategySection hud={hud} engine={engine} onSyncHud={onSyncHud} />}

      {tab === 'active' && <SkillGuide hud={hud} engine={engine} onSyncHud={onSyncHud} onPickSkill={(id) => setSelectedId(id)} />}

      {tab === 'active' && (
        <div className="skills-split">
          {/* ---------------- Left: loadout ---------------- */}
          <section className={`loadout-col ${canEdit ? '' : 'locked'}`} aria-label="技能配置">
            <div className="loadout-head">
              <b>技能配置（1～5 鍵）</b>
              {!canEdit && <span className="loadout-lock-tag">戰鬥中無法更換技能</span>}
            </div>
            <div className="loadout-rows">
              {SLOT_KEYS.map((key, i) => (
                <LoadoutRow
                  key={key}
                  slotKey={key}
                  index={i}
                  skillId={loadout[i]}
                  hud={hud}
                  armed={pending?.kind === 'slot' && pending.index === i}
                  selected={Boolean(loadout[i]) && selectedId === loadout[i]}
                  canEdit={canEdit}
                  sp={sp}
                  onClick={onSlotClick}
                  onUpgrade={upgrade}
                />
              ))}
            </div>
            <p className={`loadout-hint ${canEdit ? '' : 'warn'}`}>{hint}</p>
            {equipNote && <p className="passive-note warn">{equipNote}</p>}

            {ult && (
              <div className="loadout-ult-row" style={{ '--skill': ult.color }}>
                <span className="loadout-row-key">R</span>
                <span className="loadout-row-icon">{ult.icon}</span>
                <span className="loadout-row-body">
                  <strong>
                    {ult.name}
                    <span className="lv-tag">終極技・共鳴 100% 時可用</span>
                  </strong>
                  <span className="loadout-row-meta">{ult.desc}</span>
                </span>
              </div>
            )}
          </section>

          {/* ---------------- Right: detail + library ---------------- */}
          <section className="library-col" aria-label="技能庫">
            {selectedSkill && selectedState && (
              <div ref={detailRef} className="skill-detail-card" style={{ '--skill': selectedSkill.color }}>
                <div className="skill-detail-card-head">
                  <span className="skill-lib-icon">
                    <SkillIcon skill={selectedSkill} />
                  </span>
                  <strong>
                    {selectedSkill.name}
                    {selectedState.unlocked && <span className="lv-tag">Lv.{selectedState.level}</span>}
                    {selectedState.equippedSlot != null && selectedState.equippedSlot >= 0 && (
                      <span className="skill-slot-chip">已裝備・{selectedState.equippedSlot + 1} 鍵</span>
                    )}
                  </strong>
                  <button
                    type="button"
                    className="skill-detail-close"
                    aria-label="關閉技能詳情"
                    onClick={() => {
                      setSelectedId(null)
                      setPending(null)
                    }}
                  >
                    ×
                  </button>
                </div>
                <SkillDetail
                  key={selectedSkill.id}
                  skill={selectedSkill}
                  st={selectedState}
                  hud={hud}
                  engine={engine}
                  onSyncHud={onSyncHud}
                  loadout={loadout}
                  canEdit={canEdit}
                  loneBlocked={isLoneBlocked(selectedSkill)}
                />
              </div>
            )}

            <div className="skill-library">
              <p className="library-col-title">
                {pending?.kind === 'slot'
                  ? `選擇要放進 ${pending.index + 1} 鍵的技能`
                  : '技能庫：點技能看詳情、升級與符文'}
              </p>
              {groups.map((group) => {
                const unlockedCount = group.skills.filter((s) => getSkillState(hud, s.id).unlocked).length
                return (
                  <div key={group.typeKey} className={`skill-type-group type-${group.typeKey}`}>
                    <h4 className="skill-type-title">
                      {group.label}
                      <small>
                        {unlockedCount} / {group.skills.length} 已解鎖
                      </small>
                    </h4>
                    <div className="skill-lib-grid">
                      {group.skills.map((skill) => {
                        const st = getSkillState(hud, skill.id)
                        const selected = selectedId === skill.id
                        const armed = pending?.kind === 'skill' && pending.id === skill.id
                        const equipped = st.equippedSlot != null && st.equippedSlot >= 0
                        const loneBlocked = isLoneBlocked(skill)
                        return (
                          <div
                            key={skill.id}
                            className={`skill-lib-card compact ${st.unlocked ? '' : 'locked'} ${selected ? 'picked' : ''} ${
                              armed ? 'armed' : ''
                            } ${equipped ? 'equipped' : ''} ${loneBlocked ? 'lone-blocked' : ''}`}
                            style={{ '--skill': skill.color }}
                          >
                            <button
                              type="button"
                              className="skill-lib-main"
                              aria-pressed={selected}
                              onClick={() => onCardClick(skill, st)}
                            >
                              <span className="skill-lib-icon">
                                <SkillIcon skill={skill} />
                              </span>
                              <span className="skill-lib-body">
                                <strong>
                                  {skill.name}
                                  {st.unlocked && <span className="lv-tag">Lv.{st.level}</span>}
                                  {equipped && <span className="skill-slot-chip">已裝備・{st.equippedSlot + 1} 鍵</span>}
                                </strong>
                                <span className="skill-lib-meta">
                                  <span>冷卻 {effectiveCd(skill, hud).toFixed(1)}s</span>
                                  <ChargeableTag chargeable={isSkillChargeable(hud, skill)} />
                                  <SkillStatusTags skill={skill} />
                                </span>
                                {loneBlocked && <span className="lone-blocked-hint">🐺 孤狼生效中：無法裝備召喚技能</span>}
                              </span>
                            </button>

                            {!st.unlocked && (
                              <div className="skill-lib-lock">
                                {st.canUnlock ? (
                                  <button
                                    type="button"
                                    className="upgrade-btn skill-unlock-btn"
                                    onClick={() => {
                                      engine?.unlockSkill?.(skill.id)
                                      onSyncHud?.()
                                    }}
                                  >
                                    <UnlockLabel skill={skill} />
                                  </button>
                                ) : (
                                  <span className="skill-lock-reason">🔒 {st.lockReason || skill.unlock?.label || '尚未解鎖'}</span>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            <StatusGlossary />
          </section>
        </div>
      )}
    </div>
  )
}
