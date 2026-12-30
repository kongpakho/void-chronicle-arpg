import React, { useEffect, useRef, useState } from 'react'

import './title.css'

// Phones / tablets get touch wording instead of keyboard keys.
function isTouchUi() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches || window.innerWidth <= 880
}

export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 140 90" aria-hidden="true" fill="none" stroke="currentColor">
      <circle cx="70" cy="45" r="28" strokeDasharray="52 7 22 7" />
      <path d="M70 3 75 37 124 45 75 50 70 87 65 50 16 45 65 37Z M70 14 94 45 70 76 46 45Z" />
      <path fill="currentColor" stroke="none" d="M70 17 73 41 97 45 73 48 70 73 67 48 43 45 67 41Z M38 21 58 36 48 32Z M102 21 82 36 92 32Z M50 65 60 52 57 60Z M90 65 80 52 83 60Z" />
      <path d="M4 45h9m114 0h9M54 27a24 24 0 0 1 32 0M47 52q5 14 18 16m10 0q13-2 18-16" />
    </svg>
  )
}

export function IntroTitleOverlay({ defaultName = '星界行者', onStart, engine, returning }) {
  const [name, setName] = useState(defaultName)
  const [guide, setGuide] = useState(false)
  const guideButton = useRef(null)
  const dialog = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    el.focus()
    return () => el.close()
  }, [])
  const hideGuide = () => {
    setGuide(false)
    requestAnimationFrame(() => guideButton.current?.focus())
  }
  const sound = engine.settings.sfx
  return (
    <dialog ref={dialog} className="intro-overlay" aria-label="VOID CHRONICLE 遺跡戰線"
      onCancel={e => { e.preventDefault(); if (guide) hideGuide() }}
      onKeyDown={e => e.stopPropagation()} onKeyUp={e => e.stopPropagation()}>
      <div className="stardust" aria-hidden="true">
        {Array.from({ length: 42 }, (_, i) => <i key={i} style={{
          left: (i * 37 % 100) + '%', top: (i * 67 % 108) + '%',
          animationDelay: -(i * 1.53) + 's', animationDuration: 6 + i % 9 + 's',
        }} />)}
      </div>
      <div className="title-menu" inert={guide}>
        <Crest />
        <h1>VOID <span>CHRONICLE</span></h1>
        <h2>遺跡戰線</h2>
        <form onSubmit={e => { e.preventDefault(); onStart(name.trim() || defaultName) }}>
          <label className="callsign">
            <span>行者代號</span>
            <input readOnly={returning} maxLength={16} value={name} placeholder="輸入角色名稱"
              onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} />
            {!returning && <svg viewBox="0 0 24 24"><path d="M4 20l1-5L17 3l4 4L9 19zM14 6l4 4M13 20h8"/></svg>}
          </label>
          <button type="submit" className="intro-start-btn"><span>{returning ? '繼續冒險' : '開始冒險'}</span></button>
          <div className="echo-editions">
            <a className="echo-entry" href="?v=11"><b>V.11.22</b> 星界聖所</a>
            <a className="echo-entry" href="?v=10" title="進入 v10.9 星界聖所">舊版 V.10.9</a>
          </div>
          <button className="title-guide" ref={guideButton} type="button" onClick={() => setGuide(true)}>
            <svg viewBox="0 0 24 24"><path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/></svg>
            遊戲指南
          </button>
        </form>
      </div>
      <footer inert={guide}>
        <small>STARFALL FRONTIER <i/> V.9.0 · 3D</small>
        <button type="button" aria-label="音效" aria-pressed={sound} onClick={() => engine.updateSetting('sfx', !sound)}>
          <svg viewBox="0 0 24 24"><path d="M2 9h4l6-5v16l-6-5H2Z"/>
            <path d={sound ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'M16 9l6 6m0-6-6 6'}/></svg>
          音效{sound ? '開啟' : '關閉'}
        </button>
      </footer>
      {guide && <div className="title-guide-sheet" onClick={hideGuide}>
        <article onClick={e => e.stopPropagation()}>
          <Crest/><h3>行者指南</h3>
          <p><b>探索荒野</b>從據點出發，靠近敵人便會自動攻擊。按 T 或點 AUTO 可自動探索，離線最多累積 12 小時收益。</p>
          <p><b>躲開紅圈</b>用 WASD、搖桿或點擊移動。按 1–5 或點技能施放，在紅圈內按空白鍵或點閃現可完美閃避。共鳴充滿後按 R 施放終極技。</p>
          <p><b>近戰反擊</b>按住 J 連擊。攻擊命中前按 K 精準格擋，再按 J 反擊。用滾輪調整 3D 鏡頭遠近，靠近據點設施按 E 使用。</p>
          <p><b>裂隙遠征</b>穿越四重深境，每次清場都可選擇回血或挑戰險途。想打短局可選 90 秒的「星蝕突圍」。</p>
          <button type="button" autoFocus onClick={hideGuide}>返回標題</button>
        </article>
      </div>}
    </dialog>
  )
}

/**
 * Compact 4-step non-intrusive onboarding strip that follows actual player progress.
 */
export function OnboardingBar({ hud, engine, onOpenPanel, onSyncHud, compact }) {
  const ob = hud?.onboarding
  if (hud.activeTrialId || !ob || ob.done || ob.dismissed || !ob.introSeen) return null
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

  if (compact) return <div className="v-guide">
    <button onClick={onCta} title={hint}>
      <b>指引 {stepNum}/4</b>{title}<span>›</span>
    </button>
    <button title="隱藏新手引導" onClick={() => {engine.dismissOnboarding?.(); onSyncHud?.()}}>×</button>
  </div>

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
