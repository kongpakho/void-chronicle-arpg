import React from 'react'
import {
  AI_ACTION_DEFS,
  AI_ACTION_MAP,
  AI_CONDITION_DEFS,
  AI_CONDITION_MAP,
  AI_FOCUS_TARGETS,
  AI_STATUS_OPTIONS,
  AI_STRATEGY_MAX_RULES,
  AI_STRATEGY_PRESETS,
  AI_STRATEGY_PRESET_MAP,
  AI_TARGET_TYPES,
  DEFAULT_AI_STRATEGY,
} from '../game/constants.js'
import { SKILL_BY_ID, getLoadout } from './skillData.js'

const SLOT_KEYS = ['1', '2', '3', '4', '5']
const CUSTOM_HINT = '規則由上往下依序判斷，未觸發自訂規則時沿用預設 AI'

function ConditionValueInput({ condDef, value, onChange }) {
  if (!condDef || condDef.valueKind === 'none') return null

  if (condDef.valueKind === 'pct' || condDef.valueKind === 'count') {
    const numVal = Number.isFinite(Number(value)) ? Number(value) : condDef.defaultValue ?? 0
    return (
      <span className="ai-value-num-wrap">
        <input
          type="number"
          className="ai-rule-input"
          min={condDef.min}
          max={condDef.max}
          step={condDef.step || 1}
          value={numVal}
          aria-label={condDef.label}
          onChange={(e) => {
            const parsed = Number(e.target.value)
            if (!Number.isFinite(parsed)) return
            onChange(parsed)
          }}
        />
        {condDef.unit && <span className="ai-value-unit">{condDef.unit}</span>}
      </span>
    )
  }

  if (condDef.valueKind === 'target_type') {
    return (
      <select
        className="ai-rule-select ai-rule-val-select"
        aria-label="目標類型"
        value={value || condDef.defaultValue || 'elite_plus'}
        onChange={(e) => onChange(e.target.value)}
      >
        {AI_TARGET_TYPES.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  }

  if (condDef.valueKind === 'status') {
    return (
      <select
        className="ai-rule-select ai-rule-val-select"
        aria-label="目標狀態"
        value={value || condDef.defaultValue || 'mark'}
        onChange={(e) => onChange(e.target.value)}
      >
        {AI_STATUS_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  }

  return null
}

function ActionValueInput({ actDef, value, slotOptions, onChange }) {
  if (!actDef || actDef.valueKind === 'none') return null

  if (actDef.valueKind === 'slot') {
    return (
      <select
        className="ai-rule-select ai-rule-val-select"
        aria-label="技能格"
        value={String(value || actDef.defaultValue || '1')}
        onChange={(e) => onChange(e.target.value)}
      >
        {slotOptions.map((opt) => (
          <option key={opt.key} value={opt.key}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  }

  if (actDef.valueKind === 'focus_target') {
    return (
      <select
        className="ai-rule-select ai-rule-val-select"
        aria-label="優先目標"
        value={value || actDef.defaultValue || 'elite_plus'}
        onChange={(e) => onChange(e.target.value)}
      >
        {AI_FOCUS_TARGETS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  }

  return null
}

export default function AiStrategySection({ hud, engine, onSyncHud }) {
  const aiStrategy = hud?.aiStrategy || DEFAULT_AI_STRATEGY
  const presetId = aiStrategy?.preset || 'balanced'
  const rules = Array.isArray(aiStrategy?.rules) ? aiStrategy.rules : []
  const maxRules = AI_STRATEGY_MAX_RULES || 6
  const isCustom = presetId === 'custom'
  const activePreset = !isCustom ? AI_STRATEGY_PRESET_MAP?.[presetId] || null : null

  const loadout = getLoadout(hud)
  const slotOptions = SLOT_KEYS.map((key, idx) => {
    const skillId = loadout[idx]
    const skill = skillId ? SKILL_BY_ID[skillId] : null
    return {
      key,
      label: `格 ${key} · ${skill ? skill.name : '空'}`,
    }
  })

  const applyPreset = (id) => {
    engine?.setAiStrategyPreset?.(id)
    onSyncHud?.()
  }

  const handleAddRule = () => {
    if (rules.length >= maxRules) return
    engine?.addAiRule?.()
    onSyncHud?.()
  }

  const handleUpdateRule = (index, patch) => {
    engine?.updateAiRule?.(index, patch)
    onSyncHud?.()
  }

  const handleRemoveRule = (index) => {
    engine?.removeAiRule?.(index)
    onSyncHud?.()
  }

  const handleMoveRule = (index, dir) => {
    engine?.moveAiRule?.(index, dir)
    onSyncHud?.()
  }

  return (
    <section className="ai-strategy-section" aria-label="掛機 AI 策略">
      <div className="ai-strategy-head">
        <b>掛機 AI 策略</b>
        <small>依序判斷 · 最多 {maxRules} 條 · 隨配置預設保存</small>
        {isCustom && <span className="ai-custom-badge">自訂</span>}
      </div>

      {/* Preset Selector */}
      <div className="ai-preset-bar" role="group" aria-label="預設掛機策略">
        {(AI_STRATEGY_PRESETS || []).map((preset) => {
          const active = presetId === preset.id
          return (
            <button
              key={preset.id}
              type="button"
              className={`ai-preset-btn ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={preset.desc}
              onClick={() => applyPreset(preset.id)}
            >
              <span className="ai-preset-icon" aria-hidden="true">
                {preset.icon}
              </span>
              <span className="ai-preset-name">{preset.name}</span>
            </button>
          )
        })}
      </div>

      <p className="ai-preset-desc">{activePreset ? activePreset.desc : CUSTOM_HINT}</p>

      {/* Priority Rules List */}
      <div className="ai-rules-list" role="list" aria-label="自訂優先規則清單">
        {rules.length === 0 ? (
          <div className="ai-rules-empty">
            尚未設定優先規則；掛機時將沿用預設 AI 判斷。點擊下方按鈕新增自訂規則。
          </div>
        ) : (
          rules.map((rule, index) => {
            const condType = rule?.condition?.type || 'hp_below'
            const condDef = AI_CONDITION_MAP?.[condType] || AI_CONDITION_DEFS[0]
            const actType = rule?.action?.type || 'cast_slot'
            const actDef = AI_ACTION_MAP?.[actType] || AI_ACTION_DEFS[0]
            const enabled = rule?.enabled !== false

            return (
              <div
                key={rule?.id || `rule-${index}`}
                role="listitem"
                className={`ai-rule-row ${enabled ? '' : 'disabled'}`}
              >
                <div className="ai-rule-order">
                  <span className="ai-rule-priority">#{index + 1}</span>
                  <div className="ai-rule-move-group">
                    <button
                      type="button"
                      className="ai-icon-btn"
                      title="上移優先順序"
                      aria-label={`將規則 ${index + 1} 上移`}
                      disabled={index === 0}
                      onClick={() => handleMoveRule(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ai-icon-btn"
                      title="下移優先順序"
                      aria-label={`將規則 ${index + 1} 下移`}
                      disabled={index === rules.length - 1}
                      onClick={() => handleMoveRule(index, 1)}
                    >
                      ↓
                    </button>
                  </div>
                  <label className="ai-rule-toggle" title={enabled ? '停用此規則' : '啟用此規則'}>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => handleUpdateRule(index, { enabled: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="ai-rule-clauses">
                  <div className="ai-rule-clause">
                    <span className="ai-clause-tag cond">若</span>
                    <select
                      className="ai-rule-select"
                      aria-label={`規則 ${index + 1} 條件`}
                      value={condType}
                      onChange={(e) => {
                        const nextType = e.target.value
                        const nextDef = AI_CONDITION_MAP?.[nextType]
                        handleUpdateRule(index, {
                          condition: { type: nextType, value: nextDef?.defaultValue ?? null },
                        })
                      }}
                    >
                      {AI_CONDITION_DEFS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <ConditionValueInput
                      condDef={condDef}
                      value={rule?.condition?.value}
                      onChange={(val) =>
                        handleUpdateRule(index, {
                          condition: { type: condType, value: val },
                        })
                      }
                    />
                  </div>

                  <div className="ai-rule-clause">
                    <span className="ai-clause-tag act">則</span>
                    <select
                      className="ai-rule-select"
                      aria-label={`規則 ${index + 1} 動作`}
                      value={actType}
                      onChange={(e) => {
                        const nextType = e.target.value
                        const nextDef = AI_ACTION_MAP?.[nextType]
                        handleUpdateRule(index, {
                          action: { type: nextType, value: nextDef?.defaultValue ?? null },
                        })
                      }}
                    >
                      {AI_ACTION_DEFS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                    <ActionValueInput
                      actDef={actDef}
                      value={rule?.action?.value}
                      slotOptions={slotOptions}
                      onChange={(val) =>
                        handleUpdateRule(index, {
                          action: { type: actType, value: val },
                        })
                      }
                    />
                  </div>
                </div>

                <button
                  type="button"
                  className="ai-icon-btn ai-delete-btn"
                  title="刪除此規則"
                  aria-label={`刪除規則 ${index + 1}`}
                  onClick={() => handleRemoveRule(index)}
                >
                  ✕
                </button>
              </div>
            )
          })
        )}
      </div>

      <div className="ai-strategy-foot">
        <button
          type="button"
          className="ai-add-rule-btn"
          disabled={rules.length >= maxRules}
          onClick={handleAddRule}
        >
          ＋ 新增規則（{rules.length} / {maxRules}）
        </button>
      </div>
    </section>
  )
}
