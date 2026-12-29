import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {Quaternion,Vector3} from 'three'
import {BVHLoader} from 'three/addons/loaders/BVHLoader.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {build,cuts,map} from '../../scripts/retarget_mocap.mjs'

const base=new URL('../../',import.meta.url)
const bytes=await readFile(new URL('public/echo/knight.glb',base))
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
const data=JSON.parse(await readFile(new URL('public/echo/mocap.json',base),'utf8'))
assert.equal(data.version,1)
assert.equal(map.length,22)
const q=(track,i)=>new Quaternion().fromArray(track,i*4)
const bone=name=>scene.getObjectByName(name)
const position=name=>bone(name).getWorldPosition(new Vector3())
const pose=(clip,i)=>{
  for(const [name,track] of Object.entries(clip.bones))bone(name).quaternion.copy(q(track,i)).normalize()
  scene.updateMatrixWorld(true)
}
let seam=0,keys=0
for(const [name,cut] of Object.entries(cuts)){
  const clip=data.clips[name],n=cut.count
  assert.equal(clip.fps,120)
  assert.ok(clip.source.includes(cut.id))
  assert.deepEqual(Object.keys(clip.bones).sort(),map.map(([name])=>name).sort())
  assert.ok(!clip.bones.root)
  let active=0
  for(const [key,track] of Object.entries(clip.bones)){
    assert.ok(bone(key).isBone)
    assert.equal(track.length,4*n)
    let range=0
    const first=q(track,0).normalize()
    for(let i=0;i<n;i++){
      const rotation=q(track,i)
      assert.ok(Math.abs(rotation.length()-1)<.000002)
      rotation.normalize()
      if(i)assert.ok(rotation.dot(q(track,i-1))>.996,key+' discontinuity')
      range=Math.max(range,rotation.angleTo(first))
      keys++
    }
    if(range>.005)active++
    if(cut.right)seam=Math.max(seam,first.angleTo(q(track,n-1).normalize()))
  }
  // The two clavicles have fixed offsets on the source skeleton.
  assert.ok(active>=18)
  if(cut.right){
    assert.notDeepEqual(clip.bones.thigh_l.slice(0,4),clip.bones.thigh_l.slice(-4))
    for(const [i,side,other] of [[0,'l','r'],[n/2,'r','l']]){
      pose(clip,i)
      const foot=position('foot_'+side),trailing=position('foot_'+other)
      assert.ok(foot.z-trailing.z>.48,'leading foot at phase '+i/n)
      assert.ok(foot.y<trailing.y,'lowered stance foot at phase '+i/n)
      assert.ok(position('hand_'+other).z>position('hand_'+side).z,'contralateral arm swing')
      pose(clip,(i+Math.round(n*.69))%n)
      assert.ok(position('foot_'+side).y-foot.y>.09,'toe-off and swing')
    }
  }else{
    assert.equal(clip.contact,64)
    const path=[]
    for(let i=0;i<n;i++){
      pose(clip,i)
      path.push(position('hand_r'))
    }
    assert.ok(path.at(-1).x-path[0].x>.5,'sweep across body')
    const speed=path.map((_,i)=>i<2||i>=n-2?0:path[i+2].distanceTo(path[i-2])*clip.fps/4)
    assert.ok(speed[clip.contact]>.9*Math.max(...speed),'contact near peak wrist speed')
    assert.ok(path[clip.contact].z>.26)
  }
}
assert.ok(seam<.06,'loop seam is within one captured motion increment')

// Clean game checkouts need only the distributable clips. Where the original
// captures are available, also check a fresh bake and measure limb direction
// error directly against BVH forward kinematics at unblended source frames.
const original=cut=>new URL('art_raw/kinetics/'+cut.id+'.bvh',base)
const present=Object.values(cuts).every(cut=>existsSync(original(cut)))
let maxError=0
if(present){
  assert.deepEqual(await build(),data)
  for(const [name,cut] of Object.entries(cuts)){
    const clip=data.clips[name]
    const bvh=new BVHLoader().parse(await readFile(original(cut),'utf8'))
    const root=bvh.skeleton.bones[0]
    const trajectory=bvh.clip.tracks.find(t=>t.name==='Hips.position').values
    const delta=new Vector3().fromArray(trajectory,cut.end*3).sub(new Vector3().fromArray(trajectory,cut.start*3))
    const yaw=cut.right?-Math.atan2(delta.x,delta.z):0
    for(const track of bvh.clip.tracks){
      const [id,field]=track.name.split('.')
      root.getObjectByName(id)[field].fromArray(track.values,(cut.right??cut.hit)*track.getValueSize())
    }
    root.updateMatrixWorld(true)
    pose(clip,cut.right?cut.count/2:clip.contact)
    const source=n=>root.getObjectByName(n).getWorldPosition(new Vector3())
    for(const [key,id,child,end] of map){
      if(!child)continue
      const originalDirection=source(end).sub(source(id)).applyAxisAngle(new Vector3(0,1,0),yaw)
      const link=position(child).sub(position(key))
      assert.ok(Math.abs(link.length()-bone(child).position.length())<.000002)
      maxError=Math.max(maxError,link.angleTo(originalDirection))
    }
  }
  assert.ok(maxError<.00002,'measured CMU limb directions are retained')
}
console.log('CMU retarget: '+keys+' keys, max seam '+(seam*180/Math.PI).toFixed(3)+' degrees, '+
  (present?'original BVH rebuild confirmed, max limb error '+(maxError*180/Math.PI).toFixed(6)+' degrees':'packaged clips verified'))
