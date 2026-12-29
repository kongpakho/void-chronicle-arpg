import * as T from 'three'
import {round,tube,turn} from './art'
import type {TownPalette} from './plaza'
import {mulberry32} from '../../game/rng.js'

// Folded leaves, hanging racemes, and fallen petals use the same four
// triangles. Wind is evaluated on the GPU, even on the dense balcony vines.
export function wisteria(scene:T.Scene,p:T.Group,m:TownPalette){
  const rand=mulberry32(81364)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -.469,.58,.215, 0,.62,-.058, .469,.58,.215, 0,1,.28
  ],3))
  geo.setIndex([0,2,1,0,3,2,1,2,4,2,3,4])
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.84})
  const wind={value:0}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.townWind=wind
    shader.vertexShader='uniform float townWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',[
      '#include <begin_vertex>',
      'vec3 root = instanceMatrix[3].xyz;',
      'float sway = sin(townWind * 1.82 + root.x * .62 + root.z) * smoothstep(.02, 1., root.y);',
      'transformed.z += position.y * (.18 * sway + .081 * sin(root.y * 4. + townWind * 2.1));',
    ].join('\n'))
  }
  const leaves=[0x1b423b,0x355642,0x545d3e,0x374454,0x657439]
  const flowers=[0x7c4eac,0xab65c4,0xb879d3,0xea9ada,0xf4bfeb]
  const temp=new T.Object3D()
  const matrices:T.Matrix4[]=[],colors:T.Color[]=[]
  function leaf(x:number,y:number,z:number,r:number,h:number,angle:number,tint:number){
    temp.position.set(x,y,z)
    temp.rotation.set(.136+rand()*.5,turn*rand(),angle,'YXZ')
    temp.scale.set(r,h,r)
    temp.updateMatrix()
    matrices.push(temp.matrix.clone())
    colors.push(new T.Color(tint).multiplyScalar(.81+.47*rand()))
  }
  function sprig(x:number,y:number,z:number,span:number){
    for(let i=0;i<37;i++){
      const a=rand()*turn,r=rand()*span
      leaf(x+Math.sin(a)*r,y+(rand()-.44)*span*.63,z+Math.cos(a)*r,
        .078+rand()*.112,.12+rand()*.226,rand()*3.86,leaves[i%5])
    }
    for(let j=0;j<6;j++){
      const a=turn*rand(),r=span*(.44+rand()*.56)
      const px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r
      const length=(.75+rand()*1.34)*span
      for(let i=0;i<16;i++){
        const u=i/16,angle=i*2.39,offset=(1-u)*.069
        const size=(.134-.084*u)*(.77+rand()*.38)
        leaf(px+offset*Math.sin(angle)+.034*Math.sin(4*u),y-u*length,pz+offset*Math.cos(angle),
          size,size*1.39,2.31+rand()*.96,flowers[Math.floor(rand()*2+u*3)])
      }
    }
  }
  function pot(x:number,z:number,s:number){
    round(p,m.bronze,x,.33*s,z,.411*s,.253*s,.66*s,9)
    round(p,m.brass,x,.651*s,z,.442*s,.435*s,.079*s,9)
    tube(p,m.wood,[[x,.6*s,z],[x+.07*s,.89*s,z+.05],[x-.09*s,1.21*s,z]],.064*s,7)
    for(let i=0;i<6;i++){
      const a=i*turn/6
      sprig(x+.36*Math.sin(a)*s,(1.23+.19*rand())*s,z+.36*Math.cos(a)*s,s*.34)
    }
    sprig(x,1.62*s,z,s*.43)
  }
  pot(6.96,1.32,1.11);pot(6.91,4.572,.86);pot(-2.91,-5.932,.84)
  tube(p,m.wood,[[-7.02,0,-.362],[-6.932,1.93,-.29],[-6.486,3.43,-.382],[-6.646,5.94,-1.02]],.154,19)
  for(const side of [-1,1]){
    const z=side*2.47-1.16
    tube(p,m.wood,[[-6.54,3.63,-.37],[-6.23,4.67,z*.48],[-5.92,5.38,z],[-4.94,5.84,z+.18]],.083,12)
    for(let i=0;i<8;i++)sprig(-6.668+i*.258,5.12+i*.103+rand()*.29,z+rand()*.62,.48+rand()*.264)
  }
  for(let i=0;i<17;i++)sprig(-6.42-rand()*.32,4.79+rand()*.19,-5.32+i*.49,.38+rand()*.16)
  for(let i=0;i<115;i++){
    const side=i%2?1:-1
    const x=side*(6.78-3.55*rand()**2),z=rand()*8.5-3.15
    leaf(x,.029,z,.045,.071,1.58,flowers[i%5])
  }
  const foliage=new T.InstancedMesh(geo,mat,matrices.length)
  for(let i=0;i<matrices.length;i++){
    foliage.setMatrixAt(i,matrices[i]);foliage.setColorAt(i,colors[i])
  }
  scene.add(foliage)
  const petals=new T.InstancedMesh(geo,mat,44)
  petals.frustumCulled=false
  for(let i=0;i<petals.count;i++)petals.setColorAt(i,new T.Color(flowers[i%5]))
  scene.add(petals)
  return (t:number)=>{
    wind.value=t
    petals.visible=!scene.userData.echoLowPower
    if(!petals.visible)return
    for(let i=0;i<petals.count;i++){
      const u=(t*(.119+.032*Math.cos(i*3))+i*.618)%1
      temp.position.set(-6.29+u*5.13+.37*Math.sin(i+t*2.1),5.28*(1-u),3.99*Math.cos(i*4.8)+Math.sin(t+i)*.29)
      temp.rotation.set(t*3.1+i,-t*1.57,i+t*2.3)
      temp.scale.set(.058,.079,.058).multiplyScalar(Math.min(1,(1-u)*8))
      temp.updateMatrix();petals.setMatrixAt(i,temp.matrix)
    }
    petals.instanceMatrix.needsUpdate=true
  }
}
