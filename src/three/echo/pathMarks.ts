import type {Duel, Event} from './combat'
import {PI, turn} from './art'

type Context = CanvasRenderingContext2D
const noon = -PI/2

function arc(c:Context,r:number,color:string,width:number,from=0,to=turn){
  c.beginPath()
  c.strokeStyle=color;c.lineWidth=width
  c.arc(0,0,r,from,to);c.stroke()
}

// Draw in arena units. The outer edge is always the actual damage radius,
// even while the hand moves or the player is inspecting a frozen recording.
function clock(c:Context,r:number,progress:number,reduced:boolean){
  const hand=noon+turn*progress
  c.beginPath();c.arc(0,0,r,0,turn)
  c.fillStyle='#39138b38';c.fill()
  arc(c,r,'#9653ff',.092)
  arc(c,r,'#e4cbff',.024)
  arc(c,r-.13,'#442284cc',.085)
  arc(c,r-.13,'#edceff',.063,noon,hand)
  c.strokeStyle='#d8aaff';c.lineWidth=.04
  c.beginPath()
  for(let i=0;i<12;i++){
    const a=i*turn/12,x=Math.cos(a),z=Math.sin(a),length=i%3?.34:.51
    c.moveTo(x*(r-.21),z*(r-.21));c.lineTo(x*(r-length),z*(r-length))
  }
  c.stroke()
  c.rotate(reduced?noon+Math.floor(progress*12)*turn/12:hand)
  c.beginPath();c.moveTo(-.24,0);c.lineTo(.12,-.072)
  c.lineTo(r-.22,0);c.lineTo(.12,.072);c.closePath()
  c.fillStyle='#f7e8ff';c.fill()
  arc(c,.16,'#d0a5ff',.044)
}

// A rewind destination follows the recorded position, not the current echo.
// Double chevrons distinguish it from the circular impact timers.
function anchor(c:Context){
  // Keep the rim outside the cyan recording cursor when they coincide.
  arc(c,.66,'#492786e8',.13)
  arc(c,.66,'#e5bfff',.045)
  c.beginPath()
  for(const x of [-.06,.18]){
    c.moveTo(x,-.2);c.lineTo(x-.18,0);c.lineTo(x,.2)
  }
  c.strokeStyle='#442187';c.lineWidth=.15;c.stroke()
  c.strokeStyle='#fae8ff';c.lineWidth=.07;c.stroke()
}

export function pathMarks(c:Context,g:Duel,reduced:boolean,preview:number){
  // Use simulation time here. Hit stop, pause and preview must stop the clock.
  const t=reduced?0:g.time
  if(g.riposte){
    c.save();c.translate(g.hero.x,g.hero.z);c.rotate(t*1.6)
    for(let i=0;i<3;i++){
      arc(c,.7,'#ffbb45',.082,.08,1.77)
      arc(c,.7,'#fff5c1',.035,.08,1.77)
      c.beginPath();c.moveTo(.57,0);c.lineTo(.7,-.08);c.lineTo(.97,0)
      c.lineTo(.7,.08);c.closePath();c.fillStyle='#ffe594';c.fill()
      c.rotate(turn/3)
    }
    c.restore()
  }
  if(g.twin){
    c.save();c.translate(g.twin.x,g.twin.z);c.rotate(-t)
    for(let i=0;i<3;i++){
      arc(c,.54,'#58ffbe',.052,.18,1.89);c.rotate(turn/3)
    }
    c.restore()
  }
  if(g.slowTicks>0){
    for(const m of g.enemies){
      if(!m.hp)continue
      c.save();c.translate(m.x,m.z);c.rotate(-t*1.7)
      for(let i=0;i<4;i++){
        arc(c,m.radius+.24,'#d39fff',.055,0,1.16)
        arc(c,m.radius+.16,'#a76aff',.056,0,.14)
        c.rotate(PI/2)
      }
      c.restore()
    }
  }
  for(const b of g.bombs){
    c.save();c.translate(b.x,b.z);clock(c,b.radius,1-b.left/b.full,reduced);c.restore()
  }
  const p=g.rewindPoint
  if(p&&(g.echo||preview>=0)){
    c.save();c.translate(p.x,p.z);anchor(c);c.restore()
  }
}

export function shockwave(c:Context,e:Event,f:number,reduced:boolean){
  const gold=e.kind==='cleave',r=e.value
  c.save();c.translate(e.x,e.z);c.globalAlpha=.68*(1-f)
  arc(c,r,gold?'#ffdf96':'#d199ff',.044)
  const inner=reduced?.91:1-(1-f)**3
  arc(c,r*inner,gold?'#fff4bc':'#f4daff',.031)
  c.restore()
}

// The ground cue belongs to the target, while the spark belongs to the
// struck plate. Keep a distinct silhouette for each outcome without text.
export function resonanceMark(c:Context,e:Event,f:number,reduced:boolean){
  const finish=e.kind==='execute',pincer=e.kind==='pincer'
  const growth=reduced?1:1-(1-f)**4
  const r=(e.foe==='astron'?1.41:e.foe==='hound'?.68:.94)*(.6+growth*.4)
  c.save();c.translate(e.x,e.z)
  c.globalAlpha=.89*(1-f)
  if(finish){
    c.rotate(PI/4)
    arc(c,r,'#ffdfa4',.026)
    for(let i=0;i<4;i++){
      c.beginPath()
      c.moveTo(.69*r,0);c.lineTo(r,-.1);c.lineTo(1.48*r,0);c.lineTo(r,.1)
      c.closePath();c.lineWidth=.038;c.strokeStyle=i%2?'#a6f7ff':'#fff2c2';c.stroke()
      arc(c,.88*r,'#fff1cf',.037,.18,PI/2-.18)
      c.rotate(PI/2)
    }
  }else{
    const direction=e.origin?Math.atan2(e.origin.z-e.z,e.origin.x-e.x):e.angle
    c.rotate(direction+(pincer?0:growth*.49))
    for(let i=0;i<2;i++){
      const color=!!i===!!e.ghost?'#ffdc87':'#8cf7ff'
      const angle=pincer?.81:1.42
      arc(c,r,color,.049,-angle,angle)
      if(pincer){
        for(const d of [0,.185]){
          const x=r*(1.2-.29*growth)+d
          c.beginPath();c.moveTo(x+.21,.22);c.lineTo(x,0);c.lineTo(x+.21,-.22);c.stroke()
        }
      }else arc(c,r*.83,color,.023,-1.16,.43)
      c.rotate(PI)
    }
  }
  c.restore()
}
