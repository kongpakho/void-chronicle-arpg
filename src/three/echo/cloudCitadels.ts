import * as T from 'three'
import {mulberry32} from '../../game/rng.js'
import {basic,batch,box,mesh,paint,PI,round,turn} from './art'

// Swallows pass through the gap between the aqueducts, banking together
// before the next crossing. All silhouettes share one dynamic buffer.
function swallows(scene:T.Scene){
  const count=9
  const points=new T.BufferAttribute(new Float32Array(count*6*3),3)
  points.setUsage(T.DynamicDrawUsage)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',points)
  const flock=mesh(scene,geo,new T.MeshBasicMaterial({color:0x211c43,side:T.DoubleSide}))
  flock.frustumCulled=false
  return (t:number)=>{
    flock.visible=!scene.userData.echoLowPower
    if(!flock.visible)return
    for(let i=0;i<count;i++){
      const angle=t*.143-.14-i*.036
      const x=19*Math.sin(angle)+.38*Math.cos(i*13)
      const y=.42+.64*Math.sin(i*23)+1.03*Math.sin(angle*3+i*.05)
      const z=-43+9*Math.cos(angle)+1.63*Math.cos(i*5)
      const flap=Math.sin(t*14+i*16)*(.52+.46*Math.cos(t*1.37+i))
      const bank=.55*Math.cos(angle*3)
      const size=.22+.044*Math.cos(i)
      const heading=size*Math.cos(angle)
      let j=i*6
      for(let s=-1;s<=1;s+=2){
        points.setXYZ(j++,x-heading*.57,y,z)
        points.setXYZ(j++,x+heading*.52,y+.03,z+s*.042)
        points.setXYZ(j++,x+heading*.88+s*size,y+size*(flap+s*bank+.45),z+s*size)
      }
    }
    points.needsUpdate=true
  }
}

// Two open arcades run into the valley at different depths. Broken sight
// lines between the piers reveal the clouds drifting between them.
export function cloudCitadels(scene:T.Scene){
  const city=new T.Group()
  city.name='Bridges of the evening star'
  scene.add(city)
  const random=mulberry32(4537)
  const wall=new T.MeshLambertMaterial({color:0x504670})
  const slate=new T.MeshLambertMaterial({color:0x303052})
  const trim=new T.MeshLambertMaterial({color:0x99849c})
  const warm=basic(0xff9e45),ice=basic(0xbad0ff)
  warm.color.multiplyScalar(3.6)
  function spire(x:number,y:number,z:number,w:number,h:number,detail:boolean){
    round(city,wall,x,y-5,z,w*.83,w,10,detail?8:5)
    round(city,slate,x,y+h*.5,z,.012,w*.98,h,detail?8:5)
    round(city,trim,x,y+h,z,.008,.055,h*.5,4)
    round(city,trim,x,y,z,w*.94,w,.12,detail?8:5)
    if(!detail)return
    for(const v of [-.23,-2.12,-3.56])round(city,trim,x,y+v,z,w*.94,w,.12,8)
    for(let i=0;i<5;i++){
      const a=i*PI/4-PI/2,s=Math.sin(a),c=Math.cos(a)
      round(city,slate,x+s*w*.82,y-1.45,z+c*w*.82,.086,.174,5.1,5)
      round(city,trim,x+s*w*.82,y+.87,z+c*w*.82,.01,.091,1.07,5)
      if(i===4)continue
      for(const v of [-.96,-2.89,-4.33]){
        if(random()<.25)continue
        const b=a+PI/8
        const glass=random()<.88?warm:ice
        const depth=w*(.85-v*.017)+.03
        for(let k=-1;k<=1;k++){
          const dx=k*w*.119
          mesh(city,new T.PlaneGeometry(w*.067+.019,k===0?.77:.56),glass,
            x+Math.sin(b)*depth+dx*Math.cos(b),y+v,z+Math.cos(b)*depth-dx*Math.sin(b)).rotation.y=b
        }
      }
    }
  }
  function cliff(x:number,y:number,z:number,r:number,height:number){
    round(city,wall,x,y-8,z,r,r*1.26,16,9)
    for(let i=0;i<13;i++){
      const a=turn*i/13
      const xx=x+Math.sin(a)*r,zz=z+Math.cos(a)*r
      const column=mesh(city,new T.DodecahedronGeometry(1),i%3?wall:slate,xx,y-8-random()*4,zz)
      column.scale.set(.6+random()*.8,9,.7+random())
      column.rotation.z=random()*.23-.117
      if(i%2)spire(xx,y+random()*height*.39,zz,.38+random()*.38,.7+random()*2,false)
    }
    spire(x,y+height*.53,z,r*.37,height*.38,true)
    for(let i=0;i<5;i++){
      const a=turn*i/5
      spire(x+Math.sin(a)*r*.64,y+height*(.12+random()*.28),z+Math.cos(a)*r*.64,
        r*.19,height*(.17+random()*.18),Math.abs(x)<12||i===0)
    }
  }
  const distant=[-34,-5.4,-33,.38,17] as const
  const close=[-27,-4.15,-12,.62,14] as const
  function bridge(x:number,y:number,z:number,yaw:number,count:number){
    const span=4.6
    const arch=new T.Shape()
    arch.moveTo(0,0);arch.lineTo(span,0);arch.lineTo(span,-4.6)
    arch.bezierCurveTo(span-.39,-2.41,span-.74,-1.35,span/2,-.59)
    arch.bezierCurveTo(.74,-1.35,.39,-2.41,0,-4.6);arch.closePath()
    const deck=new T.Group()
    deck.position.set(x,y,z);deck.rotation.y=yaw
    for(let i=0;i<count;i++){
      const xx=i*span
      mesh(deck,new T.ExtrudeGeometry(arch,{depth:.92,bevelEnabled:false,curveSegments:6}),wall,xx,0,0)
      box(deck,trim,xx+span/2,.07,.5,span,.14,1.29)
      box(deck,slate,xx+span/2,-.29,.5,span,.12,1.16)
      box(deck,trim,xx+span/2,.55,1.04,span,.055,.12)
      for(let j=0;j<7;j++)box(deck,wall,xx+j*span/7,.27,1.04,.071,.53,.089)
      round(deck,wall,xx,-6.47,.52,.36,.82,14,8)
      round(deck,trim,xx,-2.35,.52,.52,.57,.34,8)
      round(deck,slate,xx,.32,.52,.231,.419,1.25,6)
      round(deck,warm,xx,1.16,.52,.123,.133,.41,6)
      round(deck,slate,xx,1.72,.52,.02,.24,.86,5)
    }
    deck.updateMatrix()
    for(const block of [...deck.children]){
      block.applyMatrix4(deck.matrix);city.add(block)
    }
  }
  bridge(...distant)
  bridge(...close)
  cliff(1.5,-5.6,-48,3.88,7.22)
  cliff(-17,-5.38,-41,3.4,4.09)
  cliff(-8.8,-4.3,-25,2.42,3.72)
  cliff(14,-4.44,-40,4.2,7.66)
  for(const s of [-1,1]){
    cliff(19.4*s,-4.7,-18,3.18,7.91)
    cliff(14.9*s,-3.88,-9,2.06,6.39)
  }
  batch(city)

  const spray=paint(96,256,c=>{
    for(let i=0;i<180;i++){
      const x=random()*96
      c.fillStyle='#d2ceff';c.globalAlpha=random()*.37
      c.fillRect(x,0,1+random()*3,256)
      const y=random()*256
      c.fillStyle='#fff'
      c.fillRect(x,y,1,40);c.fillRect(x,y-256,1,40)
    }
  })
  spray.wrapT=T.RepeatWrapping
  const falls=new T.MeshBasicMaterial({map:spray,transparent:true,depthWrite:false,opacity:.68})
  const streams=new T.Group()
  scene.add(streams)
  for(const [x,w,near] of [[-5.1,.74,1],[-4.56,.27,1],[5.78,1.31,1],[-13.43,.81,0],[8.64,.67,0]]){
    const [origin,y,z,yaw]=near?close:distant
    const face=z-(x-origin)*Math.tan(yaw)+1.2/Math.cos(yaw)
    mesh(streams,new T.PlaneGeometry(w,11),falls,x,y-5.5,face).rotation.y=yaw
  }
  batch(streams)
  const birds=swallows(scene)
  return (t:number)=>{spray.offset.y=t*.48;birds(t)}
}
