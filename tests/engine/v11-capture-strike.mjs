import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {weapons,weaponIds} from '../../src/three/echo/weapons.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {heroMotion}=await import('../../src/three/echo/heroMotion.ts')
const {parseMocap,mocapFrames}=await import('../../src/three/echo/mocapMotion.ts')
hooks.deregister()
const load=name=>readFile(new URL('../../public/echo/'+name,import.meta.url))
const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(await load('knight.glb')).buffer,'')
const strike=parseMocap(JSON.parse(await load('mocap.json'))).clips.strike
assert.match(strike.source,/02_07/)
assert.deepEqual([strike.fps,mocapFrames(strike),strike.contact],[120,113,64])

// Freeze just the captured signal. If the new layer were a canned twist
// triggered by asset presence it would still appear in this negative control.
const frozen=structuredClone(strike)
for(const values of Object.values(frozen.bones)){
  const atHit=values.slice(strike.contact*4,strike.contact*4+4)
  for(let i=0;i<values.length;i+=4)values.splice(i,4,...atHit)
}
const base=heroMotion(scene),live=heroMotion(scene,strike),still=heroMotion(scene,frozen)
const mixer=new T.AnimationMixer(scene)
const gait={phase:0,forward:1,side:0,turn:0,pace:0}
const names=['pelvis','spine_01','spine_02','spine_03','clavicle_l','clavicle_r','upperarm_r',
  'hand_l','hand_r','foot_r','foot_l','ball_r','ball_l']
const joints=names.map(name=>scene.getObjectByName(name))
function sample(){
  scene.updateMatrixWorld()
  return joints.map(b=>({q:b.getWorldQuaternion(new T.Quaternion()).normalize(),p:b.getWorldPosition(new T.Vector3())}))
}
function pose(f,motion,dt=STEP){
  motion.apply(f,gait,dt,dt>0,0,0)
  const result=sample()
  motion.restore()
  return result
}
function same(a,b,note){
  for(let i=0;i<a.length;i++){
    assert.ok(a[i].q.angleTo(b[i].q)<2e-6&&a[i].p.distanceTo(b[i].p)<2e-6,note+' '+names[i])
  }
}
const peaks={}
let contacts=0,samples=0,boots=0,shoulder=0,backstep=0
for(const weapon of weaponIds)for(const [combo,move] of weapons[weapon].combo.entries()){
  mixer.stopAllAction()
  const action=mixer.clipAction(animations.find(a=>a.name==='Sword_Regular_'+'ABC'[combo]))
  action.play()
  const f={...frame(0,0),weapon,pose:'swing',combo,art:'quick',duration:move.ticks*STEP,contactAt:move.hit*STEP}
  const sweep=['sword','greatsword','twins'].includes(weapon)
  let wind=0,follow=0,hip=0,prevY=0
  for(let i=0;i<=move.ticks;i++){
    f.age=i*STEP
    mixer.setTime(action.getClip().duration*i/move.ticks)
    const original=sample(),plain=pose(f,base),captured=pose(f,live)
    same(pose(f,live,0),captured,'hit stop')
    same(pose(f,still),plain,'flat recording')
    same(sample(),original,'restore')
    if(!sweep||i===0||i===move.ticks||i>=move.hit-1&&i<=move.hit+3)
      same(captured,plain,'preserve timing, thrust and casting')
    if(i===move.hit){
      same(pose({...f,hit:true},live),original,'authored hit pose')
      contacts++
    }
    for(let k=9;k<joints.length;k++)boots=Math.max(boots,captured[k].p.distanceTo(original[k].p))
    const correction=captured[0].p.y-original[0].p.y
    if(combo===1)backstep=Math.max(backstep,Math.abs(correction-prevY))
    prevY=correction
    const relative=captured[0].q.clone().multiply(plain[0].q.clone().invert())
    const yaw=T.MathUtils.radToDeg(new T.Euler().setFromQuaternion(relative,'YXZ').y)
    const chest=T.MathUtils.radToDeg(captured[3].q.angleTo(plain[3].q))
    if(i<move.hit){
      hip=Math.max(hip,yaw*(combo===1?1:-1))
      wind=Math.max(wind,chest)
    }else follow=Math.max(follow,chest)
    shoulder=Math.max(shoulder,captured[6].p.distanceTo(plain[6].p))
    samples++
  }
  if(sweep)assert.ok(hip>.4&&wind>1&&follow>1,weapon+' '+combo+' must wind, mirror and follow through')
  if(!combo)peaks[weapon]=hip
}
assert.ok(peaks.greatsword>8&&peaks.greatsword>peaks.sword&&peaks.sword>peaks.twins)
assert.ok(contacts===15&&boots<.000002&&shoulder>.07&&backstep<.021)

const swing={...frame(0,0),pose:'swing',combo:1,duration:32*STEP,contactAt:14*STEP,age:5*STEP}
same(pose(swing,live),pose(swing,base),'legacy rig')
const heavy={...swing,art:'smash',held:1,weapon:'greatsword'}
assert.ok(pose(heavy,live)[3].q.angleTo(pose(heavy,base)[3].q)>.1)
same(pose({...heavy,age:0},live),pose({...heavy,age:0},base),'charge handoff')
same(pose(heavy,heroMotion(scene,{...strike,contact:undefined})),pose(heavy,base),'missing marker')
console.log('Strike capture:',samples,'poses,',contacts,'contacts. First hip turn (heavy/sword/twins)',
  [peaks.greatsword,peaks.sword,peaks.twins].map(v=>v.toFixed(2)+'°').join('/'),
  'shoulder travel +'+(shoulder*1000).toFixed(1)+' mm, planted foot error '+(boots*1000).toFixed(4)+' mm.')
