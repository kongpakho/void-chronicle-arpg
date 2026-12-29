import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {inflateSync} from 'node:zlib'
import {
  gear, equippedItems, fittingSet, slotNames, rarityNames, affixNames, materials,
  sigilColors, itemName, itemBoost, describeBoost,
} from '../../src/three/echo/gear.ts'
import {craft} from '../../src/three/echo/craft.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'
import {studioOutfit} from '../../src/three/echo/studioOutfit.ts'

// Exercise the actual portrait and gallery handlers, without a browser, CSS
// loader or network. The published atlas must also work below a project path.
const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)){
    if(id.endsWith('.css'))return {url:'data:text/javascript,export default {}',shortCircuit:true}
    if(/^\.\/[\w-]+$/.test(id))id+='.ts'
  }
  return next(id,c)
}})
const {portrait,gearExhibit}=await import('../../src/three/echo/showcase.ts')
hook.deregister()
function element(){
  const nodes=new Map()
  return {
    children:[],attrs:{},style:{setProperty(key,value){this[key]=value}},
    append(...children){this.children.push(...children)},
    setAttribute(key,value){this.attrs[key]=value},
    querySelectorAll(){return []},
    querySelector(key){
      if(!nodes.has(key))nodes.set(key,element())
      return nodes.get(key)
    },
    focus(){},
  }
}
const publicDir=new URL('../../public/',import.meta.url)
globalThis.document={baseURI:new URL('index.html?v=11',publicDir).href,createElement:element}
const atlas=new URL('echo/gear.png',publicDir)
const bytes=await readFile(atlas)
assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
assert.equal(bytes.readUInt32BE(8),13)
assert.equal(bytes.toString('ascii',12,16),'IHDR')
const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20)
assert.equal(width,height)
assert.ok(width>=4*64,'at least one native pixel per portrait pixel')
const chunks=[]
for(let offset=8;offset<bytes.length;){
  const size=bytes.readUInt32BE(offset)
  assert.ok(offset+size+12<=bytes.length,'truncated PNG')
  if(bytes.toString('ascii',offset+4,offset+8)==='IDAT')
    chunks.push(bytes.subarray(offset+8,offset+8+size))
  offset+=size+12
}
assert.equal(bytes.toString('ascii',bytes.length-8,bytes.length-4),'IEND')
assert.ok(inflateSync(Buffer.concat(chunks)).length>=width*height/8,'missing pixel data')

const indices=[0,1,2,3]
for(const labels of [slotNames,rarityNames,materials,affixNames,sigilColors]){
  assert.equal(labels.length,4)
  assert.equal(new Set(labels).size,4)
}
const stone=i=>'#'+sigilColors[i].toString(16).padStart(6,'0')
const coordinates=new Set()
function checkTile(el,item){
  const css=el.style
  assert.equal(css['--print'],'url("'+atlas.href+'")')
  assert.equal(css['--col'],item.rarity*100/3+'%')
  assert.equal(css['--row'],item.slot*100/3+'%')
  assert.equal(css['--stone'],stone(item.affix))
  for(const name of ['--stone','--metal'])assert.match(css[name],/^#[0-9a-f]{6}$/i)
  coordinates.add(css['--col']+' '+css['--row'])
}
for(const rank of indices){
  const pieces=fittingSet(rank)
  assert.deepEqual(pieces.map(i=>i.slot),indices)
  assert.deepEqual(pieces.map(i=>i.affix),indices)
  for(const affix of indices)
    assert.deepEqual(fittingSet(rank,affix),pieces.map(i=>({...i,affix})))
  const g=gear.read({nextId:5,items:[...pieces].reverse(),equipped:[0,0,0,0],dust:100})
  const state=craft.fresh()
  const ctx={profile:{...freshProfile(),gold:5000},run:null,extra:{data:{gear:g}}}
  // Saved bag order need not match body order. Only occupied slots may render.
  for(let mask=0;mask<16;mask++){
    g.equipped=pieces.map(i=>(mask>>i.slot)&1?i.id:0)
    const worn=pieces.filter(i=>g.equipped[i.slot])
    assert.deepEqual(equippedItems(g).sort((a,b)=>a.slot-b.slot),worn)
    assert.deepEqual(gear.panel(g,ctx,'').rows.map(r=>r.piece),pieces.map(i=>g.equipped[i.slot]?i:undefined))
  }
  const before=structuredClone(g)
  const workshop=craft.panel(state,ctx,'')
  for(const piece of pieces){
    const {slot,id}=piece
    assert.equal(piece.rarity,rank)
    const button=portrait(piece)
    checkTile(button,piece)
    assert.ok(button.attrs['aria-label'].includes(itemName(piece)))
    const list=gear.panel(g,ctx,slot+':0').rows[0]
    const entry=workshop.rows.find(r=>r.piece.id===id)
    for(const row of [list,entry]){
      assert.deepEqual(row.piece,piece)
      assert.equal(row.title,itemName(piece))
    }
    const detail=craft.panel(state,ctx,entry.actions[0].page)
    assert.deepEqual(detail.rows[0].piece,piece)
    const options=detail.rows.slice(1)
    const reforges=options.filter(r=>r.piece.affix!==piece.affix)
    assert.deepEqual(reforges.map(r=>r.piece.affix).sort(),indices.filter(i=>i!==piece.affix))
    for(const row of options){
      const next=row.piece
      assert.deepEqual(next,next.affix===piece.affix?{...piece,temper:piece.temper+1}:{...piece,affix:next.affix})
      assert.equal(row.detail,describeBoost(itemBoost(next)))
      checkTile(portrait(next),next)
    }
    assert.equal(options.length,piece.temper<3?4:3)
    assert.deepEqual(g,before,'opening an art preview must not change saved equipment')
  }
  for(const item of pieces){
    const options=craft.panel(state,ctx,'item:'+item.id).rows
    const row=options.find(r=>r.piece.affix!==item.affix)
    craft.act(state,ctx,row.actions[0].command)
    const actual=gear.panel(g,ctx,'').rows[item.slot].piece
    assert.deepEqual(actual,row.piece)
    assert.notEqual(portrait(actual).style['--stone'],portrait(item).style['--stone'])
    assert.deepEqual(gear.read(g),g)
  }
}
assert.equal(coordinates.size,16)

// The original owned item retains its stone when revisited. Other cells are
// material previews and should not force an affix on the fitting-room URL.
const original=fittingSet(2,0)[3]
const leaf=element()
gearExhibit(leaf,original,()=>{})
const pane=leaf.children[0],cells=pane.querySelector('.ex-index').children
const exhibit=pane.querySelector('.ex-item')
function tryOn(params){
  let worn=[]
  const hero={setGear(items){worn=items}}
  const outfit=studioOutfit(element(),()=>hero,{host:element(),params,onChange(){}})
  outfit.select('hero')
  return worn
}
assert.equal(cells.length,16)
for(const [i,cell] of cells.entries()){
  cell.onclick()
  const slot=Math.floor(i/4),rarity=i%4,owned=slot===original.slot&&rarity===original.rarity
  checkTile(exhibit,owned?original:{slot,rarity,affix:slot})
  assert.deepEqual(cells.filter(b=>b.attrs['aria-pressed']==='true'),[cell])
  const query=new URL(exhibit.querySelector('a').href,document.baseURI).searchParams
  assert.equal(query.get('set'),String(rarity))
  assert.equal(query.get('affix'),owned?'0':null)
  assert.deepEqual(tryOn(query),fittingSet(rarity,owned?0:undefined))
}
assert.deepEqual(tryOn(new URLSearchParams('set=4&affix=0')),[])
assert.deepEqual(tryOn(new URLSearchParams('set=0&affix=-1')),fittingSet(0))
delete globalThis.document
console.log('v11 equipment art: '+width+'×'+height+' PNG, 16 tiles, all slot masks, affixes, galleries and reforge previews passed')
