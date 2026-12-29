import type {Duel} from './combat'
import type {Court} from './courts'
import './courtHUD.css'

const size=160,margin=12,resolution=3
const turn=Math.PI*2,north=-Math.PI/2

function terrainHint(g:Duel){
  if(g.sparring)return '重擊蓄滿擊飛\n破勢後可追斬'
  if(g.eclipse)return '格擋主攻\n閃避月印'
  if(g.wave===2)return '踩亮噴口後離開\n引'+(g.bossName?'首領':'鑄王')+'入圈破甲'
  if(g.wave===1)return '翻滾穿過青盤傳送\n躲到柱後避箭'
  return g.clash&&g.enemies.some(m=>m.kind==='warden')?'引鐵衛衝向石柱\n側滾讓他撞柱':'借石柱掩護\n繞到敵人身後'
}

function paint(ctx:CanvasRenderingContext2D,g:Duel,c:Court){
  // +Z runs down the screen. Keep both axes in metres at the same scale.
  const s=(size/2-margin)/c.x,x=c.x*s,z=c.z*s,k=c.cut*s
  const h=Math.ceil(z+margin)
  if(ctx.canvas.height!==h*2*resolution)ctx.canvas.height=h*2*resolution
  ctx.setTransform(resolution,0,0,resolution,size/2*resolution,h*resolution)
  ctx.clearRect(-size/2,-h,size,h*2)
  ctx.lineJoin='round'
  function ink(fill:string,stroke:string,width:number){
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()
  }
  function ring(x:number,y:number,r:number,fill:string,line:string,width:number,portion=1){
    ctx.beginPath()
    ctx.arc(x,y,r,north,north+turn*portion)
    ink(fill,line,width)
  }
  function octagon(x:number,y:number,w:number,h:number,cut:number){
    ctx.beginPath()
    ctx.moveTo(x-w+cut,y-h);ctx.lineTo(x+w-cut,y-h)
    ctx.lineTo(x+w,y-h+cut);ctx.lineTo(x+w,y+h-cut)
    ctx.lineTo(x+w-cut,y+h);ctx.lineTo(x-w+cut,y+h)
    ctx.lineTo(x-w,y+h-cut);ctx.lineTo(x-w,y-h+cut)
    ctx.closePath()
  }
  function star(x:number,y:number,r:number){
    ctx.beginPath()
    ctx.moveTo(x,y-r);ctx.lineTo(x+2,y-2);ctx.lineTo(x+r,y)
    ctx.lineTo(x+2,y+2);ctx.lineTo(x,y+r);ctx.lineTo(x-2,y+2)
    ctx.lineTo(x-r,y);ctx.lineTo(x-2,y-2);ctx.closePath()
  }
  octagon(0,0,x,z,k)
  ink('#05152bbd','#050d1cbe',4)
  ink('','#eccd90e3',1.5)
  octagon(0,0,x-3,z-3,k-1.75)
  ink('','#a2e2ff55',1)
  // North star and three short cardinal ticks.
  star(0,-z-3,7)
  ink('#ffe3a9','#091426',1)
  ctx.beginPath()
  ctx.moveTo(-x-3,0);ctx.lineTo(-x+4,0)
  ctx.moveTo(x+3,0);ctx.lineTo(x-4,0)
  ctx.moveTo(0,z+3);ctx.lineTo(0,z-4)
  ink('','#efd19b',2)

  if(!g.eclipse&&g.wave===1){
    const [a,b]=c.pads
    ctx.beginPath()
    ctx.moveTo(a.x*s,a.z*s);ctx.lineTo(b.x*s,b.z*s)
    ctx.setLineDash([3,4]);ink('','#68f8ff88',1.5);ctx.setLineDash([])
  }
  for(const [i,p] of c.pads.entries()){
    if(g.eclipse)break
    const x=p.x*s,y=p.z*s,r=p.r*s
    if(g.wave===1){
      ring(x,y,r,'#167e9b','#82ffff',2.3)
      ring(x,y,r*.48,'#062336','#50e5fc',1.2)
    }else{
      const {warm,cool}=g.vents[i]
      if(warm>0){
        ring(x,y,r,'#ee4606da','#ff713c',3)
        ring(x,y,r+1,'','#fff1ac',3.25,1-warm/1.15)
      }else if(cool>0){
        ring(x,y,r,'#182234','#536176',1.5)
        ring(x,y,r,'','#a6b4bd',2,1-cool/4)
      }else{
        ring(x,y,r,'#6f361995','#efa65c',1.85)
        ring(x,y,2,'#ffc276','#ffc276',1)
      }
    }
  }
  for(const p of c.blocks){
    const r=Math.max(5,p.r*s)
    octagon(p.x*s,p.z*s,r,r,r*.55)
    ink('#516582','#101c30',4);ink('','#c5d4e4',1.6)
  }
  if(g.exploring&&g.field){
    for(const p of g.field.containers){
      if(p.broken)continue
      const x=p.x*s,y=p.z*s
      if(p.kind==='barrel')ring(x,y,3.5,'#945a2d','#ffd498',1.7)
      else{
        ctx.beginPath();ctx.rect(x-3.5,y-3.5,7,7)
        ink('#945a2d','#ffd498',1.7)
      }
    }
  }
  const treasure=g.field?.treasure
  if(treasure){
    const x=treasure.x*s,y=treasure.z*s
    ring(x,y,9,'#4d3316','#ffd671',1.6)
    star(x,y,7);ink('#ffda61','#fff8c1',1.4)
  }
  for(const m of g.enemies){
    if(m.hp<=0)continue
    const x=m.x*s,y=m.z*s,leader=m.elite||m.kind==='astron',r=leader?7:5
    if(leader)ring(x,y,r+1.5,'#38112a','#ff9580',1.5)
    ctx.beginPath()
    ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
    ink('#ff594f','#1a101c',3.5);ink('','#ffe1cc',1.4)
  }
  ctx.save()
  ctx.translate(g.hero.x*s,g.hero.z*s)
  ctx.rotate(-g.hero.yaw)
  // Keep the nose narrow so a nearby opponent remains visible during a strike.
  ctx.beginPath()
  ctx.moveTo(0,7);ctx.lineTo(-5.5,-7);ctx.lineTo(0,-4);ctx.lineTo(5.5,-7);ctx.closePath()
  ink('#ffcd52','#080f21',3.5);ink('','#ffffe6',1.8)
  ctx.restore()
}

export function courtHUD(root:HTMLElement){
  const panel=document.createElement('div'),canvas=document.createElement('canvas'),tip=document.createElement('span')
  panel.id='court-hud'
  panel.hidden=true
  canvas.width=size*resolution
  canvas.setAttribute('role','img')
  const ctx=canvas.getContext('2d')
  panel.append(canvas,tip)
  root.insertBefore(panel,root.querySelector('#names'))
  // Read the chart's screen rectangle when the layout changes, never once
  // per target on the combat clock.
  let box:DOMRect|undefined
  const layout=new ResizeObserver(()=>{box=panel.getBoundingClientRect()})
  layout.observe(root);layout.observe(panel)
  function overlaps(x:number,y:number){
    return !!box&&x>box.left-38&&x<box.right+38&&y>box.top-88&&y<box.bottom+24
  }
  let lastGame:Duel|null=null,lastCourt:Court|null=null,lastTime=-1
  function clear(){
    if(!panel.hidden)panel.hidden=true
    lastGame=null;lastCourt=null
  }
  function draw(g:Duel,preview:number,obscured=false){
    const c=g.court,fighting=g.mode==='fight'
    const ending=g.interlude&&!g.exploring&&!g.field?.treasure
    if(!ctx||!c||preview>=0||(!fighting&&g.mode!=='ready')||ending)return clear()
    panel.classList.toggle('occluded',obscured)
    if(lastGame!==g||lastCourt!==c){
      canvas.setAttribute('aria-label',g.eclipse
        ? '蝕月地城地圖。金箭是你，紅菱是首領，灰柱可掩護，棕色標記是箱桶，金星是寶箱。'
        : '戰場地圖。金箭是你，紅菱是敵人，灰柱可掩護，青圈可傳送，橙圈是噴口，棕色標記是箱桶，金星是寶箱。')
      panel.dataset.wave=String(g.wave)
      tip.textContent=terrainHint(g)
    }else if(lastTime===g.time&&tip.hidden===fighting)return
    if(tip.hidden!==fighting)tip.hidden=fighting
    if(panel.hidden)panel.hidden=false
    paint(ctx,g,c)
    lastGame=g;lastCourt=c;lastTime=g.time
  }
  return {draw,clear,overlaps}
}
