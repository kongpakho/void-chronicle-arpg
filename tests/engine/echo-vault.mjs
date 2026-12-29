import assert from 'node:assert/strict'
import {Vault} from '../../src/three/echo/vault.ts'

const key='void-chronicle:echo:v10'
const progress=stars=>({profile:{name:'星界行者',stars},adventure:{room:2,path:['鐘樓','鑄爐']}})
function validate(value){
  if(!Number.isSafeInteger(value?.profile?.stars)||value.profile.stars<0||
      !Array.isArray(value.adventure?.path))throw new Error('進度無效')
  return structuredClone(value)
}

// The fake storage fails the test if v9, backup or lock keys are even read.
class Store{
  text=null
  writes=0
  failure=null
  getItem(id){assert.equal(id,key);return this.text}
  setItem(id,text){
    assert.equal(id,key)
    if(this.failure)throw this.failure
    this.writes++
    this.text=text
  }
}

const store=new Store()
const a=new Vault(validate,store),b=new Vault(validate,store)
assert.equal(a.load(),null)
assert.equal(b.load(),null)
const initial=progress(3)
a.save(initial)
initial.profile.stars=777
const first=store.text
assert.equal(store.writes,1)
assert.throws(()=>b.save(progress(99)),/其他分頁/)
assert.throws(()=>new Vault(validate,store).save(progress(99)),/讀取/)
assert.equal(store.text,first)
assert.deepEqual(b.load(),progress(3))
a.save(progress(4))
a.save(progress(3))
assert.equal(store.writes,3)
assert.notEqual(store.text,first,'a change and reversal must still invalidate stale tabs')

// Inspecting a backup never acknowledges writes made by a different tab.
const backup=b.exportText(progress(8))
const preview=b.parseText('\uFEFF '+backup+'\n')
assert.deepEqual(preview,progress(8))
preview.adventure.path.length=0
assert.deepEqual(b.parseText(backup),progress(8))
assert.throws(()=>b.save(progress(8)),/其他分頁/)
assert.deepEqual(b.load(),progress(3))
b.save(b.parseText(backup))
assert.deepEqual(a.load(),progress(8))
assert.equal(store.writes,4)
const prior=store.text

for(const [name,message] of [['QuotaExceededError',/空間不足/],['SecurityError',/無法寫入/]]){
  store.failure=new DOMException('blocked',name)
  assert.throws(()=>a.save(progress(10)),message)
  assert.equal(store.text,prior)
}
store.failure=null
assert.throws(()=>a.save(progress(-2)),/存檔內容/)
const cyclic=progress(4)
cyclic.loop=cyclic
assert.throws(()=>a.save(cyclic),/無法轉換/)
const loose=new Vault(raw=>raw,store)
loose.load()
for(const value of [NaN,Infinity,()=>0])assert.throws(()=>loose.save(value),/無法轉換/)
assert.equal(store.text,prior)
assert.equal(store.writes,4)
a.save(progress(11)) // A failed write did not advance the snapshot.
assert.equal(store.writes,5)
assert.deepEqual(b.load(),progress(11))
store.text=null
assert.throws(()=>b.save(progress(9)),/其他分頁/)
assert.equal(store.text,null)
assert.equal(b.load(),null)

const envelope=JSON.parse(backup)
const edit=changes=>JSON.stringify({...envelope,...changes})
const invalidPayload=new Vault(raw=>raw).exportText(progress(-1))
for(const [text,reason] of [
  ['',/損毀/],['{',/損毀/],['null',/格式/],['[]',/格式/],
  [edit({format:'another-game'}),/格式/],[edit({version:0}),/版本/],
  [edit({version:envelope.version+1}),/較新版本/],
  [edit({data:progress(9)}),/校驗碼/],[edit({revision:1.5}),/損毀/],
  [edit({checksum:undefined}),/校驗碼/],[invalidPayload,/存檔內容/],
]){
  const damaged=new Store()
  damaged.text=text
  const v=new Vault(validate,damaged)
  assert.throws(()=>v.load(),reason)
  assert.throws(()=>v.parseText(text),reason)
  assert.throws(()=>v.save(progress(3)),/先成功讀取/)
  assert.equal(damaged.text,text)
  assert.equal(damaged.writes,0)
}

// Access to the storage property itself can be denied before getItem runs.
let reads=0
globalThis.window={get localStorage(){reads++;throw new DOMException('blocked','SecurityError')}}
try{
  const offline=new Vault(validate)
  assert.deepEqual(offline.parseText(offline.exportText(progress(5))),progress(5))
  assert.equal(reads,0)
  assert.throws(()=>offline.load(),/無法讀取/)
  assert.throws(()=>offline.save(progress(5)),/無法讀取/)
}finally{delete globalThis.window}
console.log('Echo vault: isolated key, one-write saves, backup checks, stale tabs and storage failures passed')
