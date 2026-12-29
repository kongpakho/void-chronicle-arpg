import {emptyReward,grant} from './progression.ts'
import type {Action,Context,Feature,Panel,Row} from './expansion.ts'

type Lead='knot'|'shield'
type Vow='shore'|'sea'
export type Story={
  chapter:number // number of conversations concluded, also the reward cursor
  lead:Lead|null
  vow:Vow|null
  returned:boolean
}

function read(raw:unknown):Story{
  const s=raw as Story
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==4||
    !['chapter','lead','vow','returned'].every(k=>Object.hasOwn(s,k))||
    !Number.isInteger(s.chapter)||s.chapter<0||s.chapter>4||
    (s.chapter===0?s.lead!==null:s.lead!=='knot'&&s.lead!=='shield')||
    (s.chapter<3?s.vow!==null:s.vow!=='shore'&&s.vow!=='sea')||
    typeof s.returned!=='boolean'||(s.chapter!==3&&s.returned!==(s.chapter===4)))
    throw new Error('歸航鐘的章節與抉擇不符。')
  return {...s}
}

type Reply={label:string;command:string;confirm?:string;lead?:Lead;vow?:Vow}
type Chapter={
  title:string;speaker:string;line:string
  goal:string;hint:string;progress:[number,number]
  answer:string;replies:Reply[];gold:number;shards:number
}

// The first three clues can be found before meeting the speaker. The last
// voyage must follow the player's vow, including for a returning v10 hero.
function chapters(s:Story,{profile:p}:Context):Chapter[]{
  const knot=s.lead==='knot',shore=s.vow==='shore'
  return [
    {
      title:'一　水下的兩聲鐘',speaker:'引路人 維恩',
      line:'「夜裡，禮拜堂又響了兩聲鐘，隔了整整四秒。第一聲是渡船問路，第二聲是岸上應答。可我們的鐘早沉了。」',
      goal:'遠征累計擊倒 3 名敵人',progress:[p.kills,3],
      hint:'從星門進入溺鐘地城。記滿四秒後施放殘響，和分身一同出劍。結算後回來找維恩。',
      answer:'「有人從水裡撈起一截鐘索和一面銅盾。船上打的結，岸上刻的紋。你想先查哪一樣？」',
      replies:[
        {command:'knot',lead:'knot',label:'拿鐘索去問蘿雅',confirm:'選定鐘索後，第二章要解開雙星機關。確定走這條路？'},
        {command:'shield',lead:'shield',label:'把銅盾交給奧林',confirm:'選定銅盾後，第二章要擊倒精英盾衛。確定走這條路？'},
      ],
      gold:15,shards:0,
    },
    knot?{
      title:'二　水手的結',speaker:'商人 蘿雅',
      line:'「尾端多繞半圈，是我妹阿澄的手法。她在末班船上敲鐘。看，兩個繩圈疊起來，和鐘樓那對星盤一模一樣。」',
      goal:'破解一次雙星機關',progress:[p.puzzles,1],
      hint:'失落鐘樓後選雙星機關。在一盤站滿四秒，移到另一盤，再放出殘響。',
      answer:'兩盤一齊亮起。鐘索在你掌心收緊，另一頭傳來一個女孩的聲音。「岸上有人嗎？我看不見燈。」',
      replies:[{command:'listen',label:'順著鐘聲去找奧林'}],gold:15,shards:2,
    }:{
      title:'二　盾上的名字',speaker:'鐵匠 奧林',
      line:'「這道裂痕我認得。鑄王把岸上的鐘熔成了一對盾，另一面在鐘樓守衛手裡。把兩面盾拼起來，還能讀到鐘上的字。」',
      goal:'擊倒一次精英盾衛',progress:[p.elites,1],
      hint:'失落鐘樓後選精英討伐。先繞柱避開遠攻，清掉護衛，再夾擊盾衛。',
      answer:'「阿澄。蘿雅的妹妹，每趟開船前都要在鐘上描一遍自己的名字。」奧林敲了敲盾。銅裡傳出一聲極輕的「岸上有人嗎？」',
      replies:[{command:'listen',label:'請奧林重鑄歸航鐘'}],gold:45,shards:0,
    },
    {
      title:'三　沒能落下的鐘槌',speaker:'鐵匠 奧林',
      line:'「末班船還困在那四秒裡。問路的一聲，還有它自己的回音。去深淵鑄爐取回鐘槌，我們得讓阿澄聽見真正的回答。」',
      goal:'通關一次地城',progress:[p.wins,1],
      hint:'穿過兩道岔路，擊敗深淵鑄王。轉階時離開腳下的熔印，領取戰利品後回城。',
      answer:'奧林將鐘槌放在你手心。「只夠鑄一口鐘。掛在岸上等她，還是帶到海上找她？」',
      replies:[
        {command:'shore',vow:'shore',label:'守岸　·　戰間回復 +2',confirm:'立誓守岸後，須再通關一次燼星地城。結局獲得戰間回復 +2，選定星印時生效。誓約無法更改。'},
        {command:'sea',vow:'sea',label:'出海　·　劍擊傷害 +2%',confirm:'立誓出海後，須再通關一次霜潮遺跡。結局獲得劍擊傷害 +2%。誓約無法更改。'},
      ],
      gold:20,shards:1,
    },
    {
      title:shore?'四　留一盞燈':'四　逆著潮聲',speaker:'商人 蘿雅',
      line:shore?'「岸上的鐘掛好了。燈塔還缺一簇不怕海風的火，能替我從燼星深處帶回來嗎？」':
        '「把鐘綁在船頭吧。霜潮領主一掀浪，海面就會回到剛才的模樣。你比誰都懂，該怎麼讓過去幫忙。」',
      goal:shore?'立誓後通關燼星地城':'立誓後通關霜潮遺跡',progress:[Number(s.returned),1],
      hint:shore?'從聖所的燼星門進入深層，擊倒鑄王後領取戰利品。':'在霜潮遺跡引回潮擊中領主。戰勝後領取戰利品，回來敲鐘。',
      answer:shore?'你點亮燈塔。遠處的渡船敲了一聲。你抓緊鐘索，數到第三秒。':
        '你將船駛過最後一道浪。兩艘船並肩時，你敲響了鐘。阿澄伸手接過纜繩。',
      replies:[{command:'ring',label:shore?'拉響岸鐘，接她回家':'領著渡船回港'}],gold:35,shards:2,
    },
  ]
}

function ending(s:Story):Row{
  return {
    title:s.vow==='shore'?'守岸人　·　戰間回復 +2':'領航人　·　劍擊傷害 +2%',
    tag:'永久加成',
    detail:(s.lead==='knot'?'阿澄替姊姊繫好披肩，尾端仍舊多繞半圈。':'阿澄在新鐘上描了一遍自己的名字，又把粉筆遞給奧林。')+
      (s.vow==='shore'?'天亮時，岸上多了一雙濕漉漉的小靴子。':'從此每班渡船出港，都有兩口鐘一前一後地響。'),
  }
}

export function storyGoal(s:Story,ctx:Context){
  const c=chapters(s,ctx)[s.chapter]
  if(!c)return {tag:'已完結',detail:'末班船已靠岸。翻開手記，回顧沿途的選擇。'}
  const [n,target]=c.progress
  return {tag:c.title,detail:n>=target?'目標已達成，與'+c.speaker+'對話。':c.goal+'（'+n+'／'+target+'）'}
}
function panel(s:Story,ctx:Context,page:string):Panel{
  const book=chapters(s,ctx)
  if(page==='log'){
    const rows=book.slice(0,s.chapter).map(c=>{
      const reply=c.replies.find(r=>(!r.lead||r.lead===s.lead)&&(!r.vow||r.vow===s.vow))!
      return {title:c.title,tag:reply.label,detail:c.line+' '+c.answer}
    })
    return {title:'歸航鐘手記',intro:'已走過的路與留下的話。',rows,actions:[{label:'返回主線',page:''}]}
  }
  const actions:Action[]=s.chapter?[{label:'回讀手記',page:'log'}]:[]
  const c=book[s.chapter]
  if(!c)return {title:'歸航鐘',intro:'終章　·　末班船靠岸',rows:[ending(s)],actions}
  const [n,need]=c.progress,ready=n>=need
  const rows:Row[]=[
    {title:c.speaker,detail:c.line},
    {title:c.goal,tag:ready?'已達成':'進行中',detail:ready?undefined:c.hint,progress:[Math.min(n,need),need]},
  ]
  if(ready){
    rows.push({title:c.gold+' 金幣'+(c.shards?'　·　'+c.shards+' 星砂':''),tag:'對話獎勵',
      detail:c.answer,actions:c.replies.map(({command,label,confirm})=>({command,label,confirm,disabled:!!ctx.run}))})
  }else if(!ctx.run){
    if(s.chapter<3)actions.unshift({label:'前往溺鐘地城',start:'standard',primary:true})
    else if(s.vow==='sea')actions.unshift({label:'前往霜潮遺跡',start:'reef',primary:true})
  }
  return {title:c.title,intro:ctx.run?'遠征結算後可繼續對話。':'歸航鐘　·　主線',rows,actions}
}

export const story:Feature<Story>={
  id:'story',title:'歸航鐘',summary:'追查水下的鐘聲，接回失蹤的末班渡船。',
  fresh:()=>({chapter:0,lead:null,vow:null,returned:false}),
  read,panel,
  act(s,ctx,command){
    if(ctx.run)throw new Error('請先結算遠征。')
    const c=chapters(s,ctx)[s.chapter]
    const reply=c?.replies.find(r=>r.command===command)
    if(!reply||c.progress[0]<c.progress[1])throw new Error('這段對話尚未開啟或已結束。')
    grant(ctx.profile,{...emptyReward(),gold:c.gold,shards:c.shards})
    if(reply.lead)s.lead=reply.lead
    if(reply.vow)s.vow=reply.vow
    s.chapter++
    return s.chapter===4?ending(s).title:'歸航鐘　·　'+chapters(s,ctx)[s.chapter].title
  },
  settle(s,{run,extra}){
    if(s.chapter!==3||s.returned||run?.step!=='won'||!run.reward.wins||!run.route.includes('forge'))return
    if(s.vow==='shore'?extra.trail!=='standard'||!run.deep:extra.trail!=='reef')return
    s.returned=true
    return '歸航鐘　·　蘿雅在碼頭等你。'
  },
  boost(s){
    return s.chapter<4?{}:s.vow==='shore'?{heal:2}:{power:.02}
  },
}
