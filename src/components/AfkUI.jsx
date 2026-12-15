import React from 'react'
import * as C from '../game/constants.js'
import { MatIcon } from './GameIcon.jsx'

// ============================================================================
// Material helpers (tolerant of constants that are not defined yet)
// ============================================================================

const FALLBACK_MATERIAL = { icon: '◇', color: '#c4bddb', kind: 'common', tier: 1, desc: '' }
const KIND_LABEL = { common: '常見', rare: '稀有', trophy: '頭目戰利品' }
const RARITY_META = C.RARITIES || {}
const RARITY_ORDER = ['mythic', 'legendary', 'epic', 'rare', 'common']

export function getMaterialList() {
  if (Array.isArray(C.MATERIAL_LIST)) return C.MATERIAL_LIST
  return Object.values(C.MATERIALS || {})
}

export function getMaterialDef(id) {
  const def = (C.MATERIALS || {})[id] || getMaterialList().find((m) => m.id === id)
  return def || { ...FALLBACK_MATERIAL, id, name: id }
}

export function getZoneMaterials(zoneId) {
  return getMaterialList().filter((m) => m.zoneId === zoneId)
}

export function materialKindLabel(kind) {
  return KIND_LABEL[kind] || kind || ''
}

export function getZoneBoss(zone) {
  if (!zone) return null
  return (C.BOSS_ROSTER || []).find((b) => b.id === zone.bossId) || null
}

export function getZoneBossInfo(hud, engine, zoneId) {
  const fromHud = hud?.zoneBossInfo?.[zoneId]
  if (fromHud) return fromHud
  if (typeof engine?.getZoneBossInfo === 'function') {
    try {
      return engine.getZoneBossInfo(zoneId)
    } catch {
      return null
    }
  }
  return null
}

export function isZoneUnlocked(hud, zone) {
  if (!zone) return false
  const prog = hud?.zoneProgress?.[zone.id]
  if (prog && typeof prog.unlocked === 'boolean') return prog.unlocked
  return !zone.unlockAfter
}

/** 10 common → 1 rare per zone, resolved from MATERIAL_EXCHANGE when present. */
export function getExchangeOptions() {
  const ex = C.MATERIAL_EXCHANGE
  const out = []
  const push = (from, to, cost, gain) => {
    if (from && to) out.push({ from, to, cost: cost || 10, gain: gain || 1 })
  }
  if (Array.isArray(ex)) {
    ex.forEach((e) => {
      if (!e) return
      push(e.from || e.fromId, e.to || e.toId, e.cost || e.ratio || e.amount || e.fromQty, e.gain || e.toQty)
    })
  } else if (ex && typeof ex === 'object') {
    Object.entries(ex).forEach(([from, e]) => {
      if (e && typeof e === 'object') push(e.from || from, e.to || e.toId, e.cost || e.ratio || e.fromQty, e.gain || e.toQty)
      else if (typeof e === 'string') push(from, e, 10, 1)
    })
  }
  if (out.length) return out

  const ratio = typeof ex?.ratio === 'number' ? ex.ratio : 10
  ;(C.EXPLORE_ZONES || []).forEach((zone) => {
    const mats = getZoneMaterials(zone.id)
    const common = mats.find((m) => m.kind === 'common')
    const rare = mats.find((m) => m.kind === 'rare')
    if (common && rare) push(common.id, rare.id, ratio, 1)
  })
  return out
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h} 小時 ${String(m).padStart(2, '0')} 分`
  if (m > 0) return `${m} 分 ${String(sec).padStart(2, '0')} 秒`
  return `${sec} 秒`
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

function fmtNum(n) {
  return Math.round(n || 0).toLocaleString()
}

function materialEntries(materials) {
  if (!materials || typeof materials !== 'object') return []
  return Object.entries(materials)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ def: getMaterialDef(id), qty }))
    .sort((a, b) => (b.def.kind === 'trophy') - (a.def.kind === 'trophy') || (b.def.kind === 'rare') - (a.def.kind === 'rare'))
}

// ============================================================================
// Material cost chips (have / need) — renders inside an existing .cost-strip
// ============================================================================

export function MaterialCostChips({ cost, materials }) {
  if (!cost || typeof cost !== 'object') return null
  return Object.entries(cost)
    .filter(([, need]) => need > 0)
    .map(([id, need]) => {
      const def = getMaterialDef(id)
      const have = materials?.[id] || 0
      const ok = have >= need
      return (
        <span
          key={id}
          className={`mat-cost-chip ${ok ? 'ok' : 'lack'}`}
          style={{ '--mat-color': def.color }}
          title={`${def.name}：持有 ${have} / 需要 ${need}`}
        >
          <MatIcon matId={def.id} fallback={def.icon} /> {def.name} {have}/{need}
        </span>
      )
    })
}

export function canAffordMaterials(cost, materials) {
  if (!cost || typeof cost !== 'object') return true
  return Object.entries(cost).every(([id, need]) => (materials?.[id] || 0) >= (need || 0))
}

// ============================================================================
// Offline / background reward popup
// ============================================================================

export function OfflineRewardModal({ reward, canResume, onClaim, onClaimResume }) {
  if (!reward) return null
  const zone = (C.EXPLORE_ZONES || []).find((z) => z.id === reward.zoneId) || null
  const isBackground = reward.source === 'background'
  const effPct = Math.round((reward.efficiency ?? 1) * 100)
  const mats = materialEntries(reward.materials)
  const items = Array.isArray(reward.items) ? reward.items : []
  const rarityCounts = {}
  items.forEach((it) => {
    const r = it?.rarity || 'common'
    rarityCounts[r] = (rarityCounts[r] || 0) + 1
  })
  const topItems = [...items]
    .sort((a, b) => (RARITY_META[b?.rarity]?.rank || 0) - (RARITY_META[a?.rarity]?.rank || 0))
    .slice(0, 6)

  return (
    <div className="panel-overlay offline-reward-overlay">
      <section className="system-panel offline-reward-modal" role="dialog" aria-modal="true" aria-label="掛機收益">
        <header className="system-panel-head">
          <div>
            <small>{isBackground ? 'BACKGROUND FARMING REPORT' : 'OFFLINE FARMING REPORT'}</small>
            <h2>{isBackground ? '⟳ 背景掛機收益' : '☾ 離線掛機收益'}</h2>
          </div>
        </header>

        <div className="system-panel-body">
          <div className="offline-summary-row">
            <div className="offline-summary-cell">
              <small>{isBackground ? '背景時間' : '離開時間'}</small>
              <b>{formatDuration(reward.seconds)}</b>
            </div>
            <div className="offline-summary-cell">
              <small>掛機地點</small>
              <b style={{ color: zone?.color }}>{zone?.name || '探索區'}</b>
            </div>
            <div className={`offline-summary-cell ${effPct < 60 ? 'warn' : ''}`}>
              <small>刷怪效率</small>
              <b>{effPct}%</b>
            </div>
            <div className="offline-summary-cell">
              <small>擊殺</small>
              <b>{fmtNum(reward.kills)}</b>
            </div>
          </div>

          {effPct < 60 && (
            <p className="offline-eff-note">戰力低於此區建議值，效率大幅下降。強化裝備或換到較低階的探索區掛機會更划算。</p>
          )}

          <div className="offline-currency-row">
            <span className="offline-cur exp">EXP +{fmtNum(reward.exp)}</span>
            <span className="offline-cur gold">🪙 +{fmtNum(reward.gold)}</span>
            <span className="offline-cur crystal">◆ +{fmtNum(reward.crystals)}</span>
          </div>

          <div className="offline-section">
            <h4>素材</h4>
            {mats.length === 0 ? (
              <div className="mini-empty-note">這段時間沒有取得素材。</div>
            ) : (
              <div className="offline-mat-grid">
                {mats.map(({ def, qty }) => (
                  <div key={def.id} className={`offline-mat-chip kind-${def.kind}`} style={{ '--mat-color': def.color }}>
                    <span className="mat-icon">
                      <MatIcon matId={def.id} fallback={def.icon} />
                    </span>
                    <span className="mat-name">{def.name}</span>
                    <b>×{fmtNum(qty)}</b>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="offline-section">
            <h4>裝備 ({items.length})</h4>
            {items.length === 0 ? (
              <div className="mini-empty-note">沒有新裝備。</div>
            ) : (
              <>
                <div className="offline-rarity-row">
                  {RARITY_ORDER.filter((r) => rarityCounts[r]).map((r) => (
                    <span key={r} style={{ color: RARITY_META[r]?.color }}>
                      {RARITY_META[r]?.label || r} ×{rarityCounts[r]}
                    </span>
                  ))}
                </div>
                <ul className="offline-item-list">
                  {topItems.map((it, idx) => (
                    <li key={it?.id || idx} style={{ color: RARITY_META[it?.rarity]?.color }}>
                      [{RARITY_META[it?.rarity]?.label || it?.rarity}] {it?.name || '未知裝備'}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {reward.salvagedCount > 0 && (
              <p className="offline-salvage-note">
                背包已滿：{fmtNum(reward.salvagedCount)} 件裝備自動分解，獲得 ◆ {fmtNum(reward.salvagedCrystals)} 星晶
              </p>
            )}
          </div>
        </div>

        <footer className="system-panel-foot offline-reward-foot">
          <button type="button" className="secondary-cta" onClick={onClaim}>
            領取
          </button>
          {canResume && (
            <button type="button" className="primary-cta" onClick={onClaimResume}>
              領取並繼續掛機
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}

// ============================================================================
// AFK farming widget (explore + auto)
// ============================================================================

export function FarmSessionWidget({ session, auto }) {
  if (!auto) {
    return (
      <div className="afk-farm-widget idle">
        <div className="afk-farm-head">
          <b>☾ 掛機未啟動</b>
        </div>
        <p className="afk-farm-hint">按 T 或 AUTO 開啟自動戰鬥，開始在此區刷素材。關閉分頁或切到背景也會持續累積收益。</p>
      </div>
    )
  }
  const s = session || {}
  const perHour = s.perHour || {}
  const hourMats = materialEntries(perHour.materials)
  const sessionMats = materialEntries(s.materials)

  return (
    <div className="afk-farm-widget">
      <div className="afk-farm-head">
        <b>⟳ 掛機刷素材中</b>
        <span className="afk-farm-clock">{formatClock(s.seconds)}</span>
      </div>
      <div className="afk-farm-stats">
        <span>
          擊殺 <b>{fmtNum(s.kills)}</b>
        </span>
        <span className={s.deaths > 0 ? 'warn' : ''}>
          陣亡 <b>{fmtNum(s.deaths)}</b>
        </span>
        <span>
          裝備 <b>{fmtNum(s.items)}</b>
        </span>
      </div>
      <div className="afk-farm-rate">
        <small>每小時</small>
        <span>EXP {fmtNum(perHour.exp)}</span>
        <span className="gold">🪙 {fmtNum(perHour.gold)}</span>
        <span className="crystal">◆ {fmtNum(perHour.crystals)}</span>
      </div>
      {(hourMats.length > 0 || sessionMats.length > 0) && (
        <div className="afk-farm-mats">
          {(sessionMats.length ? sessionMats : hourMats).map(({ def, qty }) => {
            const rate = perHour.materials?.[def.id] || 0
            return (
              <span key={def.id} style={{ '--mat-color': def.color }} title={`${def.name}：本次 ${s.materials?.[def.id] || 0}，約 ${fmtNum(rate)}/小時`}>
                <MatIcon matId={def.id} fallback={def.icon} /> {fmtNum(s.materials?.[def.id] || 0)}
                {rate > 0 && <em>({fmtNum(rate)}/h)</em>}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Materials stash (grouped by zone)
// ============================================================================

export function MaterialsStash({ hud, onOpenPortal }) {
  const materials = hud?.materials || {}
  const zones = C.EXPLORE_ZONES || []
  const list = getMaterialList()
  const grouped = zones.map((zone) => ({ zone, mats: list.filter((m) => m.zoneId === zone.id) }))
  const orphans = list.filter((m) => !zones.some((z) => z.id === m.zoneId))

  if (list.length === 0) {
    return <div className="mini-empty-note">素材資料尚未載入。</div>
  }

  return (
    <div className="materials-stash">
      <p className="materials-intro">
        素材在探索區掛機時自動入庫，不佔背包格。常見與稀有素材用來鍛造討伐印記挑戰區域頭目；頭目戰利品用於神話打造與 +11 以上強化。
      </p>
      {grouped.map(({ zone, mats }) => {
        const unlocked = isZoneUnlocked(hud, zone)
        const prog = hud?.zoneProgress?.[zone.id]
        return (
          <section key={zone.id} className={`stash-zone ${unlocked ? '' : 'locked'}`} style={{ '--zone-color': zone.color }}>
            <div className="stash-zone-head">
              <b>
                T{zone.tier} · {zone.name}
              </b>
              <small>
                {!unlocked ? '🔒 未解鎖' : prog?.cleared ? `✓ 頭目已討伐 ×${prog.clears || 1}` : '頭目未討伐'}
              </small>
              {unlocked && onOpenPortal && (
                <button type="button" className="stash-go-btn" onClick={() => onOpenPortal(zone.id)}>
                  前往
                </button>
              )}
            </div>
            <div className="stash-mat-grid">
              {mats.map((m) => {
                const qty = materials[m.id] || 0
                return (
                  <div key={m.id} className={`stash-mat-card kind-${m.kind} ${qty > 0 ? '' : 'empty'}`} style={{ '--mat-color': m.color }} title={m.desc}>
                    <span className="mat-icon">
                      <MatIcon matId={m.id} fallback={m.icon} />
                    </span>
                    <div className="stash-mat-text">
                      <b>{m.name}</b>
                      <small>{materialKindLabel(m.kind)}</small>
                    </div>
                    <strong>{fmtNum(qty)}</strong>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
      {orphans.length > 0 && (
        <section className="stash-zone">
          <div className="stash-zone-head">
            <b>其他素材</b>
          </div>
          <div className="stash-mat-grid">
            {orphans.map((m) => (
              <div key={m.id} className={`stash-mat-card kind-${m.kind}`} style={{ '--mat-color': m.color }} title={m.desc}>
                <span className="mat-icon">
                  <MatIcon matId={m.id} fallback={m.icon} />
                </span>
                <div className="stash-mat-text">
                  <b>{m.name}</b>
                  <small>{materialKindLabel(m.kind)}</small>
                </div>
                <strong>{fmtNum(materials[m.id] || 0)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

// ============================================================================
// Merchant material exchange
// ============================================================================

export function MaterialExchange({ hud, engine, onSyncHud }) {
  const materials = hud?.materials || {}
  const options = getExchangeOptions()
  if (!options.length) return null
  return (
    <section className="mat-exchange-box">
      <div className="mat-exchange-head">
        <b>⇄ 素材兌換</b>
        <small>常見素材壓縮成同區的稀有素材</small>
      </div>
      <div className="mat-exchange-grid">
        {options.map((opt) => {
          const from = getMaterialDef(opt.from)
          const to = getMaterialDef(opt.to)
          const have = materials[opt.from] || 0
          const ok = have >= opt.cost
          return (
            <div key={`${opt.from}-${opt.to}`} className="mat-exchange-row">
              <span className="mat-ex-from" style={{ '--mat-color': from.color }}>
                <MatIcon matId={from.id} fallback={from.icon} />
                <span className="mat-ex-text">
                  {from.name} ×{opt.cost}
                  <small className={ok ? 'ok' : 'lack'}>持有 {fmtNum(have)}</small>
                </span>
              </span>
              <span className="mat-ex-arrow">→</span>
              <span className="mat-ex-to" style={{ '--mat-color': to.color }}>
                <MatIcon matId={to.id} fallback={to.icon} />
                <span className="mat-ex-text">
                  {to.name} ×{opt.gain}
                  <small>持有 {fmtNum(materials[opt.to] || 0)}</small>
                </span>
              </span>
              <button
                type="button"
                className="upgrade-btn"
                disabled={!ok}
                onClick={() => {
                  engine?.exchangeMaterial?.(opt.from)
                  onSyncHud?.()
                }}
              >
                兌換
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
