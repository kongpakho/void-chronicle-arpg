import assert from 'node:assert/strict'
import * as T from 'three'
import {encounter,choreography,at} from '../../a2/encounter.mjs'
import {parseActions} from '../../a2/actions.mjs'
import {mountRigs,actions,packed} from './a2-rigs.mjs'
assert.equal(Object.keys(actions.clips).length,40)
assert.equal(actions.bones.length,23)
assert.throws(()=>parseActions(packed.slice(0,-100)),/Invalid Action/)
const {hero,echo,boss}=await import('../../a2/keyframes.mjs')
const states={cut:{},return:{combo:1},finish:{combo:2},rush:{art:'rush'},
  flashcut:{art:'rush',empowered:true},verdict:{art:'verdict'},smash:{art:'smash'},
  backswing:{art:'smash',combo:1},intercept:{contactAt:1/60},charge:{art:'charge'},
  guard:{pose:'guard'},cleave:{pose:'cast'},dawn:{pose:'cast',technique:0},
  wheel:{pose:'cast',invocation:true},corona:{pose:'cast',technique:3}}
const warnings={sweep:['arc',1.03],hook:['arc',.72],pursuit:['line',.98],
  quake:['circle',.94],punish:['circle',.66],finale:['circle',.83]}


const rigs=mountRigs()

// The runtime uses bounds for speed. Independently check the actual rigid
// plate triangles in bone space with three longitudinal blade samples.
const rows=[]
const v=()=>new T.Vector3()
const surfaces=new Map()
function bladeCrossings(root,weapon,heavy){
  if(!surfaces.has(root)){
    const geometry=new Map()
    root.traverse(o=>{
      if(!o.isSkinnedMesh||!o.visible)return
      const g=o.geometry,p=g.attributes.position,cache=[]
      const index=i=>g.index?g.index.getX(i):i
      for(let j=0;j<(g.index?.count??p.count);j+=3){
        const id=g.attributes.skinIndex.getX(index(j)),bone=o.skeleton.bones[id]
        if(bone.name==='hand_r'||bone.name==='lowerarm_r')continue
        if(!geometry.has(bone))geometry.set(bone,[])
        for(let k=0;k<3;k++){
          const i=index(j+k)
          cache[i]??=v().fromBufferAttribute(p,i).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[id])
          geometry.get(bone).push(cache[i])
        }
      }
    })
    surfaces.set(root,[...geometry].map(([bone,points])=>({bone,points,box:new T.Box3().setFromPoints(points)})))
  }
  const hit=new Set(),inv=new T.Matrix4(),line=new T.Ray(),end=v(),point=v()
  for(const {bone,points,box} of surfaces.get(root)){
    inv.copy(bone.matrixWorld).invert().multiply(weapon.matrixWorld)
    if(heavy){
      const toWeapon=inv.clone().invert()
      for(const p of points){
        point.copy(p).applyMatrix4(toWeapon)
        if(Math.abs(point.x)<.543&&Math.abs(point.y-1.18)<.238&&Math.abs(point.z)<.178){
          hit.add('maul-'+bone.name);break
        }
      }
    }
    for(const edge of [-1,0,1]){
      line.origin.set(.044*edge,heavy?.16:.34,0).applyMatrix4(inv)
      end.set(heavy?.044*edge:0,heavy?1.4:1.69,0).applyMatrix4(inv)
      line.direction.subVectors(end,line.origin).normalize()
      if(!line.intersectsBox(box))continue
      for(let i=0;i<points.length;i+=3){
        if(line.intersectTriangle(points[i],points[i+1],points[i+2],false,point)&&
          point.distanceToSquared(line.origin)<line.origin.distanceToSquared(end)){
          hit.add(bone.name);break
        }
      }
    }
  }
  return [...hit]
}
const groups=new Map()
function bottom(o){
  const p=o.geometry.attributes.position,e=o.matrixWorld.elements
  let y=Infinity
  for(let i=0;i<p.count;i++)y=Math.min(y,e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i)+e[13])
  return y
}
function armour(root){
  if(!groups.has(root)){
    const parts=new Map()
    root.traverse(o=>{
      if(!o.isSkinnedMesh||!o.visible)return
      const g=o.geometry,p=g.attributes.position
      for(const i of g.index?new Set(g.index.array):Array.from({length:p.count},(_,i)=>i)){
        const id=g.attributes.skinIndex.getX(i),bone=o.skeleton.bones[id]
        if(!parts.has(bone))parts.set(bone,[])
        const a=v().fromBufferAttribute(p,i).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[id])
        parts.get(bone).push(a.x,a.y,a.z)
      }
    })
    groups.set(root,[...parts].map(([bone,coords])=>[bone,new Float32Array(coords)]))
  }
  let y=Infinity,name=''
  for(const [bone,p] of groups.get(root)){
    const e=bone.matrixWorld.elements
    for(let j=0;j<p.length;j+=3){
      const h=e[1]*p[j]+e[5]*p[j+1]+e[9]*p[j+2]+e[13]
      if(h<y){y=h;name=bone.name}
    }
  }
  return [y,name]
}
function measure(rig,king,label,i,last){
    rig.root.updateMatrixWorld(true)
    const bone=n=>rig.root.getObjectByName(n)
    const pos=n=>v().setFromMatrixPosition(bone(n).matrixWorld)
    const w=bone('hand_r').children.find(o=>o.isGroup&&o.children.some(m=>m.isMesh))
    const floor=Math.min(...w.children.filter(o=>o.isMesh).map(bottom))
    const [gear,joint]=armour(rig.root)
    const cape=bottom(bone('Star mantle'))
    const dir=v().set(0,1,0).transformDirection(w.matrixWorld)
    const hip=pos('pelvis'),hand=pos('hand_r')
    const across=pos('upperarm_l').sub(pos('upperarm_r')).normalize()
    const size=king?1.7775:1.13
    const shaft=new T.Line3(w.localToWorld(v().set(0,king?.15:.34,0)),w.localToWorld(v().set(0,king?1.38:1.69,0)))
    let near=Infinity,zone=''
    for(const [n,r] of [['Head',.165],['spine_03',.195],['spine_01',.17],['pelvis',.165],['upperarm_l',.115],['lowerarm_l',.095],['hand_l',.075],['calf_r',.107],['calf_l',.107]]){
      const center=pos(n)
      if(n==='Head')center.y+=.09*size
      const d=shaft.closestPointToPoint(center,true,v()).distanceTo(center)/size-r-.045
      if(d<near){near=d;zone=n}
    }
    const travel=p=>last?p[0].distanceTo(last[p[1]])/size:0
    rows.push({label,i,crossings:bladeCrossings(rig.root,w,king),floor,gear,joint,cape,near,zone,hip:travel([hip,'hip']),hand:travel([hand,'hand']),turn:last?across.angleTo(last.across)*57.296:0,angle:last?dir.angleTo(last.dir)*57.296:0,height:hip.y/size})
    return {hip,hand,dir,across}
}
function playback(){
 const g=encounter(),prior={}
 for(const r of [rigs.hero,rigs.echo,rigs.boss])r.resetPhysics()
 rigs.update(g,0,1/60,false)
 for(let i=1;i<=at(1800);i++){
   g.events.length=0
   g.step(choreography(g,i-1))
   for(const e of g.events){
     if(e.kind==='damage')rigs.hero.react('damage',e.angle,e.value)
     if(e.kind==='sync'||e.kind==='pincer')rigs.hero.react('sync')
   }
   rigs.update(g,i/60,1/60,false)
   for(const role of ['hero','echo','boss']){
     const king=role==='boss',rig=rigs[role],who=king?g.enemies[0]:g[role]
     if(!who||!rig.root.visible||who.dead)continue
     const label=role+'.'+who.pose
     let last=prior[role]
     prior[role]=measure(rig,king,label,i,last)
   }
 }
}
function isolated(){
for(const label of Object.keys(actions.clips)){
 const [role,name]=label.split('.'),king=role==='boss',ghost=role==='echo',pair=name==='pincer'
 const clip=pair?(ghost?echo.cleave:hero.dawn):({hero,echo,boss})[role][name],end=actions.clips[label][1]

 const g=encounter(),rig=rigs[role]
 for(const r of [rigs.hero,rigs.echo,rigs.boss])r.resetPhysics()
   Object.assign(g.hero,{z:-2.6,x:0,yaw:0})
   if(ghost||pair)g.echo={...g.hero,z:2.6,yaw:Math.PI}
   g.enemies[0].yaw=0

 let last=null
 for(let i=0;i<=end;i++){
    const m=g.enemies[0]
   const f={pose:'swing',art:'quick',combo:0,...states[name],age:i/60,duration:end/60,held:i/end}
   if(name==='intercept')f.age=i<clip.contact?i/clip.contact/60:(1+(i-clip.contact)*(clip.end-1)/(end-clip.contact))/60
   if(pair){
     Object.assign(g.hero,{pose:'cast',technique:0,age:i/60,duration:.4})
     Object.assign(g.echo,{pose:'cast',age:i/60,duration:.5})
   }else if(!king)Object.assign(ghost?g.echo:g.hero,f)
   else if(name==='brace')m.flash=i===0?.13:0
   else if(i<=clip.contact){
      const [type,full]=warnings[name]
      m.warning={type,full,time:full*(1-i/clip.contact),yaw:0,x:0,z:0}
   }else Object.assign(m,{warning:undefined,pose:'strike',age:(i-clip.contact)/60,duration:(end-clip.contact)/60})
   const actor=king?m:ghost?g.echo:g.hero
   actor.z=(king?0:ghost?2.6:-2.6)+(ghost?-1:1)*.19*i/end
   g.time=(i+1)/60
   rigs.update(g,g.time,1/60,false)
    last=measure(rig,king,label,i,last)
 }
}
}
const report=process.argv.includes('--json')
const replay=process.argv.includes('--replay')
if(!replay)isolated()
if(!report){
  if(!replay){
    assert.equal(rows.length,1442)
    for(const r of rows){
      assert.ok(r.hip<.18&&r.turn<36&&r.angle<75&&r.hand<.57,r.label+' pose jump at '+r.i)
    }
  }
  const count=rows.length
  playback()
  for(const r of rows){
    const where=r.label+' frame '+r.i
    assert.ok(Math.min(r.gear,r.floor,r.cape)>=0,where+' ground penetration at '+r.joint)
    assert.deepEqual(r.crossings,[],where+' weapon/body intersection')
  }
  console.log('A2 clearance:',count,'action frames and',rows.length-count,'replay poses passed')
}else{
  if(replay)playback()
  console.log(JSON.stringify(rows))
}
