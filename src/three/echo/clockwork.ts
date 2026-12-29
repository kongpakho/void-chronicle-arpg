import * as T from 'three'
import {CourtScenery} from './courtScenery'
import {Art,batch,box,mesh,metal,PI,round,turn} from './art'

export function foundry(art:Art){
  const copper=art.surface('steel',0xed984f,.71,.74,2,1)
  const iron=art.surface('steel',0x435166,.66,.85)
  const verdigris=art.surface('steel',0x438383,.64,.77)
  for(const m of [copper,iron,verdigris])m.normalScale.setScalar(.34)
  const gold=metal(0xfbcc78,.3,.78)
  const light=metal(0x9df8ff,.29,.63)
  light.emissive.setHex(0x57e6f6)
  return {copper,iron,gold,light,verdigris}
}
export type Foundry=ReturnType<typeof foundry>

export function circle(p:T.Group,m:T.Material,r:number,wire:number,z:number,segments=64){
  return mesh(p,new T.TorusGeometry(r,wire,6,segments),m,0,0,z)
}

// A single gear has a solid rim, open web, bolted spokes, two raised flanges
// and tapered teeth. Model in the XY plane, with the shaft pointing toward +Z.
export function wheel(m:Foundry,n:number,pitch:number){
  const g=new T.Group(),r=pitch*n*.5
  const teeth=new T.Shape()
  for(let i=0;i<n;i++){
    for(const [da,dr] of [[-.5,-.59],[-.27,-.59],[-.17,.47],[.17,.47],[.27,-.59]]){
      const a=turn*(i+da)/n,d=r+dr*pitch
      const x=-d*Math.sin(a),y=d*Math.cos(a)
      if(i===0&&da===-.5)teeth.moveTo(x,y)
      else teeth.lineTo(x,y)
    }
  }
  teeth.closePath()
  const hole=new T.Path()
  hole.absarc(0,0,r*.77,0,turn,true);teeth.holes.push(hole)
  mesh(g,new T.ExtrudeGeometry(teeth,{depth:.17,bevelEnabled:true,bevelSize:.013,
    bevelThickness:.02,bevelSegments:1,curveSegments:24}),m.copper,0,0,-.085)
  const arms=n>=40?10:6
  for(let i=0;i<arms;i++){
    const a=turn*i/arms,x=-Math.sin(a),y=Math.cos(a)
    box(g,m.verdigris,r*x*.44,r*y*.44,0,r*.127,r*.76,.124).rotation.z=a
    box(g,m.gold,r*x*.46,r*y*.46,.067,.036,r*.69,.037).rotation.z=a
    round(g,m.iron,r*x*.828,r*y*.828,.122,.063,.063,.054,8).rotation.x=PI/2
  }
  for(const s of [-1,1]){
    circle(g,m.gold,r*.79,.032,.094*s,48)
    circle(g,m.iron,r*.874,.035,.094*s,48)
  }
  round(g,m.iron,0,0,0,r*.18,r*.18,.41,18).rotation.x=PI/2
  round(g,m.copper,0,0,.19,r*.136,r*.16,.18,12).rotation.x=PI/2
  round(g,m.gold,0,0,.289,r*.08,r*.08,.04,8).rotation.x=PI/2
  batch(g,true)
  return g
}

export function mechanism(root:T.Group,m:Foundry,layout=new CourtScenery()){
  // At a shared pitch the tangential speed of each adjacent wheel is equal.
  const large=wheel(m,44,.139),small=wheel(m,24,.139),medium=wheel(m,34,.142)
  const gears:{object:T.Group;speed:number;offset:number}[]=[]
  for(const s of [-1,1]){
    const cage=new T.Group();root.add(cage)
    cage.position.set(s*5.62,.49,-9.34)
    cage.rotation.y=-s*.31
    function fit(part:T.Group,x:number,y:number,speed:number,offset=0){
      const object=part.clone();cage.add(object)
      object.position.set(x,y,0)
      gears.push({object,speed,offset})
      round(cage,m.iron,x,y,-.57,.164,.164,2.18,12).rotation.x=PI/2
      circle(cage,m.light,.155,.018,.531,18).position.set(x,y,.53)
    }
    fit(large,0,0,s*.107)
    for(const [x,up] of [[-1.41*s,1],[.72*s,-1]]){
      const y=up*Math.sqrt((34*.139)**2-x*x)
      const offset=(68*Math.atan2(-x,y)-PI)/24
      fit(small,x,y,-s*.107*44/24,offset)
    }
    box(cage,m.iron,0,-2,-1.6,.54,19,.48).rotation.z=-s*.225
    batch(cage)
    // Secondary horizontal train visible below the broken side galleries.
    const floor=new T.Group();layout.bay(root,s,1).add(floor)
    floor.position.set(s*9.67,-1.26,-2.13)
    floor.rotation.x=-PI/2
    const gear=medium.clone();floor.add(gear)
    gears.push({object:gear,speed:-s*.17,offset:0})
    round(floor,m.iron,0,0,-2,.28,.28,5).rotation.x=PI/2
    round(floor,m.copper,0,0,.56,.36,.35,.14).rotation.x=PI/2
    batch(floor)
  }
  return (clock:number)=>{for(const g of gears)g.object.rotation.z=g.offset+clock*g.speed}
}

// Alternate the plane of the links so they interlock. Place short and long
// runs from their real end points instead of stretching a texture.
export function chain(p:T.Group,m:T.Material,a:T.Vector3,b:T.Vector3,r=.113){
  const delta=b.clone().sub(a)
  const n=Math.max(2,Math.round(delta.length()/(r*2.06)))
  const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())
  for(let i=0;i<=n;i++){
    const ring=mesh(p,new T.TorusGeometry(r,.29*r,5,10),m)
    ring.scale.y=1.36
    ring.position.lerpVectors(a,b,i/n)
    ring.quaternion.copy(rot)
    ring.rotateY(i%2?-.57:1)
  }
}
