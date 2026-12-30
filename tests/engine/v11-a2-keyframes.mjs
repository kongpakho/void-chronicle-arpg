import assert from 'node:assert/strict'
import {hero,echo,boss,accents} from '../../a2/keyframes.mjs'
import {bladeClip,bladeFrame,hammerClip,hammerFrame,sampleKeys} from '../../a2/sample.mjs'
import {stroke} from '../../a2/stroke.mjs'

function verify(rows,width){
  assert.equal(rows[0][0],0)
  rows.forEach((a,i)=>{
    assert.equal(a.length,width)
    assert.ok(a.every(Number.isFinite))
    assert.deepEqual(sampleKeys(rows,a[0]),a)
    if(!i)return
    const b=rows[i-1]
    assert.ok(a[0]>b[0])
    for(let t=b[0]+.25;t<a[0];t+=.25){
      const v=sampleKeys(rows,t)
      v.forEach((x,k)=>assert.ok(x>=Math.min(a[k],b[k])-1e-8&&x<=Math.max(a[k],b[k])+1e-8))
    }
  })
}
for(const bank of [hero,echo,boss]){
  for(const [name,c] of Object.entries(bank)){
    verify(c.rows,16)
    if(name!=='guard')assert.ok(c.rows.some(k=>k[0]===c.contact),name)
  }
}
for(const bank of Object.values(accents))for(const rows of Object.values(bank))verify(rows,6)

const moves={
  cut:{combo:0},return:{combo:1},finish:{combo:2},rush:{art:'rush'},
  flashcut:{art:'rush',empowered:true},verdict:{art:'verdict'},
  smash:{art:'smash'},backswing:{art:'smash',combo:1},
  intercept:{combo:0,contactAt:1/60},charge:{art:'charge',held:1},
  guard:{pose:'guard'},cleave:{pose:'cast'},dawn:{pose:'cast',technique:0},
  wheel:{pose:'cast',invocation:true},corona:{pose:'cast',technique:3}
}
assert.deepEqual(Object.keys(moves).sort(),Object.keys(hero).sort())
for(const ghost of [false,true]){
  for(const [name,state] of Object.entries(moves)){
    assert.notDeepEqual(hero[name].rows,echo[name].rows)
    const c=(ghost?echo:hero)[name]
    const f={pose:'swing',art:'quick',duration:c.end/60,...state}
    assert.equal(bladeClip(f,ghost),c)
    f.age=f.contactAt??c.contact/60
    assert.ok(Math.abs(bladeFrame(f,c)-c.contact)<1e-7)
    if(name==='guard'||name==='charge')assert.equal(stroke(f,ghost).weight,0)
    else assert.equal(stroke(f,ghost).drive,1)
    assert.ok(Math.abs(bladeFrame({...f,age:f.duration},c)-c.end)<1e-7)
    if(name==='corona'){
      for(const i of [12,24,36])assert.equal(stroke({...f,age:i/60},ghost).drive,1)
      for(const i of [18,30])assert.equal(stroke({...f,age:i/60},ghost).drive,0)
    }
  }
}
for(const [type,full,c] of [['arc',1.03,boss.sweep],['arc',.72,boss.hook],
  ['line',.98,boss.pursuit],['circle',.94,boss.quake],['circle',.66,boss.punish],['circle',.83,boss.finale]]){
  const w={type,full,time:full}
  assert.equal(hammerClip(w),c)
  assert.equal(hammerFrame({},w,c),0)
  assert.equal(hammerFrame({},{...w,time:0},c),c.contact)
  assert.equal(hammerFrame({age:0,duration:.48},null,c),c.contact)
  assert.equal(hammerFrame({age:.48,duration:.48},null,c),c.end)
}
