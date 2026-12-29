import assert from 'node:assert/strict'
import {studioOutfit} from '../../src/three/echo/studioOutfit.ts'
import {affixNames,fittingSet,materials,rarityNames,sigilColors} from '../../src/three/echo/gear.ts'

// Supply the small subset of DOM the viewer uses. No Vault, player profile
// storage or WebGL context is involved in selecting the preview.
function open(query=''){
  const host={querySelectorAll:()=>[],querySelector:()=>({})}
  const set={},light={},calls=[],links=[],params=new URLSearchParams(query)
  const viewer={
    hidden:true,style:{setProperty(name,value){this[name]=value}},
    querySelector:id=>({'#fittingSet':set,'#fittingGlow':light})[id]
  }
  const outfit=studioOutfit(host,()=>({setGear:items=>calls.push(items)}),
    {host:viewer,params,onChange:()=>links.push(params.toString())})
  return {outfit,viewer,set,light,calls,links}
}
for(const set of [null,'','-1','03','4','1.5','NaN','<img>']){
  const v=open(set===null?'':'set='+encodeURIComponent(set))
  v.outfit.select('hero')
  assert.equal(v.set.value,'-1')
  assert(v.light.disabled)
  assert(!v.viewer.innerHTML.includes('<img>'))
  assert.deepEqual(v.calls,[])
}

const v=open('v=11&model=hero&set=3&affix=0')
for(const name of [...rarityNames,...materials,...affixNames])assert(v.viewer.innerHTML.includes(name))
v.outfit.select('warden')
assert(v.viewer.hidden)
assert.equal(v.calls.length,0)
v.outfit.select('hero')
assert(!v.viewer.hidden)
assert.deepEqual(v.calls,[fittingSet(3,0)])
assert.deepEqual(v.links,[])
for(let i=0;i<4;i++){
  const before=v.outfit.stamp
  v.set.value=String(i);v.set.onchange()
  assert.notEqual(v.outfit.stamp,before)
  v.light.value=String(i);v.light.onchange()
  assert.deepEqual(v.calls.at(-1),fittingSet(i,i))
  assert.equal(v.viewer.style['--gem'],'#'+sigilColors[i].toString(16))
}
const before=v.outfit.stamp
v.light.value='-1';v.light.onchange()
assert.notEqual(v.outfit.stamp,before)
assert.deepEqual(v.calls.at(-1),fittingSet(3))
assert.equal(v.links.at(-1),'v=11&model=hero&set=3')
v.outfit.select('echo')
assert(v.viewer.hidden)
v.outfit.select('twin')
assert(!v.viewer.hidden)
v.set.value='-1';v.set.onchange()
assert.deepEqual(v.calls.at(-1),[])
assert(v.light.disabled)
assert.equal(v.links.at(-1),'v=11&model=hero')
console.log('Fitting: plain viewer, validated links, four tiers, four glows, mixed colors, paused redraw and unequip passed')
