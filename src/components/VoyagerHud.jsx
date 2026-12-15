import React from 'react'
import {MenuPanelIcon} from './GameIcon.jsx'
import {formatKeybindLabel} from '../game/constants.js'
import {Crest} from './OnboardingUI.jsx'

export function VoyagerHud({hud, engine, menu, sync, open, help, back, classic, title, power, claimable}) {
  const hub = hud.scene === 'hub'
  const {hero} = hud
  const audio = () => {
    engine.updateSetting('bgm', !hud.settings.bgm)
    sync()
  }
  const trial = id => { engine.enterTrial(id); sync() }
  const second = hub ? hud.exp / Math.max(1,hud.expMax) : (hero.resonance || 0)/100
  return <div className="voyager">
    <button className="v-hero" onClick={() => open('角色')} title="角色詳情">
      <span className="v-portrait"><img src="./sprites/hero.png" alt="" /><b>Lv. {hud.level}</b></span>
      <span className="v-vitals">
        <span><strong>{hud.heroName || '星界行者'}</strong>{hub && <em>戰力 {power}</em>}</span>
        <span className="v-hp"><i style={{width: Math.max(0,hero.hp/hero.maxHp)*100+'%'}}/>
          <b>{Math.max(0,Math.ceil(hero.hp))} / {hero.maxHp}{hero.shield>0 && '  +'+ Math.round(hero.shield)}</b></span>
        <span className="v-xp" title={hub?'經驗值':'共鳴值'}><i style={{width:second*100+'%'}}/></span>
      </span>
    </button>
    {hub && <button className="v-location" onClick={title} title="返回標題">
      <small>VOID CHRONICLE</small><strong>星界聖所</strong>
    </button>}
    {!hub && hud.stageModeId==='expedition' && <div className="v-chamber">
      <small>深境 {hud.wave} / 4　險途 × {hud.peril}</small>
      <strong>{hud.zoneTheme.name}</strong>
    </div>}
    <div className="v-tools">
      {hub ? <button className="v-currency" onClick={()=>open('素材')} title="星幣、星晶、星淵核心">
        <span>◉</span>{hud.gold.toLocaleString()}<span>♦</span>{hud.crystals.toLocaleString()}<span>❖</span>{hud.cores}
      </button> : <button onClick={back} className="v-back">返回據點</button>}
      <button className="v-mode" onClick={classic} title="切換經典 2D 畫面（相容模式：可正常遊玩，但新內容只做在 3D）">2D</button>
      <button className="v-music" aria-pressed={hud.settings.bgm} title="背景音樂" onClick={audio}>♫</button>
      <button title="操作指南與暫停" onClick={help}>?</button>
      <button title="系統設定" onClick={()=>open('設定')}>⚙</button>
    </div>
    {hub && <>
      <div className="v-dock">
        <div className="v-modes">
          <button onClick={()=>trial('expedition')} className="v-rift"><span>✧</span><div>裂隙遠征<small>四重深境</small></div></button>
          <button onClick={()=>trial('eclipse')} className="v-eclipse"><span>◐</span><div>星蝕突圍<small>三波挑戰</small></div></button>
        </div>
        <nav aria-label="據點功能">
          {menu.slice(1).map(({id,icon})=><button key={id} onClick={()=>open(id)}>
            <MenuPanelIcon panelId={id} fallback={icon}/>{id}
            {((id==='技能' && hud.skillPoints>0) || (id==='懸賞' && claimable>0)) && <i/>}
          </button>)}
        </nav>
        <button className="v-depart" onClick={()=>open('傳送門')}><Crest/><span>出擊<small>星界傳送門</small></span></button>
      </div>
    </>}
  </div>
}

export function Passages({hud,choose}) {
  return <div className="v-passages">
    <div>選擇下一道裂隙 <small>走進光門或點擊下方選項，倒數已暫停</small></div>
    {hud.passages.map(g=><button key={g.id} onClick={()=>choose(g.id)} className={'gate-'+g.id}>
      <strong>{g.risk?'險途':'休整'} · {g.name}</strong>
      <span>{g.risk?'敵人增強，通關多得 500 星幣與 75 星晶':'回復 45% 生命'}</span>
      <b style={{color:g.seal.color}}>{g.seal.name}</b>
      <small>{g.seal.desc}</small>
    </button>)}
  </div>
}

export function DuelKeys({engine,hud,sync}) {
  const d=hud.duel
  const end=()=>{engine.duel.held=false}
  return <div className="duel-actions">
    <button disabled={hud.auto} className={d.riposte>0?'lit':''}
      onPointerDown={ev=>{
        ev.currentTarget.setPointerCapture(ev.pointerId)
        engine.duel.held=true
        engine.strike()
        sync()
      }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onClick={ev=>{ if(ev.detail===0) engine.strike() }}>
      <kbd>{formatKeybindLabel(hud.settings.keybinds.strike)}</kbd>{d.riposte>0?'反擊':d.step?'連擊 '+d.step:'連擊'}
    </button>
    <button disabled={hud.auto || d.guardCd>0} className={d.guard>0?'lit':''}
      onClick={()=>{ engine.guard(); sync() }}>
      <kbd>{formatKeybindLabel(hud.settings.keybinds.guard)}</kbd>{d.guardCd>0?d.guardCd.toFixed(1)+'s':'格擋'}
    </button>
  </div>
}
