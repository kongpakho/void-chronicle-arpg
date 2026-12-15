import {Batch, gold, gilt, ink, slate, silver, tau} from './batch'
import {HUB_STATIONS} from '../game/constants.js'
import {mulberry32} from '../game/rng.js'

export function lantern(b:Batch,x:number,y:number,z:number,c:string) {
  b.add('bevel',ink,x,y+.75,z,.48,1.5,.48)
  b.add('bevel',gold,x,y+1.6,z,.8,.38,.8)
  b.add('gem',c,x,y+2.4,z,.53,1,.53,0,0,0,1)
  b.add('tip',gold,x,y+3.57,z,.83,1,.83)
  b.glow(c,x,y+2.5,z,5)
}

function spire(b:Batch,h:number,accent:string) {
  b.add('bevel',slate,0,h*.47,0,1.22,h*.94,1.22)
  for(const y of [.12,.81,.94]) b.add('drum',gold,0,h*y,0,1.3,.41,1.3)
  b.add('tip',ink,0,h+1.4,0,1.46,3.8,1.46)
  b.add('gem',accent,0,h+3.4,0,.44,1.3,.44,0,0,0,1)
  for(let j=0;j<4;j++) b.joint(0,0,0,j*tau/4,1,()=>{
    b.add('gem',accent,0,h*.63,1,.22,h*.2,.23,0,0,0,1)
  })
}

function stairs(b:Batch,w:number,r:number) {
  b.add('drum',ink,0,.45,0,r,.9,r)
  b.add('drum',gold,0,.94,0,r,.13,r)
  b.add('drum',slate,0,1.08,0,r-.17,.18,r-.17)
  for(let i=0;i<4;i++) {
    b.add('box',slate,0,.54-i*.133,r-.35+i*.72,w,1.1-i*.27,.9)
    b.add('box',gold,0,1.06-i*.27,r+.1+i*.72,w,.08,.06)
  }
}

function arch(b:Batch,c:string) {
  for(const s of [-1,1]){
    b.joint(s*8.4,1,-1,0,1,()=>spire(b,10.6,c))
    b.joint(s*10.3,.2,2.3,0,.69,()=>spire(b,9,c))
    lantern(b,s*6.8,.6,4.8,gilt)
  }
  for(const [r,z] of [[7.7,-.1],[6.65,.2],[6.25,.23]]) b.ring(gold,0,8,z,r,false,false,0)
  for(let j=0;j<32;j++) {
    b.joint(0,8,0,0,1,()=>{
      b.add('box',j%2 ? ink : slate,0,7.25,0,1.36,1.34,1.6)
      b.add('gem',j%4?gold:gilt,0,7.25,1,.38,j%4?.51:1.48,.31)
      if(j%4===0){
        b.add('tip',gold,0,9,0,.63,3.7,.63)
        b.add('gem',c,0,7.34,1.27,.2,.57,.24,0,0,0,1)
      }
    },0,j*tau/32)
  }
}

function forge(b:Batch) {
  const flame='#ff7731'
  b.add('bevel',ink,0,5,-2,5.4,8,4.4)
  for(let i=0;i<6;i++) b.add('drum',i%2 ? gold : slate,0,2.4+i*1.44,-2,5.5-i*.29,.36,4.54-i*.25)
  for(const s of [-1,1]){
    b.add('bevel',slate,s*3,10+s,-2,1.56,6,1.56)
    b.add('drum',gold,s*3,13+s,-2,1.63,.6,1.63)
    b.add('drum',flame,s*3,13.36+s,-2,1.17,.2,1.17,0,0,0,1)
    b.add('box',slate,s*2.55,3.5,2,1.5,5.8,2.6)
    b.add('box',gold,s*2.55,6,2,1.75,.5,2.8)
  }
  b.add('box',ink,0,4,2.6,4.1,5,1)
  b.add('box',flame,0,3.6,3.22,3.8,3.4,.15,0,0,0,1)
  for(let i=-2;i<=2;i++) b.add('box',ink,i*.74,4,3.34,.21,3.6,.22)
  b.add('box',ink,-2,2,5,2.5,1.9,1.5)
  b.add('box',silver,-2,3.18,5,3.6,.78,1.8)
  b.add('tip',silver,.34,3.2,5,.53,1.51,.62,0,0,-1.57)
  b.glow(flame,0,3.7,3.6,14)
}

function academy(b:Batch) {
  const violet='#cf81ff'
  for(let i=0;i<5;i++) b.joint(0,0,0,(i-2)*.72,1,()=>{
    b.joint(0,1,-5,0,.91,()=>spire(b,13-Math.abs(i-2)*3,violet))
  })
  b.add('bevel',silver,0,2,1,3.4,2,3.4)
  b.add('bevel',gold,0,3.4,1,2.7,1,2.7)
  b.ring(violet,0,4,1,2.18,true)
  b.glow(violet,0,6,2,16)
}

export function coffer(b:Batch,x:number,y:number,z:number,color:string) {
  b.add('box','#703838',x,y+.8,z,3.7,1.6,2.3)
  b.add('drum',color,x,y+1.62,z,1.12,3.64,1.12,0,0,1.57)
  for (const s of [-1,1]) b.add('box',gold,x+s*1.46,y+1.13,z,.27,2.32,2.43)
  b.add('box',gold,x,y+1.46,z+1.15,3.84,.26,.25)
  b.add('gem',gilt,x,y+1.48,z+1.34,.51,.66,.22,0,0,0,1)
}

function booth(b:Batch,shop:boolean) {
  const hue = shop ? '#95234c' : '#166663'
  for(const s of [-1,1]) {
    b.add('box','#5f3634',s*4.64,5,0,.61,9,.65)
    b.add('gem',gold,s*4.64,10,0,.57,1.6,.57)
    lantern(b,s*5.13,1,2.8,shop?'#ffc471':'#66ffc7')
  }
  for(let i=-4;i<=4;i++){
    const c=i%2 && shop?'#ffd387':hue
    for(const s of [-1,1]) b.add('box',c,i*1.24,8.62+Math.abs(i)*.12,s*1.66,1.25,.38,4.35,s*.63)
    b.add('gem',c,i*1.24,6.93+Math.abs(i)*.12,3.43,.84,1.43,.24,0,0,.01)
    b.add('box',gold,i*1.24,7.25+Math.abs(i)*.12,3.54,1.28,.2,.23)
  }
  b.add('box',gold,0,10.36,0,12,.32,.48)
  if(shop){
    b.add('box','#6c3535',0,2.1,1.55,9,2.4,2.64)
    b.add('box',gold,0,3.4,1.55,9.6,.25,2.9)
    coffer(b,-2,3.5,1.3,hue)
    for(let i=0;i<4;i++) b.add('drum',gilt,1+i*.8,3.7,2,.53,.68+i%3*.69,.53)
  }else{
    b.add('box',gold,0,4.5,0,9,5.9,.7)
    b.add('box','#522f2f',0,4.5,.33,8.6,5.4,.35)
    for(let i=-1;i<2;i++){
      b.add('box','#ffe2a1',i*2.6,4.6,.64,2.1,3.3,.09,0,0,i*.18)
      b.add('gem','#ab3930',i*2.6,4,.78,.48,.63,.08)
    }
  }
}

export function buildCitadel(b:Batch) {
  const rand=mulberry32(121)
  b.joint(50,0,52,0,1,()=>{
    b.add('disk',ink,0,-2,0,42.9,3.9,42.9)
    for(const y of [-.39,-3.4]) b.add('disk',gold,0,y,0,43,.32,43)
    for(let i=0;i<48;i++) b.joint(0,0,0,i*tau/48,1,()=>{
      b.add('rock',slate,0,-6,39,4.2,3.4,4.9)
      b.add('tip',i%3?ink:slate,0,-14,36,5.5,9+rand()*15,6,Math.PI)
      b.add('box',slate,0,.36,42,5.3,1.1,1.44)
      b.add('box',gold,0,.96,42,5.3,.14,1.43)
      if(i%2===0) lantern(b,0,.5,41.9,'#fbb976')
      if(i>=15 && i<=33 && i%3===0 && i!==24) {
        b.joint(0,0,41,0,1,()=>spire(b,8+rand()*6,'#99ddff'))
        for(const s of [-1,1]){
          b.add('box',gold,s*2.1,8,41,4.1,.22,.24)
          b.add('box','#483183',s*2.3,5.57,41,2.64,4.9,.14)
          b.add('gem',gold,s*2.3,5.99,40.88,.64,1.54,.19)
        }
      }
    })
  })
  for(const station of HUB_STATIONS) {
    const {id,x,y}=station
    b.shade(x,y,21)
    b.joint(x,0,y,id==='portal'?0:x<50?.37:-.37,1,()=>{
      if(id==='portal') {
        stairs(b,12,10)
        arch(b,station.color)
      } else {
        stairs(b,6.4,6.8)
        if(id==='blacksmith') forge(b)
        else if(id==='trainer') academy(b)
        else booth(b,id==='merchant')
      }
    })
  }
}

export function portal(b:Batch,x:number,z:number,t:number,c:string,small=false) {
  b.joint(x,0,z,0,small?.73:1,()=>{
    if(small) arch(b,c)
    b.add('disk','#150f44',0,8,0,6.42,.38,6.42,1.57,0,0,1)
    for(let i=0;i<4;i++) b.ring([c,'#467cff','#b79aff',c][i],0,8,.34+i*.07,6.36-i*.32,true,i!==0,0)
    for (let i=0;i<66;i++) {
      const a=i*2.4+t*(.34+i%3*.25), r=1+(i%22)*.235
      b.add('gem',i%3?c:gilt,r*Math.cos(a),8+r*Math.sin(a),.68,.065,.11+i%4*.11,.12,0,0,a,1)
    }
    b.add('plane','#5ab7ff',0,8,.8,24,24,1,0,0,0,2)
    b.add('gem',gilt,0,8,1,.48,2.51,.5,0,t,0,1)
    b.add('gem',gilt,0,8,1,1.66,.26,.3,0,0,0,1)
    b.add('plane',c,0,8,1.15,9,9,1,0,0,0,2)
    b.add('plane',c,0,1.27,4,19,10,1,-Math.PI/2,0,0,2)
  })
}

export function animateCitadel(b:Batch,t:number) {
  portal(b,50,26,t,'#6ae8ff')
  b.joint(75.7,8+.54*Math.sin(t*2),47,t,1,()=>{
    b.add('gem','#8748ff',0,0,0,2.28,4.47,2.28)
    b.add('gem','#efcbff',0,0,0,1.75,4.57,1.75,0,.76,0,1)
    b.ring(gilt,0,0,0,3.42,true,false,.82)
    b.ring('#cc80ff',0,0,0,3.9,true,false,2.21)
  })
  for(const s of [-1,1]) for(let i=0;i<15;i++){
    const life=(i/15+t*.43)%1
    const x=24+2.80*s-.72+Math.sin(i*9)*.62
    const z=46-s*1.08-1.86+Math.cos(i*9)*.62
    b.add('gem',i%2?'#ff9737':'#ffdd71',x+life,13.35+s+life*4,z,.13*(1-life),.37*(1-life),.18*(1-life),0,0,0,1)
    if(!i) b.glow('#ff8435',x,13.54+s,z,6)
  }
  for(let i=0;i<28;i++){
    const f=(i/28+t*.66)%1
    b.add('gem',i%2?'#ffb04e':'#ff5737',25.3+Math.sin(i*14)*1.72,3.5+f*3,49,.53-f*.42,1.38-f,.47,0,0,0,1)
  }
}
