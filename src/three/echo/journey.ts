import {bank,begin,chooseSigil,decide,eventFor,finishRoom,freshSave,isEnd,isRoom,makeDuel,readSave,
  recovery,redraw,retreat,returnToTown,rooms,type Save,type Run} from './adventure'
import {Duel} from './combat'
import {Field} from './field'
import {renderJourney,type JourneyView} from './journeyUI'
import {showFacility} from './facilities'
import {showArchive} from './archive'
import {Vault} from './vault'
import {createTown,type Place} from './town'
import type {createStage} from './stage'
import {ui} from './hud'

type Stage=Awaited<ReturnType<typeof createStage>>
type MenuEntry=[name:string,action:(()=>void)|string|null]

function view(r:Run):JourneyView{
  const {step,deep,route,hp,reward}=r
  const {gold,shards}=reward
  const base={deep,route,hp,gold,shards,stats:[]}
  if(step==='event')return {...base,kind:'event',...eventFor(r)}
  if(step==='fork1'||step==='fork2'){
    const first=step==='fork1'
    return {...base,kind:'fork',title:first?'迴廊的岔路':'鐘樓上的抉擇',
      description:first?'兩條路都通往鐘樓。穿越守軍，或循著異光尋找機遇。':'穿過最後一道封印，深淵鑄王就在另一端。',
      choices:first?[
        {title:'沉沒迴廊',detail:'迎戰巡邏隊，另得 10 金幣、2 星砂，也可搜索寶箱。'},
        {title:'神秘事件',detail:'跟隨異光，做出選擇。你可能獲得資源或回復生命。'},
      ]:[
        {title:'精英討伐',detail:'擊敗精英盾衛和護衛，另得 25 金幣、3 星砂。'},
        {title:'雙星機關',detail:'和四秒前的自己同時踩住雙盤，取得 3 星砂。'},
      ]}
  }
  const kind=step==='won'?'won':step==='lost'?'lost':'retreat'
  return {...base,kind,title:kind==='won'?'深淵鑄王已殞落':kind==='lost'?'星火熄滅':'重返聖所',
    description:kind==='won'?(deep?'深層星核重燃。緋焰外觀已可在鐵匠鋪換裝。':'燼星門已開啟。回到聖所後，在鐵匠鋪旁挑戰深層。'):
      kind==='lost'?'殘響帶回了你的戰利品。回城鍛造武器，再次挑戰。':'已完成房間的戰利品會一起帶回聖所。',
    stats:[['擊倒',reward.kills],['共鳴',reward.syncs],['處決',r.executions],['寶箱',reward.chests],
      ['完美格擋',r.counters],['耗時',Math.floor(r.seconds/60)+'分'+Math.floor(r.seconds%60)+'秒']],
    choices:[{title:'領取戰利品，返回聖所',detail:r.potion?'未使用的星藥將退回藥袋。':'回城後可在委託板領取任務獎勵。'}]}
}

export function createJourney(stage:Stage,showDuel:(g:Duel)=>void,settings:(close:()=>void)=>void){
  const root=ui('root'),host=ui('cover'),vault=new Vault<Save>(readSave)
  let screen:'town'|'duel'|'route'='town'
  let save=freshSave(),temporary=false
  let back:(()=>void)|null=null
  let pick:((index:number)=>void)|null=null
  const town=createTown(stage,()=>screen==='town'&&host.hidden,visit)
  const toast=document.createElement('div')
  toast.id='notice';toast.role='status';toast.hidden=true;root.append(toast)
  let timer=0
  function notify(message:string){
    toast.textContent=message;toast.hidden=false
    clearTimeout(timer)
    timer=window.setTimeout(()=>{toast.hidden=true},3200)
  }
  function overlay(show:boolean,close:(()=>void)|null=null){
    back=close;pick=null
    town.clear()
    host.hidden=!show;host.replaceChildren();host.scrollTop=0
    toast.hidden=true
    for(const el of Array.from(root.children)){
      if(el instanceof HTMLElement&&el!==host&&el!==toast)el.inert=show
    }
  }
  function menu(title:string,body:string,rows:MenuEntry[],close:(()=>void)|null=home){
    overlay(true,close)
    const box=document.createElement('article')
    box.className='home-menu'
    box.innerHTML='<small>VOID CHRONICLE II　/　10.9</small><h2></h2><p></p>'
    box.querySelector('h2')!.textContent=title
    box.querySelector('p')!.textContent=body
    for(const [name,action] of rows){
      const btn=document.createElement(typeof action==='string'?'a':'button')
      if(btn instanceof HTMLAnchorElement)btn.href=action as string
      else if(typeof action==='function')btn.onclick=e=>{e.stopPropagation();action()}
      else btn.disabled=true
      btn.textContent=name
      box.append(btn)
    }
    if(close){
      const cancel=document.createElement('button')
      cancel.className='back-link';cancel.textContent='返回'
      cancel.onclick=e=>{e.stopPropagation();close()}
      box.append(cancel)
    }
    host.append(box)
    box.querySelector<HTMLElement>('button:enabled,a')?.focus({preventScroll:true})
  }
  function home(){
    screen='town'
    root.classList.add('town');root.classList.remove('preview')
    overlay(false);town.refresh(save)
    ui('archive').title=temporary?'暫存模式，請手動匯出':'管理存檔'
    root.classList.toggle('temporary',temporary)
  }
  // Only publish a validated copy after successful persistence. Keep the
  // object identity used by an open shop, and never save over another tab.
  function replace(next:Save){
    const checked=readSave(next)
    if(!temporary)vault.save(checked)
    Object.assign(save.profile,checked.profile)
    save.run=checked.run;save.style=checked.style
    town.refresh(save)
  }
  function change(edit:(next:Save)=>void,done:()=>void){
    const next=structuredClone(save)
    try{edit(next);readSave(next)}
    catch(error){
      screen='route'
      menu('進度無法更新',(error as Error).message+' 上次的進度仍可從星門繼續。',[['回到聖所',home]],null)
      return
    }
    // A retry must not replay a room transition or charge the player twice.
    function commit(){
      try{replace(next)}
      catch(error){
        screen='route'
        menu('未能儲存進度',(error as Error).message+' 原存檔保持不變。可改為暫存模式，回城後手動匯出。',
          [['重試寫入',commit],['暫存本局，不寫入本機',()=>{temporary=true;commit()}],
            ['重新載入本機存檔',()=>location.reload()]],null)
        return
      }
      done()
    }
    commit()
  }
  function visit(place:Place){
    if(place==='menu'){
      menu('星界聖所','點選標記或走近按 E。1 至 4 開啟設施，5 開啟星門，通關後按 6 開啟燼星門。'+
        (temporary?'暫存模式中，離開網頁前請手動匯出備份。':'每間房入口和每次選擇會自動存檔。')+'速玩與練習獨立於地城。',[
        [save.run?'查看遠征':'開啟星門',gate],['存檔與備份',()=>visit('archive')],
        ['畫面與音效',()=>{overlay(true);settings(home)}],
        ['破勢試煉　·　新戰鬥試玩','?v=10&mode=clash'],
        ['三關速玩','?v=10&mode=trial'],['鑄王練習','?v=10&mode=practice'],
        ['模型檢視','?v=10&view=models&model=twin'],['返回遺跡戰線','?'],
      ])
    }else if(place==='gate')gate()
    else if(place==='ember')emberGate()
    else if(place==='archive'){
      overlay(true,home)
      showArchive(host,vault,save,next=>{
        try{replace(next);return true}
        catch(error){notify((error as Error).message);return false}
      },home,temporary)
    }else{
      overlay(true,home)
      showFacility(host,place,save.profile,edit=>{
        if(save.run){notify('遠征尚未結束。請先在星門繼續或撤離結算。');return false}
        const copy=structuredClone(save)
        edit(copy.profile)
        try{replace(copy);return true}
        catch(error){notify((error as Error).message);return false}
      },home,!!save.run)
    }
  }
  function start(deep:boolean){
    const seed=Math.floor(Math.random()*0x100000000)
    change(s=>begin(s,deep,seed),resume)
  }
  function emberGate(){
    if(save.run){gate();return}
    if(!save.profile.wins)return
    menu('燼星地城','深層守軍重新佈陣，雙盤錯位，鑄王會先以震地攻擊。首領獎勵加倍，首次擊敗鑄王可解鎖緋焰外觀。'+
      (save.profile.potions?'將自動帶上 1 瓶星藥。':'建議先到星市備妥星藥。'),[
      ['進入深層',()=>start(true)],
    ])
  }
  function gate(){
    const r=save.run
    if(r){
      const rows:MenuEntry[]=[[isEnd(r.step)?'查看結算':'繼續遠征',resume]]
      if(!isEnd(r.step))rows.push(['撤離結算',()=>confirmRetreat(gate)])
      menu(rooms[r.step],(r.deep?'深層':'常層')+'　·　生命 '+r.hp+' / 120　·　已獲 '+r.reward.gold+' 金幣、'+r.reward.shards+' 星砂。遠征結束後可領獎及整備。',rows)
    }else{
      menu('穿越星門','穿過兩道岔路，征討深淵鑄王。擊倒敵人後可繼續搜索箱桶，或直接離開房間。'+
        (save.profile.potions?'本次將自動帶上 1 瓶星藥。':'星市可購買瀕死時自動使用的星藥。'),[
        ['常層　·　溺鐘地城',()=>start(false)],
        [save.profile.wins?'深層　·　燼星地城':'深層　·　擊敗常層鑄王後開啟',save.profile.wins?emberGate:null],
      ])
    }
  }
  function confirmRetreat(cancel:()=>void,g?:Duel){
    screen='route'
    const details=g?.exploring?'本房已清場，戰利品也會帶回。本局星印將會消失。':'保留已完成房間的戰利品。本房間進度與本局星印將會消失。'
    menu('撤離遠征？',details,[
      ['確認撤離',()=>change(s=>{if(g)returnToTown(s,g);retreat(s)},resume)],
    ],cancel)
  }
  function resume(){
    const r=save.run!
    if(isRoom(r.step)||r.step==='choice1'||r.step==='choice2'){
      const g=isRoom(r.step)?makeDuel(save):new Duel(r.seed,save.style)
      if(r.step==='choice1'||r.step==='choice2'){
        g.wave=r.step==='choice1'?0:1
        g.field=new Field(g.wave?'tower':'chapel',r.seed)
        g.mode='choice';g.health=r.hp;g.recovery=recovery(save)
        g.redrawn=r.redrawn;g.choices=[...r.choices];g.active=new Set(r.active)
      }
      screen='duel'
      root.classList.remove('town')
      overlay(false)
      showDuel(g)
      return
    }
    screen='route'
    overlay(true,home)
    const data=view(r)
    const act=(index:number)=>{
      if(screen!=='route'||r!==save.run||!data.choices[index]||data.choices[index].disabled)return
      if(isEnd(r.step))change(bank,()=>{
        home()
        notify('帶回 '+r.reward.gold+' 金幣、'+r.reward.shards+' 星砂')
      })
      else change(s=>decide(s,index),resume)
    }
    pick=act
    renderJourney(host,data,act,home)
  }
  window.addEventListener('keydown',e=>{
    if(host.hidden||e.repeat||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
    if(e.code==='Escape'&&back){e.preventDefault();back()}
    else if(pick&&/^[123]$/.test(e.key)){e.preventDefault();pick(Number(e.key)-1)}
  })
  try{save=vault.load()??freshSave();home()}
  catch(error){
    root.classList.add('town')
    menu('本機進度未載入',(error as Error).message+' 原檔會保留。選擇暫存模式後，可在存檔選單匯入備份並手動匯出。',[
      ['暫存模式，不覆蓋原檔',()=>{temporary=true;home()}],['重新載入',()=>location.reload()],
      ['三關速玩','?v=10&mode=trial'],
    ],null)
  }
  return {
    get fighting(){return screen==='duel'},
    draw(dt:number){if(screen==='town')town.draw(dt)},
    finish(g:Duel){change(s=>finishRoom(s,g),resume)},
    choose(id:number){change(s=>chooseSigil(s,id),resume)},
    reroll(){change(redraw,resume)},
    suspend(g:Duel){change(s=>returnToTown(s,g),()=>{
      home()
      notify((temporary?'本頁暫存，關閉前請匯出。':'進度已保留。')+'再進星門可從「'+rooms[save.run!.step]+'」繼續。')
    })},
    retreat(g:Duel,cancel:()=>void){confirmRetreat(()=>{screen='duel';back=null;cancel()},g)}
  }
}
