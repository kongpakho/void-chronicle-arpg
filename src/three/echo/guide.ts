import {rooms,type Save} from './adventure.ts'
import {boosts,context,expeditionName,roomTitle} from './campaign.ts'
import {storyGoal,type Story} from './story.ts'
import {bountyGoal,type Contracts} from './contracts.ts'
import {bonuses} from './progression.ts'
import {points,type Mastery} from './mastery.ts'
import {describeBoost,type Gear} from './gear.ts'
import type {Panel} from './expansion.ts'
import {arts} from './astral.ts'
import {weapons} from './weapons.ts'
import type {Arsenal} from './arsenal.ts'
import {techniqueFor,type Techniques} from './techniques.ts'

export function guide(save:Save,page:string):Panel{
  const {profile,run}=save
  const ctx=context(save),data=ctx.extra.data
  const breaking=ctx.extra.combat==='break'
  const inventory=data.gear as Gear,m=data.mastery as Mastery
  const arm=data.arsenal as Arsenal,weapon=weapons[arm.equipped]
  const skill=data.techniques as Techniques,slot=skill.selected[arm.equipped]
  const move=techniqueFor(arm.equipped,slot,skill.ranks[arm.equipped][slot])
  const free=points(m)-m.ranks.reduce((a,b)=>a+b,0)
  const base=bonuses(profile),plus=boosts(save)
  const total=describeBoost({power:base.power+plus.power,guard:base.guard+plus.guard,
    sync:base.sync+plus.sync,heal:base.heal+plus.heal})
  if(page==='learn')return {
    title:'第一場戰鬥',intro:'進入禮拜堂後，先選流派，再移動開戰。任何時候都能按暫停查看操作。',
    rows:[
      {title:'繞到石柱背後',detail:'按住方向鍵或 WASD 移動，也能點地面或拖曳搖桿。石柱能擋箭。紅色預警快滿時按 K 格擋，或按空白鍵翻滾。'},
      {title:breaking?'看準破勢時機':'打完第三劍',detail:breaking?
        '按住 J 連斬，長按 L 蓄力再放開。削盡敵人架勢後，靠近輕按 L 追斬。觸控時用「重擊」代替 L。':
        '按住 J 打出三連斬。完美格擋後立刻反擊，劍聖會直接打出強化第三劍。'},
      {title:'與四秒前的自己夾擊',detail:'先用 C 或 X 攻擊，再繞到敵人另一側。記滿四秒後，按住 E 看落點，放開重演。趁分身命中時出手夾擊，按 F 施放流派技能。'},
      {title:weapon.name+' · '+weapon.skill,tag:'C　冷卻 '+weapon.cd+' 秒',detail:weapon.detail+'回聖所後可在武器庫換武器。'},
      {title:'主動技 · '+move.name,tag:'X　冷卻 '+move.cd+' 秒',detail:move.detail+'普攻連中 '+move.threshold+' 次，1.2 秒內接招可強化。'},
      {title:'終極技 · '+techniqueFor(arm.equipped,3).name,tag:'V　100 能量',detail:'命中與格擋可蓄能，每次進入新房間重新累積。練習場開戰時能量已滿。'},
      ...Object.values(arts).map((a,i)=>({title:['劍聖','殘響','時空'][i]+' · '+a.name,tag:'R　冷卻 '+a.cd+' 秒',detail:a.detail})),
      {title:'把戰利品帶回來',detail:'清場後可搜索木箱，再按 Q 前進。中途暫停可存檔回城。若想提前領取裝備，選擇撤離結算，已完成的房間仍會計入。'},
    ],actions:[{label:'回到出發準備',page:''}]
  }
  return {
    title:'出發準備',
    intro:run?'先完成或撤離這趟遠征。手冊仍可查閱，回城結算後就能更換裝備、戰鬥模式及領獎。':
      !profile.wins?'挑戰溺鐘地城的五站，打倒深淵鑄王。第一間清場就能在結算時取得裝備。':
      !profile.deepWins?'燼星門已開啟。挑戰深層解鎖迴星塔，或前往霜潮遺跡追蹤潮聲。':'深層已通關。前往迴星塔挑戰下一層，或到霜潮遺跡刷新討伐紀錄。',
    rows:[
      {title:run?expeditionName(save)+' · '+(roomTitle(save)||rooms[run.step]):'星門',tag:run?'進行中':profile.wins?'已通關 '+profile.wins+' 次':'挑戰常層',
        detail:run?'生命 '+run.hp+'／120　·　已完成 '+run.route.length+' 站':bountyGoal(data.contracts as Contracts,ctx),
        actions:[{label:run?'查看遠征':'選擇地城',page:'@gate',primary:true},...run?[]:[{label:'懸賞詳情',page:'@contracts'}]]},
      {title:weapon.name+' +'+arm.levels[arm.equipped],tag:'C　'+weapon.skill,detail:weapon.detail,
        actions:[{label:'武器庫與試用',page:'@arsenal'},{label:'技能研習',page:'@techniques'},{label:'裝備進化',page:'@evolution'}]},
      {title:'蝕月地城',tag:'五首領連戰',detail:'從鎖月典獄長到蝕日君王。可先查看各階段招式，或單獨練習。',actions:[{label:'首領與挑戰',page:'@eclipse'}]},
      {title:'戰鬥模式',tag:breaking?'破勢':'經典',
        detail:breaking?'蓄力重劈、精準閃避、破勢追斬。沿用遠征的星印與天賦。':'使用連斬、格擋、翻滾與四秒殘響，保留原本的戰鬥節奏。',
        actions:[{label:'操作教學',page:'learn'},{label:breaking?'切換至經典':'切換至破勢',command:breaking?'classic':'break'}]},
      {title:'行者等級 '+(points(m)+1),tag:free?'可分配 '+free+' 點':inventory.items.length+' 件裝備',
        detail:total==='尚無裝備加成'?'累積遠征經驗，解鎖專精點數。':'含武器、星盤與手冊加成　'+total,
        actions:[{label:'查看背包',page:'@gear'},{label:'分配專精',page:'@mastery'}]},
      {title:'歸航鐘',...storyGoal(data.story as Story,ctx),actions:[{label:'閱讀主線',page:'@story'}]},
    ]
  }
}
