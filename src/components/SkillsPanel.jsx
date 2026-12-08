import React, { useState } from 'react'
import { ECONOMY, EXTRA_SKILLS } from '../game/constants.js'
import { StatusGlossary, StatusTag } from './StatusUI.jsx'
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
              <small>{loneBlocked ? '🐺 孤狼：無法裝備召喚技能' : '裝備到'}</small>
              {SLOT_KEYS.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  className={`skill-equip-btn ${loadout[i] === skill.id ? 'on' : ''}`}
                  disabled={!canEdit || loneBlocked || loadout[i] === skill.id}
                  title={loadout[i] === skill.id ? `已在格 ${key}` : `裝備到格 ${key}`}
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

/**
 * 技能 panel: loadout (5 slots) + 16-skill library grouped by type + detail / runes.
 * Interaction: click a slot then a skill (or a skill then a slot) to equip.
 */
export default function SkillsPanel({ hud, engine, onSyncHud }) {
  const [selectedId, setSelectedId] = useState(null)
  // pending equip intent: { kind: 'slot', index } | { kind: 'skill', id } | null
  const [pending, setPending] = useState(null)

  const loadout = getLoadout(hud)
  const canEdit = hud?.canEditLoadout !== false
  const gold = hud?.gold ?? 0
  const cores = hud?.cores ?? 0

  const [equipNote, runEquip] = useActionNote(engine, onSyncHud)
  const loneWolf = hud?.coreTalent === LONE_WOLF_ID
  const isLoneBlocked = (skill) => loneWolf && skill.type === 'summon'

  const equip = (slotIndex, id) => {
    setPending(null)
    runEquip(() => engine?.equipSkill?.(slotIndex, id), '無法裝備技能')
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

  let hint = '點選配置格，再點選技能即可裝備（反之亦可）；已在其他格的技能會與該格互換。'
  if (!canEdit) hint = '戰鬥中無法更換技能'
  else if (pending?.kind === 'skill') hint = `已選取「${SKILL_BY_ID[pending.id]?.name || ''}」：點選上方配置格來裝備`
  else if (pending?.kind === 'slot') hint = `已選取配置格 ${pending.index + 1}：點選下方技能來裝備（或點另一格互換）`

  const groups = SKILL_TYPE_LIST.map((typeKey) => ({
    typeKey,
    label: SKILL_TYPE_LABELS[typeKey],
    skills: SKILL_LIST.filter((s) => s.type === typeKey),
  })).filter((g) => g.skills.length > 0)

  const ult = EXTRA_SKILLS?.ult

  return (
    <div className="skills-sheet-list skills-panel">
      <PresetBar hud={hud} engine={engine} onSyncHud={onSyncHud} />
      <div className="trainer-header-bar">
        <div className="trainer-resources">
          <span>
            可用技能點：<b className="gold">{hud?.skillPoints ?? 0} SP</b>
          </span>
          <span>
            🪙 <b className="gold">{gold.toLocaleString()}</b>
          </span>
          <span>
            ❖ <b className="core">{cores}</b>
          </span>
        </div>
        <button
          type="button"
          className="respec-btn"
          disabled={gold < RESPEC_COST}
          onClick={() => {
            engine?.respecSkills?.()
            onSyncHud?.()
          }}
        >
          🔄 重置技能點 (🪙 {RESPEC_COST.toLocaleString()} 星幣)
        </button>
      </div>

      {/* ---------------- Loadout ---------------- */}
      <section className={`loadout-bar ${canEdit ? '' : 'locked'}`} aria-label="技能配置">
        <div className="loadout-head">
          <b>技能配置</b>
          {!canEdit && <span className="loadout-lock-tag">戰鬥中無法更換技能</span>}
        </div>
        <div className="loadout-slots">
          {SLOT_KEYS.map((key, i) => {
            const id = loadout[i]
            const skill = id ? SKILL_BY_ID[id] : null
            const st = skill ? getSkillState(hud, id) : null
            const dual = skill ? getEquippedDualRuneDetails(hud, id) : { form: null, effect: null }
            const armed = pending?.kind === 'slot' && pending.index === i
            const slotRuneTitle = [
              dual.form ? `形態：${dual.form.def.name}(${dual.form.rank}階)` : null,
              dual.effect ? `效果：${dual.effect.def.name}(${dual.effect.rank}階)` : null,
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <button
                key={key}
                type="button"
                className={`loadout-slot ${armed ? 'armed' : ''} ${skill ? '' : 'empty'}`}
                style={{ '--skill': skill?.color || '#8d86b0' }}
                disabled={!canEdit && !skill}
                aria-pressed={armed}
                title={
                  skill
                    ? `${skill.name} Lv.${st?.level ?? 1}${slotRuneTitle ? ` · ${slotRuneTitle}` : ''}`
                    : '空格'
                }
                onClick={() => onSlotClick(i)}
              >
                <span className="loadout-key">{key}</span>
                {(dual.form || dual.effect) && (
                  <span className="loadout-rune-dots" aria-hidden="true">
                    {dual.form && <i className="loadout-rune-dot" style={{ '--rune-color': dual.form.def.color }} />}
                    {dual.effect && <i className="loadout-rune-dot" style={{ '--rune-color': dual.effect.def.color }} />}
                  </span>
                )}
                <span className="loadout-icon">{skill ? skill.icon : '＋'}</span>
                <span className="loadout-name">{skill ? skill.name : '空'}</span>
                {skill && <span className="loadout-lv">Lv.{st?.level ?? 1}</span>}
              </button>
            )
          })}
        </div>
        <p className={`loadout-hint ${canEdit ? '' : 'warn'}`}>{hint}</p>
        {equipNote && <p className="passive-note warn">{equipNote}</p>}
      </section>

      {/* ---------------- Passives + core talent ---------------- */}
      <PassivesSection hud={hud} engine={engine} onSyncHud={onSyncHud} />

      {/* ---------------- AFK AI strategy (Phase D) ---------------- */}
      <AiStrategySection hud={hud} engine={engine} onSyncHud={onSyncHud} />

      {/* ---------------- Library ---------------- */}
      <section className="skill-library" aria-label="技能庫">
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
                  const dual = st.unlocked ? getEquippedDualRuneDetails(hud, skill.id) : { form: null, effect: null }
                  return (
                    <div
                      key={skill.id}
                      className={`skill-lib-card ${st.unlocked ? '' : 'locked'} ${selected ? 'selected' : ''} ${
                        armed ? 'armed' : ''
                      } ${equipped ? 'equipped' : ''} ${loneBlocked ? 'lone-blocked' : ''}`}
                      style={{ '--skill': skill.color }}
                    >
                      <button
                        type="button"
                        className="skill-lib-main"
                        aria-expanded={selected}
                        onClick={() => onCardClick(skill, st)}
                      >
                        <span className="skill-lib-icon">{skill.icon}</span>
                        <span className="skill-lib-body">
                          <strong>
                            {skill.name}
                            {st.unlocked && <span className="lv-tag">Lv.{st.level}</span>}
                            {equipped && <span className="skill-slot-chip">格 {st.equippedSlot + 1}</span>}
                          </strong>
                          <span className="skill-lib-meta">
                            <span>{SKILL_TYPE_LABELS[skill.type] || skill.type}</span>
                            <span>冷卻 {effectiveCd(skill, hud).toFixed(1)}s</span>
                            <MouseTag skill={skill} />
                            <ChargeableTag chargeable={isSkillChargeable(hud, skill)} />
                          </span>
                          {(dual.form || dual.effect) && (
                            <span className="skill-card-runes" aria-label="已裝備符文">
                              {dual.form && (
                                <span
                                  className="skill-rune-mini"
                                  style={{ '--rune-color': dual.form.def.color }}
                                  title={`形態符文：${dual.form.def.name}（${dual.form.rank}階）`}
                                >
                                  <i className="skill-rune-mini-dot" />
                                  {dual.form.def.icon} {dual.form.def.name} {dual.form.rank}階
                                </span>
                              )}
                              {dual.effect && (
                                <span
                                  className="skill-rune-mini"
                                  style={{ '--rune-color': dual.effect.def.color }}
                                  title={`效果符文：${dual.effect.def.name}（${dual.effect.rank}階）`}
                                >
                                  <i className="skill-rune-mini-dot" />
                                  {dual.effect.def.icon} {dual.effect.def.name} {dual.effect.rank}階
                                </span>
                              )}
                            </span>
                          )}
                          <SkillStatusTags skill={skill} />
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

                      {selected && (
                        <SkillDetail
                          key={skill.id}
                          skill={skill}
                          st={st}
                          hud={hud}
                          engine={engine}
                          onSyncHud={onSyncHud}
                          loadout={loadout}
                          canEdit={canEdit}
                          loneBlocked={loneBlocked}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </section>

      <StatusGlossary />

      {/* Ultimate Skill Info Row */}
      {ult && (
        <div className="skill-upgrade-card ult-card">
          <div className="skill-upgrade-row">
            <div className="skill-upgrade-icon" style={{ color: ult.color, borderColor: `${ult.color}66` }}>
              {ult.icon}
            </div>
            <div className="skill-upgrade-info">
              <strong>
                <span className="skill-key-chip">R</span>
                {ult.name}
                <span className="lv-tag">終極共鳴 (R)</span>
                <span className="lv-tag" style={{ color: '#ffd870', borderColor: '#ffd87066' }}>
                  隨攻擊力與星核共振祝福成長
                </span>
              </strong>
              <p>{ult.desc}</p>
            </div>
            <span className="lv-tag">100% 共鳴啟動</span>
          </div>
        </div>
      )}
    </div>
  )
}
