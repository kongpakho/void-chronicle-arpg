// Free running only, sampled once per 60 Hz simulation tick. The body turns
// separately from the feet so a reversal never sends the player farther into
// an attack. The caller owns collision, locked poses and the actual position.
type Axis={x:number;z:number}
export type Stride={yaw:number;heading:number;distance:number;moving:boolean}
const hz=60
const turnLimit=Math.PI/6

function turn(yaw:number,goal:number){
  // Add the short signed arc to the previous yaw. Crossing ±π must not cause
  // a full spin in the recorded echo or the interpolated pose.
  const angle=Math.atan2(Math.sin(goal-yaw),Math.cos(goal-yaw))
  if(Math.abs(angle)<.018)return yaw+angle
  return yaw+Math.max(-turnLimit,Math.min(turnLimit,angle*.54))
}

export class Locomotion{
  private speed=0
  private heading=0
  private walking=0

  reset(){
    this.speed=0
    this.heading=0
    this.walking=0
  }

  step(input:Axis,yaw:number,maxSpeed:number,walk=false):Stride{
    const {x,z}=input
    if(!(maxSpeed>0)||!Number.isFinite(maxSpeed)||!Number.isFinite(x)||!Number.isFinite(z)){
      this.reset()
      return {yaw,heading:yaw,distance:0,moving:false}
    }
    // Both control schemes already apply their own stick dead zone. As with
    // the original controller, all active axes request the same top speed.
    if(x||z){
      // The stick's inner ring and Shift select the same measured stride.
      // Blend at speed changes, without delaying a turn or a dodge.
      this.walking=!this.speed?Number(walk):Math.min(1,Math.max(0,this.walking+(walk?1:-1)/6))
      const goal=Math.atan2(x,z)
      const delta=this.heading-goal
      const alignment=Math.cos(delta)
      // Project old momentum into the requested direction. Retain a small
      // lateral component through bends, none for turns of 120° or more.
      const carry=this.speed*.34*Math.max(0,Math.min(1,1+2*alignment))
      this.heading=goal+(alignment>.999998?0:Math.atan2(carry*Math.sin(delta),1+carry*alignment))
      const retained=this.speed*((1+alignment)*.5)**2
      this.speed=Math.min(1,.37+.86*retained)
      yaw=turn(yaw,goal)
    }else{
      // Brake in three ticks from full speed, covering less than one normal
      // step in total. A click destination has a 15 cm capture radius.
      this.speed=Math.max(0,.76*this.speed-.24)
      if(!this.speed)return {yaw,heading:yaw,distance:0,moving:false}
      yaw=turn(yaw,this.heading)
    }
    const pace=maxSpeed+(Math.min(1.76,maxSpeed)-maxSpeed)*this.walking
    return {yaw,heading:this.heading,distance:this.speed*pace/hz,moving:true}
  }
}
