import React, { useState } from 'react'
import { SKILL_BY_ID, getLoadout } from './skillData.js'
import {
  CORE_BY_ID,
  CORE_LIST,
  HAS_PASSIVES,
  LONE_WOLF_ID,
  PASSIVE_BY_ID,
  PASSIVE_CATEGORY_LABELS,
  PASSIVE_CATEGORY_LIST,
  PASSIVE_LIST,
  formatCost,
  getCoreState,
  getPassiveSlots,
  getPassiveState,
  useActionNote,
} from './passiveData.js'

const CORE_UNLOCK_HINT = 'Lv.10 或擊敗第 2 區頭目後開放'

/** Names of equipped summon-type skills (they conflict with 孤狼). */
function equippedSummonNames(hud) {
  return getLoadout(hud)
    .map((id) => (id ? SKILL_BY_ID[id] : null))
    .filter((s) => s && s.type === 'summon')
    .map((s) => s.name)
}

function UnlockBlock({ state, cost, gold, sp, fallbackLabel, onUnlock }) {
  const afford = sp >= (cost?.sp || 0) && gold >= (cost?.gold || 0)
  if (state.canUnlock) {
    return (
      <button type="button" className="upgrade-btn passive-unlock-btn" disabled={!afford} onClick={onUnlock}>
        解鎖（{formatCost(cost)}）
      </button>
    )
  }
  return <span className="skill-lock-reason">🔒 {state.lockReason || fallbackLabel || '尚未解鎖'}</span>
}

/**
 * 被動 section: 3 passive slots + 1 core talent slot, the passive library
 * grouped by category and the core talent cards.
 * Interaction: click a slot then an item (or an item then a slot) to equip;
 * click an equipped item in the library (or the x on a slot) to unequip.
 */
export default function PassivesSection({ hud, engine, onSyncHud }) {
  // pending: { kind: 'slot', slot: 0..2 | 'core' } | { kind: 'passive', id } | { kind: 'core', id } | null
  const [pending, setPending] = useState(null)
  const [note, run] = useActionNote(engine, onSyncHud)

  if (!HAS_PASSIVES) return null

  const canEdit = hud.canEditLoadout !== false
  const sp = hud.skillPoints ?? 0
  const gold = hud.gold ?? 0
  const slots = getPassiveSlots(hud)
  const coreOpen = Boolean(hud.coreSlotOpen)
  const coreId = hud.coreTalent || null
  const core = coreId ? CORE_BY_ID[coreId] : null
  const loneWolf = coreId === LONE_WOLF_ID
  const summonNames = equippedSummonNames(hud)

  const equipPassiveTo = (slot, id) => {
    setPending(null)
    const st = getPassiveState(hud, id)
    const from = st.equippedSlot
    if (from === slot) return
    run(() => {
      // already in another slot: move it (the displaced passive goes to the vacated slot)
      if (from >= 0) {
        const displaced = slots[slot]
        engine.equipPassive?.(from, null)
        const ok = engine.equipPassive?.(slot, id)
        if (ok === false) {
          engine.equipPassive?.(from, id)
          return false
        }
        if (displaced) engine.equipPassive?.(from, displaced)
        return ok
      }
      return engine.equipPassive?.(slot, id)
    }, '無法裝備被動')
  }

  const unequipPassive = (slot) => {
    setPending(null)
    run(() => engine.equipPassive?.(slot, null))
  }

  const equipCore = (id) => {
    setPending(null)
    run(() => engine.equipCoreTalent?.(id), '無法裝備核心天賦')
  }

  const onSlotClick = (slot) => {
    if (!canEdit) return
    if (slot === 'core') {
      if (!coreOpen) return
      if (pending?.kind === 'core') return equipCore(pending.id)
      setPending(pending?.kind === 'slot' && pending.slot === 'core' ? null : { kind: 'slot', slot: 'core' })
      return
    }
    if (pending?.kind === 'passive') return equipPassiveTo(slot, pending.id)
    if (pending?.kind === 'slot' && pending.slot === slot) return setPending(null)
    setPending({ kind: 'slot', slot })
  }

  const onPassiveClick = (def, st) => {
    if (!st.unlocked) return
    if (st.equippedSlot >= 0 && pending?.kind !== 'slot') {
      if (canEdit) unequipPassive(st.equippedSlot)
      return
    }
    if (!canEdit) return
    if (pending?.kind === 'slot' && pending.slot !== 'core') return equipPassiveTo(pending.slot, def.id)
    setPending(pending?.kind === 'passive' && pending.id === def.id ? null : { kind: 'passive', id: def.id })
  }

  const onCoreClick = (def, st) => {
    if (!st.unlocked || !canEdit) return
    if (st.equipped) return equipCore(null)
    if (!coreOpen) return
    if (pending?.kind === 'slot' && pending.slot === 'core') return equipCore(def.id)
    setPending(pending?.kind === 'core' && pending.id === def.id ? null : { kind: 'core', id: def.id })
  }

  let hint = '點左邊的格子，再點右邊的被動就能裝上；點已裝備的被動可卸下。'
  if (!canEdit) hint = '戰鬥中無法更換被動'
  else if (pending?.kind === 'passive') hint = `已選取「${PASSIVE_BY_ID[pending.id]?.name || ''}」：點左邊的被動格把它裝上`
  else if (pending?.kind === 'core') hint = `已選取「${CORE_BY_ID[pending.id]?.name || ''}」：點左邊的核心格把它裝上`
  else if (pending?.kind === 'slot') {
    hint = pending.slot === 'core' ? '已選取核心格：點右邊的核心天賦來裝上' : `已選取被動 ${pending.slot + 1}：點右邊的被動來裝上`
  }

  const groups = PASSIVE_CATEGORY_LIST.map((key) => ({
    key,
    label: PASSIVE_CATEGORY_LABELS[key],
    list: PASSIVE_LIST.filter((p) => p.category === key),
  })).filter((g) => g.list.length > 0)

  const unlockedPassives = PASSIVE_LIST.filter((p) => getPassiveState(hud, p.id).unlocked)
  // nearest unlock for the empty state: anything unlockable now, else the lowest-level requirement
  const nextUnlock = (() => {
    if (unlockedPassives.length > 0) return null
    const ready = PASSIVE_LIST.find((p) => getPassiveState(hud, p.id).canUnlock)
    if (ready) return { def: ready, ready: true }
    const byLevel = PASSIVE_LIST.filter((p) => p.unlock?.kind === 'level').sort((a, b) => (a.unlock.value || 0) - (b.unlock.value || 0))
    const def = byLevel[0] || PASSIVE_LIST[0]
    return def ? { def, ready: false } : null
  })()

  const slotRow = (i) => {
    const id = slots[i]
    const def = id ? PASSIVE_BY_ID[id] : null
    const armed = pending?.kind === 'slot' && pending.slot === i
    return (
      <div key={i} className={`loadout-row passive-row ${armed ? 'armed' : ''} ${def ? '' : 'empty'}`}>
        <button
          type="button"
          className="loadout-row-main"
          disabled={!canEdit && !def}
          aria-pressed={armed}
          title={def ? `${def.name}：${def.desc}` : `被動 ${i + 1}`}
          onClick={() => onSlotClick(i)}
        >
          <span className="loadout-row-key">被動 {i + 1}</span>
          <span className="loadout-row-icon">{def ? def.icon : '＋'}</span>
          <span className="loadout-row-body">
            <strong>
              {def ? def.name : '空'}
              {def?.afkOnly && <span className="passive-afk-tag">僅掛機時生效</span>}
            </strong>
            <span className="loadout-row-meta">
              {def
                ? def.desc
                : unlockedPassives.length === 0
                  ? '還沒有解鎖任何被動'
                  : '點這格，再從右側選一個已解鎖的被動'}
            </span>
          </span>
        </button>
        {def && canEdit && (
          <button
            type="button"
            className="loadout-row-x"
            aria-label={`卸下 ${def.name}`}
            title="卸下"
            onClick={() => unequipPassive(i)}
          >
            ×
          </button>
        )}
      </div>
    )
  }

  const coreArmed = pending?.kind === 'slot' && pending.slot === 'core'

  return (
    <section className={`passive-section skills-split ${canEdit ? '' : 'locked'}`} aria-label="被動技能">
      {/* ---- left: slots ---- */}
      <div className={`loadout-col ${canEdit ? '' : 'locked'}`}>
        <div className="loadout-head">
          <b>被動與核心天賦</b>
          <small>3 個被動 + 1 個核心天賦</small>
          {!canEdit && <span className="loadout-lock-tag">戰鬥中無法更換被動</span>}
        </div>
        <div className="loadout-rows">
          {slots.map((_, i) => slotRow(i))}

          <div className={`loadout-row passive-row core ${coreArmed ? 'armed' : ''} ${core ? '' : 'empty'} ${coreOpen ? '' : 'closed'}`}>
            <button
              type="button"
              className="loadout-row-main"
              disabled={!coreOpen || (!canEdit && !core)}
              aria-pressed={coreArmed}
              title={coreOpen ? (core ? `${core.name}：${core.desc}` : '核心天賦') : hud?.coreSlotRule || CORE_UNLOCK_HINT}
              onClick={() => onSlotClick('core')}
            >
              <span className="loadout-row-key">核心</span>
              <span className="loadout-row-icon">{!coreOpen ? '🔒' : core ? core.icon : '＋'}</span>
              <span className="loadout-row-body">
                <strong>{!coreOpen ? '核心天賦（未開放）' : core ? core.name : '空'}</strong>
                <span className="loadout-row-meta">
                  {!coreOpen
                    ? `開放條件：${hud?.coreSlotRule || CORE_UNLOCK_HINT}`
                    : core
                      ? `${core.desc}　代價：${core.cost}`
                      : '點這格，再從右側選一個核心天賦（改變規則、附帶代價）'}
                </span>
              </span>
            </button>
            {core && canEdit && coreOpen && (
              <button
                type="button"
                className="loadout-row-x"
                aria-label={`卸下 ${core.name}`}
                title="卸下"
                onClick={() => equipCore(null)}
              >
                ×
              </button>
            )}
          </div>
        </div>

        {nextUnlock && (
          <p className="passive-empty-guide">
            {nextUnlock.ready
              ? `可以解鎖第一個被動了：「${nextUnlock.def.name}」（右側清單按「解鎖」）。`
              : `還沒有已解鎖的被動。最近的解鎖條件：${nextUnlock.def.unlock?.label || '見右側清單'}（${nextUnlock.def.name}）。`}
          </p>
        )}
        <p className={`loadout-hint ${canEdit ? '' : 'warn'}`}>{hint}</p>
        {loneWolf && (
          <p className="passive-note warn" role="status">
            🐺 孤狼生效中：無法裝備召喚類技能，技能庫中的召喚技能已停用。
          </p>
        )}
        {note && <p className="passive-note warn">{note}</p>}
      </div>

      {/* ---- right: library ---- */}
      <div className="library-col">
      <p className="library-col-title">
        {pending?.kind === 'slot'
          ? pending.slot === 'core'
            ? '選擇要裝備的核心天賦'
            : `選擇要放進被動 ${pending.slot + 1} 的被動`
          : '被動清單：點已解鎖的被動來裝備，點已裝備的可卸下'}
      </p>
      {/* ---- passive library ---- */}
      <div className="passive-library">
        {groups.map((group) => {
          const unlockedCount = group.list.filter((p) => getPassiveState(hud, p.id).unlocked).length
          return (
            <div key={group.key} className={`passive-group cat-${group.key}`}>
              <h4 className="skill-type-title">
                {group.label}
                <small>
                  {unlockedCount} / {group.list.length} 已解鎖
                </small>
              </h4>
              <div className="passive-grid">
                {group.list.map((def) => {
                  const st = getPassiveState(hud, def.id)
                  const equipped = st.equippedSlot >= 0
                  const armed = pending?.kind === 'passive' && pending.id === def.id
                  return (
                    <div
                      key={def.id}
                      className={`passive-card ${st.unlocked ? '' : 'locked'} ${equipped ? 'equipped' : ''} ${
                        armed ? 'armed' : ''
                      }`}
                    >
                      <button
                        type="button"
                        className="passive-card-main"
                        disabled={!st.unlocked}
                        title={equipped ? '點選卸下' : st.unlocked ? '點選以選取' : undefined}
                        onClick={() => onPassiveClick(def, st)}
                      >
                        <span className="passive-card-icon">{def.icon}</span>
                        <span className="passive-card-body">
                          <strong>
                            {def.name}
                            {equipped && <span className="skill-slot-chip">已裝備・被動 {st.equippedSlot + 1}</span>}
                            {def.afkOnly && <span className="passive-afk-tag">僅掛機時生效</span>}
                          </strong>
                          <span className="passive-card-desc">{def.desc}</span>
                        </span>
                      </button>
                      {!st.unlocked && (
                        <div className="skill-lib-lock">
                          <UnlockBlock
                            state={st}
                            cost={def.unlockCost}
                            gold={gold}
                            sp={sp}
                            fallbackLabel={def.unlock?.label}
                            onUnlock={() => run(() => engine.unlockPassive?.(def.id), '無法解鎖被動')}
                          />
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

      {/* ---- core talents ---- */}
      {CORE_LIST.length > 0 && (
        <div className="passive-group core-group">
          <h4 className="skill-type-title">
            核心天賦
            <small>改變規則、附帶代價 · 只能裝備 1 個</small>
          </h4>
          <div className="core-grid">
            {CORE_LIST.map((def) => {
              const st = getCoreState(hud, def.id)
              const armed = pending?.kind === 'core' && pending.id === def.id
              const isLone = def.id === LONE_WOLF_ID
              return (
                <div
                  key={def.id}
                  className={`core-card ${st.unlocked ? '' : 'locked'} ${st.equipped ? 'equipped' : ''} ${
                    armed ? 'armed' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="core-card-main"
                    disabled={!st.unlocked || (!st.equipped && !coreOpen)}
                    title={st.equipped ? '點選卸下' : undefined}
                    onClick={() => onCoreClick(def, st)}
                  >
                    <span className="core-card-icon">{def.icon}</span>
                    <span className="core-card-body">
                      <strong>
                        {def.name}
                        {st.equipped && <span className="skill-slot-chip">使用中</span>}
                      </strong>
                      <span className="core-effect">{def.desc}</span>
                      <span className="core-cost">
                        <i>代價</i>
                        {def.cost}
                      </span>
                      {isLone && !st.equipped && summonNames.length > 0 && (
                        <span className="core-conflict">
                          ⚠ 需先卸下召喚類技能（{summonNames.join('、')}）才能裝備
                        </span>
                      )}
                    </span>
                  </button>
                  {!st.unlocked && (
                    <div className="skill-lib-lock">
                      <UnlockBlock
                        state={st}
                        cost={def.unlockCost}
                        gold={gold}
                        sp={sp}
                        fallbackLabel={def.unlock?.label}
                        onUnlock={() => run(() => engine.unlockCoreTalent?.(def.id), '無法解鎖核心天賦')}
                      />
                    </div>
                  )}
                  {st.unlocked && !coreOpen && !st.equipped && (
                    <div className="skill-lib-lock">
                      <span className="skill-lock-reason">🔒 {CORE_UNLOCK_HINT}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      </div>
    </section>
  )
}
