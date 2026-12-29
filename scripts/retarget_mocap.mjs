// Offline conversion of the CMU Graphics Lab subject 02 BVH files from the
// cgspeed release (una-dinosauria/cmu-mocap, 09a07f54f3bbb58797325f009282d0b2048a2871).
// Run node scripts/retarget_mocap.mjs with the original files in art_raw/kinetics/.
// Source frames are zero-based INCLUDING the added calibration T pose at 0.
import {readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {Quaternion,Vector3,MathUtils} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {BVHLoader} from 'three/addons/loaders/BVHLoader.js'

const base=new URL('../',import.meta.url)
export const cuts={
  // Left heel deceleration, right heel deceleration, next left. The last
  // contact belongs to the start of the following cycle, not a second key.
  run:{id:'02_03',start:54,right:103,end:150,count:96},
  walk:{id:'02_01',start:136,right:203,end:269,count:134},
  // Right-to-left sweep. The two hands cross the centre line near the peak
  // of the right wrist's pelvis-relative speed. Keep the recovery intact.
  strike:{id:'02_07',start:1534,hit:1598,end:1646,count:113}
}

// Ordered parent before child. The optional pair identifies a load-bearing
// segment. Align its bind direction, then preserve the capture's axial twist.
// Feet, hands, clavicles and torso retain the knight's own rest inclinations.
export const map=[
  ['pelvis','Hips'],['spine_01','LowerBack'],['spine_02','Spine'],['spine_03','Spine1'],
  ['neck_01','Neck1'],['Head','Head']
]
for(const [suffix,side] of [['_l','Left'],['_r','Right']]){
  map.push(
    ['clavicle'+suffix,side+'Shoulder'],
    ['upperarm'+suffix,side+'Arm','lowerarm'+suffix,side+'ForeArm'],
    ['lowerarm'+suffix,side+'ForeArm','hand'+suffix,side+'Hand'],
    ['hand'+suffix,side+'Hand'],
    ['thigh'+suffix,side+'UpLeg','calf'+suffix,side+'Leg'],
    ['calf'+suffix,side+'Leg','foot'+suffix,side+'Foot'],
    ['foot'+suffix,side+'Foot'],['ball'+suffix,side+'ToeBase']
  )
}
const worldQ=b=>b.getWorldQuaternion(new Quaternion()).normalize()
const worldP=b=>b.getWorldPosition(new Vector3())
const aim=(b,end)=>worldP(end).sub(worldP(b)).normalize()
function joint(rig,name){
  const bone=rig.getObjectByName(name)
  if(!bone?.isBone)throw new Error('Missing bone '+name)
  return bone
}

function source(text,cut){
  const {skeleton,clip}=new BVHLoader().parse(text)
  const root=skeleton.bones[0],times=clip.tracks[0].times
  const fps=Math.round(1/times[1])
  if(root.name!=='Hips'||fps!==120||times.length<=cut.end)throw new Error('Unexpected BVH for '+cut.id)
  const tracks=clip.tracks.map(track=>{
    const [name,field]=track.name.split('.')
    return {target:joint(root,name)[field],stride:track.getValueSize(),data:track.values}
  })
  const nextQ=new Quaternion(),nextP=new Vector3()
  function pose(t){
    if(t<0||t>times.length-1)throw new RangeError('Source frame '+t)
    const frame=Math.floor(t),u=t-frame
    for(const {target,stride,data} of tracks){
      target.fromArray(data,frame*stride)
      if(u){
        const next=(frame+1)*stride
        if(stride===4)target.slerp(nextQ.fromArray(data,next),u)
        else target.lerp(nextP.fromArray(data,next),u)
      }
    }
    root.updateMatrixWorld(true)
  }
  pose(0)
  return {root,pose,fps}
}

function align(target,root){
  const bones=new Map()
  for(const [key,id,child,tip] of map){
    const bone=joint(target,key),capture=joint(root,id),bind=worldQ(bone)
    if(child){
      const to=joint(target,child),end=joint(root,tip)
      // Align unit directions, leaving the target offset (and thus the
      // knight's bone length) untouched. Never use the BVH's length units.
      bind.premultiply(new Quaternion().setFromUnitVectors(aim(bone,to),aim(capture,end)))
    }
    const offset=worldQ(capture).invert().multiply(bind)
    const parent=bones.get(bone.parent.name)?.world??worldQ(bone.parent)
    bones.set(key,{capture,offset,parent,world:new Quaternion()})
  }
  return bones
}

export function convert(target,text,cut){
  const {root,pose,fps}=source(text,cut)
  const rig=align(target,root)
  const facing=new Quaternion()
  if(cut.right){
    pose(cut.start)
    const start=worldP(root)
    pose(cut.end)
    const path=worldP(root).sub(start)
    facing.setFromAxisAngle(new Vector3(0,1,0),-Math.atan2(path.x,path.z))
  }
  function sample(t){
    pose(t)
    const out=[]
    for(const {capture,offset,parent,world} of rig.values()){
      world.copy(facing).multiply(worldQ(capture)).multiply(offset).normalize()
      out.push(parent.clone().invert().multiply(world).normalize())
    }
    return out
  }
  const {start,right,end,count}=cut,half=count/2
  const location=i=>i<half?start+(right-start)*i/half:right+(end-right)*(i-half)/half
  function frame(i){
    if(!right)return sample(start+i)
    // Retain the asymmetric stride timing within each half, mapping the two
    // actual contacts onto phases 0 and .5. Crossfade neighbouring captured
    // strides around the seam, using no invented pose or duplicated endpoint.
    const d=i<half?i:i-count
    const span=10
    if(Math.abs(d)>=span)return sample(location(i))
    const first=sample(location(d)),last=sample(location(count+d))
    const w=MathUtils.smoothstep(d,-span,span)
    return last.map((q,j)=>q.slerp(first[j],w).normalize())
  }
  const bones=Object.fromEntries(map.map(([name])=>[name,[]]))
  for(let i=0;i<count;i++){
    const pose=frame(i)
    for(const [j,q] of pose.entries()){
      const keys=bones[map[j][0]]
      if(!Number.isFinite(q.lengthSq()))throw new Error('Invalid rotation '+cut.id+' @ '+i)
      const sign=i&&q.dot(new Quaternion().fromArray(keys,keys.length-4))<0?-1:1
      for(const value of q.toArray())keys.push(Math.round(value*sign*1e6)/1e6)
    }
  }
  const range=right?[start,right,end]:[start,cut.hit,end]
  const info=right?'left/right/left':'start/contact/end'
  const result={source:'CMU Graphics Lab '+cut.id+'.bvh · '+info+' '+range.join('/')+' (T-pose 0)',fps,bones}
  if(cut.hit)result.contact=cut.hit-start
  return result
}

export async function build(){
  const bytes=await readFile(new URL('public/echo/knight.glb',base))
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  const clips={}
  for(const [name,cut] of Object.entries(cuts)){
    const text=await readFile(new URL('art_raw/kinetics/'+cut.id+'.bvh',base),'utf8')
    clips[name]=convert(scene,text,cut)
  }
  return {version:1,clips}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const data=await build()
  await writeFile(new URL('public/echo/mocap.json',base),JSON.stringify(data)+'\n')
  for(const [name,clip] of Object.entries(data.clips)){
    console.log(name,clip.source,clip.bones.pelvis.length/4+' keys',clip.fps+' Hz')
  }
}
