import React, { useMemo } from 'react'
import { SlotIcon } from './GameIcon.jsx'
import LoadoutPicker from './LoadoutPicker.jsx'

// CP system v2 panel (character page): where CP comes from, and what to do next for more.
// Data from engine.getCpReport(); every advice row has a one-click action.
export default function CpAnalysis({ engine, hud, onSync, onGoForge }) {
  const cpKey = `${hud.stats?.cp}|${(hud.inventory || []).length}|${Math.floor((hud.gold || 0) / 500)}|${Math.floor((hud.crystals || 0) / 50)}`
  const report = useMemo(
    () => (typeof engine?.getCpReport === 'function' ? engine.getCpReport() : null),
    // recompute when CP, bag size or affordability bracket changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, cpKey]
  )
  if (!report) return null
  const total = Math.max(1, report.parts.reduce((a, p) => a + p.value, 0))

  const act = (a) => {
    if (a.type === 'equip') engine.equipItem?.(a.itemId)
    else if (a.type === 'enhance') engine.enhanceSlot?.(a.slot)
    else if (a.type === 'set') onGoForge?.('craft')
    onSync?.()
  }

  return (
    <div className="cp-analysis">
      <div className="cp-analysis-head">
        <h4>⚡ 戰力分析</h4>
        <b>{report.cp.toLocaleString()}</b>
        {report.upgradeCount > 0 && (
          <button
            type="button"
            className="cp-auto-btn"
            onClick={() => {
              engine.autoEquipBest?.()
              onSync?.()
            }}
          >
            ✦ 一鍵換上最佳裝備（{report.upgradeCount}）
          </button>
        )}
      </div>

      <LoadoutPicker engine={engine} hud={hud} onSync={onSync} />

      <div className="cp-bar" role="img" aria-label="戰力來源比例">
        {report.parts.map((p) => (
          <span
            key={p.id}
            style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
            title={`${p.label} ${p.value.toLocaleString()}（${Math.round((p.value / total) * 100)}%）`}
          />
        ))}
      </div>
      <div className="cp-legend">
        {report.parts.map((p) => (
          <span key={p.id}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.value.toLocaleString()}</b>
          </span>
        ))}
      </div>

      <div className="cp-advice">
        <small className="cp-advice-title">提升建議（依戰力增幅排序）</small>
        {report.advice.length === 0 && <div className="cp-advice-empty">目前沒有立即可做的提升，去探索區刷新裝備與素材吧！</div>}
        {report.advice.map((a) => (
          <div key={a.id} className={`cp-advice-row ${a.affordable ? '' : 'locked'} type-${a.type}`}>
            <span className="cp-advice-icon">
              {a.slot ? <SlotIcon slotKey={a.slot} /> : '◈'}
            </span>
            <div className="cp-advice-text">
              <b>{a.title}</b>
              <small>{a.detail}</small>
            </div>
            {a.gain > 0 && <em className="cp-advice-gain">+{a.gain.toLocaleString()}</em>}
            <button type="button" disabled={a.type === 'enhance' && !a.affordable} onClick={() => (a.type === 'enhance' && !a.affordable ? null : act(a))}>
              {a.type === 'equip' ? '換上' : a.type === 'enhance' ? (a.affordable ? '強化' : '資源不足') : '去打造'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
