import assert from 'node:assert/strict'
import {
  bank, begin, chooseSigil, decide, eventFor, finishRoom, freshSave,
  makeDuel, readSave, redraw, retreat, returnToTown
} from '../../src/three/echo/adventure.ts'
import {danger, dist, emptyInput, hpMax, HZ, MEMORY, STEP} from '../../src/three/echo/combat.ts'
import {applyAction, bonuses} from '../../src/three/echo/progression.ts'
import {Vault} from '../../src/three/echo/vault.ts'

// Persist every decision and room boundary, then discard the writer and play
// from a new reader. No browser storage, game profile or v9 key is touched.
function reload(save) {
  const storage = new Map()
  const adapter = {getItem:key => storage.get(key) ?? null, setItem:(key,val) => storage.set(key,val)}
  const writer = new Vault(readSave, adapter)
  writer.save(save)
  const reader = new Vault(readSave, adapter)
  const next = reader.load()
  assert.deepEqual(next,save)
  assert.deepEqual(reader.parseText(writer.exportText(save)),next)
  return next
}

function reject(save, command) {
  const before = structuredClone(save)
  assert.throws(command)
  assert.deepEqual(save,before)
}

function towards(g, point) {
  const axis = n => Math.abs(n) < .06 ? 0 : Math.sign(n)
  return {...emptyInput(), x:axis(point.x-g.hero.x), z:axis(point.z-g.hero.z)}
}

function puzzle(g) {
  const [left,right] = g.field.plates
  const walk = point => {
    for(let i=0;i<2*HZ && dist(g.hero,point)>.1;i++)g.step(towards(g,point))
    assert(dist(g.hero,point)<=.1)
  }
  walk(left)
  for(let i=0;i<MEMORY;i++)g.step(emptyInput())
  walk(right)
  assert(g.hasEcho && !g.field.cleared)
  g.step({...emptyInput(),echo:true})
  for(let i=0;i<2*HZ && g.mode==='fight';i++)g.step(emptyInput())
  assert.equal(g.field.progress,1)
  assert.equal(g.mode,'won')
}

// Ordinary movement, sword, guard and echo inputs only. After the last enemy
// falls, walk to the remaining crates and strike them until the chest appears.
function battle(g, loot, stay=false) {
  for(let i=0;i<90*HZ && (g.mode==='ready' || g.mode==='fight');i++){
    if(g.exploring){
      if(!loot || g.field.chest){
        if(stay)return
        assert(g.leaveRoom())
        assert(!g.leaveRoom())
        break
      }
      const target = g.field.treasure ?? g.field.containers.find(c=>!c.broken)
      const keys = towards(g,target)
      if(!g.field.treasure && dist(g.hero,target)<2){
        if(g.hero.pose==='swing')keys.x=keys.z=0
        else keys.attack=true
      }
      g.step(keys)
      continue
    }
    assert(!g.leaveRoom())
    const nearest = g.enemies.filter(m=>m.hp).sort((a,b)=>dist(g.hero,a)-dist(g.hero,b))[0]
    const keys = nearest && dist(g.hero,nearest)>1.5 ? towards(g,nearest) : emptyInput()
    keys.attack=true
    keys.echo=g.hasEcho
    keys.swap=g.canSkill && g.echoTime >= HZ
    keys.parry=g.parryCD<=STEP && g.enemies.some(m=>m.warning && m.warning.time<.19 && danger(m.warning,g.hero))
    g.step(keys)
    g.events.length=0
  }
  assert(['choice','won'].includes(g.mode),[g.field.kind,g.style,g.deep,g.mode,g.health].join(' '))
  if(loot && g.field.containers.length)assert(g.field.chest)
}

function room(save,style,loot=false) {
  const g=makeDuel(save),r=save.run
  const buff=bonuses(save.profile)
  assert.equal(g.field.kind,r.step)
  assert.equal(g.health,r.hp)
  assert.equal(g.deep,r.deep)
  assert.equal(new Set(g.enemies.map(m=>m.kind)).size,g.enemies.length,'one rig per enemy type')
  if(r.step==='chapel')assert.equal(g.enemies.at(-1).kind,r.deep?'oracle':'archer')
  if(r.step==='tower')assert(g.enemies.some(m=>m.kind===(r.deep?'archer':'oracle')))
  if(r.step==='puzzle'){
    const [left,right]=g.field.plates
    assert.equal(left.z!==right.z,r.deep)
  }
  if(r.step==='forge')assert.equal(g.enemies[0].moves,r.deep?1:0)
  assert.deepEqual([...g.active],r.active)
  assert.deepEqual([g.power,g.guard,g.syncBonus,g.skin,g.weapon],
    [buff.power,buff.guard,buff.sync,save.profile.skin,save.profile.weapon])
  assert.equal(g.equip(style),true)
  reject(save,()=>finishRoom(save,g))
  if(r.step==='puzzle')puzzle(g)
  else battle(g,loot)
  const previous=structuredClone(r.reward)
  finishRoom(save,g)
  reject(save,()=>finishRoom(save,g))
  assert.equal(save.style,style)
  assert.equal(r.reward.kills,previous.kills+g.kills)
  assert.equal(r.reward.chests,previous.chests+Number(g.field.chest))
  assert.equal(r.reward.syncs,previous.syncs+g.syncs)
  return reload(save)
}

function pick(save,number) {
  assert.equal(save.run.step,'choice'+number)
  if(!save.run.redrawn){
    const old=[...save.run.choices]
    redraw(save)
    save=reload(save)
    assert(!save.run.choices.some(n=>old.includes(n)))
    reject(save,()=>chooseSigil(save,old[0]))
  }
  reject(save,()=>redraw(save))
  const id=save.run.choices[0]
  chooseSigil(save,id)
  assert.equal(save.run.active.length,number)
  assert.equal(save.run.step,'fork'+number)
  reject(save,()=>chooseSigil(save,id))
  reject(save,()=>decide(save,2))
  return reload(save)
}

function settle(save) {
  const {profile,run:{reward,potion}}=save
  const before=structuredClone(profile)
  bank(save)
  for(const [key,value] of Object.entries(reward))assert.equal(save.profile[key],before[key]+value,key)
  assert.equal(save.profile.potions,before.potions+Number(potion))
  assert.equal(save.run,null)
  save=reload(save)
  reject(save,()=>bank(save))
  return save
}

const events=new Set()
function resolveEvent(save, index) {
  const effect=eventFor(save.run).choices[index]
  const before=structuredClone(save.run)
  assert(!effect.disabled)
  decide(save,index)
  assert.equal(save.run.hp,Math.min(hpMax,before.hp+(effect.heal??0)))
  assert.equal(save.run.reward.gold,before.reward.gold+(effect.gold??0))
  assert.equal(save.run.reward.shards,before.reward.shards+(effect.shards??0))
  assert.equal(save.run.redrawn,before.redrawn && !effect.restore)
  assert.equal(save.run.step,'tower')
  reject(save,()=>decide(save,index))
  return reload(save)
}

function run(save,style,deep,first,second,seed) {
  begin(save,deep,seed)
  save=reload(save)
  reject(save,()=>begin(save,false,seed))
  reject(save,()=>bank(save))
  save=pick(room(save,style,true),1)
  decide(save,first)
  save=reload(save)
  if(first===0)save=room(save,style)
  else{
    const event=eventFor(save.run)
    events.add(event.title)
    // Branch the same checkpoint twice. The discarded branch must not
    // consume the event or charge the live profile.
    resolveEvent(readSave(save),0)
    save=resolveEvent(save,1)
  }
  save=pick(room(save,style),2)
  decide(save,second)
  save=room(reload(save),style)
  save=room(save,style)
  assert.equal(save.run.step,'won')
  assert.deepEqual(save.run.route,['chapel',first?'event':'skirmish','tower',second?'puzzle':'elite','forge'])
  const loot=save.run.reward
  assert.deepEqual([loot.wins,loot.deepWins,loot.elites,loot.puzzles],[1,Number(deep),1-second,second])
  assert(loot.chests>=1 && loot.kills>=8 && loot.gold>0 && loot.shards>0)
  reject(save,()=>retreat(save))
  return settle(save)
}

const rounds=process.argv.includes('--extended')?8:1
let played=0
for(let round=0;round<rounds;round++)
for(const style of ['blade','shift','focus'])for(const first of [0,1])for(const second of [0,1]){
  let s=freshSave()
  reject(s,()=>begin(s,true,0))
  const offset=round?(Math.imul(round,0x9e3779b9)>>>0):0
  s=run(s,style,false,first,second,(offset+played++)>>>0)
  assert.equal(s.profile.wins,1)
  for(const id of ['patrol','treasure','victory',second?'riddle':'hunt']){
    assert(applyAction(s.profile,'quests:'+id))
    s=reload(s)
    const p=structuredClone(s.profile)
    assert(!applyAction(s.profile,'quests:'+id))
    assert.deepEqual(s.profile,p)
  }
  for(const id of ['forge:upgrade','forge:upgrade','forge:skin:1','stars:0','merchant:potion']){
    assert(applyAction(s.profile,id),id)
  }
  s=run(reload(s),style,true,first,second,(offset+played++)>>>0)
  assert.equal(s.profile.wins,2)
  assert.equal(s.profile.deepWins,1)
  assert(applyAction(s.profile,'quests:depths'))
  assert(applyAction(s.profile,'forge:skin:2'))
  assert.equal(reload(s).profile.skin,2)
}
assert.equal(events.size,4)

// Pausing in a live room retains the entry checkpoint. Once the last foe
// falls, both ways back to town must settle the room and its chest once.
{
  const start=freshSave()
  begin(start,false,13)
  const g=makeDuel(start)
  g.equip('blade')
  g.step({...emptyInput(),attack:true})
  returnToTown(start,g)
  assert.equal(reload(start).style,'blade')
  assert.equal(start.run.step,'chapel')
  assert.equal(start.run.reward.kills,0)
  battle(g,true,true)
  assert(g.exploring&&g.field.chest)
  returnToTown(start,g)
  const parked=reload(start)
  assert.equal(parked.run.step,'choice1')
  assert.equal(parked.run.reward.gold,35)
  assert.equal(parked.run.reward.chests,1)
  returnToTown(parked,g)
  assert.deepEqual(parked,start)
  retreat(parked)
  const done=settle(reload(parked))
  assert.equal(done.profile.chests,1)
  assert.equal(done.profile.gold,85)
}

// Verify the game schema itself even when a caller supplies a plain object
// rather than a file protected by the Vault envelope.
{
  let s=freshSave()
  begin(s,false,1)
  for(const delta of [
    {hp:0},{hp:hpMax+1},{step:'forge'},{deep:true},{seed:-1},{route:['tower']},
    {active:[0,0]},{reward:{...s.run.reward,gold:-1}},{reward:{...s.run.reward,wins:1}}
  ])assert.throws(()=>readSave({...s,run:{...s.run,...delta}}))
  s=room(s,'blade')
  assert.throws(()=>readSave({...s,run:{...s.run,choices:[...s.run.choices].reverse()}}))
  s=pick(s,1)
  decide(s,1)
  assert.equal(eventFor(s.run).title,'星棺的呢喃')
  // The blood offering cannot take the last HP. An exact payment is lethal.
  s.run.hp=24
  assert(eventFor(s.run).choices[1].disabled)
  reject(s,()=>decide(s,1))
  s.run.hp=25
  assert.equal(resolveEvent(s,1).run.hp,1)
}

// A carried potion is returned on retreat, but a consumed one stays spent.
{
  let s=freshSave()
  assert(applyAction(s.profile,'merchant:potion'))
  begin(s,false,7)
  assert.equal(s.profile.potions,0)
  s=room(s,'shift')
  retreat(s)
  assert.equal(s.run.step,'retreat')
  s=settle(reload(s))
  assert.equal(s.profile.potions,1)
  begin(s,false,9)
  const g=makeDuel(s)
  g.step({...emptyInput(),x:1})
  for(let i=0;i<120*HZ && g.mode==='fight';i++)g.step(emptyInput())
  assert.equal(g.events.filter(e=>e.kind==='potion').length,1)
  finishRoom(s,g)
  assert.equal(s.run.step,'lost')
  s=settle(reload(s))
  assert.equal(s.profile.potions,0)
  assert.equal(s.profile.wins,0)
}

console.log(`Echo adventure: ${played} runs, all paths and forks, four events, puzzle, treasure, checkpoints, quests, retreat and defeat passed`)
