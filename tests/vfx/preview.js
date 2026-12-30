import * as T from 'three'
import {Duel,emptyInput,enemy,STEP} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {weaponFX} from '../../src/three/echo/weaponFX.ts'
import {techniqueFX} from '../../src/three/echo/techniqueFX.ts'
import {weaponLibrary} from '../../src/three/echo/weaponLibrary.ts'

const status=document.querySelector('pre')
const renderer=new T.WebGLRenderer({antialias:true})
renderer.setSize(480,246)
renderer.setClearColor(0x101a2d)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,480/246,.05,80)
const grid=new T.GridHelper(50,50,0x203350,0x192841)
// Three uses one shared quad for all Sprites. Measure against its idle cost.
const sprite=new T.Sprite()
scene.add(sprite)
camera.position.z=4
renderer.render(scene,camera)
scene.remove(sprite)
sprite.material.dispose()
const baseline=renderer.info.memory.geometries
scene.add(grid)
const halo=new T.Texture(),weapon=weaponFX(scene,halo),tech=techniqueFX(scene,halo)
const library=weaponLibrary(scene)
const errors=[]
renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getProgramInfoLog(p)+gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))
const frames=document.querySelector('main')
const labels=['C','X1','X2','X3','V']
const params=new URLSearchParams(location.search)
const solo=params.has('solo'),still=params.has('still'),low=params.has('low')
scene.userData.echoLowPower=low
let peak=0
for(const id of weaponIds){
  await library.prepare(id)
  const root=scene.getObjectByName('武技特效')
  if(!root)throw Error(id+' failed to load')
  for(let slot=-1;slot<4;slot++){
    const g=new Duel(9)
    g.setWeapon(id)
    g.setTechnique(slot===3||slot<0?0:slot,3)
    g.technique.energy=100
    const m=enemy('warden',g.hero.x,g.hero.z-3,8)
    m.hp=m.max=20000;m.speed=0;g.enemies=[m]
    const base=weapons[id],spec=slot<0?null:techniqueFor(id,slot,3)
    const hits=spec?.hits??base.skillHits
    const frame=slot<0?hits[0]+({sword:-2,twins:8,greatsword:5,spear:0,staff:2})[id]:
      hits[0]+(id==='sword'&&spec.shape==='line'?-1:3)
    const figure=document.createElement('figure'),caption=document.createElement('figcaption'),img=new Image()
    caption.textContent=labels[slot+1]+'　'+(spec?.name??base.skill)
    figure.append(img,caption);frames.append(figure)
    for(let i=0;i<(spec?.ticks??base.skillTicks);i++){
      g.step({...emptyInput(),weaponSkill:!i&&slot<0,technique:!i&&slot>=0&&slot<3,ultimate:!i&&slot===3})
      const e=g.technique.effect??g.weaponArt.effect
      if(e?.tick!==i)throw Error(id+' '+slot+' '+i)
      const lane=spec?['dash','line'].includes(spec.shape):['sword','spear'].includes(id)
      const mid=lane?(e.origin.z+e.targets[0].z)/2:e.z
      const focus=new T.Vector3(e.x,.6,mid)
      const zoom=slot===3?1.65:lane?1.12:1.15
      camera.position.set(6,7,5).multiplyScalar(zoom).add(focus)
      camera.lookAt(focus)
      camera.updateMatrixWorld()
      if(!solo){weapon.draw(g,STEP,still);tech.draw(g,still)}
      library.draw(g,camera,still)
      if(slot<0&&frame===i&&root.visible!==(!still&&!low))errors.push(id+' visibility')
      if(i===frame||hits.includes(i)||i===hits[0]-3||i===hits[0]+6){
        renderer.render(scene,camera)
        peak=Math.max(peak,renderer.info.render.calls)
        if(renderer.getContext().getError())errors.push(id+' GL error')
        if(i===frame)img.src=renderer.domElement.toDataURL()
      }
    }
    weapon.reset();tech.reset()
  }
  library.reset()
}
weapon.dispose();tech.dispose();halo.dispose()
scene.remove(grid);grid.dispose()
const {geometries,textures}=renderer.info.memory
if(geometries!==baseline||textures)errors.push(JSON.stringify({baseline,geometries,textures}))
status.textContent=errors.length?errors.join('\n'):'Three r'+T.REVISION+'   /   25 招   /   峰值 '+peak+' 次繪製   /   WebGL 通過'
renderer.dispose()
