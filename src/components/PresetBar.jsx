import React, { useEffect, useState } from 'react'
import { AUTO_APPLY_LABELS, MAX_PRESETS, getPresets, useActionNote } from './passiveData.js'

const NAME_MAX = 8

/**
 * Preset tabs at the top of the 技能 panel (up to 3 configs).
 * select / create / delete are blocked while the loadout is locked (combat);
 * rename and the auto-apply switch do not touch the loadout and stay available.
 */
export default function PresetBar({ hud, engine, onSyncHud }) {
  const presets = getPresets(hud)
  const canEdit = hud.canEditLoadout !== false
  const activeId = hud.activePresetId
  const active = presets.find((p) => p.id === activeId) || presets[0] || null

  const [note, run] = useActionNote(engine, onSyncHud)
  const [draft, setDraft] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // leaving the edited preset closes the inline editors
  useEffect(() => {
    setRenaming(false)
    setConfirmDelete(false)
  }, [active?.id])

  if (presets.length === 0) return null

  const startRename = () => {
    setDraft(active.name || '')
    setRenaming(true)
    setConfirmDelete(false)
  }

  const commitRename = () => {
    const name = draft.trim().slice(0, NAME_MAX)
    setRenaming(false)
    if (!name || name === active.name) return
    run(() => engine.renamePreset?.(active.id, name))
  }

  const setAuto = (mode) => {
    if ((active.autoApply || null) === mode) return
    run(() => engine.setPresetAutoApply?.(active.id, mode))
  }

  return (
    <section className={`preset-bar ${canEdit ? '' : 'locked'}`} aria-label="配置預設">
      <div className="preset-head">
        <b>配置預設</b>
        <small>每組各自記住主動技能、符文、被動、核心天賦與掛機 AI</small>
        {!canEdit && <span className="loadout-lock-tag">戰鬥中無法切換配置</span>}
      </div>

      <div className="preset-tabs" role="tablist" aria-label="配置預設">
        {presets.map((p) => {
          const isActive = p.id === active?.id
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`preset-tab ${isActive ? 'active' : ''}`}
              disabled={!canEdit && !isActive}
              title={canEdit ? `切換到「${p.name}」` : '戰鬥中無法切換配置'}
              onClick={() => {
                if (!isActive) run(() => engine.selectPreset?.(p.id))
              }}
            >
              <span className="preset-tab-name">{p.name}</span>
              {p.autoApply && (
                <span className={`preset-badge auto-${p.autoApply}`}>{AUTO_APPLY_LABELS[p.autoApply]}</span>
              )}
            </button>
          )
        })}
        {presets.length < MAX_PRESETS && (
          <button
            type="button"
            className="preset-tab preset-add"
            disabled={!canEdit}
            title={canEdit ? '複製目前配置為新預設' : '戰鬥中無法切換配置'}
            onClick={() => run(() => engine.createPreset?.(`配置 ${presets.length + 1}`))}
          >
            ＋ 新增
          </button>
        )}
      </div>

      {active && (
        <div className="preset-edit">
          <div className="preset-edit-row">
            {renaming ? (
              <form
                className="preset-rename"
                onSubmit={(e) => {
                  e.preventDefault()
                  commitRename()
                }}
              >
                <input
                  type="text"
                  value={draft}
                  maxLength={NAME_MAX}
                  autoFocus
                  aria-label="配置名稱"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setRenaming(false)
                    e.stopPropagation()
                  }}
                  onKeyUp={(e) => e.stopPropagation()}
                />
                <button type="submit" className="preset-mini">
                  確定
                </button>
                <button type="button" className="preset-mini" onClick={() => setRenaming(false)}>
                  取消
                </button>
              </form>
            ) : (
              <button type="button" className="preset-mini" onClick={startRename}>
                ✎ 重新命名
              </button>
            )}

            {!renaming &&
              (confirmDelete ? (
                <span className="preset-confirm" role="alert">
                  刪除「{active.name}」？
                  <button
                    type="button"
                    className="preset-mini danger"
                    onClick={() => {
                      setConfirmDelete(false)
                      run(() => engine.deletePreset?.(active.id))
                    }}
                  >
                    確定刪除
                  </button>
                  <button type="button" className="preset-mini" onClick={() => setConfirmDelete(false)}>
                    取消
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="preset-mini danger"
                  disabled={!canEdit || presets.length <= 1}
                  title={presets.length <= 1 ? '至少要保留一組配置' : canEdit ? '刪除這組配置' : '戰鬥中無法切換配置'}
                  onClick={() => setConfirmDelete(true)}
                >
                  🗑 刪除
                </button>
              ))}
          </div>

          <div className="preset-auto-row" role="group" aria-label="自動切換">
            <small>什麼時候自動換成這組：</small>
            {[
              { mode: 'explore', label: '進入探索區', title: '進入探索區（掛機刷素材）時自動切換成這組配置' },
              { mode: 'combat', label: '進入討伐／高塔／試煉', title: '進入討伐戰、深淵高塔或限時試煉時自動切換成這組配置' },
              { mode: null, label: '不自動', title: '只在你手動點選時才使用這組配置' },
            ].map(({ mode, label, title }) => (
              <button
                key={label}
                type="button"
                className={`preset-seg ${(active.autoApply || null) === mode ? 'on' : ''}`}
                aria-pressed={(active.autoApply || null) === mode}
                title={title}
                onClick={() => setAuto(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {note && <p className="passive-note warn">{note}</p>}
    </section>
  )
}
