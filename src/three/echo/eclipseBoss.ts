import * as T from 'three'
import {basic,batch,box,mesh,metal,PI,tube,turn} from './art'
import {arc,gem,jewel,sides,star} from './armour-parts'

// The five crowns use the same bones as the original helmet and cuirass.
// Nothing on the shared actor, including its hit-flash materials, is replaced.
export function eclipseBoss(root:T.Object3D,index:number,tint:number){
  const night=metal(0x181529,.43,.63),brass=metal(0xedbb70,.36,.68),fire=basic(tint)
  night.color.lerp(fire.color,.15)
  night.emissive.copy(fire.color).multiplyScalar(.11)
  const layers:T.Group[]=[]
  function layer(bone:string){
    const joint=root.getObjectByName(bone)
    if(!joint)throw new Error('Missing eclipse attachment '+bone)
    const p=new T.Group()
    p.name='eclipse:'+index+':'+bone
    joint.add(p);layers.push(p)
    return p
  }
  const head=layer('Head'),back=layer('spine_03')
  const crest=layer('spine_03'),aureole=layer('spine_03')
  // Blades expressed as endpoints make it easy to keep their roots tucked
  // behind the shoulders while spreading the tips beyond the helmet.
  function shard(p:T.Group,m:T.Material,x:number,y:number,z:number,u:number,v:number,r:number,d=r*.55){
    const n=jewel(p,m,(x+u)/2,(y+v)/2,z,r,Math.hypot(u-x,v-y)/2,d)
    n.rotation.z=Math.atan2(x-u,v-y)
  }
  function faceGem(x:number,y:number,z:number,k:number){
    star(head,brass,x,y,z,.099*k,.129*k,.019)
    gem(head,fire,x,y,z+.014,.033*k,.053*k,.022)
  }
  if(index===0){
    // The gaoler's locked visor, castellated crest and iron chain loops.
    for(let i=-2;i<=2;i++){
      const x=i*.066
      box(head,i%2?brass:night,x,.113,.232-Math.abs(i)*.014,.026,.325,.047)
      jewel(head,fire,x,.29,.166,.021,.052,.027)
    }
    faceGem(0,.169,.259,.77)
    for(const s of sides){
      for(let i=0;i<3;i++){
        const x=s*(.225+i*.115)
        box(back,night,x,.237,-.177,.103,.362-.048*i,.124)
        box(back,brass,x,.37-i*.022,-.177,.118,.035,.141)
        jewel(back,fire,x,.434-i*.022,-.177,.042,.095,.043)
      }
      for(let i=0;i<6;i++){
        const x=s*(.43+.058*i)
        const n=arc(back,i%3?brass:night,x,.23-.048*i-.105*Math.sin(i*.64),-.179,.069,.018)
        n.rotation.y=i%2?.89:-.46
      }
      shard(crest,fire,s*.27,.23,-.222,s*.54,.743,.065)
      arc(aureole,fire,s*.755,-.012,-.177,.104,.012)
      jewel(aureole,brass,s*.755,-.117,-.177,.075,.165,.06)
    }
  }else if(index===1){
    // Twin pennons and tall spear fins on the outrider's helm.
    faceGem(0,.17,.245,.78)
    for(const s of sides){
      shard(head,brass,s*.115,.139,.062,s*.25,.552,.054)
      shard(head,fire,s*.174,.204,.078,s*.219,.417,.023)
      for(let i=0;i<3;i++){
        const u=s*(.484+.105*i),v=.789-.176*i
        shard(back,i===1?brass:night,s*.162,.016,-.199,u,v,.084)
        shard(back,fire,s*.269,.164,-.145,u,v,.019)
      }
      shard(crest,brass,s*.25,.16,-.216,s*.889,.4,.058)
      shard(aureole,fire,s*.25,.017,-.198,s*.803,.13,.052)
    }
  }else if(index===2){
    // Inverted clockwork mounted behind the veil. The broken hands turn
    // counter-clockwise after the first break in the boss's health bar.
    faceGem(0,.089,.214,1)
    const y=.337
    arc(back,night,0,y,-.236,.519,.051)
    arc(back,brass,0,y,-.19,.511,.024)
    for(let i=0;i<12;i++){
      const a=turn*i/12
      jewel(back,i%3?brass:fire,.511*Math.sin(a),y+.511*Math.cos(a),-.174,
        .029,i%3?.066:.139,.027).rotation.z=-a
    }
    crest.position.set(0,y,-.262)
    shard(crest,fire,0,-.16,0,0,.57,.043)
    shard(crest,brass,-.08,.057,0,.397,-.28,.059)
    arc(aureole,fire,0,y,-.226,.622,.012)
    for(const s of sides){
      arc(head,brass,s*.169,.128,.038,.116,.014).rotation.y=s*1.02
      jewel(head,fire,s*.234,.045,.039,.031,.076,.029)
    }
  }else if(index===3){
    // Sloped beak and a fan of long black primary feathers rimmed with ice.
    jewel(head,brass,0,.069,.221,.075,.15,.111).rotation.x=-.72
    for(const s of sides){
      shard(head,night,s*.052,.113,.185,s*.268,.334,.068)
      shard(head,fire,s*.01,.07,.231,s*.163,.148,.022,.016)
      for(let i=0;i<6;i++){
        const u=s*(.774+.163*Math.sin(i*.62)),v=.781-.133*i
        const z=-.206-.013*i
        shard(back,i===1?brass:night,s*.192,.124,z,u,v,.104)
        shard(back,fire,s*.46,.2+(v-.24)*.23,z+.053,u,v,.021)
      }
      shard(crest,brass,s*.189,.182,-.22,s*.533,.845,.066)
      for(let i=0;i<3;i++)
        shard(aureole,fire,s*.266,.089,-.197,s*(.92-.128*i),-.014-.147*i,.05)
    }
  }else{
    // A dark sun with copper prominences surrounds the king's forked crown.
    const y=.373
    mesh(back,new T.CylinderGeometry(.362,.362,.043,32),night,0,y,-.29).rotation.x=PI/2
    arc(back,fire,0,y,-.29,.368,.024)
    arc(back,brass,0,y,-.29,.422,.011)
    for(let i=0;i<16;i++){
      const a=turn*i/16,r=i%2?.5:.6
      jewel(back,i%2?brass:fire,r*Math.sin(a),y+r*Math.cos(a),-.287,
        .033,i%2?.075:.151,.032).rotation.z=-a
    }
    for(const s of sides){
      tube(head,brass,[[s*.152,.115,0],[s*.228,.206,0],[s*.213,.295,0],[s*.131,.404,0]],.029,9)
      jewel(head,fire,s*.139,.422,0,.028,.062,.025)
      shard(crest,night,s*.224,.129,-.186,s*.782,.515,.093)
      shard(crest,brass,s*.266,.175,-.135,s*.782,.515,.037)
    }
    faceGem(0,.158,.194,.65)
    arc(aureole,fire,0,y,-.286,.656,.012)
  }
  for(const p of layers)batch(p)
  const base=new T.Color(tint)
  function draw(phase:number,t:number,still:boolean){
    head.visible=back.visible=true
    crest.visible=phase>=2
    aureole.visible=phase>=3
    if(index===2)crest.rotation.z=still?.58:t*.52
    fire.color.copy(base).multiplyScalar(1+.32*(phase-1)+(still?0:.11*Math.sin(3*t)))
  }
  return {draw,hide(){for(const p of layers)p.visible=false}}
}
