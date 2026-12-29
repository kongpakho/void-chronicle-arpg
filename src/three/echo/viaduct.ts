import * as T from 'three'
import {basic,batch,box,glow,mesh,paint,PI,round,turn} from './art'
import {mulberry32} from '../../game/rng.js'
import {CourtScenery} from './courtScenery'

// An astronomical dial hangs behind the city. The moon and its engraved
// calendar use one local texture rather than a full-screen sky shader.
function dial(parent:T.Group,halo:T.Texture){
  const random=mulberry32(9921)
  const map=paint(512,512,c=>{
    c.translate(256,256)
    const light=c.createRadialGradient(-67,-57,3,0,0,153)
    light.addColorStop(0,'#fffbe4');light.addColorStop(.65,'#d0efff')
    light.addColorStop(1,'#8ddafe')
    c.fillStyle=light;c.beginPath();c.arc(0,0,153,0,turn);c.fill()
    c.save();c.clip()
    for(let i=0;i<1200;i++){
      const a=random()*turn,d=Math.sqrt(random())*155,x=Math.cos(a)*d,y=Math.sin(a)*d
      const r=.56+random()**5*24
      c.fillStyle=i%3?'#417fa418':'#ffffff28'
      c.beginPath();c.ellipse(x,y,r*(1-.002*d),r,a,0,turn);c.fill()
    }
    c.fillStyle='#132d5dca'
    c.beginPath();c.arc(62,-39,159,0,turn);c.fill()
    c.restore()
    c.strokeStyle='#ffedb3';c.lineWidth=1.8
    for(const r of [154,174,180,216]){
      c.beginPath();c.arc(0,0,r,0,turn);c.stroke()
    }
    for(let i=0;i<120;i++){
      const major=i%10===0,size=major?19:i%2?5:9
      c.fillStyle=major?'#ffe9ba':'#98cded'
      c.fillRect(major?-2:-.85,-216,major?4:1.7,size)
      if(major){
        c.beginPath();c.moveTo(0,-245);c.lineTo(5,-221);c.lineTo(0,-206);c.lineTo(-5,-221)
        c.fill()
      }
      c.rotate(turn/120)
    }
  })
  const moon=new T.Sprite(new T.SpriteMaterial({map,fog:false,depthWrite:false}))
  moon.position.set(-17.47,-.04,-18.4);moon.scale.setScalar(7.3)
  moon.renderOrder=-2
  parent.add(moon)
  const light=glow(parent,halo,moon.position.x,moon.position.y,moon.position.z+.02,18,0x71dafe,.55)
  light.renderOrder=-1
}

function swifts(parent:T.Group){
  const geometry=new T.BufferGeometry()
  const vertices=new T.BufferAttribute(new Float32Array(9*12*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',vertices)
  const flock=mesh(parent,geometry,new T.MeshBasicMaterial({color:0x081225,side:T.DoubleSide}))
  flock.frustumCulled=false
  return (t:number)=>{
    for(let i=0;i<9;i++){
      const a=t*.12+i*.074
      const x=16*Math.sin(a),y=.75+Math.sin(i*41+t*.36)*.51+i*.085,z=-14+Math.cos(a)*2+i*.11
      const lift=.21*Math.sin(t*8.4+i*17)
      let v=i*12
      for(const s of [-1,1]){
        vertices.setXYZ(v++,x-.09,y,z)
        vertices.setXYZ(v++,x+.057,y,z)
        vertices.setXYZ(v++,x+.04,y+lift*.68,z+s*.22)
        vertices.setXYZ(v++,x-.09,y,z)
        vertices.setXYZ(v++,x+.04,y+lift*.68,z+s*.22)
        vertices.setXYZ(v++,x-.13,y+lift,z+s*.46)
      }
    }
    vertices.needsUpdate=true
  }
}

// A second, lower crossing makes the height of the playable deck visible.
// The arches are open geometry so the far spires move behind them in parallax.
export function viaduct(parent:T.Group,halo:T.Texture,layout=new CourtScenery()){
  dial(parent,halo)
  const city=new T.Group();parent.add(city)
  const stone=new T.MeshLambertMaterial({color:0x192c46})
  const roof=new T.MeshLambertMaterial({color:0x174363})
  const trim=new T.MeshLambertMaterial({color:0x526a81})
  const shadow=basic(0x071428),copper=basic(0x8c6950)
  const fire=basic(0xffad58),frost=basic(0x6ac8fc)
  fire.color.multiplyScalar(2.8);frost.color.multiplyScalar(1.5)
  const z=-12.7,y=-2.59
  const arch=new T.Shape()
  arch.moveTo(-2.4,0);arch.lineTo(2.4,0);arch.lineTo(2.4,-4.35)
  arch.bezierCurveTo(2.07,-2.76,1.46,-1.45,0,-.72)
  arch.bezierCurveTo(-1.46,-1.45,-2.07,-2.76,-2.4,-4.35)
  arch.closePath()
  for(let i=-5;i<=5;i++){
    const x=i*4.8
    mesh(city,new T.ExtrudeGeometry(arch,{depth:.81,bevelEnabled:false,curveSegments:8}),stone,x,y,z)
    for(const step of [0,-.16,-.47])box(city,step===0?trim:shadow,x,y+step,z+.4,4.8,.078,1.06)
    for(let j=-4;j<4;j++){
      box(city,trim,x+j*.6,y+.23,z+.76,.054,.54,.072)
    }
    box(city,copper,x,y+.42,z+.76,4.8,.058,.086)
    const pier=x-2.4
    round(city,stone,pier,y-6,z+.37,.49,.85,12,8)
    for(const h of [-.09,-.68,-3.85,-4.12])
      round(city,trim,pier,y+h,z+.37,.64,.69,.12,8)
    round(city,shadow,pier,y+.41,z+.37,.176,.316,.84,6)
    round(city,fire,pier,y+1.03,z+.37,.118,.124,.41,6)
    round(city,roof,pier,y+1.51,z+.37,.013,.266,.64,6)
  }
  function spire(x:number,z:number,y:number,w:number,rise:number,lit:T.Material,city:T.Group){
    round(city,stone,x,y-6,z,w*.51,w*.71,12,8)
    const cap=y+rise
    round(city,roof,x,y+rise*.45,z,.066,w*.63,rise*.9,8)
    round(city,trim,x,cap,z,.008,.088,rise*.55,6)
    round(city,copper,x,y+rise*.27,z,w*.43,w*.47,.104,8)
    for(const h of [.035,-.132,-1.55,-1.78,-4.33,-5.6]){
      round(city,h===-.132?shadow:trim,x,y+h,z,w*.58,w*.6,.115,8)
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4,u=Math.sin(a),v=Math.cos(a)
      const px=x+w*.51*u,pz=z+w*.51*v
      round(city,stone,px,y-2.02,pz,.112,.21,6.2,5)
      round(city,roof,px,y+1.65,pz,.008,.171,1.28,5)
      const b=a+PI/8
      for(const h of [-.81,-2.64,-3.73,-4.96]){
        const d=w*(.52-h*.017)
        const px=x+Math.sin(b)*d,pz=z+Math.cos(b)*d
        box(city,shadow,px,y+h,pz,w*.23,.91,.086).rotation.y=b
        if(h< -1&&i%3===1)continue
        box(city,lit,px+Math.sin(b)*.05,y+h,pz+Math.cos(b)*.05,w*.077,.66,.051).rotation.y=b
      }
    }
  }
  spire(-9.2,-10.6,-1.86,1.55,4.48,frost,city)
  spire(-14.7,-8.35,-2.46,1.97,3.84,fire,city)
  spire(11.88,-10.48,-.54,2.33,4.64,fire,city)
  spire(16.92,-11.7,-2.22,1.52,4.51,frost,city)
  spire(9.58,-11.83,-2.13,1.24,3.77,frost,city)
  const sides=[-1,1].map(side=>{
    const bay=layout.bay(parent,side)
    spire(side*10.1,-2.66,-3.66,1.52,3.22,fire,bay)
    batch(bay)
    return bay
  })
  batch(city)
  const fly=swifts(parent)
  return (t:number)=>{
    for(const bay of sides)bay.position.y=layout.x*.25
    fly(t)
  }
}
