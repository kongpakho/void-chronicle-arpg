import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'

const data=await readFile(new URL('../../art_raw/opengame/knight.json',import.meta.url),'utf8').catch(error=>{
  if(error.code!=='ENOENT')throw error
})
test('OpenGame tracks and full knight motion with CMU locomotion',{skip:!data},async()=>{
  const clips=Object.values(JSON.parse(data))
  assert.equal(clips.length,11)
  assert.equal(new Set(clips.map(c=>c.source)).size,9)
  for(const c of clips){
    const count=c.right.length/3
    assert.ok(Number.isInteger(count)&&c.contact>0&&c.contact<count-1)
    assert.equal(c.left.length,count*3)
    for(const track of Object.values(c.bones))assert.equal(track.length,count*4)
    for(const track of [c.left,c.right,...Object.values(c.bones)])assert.ok(track.every(Number.isFinite))
  }
  // Reuse the same clearance, synchronization and inertia thresholds as the fallback.
  await import('./v11-weapon-motion.mjs?opengame')
  await import('./v11-weapon-inertia.mjs?opengame')
})
