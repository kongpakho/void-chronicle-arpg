// Capture the existing A2 contact poses in the game's glTF bone axes.
// The Blender pass authors the breakdowns and exports evaluated Actions.
import {registerHooks} from 'node:module'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {hero,echo,boss} from '../a2/keyframes.mjs'
const folder=new URL('../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {staging}=await import('../a2/weight.js')
hooks.deregister()
const file=await readFile('public/echo/knight.glb')
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
const bones=['pelvis','spine_01','spine_02','spine_03','neck_01','Head',
  ...['clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'].flatMap(n=>[n+'_l',n+'_r'])]
const joints=bones.map(n=>scene.getObjectByName(n))
const rest=joints.map(o=>o.quaternion.toArray())
const root=new T.Group(),weapon=new T.Group()
root.add(scene)
scene.getObjectByName('hand_r').add(weapon)
weapon.position.set(0,.09,.012)
weapon.rotation.x=Math.PI/2
const states={cut:{},return:{combo:1},finish:{combo:2},rush:{art:'rush'},
  flashcut:{art:'rush',empowered:true},verdict:{art:'verdict'},smash:{art:'smash'},
  backswing:{art:'smash',combo:1},intercept:{contactAt:1/60},charge:{art:'charge'},
  guard:{pose:'guard'},cleave:{pose:'cast'},dawn:{pose:'cast',technique:0},
  wheel:{pose:'cast',invocation:true},corona:{pose:'cast',technique:3}}
const warnings={sweep:['arc',1.03],hook:['arc',.72],pursuit:['line',.98],
  quake:['circle',.94],punish:['circle',.66],finale:['circle',.83]}
const actions={}
for(const [role,bank] of Object.entries({hero,echo,boss})){
  const king=role==='boss'
  root.scale.setScalar(king?.79:1)
  scene.scale.set(...(king?[2.8575,2.25,2.25]:[1.13,1.13,1.13]))
  root.position.set(0,.028,king?0:-2.9)
  for(const [name,clip] of Object.entries(bank)){
    const stage=staging()
    const rig=stage.mount(scene,weapon,king?'astron':role)
    const frames=[]
    for(let i=0;i<=clip.end;i++){
      const f={pose:'swing',art:'quick',combo:0,...states[name],age:i/60,duration:clip.end/60,held:i/clip.end}
      if(name==='intercept')f.age=i<clip.contact?i/clip.contact/60:(1+(i-clip.contact)*(clip.end-1)/(clip.end-clip.contact))/60
      const m={pose:'idle',x:0,z:0,flash:0}
      if(king){
        if(name==='brace')m.flash=i===0?.13:0
        else if(i<=clip.contact){
          const [type,full]=warnings[name]
          m.warning={type,full,time:full*(1-i/clip.contact)}
        }else Object.assign(m,{pose:'strike',age:(i-clip.contact)/60,duration:(clip.end-clip.contact)/60})
      }
      stage.sample({time:1,hero:{x:0,z:-2.9},echo:role==='echo'?{x:0,z:2.9}:null,enemies:[m],events:[]},1/60)
      rig.pose(king?m:f,m,null,1/60,i===0)
      if(clip.rows.some(r=>r[0]===i))frames.push({i,q:joints.map(j=>j.quaternion.toArray()),
        p:joints[0].position.toArray(),weapon:weapon.quaternion.toArray()})
      rig.restore()
    }
    actions[role+'.'+name]={frames,contact:clip.contact,neutral:clip.rows.filter(k=>k[1]===0).map(k=>k[0])}
  }
}
// At zero layer weight the live mixer supplies the stance. Give the standalone
// Action a relaxed guard as well, so scrubbing never reveals the bind pose.
for(const [key,action] of Object.entries(actions)){
  const role=key.split('.')[0]
  const ready=role==='boss'?actions['boss.brace'].frames[0]:actions[role+'.guard'].frames.at(-2)
  for(const frame of action.frames)if(action.neutral.includes(frame.i)){
    frame.q=ready.q;frame.p=ready.p;frame.weapon=ready.weapon
  }
}
await mkdir('art_raw/a2',{recursive:true})
await writeFile('art_raw/a2/blocking.json',JSON.stringify({bones,rest,actions}))
