import React, { useEffect, useRef, useState } from 'react'

const SPRITE_BASE = `${import.meta.env.BASE_URL || '/'}sprites/`

// Phones / tablets get touch wording instead of keyboard keys.
function isTouchUi() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches || window.innerWidth <= 880
}

/**
 * First-visit Title / Start overlay shown only for fresh saves (!onboarding.introSeen).
 * Returning saves with existing progress automatically skip straight into the Hub.
 */
export function IntroTitleOverlay({ defaultName = '星界行者', onStart }) {
  const [name, setName] = useState(defaultName)

  const submit = (e) => {
    e.preventDefault()
    onStart?.(name.trim() || defaultName)
  }

  return (
    <div className="intro-overlay" role="dialog" aria-modal="true" aria-label="VOID CHRONICLE 遺跡戰線">
      <div className="intro-card">
        <div className="intro-hero-art" aria-hidden="true">
          <div className="intro-aura" />
          <img src={`${SPRITE_BASE}hero.png`} alt="" draggable="false" />
        </div>
        <div className="intro-copy">
          <span className="intro-kicker">STARFALL FRONTIER · SINGLE-PLAYER ARPG</span>
          <h1>VOID CHRONICLE</h1>
          <h2>遺跡戰線</h2>
          <p className="intro-lore">
            星際裂縫撕開了四座失落星域。從觀測據點出發——在邊境探索區自動掛機淬鍊戰備、構築專屬技能與元素連鎖，再親手討伐盤據裂隙深處的區域頭目與無盡深淵高塔。
          </p>
          <div className="intro-pillars">
            <div>
              <b>🗺 探索掛機</b>
              <small>支援背景與離線收益（最長 12 小時）</small>
            </div>
            <div>
              <b>⚔ 親手討伐</b>
              <small>預警閃避、破韌處刑、蓄力連攜操作</small>
            </div>
            <div>
              <b>✦ 自由流派</b>
              <small>16 技能 × 24 符文 × 8 大套裝共鳴</small>
            </div>
          </div>
          <form className="intro-form" onSubmit={submit}>
            <label>
              <span>行者代號</span>
              <input
                type="text"
                maxLength={16}
                value={name}
                placeholder="輸入角色名稱"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                onKeyUp={(e) => e.stopPropagation()}
              />
            </label>
            <button type="submit" className="intro-start-btn">
              ✦ 踏入遺跡戰線
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

/**
 * Compact 4-step non-intrusive onboarding strip that follows actual player progress.
 */
export function OnboardingBar({ hud, engine, onOpenPanel, onSyncHud }) {
  const ob = hud?.onboarding
  if (!ob || ob.done || ob.dismissed || !ob.introSeen) return null
  if (hud.zoneProgress?.frontier_obsidian?.cleared) return null

  const kills = ob.kills || 0
  const inExplore = hud.stageModeId === 'explore'
  const step1Done = Boolean(ob.enteredExplore || inExplore || kills > 0)
  const step2Done = kills >= 5
  const step3Done = Boolean(ob.equippedOrSpent || hud.level >= 3)

  let stepNum = 1
  let title = '出擊第 1 區「紫曜外圍荒野」'
  let hint = '點擊星界傳送門進入探索區，開始刷取裝備與區域素材。'
  let ctaLabel = '🌀 立即前往探索'
  let onCta = () => {
    engine.enterExplore?.('frontier_obsidian')
    onSyncHud?.()
  }

  if (step1Done && !step2Done) {
    stepNum = 2
    title = `擊敗 5 隻異界敵人（${Math.min(kills, 5)}/5）`
    hint = inExplore
      ? (isTouchUi()
        ? '用左下虛擬搖桿移動、點底部按鈕放技能與閃避；或點 AUTO 開啟自動掛機刷素材。'
        : '用 WASD 移動、1-5 放技能、Space 閃避；或按 T 開啟自動掛機刷素材。')
      : '回到探索區開戰，體驗手動閃避或按 T 開啟自動戰鬥。'
    ctaLabel = inExplore ? (hud.auto ? '✓ 自動掛機中' : '▶ 開啟自動掛機 (T)') : '🗺 返回探索區'
    onCta = () => {
      if (inExplore) {
        if (!hud.auto) engine.toggleAuto?.()
      } else {
        engine.enterExplore?.('frontier_obsidian')
      }
      onSyncHud?.()
    }
  } else if (step2Done && !step3Done) {
    stepNum = 3
    title = '強化戰力：穿裝備或分配技能點'
    hint =
      (hud.skillPoints || 0) > 0
        ? `你目前有 ${hud.skillPoints} 點技能點！打開「技能」分頁一鍵升級技能，或打開「背包」換裝。`
        : '打開「背包」換上新掉落的裝備，或到「角色」查看一鍵戰力建議。'
    ctaLabel = (hud.skillPoints || 0) > 0 ? '✦ 打開技能頁' : '▦ 打開背包'
    onCta = () => onOpenPanel?.((hud.skillPoints || 0) > 0 ? '技能' : '背包')
  } else if (step3Done) {
    stepNum = 4
    title = '累積素材，親手討伐【深淵鑄王】'
    hint = '收集 600 紫曜碎晶與 60 雷核殘片即可鍛造討伐印記，擊敗頭目解鎖第 2 區與新技能！'
    ctaLabel = '🌀 查看討伐進度'
    onCta = () => onOpenPanel?.('傳送門')
  }

  return (
    <div className="onboarding-bar" role="region" aria-label="新手引導">
      <span className="onboarding-step-pill">指引 {stepNum}/4</span>
      <div className="onboarding-text">
        <b>{title}</b>
        <small>{hint}</small>
      </div>
      <div className="onboarding-actions">
        <button type="button" className="onboarding-cta" onClick={onCta}>
          {ctaLabel}
        </button>
        <button
          type="button"
          className="onboarding-skip"
          title="隱藏新手引導"
          onClick={() => {
            engine.dismissOnboarding?.()
            onSyncHud?.()
          }}
        >
          ✕
        </button>
      </div>
    </div>
  )
}

/**
 * Compact mobile / narrow-screen quick bar (visible <= 880px via CSS)
 * so HP/shield and all major panels remain accessible when side rails collapse.
 */
export function MobileQuickBar({ hud, hpPct, shieldPct, activePanel, onOpenPanel, claimableTotal }) {
  const quickTabs = [
    { id: '傳送門', icon: '🌀', label: '出擊' },
    { id: '角色', icon: '♙', label: '角色' },
    { id: '背包', icon: '▦', label: '背包' },
    { id: '鍛造', icon: '⚒', label: '鍛造' },
    { id: '技能', icon: '✦', label: '技能', badge: hud.skillPoints > 0 ? hud.skillPoints : null },
    { id: '懸賞', icon: '📜', label: '懸賞', badge: claimableTotal > 0 ? claimableTotal : null },
  ]
  return (
    <div className="mobile-quick-bar" aria-label="行動快捷列">
      <div className="mobile-hp-mini" title={`生命 ${Math.round(hud.hero.hp)} / ${Math.round(hud.hero.maxHp)}`}>
        <span className="mobile-lv">Lv.{hud.level}</span>
        <div className="mobile-hp-track">
          <i className="hp" style={{ width: `${hpPct}%` }} />
          {shieldPct > 0 && <i className="shield" style={{ width: `${Math.min(100, shieldPct)}%` }} />}
        </div>
        <b>{Math.round(hpPct)}%</b>
      </div>
      <div className="mobile-quick-tabs">
        {quickTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={activePanel === t.id ? 'active' : ''}
            onClick={() => onOpenPanel?.(activePanel === t.id ? null : t.id)}
          >
            <span>{t.icon}</span>
            <small>{t.label}</small>
            {t.badge != null && <em className="mobile-badge">{t.badge}</em>}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Floating virtual thumbstick shown on touch / narrow screens during combat.
 */
export function TouchJoystick({ engine, visible }) {
  const padRef = useRef(null)
  const activePtrRef = useRef(null)
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false })
  const maxR = 36

  useEffect(() => {
    if (!visible) {
      activePtrRef.current = null
      setKnob({ x: 0, y: 0, active: false })
      engine?.setMoveVector?.(0, 0)
    }
    return () => {
      engine?.setMoveVector?.(0, 0)
    }
  }, [visible, engine])

  if (!visible) return null

  const updateFromClient = (clientX, clientY) => {
    const el = padRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = clientX - cx
    let dy = clientY - cy
    const d = Math.hypot(dx, dy)
    if (d > maxR) {
      dx = (dx / d) * maxR
      dy = (dy / d) * maxR
    }
    setKnob({ x: dx, y: dy, active: true })
    engine?.setMoveVector?.(dx / maxR, dy / maxR)
  }

  const release = () => {
    activePtrRef.current = null
    setKnob({ x: 0, y: 0, active: false })
    engine?.setMoveVector?.(0, 0)
  }

  return (
    <div
      ref={padRef}
      className={`touch-joystick ${knob.active ? 'active' : ''}`}
      aria-label="虛擬移動搖桿"
      onPointerDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
        activePtrRef.current = e.pointerId
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        updateFromClient(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (activePtrRef.current !== e.pointerId) return
        e.preventDefault()
        updateFromClient(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        if (activePtrRef.current !== e.pointerId) return
        release()
      }}
      onPointerCancel={release}
    >
      <div className="touch-joystick-ring" />
      <div
        className="touch-joystick-knob"
        style={{ transform: `translate(${knob.x.toFixed(1)}px, ${knob.y.toFixed(1)}px)` }}
      />
    </div>
  )
}
