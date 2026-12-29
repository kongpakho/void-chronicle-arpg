import assert from 'node:assert/strict'
import {arsenal} from '../../src/three/echo/arsenal.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {renderWeaponPanel} from '../../src/three/echo/weaponPanel.ts'

const hero=arsenal.fresh()
const ctx={profile:{gold:500,shards:15},run:null}
const page=(id='',context=ctx)=>arsenal.panel(hero,context,id)
const row=(id,context=ctx)=>page(id,context).rows.find(r=>r.weapon===id)
const selected=p=>p.actions.find(a=>a.primary).page
assert.equal(selected(page()),'sword')
assert.equal(selected(page('unknown')),'sword')
assert.deepEqual(page().rows.map(r=>r.weapon),weaponIds)

// Minimal DOM for the actual renderer. Fail if descriptive copy ever starts
// depending on HTML strings, or if an unknown id enters a preview URL.
class Element{
  constructor(tag){
    this.tag=tag;this.children=[];this.attrs={};this.style={setProperty(){}}
  }
  set innerHTML(value){throw new Error('Expected textContent, got '+value)}
  setAttribute(k,v){this.attrs[k]=v}
  append(...nodes){this.children.push(...nodes)}
  get childElementCount(){return this.children.length}
  descendants(){return [this,...this.children.flatMap(n=>n.descendants())]}
}
globalThis.document={createElement:tag=>new Element(tag)}
for(const [index,id] of weaponIds.entries()){
  const before=structuredClone(hero),panel=page(id)
  assert.equal(selected(panel),id)
  const leaf=new Element('div'),activated=[]
  renderWeaponPanel(leaf,panel,a=>activated.push(a))
  const nodes=leaf.descendants()
  const links=nodes.filter(n=>n.tag==='a')
  assert.deepEqual(links.map(n=>n.href),['?v=11&view=models&model=hero&weapon='+id,'?v=11&mode=practice&weapon='+id])
  assert.ok(links.every(n=>n.target==='_blank'&&n.rel.includes('noopener')))
  const choices=nodes.filter(n=>n.className==='wp-slot')
  assert.equal(choices.length,weaponIds.length)
  assert.equal(choices.filter(n=>n.attrs['aria-pressed']==='true').length,1)
  assert.equal(choices[index].attrs['aria-pressed'],'true')
  choices[index].onclick()
  assert.equal(activated[0].page,id)
  assert.ok(nodes.some(n=>n.textContent===weapons[id].skill))
  const picture=nodes.find(n=>n.className==='wp-picture').children[0]
  assert.equal(picture.style.backgroundPosition,['0% 0%','50% 0%','100% 0%','0% 100%','50% 100%'][index])
  const buy=nodes.find(n=>n.className==='fb-primary')
  assert.ok(!buy.disabled)
  buy.onclick()
  assert.equal(activated[1].command,'forge:'+id+':'+hero.levels[id])
  assert.ok(activated[1].confirm.includes(weapons[id].name))
  assert.deepEqual(hero,before)
}
delete globalThis.document

const poor={profile:{gold:39,shards:10},run:null}
assert.ok(row('staff',poor).actions[0].disabled)
assert.ok(row('staff',{profile:{gold:1000,shards:0},run:null}).actions[0].disabled)
const forge=()=>row('staff').actions.find(a=>a.command.startsWith('forge:'))
arsenal.act(hero,ctx,forge().command)
assert.equal(hero.equipped,'sword')
assert.equal(row('staff').level,0)
assert.ok(row('staff',{...ctx,run:{}}).actions.every(a=>a.disabled))
arsenal.act(hero,ctx,row('staff').actions.find(a=>a.command==='equip:staff').command)
assert.equal(selected(page()),'staff')
assert.equal(selected(page('javascript:alert(1)')),'staff')
for(let level=0;level<3;level++){
  const a=forge()
  assert.equal(a.command,'forge:staff:'+level)
  assert.equal(a.disabled,false)
  arsenal.act(hero,ctx,a.command)
  assert.throws(()=>arsenal.act(hero,ctx,a.command))
}
assert.equal(row('staff').actions.length,0)
assert.equal(row('staff').level,3)
assert.equal(row('sword').actions[0].command,'equip:sword')
console.log('Weapon panel: selection, five atlas cells, safe previews, costs, equip, locked runs and max forge passed')
