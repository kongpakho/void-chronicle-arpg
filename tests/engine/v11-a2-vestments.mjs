import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

function load(asset){
  const bytes=readFileSync(new URL('../../public/'+asset,import.meta.url))
  assert.equal(bytes.readUInt32LE(0),0x46546c67)
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
}
const kit=load('a2/vestments.glb')
const knight=load('echo/knight.glb')
const bones=new Set(knight.skins[0].joints.map(i=>knight.nodes[i].name))
const common=['Head','spine_03','pelvis','weapon',...['l','r'].flatMap(side=>
  ['upperarm','lowerarm','thigh','calf'].map(part=>part+'_'+side))]
for(const role of ['Vesper','Sexton']){
  const sockets=new Set()
  let top=-Infinity,bottom=Infinity
  for(const node of kit.nodes.filter(n=>n.extras?.role===role)){
    const {socket,finish}=node.extras
    sockets.add(socket)
    assert.ok(bones.has(socket)||['weapon','dial','pointer'].includes(socket),socket)
    assert.ok(!node.matrix&&!node.translation&&!node.rotation&&!node.scale,'Must export in socket coordinates')
    for(const p of kit.meshes[node.mesh].primitives){
      assert.equal(kit.materials[p.material].name,finish)
      assert.ok(p.indices!=null)
      const a=kit.accessors[p.attributes.POSITION]
      for(const attr of ['NORMAL','TEXCOORD_0'])assert.equal(kit.accessors[p.attributes[attr]].count,a.count)
      if(socket==='weapon'){
        top=Math.max(top,a.max[1])
        bottom=Math.min(bottom,a.min[1])
        assert.ok(a.min[0]>=(role==='Vesper'?-.388:-.571))
        assert.ok(a.max[0]<=(role==='Vesper'?.388:.571))
      }
    }
  }
  assert.deepEqual(sockets,new Set(role==='Vesper'?common:[...common,'dial','pointer']))
  assert.ok(bottom>=-.353&&bottom<-.23)
  if(role==='Vesper')assert.ok(Math.abs(top-1.69)<1e-5,'Longsword tip must match the trail')
  else assert.ok(top>=1.18+.244&&top<=1.18+.266,'Hammer surface must match its clearance envelope')
}
console.log('A2 armour sockets, vertex attributes, sword and maul dimensions passed')
