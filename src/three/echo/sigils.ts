// Affinity governs the draft, never whether an owned sigil works. The first
// twelve entries keep their original indexes for existing replays and tests.
export const SYNC_TICKS={blade:27,shift:27,focus:42} as const
export type EchoStyle=keyof typeof SYNC_TICKS
export const pathInfo={
  blade:{
    name:'劍聖',skill:'斷空',summary:'完美格擋接重斬，環斬掃敵',
    detail:'完美格擋後，下一劍直接使出強化第三劍。斷空橫掃身邊 3.5 米內的敵人，造成 70 傷害。',
  },
  shift:{
    name:'殘響',skill:'換位',summary:'和殘響換位，分身沿原路出劍',
    detail:'與殘響交換位置，至少無敵 0.2 秒。藍色殘響會平移路線，翠色分身沿原路重演餘下劍擊，造成殘響一半的基礎傷害。',
  },
  focus:{
    name:'時空',skill:'回溯',summary:'減慢敵人，回溯並留下定時爆炸',
    detail:'召喚時敵人與箭矢減速一半，至少持續 2 秒。回到召喚前兩秒的位置，離開處在 0.8 秒後爆炸，對 3 米內的敵人造成 64 傷害。',
  },
} as const

export function isStyle(id:unknown):id is EchoStyle{
  return id==='blade'||id==='shift'||id==='focus'
}

type School=EchoStyle|'common'
const catalog={
  ember: ['餘燼','每次擊倒敵人，回復 12 點生命。','common'],
  binary: ['雙星','殘響傷害從 75% 提升至 150%。','shift'],
  feather: ['輕羽','翻滾冷卻縮短至 0.52 秒。','common'],
  dawn: ['破曉','第三劍的傷害加倍。','blade'],
  mirror: ['銀鏡','完美格擋回復 16 點生命。','blade'],
  night: ['長夜','減少 30% 所受傷害。','common'],
  beam: ['星芒','所有斬擊的攻擊距離增加 0.8 米。','common'],
  corona: ['日冕','完美格擋時對周圍 3.8 米內的敵人造成 60 傷害。','blade'],
  chase: ['追光','移動速度提高 30%。','common'],
  vow: ['誓約','選取時立即回復所有生命。','common'],
  reflux: ['逆流','殘響結束後立即可以再次召喚。','shift'],
  lastHour: ['終刻','生命低於一半時，劍擊傷害提高 70%。','focus'],

  shelter: ['星幕','每一戰抵銷第一次受到的傷害。','common'],
  rebirth: ['不滅','每一戰首次受到致命傷時，保留 1 點生命並無敵 2 秒。','common'],
  comet: ['彗尾','翻滾後本體的下一劍額外造成 24 傷害。','common'],
  zenith: ['天頂','生命至少有四分之三時，劍擊傷害提高 35%。','common'],

  watch: ['守望','格擋的冷卻縮短至 0.75 秒。','blade'],
  rebound: ['回鋒','完美格擋後，立即可以再次翻滾。','blade'],
  tempered: ['百鍊','完美格擋的反擊傷害從 52 提升至 92。','blade'],
  harvest: ['歸鞘','本體第三劍每擊中一名敵人，回復 6 點生命。','blade'],
  sundering: ['裂甲','本體第三劍可從正面擊破盾衛的盾牌。','blade'],
  falcon: ['隼擊','施展流派技後，下一劍直接使出強化第三劍。','blade'],
  resolve: ['定心','完美格擋的判定從 0.32 秒延長至 0.42 秒。','blade'],

  chord: ['和弦','共鳴與夾擊各再追加 22 傷害。','shift'],
  harmony: ['同調','共鳴的有效間隔延長 0.25 秒。','shift'],
  fountain: ['泉眼','每次召喚殘響，回復 18 點生命。','shift'],
  veil: ['幻身','施展流派技時，至少獲得 0.65 秒無敵。','shift'],
  cross: ['交星','每次夾擊，回復 20 點生命。','shift'],
  passage: ['渡影','共鳴時立即清除格擋與翻滾的冷卻。','shift'],
  finale: ['絕唱','重演結束時，主殘響對身邊 3 米內的敵人造成 54 傷害。','shift'],
  crescendo: ['疊浪','所有殘響的第三劍再額外造成 30 傷害。','shift'],

  winter: ['冬至','召喚時讓敵人與箭矢減速一半，持續 1.5 秒。時空流派改為 3.5 秒。','focus'],
  mine: ['星雷','翻滾起點在 0.8 秒後爆炸，對 2 米內的敵人造成 24 傷害。','focus'],
  aftershock: ['餘震','施展流派技 1.2 秒後，落腳處爆炸，對 3 米內的敵人造成 52 傷害。','focus'],
  frost: ['寒潮','受傷時，敵人與箭矢減速一半，持續 1.5 秒。','focus'],
  stillness: ['止水','完美格擋時，敵人與箭矢減速一半，持續 1 秒。','focus'],
  rupture: ['裂時','共鳴後 0.6 秒，命中處爆炸，對 2.5 米內的敵人造成 32 傷害。','focus'],
  eclipse: ['月蝕','重演期間本體所受傷害減半。','focus'],
  aurora: ['極光','施展流派技時，回復 25 點生命。','focus'],
  wake: ['復刻','召喚時在殘響起點留下印記，1 秒後對 4 米內的敵人造成 70 傷害。','focus'],
} as const satisfies Record<string,readonly [string,string,School]>

export const relics=Object.values(catalog)
export const sigil=Object.fromEntries(Object.keys(catalog).map((key,id)=>[key,id])) as Record<keyof typeof catalog,number>

type DraftState={seed:number;wave:number;style:EchoStyle;active:ReadonlySet<number>}

// A small seeded stream per draw. Combat and UI never advance the draft RNG.
export function draft({seed,wave,style,active}:DraftState,needsHealing:boolean,rejected:readonly number[]=[]){
  let state=(seed|0)^Math.imul(wave+1,0x9e3779b9)^(rejected.length?0x85ebca6b:0)
  function pick(pool:number[]){
    state=state+0x6d2b79f5|0
    let n=Math.imul(state^(state>>>15),1|state)
    n^=n+Math.imul(n^(n>>>7),61|n)
    return pool[Math.floor(((n^(n>>>14))>>>0)/4294967296*pool.length)]
  }
  const native:number[]=[],common:number[]=[],other:number[]=[]
  relics.forEach(([,,school],id)=>{
    if(active.has(id)||rejected.includes(id))return
    // The forge has no shield or adds. A full heal is redundant if the
    // ordinary intermission recovery will already fill the life bar.
    if(wave===1&&(id===sigil.sundering||id===sigil.ember))return
    if(!needsHealing&&id===sigil.vow)return
    const pool=school===style?native:school==='common'?common:other
    pool.push(id)
  })
  return [pick(native),pick(common),pick(other)]
}
