import * as T from 'three'
import type {Court} from './courts'

// Keep each rigid architectural bay in its own local frame. Moving a whole
// bay also moves its lights, animated attachments and shadow casters without
// distorting stone blocks, round windows, chains or moving machinery.
export class CourtScenery {
  private readonly bays:{group:T.Group,side:number,end:number}[]=[]
  private current:Court|null=null
  x=0
  z=0
  private insetX:number
  private insetZ:number
  constructor(insetX=5.23,insetZ=4.82){this.insetX=insetX;this.insetZ=insetZ}

  bay(parent:T.Object3D,side:number,end=0){
    const group=new T.Group()
    group.position.set(side*this.x,0,end*this.z)
    this.bays.push({group,side,end})
    parent.add(group)
    return group
  }

  fit(court:Court|null){
    if(this.current===court)return false
    this.current=court
    this.x=court?court.x-this.insetX:0
    this.z=court?court.z-this.insetZ:0
    for(const {group,side,end} of this.bays)group.position.set(side*this.x,0,end*this.z)
    return true
  }
}
