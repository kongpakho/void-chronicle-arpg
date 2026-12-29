import type * as T from 'three'
import type {Court} from './courts.ts'
import type {Enemy} from './combat.ts'

export type Rapier=typeof import('@dimforge/rapier3d-compat').default
export type Segment={
  name:string
  bone:T.Object3D
  parent:string|null
  center:T.Vector3
  /** Initial world orientation of a Y-axis capsule. */
  rotation:T.Quaternion
  radius:number
  halfHeight:number
  mass:number
  /** World-space joint to parent, including the initial hinge axis. */
  anchor:T.Vector3
  axis?:T.Vector3
  /** Relative motion in radians from the starting pose. */
  limits:[number,number]
}
export type BodyTransform={
  position:{x:number;y:number;z:number}
  /** World-space delta rotation from the launch pose (identity at capture). */
  rotation:{x:number;y:number;z:number;w:number}
}
export type BodyRead=(name:string)=>BodyTransform|undefined
export type Launch={
  angle:number
  force:number
  /** Desired initial vertical speed and matching gravity in m/s, m/s². */
  lift:number
  gravity:number
  hitBone?:string
}
export type RagdollInput={
  court:Court|null
  enemy?:Enemy
  /** Elapsed seconds of player defeat animation. */
  defeat?:number
  angle?:number
  reset:boolean
  dt:number
  x:number
  z:number
}
export type RagdollSimulation={
  read:BodyRead
  strike(point:{x:number;y:number;z:number},angle:number,force:number):void
  /** Integrate at fixed steps with horizontal guidance from combat. */
  step(dt:number,x:number,z:number):void
  dispose():void
}
