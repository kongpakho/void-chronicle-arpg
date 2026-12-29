import assert from 'node:assert/strict'
import * as T from 'three'
import {arts,astral,contactTick,pulseTick} from '../../src/three/echo/astral.ts'
import {astralFX} from '../../src/three/echo/astralFX.ts'
import {Duel,emptyInput} from '../../src/three/echo/combat.ts'

const scene=new T.Scene(),draw=astralFX(scene,new T.Texture())
draw(new Duel(),false)
assert.equal(scene.children.length,0)
let batch
const counts=[]
for(const style of Object.keys(arts)){
  const g=new Duel(5,style)
  g.astral=astral()
  g.step({...emptyInput(),astral:true})
  const effect=g.astral.effect
  assert.equal(effect.style,style)
  assert.equal(effect.tick,0)
  if(style==='shift')assert.notEqual(effect.x,effect.origin.x)
  let budget=0
  for(const reduced of [false,true]){
    for(const low of [false,true]){
      scene.userData.echoLowPower=low
      for(let tick=0;tick<88;tick++){
        effect.tick=tick
        draw(g,reduced)
        const [group]=scene.children
        assert.equal(scene.children.length,1)
        const [mesh,...glows]=group.children
        batch??=mesh
        assert.equal(mesh,batch)
        assert.equal(group.position.x,effect.x)
        assert.equal(group.position.z,effect.z)
        const {index,attributes:{position,color},drawRange:{count}}=mesh.geometry
        assert.equal(count%3,0)
        assert.ok(count<=index.count)
        if(reduced)assert.ok(glows.every(light=>!light.visible))
        if(pulseTick(style,tick)){
          assert.ok(group.visible&&count>0)
          const maxY=position.array
          let peak=0
          for(let i=0;i<count;i++)peak=Math.max(peak,maxY[3*index.array[i]+1])
          if(!reduced)assert.ok(peak>.4)
          if(tick===contactTick){
            if(!low&&!reduced){counts.push(count);budget=count}
            if(low||reduced)assert.ok(count<budget)
          }
        }
        if(!count)continue
        const vertices=position.updateRanges[0].count/3
        assert.ok(vertices<=position.count)
        assert.equal(color.updateRanges[0].count,vertices*4)
        for(let i=0;i<count;i++)assert.ok(index.array[i]<vertices)
        const version=position.version
        draw(g,reduced)
        assert.equal(position.version,version,'frozen frame must not rebuild the batch')
      }
    }
  }
  effect.tick=contactTick
  draw(g,false)
  assert.equal(scene.children[0].visible,true)
  g.exploring=true
  draw(g,false)
  assert.equal(scene.children[0].visible,false)
  g.exploring=false
  draw(g,false)
  assert.equal(scene.children[0].visible,true)
  g.astral.effect=null
  draw(g,false)
  assert.equal(scene.children[0].visible,false)
}
assert.equal(new Set(counts).size,3)
console.log('Astral FX: 3 spell timelines, 1,056 frames, hit stop, budget, reduced motion and reset passed')
