import {isEnd,rooms,type Save} from './adventure'
import {skinNames} from './progression'
import {pathInfo} from './sigils'
import {legacyKey,type Vault} from './vault'
import './archive.css'
import {previewSave} from './saves'
import type {Gear} from './gear'
import type {Mastery} from './mastery'
import type {Spire} from './spire'

function summary({profile:p,style,run,extra}:Save):Record<string,string>{
  const place=run?(extra?.trail==='eclipse'?'蝕月地城':extra?.trail==='reef'?'霜潮遺跡':extra?.trail==='spire'?'迴星塔':run.deep?'深層':'常層')+' · '+rooms[run.step]:'無'
  return {
    金幣:p.gold.toLocaleString('zh-TW'),
    星砂:p.shards.toLocaleString('zh-TW'),
    武器:skinNames[p.skin]+' ＋'+p.weapon,
    勝利:p.wins+' 次（深層 '+p.deepWins+' 次）',
    流派:pathInfo[style].name,
    星藥:p.potions+' 瓶'+(run?.potion?' ＋ 隨身 1 瓶':''),
    星盤:p.talents.reduce((sum,n)=>sum+n,0)+' 級',
    地城進度:!run?place:isEnd(run.step)?place+' · 待結算':place+' · 生命 '+run.hp,
    未結算獎勵:run?run.reward.gold+' 金幣 · '+run.reward.shards+' 星砂':'無',
    ...(extra?{
      戰鬥:extra.combat==='break'?'破勢':'經典',
      專精:(extra.data.mastery as Mastery).xp+' 經驗',
      背包:(extra.data.gear as Gear).items.length+' 件裝備',
      迴星塔:'通過 '+(extra.data.spire as Spire).cleared+' 層',
    }:{}),
  }
}

export function showArchive(host:HTMLElement,vault:Vault<Save>,current:Save,replace:(next:Save)=>boolean,close:()=>void,temporary=false):void{
  const panel=document.createElement('section')
  panel.className='echo-archive'
  panel.setAttribute('aria-labelledby','archive-title')
  panel.innerHTML=`
    <div class="archive-top">
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 10L16 3L29 10V24L16 30L3 24Z M3 10L16 16L29 10 M16 16V30 M10 10L16 7L22 10L16 13Z M7 15V21L12 23 M25 15V21L20 23"/></svg>
      <h2 id="archive-title">本機存檔</h2>
      <button data-archive="back">‹　返回</button>
    </div>
    <div class="archive-body">
      <div class="archive-summary">
        <table>
          <thead><tr><th>項目</th><th>目前進度</th><th hidden>匯入後</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="archive-home">
        <p>進度保存在這個瀏覽器。換裝置或清除網站資料前，請先匯出備份。</p>
        <div class="archive-tools">
          <div><h3>匯出備份</h3>
            <button data-archive="download">下載 JSON</button>
            <button data-archive="export">顯示備份文字</button>
          </div>
          <div><h3>匯入備份</h3>
            <button data-archive="file">選擇檔案</button>
            ${current.extra?'<button data-archive="legacy">預覽本機 v10 進度</button>':''}
            <button data-archive="paste">貼上備份文字</button>
            <input type="file" accept=".json,application/json" hidden>
          </div>
        </div>
      </div>
      <div class="archive-text" hidden>
        <label for="archive-json"></label>
        <textarea id="archive-json" rows="6" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
      </div>
      <p class="archive-warning" hidden>確認後，備份會取代目前的本機存檔和地城進度。若想保留原進度，請先取消並匯出。</p>
      <p class="archive-status" role="status"></p>
      <div class="archive-actions" hidden>
        <button data-archive="cancel">取消</button>
        <button data-archive="copy">複製文字</button>
        <button data-archive="preview">預覽匯入</button>
        <button data-archive="confirm">確認匯入並取代</button>
      </div>
    </div>`
  host.replaceChildren(panel)
  const get=<T extends HTMLElement=HTMLElement>(selector:string)=>panel.querySelector<T>(selector)!
  const button=(id:string)=>get<HTMLButtonElement>('[data-archive="'+id+'"]')
  const area=get<HTMLTextAreaElement>('textarea')
  const file=get<HTMLInputElement>('input')
  const status=get('.archive-status')
  if(current.extra){
    get('#archive-title').textContent='v11 本機存檔'
    get('.archive-home p').textContent='可匯入 v11 或 v10 備份。匯入 v10 時保留舊檔，以經典戰鬥繼續。新增的裝備、專精和戰誌從零開始。'
    get('.archive-warning').textContent='確認後會取代目前的 v11 進度，包括背包和戰誌。原本的 v10 存檔不受影響。'
    button('legacy').onclick=()=>{
      try{
        const text=localStorage.getItem(legacyKey)
        if(text)preview(text)
        else message('這個網址沒有 v10 存檔。可在原網址匯出 JSON，再選擇檔案。',true)
      }catch{message('無法讀取本機 v10 存檔，請改用備份檔。',true)}
    }
  }
  if(temporary){
    get('#archive-title').textContent='暫存模式'
    get('.archive-home p').textContent='目前僅暫存在本頁，關閉或重新整理前請先匯出備份。'
    get('.archive-warning').textContent='匯入只會替換本頁暫存，原本的本機存檔會保留。'
    button('confirm').textContent='確認匯入並替換暫存'
  }
  const before=summary(current)
  let pending:Save|null=null
  let ticket=0

  function message(text:string,error=false){
    status.textContent=text
    status.classList.toggle('error',error)
    if(error)status.scrollIntoView({block:'nearest'})
  }
  function compare(next:Save|null){
    const after=next&&summary(next)
    const body=get<HTMLTableSectionElement>('tbody')
    get('thead th:last-child').hidden=!after
    body.replaceChildren()
    for(const key of Object.keys(before) as (keyof typeof before)[]){
      const row=body.insertRow()
      const head=document.createElement('th')
      head.scope='row';head.textContent=key;row.append(head)
      row.insertCell().textContent=before[key]
      if(after){
        row.insertCell().textContent=after[key]
        row.classList.toggle('changed',before[key]!==after[key])
      }
    }
  }
  function view(mode:'home'|'export'|'paste'|'preview',next:Save|null=null){
    ticket++
    pending=next
    const editing=mode==='paste'||mode==='export'
    get('.archive-summary').hidden=editing
    get('.archive-home').hidden=mode!=='home'
    get('.archive-warning').hidden=!next
    get('.archive-text').hidden=!editing
    get('.archive-actions').hidden=mode==='home'
    button('confirm').hidden=!next
    button('copy').hidden=mode!=='export'
    button('preview').hidden=mode!=='paste'
    button('cancel').textContent=mode==='export'?'完成':'取消'
    get('.archive-body').scrollTop=0
    message('')
    if(!editing)compare(next)
  }
  function preview(text:string){
    try{
      const next=previewSave(vault,text,!!current.extra)
      view('preview',next)
      // Enter after a file selection must never accept the replacement.
      button('cancel').focus({preventScroll:true})
    }catch(error){
      message(error instanceof Error?error.message:'無法辨識備份。',true)
    }
  }
  panel.onclick=e=>e.stopPropagation()
  panel.onkeydown=e=>{
    if(e.key==='Escape'&&!e.isComposing)return
    e.stopPropagation()
    if(e.key!=='Tab')return
    const first=button('back')
    const last=button(pending?'confirm':get('.archive-text').hidden?'paste':area.readOnly?'copy':'preview')
    if(e.shiftKey&&e.target===first){e.preventDefault();last.focus()}
    if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus()}
  }
  button('back').onclick=()=>{ticket++;close()}
  button('cancel').onclick=()=>{view('home');button('back').focus()}
  button('download').onclick=()=>{
    try{
      const blob=new Blob([vault.exportText(current)],{type:'application/json'})
      const link=document.createElement('a')
      link.download='void-chronicle-'+(current.extra?'v11-':'v10-')+new Date().toISOString().slice(0,10)+'.json'
      link.href=URL.createObjectURL(blob)
      try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
      message('已請瀏覽器下載備份。若找不到檔案，可改用備份文字。')
    }catch{message('無法下載檔案，請改用備份文字。',true)}
  }
  button('export').onclick=()=>{
    try{area.value=vault.exportText(current)}
    catch{message('無法產生備份文字。',true);return}
    view('export')
    get('label').textContent='請複製完整文字，另存到安全的地方。'
    area.readOnly=true
    area.focus();area.select()
  }
  button('copy').onclick=async()=>{
    const id=ticket
    try{
      await navigator.clipboard.writeText(area.value)
      if(id===ticket)message('已複製備份文字。')
    }catch{
      if(id!==ticket||!host.contains(panel))return
      area.focus();area.select()
      message('已選取完整備份，請手動複製。')
    }
  }
  button('paste').onclick=()=>{
    view('paste')
    get('label').textContent='貼上完整備份文字，預覽後再決定是否匯入。'
    area.readOnly=false;area.value='';area.focus()
  }
  button('preview').onclick=()=>preview(area.value)
  button('file').onclick=()=>{ticket++;message('');file.value='';file.click()}
  file.onchange=async()=>{
    const selected=file.files?.[0]
    if(!selected)return
    const id=++ticket
    message('正在讀取備份…')
    try{
      const text=await selected.text()
      if(id===ticket&&host.contains(panel))preview(text)
    }catch{
      if(id===ticket&&host.contains(panel))message('無法讀取檔案，請重新選擇或貼上備份文字。',true)
    }
  }
  button('confirm').onclick=()=>{
    if(!pending||!host.contains(panel))return
    if(replace(pending)){pending=null;close()}
  }
  view('home')
  button('back').focus({preventScroll:true})
}
