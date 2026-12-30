import {dist,face,type Duel,type Enemy,type Point} from './combat.ts'
import {blocked} from './courts.ts'
import type {TechniqueSpec} from './techniques.ts'

// A pulse is an area at a single simulation tick, never a list of victims.
// Do not retain the cast, its mutable targets, or its resource state.
export type Pulse={
  key:'C'|'X'|'R'|'V'
  origin:Point;target:Point;yaw:number;shape:TechniqueSpec['shape']
  radius:number;reach:number;power:number;first:boolean
}
export const replayScale={C:.5,X:.5,R:.35,V:0}

export function shiftPulse(p:Pulse,x:number,z:number):Pulse{
  const move=(q:Point)=>({x:q.x+x,z:q.z+z})
  return {...p,origin:move(p.origin),target:move(p.target)}
}

// Live casts and playback use exactly the same geometry and current cover.
export function connects(g:Duel,p:Pulse,m:Enemy){
  const {origin,target,yaw,shape,radius,reach}=p
  if(!m.hp||blocked(g.court,origin,m))return false
  if(shape==='circle'||shape==='target')
    return dist(target,m)<=radius+m.radius&&!blocked(g.court,target,m)
  if(shape==='cone'){
    const d=dist(origin,m)
    return d<=reach+m.radius&&(!d||Math.cos(face(origin,m)-yaw)>=Math.cos(radius))
  }
  const x=m.x-origin.x,z=m.z-origin.z
  const forward=x*Math.sin(yaw)+z*Math.cos(yaw)
  return forward>=0&&forward<=dist(origin,target)+m.radius&&Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw))<=radius+m.radius
}
