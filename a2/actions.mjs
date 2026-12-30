import * as T from 'three'
import {hero,echo,boss} from './keyframes.mjs'

const names=new Map()
for(const [role,bank] of Object.entries({hero,echo,boss})){
  for(const [name,clip] of Object.entries(bank))names.set(clip,role+'.'+name)
}

// Blender local poses at 60 Hz. The root belongs to the controller. The
// three position values (0.1 mm) precede normalized int16 quaternions.
export function parseActions(buffer){
  const size=new DataView(buffer).getUint32(0,true)
  const {version,bones,clips,sword,steps,plans}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)))
  if(version!==1||bones[0]!=='pelvis'||bones.at(-1)!=='Grip')throw Error('A2 Action format')
  const values=new Int16Array(buffer,4+size)
  const stride=3+4*bones.length
  for(const [id,name] of [...names,['hero','hero.pincer'],['echo','echo.pincer'],['boss','boss.pincer']]){
    const [offset,end]=clips[name]??[]
    if(!Number.isInteger(offset)||offset<0||!Number.isInteger(end)||end<1||
      offset+(end+1)*stride>values.length||id.end&&end!==id.end)throw Error('Invalid Action '+name)
  }
  function bind(avatar,weapon,role){
    const links=bones.map((name,i)=>{
      const node=name==='Grip'?weapon:avatar.getObjectByName(name)
      if(!node)throw Error('Missing A2 bone '+name)
      return {name,node,q:new T.Quaternion(),offset:3+i*4}
    })
    const byName=Object.fromEntries(links.map(b=>[b.name,b]))
    const position=new T.Vector3(),b=new T.Quaternion(),p=new T.Vector3()
    function sample(track,tick,pair){
      const label=pair?role+'.pincer':names.get(track)
      if(!label)return false
      const [base,end]=clips[label]
      const t=T.MathUtils.clamp(tick,0,end),i=Math.floor(t)
      const a=base+stride*i,z=i===end?a:a+stride
      position.fromArray(values,a).lerp(p.fromArray(values,z),t-i).multiplyScalar(.0001)
      for(const {q,offset} of links){
        q.fromArray(values,a+offset).normalize().slerp(b.fromArray(values,z+offset).normalize(),t-i)
      }
      return true
    }
    const groups=pattern=>links.filter(l=>pattern.test(l.name))
    const trunk=groups(/^(spine|clavicle|neck|Head)/)
    const legs=groups(/^(thigh|calf|foot|ball)/)
    const free=groups(/^(upperarm|lowerarm|hand)_l$/)
    const armed=groups(/^(upperarm|lowerarm|hand)_r$|^Grip$/)
    const aim=new T.Quaternion(),parent=new T.Quaternion()
    function blend(list,w){for(const {node,q} of list)node.quaternion.slerp(q,w)}
    const target=new T.Vector3(),axis=new T.Vector3(),align=new T.Quaternion()
    function grip(){
      parent.identity()
      for(let n=weapon.parent;n&&n!==avatar;n=n.parent)parent.premultiply(n.quaternion)
      return parent.normalize()
    }
    return {
      sample,position,links,
      steps,plans,
      footPlan(track,pair){return plans?.[pair?role+'.pincer':names.get(track)]},
      singleSword:!!sword&&role==='hero',
      swing(w){
        blend(trunk,w)
        blend(free,w)
        blend(armed,w)
      },
      meet(point,w){
        // Rotate at the wrist towards the pauldron, limiting correction
        // when an enemy gets knocked past the blade during the approach.
        const wrist=weapon.parent
        wrist.parent.worldToLocal(target.copy(point)).sub(wrist.position).normalize()
        axis.set(0,1,0).applyQuaternion(weapon.quaternion).applyQuaternion(wrist.quaternion)
        align.setFromUnitVectors(axis.normalize(),target)
        const arc=2*Math.acos(T.MathUtils.clamp(align.w,-1,1))
        wrist.quaternion.premultiply(b.identity().slerp(align,w*Math.min(1,.56/Math.max(.001,arc))))
      },
      belt(w){byName.pelvis.node.quaternion.slerp(byName.pelvis.q,w)},
      torso(w){blend(trunk,w)},
      flight(w){blend(legs,w)},
      arms(w,lock,open,reach=0){
        // Preserve the IK aim near impact while the authored elbows and
        // moving shoulder blades drive the grip through the strike.
        aim.multiplyQuaternions(grip(),weapon.quaternion)
        blend(free,w*(1-.48*reach));blend(armed,w*(.77-.49*open)*(1-reach))
        weapon.quaternion.slerp(grip().invert().multiply(aim),lock)
      }
    }
  }
  return {bind,clips,bones,plans}
}
export async function loadActions(){
  const response=await fetch('./a2/convergence.bin')
  if(!response.ok)throw Error('A2 Actions '+response.status)
  return parseActions(await response.arrayBuffer())
}
