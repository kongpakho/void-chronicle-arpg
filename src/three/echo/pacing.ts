// Average real render frames rather than simulation steps. A single long
// shader compile must not permanently switch off reflections on a fast GPU.
export class RenderBudget {
  private elapsed=0
  private frames=0
  private bad=0
  private good=0
  private warmup=1.2
  private trial=0
  private recovery=[9,9,9]
  private automatic=0
  private fixed:number|null=null
  get level(){return this.fixed??this.automatic}
  setQuality(quality:'auto'|'full'|'balanced'|'fast'){
    const next=quality==='auto'?null:quality==='full'?0:quality==='balanced'?1:2
    if(this.fixed===next)return
    this.fixed=next
    this.roomChanged()
  }

  roomChanged(){
    this.trial=0
    this.recovery.fill(9)
    this.restart()
  }
  private restart(){
    this.warmup=.8
    this.bad=this.good=this.frames=this.elapsed=0
  }
  sample(dt:number,hidden:boolean){
    if(this.fixed!==null||hidden||dt>.2||dt<=0)return
    this.trial=Math.max(0,this.trial-dt)
    if(this.warmup>0){this.warmup-=dt;return}
    this.elapsed+=dt
    this.frames++
    if(this.elapsed<.86)return
    const fps=this.frames/this.elapsed
    this.frames=this.elapsed=0
    this.bad=fps<36?this.bad+1:0
    this.good=fps>55?this.good+1:0
    const next=this.bad>=2?Math.min(2,this.level+1):
      this.good>=this.recovery[this.level]?Math.max(0,this.level-1):this.level
    if(next!==this.level){
      // A GPU may handle one preset comfortably and stall on the next. Space
      // out retries for that boundary if the upgrade immediately fails.
      if(next>this.level){
        this.recovery[next]=this.trial>0?Math.min(72,this.recovery[next]*2):9
        this.trial=0
      }else this.trial=5
      this.automatic=next
      this.restart()
    }
  }
  get scale(){return this.level===0?1:this.level===1?.87:.74}
  get mirrorInterval(){return this.level===0?1/32:1/18}
  get shadowInterval(){return this.level===0?1/60:this.level===1?1/35:1/26}
}
