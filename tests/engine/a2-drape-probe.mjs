import * as T from 'three'
import {encounter,choreography,at} from '../../a2/encounter.mjs'
import {mountRigs} from './a2-rigs.mjs'
const rigs=mountRigs(),names=['hero','echo','boss']
const v=()=>new T.Vector3(),p=v(),q=v()
function volumes(r,scale){
 const pos=n=>r.root.getObjectByName(n).getWorldPosition(v())
 const ball=(a,b,d)=>[new T.Line3(pos(a),pos(b)),d*scale]
 const list=[ball('pelvis','spine_03',.225),ball('neck_01','Head',.152)]
 for(const s of ['l','r'])for(const [a,b,d] of [['thigh','calf',.145],['calf','foot',.108],['upperarm','lowerarm',.103],['lowerarm','hand',.08]])
   list.push(ball(a+'_'+s,b+'_'+s,d))
 return list
}
export function probe(input=choreography,count=at(1800)){
 const g=encounter(),all=[]
 for(const name of names)rigs[name].resetPhysics()
 rigs.update(g,0,1/60,false)
 for(let i=0;i<count;i++){
  g.events.length=0
  g.step(input(g,i))
  for(const e of g.events){
    if(e.kind==='damage')rigs.hero.react('damage',e.angle,e.value)
    if(e.kind==='sync'||e.kind==='pincer')rigs.hero.react('sync')
  }
  rigs.update(g,(i+1)/60,1/60,false)
  const active=names.filter(n=>rigs[n].root.visible&&(n!=='boss'||g.enemies[0].hp>0))
  const shapes=Object.fromEntries(active.map(n=>[n,volumes(rigs[n],n==='boss'?1.7775:1.13)]))
  for(const n of active){
   const r=rigs[n],cape=r.root.getObjectByName('Star mantle')
   cape.updateWorldMatrix(true,false)
   const verts=cape.geometry.attributes.position
   let below=100,body=0,other=0,max=0,joint='',stretch=0
   for(let j=0;j<verts.count;j++){
    p.fromBufferAttribute(verts,j).applyMatrix4(cape.matrixWorld)
    below=Math.min(below,p.y)
    if(j<31)continue
    stretch=Math.max(stretch,p.distanceTo(q.fromBufferAttribute(verts,j-31).applyMatrix4(cape.matrixWorld)))
    for(const k of active)for(const [index,[segment,radius]] of shapes[k].entries()){
      const penetration=radius-p.distanceTo(segment.closestPointToPoint(p,true,q))
      if(penetration>.0001){
        if(n===k)body++
        else other++
        if(penetration>max){max=penetration;joint=k+index}
      }
    }
   }
   const h=g.hero,m=g.enemies[0],f=n==='boss'?m:g[n]
   const dist=k=>k!==n&&active.includes(k)?Math.hypot(r.root.position.x-rigs[k].root.position.x,r.root.position.z-rigs[k].root.position.z):99
   all.push({i:i+1,n,pose:f.pose,body,other,below,max,joint,stretch,boss:dist('boss'),hero:dist('hero'),echo:dist('echo'),warp:f.warp})
  }
 }
 return all
}
if(process.argv[1].endsWith('a2-drape-probe.mjs'))console.log(JSON.stringify(probe()))
