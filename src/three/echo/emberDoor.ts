import * as T from 'three'
import {basic,batch,box,glow,mesh,metal,PI,round,tube} from './art'

// One opaque surface holds the moving coals and the brighter streamers.
// The heat is local to the opening and adds no lights to the plaza.
function fire(){
  return new T.ShaderMaterial({
    uniforms:{clock:{value:0}},
    vertexShader:`
      varying vec2 arch;
      void main(){
        arch=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float clock;
      varying vec2 arch;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 k=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(k),hash(k+vec2(1.,0.)),f.x),
                   mix(hash(k+vec2(0.,1.)),hash(k+1.),f.x),f.y);
      }
      void main(){
        float cap=clamp((arch.y-1.54)/.94,0.,1.);
        float edge=abs(arch.x)/max(.04,.644*(1.-cap*cap));
        vec2 p=vec2(arch.x*5.,arch.y*1.61-clock*1.36);
        p.x+=.58*sin(arch.y*3.8-clock*1.9)+noise(p*.85);
        float ember=.58*noise(p)+.29*noise(p*2.4)+.13*noise(p*5.6);
        float wall=smoothstep(.4,.99,edge);
        float glow=.17+.72*wall+.44*exp(-arch.y*2.8);
        float heat=smoothstep(.43,.91,ember+glow*.47);
        vec3 color=mix(vec3(.064,.003,.036),vec3(.73,.018,.01),glow);
        color+=heat*heat*vec3(2.7,.24,.008);
        color+=vec3(1.8,.68,.065)*pow(heat,6.);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}

function build(scene:T.Scene,smoke:T.Texture){
  const root=new T.Group(),opening=new T.Group(),frame=new T.Group()
  root.name='Ember gate'
  // Leave the interaction point (-2.25,-4.73) and the walkable edge clear.
  root.position.set(-2.25,0,-4.73)
  opening.position.z=-.39
  scene.add(root);root.add(opening);opening.add(frame)
  const iron=metal(0x492132,.52,.44),gold=metal(0xf1a65e,.34,.69)
  const hot=basic(0xff7726)
  hot.color.multiplyScalar(3.36)
  const shape=new T.Shape()
  shape.moveTo(-.65,.024);shape.lineTo(-.65,1.54)
  shape.quadraticCurveTo(-.65,2.01,0,2.48)
  shape.quadraticCurveTo(.65,2.01,.65,1.54)
  shape.lineTo(.65,.024);shape.closePath()
  const sheet=fire()
  mesh(opening,new T.ShapeGeometry(shape,16),sheet)
  for(const side of [-1,1]){
    const x=side*.756
    round(frame,iron,x,.877,0,.125,.154,1.754,8)
    for(const y of [.121,.38,1.37,1.58]){
      round(frame,gold,x,y,0,.158,.179,.068,8)
    }
    round(frame,iron,x,1.93,0,.01,.144,.573,6)
    round(frame,gold,x,2.217,0,.007,.072,.393,6)
    box(frame,hot,x,.867,.139,.033,.845,.023)
    for(const [r,w,z,m] of [[.72,.109,0,iron],[.8,.028,.066,gold],[.69,.023,.105,gold],[.636,.016,.08,hot]] as const){
      const path=Array.from({length:9},(_,i)=>{
        const u=i/8
        return [side*r*(1-u*u),1.54+u*(.94+r-.65),z]
      })
      tube(frame,m,path,w,14)
    }
    box(frame,hot,side*.637,.79,.074,.026,1.53,.04)
    const fin=mesh(frame,new T.OctahedronGeometry(.073),gold,x,1.56,.162)
    fin.scale.y=2.15
    // The downward chevrons are visible even when the flames dim.
    for(const y of [1.07,1.31]){
      box(frame,gold,side*.164,y,.084,.393,.043,.054).rotation.z=side*.56
    }
  }
  box(frame,iron,0,.055,0,1.88,.11,.335)
  box(frame,hot,0,.114,.097,1.38,.026,.043)
  for(const [y,r,length,m] of [[2.565,.156,.285,gold],[2.55,.082,.174,hot],
    [1.65,.201,.35,iron],[1.65,.145,.277,gold],[1.65,.086,.191,hot]] as const){
    const jewel=mesh(frame,new T.OctahedronGeometry(r),m,0,y,.194-r*.58)
    jewel.scale.set(1,length/r,.24);jewel.rotation.y=PI/4
  }
  batch(frame)
  const pool=glow(opening,smoke,0,.154,.179,1.81,0xff4f10,.94)
  pool.scale.y=.46
  return {root,sheet,pool}
}

export function emberDoor(scene:T.Scene,smoke:T.Texture){
  const still=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
  let gate:ReturnType<typeof build>|undefined
  return (time:number,unlocked:boolean)=>{
    if(!unlocked){
      if(gate)gate.root.visible=false
      return
    }
    gate??=build(scene,smoke)
    gate.root.visible=true
    const t=still?.63:time
    gate.sheet.uniforms.clock.value=t
    gate.pool.material.opacity=.86+.083*Math.sin(4.1*t)
  }
}
