import assert from 'node:assert/strict'
import {Locomotion} from '../../src/three/echo/locomotion.ts'

const deg=Math.PI/180,hz=60,stop={x:0,z:0}
const axis=angle=>({x:Math.sin(angle*deg),z:Math.cos(angle*deg)})
const error=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const caps=[5.05,6.55,5.65,5.65*1.3]
const max=Math.max(...caps)

// Compare against a full-speed one-second run. Even the fastest setup must
// stop inside the tap-to-move capture radius after input has been released.
let worstBrake=0,minTravel=1
for(const speed of caps)for(let direction=0;direction<360;direction+=15){
  const gait=new Locomotion(),input=axis(direction),step=speed/hz
  let travel=0,last=0,yaw=0
  for(let tick=1;tick<=hz;tick++){
    const s=gait.step(input,yaw,speed)
    assert.ok(s.moving&&s.distance>0&&s.distance<=step)
    assert.ok(error(s.yaw,yaw)<=30*deg+1e-9)
    near(error(s.heading,direction*deg),0)
    if(tick===1)assert.ok(s.distance/step>.25&&s.distance/step<.6)
    if(tick<=4)assert.ok(s.distance>last)
    if(tick>=4)near(s.distance,step)
    travel+=s.distance;last=s.distance;yaw=s.yaw
  }
  minTravel=Math.min(minTravel,travel/speed)
  assert.ok(travel/speed>.98)
  let coast=0
  for(let tick=1;tick<=8;tick++){
    const s=gait.step(stop,yaw,speed)
    if(tick<=3)assert.ok(s.distance<last)
    assert.equal(s.moving,tick<3)
    if(tick>=3)assert.equal(s.distance,0)
    coast+=s.distance;last=s.distance;yaw=s.yaw
  }
  assert.ok(coast<step&&coast<.15)
  worstBrake=Math.max(worstBrake,coast)
}

// Turn the body along the shortest arc, but do not walk the same arc. Sweep
// both directions to catch any preference for a left or right turn.
let worstSide=0,lastAligned=0
for(let angle=-180;angle<=180;angle++){
  const gait=new Locomotion(),input=axis(angle)
  for(let i=0;i<8;i++)gait.step(axis(0),0,max)
  let yaw=0,side=0,aligned=0
  for(let tick=1;tick<=16;tick++){
    const s=gait.step(input,yaw,max)
    assert.ok(error(s.yaw,yaw)<=30*deg+1e-9)
    assert.ok(error(s.yaw,angle*deg)<=error(yaw,angle*deg)+1e-9)
    assert.ok(Math.cos(s.heading-angle*deg)>.94)
    if(Math.abs(angle)>=120)near(error(s.heading,angle*deg),0)
    if(tick===1&&Math.abs(angle)===90){
      assert.ok(Math.abs(s.heading)>60*deg&&Math.abs(s.heading)<89*deg)
      assert.ok(Math.abs(s.yaw)<Math.abs(s.heading))
    }
    side+=Math.abs(Math.sin(s.heading-angle*deg))*s.distance
    yaw=s.yaw
    if(!aligned&&error(yaw,angle*deg)<1e-9)aligned=tick
  }
  assert.ok(aligned>0&&aligned<=12)
  assert.ok(side<.04)
  worstSide=Math.max(worstSide,side);lastAligned=Math.max(lastAligned,aligned)
}

// Rotating, reflecting or scaling the same digital input trace must preserve
// the speed envelope. Include the branch cut at ±π, stops and tight bends.
function trace(offset,sign,scale){
  let yaw=(offset+sign*178)*deg
  const gait=new Locomotion()
  return [-177,-168,-161,-100,-97,-72,-14,24,null,null,160,115,19,-64,-104,-177]
    .map((a,i)=>{
      const {x,z}=a===null?stop:axis(offset+sign*a)
      const speed=caps[i%caps.length]
      const s=gait.step({x:x*scale,z:z*scale},yaw,speed)
      assert.ok(s.distance<=speed/hz)
      assert.ok(Math.abs(s.yaw-yaw)<=30*deg+1e-9)
      yaw=s.yaw
      return s
    })
}
const reference=trace(0,1,1)
assert.ok(reference[0].yaw>178*deg&&reference[0].yaw<183*deg)
for(const sign of [-1,1])for(const offset of [0,45,90,180,270]){
  const rotated=trace(offset,sign,Math.SQRT2)
  rotated.forEach((s,i)=>{
    near(s.distance,reference[i].distance)
    near(error(s.yaw,offset*deg+sign*reference[i].yaw),0)
    near(error(s.heading,offset*deg+sign*reference[i].heading),0)
  })
}

// Reversing every tick cannot accumulate motion along either axis.
const gait=new Locomotion()
let x=0,z=0,yaw=0
for(let n=0;n<240;n++){
  const side=n%2?1:-1
  const s=gait.step({x:side,z:side},yaw,max)
  x+=Math.sin(s.heading)*s.distance;z+=Math.cos(s.heading)*s.distance
  yaw=s.yaw
}
near(x,0);near(z,0)

// An interruption discards all inertia. It must never write through an old
// input, replay sample or pose belonging to the action that took control.
const north=Object.freeze(axis(0)),heldYaw=-123*deg
for(let n=0;n<8;n++)gait.step(north,0,max)
gait.reset()
assert.deepEqual(gait.step(stop,heldYaw,max),{yaw:heldYaw,heading:heldYaw,distance:0,moving:false})
assert.deepEqual(gait.step(north,heldYaw,max),new Locomotion().step(north,heldYaw,max))
for(const bad of [NaN,Infinity,-1,0]){
  assert.equal(gait.step(north,heldYaw,bad).moving,false)
  assert.equal(gait.step(stop,heldYaw,max).distance,0)
}
assert.equal(gait.step({x:NaN,z:0},heldYaw,max).distance,0)
// Both the keyboard walk modifier and a partial stick use the same flag.
// Swapping gait at full stride preserves the old speed limits and never
// carries walk speed into a reset, attack or roll.
for(const top of [5.05,5.65,6.55]){
  const player=new Locomotion()
  for(let i=0;i<6;i++)player.step(north,0,top,true)
  let last=player.step(north,0,top,true).distance*60
  near(last,1.76)
  for(const walk of [false,true]){
    for(let i=0;i<6;i++){
      const speed=player.step(north,0,top,walk).distance*60
      assert.ok(walk?speed<last:speed>last)
      last=speed
    }
    near(last,walk?1.76:top)
  }
  player.reset()
  near(player.step(north,0,top).distance*60,.37*top)
}
console.log('Locomotion: max speed in 4 ticks, stop in 3, minimum 1 s travel',
  (100*minTravel).toFixed(2)+'%, brake',worstBrake.toFixed(3)+' m, lateral drift',
  worstSide.toFixed(3)+' m, largest turn aligned by tick',lastAligned)
