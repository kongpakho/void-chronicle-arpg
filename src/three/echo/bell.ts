import * as T from 'three'
import {Art,batch,box,glow,mesh,orb,paint,PI,round,turn} from './art'
import {type Foundry} from './clockwork'
import {mulberry32} from '../../game/rng.js'

// Copper oxide gathers at the foot of the mouldings. Use one wrapped patina
// field for both the colour and the much finer relief of the cast ornament.
function bronze(art:Art){
  const patina=paint(1024,512,c=>{
    const random=mulberry32(1173)
    const g=c.createLinearGradient(0,0,0,512)
    for(const [i,color] of ['#53351e','#b47035','#c38c48','#92522c','#ad744a','#815533','#588075','#815527','#eeae53'].entries()){
      g.addColorStop(i/8,color)
    }
    c.fillStyle=g;c.fillRect(0,0,1024,512)
    for(let i=0;i<7500;i++){
      const x=random()*1024,y=110+random()*357,w=random()**3*15+1,h=random()*51
      c.fillStyle=i%2?'#133d3723':'#faca8a11'
      c.fillRect(x,y,w,h);if(x+w>1024)c.fillRect(x-1024,y,w,h)
    }
    c.strokeStyle='#ecd48e'
    for(const y of [98,104,125,151,158,349,359,391,455,459]){
      c.lineWidth=y===125?21:2
      c.beginPath();c.moveTo(0,y);c.lineTo(1024,y);c.stroke()
    }
    for(let i=0;i<32;i++){
      c.save();c.translate(16+32*i,0)
      c.strokeStyle='#6a3926';c.lineWidth=3
      c.beginPath();c.moveTo(-12,125);c.lineTo(0,116);c.lineTo(12,125);c.lineTo(0,134);c.closePath();c.stroke()
      c.strokeStyle='#ecc37b';c.lineWidth=1.5
      c.beginPath();c.moveTo(-16,360);c.quadraticCurveTo(0,405,16,360);c.stroke()
      c.restore()
    }
    for(let i=0;i<=12;i++){
      c.save();c.translate(i*1024/12,235);c.scale(.66,1)
      for(const s of [-1,1]){
        c.save();c.scale(s,1);c.strokeStyle='#f9ce78';c.lineWidth=3
        c.beginPath();c.moveTo(0,-64);c.bezierCurveTo(14,-42,59,-34,59,2)
        c.bezierCurveTo(59,33,31,40,0,88);c.stroke()
        c.strokeStyle='#724b29';c.lineWidth=5
        c.beginPath();c.moveTo(0,-48);c.quadraticCurveTo(85,-3,0,64);c.stroke()
        c.restore()
      }
      c.fillStyle='#ffe197';c.beginPath()
      for(let j=0;j<8;j++){
        const a=PI*j/4,r=j%2?7:32
        c.lineTo(Math.cos(a)*r,Math.sin(a)*r*1.39)
      }
      c.closePath();c.fill();c.restore()
    }
  })
  const shell=new T.MeshStandardMaterial({map:patina,roughness:.57,metalness:.66,
    bumpMap:patina,bumpScale:.016,roughnessMap:art.textures.steel.roughnessMap})
  return shell
}

export function casting(parent:T.Group,art:Art,m:Foundry,halo:T.Texture){
  const axle=new T.Group(),clapper=new T.Group()
  parent.add(axle,clapper)
  axle.position.set(0,4.25,-8.52)
  clapper.position.copy(axle.position)
  // Closed profile includes a rolled lip, hollow interior and a thick shoulder.
  const profile=[[0,3.07],[.69,3.07],[.88,3.02],[.96,2.95],[1.04,2.83],[1.08,2.7],
    [1.12,2.38],[1.18,1.83],[1.25,1.35],[1.36,.96],[1.49,.69],
    [1.72,.43],[1.94,.29],[2.04,.19],[2.06,.07],[2,0],[1.83,0],
    [1.77,.12],[1.63,.28],[1.36,.58],[1.14,.94],[.97,1.85],[.88,2.6],[.78,2.77],[0,2.77]]
  const shape=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),80)
  const {position,uv}=shape.attributes
  for(let i=0;i<uv.count;i++)uv.setY(i,position.getY(i)/3.07)
  const base=-3.87
  // The profile runs from crown to lip. Reverse its winding for outer normals.
  const index=shape.getIndex()!
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i)
    index.setX(i,index.getX(i+1));index.setX(i+1,a)
  }
  shape.computeVertexNormals()
  mesh(axle,shape,bronze(art),0,base,0)
  for(const [r,y,width] of [[2.02,.08,.055],[2.02,.207,.048],[1.58,.608,.042],[1.49,.71,.033],
    [1.13,2.19,.048],[1.107,2.51,.036],[1.064,2.74,.069],[.907,2.99,.05]]){
    mesh(axle,new T.TorusGeometry(r,width,6,64),m.gold,0,base+y,0).rotation.x=PI/2
  }
  for(let i=0;i<24;i++){
    const a=i*turn/24,s=Math.sin(a),c=Math.cos(a)
    const stud=mesh(axle,new T.OctahedronGeometry(.093),i%3===0?m.light:m.gold,1.56*s,base+.64,1.56*c)
    stud.scale.y=1.67;stud.rotation.y=a
    if(i%4===0){
      const crown=mesh(axle,new T.TorusGeometry(.355,.083,6,16),m.copper,s*.326,-.57,c*.326)
      crown.rotation.y=a+PI/2
    }
  }
  box(axle,m.iron,0,-.085,0,3.54,.405,.46)
  for(const side of [-1,1]){
    box(axle,m.gold,side*1.19,-.085,0,.136,.445,.49)
    box(axle,m.copper,side*.46,-.085,0,.17,.479,.49)
  }
  round(clapper,m.iron,0,-2.6,0,.069,.082,3.35,10)
  orb(clapper,m.copper,0,-4.01,0,.265,.349,.265)
  orb(clapper,m.light,0,-4.26,0,.136,.166,.136)
  batch(axle,true);batch(clapper,true)
  const heart=glow(clapper,halo,0,-4.24,.126,2.6,0x5cf6ff,.66)
  const gleam=glow(axle,halo,0,base-.03,1.34,4.55,0x4ae7ff,.38)
  const inner=new T.PointLight(0x79f3ff,11,5.1,1.7)
  axle.add(inner);inner.position.set(0,base-.32,.16)
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  let angle=0,speed=0,hammer=0,hammerSpeed=0,energy=0
  function tick(dt:number,t:number){
    // Two suspended bodies. The clapper reacts later and swings wider than
    // the casting. Substep at low frame rates to keep both springs stable.
    const steps=Math.ceil(dt/.012)
    for(let i=0;i<steps;i++){
      const h=dt/steps
      speed+=(-9*angle-.83*speed+.162*Math.sin(t*2.5))*h
      angle+=speed*h
      hammerSpeed+=(13*(angle-hammer)-1.14*hammerSpeed)*h
      hammer+=hammerSpeed*h
      if(Math.abs(hammer-angle)>.39){
        hammer=angle+Math.sign(hammer-angle)*.39
        hammerSpeed*=-.37
      }
    }
    if(!still){
      axle.rotation.z=angle
      clapper.rotation.z=hammer
    }
    energy*=Math.exp(-2.7*dt)
    heart.material.opacity=.52+.48*energy
    gleam.material.opacity=.31+.58*energy
    inner.intensity=9+26*energy
  }
  function impulse(force:number){
    speed=T.MathUtils.clamp(speed+(speed<0?-1:1)*force,-.68,.68)
    energy=Math.max(force,energy)
  }
  return {tick,impulse}
}
