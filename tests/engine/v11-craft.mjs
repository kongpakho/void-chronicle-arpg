import assert from 'node:assert/strict'
import {craft} from '../../src/three/echo/craft.ts'
import {gear,itemBoost,describeBoost,affixNames} from '../../src/three/echo/gear.ts'
import {freshProfile,readProfile} from '../../src/three/echo/progression.ts'

function setup(count=1){
  const stock=gear.fresh(),state=craft.fresh(),profile=freshProfile()
  profile.gold=500
  stock.dust=24
  for(let id=1;id<=count;id++){
    const slot=(id-1)%4
    stock.items.push({id,slot,rarity:slot,affix:0,temper:0})
    if(id<=4)stock.equipped[slot]=id
  }
  stock.nextId=count+1
  const ctx={
    profile,style:'blade',run:null,now:1700000000000,
    extra:{version:1,combat:'classic',trail:'standard',data:{gear:stock,craft:state}},
  }
  const panel=(page='')=>craft.panel(state,ctx,page)
  const orders=(id=1)=>panel('item:'+id).rows.flatMap(row=>row.actions??[])
  const buy=cmd=>craft.act(state,ctx,cmd)
  const reject=cmd=>{
    const before=structuredClone(ctx)
    assert.throws(()=>buy(cmd))
    assert.deepEqual(ctx,before,'rejected craft must leave all records intact')
  }
  const saved=()=>{
    assert.deepEqual(craft.read(JSON.parse(JSON.stringify(state))),state)
    assert.deepEqual(gear.read(JSON.parse(JSON.stringify(stock))),stock)
    assert.deepEqual(readProfile(JSON.stringify(profile)),profile)
  }
  return {state,ctx,stock,panel,orders,buy,reject,saved}
}

{
  const {state,stock,ctx,panel,orders,buy,reject,saved}=setup()
  const item=stock.items[0]
  const original=gear.boost(stock,ctx)
  const costs=[[30,1],[70,3],[120,6]]
  for(const [rank,[gold,dust]] of costs.entries()){
    const card=panel(panel().rows[0].actions[0].page)
    const order=orders().find(a=>a.primary)
    assert.ok(!order.disabled&&order.confirm&&order.page==='item:1')
    assert.equal(card.rows[1].detail,describeBoost(itemBoost({...item,temper:rank+1})))
    const before=structuredClone(ctx)
    buy(order.command)
    assert.equal(item.temper,rank+1)
    assert.equal(state.tempers,rank+1)
    assert.equal(ctx.profile.gold,before.profile.gold-gold)
    assert.equal(stock.dust,before.extra.data.gear.dust-dust)
    assert.equal(stock.equipped[item.slot],item.id)
    reject(order.command)
    saved()
  }
  assert.ok(!orders().some(a=>a.primary),'no fourth upgrade')
  assert.ok(gear.boost(stock,ctx).power>original.power)
  const change=orders().find(a=>a.label.includes(affixNames[1]))
  assert.ok(!orders().some(a=>a.label.includes(affixNames[0])))
  buy(change.command)
  assert.deepEqual(item,{id:1,slot:0,rarity:0,temper:3,affix:1})
  assert.ok(gear.boost(stock,ctx).guard>0)
  assert.equal(state.reforges,1)
  assert.equal(ctx.profile.gold,230)
  assert.equal(stock.dust,12)
  reject(change.command)
  buy(orders().find(a=>a.label.includes(affixNames[0])).command)
  reject(change.command)
  saved()
}

{
  const {ctx,stock,panel,orders,reject}=setup()
  const commands=orders().map(a=>a.command)
  assert.equal(commands.length,4)
  ctx.run={}
  assert.ok(orders().every(a=>a.disabled))
  commands.forEach(reject)
  ctx.run=null
  stock.dust=0
  assert.ok(orders().every(a=>a.disabled))
  commands.forEach(reject)
  stock.dust=10
  ctx.profile.gold=0
  assert.ok(orders().every(a=>a.disabled))
  commands.forEach(reject)
  ctx.profile.gold=500
  for(const cmd of ['',commands[0]+':extra','tempers:1:-1:0:0:0','reforges:1:0:0:9:0'])reject(cmd)
  stock.items=[]
  stock.equipped[0]=0
  commands.forEach(reject)
  assert.equal(panel('item:1').rows[0].title,'尚無裝備')
}

{
  // One spare common bracer pays for the first rank. Spending the exact
  // balance must not take the equipped bracer or touch unrelated currencies.
  const {ctx,stock,orders,buy,saved}=setup(5)
  const shards=ctx.profile.shards
  stock.dust=0
  ctx.profile.gold=30
  assert.ok(orders()[0].disabled)
  gear.act(stock,ctx,'salvage:5')
  assert.equal(stock.dust,1)
  const temper=orders().find(a=>a.primary)
  assert.ok(!temper.disabled)
  buy(temper.command)
  assert.equal(stock.dust,0)
  assert.equal(ctx.profile.gold,0)
  assert.equal(ctx.profile.shards,shards)
  assert.equal(stock.equipped[0],1)
  assert.equal(stock.items[0].temper,1)
  saved()
}

{
  const {ctx,panel,stock,orders,buy,saved}=setup(24)
  const before=structuredClone(ctx)
  const seen=new Set()
  let page=''
  do{
    const list=panel(page)
    for(const row of list.rows){
      const key=row.actions[0].page
      seen.add(key)
      assert.deepEqual(panel(panel(key).actions[0].page),list)
    }
    page=list.actions.find(a=>a.label==='下一頁')?.page
  }while(page)
  assert.equal(seen.size,24)
  assert.deepEqual(ctx,before,'rendering pages must not reorder the backpack')
  const previous=gear.boost(stock,ctx)
  buy(orders(23).find(a=>a.primary).command)
  assert.equal(stock.items[22].temper,1)
  assert.deepEqual(gear.boost(stock,ctx),previous,'stored gear stays unequipped')
  saved()
}

{
  const x=craft.fresh()
  assert.notEqual(craft.read(x),x)
  for(const bad of [null,[],{},0,{...x,unknown:1},{...x,tempers:-1},{...x,reforges:'1'},
    {...x,reforges:.5},{...x,tempers:Number.MAX_SAFE_INTEGER+1}])
    assert.throws(()=>craft.read(bad))
}
console.log('v11.6 forge passed: upgrades, affixes, previews, costs, replay, locks, paging and save validation')
