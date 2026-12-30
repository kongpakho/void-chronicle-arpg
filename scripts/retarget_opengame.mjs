// Build the knight's local pose tracks from the licensed OpenGame GLBs.
// No raw or retargeted animation files are included in source control.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {AnimationMixer,LoopOnce,Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const hashes={
  "sword_inward_slash": "d97e97923d81f8d7",
  "sword_outward_slash": "52996ce2c6e7b9d3",
  "one_hand_sword_combo": "ac99a85daee2540c",
  "thrust_slash": "37448ea018adcd2e",
  "great_sword_slash": "c3e2d92f8824f297",
  "great_sword_attack": "4a968d897f080b65",
  "double_dagger_stab": "f8e69c8c6db074a7",
  "heavy_weapon_swing": "46551cc29da52b92",
  "magic_1h_forward": "11951af298123324"
}
const dir=new URL('../art_raw/opengame/',import.meta.url)
await mkdir(dir,{recursive:true})
const loader=new GLTFLoader()
const load=bytes=>loader.parseAsync(Uint8Array.from(bytes).buffer,'')
const {scene:knight}=await load(await readFile(new URL('../public/echo/knight.glb',import.meta.url)))
const map={
  pelvis:'Hips',spine_01:'Spine',spine_02:'Spine1',spine_03:'Spine2',neck_01:'Neck',Head:'Head',
  clavicle_l:'LeftShoulder',upperarm_l:'LeftArm',lowerarm_l:'LeftForeArm',hand_l:'LeftHand',
  clavicle_r:'RightShoulder',upperarm_r:'RightArm',lowerarm_r:'RightForeArm',hand_r:'RightHand'
}
const q=b=>b.getWorldQuaternion(new Quaternion()).normalize()
const pos=b=>b.getWorldPosition(new Vector3())
const round=n=>Math.round(n*1e5)/1e5
const cache=new Map()
async function rig(id){
  if(cache.has(id))return cache.get(id)
  const path=new URL(id+'.glb',dir)
  let data
  try{data=await readFile(path)}catch(error){
    if(error.code!=='ENOENT'||!process.argv.includes('--fetch'))throw error
    const url='https://characters.opengame.io/a/'+id+'.'+hashes[id]+'.glb'
    const response=await fetch(url)
    if(!response.ok)throw Error(url+' HTTP '+response.status)
    data=Buffer.from(await response.arrayBuffer())
    verify(data,id)
    await writeFile(path,data,{flag:'wx'})
  }
  verify(data,id)
  const {scene,animations:[clip]}=await load(data)
  const mixer=new AnimationMixer(scene)
  mixer.clipAction(clip).setLoop(LoopOnce,1).play().clampWhenFinished=true
  // Both rest poses face +Z with arms extended. Convert world rotations
  // through each pair of bind frames rather than copying local axes.
  const joints=Object.entries(map).map(([name,source])=>{
    const node=scene.getObjectByName('mixamorig'+source),target=knight.getObjectByName(name)
    const offset=q(node).invert().multiply(q(target))
    return {node,name,offset,parent:target.parent.name}
  })
  const result={mixer,joints,frames:Math.round(clip.duration*30)}
  cache.set(id,result)
  return result
}
function verify(data,id){
  if(!createHash('sha256').update(data).digest('hex').startsWith(hashes[id]))throw Error('Unexpected clip '+id)
}

// 30 Hz source frames: load, confirmed forward pass, follow-through.
const cuts={
  slashA:['one_hand_sword_combo',20,30,44],
  slashB:['one_hand_sword_combo',48,59,66],
  slashC:['one_hand_sword_combo',80,90,100],
  outward:['sword_outward_slash',17,26,36],
  inward:['sword_inward_slash',27,35,42],
  heavyA:['great_sword_attack',5,15,26],
  heavyB:['great_sword_slash',18,29,41],
  heavyC:['heavy_weapon_swing',67,78,89],
  stab:['double_dagger_stab',26,36,47],
  thrust:['thrust_slash',15,24,33],
  magic:['magic_1h_forward',14,26,46]
}
const pack={}
for(const [key,[id,start,contact,end]] of Object.entries(cuts)){
  const {mixer,joints,frames}=await rig(id)
  if(end>frames)throw Error('Clip too short: '+id)
  const bones=Object.fromEntries(joints.map(j=>[j.name,[]]))
  const hands={left:[],right:[]}
  for(let i=start;i<=end;i++){
    mixer.setTime(i/30)
    const world={root:q(knight.getObjectByName('root'))}
    for(const {name,node,offset,parent} of joints){
      world[name]=q(node).multiply(offset).normalize()
      const rotation=world[parent].clone().invert().multiply(world[name]).normalize()
      const track=bones[name]
      const sign=track.length&&rotation.dot(new Quaternion().fromArray(track,track.length-4))<0?-1:1
      track.push(...rotation.toArray().map(x=>round(x*sign)))
      if(name==='hand_l'||name==='hand_r'){
        const wrist=pos(node).sub(pos(joints[0].node))
        hands[name==='hand_l'?'left':'right'].push(...wrist.toArray().map(round))
      }
    }
  }
  pack[key]={source:id,fps:30,contact:contact-start,bones,...hands}
}
await writeFile(new URL('knight.json',dir),JSON.stringify(pack)+'\n')
console.log(cache.size+' OpenGame motions → '+Object.keys(pack).length+' knight cuts')
