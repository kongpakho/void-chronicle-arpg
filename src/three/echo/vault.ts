export const legacyKey='void-chronicle:echo:v10'
export const journeyKey='void-chronicle:echo:v11'
const VERSION=1

// Catch accidental edits that still pass the game schema, e.g. a changed
// inventory count. This is an integrity check, not proof of origin.
function checksum(revision:number,data:unknown){
  let text:string
  try{text=JSON.stringify([revision,data])}
  catch(cause){throw new Error('遊戲進度無法轉換為存檔，請檢查資料格式。',{cause})}
  let hash=0x811c9dc5
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),0x01000193)
  return (hash>>>0).toString(16).padStart(8,'0')
}

export class Vault<T>{
  private validate:(raw:unknown)=>T
  private storage?:Storage
  private snapshot:string|null|undefined
  private revision=0

  private key:string
  constructor(validate:(raw:unknown)=>T,storage?:Storage,key=legacyKey){
    this.validate=validate
    this.storage=storage
    this.key=key
  }

  // Even reading window.localStorage can fail in private/blocked contexts.
  // The file import and export paths never require access to this property.
  private read(){
    try{
      const storage=this.storage??window.localStorage
      return {storage,text:storage.getItem(this.key)}
    }catch(cause){
      throw new Error('無法讀取本機存檔，請檢查瀏覽器是否允許儲存網站資料。',{cause})
    }
  }

  private checked(raw:unknown){
    try{
      const value=this.validate(raw)
      if(value!=null)return value
    }catch(cause){
      throw new Error('存檔內容不符合遊戲規則，請檢查備份是否完整。',{cause})
    }
    throw new Error('存檔缺少遊戲進度。')
  }

  private encode(value:T,revision:number){
    const data=this.checked(value)
    try{
      const text=JSON.stringify({format:this.key,version:VERSION,revision,checksum:checksum(revision,data),data})
      // JSON can drop fields or coerce values silently. Verify the bytes we
      // would actually reload before replacing the last readable record.
      this.decode(text)
      return text
    }catch(cause){
      throw new Error('遊戲進度無法轉換為存檔。',{cause})
    }
  }

  private decode(text:string){
    let raw:unknown
    try{raw=JSON.parse(text.trim())}
    catch(cause){throw new Error('存檔損毀或不完整，請使用完整的 JSON 備份。',{cause})}
    if(!raw||typeof raw!=='object'||!('format' in raw)||raw.format!==this.key){
      throw new Error('存檔格式不符，請選擇殘響系列的 '+(this.key===journeyKey?'v11':'v10')+' 存檔。')
    }
    if(!('version' in raw)||raw.version!==VERSION){
      if('version' in raw&&typeof raw.version==='number'&&raw.version>VERSION){
        throw new Error('這是較新版本的存檔，請更新遊戲後再讀取。')
      }
      throw new Error('無法辨識存檔版本。')
    }
    if(!('revision' in raw)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||
      raw.revision<0||!('data' in raw)||raw.data==null||!('checksum' in raw)||
      raw.checksum!==checksum(raw.revision,raw.data)){
      throw new Error('存檔損毀或校驗碼不符，請使用其他備份。')
    }
    return {revision:raw.revision,value:this.checked(raw.data)}
  }

  load():T|null{
    const {text}=this.read()
    const record=text===null?null:this.decode(text)
    this.snapshot=text
    this.revision=record?.revision??0
    return record?.value??null
  }

  save(value:T):void{
    const revision=this.revision+1
    if(!Number.isSafeInteger(revision))throw new Error('存檔修訂編號超出範圍，請先匯出備份。')
    const next=this.encode(value,revision)
    // Prepare the whole record first. Check for stale tabs immediately before
    // the one atomic replacement. Storage has no cross-tab compare-and-set.
    const {storage,text}=this.read()
    if(this.snapshot===undefined&&text!==null)throw new Error('請先成功讀取現有存檔，以免覆蓋其他分頁的進度。')
    if(this.snapshot!==undefined&&text!==this.snapshot){
      throw new Error('其他分頁已更新或移除存檔。請先匯出目前進度，再重新載入遊戲。')
    }
    try{storage.setItem(this.key,next)}
    catch(cause){
      if(cause&&typeof cause==='object'&&'name' in cause&&cause.name==='QuotaExceededError'){
        throw new Error('本機儲存空間不足，請先匯出備份。原存檔已保留。',{cause})
      }
      throw new Error('無法寫入本機存檔，請先匯出備份。原存檔已保留。',{cause})
    }
    this.snapshot=next
    this.revision=revision
  }

  exportText(value:T):string{return this.encode(value,this.revision)}
  parseText(json:string):T{return this.decode(json).value}
}
