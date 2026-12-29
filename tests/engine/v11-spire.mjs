import assert from 'node:assert/strict'
import {bank,begin,chooseSigil,decide,finishRoom,freshV11,makeDuel,readSave,retreat} from '../../src/three/echo/adventure.ts'
import {command,context} from '../../src/three/echo/campaign.ts'
import {danger,dist,emptyInput,HZ,STEP} from '../../src/three/echo/combat.ts'
import {confine} from '../../src/three/echo/courts.ts'
import {spire} from '../../src/three/echo/spire.ts'

const state=s=>s.extra.data.spire
const panel=s=>spire.panel(state(s),context(s),'')
const unlocked=()=>{
  const s=freshV11()
  s.profile.wins=s.profile.deepWins=1
  return s
}
const locked=freshV11()
locked.profile.wins=1
assert(!panel(locked).actions)
assert.throws(()=>begin(locked,false,1,'spire'))
assert.throws(()=>command(locked,'spire','swear'))
assert.throws(()=>begin(unlocked(),true,1,'spire'))
for(const bad of [null,{},[],{extra:1},{cleared:-1},{oath:0},{streak:1},{sworn:1},
  {cleared:1},{bestMs:1},{bestFloor:1},{cleared:1.2},{longest:NaN}]){
  const s=unlocked()
  s.extra.data.spire=!bad||Array.isArray(bad)||!Object.keys(bad).length?bad:{...state(s),...bad}
  assert.throws(()=>readSave(s))
}

const isolated=unlocked()
command(isolated,'spire','swear')
assert.throws(()=>command(isolated,'spire','swear'))
begin(isolated,false,0)
const ordinary=makeDuel(isolated)
assert(!ordinary.expeditionName)
retreat(isolated)
bank(isolated)
assert.deepEqual(state(isolated),{...spire.fresh(),oath:true})
command(isolated,'spire','release')

// Test a complete period of four patrols, three guard formations and five
// signs, including reflected rooms, caps and retries at the same checkpoint.
const probe=unlocked()
begin(probe,false,0,'spire')
const groups=new Set(),signs=new Set()
for(let n=0;n<60;n++){
  state(probe).cleared=n
  for(const room of ['chapel','skirmish','tower','elite','puzzle','forge']){
    probe.run.step=room
    const g=makeDuel(probe)
    assert.equal(g.expeditionName,'迴星塔　·　'+(n+1)+'F')
    assert.equal(new Set(g.enemies.map(m=>m.kind)).size,g.enemies.length)
    if(room==='puzzle'){
      assert.equal(g.enemies.length,0)
      assert.equal(g.field.plates[0].z,g.field.plates[1].z)
      assert(!g.battleHint)
      continue
    }
    if(room==='chapel'){
      groups.add(g.enemies.map(m=>m.kind).join())
      signs.add(g.battleHint)
    }
    if(room==='elite')assert(g.enemies[0].elite)
    if(room==='forge')assert.equal(g.enemies[0].kind,'astron')
    for(const m of g.enemies){
      assert(!confine(g.court,{...m},m.radius))
      assert(!g.court.pads.some(p=>dist(p,m)<p.r+m.radius))
      assert(!g.field.containers.some(c=>dist(c,m)<c.radius+m.radius))
      assert(m.hp>0&&m.hp===m.max&&m.wind>.4&&m.resolve>0)
    }
    if(n>=30){
      state(probe).cleared=n+60000
      assert.deepEqual(makeDuel(probe).enemies,g.enemies)
      state(probe).cleared=n
    }
  }
}
assert.equal(groups.size,4)
assert.equal(signs.size,5)

// Clear a real expedition with ordinary player inputs in each ruleset.
function fight(g){
  for(let i=0;i<120*HZ&&(g.mode==='ready'||g.mode==='fight');i++){
    if(g.exploring){g.leaveRoom();break}
    const k={...emptyInput(),attack:true,echo:g.hasEcho,swap:g.canSkill&&g.echoTime>=HZ}
    const target=g.enemies.filter(m=>m.hp).sort((a,b)=>dist(g.hero,a)-dist(g.hero,b))[0]
    if(target&&dist(g.hero,target)>1.5){
      k.x=Math.sign(target.x-g.hero.x)
      k.z=Math.sign(target.z-g.hero.z)
    }
    if(g.brand&&g.brand.time<.22&&dist(g.hero,g.brand)<g.brand.radius&&g.dashCD<=STEP)k.dash=true
    else if(g.enemies.some(m=>m.warning&&m.warning.time<.19&&danger(m.warning,g.hero))){
      if(g.parryCD<=STEP)k.parry=true
      else k.dash=g.dashCD<=STEP
    }else if(g.clash&&g.punish){k.heavy=true;k.attack=false}
    g.step(k)
    g.events.length=0
  }
  assert(['won','choice'].includes(g.mode))
}
for(const combat of ['classic','break']){
  let s=unlocked()
  s.extra.combat=combat
  s.profile.weapon=5;s.profile.talents.fill(3);s.profile.potions=1
  command(s,'spire','swear')
  begin(s,false,2,panel(s).actions[0].start)
  assert(panel(s).actions[0].disabled)
  assert.throws(()=>command(s,'spire','release'))
  for(let i=0;i<10&&s.run.step!=='won';i++){
    s=readSave(JSON.parse(JSON.stringify(s)))
    const r=s.run
    if(r.step.startsWith('choice'))chooseSigil(s,r.choices[0])
    else if(r.step.startsWith('fork'))decide(s,0)
    else{
      const g=makeDuel(s)
      assert.deepEqual(g.enemies,makeDuel(readSave(s)).enemies)
      fight(g)
      finishRoom(s,g)
    }
  }
  assert.equal(s.run.step,'won')
  assert.equal(state(s).cleared,0)
  assert(bank(s).some(msg=>msg.includes('95 金幣、8 星砂')))
  assert.throws(()=>bank(s))
  s=readSave(s)
  assert.deepEqual(state(s),{...spire.fresh(),cleared:1,streak:1,longest:1,sworn:1,bestFloor:1,bestMs:state(s).bestMs})
  assert(state(s).bestMs>0)
  const before=structuredClone(s.profile)
  begin(s,false,0,'spire')
  retreat(s)
  bank(s)
  assert.equal(state(s).streak,0)
  assert.equal(state(s).longest,1)
  assert.equal(state(s).cleared,1)
  assert.deepEqual(s.profile,before)
}
const milestone=unlocked()
begin(milestone,false,1,'spire')
const st=state(milestone)
Object.assign(st,{cleared:4,longest:4,streak:4,bestFloor:2,bestMs:50000})
Object.assign(milestone.run,{step:'won',seconds:65})
assert.match(spire.settle(st,context(milestone)),/128 金幣、9 星砂/)
assert.equal(st.longest,5)
assert.equal(st.bestFloor,2)
milestone.run.step='lost'
spire.settle(st,context(milestone))
assert.deepEqual([st.cleared,st.streak,st.longest],[5,0,5])
console.log('Spire: locks, saves, 60 floors, room safety, both combat styles, oath, milestones and retries passed')
