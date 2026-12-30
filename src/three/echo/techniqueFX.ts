import type * as T from 'three'
import type {Duel} from './combat.ts'
import type {TechniqueCast} from './techniqueCast.ts'
import {gold,pose,techniqueShapes,type Pose} from './techniqueShapes.ts'
import {techniqueMoves} from './techniqueMoves.ts'
import {techniqueAccents} from './techniqueAccents.ts'
import {techniqueUltimates} from './techniqueUltimates.ts'

const {sin,cos}=Math

// Use the simulation's actual footprint. Thin lines remain legible under
// reduced motion without a moving area marker competing with enemy warnings.
function footprint(p:Pose){
  const {b,e,color,light,shape,r,length,alpha,pulse}=p
  const strength=(.28+.25*pulse)*alpha
  if(shape==='line'||shape==='dash'){
    for(let side=-1;side<=1;side+=2){
      b.shard(side*r,.071,0,0,0,length,.06,color,strength)
      b.shard(side*r,.071,length*.92,-side*r,0,length*.08,.04,light,strength)
    }
  }else if(shape==='cone'){
    const angle=e.spec.radius
    b.arc(0,.064,0,r,.071,color,strength,-angle,2*angle)
    for(let side=-1;side<=1;side+=2){
      b.shard(0,.07,0,side*r*sin(angle),0,r*cos(angle),.044,color,strength)
    }
  }else b.arc(0,.065,0,r,.073,color,strength)
}

// One to three gems mark mastery. A chain adds a gold knot and a second
// edge, distinct from the regular skill colour even on the lowest preset.
function rankMark(p:Pose){
  const {b,e,alpha,light,color,charge,pulse,r,shape,length}=p
  if(e.ultimate)return
  const lane=shape==='dash'||shape==='line'
  const z=lane?Math.min(.85,length*.5):.86
  for(let i=0;i<e.rank;i++){
    const x=(i-(e.rank-1)/2)*.25
    b.shard(x,.095,z-.19,0,0,.37,.082,light,alpha)
  }
  if(e.rank>=2)b.arc(0,.09,z,.52,.038,color,.68*alpha,-1.26,2.52)
  if(e.rank>=3)b.arc(0,.09,z,.64,.028,light,.61*alpha,-1.51,3.02)
  if(!e.chained)return
  const size=lane?Math.min(r,.83):1.2
  for(let sign=-1;sign<=1;sign+=2){
    b.arc(sign*size*.39,.129,z,.5*size,.069,gold,alpha,0,2*Math.PI,sign*.045)
    if(lane)b.shard(sign*r*.85,.14,0,0,0,length,.088,gold,.71*alpha)
    else b.arc(0,.14,0,r*.92,.078,gold,.84*alpha,sign*.09,sign*(shape==='cone'?e.spec.radius-.1:2.84))
    const x=sign*size*.68
    b.shard(x,.1,z,sign*.13,.36+charge*.28+pulse*.6,0,.075,gold,alpha)
  }
}

export function techniqueFX(scene:T.Scene,halo:T.Texture){
  let layer:ReturnType<typeof techniqueShapes>|undefined
  let previous:TechniqueCast|undefined,stamp=-1,still=false,low=false,disposed=false
  function reset(){
    if(layer)layer.brush.root.visible=false
    previous=undefined;stamp=-1
  }
  function draw(g:Duel,reduced:boolean,preview=false){
    if(disposed)return
    const e=g.technique?.effect
    if(!e||g.exploring||preview){
      if(previous)reset()
      return
    }
    const minimal=!!scene.userData.echoLowPower
    if(previous===e&&stamp===e.tick&&still===reduced&&low===minimal)return
    previous=e;stamp=e.tick;still=reduced;low=minimal
    layer??=techniqueShapes(scene,halo)
    const p=pose(layer,e,low,still)
    footprint(p)
    if(e.ultimate)techniqueUltimates[e.id](p)
    else techniqueMoves[e.id][e.slot](p)
    techniqueAccents(p)
    rankMark(p)
    layer.finish()
  }
  function dispose(){
    reset();layer?.dispose();layer=undefined;disposed=true
  }
  return {draw,reset,dispose}
}
