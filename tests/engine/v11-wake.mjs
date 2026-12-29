import assert from 'node:assert/strict'
import * as T from 'three'
import {frame} from '../../src/three/echo/combat.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'
import {gearWake} from '../../src/three/echo/gearWake.ts'

const scene=new T.Scene(),texture=new T.Texture(),tick=gearWake(scene,texture)
const mesh=scene.getObjectByName('Sigil wake'),shape=mesh.geometry
const {color,position}=shape.attributes
assert.equal(mesh.material.map,texture)
assert.equal(mesh.material.depthWrite,false)
const room=new T.Group(),root=new T.Group(),left=new T.Bone(),right=new T.Bone()
room.position.set(5,0,7)
room.add(root);scene.add(room)
left.name='ball_l';right.name='ball_r'
left.position.set(-.12,.24,0);right.position.set(.12,.23,0)
root.add(left,right)
let angle=0
const actor={root,blade(tip,heel){
  root.localToWorld(heel.set(0,1,0))
  tip.copy(heel).add(new T.Vector3(1.5*Math.sin(angle),0,1.5*Math.cos(angle)))
}}
const f=frame(0,0),set=fittingSet(0)
const draw=(items=set,dt=1/60,reduced=false)=>tick(actor,f,items,dt,reduced)
const hidden=()=>{assert.equal(mesh.visible,false);assert.equal(shape.drawRange.count,0)}
function populated(){
  assert(mesh.visible&&shape.drawRange.count>0)
  assert(shape.drawRange.count<=shape.index.count)
  const vertices=shape.drawRange.count/6*4
  assert(position.array.subarray(0,vertices*3).every(Number.isFinite))
  assert(color.array.subarray(0,vertices*4).every(Number.isFinite))
}
draw();hidden()
f.pose='run';draw()
root.position.z=.2;left.position.y=.05;draw();populated()
assert(Math.abs((position.getX(0)+position.getX(2))/2-4.88)<.001)
assert(color.getY(0)>color.getX(0)) // jade greave
const before=position.array.slice(0,12)
root.position.z=.28;draw()
assert(Math.abs((position.getZ(0)+position.getZ(2))/2-7.2)<.001)
assert.notDeepEqual(position.array.slice(0,12),before) // mark shrinks in place
for(let i=0;i<40;i++)draw()
hidden()
f.pose='swing';f.duration=.67;f.age=.06;draw()
angle=.58;f.age+=.03;draw();populated()
assert(color.getX(0)>color.getZ(0)) // flame cuff
const arc=shape.drawRange.count
angle=.74;draw();assert.equal(shape.drawRange.count,arc) // frozen hit
f.warp=true;draw();hidden()
f.warp=false;draw();hidden()
root.position.x+=3;angle+=.72;f.age+=.03;draw();hidden()
angle+=.77;f.age+=.03;draw();populated()
draw(set,1/60,true);hidden()
const forged=fittingSet(2,1)
draw(forged)
for(let i=0;i<30;i++){
  angle+=.82;f.age+=.011
  draw(forged,.011);populated()
}
assert(color.getZ(0)>color.getX(0)) // azure affix
assert(color.getX(8)>color.getZ(8)) // gilt transverse facet
assert.equal(shape.attributes.position,position)
assert.equal(shape.drawRange.count,shape.index.count)
draw([]);hidden()
f.pose='idle'
for(let i=0;i<45;i++){angle+=.4;draw(forged)}
hidden()
console.log('v11 gear wake: world-space toe strikes, weapon samples, affix colour, pooling and discontinuities passed')
