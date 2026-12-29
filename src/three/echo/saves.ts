import {readSave,type Save} from './adventure.ts'
import {freshExtra} from './campaign.ts'
import {journeyKey,legacyKey,Vault} from './vault.ts'

export function gameVault(expanded:boolean,storage?:Storage){
  return new Vault<Save>(raw=>{
    const save=readSave(raw)
    if(!!save.extra!==expanded)throw new Error('存檔與版本不符。')
    return save
  },storage,expanded?journeyKey:legacyKey)
}

// Import is explicit. Never fall back to an old slot when a current slot is
// damaged. An expedition already in progress must keep its original combat.
export function previewSave(vault:Vault<Save>,text:string,expanded:boolean){
  let format:unknown
  try{format=JSON.parse(text)?.format}catch{/* Vault gives a localized error. */}
  if(expanded&&format===legacyKey){
    const original=gameVault(false).parseText(text)
    return readSave({...original,extra:freshExtra('classic')})
  }
  return vault.parseText(text)
}
