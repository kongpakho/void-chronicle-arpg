import React from 'react'
import { GameIcon } from './GameIcon.jsx'

const SEAL_ICONS = {
  meteor_rain: 'skill_meteor', dash_master: 'skill_dash', crit_storm: 'skill_thunder_field',
  sword_aura: 'skill_slash', ult_overcharge: 'skill_ult', shatter_breaker: 'status_break',
  vital_aegis: 'skill_shield', cd_accel: 'set_chrono',
}

export function EclipseEntry({ best, onStart }) {
  return (
    <button className="eclipse-entry" onClick={onStart}>
      <small>ECLIPSE  /  90 S</small>
      <strong>星蝕突圍 <span>›</span></strong>
      <span>{best ? `最高紀錄  ${best} 分` : '免費挑戰  ·  三波決戰'}</span>
    </button>
  )
}

export function EclipseDraft({ hud, onPick }) {
  return (
    <div className="seal-draft" role="group" aria-label="選擇星印">
      <div>
        <small>WAVE  0{hud.wave}  /  03　 · 　計時暫停</small>
        <h3>選擇一枚星印</h3>
        <p>下一波回復 25% 生命，所有技能冷卻重置。星印持續至本次挑戰結束。</p>
        <section>
          {hud.pendingBlessings.map((seal, index) => (
            <button key={seal.id} autoFocus={index === 0} style={{ '--ink': seal.color }} onClick={() => onPick(seal.id)}>
              <GameIcon name={SEAL_ICONS[seal.id]} />
              <strong>{seal.name}</strong>
              <span>{seal.desc}</span>
            </button>
          ))}
        </section>
      </div>
    </div>
  )
}

export function EclipseScore({ result, best }) {
  return (
    <div className="eclipse-score">
      <small>{result.record ? '個人新紀錄' : `最佳紀錄  ${best}`}</small>
      <strong>{result.score} 分</strong>
      <span>用時 {result.elapsed} 秒　完美閃避 × {result.dodges}</span>
      <span>每剩 1 秒 +20 分　前 5 次完美閃避各 +100 分</span>
    </div>
  )
}
