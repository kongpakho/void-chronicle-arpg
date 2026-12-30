import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel,enemy,emptyInput} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {weaponLibrary} from '../../src/three/echo/weaponLibrary.ts'

const scene=new T.Scene(),camera=new T.PerspectiveCamera(),library=weaponLibrary(scene)
camera.position.set(5,7,10)
const root=()=>scene.getObjectByName('武技特效')
const draw=(g,disabled=false)=>library.draw(g,camera,disabled)

// Switch while imports are still pending, then abandon a pending room.
await Promise.all([library.prepare('twins'),library.prepare('spear')])
assert.equal(scene.children.length,1)
assert.equal(root().children[0].name,'spiral-gale')
const pending=library.prepare('sword')
library.reset()
await pending
assert.equal(scene.children.length,0)

let frames=0
for(const id of weaponIds){
  const g=new Duel(17),spec=weapons[id]
  g.setWeapon(id)
  const m=enemy('warden',g.hero.x+.25,g.hero.z-2,7)
  m.hp=m.max=20000;m.speed=0;g.enemies=[m]
  await library.prepare(id)
  const group=root()
  assert(group&&!group.visible&&group.children.length===1)
  const fx=group.children[0]
  for(let i=0;i<spec.skillTicks;i++){
    g.step({...emptyInput(),weaponSkill:i===0})
    const e=g.weaponArt.effect,snapshot=structuredClone(e)
    draw(g)
    assert.equal(group.children[0],fx)
    if(spec.skillHits.includes(i)){
      assert(group.visible&&fx.visible,id+' hit '+i)
      if(id==='staff'){
        const p=e.targets[spec.skillHits.indexOf(i)]
        assert.equal(group.position.x,p.x)
        assert.equal(group.position.z,p.z)
      }
      const matrices=[]
      fx.traverse(node=>{if(node.isInstancedMesh)matrices.push(node.instanceMatrix)})
      const versions=matrices.map(buffer=>buffer.version)
      draw(g)
      assert.deepEqual(matrices.map(buffer=>buffer.version),versions,'hit stop must reuse instance buffers')
      draw(g,true)
      assert(!group.visible)
      scene.userData.echoLowPower=true
      draw(g)
      assert(!group.visible)
      scene.userData.echoLowPower=false
      draw(g)
      assert(group.visible)
    }
    group.updateMatrixWorld()
    group.traverseVisible(node=>assert(node.matrixWorld.elements.every(Number.isFinite)))
    assert.deepEqual(e,snapshot)
    frames++
  }
  g.step(emptyInput())
  draw(g)
  assert(!group.visible)
  library.reset()
  assert(!root()&&!fx.parent)
}
console.log('Weapon library: '+frames+' ticks, all hits, visibility, async switches and release passed')
