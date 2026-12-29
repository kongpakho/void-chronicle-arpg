import assert from 'node:assert/strict'
import {begin,freshV11,makeDuel,readSave,returnToTown} from '../../src/three/echo/adventure.ts'
import {command} from '../../src/three/echo/campaign.ts'
import {dist,emptyInput,HZ,MEMORY} from '../../src/three/echo/combat.ts'
import {route} from '../../src/three/echo/courts.ts'
import {sparringPractice} from '../../src/three/echo/sparring.ts'

// All movement, damage, combo generation and launches come from step inputs.
// A checkpoint always enters via the same campaign constructor as the UI.
const now=Date.UTC(2026,11,30)
function enter(mode,trail='standard'){
  const save=freshV11()
  command(save,'guide',mode,now)
  begin(save,false,981,trail,now)
  const g=makeDuel(save)
  assert.equal(g.clash,mode==='break')
  return {save,g}
}
function tick(g,k={}){
  g.step({...emptyInput(),...k})
  assert.equal(g.mode,'fight')
  assert.ok([g.hero.x,g.hero.z,g.hero.yaw].every(Number.isFinite))
  g.events.length=0
}
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
const near=(a,b)=>Math.abs(a-b)<1e-7
const cruise=mode=>mode==='break'?5.65:5.05

function steering(mode){
  const {g}=enter(mode)
  const track=[],speed=[],strikes=[]
  const start={...g.hero}
  // Forward, right-angle turn, reversal, brake, slash and dodge. Spend the
  // rest of the four-second tape moving into clear space to avoid a stun.
  for(let i=0;i<MEMORY;i++){
    const input=i<18?{x:1}:i<33?{z:1}:i<48?{z:-1}:i<56?{}:
      i<94?{attack:true}:i<145?{x:1,dash:i===94}:i<213?{z:1}:{x:-1}
    tick(g,input)
    speed.push(dist(g.hero,track.at(-1)??start)*HZ)
    track.push({...g.hero})
    if(g.hero.hit)strikes.push(i)
  }
  const peak=speed[17]
  assert.ok(near(peak,cruise(mode)))
  assert.ok(speed[0]>0&&speed[0]<speed[1]&&speed[1]<speed[2]&&speed[2]<peak)
  const startup=speed.findIndex(v=>near(v,peak))+1
  assert.equal(startup,4)
  const turn=(i,yaw)=>track.slice(i,i+15).findIndex(f=>angle(f.yaw,yaw)<1e-5)+1
  const right=turn(18,0),reverse=turn(33,Math.PI)
  assert.ok(right>1&&right<=9)
  assert.ok(reverse>right&&reverse<=12)
  assert.ok(track[33].z<track[32].z,'reversing should move away immediately')
  for(let i=1;i<48;i++)assert.ok(angle(track[i].yaw,track[i-1].yaw)<=Math.PI/6+1e-7)
  const braking=speed.slice(48,56),drift=braking.reduce((sum,v)=>sum+v,0)/HZ
  assert.ok(braking[0]>braking[1]&&braking[1]>0&&braking.slice(2).every(v=>near(v,0)))
  assert.ok(drift<peak/HZ)
  assert.equal(track[56].pose,'swing')
  assert.ok(strikes.length&&g.damageDealt>0)
  assert.equal(track[94].pose,'roll')
  assert.ok(near(angle(track[94].yaw,Math.PI/2),0))
  assert.ok(speed[94]>peak)
  assert.ok(g.hasEcho)
  const replayed=[]
  for(let i=0;i<MEMORY;i++){
    tick(g,{echo:i===0,x:-1})
    // The duel retires the echo at the end of its final tick.
    if(i===MEMORY-1)break
    const f=g.echo,recorded=track[i]
    assert.ok(f&&near(dist(f,recorded),0)&&near(angle(f.yaw,recorded.yaw),0))
    assert.equal(f.pose,recorded.pose)
    if(f.hit)replayed.push(i)
  }
  assert.deepEqual(replayed,strikes)
  assert.equal(g.echoes,1)
  assert.equal(g.echo,null)
  return {startup,right,reverse,brakeCm:+(drift*100).toFixed(2),strikes:strikes.length}
}

function wall(mode){
  const {g}=enter(mode)
  // Holding a direction against the chapel boundary should neither run in
  // place nor store momentum for a sudden jump on the next movement input.
  for(let i=0;i<2*HZ;i++){
    tick(g,{z:1})
    if(g.hero.pose==='idle')break
  }
  const stop={...g.hero}
  assert.equal(stop.pose,'idle')
  assert.ok(near(stop.z,g.court.z))
  tick(g,{z:1})
  assert.ok(near(dist(g.hero,stop),0))
  tick(g,{z:-1})
  assert.ok(near((stop.z-g.hero.z)*HZ,cruise(mode)*.37))
  for(let i=0;i<6;i++)tick(g,{z:-1})
  g.encounter()
  assert.equal(g.history.length,0)
  const spawn={...g.hero}
  tick(g,{z:-1})
  assert.ok(near((spawn.z-g.hero.z)*HZ,cruise(mode)*.37))
}

// Approach the first shield bearer without changing its HP or facing. Two
// low-damage sword hits unlock a chained X before it can finish its windup.
function chainedHit(g){
  const m=g.enemies[0]
  for(let i=0;i<3*HZ;i++){
    const k=emptyInput()
    if(dist(m,g.hero)>1.3&&!g.technique.cooldown){
      const p=route(g.court,g.hero,m),length=dist(p,g.hero)||1
      k.x=(p.x-g.hero.x)/length;k.z=(p.z-g.hero.z)/length
    }
    if(!g.technique.cooldown){
      if(g.technique.combo>=2)k.technique=true
      else k.attack=true
    }
    const before=m.hp
    tick(g,k)
    if(g.technique.effect?.chained&&m.hp<before){
      assert.ok(m.hp>0,'a killing blow cannot validate recovery')
      return m
    }
  }
  assert.fail('the opening double strike did not connect with the chained X')
}

function launch(mode){
  const {save,g}=enter(mode)
  const m=chainedHit(g)
  assert.equal(m.tumble?.phase,'air')
  const count={air:0,down:0,rise:0},phases=[]
  let peak=0
  for(let i=0;i<2*HZ;i++){
    const t=m.tumble
    assert.ok(t)
    if(t.phase==='ready')break
    if(t.phase!==phases.at(-1))phases.push(t.phase)
    count[t.phase]++
    assert.equal(m.warning,null)
    assert.ok(t.progress>=0&&t.progress<=1&&t.height>=0)
    if(t.phase!=='air')assert.equal(t.height,0)
    peak=Math.max(peak,t.height)
    if(count.air===8&&t.phase==='air'){
      // Simulate leaving mid-flight. Rebuilding must not carry over the
      // airborne body, pending hits, attack charge, momentum or echo tape.
      const suspended=readSave(save)
      returnToTown(suspended,g)
      const retry=makeDuel(readSave(suspended))
      assert.equal(retry.enemies[0].tumble,undefined)
      assert.equal(retry.enemies[0].hp,retry.enemies[0].max)
      assert.equal(retry.history.length,0)
      assert.equal(retry.technique.cooldown,0)
      assert.equal(retry.technique.combo,0)
      const original={...retry.hero}
      tick(retry,{x:1})
      assert.ok(near(dist(original,retry.hero)*HZ,cruise(mode)*.37))
    }
    tick(g)
  }
  assert.deepEqual(phases,['air','down','rise'])
  assert.ok(count.air>=27&&count.air<=28)
  assert.equal(count.down,16)
  assert.equal(count.rise,15)
  assert.ok(peak>1&&peak<1.3)
  assert.equal(m.tumble?.phase,'ready')
  assert.equal(m.tumble.immune,78)
  assert.equal(m.tumble.height,0)
  const landed={x:m.x,z:m.z}
  let resumed=false
  for(let i=0;i<90;i++){
    tick(g,{x:-1})
    if(m.warning||m.pose==='run'&&dist(m,landed)>.1)resumed=true
  }
  assert.ok(resumed,'enemy must resume pursuit or attack after standing up')
  assert.ok(!m.tumble?.immune)
  tick(g,{attack:true})
  assert.equal(g.hero.pose,'swing')
  return {airSamples:count.air,down:count.down,rise:count.rise,peakMetres:+peak.toFixed(3)}
}

function drill(){
  const g=sparringPractice(),m=g.enemies[0]
  assert.ok(g.sparring&&g.clash&&!g.standaloneClash)
  assert.equal(g.weaponId,'greatsword')
  assert.equal(m.kind,'lancer')
  // C first, then fully charged L during the recovery protection, and
  // another L after protection expires. All three must still inflict HP loss.
  const impacts=[]
  let peak=0
  for(let i=0;i<260;i++){
    const hp=m.hp
    tick(g,{weaponSkill:i===0,heavy:i>=80&&i<110||i>=157&&i<187})
    if(m.hp<hp)impacts.push(m.tumble?.phase)
    peak=Math.max(peak,m.tumble?.height??0)
  }
  assert.deepEqual(impacts,['air','ready','air'])
  assert.ok(near(peak,.825))
  const tap=sparringPractice(),target=tap.enemies[0]
  for(let i=0;i<60;i++){
    tick(tap,{heavy:i<18})
    assert.notEqual(target.tumble?.phase,'air')
  }
  assert.ok(target.hp<target.max)
  return peak
}

function finisher(){
  // Use ordinary attacks to fill the meter instead of precharging the
  // practice character. Only the third pulse of 日冕劍陣 can lift the target.
  const g=sparringPractice(),m=g.enemies[0]
  g.setWeapon('sword')
  g.setTechnique(0,1)
  let cast=false,peak=0
  const contacts=[]
  for(let i=0;i<8*HZ;i++){
    const k=emptyInput(),before=m.hp
    if(!cast){
      if(dist(g.hero,m)>1.5){
        const d=dist(g.hero,m)
        k.x=(m.x-g.hero.x)/d;k.z=(m.z-g.hero.z)/d
      }
      if(g.technique.energy===100)k.ultimate=!m.broken&&!m.poise
      else k.attack=true
    }
    tick(g,k)
    if(g.technique.effect?.ultimate)cast=true
    if(cast&&m.hp<before)contacts.push(m.tumble?.phase==='air')
    peak=Math.max(peak,m.tumble?.height??0)
    if(peak&&m.tumble?.phase==='ready')break
  }
  assert.deepEqual(contacts,[false,false,true])
  assert.ok(peak>1.45&&peak<1.48)
  return peak
}

for(const mode of ['classic','break']){
  wall(mode)
  const movement=steering(mode),recovery=launch(mode)
  // The Eclipse warden has the same rig. A damaging finisher may still
  // reduce resolve, but it must never enter the non-boss launch sequence.
  const {g}=enter(mode,'eclipse')
  const boss=chainedHit(g)
  assert.equal(boss.kind,'warden')
  assert.ok(g.eclipse)
  for(let i=0;i<HZ;i++){
    assert.ok(!boss.tumble)
    tick(g)
  }
  console.log('Kinetics',mode,JSON.stringify({...movement,...recovery,bossImmune:true}))
}
console.log('Sparring lift (metres): greatsword C / charged L',drill().toFixed(3),'sword V',finisher().toFixed(3))
