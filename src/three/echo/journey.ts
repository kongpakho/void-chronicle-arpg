import {bank,begin,chooseSigil,decide,eventFor,finishRoom,freshSave,freshV11,isEnd,isRoom,makeDuel,readSave,
  recovery,redraw,retreat,returnToTown,rooms,type Save,type Run} from './adventure'
import {Duel} from './combat'
import {Field} from './field'
import {renderJourney,type JourneyView} from './journeyUI'
import {showFacility} from './facilities'
import {showArchive} from './archive'
import {gameVault} from './saves'
import {command,expeditionName,roomTitle} from './campaign'
import {handbook} from './handbook'
import type {Trail} from './expansion'
import type {Gear} from './gear'
import {reefRooms} from './reef'
import {spireRooms,type Spire} from './spire'
import {eclipseBosses} from './eclipse'
import {baseURL,edition,v11} from './version'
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

function journeyView(s:Save){
  const r=s.run!,data=view(r)
  if(!s.extra||s.extra.trail==='standard')return data
  if(s.extra.trail==='eclipse'){
    data.names=Object.fromEntries(['chapel','skirmish','tower','elite','forge'].map((key,i)=>[key,eclipseBosses[i].title]))
    data.location='蝕月地城'
    if(data.kind==='won'){
      data.title='蝕日君王已殞落'
      data.description='五座月印已全部解除。回到聖所結算，查看首領戰績。'
    }
    return data
  }
  const reef=s.extra.trail==='reef'
  const floor=(s.extra.data.spire as Spire).cleared+1
  data.names=reef?reefRooms:spireRooms
  data.location=reef?'霜潮遺跡':'迴星塔　'+floor+'F'
  if(data.kind==='fork'){
    const first=r.step==='fork1'
    data.title=first?'前路分岔':'最後的封印'
    data.description=first?'穿過守軍或尋找奇遇，兩條路都會抵達'+data.names.tower+'。':
      '擊敗守軍或解開雙盤，前往'+data.names.forge+'。'
    data.choices[0].title=first?data.names.skirmish!:data.names.elite!
    if(!first)data.choices[1].title=data.names.puzzle!
  }else if(data.kind==='won'){
    data.title=reef?'霜潮領主已殞落':'迴星塔　'+floor+'F 通過'
    data.description=reef?'潮水退去。回到聖所領取遺跡獎勵，查看最佳討伐時間。':'領取樓層獎勵後，便能挑戰下一層。'
  }
  return data
}

export function createJourney(stage:Stage,showDuel:(g:Duel)=>void,settings:(close:()=>void)=>void){
  const root=ui('root'),host=ui('cover'),vault=gameVault(v11)
  let screen:'town'|'duel'|'route'='town'
  let save=v11?freshV11():freshSave(),temporary=false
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
    box.innerHTML='<small>VOID CHRONICLE II　/　'+edition+'</small><h2></h2><p></p>'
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
    stage.resetPhysics?.()
    screen='town'
    delete root.dataset.trail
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
    if(checked.extra)save.extra=checked.extra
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
  function book(initial='guide'){
    if(!save.extra)return
    overlay(true,home)
    back=handbook(host,save,{
      close:home,gate,depart:trail=>start(false,trail),
      apply(id,action,done){
        let message=''
        change(s=>{message=command(s,id,action)},()=>done(message))
      }
    },initial)
  }
  function visit(place:Place){
    if(place==='book')book()
    else if(place==='menu'){
      menu('星界聖所','點選標記或走近按 E。1 至 4 開啟設施，5 開啟星門，通關後按 6 開啟燼星門。'+
        (temporary?'暫存模式中，離開網頁前請手動匯出備份。':'每間房入口和每次選擇會自動存檔。')+'速玩與練習獨立於地城。',[
        [save.run?'查看遠征':'開啟星門',gate],
        v11?['行者手冊　·　整備與戰誌',()=>book()]:['前往新版星界聖所','?v=11'],
        ['存檔與備份',()=>visit('archive')],
        ['畫面與音效',()=>{overlay(true);settings(home)}],
        ['破勢試煉　·　三場決鬥',baseURL+'&mode=clash'],
        ...(v11?[['槍兵陪練　·　重擊與擊飛',baseURL+'&mode=practice&boss=6&weapon=greatsword'] as MenuEntry]:[]),
        ['三關速玩',baseURL+'&mode=trial'],[v11?'鑄王練習　·　星技與傳說套裝試用':'鑄王練習',baseURL+'&mode=practice'],
        ['模型檢視',baseURL+'&view=models&model=twin'],
        v11?['前往 v10.9 星界聖所','?v=10']:['返回遺跡戰線','?'],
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
  function start(deep:boolean,trail:Trail='standard'){
    const seed=Math.floor(Math.random()*0x100000000)
    change(s=>begin(s,deep,seed,trail),resume)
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
      menu(roomTitle(save)||rooms[r.step],(v11?expeditionName(save):r.deep?'深層':'常層')+'　·　生命 '+r.hp+' / 120　·　已獲 '+r.reward.gold+' 金幣、'+r.reward.shards+' 星砂。遠征結束後可領獎及整備。',rows)
    }else{
      const rows:MenuEntry[]=[
        ['常層　·　溺鐘地城',()=>start(false)],
        [save.profile.wins?'深層　·　燼星地城':'深層　·　擊敗常層鑄王後開啟',save.profile.wins?emberGate:null],
      ]
      if(save.extra)rows.push(
        [save.profile.wins?'霜潮遺跡':'霜潮遺跡　·　通關常層後開啟',()=>book('reef')],
        [save.profile.deepWins?'迴星塔':'迴星塔　·　通關深層後開啟',()=>book('spire')],
        ['蝕月地城　·　五首領連戰',()=>book('eclipse')],
        ['行者手冊　·　'+(save.extra.combat==='break'?'破勢':'經典')+'戰鬥',()=>book()]
      )
      menu('穿越星門','穿過兩道岔路，征討深淵鑄王。擊倒敵人後可繼續搜索箱桶，或直接離開房間。'+
        (save.profile.potions?'本次將自動帶上 1 瓶星藥。':'星市可購買瀕死時自動使用的星藥。'),rows)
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
        if(save.extra&&save.extra.trail!=='standard'){
          const origin={...save,run:{...r,step:g.field.kind}}
          g.roomTitle=roomTitle(origin);g.expeditionName=expeditionName(origin)
        }
        g.mode='choice';g.health=r.hp;g.recovery=recovery(save)
        g.redrawn=r.redrawn;g.choices=[...r.choices];g.active=new Set(r.active)
      }
      screen='duel'
      if(save.extra)root.dataset.trail=save.extra.trail
      root.classList.remove('town')
      overlay(false)
      showDuel(g)
      return
    }
    screen='route'
    overlay(true,home)
    const data=journeyView(save)
    const act=(index:number)=>{
      if(screen!=='route'||r!==save.run||!data.choices[index]||data.choices[index].disabled)return
      if(isEnd(r.step)){
        let notes:string[]=[]
        const firstId=(save.extra?.data.gear as Gear|undefined)?.nextId
        change(s=>{notes=bank(s)},()=>{
          home()
          if(firstId!==undefined&&save.extra){
            const kept=(save.extra.data.gear as Gear).items.filter(item=>item.id>=firstId)
            town.reward(Math.max(0,...kept.map(item=>item.rarity)))
          }
          const base='帶回 '+r.reward.gold+' 金幣、'+r.reward.shards+' 星砂'
          if(!v11||!notes.length){notify(base);return}
          menu('遠征收穫',[base,...notes].join('　·　'),[
            ['查看裝備',()=>book('gear')],['回顧戰誌',()=>book('journal')],['行者專精',()=>book('mastery')]
          ])
        })
      }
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
  try{save=vault.load()??save;home()}
  catch(error){
    root.classList.add('town')
    menu('本機進度未載入',(error as Error).message+' 原檔會保留。選擇暫存模式後，可在存檔選單匯入備份並手動匯出。',[
      ['暫存模式，不覆蓋原檔',()=>{temporary=true;home()}],['重新載入',()=>location.reload()],
      ['三關速玩',baseURL+'&mode=trial'],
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
      notify((temporary?'本頁暫存，關閉前請匯出。':'進度已保留。')+'再進星門可從「'+(roomTitle(save)||rooms[save.run!.step])+'」繼續。')
    })},
    retreat(g:Duel,cancel:()=>void){confirmRetreat(()=>{screen='duel';back=null;cancel()},g)}
  }
}
