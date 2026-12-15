import React, { useEffect, useState } from 'react'
import SaveManager from './SaveManager.jsx'
import {
  DEFAULT_KEYBINDS,
  KEYBIND_ACTIONS,
  formatKeybindLabel,
  normalizeKeybindKey,
} from '../game/constants.js'

const SETTING_ITEMS = [
  { key: 'effects', label: '畫面特效（粒子與 3D 技能特效）' },
  { key: 'numbers', label: '戰鬥跳字' },
  { key: 'pickup', label: '自動撿取戰利品' },
  { key: 'sfx', label: '戰鬥音效 (SFX)' },
  { key: 'bgm', label: '背景音樂 (BGM)' },
  { key: 'shake', label: '打擊震動與破韌特寫' },
  { key: 'cinematic', label: '進階電影光影（泛光／迷霧，低配裝置可關閉）' },
  { key: 'showAllSystems', label: '立即展開全部進階系統（跳過新手漸進解鎖）' },
]

const AUTO_SELL_OPTIONS = [
  { value: 'off', label: '關閉' },
  { value: 'common', label: '普通以下' },
  { value: 'rare', label: '稀有以下' },
]

const AUTO_DISPOSE_MODE_OPTIONS = [
  { value: 'sell', label: '轉為星幣 (售出)' },
  { value: 'salvage', label: '轉為星晶 (分解)' },
]

export default function SettingsPanel({ hud, engine, onSyncHud }) {
  const [confirmReset, setConfirmReset] = useState(false)
  const [recordingAction, setRecordingAction] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(typeof document !== 'undefined' && document.fullscreenElement))

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  useEffect(() => {
    if (!recordingAction) return undefined
    const onCaptureKey = (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecordingAction(null)
        return
      }
      const norm = normalizeKeybindKey(e.code === 'Space' ? ' ' : e.key)
      if (!norm) return
      engine.updateKeybind?.(recordingAction, norm)
      setRecordingAction(null)
      onSyncHud?.()
    }
    window.addEventListener('keydown', onCaptureKey, true)
    return () => window.removeEventListener('keydown', onCaptureKey, true)
  }, [recordingAction, engine, onSyncHud])

  const autoSellSetting = hud.settings?.autoSellRarity || 'off'
  const autoDisposeMode = hud.settings?.autoDisposeMode || 'sell'
  const masterVol = hud.settings?.masterVolume ?? 0.85
  const sfxVol = hud.settings?.sfxVolume ?? 0.8
  const bgmVol = hud.settings?.bgmVolume ?? 0.45
  const keybinds = { ...DEFAULT_KEYBINDS, ...(hud.settings?.keybinds || {}) }

  return (
    <div>
      <div className="settings-list">
        {SETTING_ITEMS.map((item) => {
          const enabled = Boolean(hud.settings?.[item.key])
          return (
            <div key={item.key} className="setting-row">
              <span>{item.label}</span>
              <button
                type="button"
                className={`toggle-pill ${enabled ? 'on' : ''}`}
                onClick={() => {
                  engine.updateSetting?.(item.key, !enabled)
                  onSyncHud?.()
                }}
              >
                {enabled ? 'ON' : 'OFF'}
              </button>
            </div>
          )
        })}

        {/* Volume Sliders */}
        <div className="setting-row volume-row">
          <span>主音量</span>
          <div className="volume-slider-wrap">
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(masterVol * 100)}
              aria-label="主音量"
              onChange={(e) => {
                engine.updateSetting?.('masterVolume', Number(e.target.value) / 100)
                onSyncHud?.()
              }}
            />
            <b>{Math.round(masterVol * 100)}%</b>
          </div>
        </div>
        <div className="setting-row volume-row">
          <span>戰鬥音效音量 (SFX)</span>
          <div className="volume-slider-wrap">
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(sfxVol * 100)}
              aria-label="戰鬥音效音量"
              onChange={(e) => {
                engine.updateSetting?.('sfxVolume', Number(e.target.value) / 100)
                onSyncHud?.()
              }}
            />
            <b>{Math.round(sfxVol * 100)}%</b>
          </div>
        </div>
        <div className="setting-row volume-row">
          <span>背景音樂音量 (BGM)</span>
          <div className="volume-slider-wrap">
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(bgmVol * 100)}
              aria-label="背景音樂音量"
              onChange={(e) => {
                engine.updateSetting?.('bgmVolume', Number(e.target.value) / 100)
                onSyncHud?.()
              }}
            />
            <b>{Math.round(bgmVol * 100)}%</b>
          </div>
        </div>

        {/* Fullscreen toggle */}
        <div className="setting-row">
          <span>全螢幕顯示</span>
          <button
            type="button"
            className={`toggle-pill ${isFullscreen ? 'on' : ''}`}
            onClick={() => {
              if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.().catch(() => {})
              } else {
                document.exitFullscreen?.().catch(() => {})
              }
            }}
          >
            {isFullscreen ? '退出全螢幕' : '切換全螢幕'}
          </button>
        </div>

        {/* Auto-Dispose Low-Rarity Filter */}
        <div className="setting-row autosell-row">
          <div>
            <span>自動處理低階掉落戰利品</span>
            <small className="setting-sub">
              拾取時自動將符合條件的低階裝備{autoDisposeMode === 'salvage' ? '分解為星晶' : '售出為星幣'}
            </small>
          </div>
          <div className="autosell-controls">
            <div className="segmented-pills">
              {AUTO_SELL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={autoSellSetting === opt.value ? 'active' : ''}
                  onClick={() => {
                    engine.updateSetting?.('autoSellRarity', opt.value)
                    onSyncHud?.()
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {autoSellSetting !== 'off' && (
              <div className="segmented-pills">
                {AUTO_DISPOSE_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={autoDisposeMode === opt.value ? 'active' : ''}
                    onClick={() => {
                      engine.updateSetting?.('autoDisposeMode', opt.value)
                      onSyncHud?.()
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Keybind Remapper + Gamepad Guide */}
      <div className="controls-ref-box">
        <div className="keybind-head">
          <h4>⌨ 自訂快捷鍵（點擊按鈕後按下任意鍵綁定，ESC 取消）</h4>
          <button
            type="button"
            className="keybind-reset-btn"
            onClick={() => {
              setRecordingAction(null)
              engine.resetKeybinds?.()
              onSyncHud?.()
            }}
          >
            還原預設
          </button>
        </div>
        <div className="keybind-grid">
          {KEYBIND_ACTIONS.map((act) => {
            const isRec = recordingAction === act.id
            return (
              <div key={act.id} className="keybind-item">
                <span>{act.label}</span>
                <button
                  type="button"
                  className={`keybind-btn ${isRec ? 'recording' : ''}`}
                  onClick={() => setRecordingAction(isRec ? null : act.id)}
                >
                  {isRec ? '請按按鍵...' : formatKeybindLabel(keybinds[act.id])}
                </button>
              </div>
            )
          })}
        </div>
        <p className="gamepad-hint">
          🎮 <b>手把支援</b>：左搖桿／十字鍵移動 · <b>A</b> 閃避 · <b>X / Y / B / LB / RB</b> 技能 1–5（支援長按蓄力）· <b>RT</b> 終極技 · <b>LT</b> 切換目標 · <b>Back</b> 掛機。行動裝置戰鬥時自動顯示左下虛擬搖桿。
        </p>
      </div>

      <SaveManager engine={engine} />

      <details className="credits-box">
        <summary>📜 素材授權與致謝（Asset Credits &amp; Licenses）</summary>
        <div className="credits-body">
          <p>
            <b>介面、裝備、技能與魔物圖示</b>：來自{' '}
            <a href="https://game-icons.net/" target="_blank" rel="noreferrer">Game-icons.net</a>（
            <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>），原作者：
            Lorc、Delapouite、Skoll、Willdabeast、Carl Olsen、sbed、Faithtoken、DarkZaitzev。
          </p>
          <p>
            <b>四區戰場無縫地面材質</b>：來自{' '}
            <a href="https://ambientcg.com/" target="_blank" rel="noreferrer">ambientCG</a>（CC0 1.0 Public Domain：Rock031、Tiles141、Lava004、MetalPlates006）。
          </p>
          <p>
            <b>粒子精靈素材</b>：來自{' '}
            <a href="https://kenney.nl/assets/particle-pack" target="_blank" rel="noreferrer">Kenney Particle Pack</a>（CC0 1.0 Public Domain）。
          </p>
          <p>
            <b>3D 即時技能特效</b>：引擎為{' '}
            <a href="https://github.com/effekseer/EffekseerForWebGL" target="_blank" rel="noreferrer">EffekseerForWebGL 1.70e</a>（MIT License）；特效包來自 Effekseer 官方貢獻庫（CC0 1.0：tktk01、tktk02、Pierre02、MAGICALxSPIRAL、NextSoft01、AndrewFM01）。
          </p>
          <p>
            <b>程式與原創角色美術</b>：VOID CHRONICLE // 遺跡戰線（React 19 + PixiJS 8 + Web Audio API）。
          </p>
        </div>
      </details>

      <div className="reset-zone">
        <span>清除本地存檔並重新開始「遺跡戰線」進度（會先自動備份）</span>
        {!confirmReset ? (
          <button
            type="button"
            className="danger-outline-btn"
            onClick={() => setConfirmReset(true)}
          >
            重置存檔
          </button>
        ) : (
          <div className="reset-actions">
            <button
              type="button"
              className="danger-outline-btn"
              onClick={() => {
                engine.resetSave?.()
                setConfirmReset(false)
                onSyncHud?.()
              }}
            >
              確認重置
            </button>
            <button
              type="button"
              className="cancel-btn"
              onClick={() => setConfirmReset(false)}
            >
              取消
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
