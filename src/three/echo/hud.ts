import {HZ,hpMax,MEMORY,pathInfo,relics,type Duel,type EchoStyle,type Event,type Point} from './combat'
import {courtHUD} from './courtHUD'
import {rooms as dungeon} from './adventure'
import {sigilIcon} from './sigilBook'
import {bossReadout,doubleMarkers,floatingDamage} from './battleReadout'
import {clashLesson,clashRooms,createClashHUD,finishHint,heavyButton,resolveLabel,showFollowup,techniqueList} from './clashHUD'
import {crossCue} from './crossCue'
import {edition,baseURL} from './version'
import {arts} from './astral'
import {weaponIds,weapons} from './weapons'
import {skillDisplay,lessonHint} from './skillDisplay'
import {eclipseBosses} from './eclipse'

const svg=(d:string)=>'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+d+'"/></svg>'
const sigil=svg('M16 1 19 12 31 16 19 20 16 31 13 20 1 16 13 12Z M16 5 A11 11 0 1 1 15.99 5 M16 11 18 16 16 21 14 16Z')
const paths:EchoStyle[]=['blade','shift','focus']
const skillHint={blade:'環斬周圍敵人',shift:'留下第二道殘響',focus:'在原地留下延遲爆炸'}
const actions=[
  ['attack','J','連斬','M5 27 12 20 M6 15 17 26 M10 18 23 4 29 3 28 9 14 22 M13 19 25 7 M3 25 7 29'],
  ['parry','K','格擋','M16 3 27 7 26 18 Q25 24 16 29 7 24 6 18 L5 7Z M16 7 18 14 23 16 18 18 16 24 14 18 9 16 14 14Z'],
  ['dash','空白','翻滾','M3 19 14 7 20 7 8 21 M8 26 25 7 30 7 15 25Z M20 25 28 16'],
  ['echo','E','殘響','M6 10 A12 12 0 1 1 5 21 M5 4 5 11 12 11 M16 8 18 14 24 16 18 18 16 24 14 18 9 16 14 14Z']
]

const touch=matchMedia('(pointer:coarse)')
const rooms=['淹水禮拜堂','鐘樓守衛','深淵鑄王']
const nums=['I','II','III']
const returnLink='<a href="'+baseURL+'">返回星界聖所</a>'
const practiceButton='<button class="plain" data-do="practice">鑄王練習</button>'
const isPractice=(g:Duel)=>g.sparring||!g.clash&&!g.field&&(!!g.eclipse||g.wave===2&&!g.active.size)
const duration=(t:number)=>Math.floor(t/60)+':'+String(Math.floor(t)%60).padStart(2,'0')

function loadout(g:Duel,details=false){
  return [...g.active].map(id=>{
    const [name,effect,school]=relics[id]
    const used=g.spent.has(id)
    return `<span class="imprint tone-${school}${used?' spent':''}">${sigilIcon(school)}<b>${name}</b>${details?(used?'已生效　':'')+effect:''}</span>`
  }).join('')
}

function offer(id:number,index:number){
  const [name,effect,school]=relics[id]
  return `<button data-pick="${id}" class="tone-${school}" aria-keyshortcuts="${index+1}">
    <span class="school"><kbd>${index+1}</kbd>${school==='common'?'通用':pathInfo[school].name}</span>
    ${sigilIcon(school)}<b>${name}</b><span class="effect">${effect}</span>
  </button>`
}

export const ui=(id:string)=>document.getElementById(id)!
function write(id:string,value:string){
  const el=ui(id)
  if(el.textContent!==value)el.textContent=value
}
function scale(el:HTMLElement,v:number){
  const transform='scaleX('+v+')'
  if(el.style.transform!==transform)el.style.transform=transform
}
export function layout(){
  document.title='時之殘響  ·  VOID CHRONICLE II  /  v'+edition
  ui('root').innerHTML=`
    <div id="arena"></div><div id="edge"></div><div id="hurt"></div>
    <div id="names"><div id="double-marks" aria-hidden="true" hidden><i>I</i><i>II</i></div></div>
    <header>
      <div class="player" id="vitals">
        <i class="crest">${sigil}</i>
        <section>
          <div><b>星界行者</b><strong id="hp"></strong></div>
          <div class="gauge"><i class="lag" id="life-lag"></i><i id="life"></i></div>
          <div class="line"><i id="charge"></i></div>
          <div class="state"><small id="time"></small><small id="seal"></small></div>
        </section>
      </div>
      <div id="place"><small id="chapter"></small><h1 id="room"></h1>
        <div id="boss" hidden>
          <div class="boss-meter" id="boss-meter" role="meter" aria-label="深淵鑄王生命" aria-valuemin="0">
            <i class="lag" id="boss-lag"></i><i id="furnace"></i>
          </div>
          <div class="boss-readout"><b id="boss-title"></b><span id="boss-status"></span><strong id="boss-hp"></strong></div>
        </div>
      </div>
      <nav>
        <button id="audio" aria-label="音效" aria-pressed="true" title="音效">${svg('M4 12 9 12 16 6 16 26 9 20 4 20Z M21 11 Q26 16 21 21 M25 6 Q34 16 25 26')}</button>
        <button id="settings" aria-label="畫面與音效" title="畫面與音效">${svg('M5 10H11M17 10H27M5 22H17M23 22H27M11 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M17 22a3 3 0 1 0 6 0a3 3 0 1 0 -6 0')}</button>
        <button id="pause" aria-label="暫停與操作說明" title="暫停與操作說明 (Esc)">${svg('M10 6H13V26H10Z M19 6H22V26H19Z')}</button>
      </nav>
      <div id="loadout" aria-label="已獲星印"></div>
    </header>
    <aside id="styles" aria-label="出戰前選擇流派">
      ${paths.map((id,i)=>`<button data-style="${id}" class="tone-${id}" aria-keyshortcuts="${i+1}" title="${pathInfo[id].detail}">
        <kbd>${i+1}</kbd>${sigilIcon(id)}<b>${pathInfo[id].name}</b><small>${pathInfo[id].skill}</small>
      </button>`).join('')}
      <div id="path-hint" role="status"></div>
      <div id="practice-kit" hidden>
        <label>武器<select aria-label="練習武器" id="practice-weapon">${weaponIds.map(id=>
          `<option value="${id}">${weapons[id].name}</option>`).join('')}</select></label>
        <label>X 技能<select aria-label="練習技能" id="practice-skill"></select></label>
        <label>對手<select aria-label="練習對手" id="practice-boss"><option value="0">深淵鑄王</option>${eclipseBosses.map((b,i)=>
          `<option value="${i+1}">${b.title}</option>`).join('')}<option value="${eclipseBosses.length+1}">槍兵陪練</option></select></label>
      </div>
    </aside>
    <div id="toast" role="status"></div><div id="prompt"></div>
    <section id="record" hidden>
      <div class="readout"><strong id="stateTitle"></strong>
        <span id="double-key" hidden><b>I　換位</b><b>II　原路</b></span>
        <small id="seconds"></small>
      </div>
      <div id="ticks"><i id="needle"></i></div>
      <div id="guide"></div>
    </section>
    <div id="field-hud" hidden><span id="objective"></span><button id="leave" hidden></button></div>
    <div id="pad"><i></i></div>
    <footer>
      ${actions.map(([id,key,label,icon])=>`
        <button id="${id}" aria-label="${label}" aria-keyshortcuts="${id==='dash'?'Space':key}">
          <span>${svg(icon)}${id==='echo'?'<strong id="skill-icon"></strong>':''}<i></i><em></em></span>
          <small><kbd>${key}</kbd><b>${label}</b></small>
        </button>${id==='attack'?heavyButton:''}`).join('')}
      <button id="astral" aria-label="星技" aria-keyshortcuts="R" hidden>
        <span>${sigil}<i></i><em></em></span><small><kbd>R</kbd><b>星技</b></small>
      </button>
      <button id="weapon-skill" aria-label="武技" aria-keyshortcuts="C" hidden>
        <span>${sigil}<i></i><em></em></span><small><kbd>C</kbd><b>武技</b></small>
      </button>
      <button id="technique" aria-keyshortcuts="X" hidden>
        <span><u aria-hidden="true"></u><i></i><em></em></span><strong></strong><small><kbd>X</kbd><b>技能</b></small>
      </button>
      <button id="ultimate" aria-keyshortcuts="V" hidden>
        <span><u aria-hidden="true"></u><i></i><em></em></span><small><kbd>V</kbd><b>終極技</b></small>
      </button>
    </footer>
    <div class="veil" id="cover" role="dialog" aria-modal="true" aria-label="殘響共鳴">
      <article>${sigil}<small>VOID CHRONICLE II　/　${edition}</small><h2>時之殘響</h2>
        <p id="loading">正在點亮星門</p><progress value="0" max="100"></progress>
      </article>
    </div>`
}
export function loading(progress:number){
  const bar=document.querySelector('progress')
  if(!bar)return
  bar.value=Math.round(progress*100)
  write('loading',progress===1?'正在點亮星門':'載入星界　'+Math.round(progress*100)+'%')
}
export function loadError(){
  ui('cover').innerHTML=`<article><h2>戰場載入失敗</h2><p>請確認瀏覽器支援 WebGL 2 及素材能正常載入。</p>
    <button>重新載入</button><a href="${baseURL}&mode=trial">三關速玩</a><a href="?">返回遺跡戰線</a></article>`
  ui('cover').querySelector('button')!.onclick=()=>location.reload()
}

const asText=(name:string)=>name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function lesson(g:Duel){
  if(g.sparring)return '<p><b>擊飛</b>蓄滿重擊後放開，或使用巨劍「大地崩裂」、連擊強化的主動技及終極技。起身後短暫抗硬直。破勢時改用追斬，首領無法擊飛。</p>'
  if(g.wave===2)return '<p><b>'+asText(g.bossName||'鑄王')+'</b>第二階段起，完美格擋能暴露核心，劍擊造成 1.75 倍傷害。'+asText(g.sealName)+'無法格擋，離開紅圈或翻滾。</p>'
  if(g.field?.kind==='puzzle'){
    return '<p><b>機關</b>先站在一個圓盤記錄四秒，再到另一個圓盤施放殘響。兩邊同時踩滿半秒即可開門。</p>'
  }
  if(!g.field)return ''
  return '<p><b>搜索</b>打破箱桶，靠近寶箱取寶。清場後，可'+(touch.matches?'點離場按鈕':'按 Q')+'前進。</p>'
}

function pauseLoadout(g:Duel){
  const list=g.standaloneClash?techniqueList(g,touch.matches,true):loadout(g,true)
  if(!list)return ''
  return `<div class="imprints" aria-label="${g.standaloneClash?'已習得招式':'已獲星印'}">${list}</div>`
}

function pauseOptions(g:Duel,practiceLink:string){
  const settings='<button class="plain" data-do="options">畫面與音效</button>'
  const restart='<button class="plain" data-do="reset">重新挑戰</button>'
  if(g.standaloneClash)return settings+restart
  const campaign='<button class="plain" data-do="suspend">存檔回城</button><button class="plain" data-do="retreat">撤離結算</button>'
  return `<button class="plain" data-do="codex">星印圖鑑</button>${settings}
    ${g.field?campaign:restart+practiceLink}
    <a class="plain" href="${baseURL}&view=models&model=hero&room=${g.wave+1}${g.weaponId?'&weapon='+g.weaponId:''}" target="_blank" rel="noopener">模型檢視 ↗</a>`
}

export function modal(g:Duel,paused:boolean){
  const cover=ui('cover')
  cover.hidden=!paused&&(g.mode==='ready'||g.mode==='fight')
  document.querySelectorAll<HTMLElement>('#root > :not(#cover)').forEach(el=>{el.inert=!cover.hidden})
  if(cover.hidden){cover.replaceChildren();return}
  const practice=isPractice(g)
  const path=pathInfo[g.style]
  const practiceLink=practice?'<button class="plain" data-do="new">從禮拜堂開始</button>':practiceButton
  let content=''
  if(paused){
    const movement=touch.matches?'拖曳移動，長按連斬。紅色預警快填滿時，格擋或翻滾。':'WASD 移動，按住 J 連斬，空白鍵翻滾。紅色預警快填滿時按 K 格擋。滾輪縮放。'
    const preview=touch.matches?'長按殘響預覽，放開重演，上滑取消。':'按住 E 預覽，放開重演，Esc 取消。'
    const skill=touch.matches?'點「'+path.skill+'」':'按 F 施放「'+path.skill+'」'
    const boss=asText(g.bossName||'鑄王')
    content=`<small>${g.sparring?'槍兵陪練　/　破勢':g.standaloneClash?'破勢試煉　/　'+clashRooms[g.wave]:g.clash?'破勢遠征　/　'+asText(g.roomTitle||dungeon[g.field!.kind]):'VOID CHRONICLE II　/　'+edition}</small><h2>時間靜止</h2>
      <div class="instructions">
        <p><b>戰鬥</b> ${movement}</p>
        ${g.weaponId?'<p><b>步伐</b>'+(touch.matches?'輕推搖桿慢走，推到外圈跑步。':'按住 Shift 搭配 WASD 慢走，放開 Shift 跑步。')+'翻滾和攻擊時可直接出招。</p>':''}
        ${g.clash?clashLesson(touch.matches):''}
        ${g.astral?'<p><b>星技</b>'+(touch.matches?'點':'按 R 施放')+arts[g.style].name+'。'+arts[g.style].detail+'冷卻 '+arts[g.style].cd+' 秒。</p>':''}
        ${g.weaponId?'<p><b>'+weapons[g.weaponId].name+'</b>'+(touch.matches?'點':'按 C 施放')+weapons[g.weaponId].skill+'。'+weapons[g.weaponId].detail+'冷卻 '+weapons[g.weaponId].cd+' 秒。</p>':''}
        ${lessonHint(g,touch.matches)}
        ${g.eclipse?'<p><b>首領</b>'+g.eclipse.hint+'</p>':g.court?'<p><b>地形</b>'+[
          g.clash&&g.enemies.some(m=>m.kind==='warden')?'繞到石柱旁，等敵人衝鋒再閃開，讓他撞柱暈眩。':'繞到石柱後方躲箭，從另一側繞回敵人身後。',
          '翻滾穿過青色圓盤可到達另一端。黃銅齒輪能擋箭。',
          '踩入噴口可引燃熔爐。離開亮起的範圍，把'+boss+'引進去，讓噴發打斷他的攻擊。'
        ][g.wave]+'</p>':''}
        <p><b>重演</b> 記滿四秒後，${preview}金色菱形是按目前站位能命中的劍擊。</p>
        <p class="talent"><b>${path.name}</b> 每次重演可${skill}一次。${path.detail}</p>
        <p><b>共鳴</b> 與殘響在 ${(g.syncTicks/HZ).toFixed(2)} 秒內擊中同一目標，從兩側夾擊可破甲。重演 C、X 造成 50% 傷害，R 造成 35%。V 首擊留下可共鳴的殘影。共鳴可處決生命不超過 ${g.executePercent}% 的敵人${g.sparring?'':'，'+boss+'限第三階段 '+g.bossExecutePercent+'% 以下'}。</p>
        ${lesson(g)}
      </div>
      ${pauseLoadout(g)}
      <button data-do="resume">繼續戰鬥</button>
      <div class="options">${pauseOptions(g,practiceLink)}</div>
      <small class="session">${g.standaloneClash?'重新挑戰會從鐵衛決鬥開始，不影響地城存檔。':g.exploring?'本房已清場，存檔回城會結束搜索並保留已取得的戰利品。':
        g.field?'存檔回城會保留已完成房間，繼續時從目前房間入口開始。':'速玩與練習不影響地城存檔。'}</small>`
  }else if(g.mode==='choice'){
    content=`<small>${g.field?asText(g.roomTitle||dungeon[g.field.kind]):'第 '+nums[g.wave]+' 戰'}完成　/　${path.name}</small><h2>選擇一枚星印</h2>
      <p class="reward">${g.health<hpMax?'選定後回復 '+Math.min(g.recovery,hpMax-g.health)+' 點生命。':'生命已滿。'}星印可跨流派使用，本局有效。</p>
      <div class="choices">${g.choices.map(offer).join('')}</div>
      ${g.canReroll?'<button class="plain reroll" data-do="reroll" aria-keyshortcuts="R"><kbd>R</kbd> 重抽三枚　·　每局一次</button>':'<small class="session">本局已用過重抽</small>'}
      ${g.field?'<button class="plain" data-do="suspend">存檔回城</button>':''}`
  }else{
    const won=g.mode==='won'
    const stats=[['共鳴',g.syncs],['夾擊',g.pincers],['處決',g.executions]]
    content=`<small>${g.sparring?'槍兵陪練':g.eclipse?g.eclipse.title:practice?'鑄王練習':rooms[g.wave]}　/　${path.name}　/　${duration(g.time)}</small>
      <h2>${won?'深淵重歸寂靜':'星火熄滅'}</h2>
      <div class="score">${stats.map(([a,b])=>`<div><strong>${b}</strong><small>${a}</small></div>`).join('')}</div>
      <p>擊倒 ${g.kills}　　完美格擋 ${g.counters}　　時間殘響 ${g.echoes}</p>
      ${g.active.size?'<div class="earned" aria-label="已獲星印">'+loadout(g)+'</div>':''}
      ${won?'':'<p>等紅色範圍快填滿時翻滾，或格擋反擊。</p>'}
      <button data-do="reset">${won?'再闖一次':'重新挑戰'}</button>
      ${practiceLink}`
  }
  cover.innerHTML='<article class="tone-'+g.style+(paused?' pause-sheet':'')+'">'+sigil+content+(g.field||g.clash&&!g.sparring?'':returnLink)+'</article>'
  cover.scrollTop=0
  cover.querySelector('button')?.focus({preventScroll:true})
}

export function createHUD(project:(p:Point,h:number)=>number[]){
  const names=ui('names')
  const damage=floatingDamage(names,project)
  const showTwins=doubleMarkers(project)
  const meters=Array.from({length:4},()=>{
    const bar=document.createElement('div');bar.className='foe';bar.innerHTML='<i></i>'
    names.append(bar);return bar
  })
  let clash:ReturnType<typeof createClashHUD>|undefined
  let cross:ReturnType<typeof crossCue>|undefined
  let map:ReturnType<typeof courtHUD>|undefined

  let until=0,priority=0,previewWasOn=false
  let tape:readonly Point[]|null=null
  const ticks=ui('ticks')
  const echoButton=ui('echo')
  const skillLabel=echoButton.querySelector('b')!
  const skillKey=echoButton.querySelector('kbd')!
  const attackLabel=ui('attack').querySelector('b')!
  const pathsPanel=ui('styles')
  const pathButtons=pathsPanel.querySelectorAll('button')
  const practiceKit=ui('practice-kit'),trial=ui('practice-weapon') as HTMLSelectElement
  const weaponButton=ui('weapon-skill')
  const drawSkills=skillDisplay(tip)
  const weaponGlyph={
    sword:'M5 27L12 20M6 15L17 26M9 18L23 4L29 3L28 9L14 22M13 19L25 7M3 25L7 29',
    twins:'M3 5Q4 18 20 24L25 29M5 7L22 20M8 25L3 30M11 22L6 17M26 18L19 25M13 20Q27 12 29 3Q28 19 13 24',
    greatsword:'M15 23L11 17L9 4L16 2L23 4L21 17L17 23M16 5V19M7 22L16 24L25 22M16 24V30M3 30L8 27L4 26M29 30L24 27L28 26',
    spear:'M2 30L19 13M15 15L18 7L30 2L25 14L17 17L15 15M17 15L26 6M9 11L16 16L21 23M5 24L8 27',
    staff:'M12 22L7 18L9 12L16 10L21 14L20 20L16 24Z M13 10L27 2L21 14M20 20L30 10M4 25L1 28M13 26L11 30M5 13L2 15'
  }
  const actionNodes=actions.map(([id])=>{
    const node=ui(id)
    return {id,node,clock:node.querySelector('em')!}
  })
  function selection(g:Duel){
    const root=ui('root')
    if(root.dataset.path===g.style)return
    root.dataset.path=g.style
    write('path-hint',pathInfo[g.style].summary)
    ui('skill-icon').innerHTML=sigilIcon(g.style)
    pathButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.style===g.style)))
  }
  function actionLabels(g:Duel,override=''){
    const art=g.weaponArt
    weaponButton.hidden=!art||g.exploring
    if(art&&!weaponButton.hidden){
      const w=weapons[art.id]
      if(weaponButton.dataset.weapon!==art.id){
        weaponButton.dataset.weapon=art.id
        weaponButton.style.setProperty('--rune','#'+w.color.toString(16).padStart(6,'0'))
        weaponButton.title='C　'+w.name+' · '+w.skill+'　'+w.detail+'冷卻 '+w.cd+' 秒。'
        weaponButton.setAttribute('aria-label',w.skill)
        weaponButton.querySelector('b')!.textContent=w.skill
        weaponButton.querySelector('path')!.setAttribute('d',weaponGlyph[art.id])
      }
      cooldown(weaponButton,art.cooldown,w.cd)
    }
    const star=ui('astral')
    star.hidden=!g.astral||g.exploring
    if(g.astral&&!star.hidden){
      const a=arts[g.style]
      if(star.dataset.style!==g.style){
        star.dataset.style=g.style
        star.style.setProperty('--rune','#'+a.color.toString(16).padStart(6,'0'))
        star.title='R　'+a.name+'　'+a.detail+'冷卻 '+a.cd+' 秒。'
        star.setAttribute('aria-label',a.name)
        star.querySelector('b')!.textContent=a.name
        const glyph={blade:'M17 2Q29 9 24 18L28 14Q31 27 17 30Q3 29 4 16L9 20Q5 11 12 8L13 15Q19 11 17 2Z M16 16Q23 29 16 29Q9 29 16 16Z',shift:'M16 1L19 10L16 27L13 10Z M4 8L9 11L11 23L5 15Z M28 8L23 11L21 23L27 15Z M8 28L16 31L24 28',focus:'M16 2V30M4 9L28 23M4 23L28 9M10 5L16 10L22 5 M10 27L16 22L22 27 M16 4A12 12 0 1 1 15.99 4'}
        star.querySelector('path')!.setAttribute('d',glyph[g.style])
      }
      cooldown(star,g.astral.cooldown,a.cd)
    }
    const attack=override||(g.riposte?(g.clash?'反擊':'重斬'):g.weaponId==='staff'?'連射':g.weaponId==='spear'?'連刺':'連斬')
    if(attackLabel.textContent!==attack){
      attackLabel.textContent=attack
      ui('attack').setAttribute('aria-label',attack)
      ui('attack').classList.toggle('riposte',g.riposte)
    }
    const skill=pathInfo[g.style].skill
    const label=g.canSkill?skill:g.echo?'已用':'殘響'
    if(skillLabel.textContent!==label){
      echoButton.classList.toggle('skill',!!g.echo)
      echoButton.setAttribute('aria-label',label==='已用'?skill+'已用':label)
      echoButton.setAttribute('aria-keyshortcuts',g.echo?'F':'E')
      skillLabel.textContent=label
      skillKey.textContent=g.echo?'F':'E'
    }
  }
  function tip(label:string,seconds=1.12,weight=0){
    if(priority>weight&&performance.now()<until)return
    priority=weight;until=performance.now()+1000*seconds
    write('toast',label)
    ui('toast').classList.toggle('resonance',weight>=3)
  }
  function cooldown(button:HTMLElement,left:number,seconds:number){
    const clock=button.querySelector('em')!,label=left?(Math.ceil(left*10/HZ)/10).toFixed(1):''
    if(clock.textContent!==label){
      button.style.setProperty('--left',String(left/(HZ*seconds)))
      clock.textContent=label
    }
  }
  function cue(e:Event){
    damage.cue(e)
    switch(e.kind){
      case 'rupture':if(e.foe==='astron')tip('破勢',.72,4);break
      case 'intercept':tip('截擊',.57,4);break
      case 'flashcut':tip('迴光斬',.56,4);break
      case 'evade':tip('精準閃避',.72,2);break
      case 'wall':tip(e.value?'撞牆重創':'撞柱暈眩',.72,2);break
      case 'charged':tip('蓄力已滿',.58,1);break
      case 'windup':
        if(e.weaponSkill)tip(weapons[e.weaponSkill].skill,.88,3)
        if(e.invocation)tip(arts[e.invocation].name,.88,3)
        if(e.art==='smash'&&e.held===1)tip('蓄滿重劈',.58,2)
        break
      case 'blade':
        if(e.art==='verdict')tip('破勢追斬',.82,5)
        else if(e.art==='rush')tip('突刺',.55,1)
        else if(e.art==='smash'&&e.combo===1)tip('橫掃',.55,1)
        break
      case 'echo':tip('殘響重演',.65);break
      case 'swap':tip(e.terrain==='gate'?'穿越鐘樓':'換位　·　雙重殘響',.8,2);break
      case 'cleave':tip('斷空環斬',.8,2);break
      case 'riposte':tip('破勢重斬',.72,2);break
      case 'rewind':tip('時空回溯',.78,2);break
      case 'slow':tip('時間緩流',.65);break
      case 'chest':tip('隱藏寶箱　＋20 金幣　＋1 星砂',1.4,4);break
      case 'solved':tip('雙星共鳴　·　封印解除',1.32,5);break
      case 'potion':tip('星藥　·　回復 45 點生命',1.32,6);break
      case 'shelter':tip('星幕　·　抵銷傷害',.96,3);break
      case 'rebirth':tip('不滅　·　無敵兩秒',1.4,6);break
      case 'detonate':tip('延遲引爆',.65);break
      case 'counter':tip('完美格擋',.84,1);break
      case 'shatter':tip('盾勢崩解',.84,1);break
      case 'echoSkill':tip(e.skillKey==='V'?'終極殘影　·　趁現在合擊':'殘響重演　·　'+e.skillKey,.52,1);break
      case 'sync':tip(e.skillKey?'技能共鳴　·　'+e.skillKey:'殘響共鳴',.76,3);break
      case 'pincer':tip((e.skillKey?'技能夾擊':'時間夾擊')+(e.brokeArmor?'　·　破甲':''),.82,4);break
      case 'execute':tip('雙星處決',1.05,6);break
      case 'quake':until=0;break
      case 'damage':
        ui('hurt').animate([{opacity:1},{opacity:0}],{duration:380})
        break
    }
  }
  function record(g:Duel,preview:number){
    const show=preview>=0
    if(previewWasOn!==show){
      previewWasOn=show
      ui('root').classList.toggle('preview',show)
    }
    ui('record').hidden=!show&&!g.echo
    if(!show&&!g.echo){tape=null;return}
    const {path,start,reach}=g.preview()
    if(path!==tape){
      ticks.querySelectorAll('s').forEach(m=>m.remove())
      for(let i=0;i<path.length;i++){
        if(!path[i].hit&&!path[i].pulse)continue
        const dot=document.createElement('s')
        if(show&&!g.enemies.some(m=>m.hp&&g.previewConnects(path[i],m,reach)))dot.className='miss'
        dot.style.left=(100*i/MEMORY)+'%'
        ticks.append(dot)
      }
      tape=path
    }
    const at=show?preview:start
    const title=show?'殘響預覽':g.twin?'雙重殘響':'殘響重演'
    let upcoming=''
    for(let i=Math.max(0,at-1);i<path.length;i++){
      const pulse=path[i].pulse
      if(pulse){upcoming=' · '+pulse.key;break}
    }
    write('stateTitle',title+upcoming)
    ui('double-key').hidden=!g.twin
    write('seconds',(at/HZ).toFixed(1)+' / 4.0 s')
    ui('needle').style.left=(at/MEMORY*100)+'%'
    const skill=(touch.matches?'點':'按 F ')+pathInfo[g.style].skill
    const guide=g.field?.kind==='puzzle'?(show?'放開重演，讓分身踩住原盤':g.field.hint):
      show?(touch.matches?'放開施放　·　上滑取消　·　金色為預計命中':'放開施放　·　Esc 取消　·　金色為預計命中'):
      g.canSkill?skill+'　·　'+skillHint[g.style]:g.twin?'跟著任一道殘響出劍，夾擊同一目標':'配合殘響的劍光，同時命中敵人'
    write('guide',g.clash&&showFollowup(g)&&!show?finishHint(touch.matches,g):guide)
  }
  function drawBoss(g:Duel){
    const bar=ui('boss'),meter=ui('boss-meter'),m=g.enemies[0]
    bar.hidden=g.wave!==2&&!g.eclipse&&!g.sparring
    if(bar.hidden)return
    const {state,text}=bossReadout(g,m)
    if(bar.dataset.state!==state)bar.dataset.state=state
    if(bar.dataset.phase!==String(m.phase))bar.dataset.phase=String(m.phase)
    const label=(g.bossName||'深淵鑄王')+'生命'
    if(meter.getAttribute('aria-label')!==label)meter.setAttribute('aria-label',label)
    write('boss-title',g.eclipse?'第 '+nums[m.phase-1]+' 階段':g.clash?resolveLabel(m):(g.field?(g.bossName||'鑄王')+' ':'第 ')+nums[m.phase-1]+' 階段')
    write('boss-status',text)
    write('boss-hp',m.hp+' / '+m.max)
    if(meter.getAttribute('aria-valuemax')!==String(m.max))meter.setAttribute('aria-valuemax',String(m.max))
    if(meter.getAttribute('aria-valuenow')!==String(m.hp))meter.setAttribute('aria-valuenow',String(m.hp))
    scale(ui('furnace'),m.hp/m.max)
    scale(ui('boss-lag'),m.hp/m.max)
    bar.classList.toggle('broken',m.fracture>0||m.stun>0)
    bar.classList.toggle('marked',!!m.lastSlash&&!!g.echo)
    bar.classList.toggle('execute',state==='execute'&&!!g.echo)
  }
  let loadoutSize=-1,spentSize=-1
  function draw(g:Duel,preview:number){
    const forge=g.wave===2,boss=g.enemies[0],ready=g.mode==='ready'
    selection(g)
    pathsPanel.hidden=!ready
    practiceKit.hidden=!(ready&&g.weaponId&&isPractice(g))
    if(!practiceKit.hidden&&g.weaponId&&trial.value!==g.weaponId)trial.value=g.weaponId
    const equipped=g.standaloneClash?g.techniques.length:g.active.size
    if(loadoutSize!==equipped||spentSize!==g.spent.size){
      loadoutSize=equipped;spentSize=g.spent.size
      ui('loadout').setAttribute('aria-label',g.standaloneClash?'已習得招式':'已獲星印')
      ui('loadout').innerHTML=g.standaloneClash?techniqueList(g,touch.matches):loadout(g)
    }
    const field=g.field
    const mark=g.sealName==='熔印'?(boss?.phase===2?'爐心覺醒':'星火崩裂'):g.sealName+'蓄力'
    write('room',g.brand?mark:g.roomTitle||(field?dungeon[field.kind]:g.clash?clashRooms[g.wave]:rooms[g.wave]))
    const layer=field?(g.expeditionName||(g.deep?'深層':'常層'))+(g.potion?'　✦ 星藥':''):'溺鐘區'
    write('chapter',g.sparring?'破勢　/　訓練場':g.eclipse?(field?'蝕月地城':'首領練習')+'　/　'+(g.eclipse.index+1)+' · 5':
      g.standaloneClash?'破勢試煉　/　'+(forge?'第 '+nums[boss.phase-1]+' 階段':nums[g.wave]+' · III'):
      forge&&!field?(isPractice(g)?'鑄王練習':'ASTRON')+'　 /　'+nums[boss.phase-1]:
      field?layer+'　 /　'+({chapel:'I',skirmish:'II',tower:'III',elite:'IV',puzzle:'IV',forge:'V'}[field.kind])+'　·　V':'溺鐘區　 /　 '+nums[g.wave]+'　·　III')
    // Use the replay readout for the puzzle objective. Keep the exit and
    // treasure direction available even if the player summons while searching.
    const quiet=!!g.echo&&!g.exploring&&!field?.treasure
    ui('field-hud').hidden=!field?.hint||preview>=0||quiet
    ui('field-hud').classList.toggle('opening',ready)
    if(field){
      const hint=g.exploring||field.treasure?field.searchHint(g.hero):field.hint
      write('objective',touch.matches?hint.replace('（E）',''):hint)
      ui('leave').hidden=!g.exploring
      if(g.exploring)write('leave',(touch.matches?'':'Q　')+(field.chest?'前往下一站':'結束搜索，繼續前進'))
    }
    drawBoss(g)
    showTwins(g)
    ui('vitals').classList.toggle('critical',g.health<=hpMax*.25)
    ui('vitals').classList.toggle('charged',g.hasEcho)
    write('hp',g.health+' / '+hpMax)
    scale(ui('life'),g.health/hpMax)
    scale(ui('life-lag'),g.health/hpMax)
    const fraction=g.echo?1-g.echoTime/MEMORY:g.history.length/MEMORY
    scale(ui('charge'),fraction)
    const charge=g.twin?'雙重殘響':g.echo?'重演中':g.hasEcho?'殘響就緒':'殘響 '+(Math.floor(g.history.length*10/HZ)/10).toFixed(1)+' s'
    write('time',g.slowTicks>0?'緩速 '+(Math.ceil(g.slowTicks*10/HZ)/10).toFixed(1)+' s':charge)
    write('seal',pathInfo[g.style].name+(ready?'':g.clash?' · 破勢 '+g.breaks:' · 共鳴 '+g.syncs))
    const start=touch.matches?'拖曳移動　·　長按連斬　·　蓄滿後長按殘響':'WASD 移動　·　按住 J 連斬　·　四秒後按住 E 預覽'
    const prompt=field?.kind==='puzzle'?(touch.matches?'點左盤站定四秒，到右盤施放殘響':'左盤站定四秒，走到右盤再按 E'):field?.kind==='elite'?'夾擊破甲，擊倒精英盾衛':
      field?.kind==='skirmish'?'翻滾避開突刺，接近弓手再出劍':
      field?.kind==='tower'&&g.deep?'避開弓手的箭矢，與殘響夾擊守衛':
      forge?'格擋落錘，第二階段起可暴露核心':g.wave?'避開術士的紅圈，與殘響夾擊守衛':start
    if(g.clash){
      clash??=createClashHUD(meters,touch)
      cross??=crossCue(names,project)
      clash.draw(g,preview)
    }else{
      if(clash&&!ui('heavy').hidden)clash.clear()
      ui('prompt').hidden=!ready
      write('prompt',g.battleHint||prompt)
    }
    ui('toast').hidden=performance.now()>=until||preview>=0||!!g.brand
    record(g,preview)
    if(g.court)map??=courtHUD(ui('root'))
    let underMap=false
    for(const [i,el] of meters.entries()){
      const m=g.enemies[i]
      el.hidden=!m?.hp
      if(el.hidden)continue
      const [x,y]=project(m,(forge?2:m.kind==='warden'?3.05:m.kind==='hound'?1.19:2.24)+(m.tumble?.height??0))
      const outside=x<10||x>innerWidth-10||y<0||y>innerHeight
      if(!outside&&map?.overlaps(x,y))underMap=true
      if((forge||g.eclipse||g.sparring)&&!outside){el.hidden=true;continue}
      const cx=Math.max(22,Math.min(innerWidth-22,x)),cy=Math.max(103,Math.min(innerHeight-119,y))
      el.classList.toggle('offscreen',outside)
      el.classList.toggle('champion',m.elite&&!outside)
      const angle=Math.atan2(y-cy,x-cx)
      el.style.transform=outside?'translate('+cx+'px,'+cy+'px) rotate('+angle+'rad)':'translate('+x+'px,'+y+'px)'
      el.classList.toggle('broken',m.stun>0||m.fracture>0)
      el.classList.toggle('marked',!!m.lastSlash&&!!g.echo)
      el.classList.toggle('execute',g.executable(m)&&!!g.echo)
      ;(el.firstElementChild as HTMLElement).style.transform='scaleX('+m.hp/m.max+')'
    }
    actionLabels(g,g.clash?cross?.draw(g,preview):'')
    drawSkills(g)
    map?.draw(g,preview,underMap)
    const cooldown=[0,g.parryCD/g.parryLimit,g.dashCD/g.dashLimit,g.echo?0:1-fraction]
    const seconds=[0,g.parryCD,g.dashCD,g.echo?0:(1-fraction)*4]
    for(const [i,{id,node,clock}] of actionNodes.entries()){
      const fractionLeft=cooldown[i].toFixed(3)
      if(node.style.getPropertyValue('--left')!==fractionLeft)node.style.setProperty('--left',fractionLeft)
      node.classList.toggle('ready',id==='echo'&&(g.hasEcho||g.canSkill))
      node.classList.toggle('spent',id==='echo'&&!!g.echo&&!g.canSkill)
      const stamp=seconds[i]>0?(Math.ceil(seconds[i]*10-1e-8)/10).toFixed(1):''
      if(clock.textContent!==stamp)clock.textContent=stamp
    }
  }
  function style(g:Duel){
    selection(g)
    const skill=pathInfo[g.style].skill
    tip(touch.matches?'重演時點「'+skill+'」':'重演時按 F 發動'+skill,1.65)
  }
  function clear(){
    priority=until=0;tape=null;loadoutSize=-1
    damage.clear()
    clash?.clear()
    cross?.clear()
    map?.clear()
  }
  return {tip,draw,cue,clear,style}
}
