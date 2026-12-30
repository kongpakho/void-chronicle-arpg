import assert from 'node:assert/strict'
import {parseActions} from '../../a2/actions.mjs'
import {sampleKeys} from '../../a2/sample.mjs'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {hero,echo,boss} from '../../a2/keyframes.mjs'
const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {staging}=await import('../../a2/weight.js')
hooks.deregister()
const file=await readFile('public/echo/knight.glb')
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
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

const bin=await readFile('public/a2/convergence.bin')
const pack=parseActions(new Uint8Array(bin).buffer)
const selected=new Set()
const observed={bind(...args){
  const rig=pack.bind(...args)
  return {...rig,footPlan(...params){
    const marks=rig.footPlan(...params)
    if(marks)selected.add(marks)
    return marks
  }}
}}
const point=name=>scene.getObjectByName(name).getWorldPosition(new T.Vector3())
const range=values=>Math.max(...values)-Math.min(...values)
const diagnostics=[]
const expected=Object.keys(pack.clips).filter(key=>!['hero.cut','hero.return','hero.finish'].includes(key))
assert.deepEqual(Object.keys(pack.plans).sort(),expected.sort())
for(const [label,steps] of Object.entries(pack.plans)){
  const [role,name]=label.split('.'),king=role==='boss',ghost=role==='echo',pair=name==='pincer'
  const clip=pair?(ghost?echo.cleave:hero.dawn):({hero,echo,boss})[role][name]
  const end=pack.clips[label][1]
  const stage=staging(observed)
  root.scale.setScalar(king?.79:1)
  scene.scale.set(...(king?[2.8575,2.25,2.25]:[1.13,1.13,1.13]))
  const rig=stage.mount(scene,weapon,king?'astron':role)
  let previous,drift=0,checks=0,clearance=0,flight=0
  const x=[],y=[],turn=[]
  selected.clear()
  for(const marks of steps)for(const [a,b,lateral,advance,height] of marks){
    assert.ok(a>=0&&a<b&&b<=end&&height>0&&Number.isFinite(lateral+advance),label)
  }
  for(let i=0;i<=end;i++){
    const f={pose:'swing',art:'quick',combo:0,...states[name],age:i/60,duration:end/60,held:i/end}
    if(name==='intercept')f.age=i<clip.contact?i/clip.contact/60:(1+(i-clip.contact)*(clip.end-1)/(end-clip.contact))/60
    const m={pose:'idle',x:0,z:0,flash:0,age:i/60}
    if(king&&!pair){
      if(name==='brace')m.flash=i===0?.13:0
      else if(i<=clip.contact){
        const [type,full]=warnings[name]
        m.warning={type,full,time:full*(1-i/clip.contact)}
      }else Object.assign(m,{pose:'strike',age:(i-clip.contact)/60,duration:(end-clip.contact)/60})
    }
    const h={x:0,z:-2.6,...(pair?{pose:'cast',technique:0,age:i/60,duration:.4}:!ghost&&!king?f:{})}
    const b={x:0,z:2.6,...(pair?{pose:'cast',age:i/60,duration:.5}:ghost?f:{})}
    root.rotation.y=ghost?Math.PI:0
    root.position.set(0,.028,(king?0:ghost?2.6:-2.6)+(ghost?-1:1)*.19*i/end)
    stage.sample({time:1,hero:h,echo:b,enemies:[m],events:[]},1/60)
    rig.pose(king?m:ghost?b:h,m,null,1/60,i===0)
    const hip=point('pelvis'),across=point('upperarm_l').sub(point('upperarm_r'))
    x.push(hip.x);y.push(hip.y)
    turn.push(Math.atan2(across.z*(ghost?-1:1),across.x*(ghost?-1:1)))
    const toes=[point('ball_l'),point('ball_r')]
    const air=ghost&&sampleKeys(clip.rows,i)[14]>.01
    if(air)flight=Math.max(flight,Math.min(...toes.map(p=>p.y)))
    if(king&&!pair&&name!=='brace'&&i===clip.contact)
      assert.ok(toes.every(p=>p.y<.16),label+' impact needs two planted feet')
    clearance=Math.max(clearance,Math.max(...toes.map(p=>p.y)))
    if(previous&&!air&&!previous.air){
      for(let j=0;j<2;j++){
        if(steps[j].some(([a,b])=>i>a&&i<=b))continue
        const p=toes[j],q=previous.toes[j]
        drift=Math.max(drift,Math.hypot(p.x-q.x,p.z-q.z));checks++
      }
    }
    previous={air,toes}
    rig.restore()
  }
  assert.ok(selected.has(steps),label+' never selected its foot plan')
  if(ghost)assert.ok(flight>.075,label+' must leave the floor')
  diagnostics.push([label,range(x),range(y),range(turn),drift,checks,clearance])
}
assert.equal(diagnostics.length,37)
for(const [label,shift,drop,rotation,drift,checks,lift] of diagnostics){
  assert.ok(shift>.09&&drop>.21&&rotation>.34,label+' body must drive the gesture')
  assert.ok(lift>.13,label+' missing step')
  assert.ok(checks>3&&drift<.015,label+' toe drift '+drift)
}
console.log('A2: 37 mounted Actions, grounded support, airborne echo and planted hammer contacts passed')
