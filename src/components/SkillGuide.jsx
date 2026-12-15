import React, { useState } from 'react'
import { REACTION_DEFS, STATUS_DEFS } from '../game/constants.js'
import { SkillIcon } from './GameIcon.jsx'
import { SKILL_BY_ID, SKILL_LIST, getLoadout, getSkillState } from './skillData.js'

// Skill page guide (主動技能 tab): plain-language rules, what to do next with skill points, and
// which status combos (reactions) the equipped skills can trigger — with the missing piece named.
const MAX_LEVEL = 10

function nextUpgrade(hud, loadout) {
  const ids = loadout.filter((id) => id && getSkillState(hud, id)?.unlocked && (getSkillState(hud, id)?.level ?? 1) < MAX_LEVEL)
  if (ids.length === 0) return null
  const lv = (id) => getSkillState(hud, id)?.level ?? 1
  const below5 = ids.filter((id) => lv(id) < 5)
  const pool = below5.length ? below5 : ids
  return pool.reduce((best, id) => (lv(id) < lv(best) ? id : best), pool[0])
}

function upgradeText(level) {
  return level === 4 ? '效果 +8%、冷卻 -10%（Lv.5 門檻）' : `效果 +8%（Lv.${level + 1} 合計 +${level * 8}%）`
}

export default function SkillGuide({ hud, engine, onSyncHud, onPickSkill }) {
  const [glossary, setGlossary] = useState(false)
  const loadout = getLoadout(hud)
  const sp = hud?.skillPoints ?? 0

  // ---- next steps
  const steps = []
  const unlockable = SKILL_LIST.filter((s) => {
    const st = getSkillState(hud, s.id)
    return !st.unlocked && st.canUnlock
  })
  for (const s of unlockable.slice(0, 2)) {
    steps.push({
      key: `unlock-${s.id}`,
      skill: s,
      title: `解鎖「${s.name}」`,
      detail: `${s.unlockCost?.sp || 0} 技能點${s.unlockCost?.gold ? ` · ${s.unlockCost.gold.toLocaleString()} 星幣` : ''}${s.statuses?.length ? ` · 帶「${s.statuses.map((x) => STATUS_DEFS[x]?.name || x).join('、')}」` : ''}`,
      action: '解鎖',
      run: () => engine?.unlockSkill?.(s.id),
    })
  }
  const up = sp > 0 ? nextUpgrade(hud, loadout) : null
  if (up) {
    const s = SKILL_BY_ID[up]
    const lv = getSkillState(hud, up)?.level ?? 1
    steps.push({
      key: `up-${up}`,
      skill: s,
      title: `升級「${s.name}」Lv.${lv} → ${lv + 1}`,
      detail: upgradeText(lv),
      action: '升級',
      run: () => engine?.upgradeSkill?.(up),
    })
  }

  // ---- combos from the equipped skills
  const have = new Map() // status -> [skill names]
  for (const id of loadout) {
    const s = id ? SKILL_BY_ID[id] : null
    for (const st of s?.statuses || []) {
      if (!have.has(st)) have.set(st, [])
      have.get(st).push(s.name)
    }
  }
  const reactions = Object.values(REACTION_DEFS).map((r) => {
    const missing = r.requires.filter((st) => !have.has(st))
    // an unlocked, unequipped skill that brings the missing status
    const fix =
      missing.length === 1
        ? SKILL_LIST.find((s) => s.statuses?.includes(missing[0]) && getSkillState(hud, s.id)?.unlocked && !loadout.includes(s.id)) ||
          SKILL_LIST.find((s) => s.statuses?.includes(missing[0]))
        : null
    return { r, missing, fix }
  })
  const active = reactions.filter((x) => x.missing.length === 0)
  const close = reactions.filter((x) => x.missing.length === 1)

  const statusName = (id) => STATUS_DEFS[id]?.name || id

  return (
    <div className="skill-guide">
      <div className="skill-guide-top">
        <div className="skill-guide-sp">
          <b>{sp}</b>
          <small>技能點</small>
        </div>
        <p className="skill-guide-rule">
          每升 1 級：技能效果 <b>+8%</b>（傷害、治療、護盾都算），升到 <b>Lv.5</b> 冷卻再 <b>-10%</b>。技能點來自升級與第 15 波里程碑；隨時可花星幣重置。
        </p>
        <button
          type="button"
          className="skill-guide-auto"
          disabled={sp <= 0 || !up}
          title="把技能點平均加到已裝備的技能上：先把每個技能升到 Lv.5，再補最低的"
          onClick={() => {
            engine?.autoSpendSkillPoints?.()
            onSyncHud?.()
          }}
        >
          ✦ 一鍵分配技能點
        </button>
        <button type="button" className={`skill-guide-help ${glossary ? 'on' : ''}`} onClick={() => setGlossary((v) => !v)}>
          {glossary ? '收起名詞說明' : '？名詞說明'}
        </button>
      </div>

      {steps.length > 0 && (
        <div className="skill-guide-steps">
          <small className="skill-guide-label">下一步建議</small>
          {steps.map((st) => (
            <div key={st.key} className="skill-guide-step" style={{ '--skill': st.skill?.color }}>
              <button type="button" className="skill-guide-step-icon" onClick={() => onPickSkill?.(st.skill.id)} title="看技能詳情">
                <SkillIcon skill={st.skill} />
              </button>
              <div>
                <b>{st.title}</b>
                <small>{st.detail}</small>
              </div>
              <button
                type="button"
                onClick={() => {
                  st.run()
                  onSyncHud?.()
                }}
              >
                {st.action}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="skill-guide-combos">
        <small className="skill-guide-label">目前配置的連攜（兩種狀態同時在敵人身上就會觸發額外效果）</small>
        <div className="skill-guide-combo-row">
          {active.map(({ r }) => (
            <span key={r.id} className="combo-chip on" style={{ '--c': r.color }} title={r.desc}>
              ✔ {r.name}
              <small>
                {statusName(r.requires[0])}＋{statusName(r.requires[1])}
              </small>
            </span>
          ))}
          {close.map(({ r, missing, fix }) => (
            <span key={r.id} className="combo-chip near" style={{ '--c': r.color }} title={r.desc}>
              {r.name}
              <small>
                缺「{statusName(missing[0])}」{fix ? `：換上 ${fix.name}${getSkillState(hud, fix.id)?.unlocked ? '' : '（未解鎖）'}` : ''}
              </small>
            </span>
          ))}
          {active.length === 0 && close.length === 0 && (
            <span className="combo-none">目前的技能不會互相觸發。試著搭配帶「灼燒」「感電」「凍結」「印記」的技能。</span>
          )}
        </div>
      </div>

      {glossary && (
        <div className="skill-guide-glossary">
          <div>
            <small className="skill-guide-label">狀態</small>
            {Object.values(STATUS_DEFS).map((d) => (
              <p key={d.id}>
                <b style={{ color: d.color }}>
                  {d.icon} {d.name}
                </b>
                {d.desc}
              </p>
            ))}
          </div>
          <div>
            <small className="skill-guide-label">連攜反應</small>
            {Object.values(REACTION_DEFS).map((d) => (
              <p key={d.id}>
                <b style={{ color: d.color }}>
                  {d.name}（{statusName(d.requires[0])}＋{statusName(d.requires[1])}）
                </b>
                {d.desc}
              </p>
            ))}
            <p>
              <b style={{ color: '#ffd670' }}>技能類型</b>
              斬擊＝近身單體、法術＝範圍傷害、防禦＝護盾／反擊、召喚＝自動攻擊的分身、輔助＝治療與增益。
            </p>
            <p>
              <b style={{ color: '#c47dff' }}>符文（形態／效果）</b>
              每個技能有 2 個符文槽：「形態」改變技能怎麼放（例如改成旋轉斬），「效果」附加額外效果（例如施加印記）。符文從高塔每 5 層、試煉、區域頭目取得。
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
