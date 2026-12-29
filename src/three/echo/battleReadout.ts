import type {Duel,Enemy,Event,Point} from './combat'

type Project=(p:Point,h:number)=>number[]

// A phase-one stagger opens a counterattack, but does not expose the core.
// While a finisher is possible it is more useful than the damage multiplier.
export function bossReadout(g:Duel,m:Enemy){
  if(!m.hp)return {state:'defeated',text:'已擊破'}
  if(g.sparring){
    if(m.broken)return {state:'exposed',text:'破勢　可追斬'}
    const t=m.tumble
    if(t?.phase==='air')return {state:'exposed',text:'浮空'}
    if(t?.phase==='down')return {state:'exposed',text:'倒地'}
    if(t?.phase==='rise')return {state:'stagger',text:'起身'}
    if(m.stun>0)return {state:'stagger',text:'硬直'}
    if(t?.immune||t?.resist)return {state:'closed',text:t.immune?'起身保護':'抗硬直'}
    return {state:'closed',text:m.warning?'突刺蓄力':'可擊飛'}
  }
  if(g.eclipse){
    if(m.broken||m.stun>0)return {state:'exposed',text:m.broken?'破勢　可追斬':'硬直'}
    if(g.executable(m))return {state:'execute',text:'共鳴可處決'}
    return {state:'closed',text:g.eclipse.label}
  }
  if(g.clash&&g.brand)return {state:'closed',text:g.sealName+'蓄力'}
  if(g.clash&&m.broken)return {state:'exposed',text:'破勢　可追斬'}
  if(g.clash&&m.armored&&!m.fracture)return {state:'closed',text:(g.sealName==='熔印'?'熔甲':'護甲')+'　格擋或精閃'}
  if(g.clash&&(m.broken??0)>0)return {state:'rupture',text:'破勢可追斬'}
  if(g.executable(m))return {state:'execute',text:'共鳴可處決'}
  if(m.stun>0&&m.phase>1)return {state:'exposed',text:'核心暴露 ×1.75'}
  if(m.fracture>0)return {state:'fracture',text:'護甲破裂'}
  if(m.stun>0)return {state:'stagger',text:'硬直'}
  if(m.lastSlash&&g.echo)return {state:'marked',text:m.lastSlash.ghost?'本體追擊可共鳴':'等待殘響共鳴'}
  return {state:'closed',text:'核心封閉'}
}

export function doubleMarkers(project:Project){
  const layer=document.getElementById('double-marks')!
  const [primary,copy]=Array.from(layer.querySelectorAll('i'))
  function position(el:HTMLElement,x:number,y:number){
    el.hidden=x<15||x>innerWidth-15||y<90||y>innerHeight-105
    if(!el.hidden)el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  return (g:Duel)=>{
    layer.hidden=!g.twin||!g.echo
    if(!g.echo||!g.twin)return
    const [ax,ay]=project(g.echo,2.38),[bx,by]=project(g.twin,2.38)
    // Two recordings may share the same position again near a wall.
    const overlap=Math.abs(ax-bx)<28&&Math.abs(ay-by)<24
    const offset=overlap?(ax<bx?-15:15):0
    position(primary,ax+offset,ay)
    position(copy,bx-offset,by)
  }
}

export function floatingDamage(parent:HTMLElement,project:Project){
  const recent:{x:number; y:number; at:number}[]=[]
  let twin=false
  function cue(e:Event){
    // Every recorded slash is followed by its own group of impact events.
    if(e.kind==='blue'||e.kind==='twin'){twin=e.kind==='twin';return}
    const incoming=e.kind==='damage'
    if(!incoming&&e.kind!=='hit')return
    const point=e.contact??e
    const boss=!incoming&&e.foe==='astron'
    const height=incoming?2:e.contact?e.contact.y+(boss?.64:.52):1.56
    const [x,y]=project(point,height)
    if(x<0||x>innerWidth||y<0||y>innerHeight)return

    const now=performance.now()
    while(recent.length&&(now-recent[0].at>300||recent.length>=20))recent.shift()
    const side=incoming||e.ghost?-1:1
    const onScreen=(n:number)=>Math.min(innerWidth-24,Math.max(24,n))
    // Let simultaneous sword and echo hits flank the Forger's glowing face.
    // Taking the target centre into account keeps side impacts off the visor.
    let left=onScreen(x+side*(e.blocked?18:12))
    if(boss){
      const [centre]=project(e,height)
      const padding=Math.min(56,Math.max(32,innerHeight*.07))
      left=onScreen(centre+side*Math.max(padding,(left-centre)*side))
    }
    let top=y
    // Simultaneous hits must not print several amounts on top of one another.
    // Keep layout off the synchronous path: these slots use no DOM measurements.
    for(let row=0;row<3&&recent.some(p=>Math.abs(p.x-left)<41&&Math.abs(p.y-top)<26);row++){
      if(boss)left=onScreen(left+side*22)
      top+=boss||y<=160?30:-28
    }
    recent.push({x:left,y:top,at:now})

    const number=document.createElement('span')
    const heavy=!e.blocked&&(e.value>=40||(e.force??0)>=.76)
    const source=incoming?'received':e.blocked?'guarded':e.ghost?(twin?'twin-hit':'echo-hit'):'sword-hit'
    number.className='damage '+source+(heavy?' heavy':'')
    number.style.left=Math.round(left)+'px'
    number.style.top=Math.round(top)+'px'
    number.style.setProperty('--drift',side*(9+Math.round((e.force??0)*10))+'px')
    number.textContent=(incoming?'−':'')+e.value
    number.onanimationend=number.onanimationcancel=()=>number.remove()
    parent.append(number)
  }
  function clear(){
    twin=false
    recent.length=0
    parent.querySelectorAll('.damage').forEach(element=>element.remove())
  }
  return {cue,clear}
}
