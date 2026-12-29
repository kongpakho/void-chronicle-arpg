import type {RenderBudget} from './pacing'

export type Options={
  quality:Parameters<RenderBudget['setQuality']>[0]
  volume:number
  muted:boolean
  shake:number
  cinematic:boolean
}
// Device options stay local, independent of campaign revisions and backups.
const key='void-chronicle:echo:options'
export function defaults():Options{
  return {quality:'auto',volume:.77,muted:false,shake:.8,cinematic:true}
}
export function loadOptions(read=(id:string)=>localStorage.getItem(id)):Options{
  const base=defaults()
  try{
    const data=JSON.parse(read(key)??'null')
    if(!data||typeof data!=='object')return base
    const {quality,volume,muted,shake,cinematic}=data
    if(['auto','full','balanced','fast'].includes(quality))base.quality=quality
    if(typeof muted==='boolean')base.muted=muted
    if(typeof cinematic==='boolean')base.cinematic=cinematic
    if(Number.isFinite(volume))base.volume=Math.max(0,Math.min(1,volume))
    if(Number.isFinite(shake))base.shake=Math.max(0,Math.min(1,shake))
  }catch{/* Optional settings must never block startup. */}
  return base
}
export function saveOptions(o:Options,write=(id:string,data:string)=>localStorage.setItem(id,data)){
  try{write(key,JSON.stringify(o));return true}
  catch{return false}
}
