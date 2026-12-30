import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {parseMocap}=await import('../../src/three/echo/mocapMotion.ts')
const {cast}=await import('../../a2/cast.js')
hooks.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const read=p=>readFile(new URL('../../'+p,import.meta.url))
const parse=async path=>new GLTFLoader().parseAsync(new Uint8Array(await read(path)).buffer,'')
const art=new Art(),texture=new T.Texture()
art.models.knight=await parse('public/echo/knight.glb')
art.mocap=parseMocap(JSON.parse(await read('public/echo/mocap.json')))
try{art.strikes=JSON.parse(await read('art_raw/opengame/knight.json'))}catch(e){if(e.code!=='ENOENT')throw e}
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
const sets={Vesper:[],Sexton:[]}
;(await parse('public/a2/vestments.glb')).scene.traverse(o=>{
  if(o.isMesh)sets[o.userData.role].push({...o.userData,geometry:o.geometry})
})
const {parseActions}=await import('../../a2/actions.mjs')
const packed=new Uint8Array(await read('public/a2/convergence.bin')).buffer
const actions=parseActions(packed)

export {actions,packed}
export const mountRigs=()=>cast(new T.Scene(),art,texture,sets,actions)
