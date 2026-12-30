import {HZ,type Duel,type Frame,type Point} from './combat'
import {PI,turn} from './art'

type Context=CanvasRenderingContext2D

function sector(c:Context,f:Frame,reach:number,halfArc:number,bright:boolean){
  reach=f.range??reach;halfArc=f.arc??halfArc
  // The floor texture's +y is the simulation's +z. The blade aims down at yaw 0.
  c.save()
  c.translate(f.x,f.z)
  c.rotate(-f.yaw)
  c.beginPath();c.moveTo(0,0);c.arc(0,0,reach,PI/2-halfArc,PI/2+halfArc);c.closePath()
  c.lineWidth=bright?.032:.016;c.strokeStyle=bright?'#bffeff':'#62eaff';c.stroke()
  if(bright){
    const gradient=c.createRadialGradient(0,0,.1,0,0,reach)
    gradient.addColorStop(0,'#0ebaf710')
    gradient.addColorStop(.84,'#059eee56')
    gradient.addColorStop(1,'#41efff9c')
    c.fillStyle=gradient;c.fill()
    c.strokeStyle='#a1feff';c.lineWidth=.014
    c.beginPath();c.arc(0,0,reach-.096,PI/2-halfArc,PI/2+halfArc);c.stroke()
    c.beginPath();c.moveTo(-.13,reach-.12);c.lineTo(0,reach+.18)
    c.lineTo(.13,reach-.12);c.closePath();c.fillStyle='#f7fffe';c.fill()
  }
  c.restore()
}

function footprint(c:Context,f:Frame,reach:number,halfArc:number,bright:boolean){
  if(f.hit)sector(c,f,reach,halfArc,bright)
  if(!f.pulse)return
  const {origin,target,shape,yaw,radius,reach:length,key}=f.pulse
  c.save()
  c.beginPath()
  if(shape==='circle'||shape==='target')c.arc(target.x,target.z,radius,0,turn)
  else{
    c.translate(origin.x,origin.z);c.rotate(-yaw)
    if(shape==='cone'){
      c.moveTo(0,0);c.arc(0,0,length,PI/2-radius,PI/2+radius);c.closePath()
    }else c.rect(-radius,0,2*radius,Math.hypot(target.x-origin.x,target.z-origin.z))
  }
  c.strokeStyle=key==='V'?'#ffca74':'#93faff'
  c.lineWidth=bright?.048:.021;c.stroke()
  if(bright){c.fillStyle=key==='V'?'#ffbe482e':'#31daf52b';c.fill()}
  c.restore()
}

function marker(c:Context,p:Point,r:number,angle:number){
  c.save()
  c.translate(p.x,p.z);c.rotate(angle)
  c.lineWidth=.036;c.strokeStyle='#77faff'
  for(let side=0;side<4;side++){
    c.beginPath();c.arc(0,0,r,.15,1.42);c.stroke()
    c.beginPath();c.moveTo(r-.075,0);c.lineTo(r+.085,0);c.stroke()
    c.rotate(PI/2)
  }
  c.restore()
}

export function drawRecording(c:Context,g:Duel,t:number,preview:number){
  const seek=preview>=0
  const {path,start,reach,halfArc}=g.preview()
  if(!path.length)return
  const from=Math.max(0,start-1)
  if(!seek&&!g.echo){
    c.fillStyle='#92ecede0'
    for(let i=0;i<path.length;i+=7)c.fillRect(path[i].x-.022,path[i].z-.022,.044,.044)
    if(g.hasEcho)marker(c,path[0],.31+.04*Math.cos(t*5),t*.8)
    return
  }
  c.save()
  const at=seek?preview:from
  let nearest=-1,delta=Infinity
  c.beginPath()
  for(let i=from;i<path.length;i++){
    const f=path[i]
    if(i===from||f.warp)c.moveTo(f.x,f.z)
    else c.lineTo(f.x,f.z)
    if(!f.hit&&!f.pulse)continue
    const diff=Math.abs(i-at)
    if(diff<delta){nearest=i;delta=diff}
  }
  c.strokeStyle='#096fbba1';c.lineWidth=.111;c.lineJoin='round';c.stroke()
  c.strokeStyle='#a4faff';c.lineWidth=.031;c.stroke()
  if(seek){
    c.globalAlpha=.33
    for(let i=0;i<path.length;i++)if((path[i].hit||path[i].pulse)&&i!==nearest)footprint(c,path[i],reach,halfArc,false)
  }
  if(nearest!==-1&&(seek||delta<=HZ*.3)){
    const strike=path[nearest]
    c.globalAlpha=seek?.9:.25+.5*(1-delta/(HZ*.3))
    footprint(c,strike,reach,halfArc,true)
    if(seek){
      // Only highlight the stationary snapshot. The enemies can move on release.
      for(const m of g.enemies){
        if(m.hp&&g.previewConnects(strike,m,reach))marker(c,m,m.radius+.18,-t*.99)
      }
    }
  }
  c.globalAlpha=1
  marker(c,path[at],.52+.023*Math.cos(t*8),t)
  c.restore()
}
