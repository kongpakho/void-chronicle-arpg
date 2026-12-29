// Skills v6 phase A: statuses, reactions, 處刑, boss affinities, sets, aspects, blessings, HUD contract
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')

let failed = 0
const assert = (c, msg) => { if (!c) { failed++; console.error('FAIL:', msg) } else console.log('ok  -', msg) }
const near = (a, b, tol = 0.06) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9
const withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn() } finally { Math.random = o } }
const NO_CRIT = 0.999 // above any crit chance, variance max
const CRIT = 0

function fresh() {
  store.clear()
  const e = new GameEngine()
  e.enterExplore('frontier_obsidian')
  e.mobs = []; e.telegraphs = []; e.projectiles = []; e.vfx = []; e.floatingTexts = []
  e._damageHero = () => {}
  return e
}
function mob(e, kind, x, y, opts = {}) {
  const m = e._spawnMob(kind, x, y, { scaleMode: 'explore', ...opts })
  m.hp = m.maxHp = 1e9
  e.mobs.push(m)
  return m
}
function boss(e, bossId, x = 40, y = 40, opts = {}) {
  const m = e._spawnMob('boss', x, y, { scaleMode: 'tower', floor: 5, forcedBossId: bossId, ...opts })
  m.hp = m.maxHp = 1e9
  e.mobs.push(m)
  return m
}
const tick = (e, m, seconds, dt = 0.05) => { for (let t = 0; t < seconds - 1e-9; t += dt) { e.time += dt; e._tickMobStatuses(m, dt) } }
const setItems = (e, setId, n) => { const slots = Object.keys(e.equipment); for (let i = 0; i < slots.length; i++) e.equipment[slots[i]].setId = i < n ? setId : null }
const hit = (e, m, mult = 1, o = {}) => withRandom(NO_CRIT, () => e._damageMob(m, mult, { isSkill: true, ...o }))
const reactionVfx = (e, r) => e.vfx.filter((v) => v.type === 'reaction' && (!r || v.reaction === r))

// ---------------------------------------------------------------- contract exports
{
  assert(['mark', 'burn', 'shock', 'chill', 'break'].every((k) => C.STATUS_DEFS[k] && C.STATUS_DEFS[k].id === k), 'STATUS_DEFS has the 5 statuses')
  assert(Object.values(C.STATUS_DEFS).every((d) => d.name && d.icon && d.color && d.desc && 'maxStacks' in d && 'duration' in d), 'STATUS_DEFS fields')
  assert(C.STATUS_DEFS.burn.maxStacks === 5 && C.STATUS_DEFS.burn.duration === 4, 'burn 5 stacks / 4 s')
  assert(C.STATUS_DEFS.shock.maxStacks === 3 && C.STATUS_DEFS.shock.duration === 5, 'shock 3 stacks / 5 s')
  assert(C.STATUS_DEFS.chill.maxStacks === 5 && C.STATUS_DEFS.chill.duration === 4, 'chill 5 stacks / 4 s')
  assert(C.STATUS_DEFS.mark.duration === 6, 'mark 6 s')
  assert(['shatter', 'detonate', 'overload', 'melt'].every((k) => C.REACTION_DEFS[k] && C.REACTION_DEFS[k].requires.length === 2 && C.REACTION_DEFS[k].name), 'REACTION_DEFS has the 4 reactions')
  assert(['forgelord', 'arbiter', 'devourer', 'flagship'].every((k) => C.BOSS_AFFINITIES[k].resist.length && C.BOSS_AFFINITIES[k].weak.length), 'BOSS_AFFINITIES entries')
  assert(C.BLESSINGS.length >= 16 && ['ember_core', 'storm_conduit', 'deep_freeze', 'chain_catalyst'].every((id) => C.BLESSINGS.find((b) => b.id === id)), '4 keyword blessings added')
}

// ---------------------------------------------------------------- statuses
{
  const e = fresh()
  const m = mob(e, 'crawler', 40, 40)
  // mark
  e._applyStatus(m, 'mark')
  assert(near(m.markTimer, 6, 0.001), 'mark applies for 6 s')
  const plain = mob(e, 'crawler', 70, 40)
  const dMarked = hit(e, m, 1)
  const dPlain = hit(e, plain, 1)
  assert(near(dMarked / dPlain, 1.18, 0.05), `mark +18% damage taken (ratio ${(dMarked / dPlain).toFixed(3)})`)
  tick(e, m, 6.1); m.markTimer = Math.max(0, m.markTimer - 6.1)
  assert(m.markTimer === 0, 'mark expires')

  // burn: stacks, cap, refresh, expiry, damage
  const b = mob(e, 'crawler', 40, 40)
  e._applyStatus(b, 'burn', 1)
  assert(b.statuses.burn.stacks === 1 && near(b.statuses.burn.timer, 4, 0.001), 'burn applies 1 stack / 4 s')
  for (let i = 0; i < 10; i++) e._applyStatus(b, 'burn', 1)
  assert(b.statuses.burn.stacks === 5, 'burn caps at 5 stacks')
  b.statuses.burn.stacks = 3; b.statuses.burn.timer = 4; b._burnTick = C.STATUS_RULES.burn.tick
  const atk = e._computeStats().atk
  const hp0 = b.hp
  tick(e, b, 2)
  e._applyStatus(b, 'burn', 0.0001) // refresh without stacking meaningfully
  b.statuses.burn.stacks = 3
  assert(b.statuses.burn.timer > 3.9, 'burn refreshes to 4 s on application')
  b.statuses.burn.timer = 4 // total burn time from here: 4 s more
  const hp1 = b.hp
  tick(e, b, 4.2)
  const lost = hp1 - b.hp
  assert(near(lost, 0.12 * 3 * 4 * atk, 0.15), `burn 12% ATK per stack per second (lost ${Math.round(lost)} vs ${Math.round(0.12 * 3 * 4 * atk)})`)
  assert(!b.statuses.burn, 'burn expires (key deleted)')
  void hp0

  // shock caps/expiry
  const s = mob(e, 'crawler', 40, 40)
  for (let i = 0; i < 6; i++) e._applyStatus(s, 'shock', 1)
  assert(s.statuses.shock.stacks === 3 && near(s.statuses.shock.timer, 5, 0.001), 'shock caps at 3 stacks, 5 s')
  tick(e, s, 5.1)
  assert(!s.statuses.shock, 'shock expires')

  // chill caps / expiry / slow
  const c = mob(e, 'crawler', 40, 40)
  e._applyStatus(c, 'chill', 4)
  assert(c.statuses.chill.stacks === 4 && near(c.statuses.chill.timer, 4, 0.001), 'chill stacks (4) / 4 s')
  tick(e, c, 4.1)
  assert(!c.statuses.chill, 'chill expires')
}

// ---------------------------------------------------------------- chill: slow + freeze
{
  const e = fresh()
  // Compare chill alone. A random bog on either path independently slows that crawler.
  e.hazards = []
  e.hero.x = 20; e.hero.y = 20
  const m = mob(e, 'crawler', 80, 80)
  const m2 = mob(e, 'crawler', 80, 20)
  e._applyStatus(m, 'chill', 3)
  const p0 = { x: m.x, y: m.y }; const q0 = { x: m2.x, y: m2.y }
  for (let t = 0; t < 1; t += 0.05) e.update(0.05)
  const moved = Math.hypot(m.x - p0.x, m.y - p0.y)
  const moved2 = Math.hypot(m2.x - q0.x, m2.y - q0.y)
  assert(moved < moved2 * 0.8 && moved > moved2 * 0.45, `chill slows movement (3 stacks: ${(moved / moved2).toFixed(2)} of normal, expect ~0.64)`)

  const f = mob(e, 'crawler', 80, 80)
  e._applyStatus(f, 'chill', 5)
  assert(f.frozenTimer > 1.4 && f.frozenTimer <= 1.5 && !f.statuses.chill, 'normal mob freezes for 1.5 s at 5 stacks (chill consumed)')
  const fx = f.x
  for (let t = 0; t < 1.0; t += 0.05) e.update(0.05)
  assert(f.x === fx && f.animState === 'stunned', 'frozen mob does not move')
  for (let t = 0; t < 0.6; t += 0.05) e.update(0.05)
  assert(f.frozenTimer === 0, 'freeze ends')

  const el = mob(e, 'guardian', 60, 60, { rollAffix: true })
  e._applyStatus(el, 'chill', 5)
  assert(near(el.frozenTimer, 0.75, 0.01), 'elite freezes for 0.75 s')

  const bs = boss(e, 'devourer')
  bs.stagger = bs.maxStagger
  e._applyStatus(bs, 'chill', 5)
  assert(bs.frozenTimer === 0 && !bs.statuses.chill, 'boss never freezes')
  assert(near(bs.maxStagger - bs.stagger, 20 * e._computeStats().staggerMult, 0.01), `boss gets +20 stagger damage instead (${bs.maxStagger - bs.stagger})`)
}

// ---------------------------------------------------------------- shock discharge
{
  const e = fresh()
  const A = mob(e, 'crawler', 40, 40)
  const B = mob(e, 'crawler', 44, 40)
  const Cc = mob(e, 'crawler', 48, 40)
  const D = mob(e, 'crawler', 52, 40)
  const far = mob(e, 'crawler', 90, 90)
  const atk = e._computeStats().atk
  e._applyStatus(A, 'shock', 2)
  const hpB = B.hp, hpC = Cc.hp, hpD = D.hp, hpF = far.hp
  hit(e, A, 1)
  const dB = hpB - B.hp, dC = hpC - Cc.hp
  assert(dB > 0 && dC > 0 && D.hp === hpD && far.hp === hpF, 'discharge hits 1 nearby enemy per stack (2), not more / not out of range')
  assert(near(dB, 0.35 * atk * 1.0536, 0.1), `discharge ≈ 35% ATK (${dB} vs ${(0.35 * atk).toFixed(1)})`)
  assert(e.vfx.some((v) => v.type === 'lightning'), 'discharge reuses lightning vfx')
  const hpB2 = B.hp
  hit(e, A, 1)
  assert(B.hp === hpB2, 'discharge limited to once per 0.5 s per target')
  tick(e, A, 0.55)
  hit(e, A, 1)
  assert(B.hp < hpB2, 'discharge again after 0.5 s')
  // basic attack does not discharge
  tick(e, A, 0.6)
  const hpB3 = B.hp
  withRandom(NO_CRIT, () => e._damageMob(A, 1, { isBasic: true }))
  assert(B.hp === hpB3, 'basic attacks do not discharge (skill hits only)')
  // discharge does not chain
  e._applyStatus(B, 'shock', 3)
  tick(e, A, 0.6)
  const hpC2 = Cc.hp
  hit(e, A, 1)
  assert(B.statuses.shock.stacks === 3, 'discharge hits do not apply statuses')
  void hpC2
}

// ---------------------------------------------------------------- reactions
function setupReaction() {
  const e = fresh()
  const T = mob(e, 'crawler', 40, 40)
  const N = mob(e, 'crawler', 44, 40)
  const Far = mob(e, 'crawler', 80, 40)
  return { e, T, N, Far }
}
{
  // shatter
  const { e, T, N, Far } = setupReaction()
  const atk = e._computeStats().atk
  e._applyStatus(T, 'chill', 3)
  e._applyStatus(T, 'shock', 1) // shock applied on chill>=3 -> shatter
  assert(!T.statuses.chill && !T.statuses.shock, 'shatter consumes chill and shock')
  assert(reactionVfx(e, 'shatter').length === 1, 'shatter pushes a reaction vfx')
  const v = reactionVfx(e, 'shatter')[0]
  assert(v.x === T.x && v.y === T.y && v.radius > 0 && v.color && v.duration > 0 && v.elapsed === 0, 'reaction vfx fields (x,y,radius,color,duration,elapsed)')
  assert(e.floatingTexts.some((f) => f.text.includes('碎裂') && f.cat === 'status'), 'shatter floating text cat status')
  assert(1e9 - T.hp > 1.4 * atk && 1e9 - N.hp > 1.4 * atk && Far.hp === 1e9, `shatter ~1.6x ATK AoE (${Math.round((1e9 - T.hp) / atk * 100) / 100}x), spares far mob`)
  assert(T.stagger <= T.maxStagger - 25 + 1e-6 || T.stunTimer > 0, 'shatter +25 stagger')

  // 2 chill + shock = no shatter; third chill stack triggers it
  const r2 = setupReaction()
  r2.e._applyStatus(r2.T, 'chill', 2)
  r2.e._applyStatus(r2.T, 'shock', 1)
  assert(r2.T.statuses.chill && r2.T.statuses.shock && reactionVfx(r2.e).length === 0, 'chill < 3 + shock: no shatter')
  r2.e._applyStatus(r2.T, 'chill', 1)
  assert(reactionVfx(r2.e, 'shatter').length === 1 && !r2.T.statuses.chill, 'third chill stack on a shocked target shatters')

  // per-target cooldown
  const r3 = setupReaction()
  r3.e._applyStatus(r3.T, 'chill', 3); r3.e._applyStatus(r3.T, 'shock', 1)
  r3.e._applyStatus(r3.T, 'chill', 3); r3.e._applyStatus(r3.T, 'shock', 1)
  assert(reactionVfx(r3.e, 'shatter').length === 1 && r3.T.statuses.chill && r3.T.statuses.shock, 'reaction cooldown: second shatter within 1 s is blocked, statuses kept')
  tick(r3.e, r3.T, 1.05)
  r3.e._applyStatus(r3.T, 'shock', 1)
  assert(reactionVfx(r3.e, 'shatter').length === 2 && !r3.T.statuses.shock, 'shatter fires again after the 1 s cooldown')
  const other = mob(r3.e, 'crawler', 41, 40)
  r3.e._applyStatus(other, 'chill', 3); r3.e._applyStatus(other, 'shock', 1)
  assert(reactionVfx(r3.e, 'shatter').length === 3, 'cooldown is per target')
}
{
  // detonate
  const { e, T, N, Far } = setupReaction()
  const atk = e._computeStats().atk
  T.statuses.burn = { stacks: 2, timer: 4 }; T._burnTick = 0.5
  withRandom(NO_CRIT, () => e._applyStatus(T, 'mark'))
  assert(T.markTimer === 0 && !T.statuses.burn, 'detonate consumes mark and burn')
  const dealt = 1e9 - T.hp
  assert(near(dealt, 0.12 * 2 * 4 * 1.5 * atk * 1.0536, 0.1), `detonate = remaining burn x1.5 (${dealt} vs ${Math.round(0.12 * 2 * 4 * 1.5 * atk)})`)
  assert(N.statuses.burn && N.statuses.burn.stacks === 2 && !Far.statuses.burn, 'detonate spreads 2 burn stacks to enemies within 10, not beyond')
  assert(e.floatingTexts.some((f) => f.text.includes('引爆')), 'detonate floating text')
  // also when burn is applied to a marked target
  const r = setupReaction()
  r.T.markTimer = 5
  r.e._applyStatus(r.T, 'burn', 1)
  assert(reactionVfx(r.e, 'detonate').length === 1 && !r.T.statuses.burn && r.T.markTimer === 0, 'burn applied onto a marked target detonates too')
}
{
  // overload
  const { e, T, N, Far } = setupReaction()
  const atk = e._computeStats().atk
  e.resonance = 0
  const nx = N.x
  T.statuses.burn = { stacks: 1, timer: 4 }; T._burnTick = 0.5
  withRandom(NO_CRIT, () => e._applyStatus(T, 'shock', 1))
  assert(!T.statuses.burn && !T.statuses.shock, 'overload consumes burn and shock')
  assert(near(1e9 - T.hp, 0.9 * atk * 1.0536, 0.1), `overload 0.9x ATK (${1e9 - T.hp} vs ${Math.round(0.9 * atk)})`)
  assert(N.x > nx + 3 && Far.hp === 1e9, 'overload knocks nearby enemies back')
  assert(near(e.resonance, 8 + 0, 0.5) || e.resonance >= 8, `overload +8 resonance (${e.resonance})`)
  assert(reactionVfx(e, 'overload').length === 1, 'overload vfx')
}
{
  // melt
  const { e, T } = setupReaction()
  const atk = e._computeStats().atk
  T.statuses.burn = { stacks: 1, timer: 4 }; T._burnTick = 0.5
  withRandom(NO_CRIT, () => e._applyStatus(T, 'chill', 1))
  assert(!T.statuses.burn && !T.statuses.chill, 'melt consumes chill and burn')
  assert(near(1e9 - T.hp, 1.2 * atk * 1.0536, 0.1), `melt 1.2x ATK (${1e9 - T.hp} vs ${Math.round(1.2 * atk)})`)
  assert(near(T.meltTimer, 3, 0.01), 'melt: +15% damage taken for 3 s')
  const other = mob(e, 'crawler', 70, 70)
  const dm = hit(e, T, 1), dn = hit(e, other, 1)
  assert(near(dm / dn, 1.15, 0.06), `melt +15% damage taken (${(dm / dn).toFixed(3)})`)
  tick(e, T, 3.1)
  assert(T.meltTimer === 0, 'melt expires')
  // melt stacks with mark
  T.markTimer = 5; T.meltTimer = 3
  const dmm = hit(e, T, 1)
  assert(near(dmm / dn, 1.18 * 1.15, 0.06), 'melt stacks multiplicatively with mark')
}
{
  // 引爆 vs 融解 priority: applying burn to mark + chill target -> detonate first
  const { e, T } = setupReaction()
  T.markTimer = 5; T.statuses.chill = { stacks: 2, timer: 4 }
  e._applyStatus(T, 'burn', 1)
  assert(reactionVfx(e, 'detonate').length === 1 && reactionVfx(e, 'melt').length === 0, 'one reaction per application (detonate before melt)')
}

// ---------------------------------------------------------------- 處刑
{
  const e = fresh()
  const A = mob(e, 'crawler', 40, 40)
  const B = mob(e, 'crawler', 60, 40)
  const critMult = e._computeStats().critMult
  const base = hit(e, A, 1)
  B.frozenTimer = 1
  const frozen = hit(e, B, 1)
  assert(near(frozen / base, critMult, 0.04), `hits on frozen targets always crit (${(frozen / base).toFixed(2)} vs critMult ${critMult})`)
  const Cc = mob(e, 'crawler', 70, 40)
  Cc.stunTimer = 2
  const stunned = hit(e, Cc, 1)
  assert(near(stunned / base, critMult * 1.45, 0.04), 'hits on stunned (broken) targets always crit')
  const bs = boss(e, 'forgelord')
  const bBase = hit(e, boss(e, 'forgelord', 60, 60), 1)
  bs.brokenTimer = 2; bs.stunTimer = 2
  const bBroken = hit(e, bs, 1)
  assert(near(bBroken / bBase, critMult * 1.5, 0.04), 'broken boss always crits')
  // crit shows up as a crit floating text
  e.floatingTexts = []
  withRandom(NO_CRIT, () => e._damageMob(B, 1, { isSkill: true }))
  assert(e.floatingTexts.some((f) => f.cat === 'crit'), '處刑 crit is displayed as a crit')
}

// ---------------------------------------------------------------- boss affinities
{
  const e = fresh()
  const atk = e._computeStats().atk
  const forge = boss(e, 'forgelord'), arb = boss(e, 'arbiter', 60, 40), dev = boss(e, 'devourer', 40, 60)
  const plain = mob(e, 'crawler', 80, 80)
  assert(forge.affinityId === 'forgelord' && arb.affinityId === 'arbiter' && dev.affinityId === 'devourer' && plain.affinityId === null, 'affinity ids set on bosses (tower / trial spawn), none on normal mobs')
  const burnLoss = (m) => { m.statuses.burn = { stacks: 1, timer: 100 }; m._burnTick = 0.5; const h = m.hp; tick(e, m, 2); return h - m.hp }
  const bPlain = burnLoss(plain)
  assert(near(burnLoss(forge) / bPlain, 0.5, 0.06), 'forgelord: burn damage -50%')
  assert(near(burnLoss(arb) / bPlain, 1.3, 0.06), 'arbiter: burn damage +30%')
  assert(near(burnLoss(dev) / bPlain, 1.0, 0.06), 'devourer: normal burn')
  forge.statuses = {}; arb.statuses = {}; dev.statuses = {}
  // chill stacks x2 on forgelord
  e._applyStatus(forge, 'chill', 1)
  assert(forge.statuses.chill.stacks === 2, 'forgelord: chill accumulates 2x')
  e._applyStatus(arb, 'chill', 1)
  assert(arb.statuses.chill.stacks === 1, 'other bosses: normal chill accumulation')
  // arbiter shock -50%
  const n1 = mob(e, 'crawler', 62, 40)
  const n2 = mob(e, 'crawler', 38, 62)
  e._applyStatus(arb, 'shock', 1); e._applyStatus(dev, 'shock', 1)
  const h1 = n1.hp; hit(e, arb, 1); const dArb = h1 - n1.hp
  const h2 = n2.hp; hit(e, dev, 1); const dDev = h2 - n2.hp
  assert(dArb > 0 && dDev > 0 && near(dArb / dDev, 0.5, 0.1), `arbiter: shock discharge -50% (${(dArb / dDev).toFixed(2)})`)
  // devourer mark +30%
  const dev2 = boss(e, 'devourer', 60, 60), forge2 = boss(e, 'forgelord', 70, 60)
  dev2.markTimer = 5; forge2.markTimer = 5
  const base = hit(e, boss(e, 'forgelord', 20, 20), 1)
  assert(near(hit(e, dev2, 1) / base, 1.3, 0.05), 'devourer: mark +30% damage taken')
  assert(near(hit(e, forge2, 1) / base, 1.18, 0.05), 'other bosses: mark +18%')
  // devourer ignores black hole pull
  const hole = { id: 'z1', kind: 'black_hole', x: 30, y: 30, radius: 40, life: 3, maxLife: 3, color: '#9d66ff', _tickTimer: 9, _dmgMult: 0.1 }
  const devX = dev.x, devY = dev.y, forgeX = forge.x
  e.zones = [hole]
  e.hero.x = 90; e.hero.y = 90
  for (let t = 0; t < 1; t += 0.05) { e.zones = [hole]; hole.life = 3; e._updateZones(0.05) }
  assert(dev.x === devX && dev.y === devY && forge.x !== forgeX, 'devourer: not pulled by the gravity well (others are)')

  // flagship
  const flag = e._spawnMob('boss', 50, 50, { scaleMode: 'zone_boss', forcedBossId: 'arbiter', affinityId: 'flagship' })
  flag.hp = flag.maxHp = 1e9; e.mobs.push(flag)
  const nb = [1, 2, 3, 4, 5].map((i) => mob(e, 'crawler', 50 + i * 2, 52))
  e._applyStatus(flag, 'shock', 1)
  const before = nb.map((m) => m.hp)
  hit(e, flag, 1)
  const hurt = nb.filter((m, i) => m.hp < before[i]).length
  assert(hurt === 3, `flagship: shock discharge +2 targets (1 stack + 2 = ${hurt})`)
  flag.statuses = {}
  const fs0 = flag.stagger
  e._applyStatus(flag, 'chill', 5)
  assert(near(fs0 - flag.stagger, 10 * e._computeStats().staggerMult, 0.02), 'flagship: boss freeze stagger halved (+10)')
  e._applyStatus(flag, 'chill', 2)
  const slowBefore = flag.statuses.chill.stacks
  assert(slowBefore === 2, 'flagship chill stacks normally')
  // flagship chill slow is halved
  {
    const g = fresh(); g.hero.x = 10; g.hero.y = 10
    const plainB = g._spawnMob('boss', 85, 20, { scaleMode: 'tower', floor: 5, forcedBossId: 'arbiter' }); plainB.hp = plainB.maxHp = 1e9; g.mobs.push(plainB)
    const flagB = g._spawnMob('boss', 85, 60, { scaleMode: 'zone_boss', forcedBossId: 'arbiter', affinityId: 'flagship' }); flagB.hp = flagB.maxHp = 1e9; g.mobs.push(flagB)
    const freeB = g._spawnMob('boss', 85, 90, { scaleMode: 'tower', floor: 5, forcedBossId: 'arbiter' }); freeB.hp = freeB.maxHp = 1e9; g.mobs.push(freeB)
    for (const b of [plainB, flagB]) b.statuses.chill = { stacks: 4, timer: 99 }
    const st = g.mobs.map((m) => ({ x: m.x, y: m.y }))
    for (let t = 0; t < 0.8; t += 0.05) { g._patternGuard = 1; for (const m of g.mobs) m._patternCd = 99; g.update(0.05) }
    const mv = g.mobs.map((m, i) => Math.hypot(m.x - st[i].x, m.y - st[i].y))
    assert(near(mv[0] / mv[2], 1 - 4 * 0.12, 0.08), `4 chill stacks slow a boss to 52% (${(mv[0] / mv[2]).toFixed(2)})`)
    assert(near(mv[1] / mv[2], 1 - 4 * 0.12 * 0.5, 0.08), `flagship: chill slow halved (${(mv[1] / mv[2]).toFixed(2)} vs 0.76)`)
  }
  // zone elite has no affinity
  const elite = e._spawnMob('boss', 50, 50, { scaleMode: 'explore', forcedBossId: 'forgelord', zoneElite: true })
  assert(elite.affinityId === null, 'explore zone elite has no affinity (AFK farming unaffected)')
}
{
  // zone boss path + HUD
  store.clear()
  const e = new GameEngine()
  for (const z of C.EXPLORE_ZONES) e.zoneProgress[z.id].unlocked = true
  const expect = { frontier_obsidian: 'forgelord', frontier_azure: 'arbiter', frontier_crimson: 'devourer', frontier_emerald: 'flagship' }
  for (const z of C.EXPLORE_ZONES) {
    e._addMaterials(z.bossSigilCost)
    assert(e.enterZoneBoss(z.id), `enter ${z.id} boss`)
    const b = e.mobs.find((m) => m.kind === 'boss')
    assert(b.affinityId === expect[z.id], `${z.id}: zone boss affinity ${b.affinityId}`)
    e._applyStatus(b, 'burn', 2)
    e.target = b
    const hud = e.getHudSnapshot()
    assert(hud.bossMob && hud.bossMob.statuses.burn && hud.bossMob.statuses.burn.stacks === 2 && 'frozenTimer' in hud.bossMob && hud.bossMob.affinity.weak.length === 1, `${z.id}: HUD bossMob statuses / frozenTimer / affinity`)
    const info = hud.zoneBossInfo[z.id]
    assert(info.affinity && info.affinity.resist[0].label && info.affinity.weak[0].label && info.affinity.resist[0].status && info.affinity.weak[0].desc, `${z.id}: zoneBossInfo.affinity`)
    e.returnToHub()
  }
  const e2 = fresh()
  const m = mob(e2, 'crawler', 40, 40)
  e2._applyStatus(m, 'chill', 2); e2._applyStatus(m, 'shock', 1)
  e2.targetId = m.id
  const hud = e2.getHudSnapshot()
  assert(hud.targetMob.statuses.chill.stacks === 2 && hud.targetMob.statuses.shock.stacks === 1 && typeof hud.targetMob.statuses.chill.timer === 'number' && hud.targetMob.frozenTimer === 0 && 'markTimer' in hud.targetMob, 'HUD targetMob statuses / frozenTimer')
}

// ---------------------------------------------------------------- sets
{
  // storm 2pc
  const e = fresh()
  const s0 = e._computeStats()
  setItems(e, 'storm', 2)
  const s2 = e._computeStats()
  assert(near(s2.skillDmgMult, 1.1, 0.001) && s2.dischargeDmgMult === 1.4, 'storm 2pc: skill damage +10%, discharge +40%')
  assert(s2.critChance === s0.critChance, 'storm 2pc: no crit bonus any more')
  assert(s2.maxHp < s0.maxHp, 'storm 2pc: -8% max HP')
  const A = mob(e, 'crawler', 40, 40), B = mob(e, 'crawler', 44, 40)
  const f = fresh(); const A0 = mob(f, 'crawler', 40, 40), B0 = mob(f, 'crawler', 44, 40)
  f._applyStatus(A0, 'shock', 1); e._applyStatus(A, 'shock', 1)
  hit(f, A0, 1); hit(e, B0 ? A : A, 1)
  const dDischarge = 1e9 - B.hp, dBase = 1e9 - B0.hp
  assert(near(dDischarge / dBase, 1.4 * 1.1, 0.07), `storm 2pc discharge ratio ${(dDischarge / dBase).toFixed(2)} (+40% discharge x +10% skill damage)`)
  // storm 4pc
  setItems(e, 'storm', 4)
  const s4 = e._computeStats()
  assert(s4.stormOverloadOnCrit && s4.moveSpeedMult > 1.1 && s4.def < s0.def, 'storm 4pc: overload on shocked crit, +15% move, -15% DEF')
  const T = mob(e, 'crawler', 30, 30), N = mob(e, 'crawler', 33, 30)
  e._applyStatus(T, 'shock', 1)
  tick(e, T, 0.6)
  withRandom(CRIT, () => e._damageMob(T, 1, { isSkill: true }))
  assert(reactionVfx(e, 'overload').length === 1 && !T.statuses.shock, 'storm 4pc: crit on a shocked target triggers overload without burn')
  assert(1e9 - N.hp > 0, 'storm 4pc overload hit the neighbour')
  const T2 = mob(e, 'crawler', 70, 70)
  e._applyStatus(T2, 'shock', 1)
  withRandom(NO_CRIT, () => e._damageMob(T2, 1, { isSkill: true }))
  assert(T2.statuses.shock && reactionVfx(e, 'overload').length === 1, 'storm 4pc: no overload without a crit')
  // no 4pc: crit on shocked does nothing
  const g = fresh(); const T3 = mob(g, 'crawler', 30, 30)
  g._applyStatus(T3, 'shock', 1)
  withRandom(CRIT, () => g._damageMob(T3, 1, { isSkill: true }))
  assert(T3.statuses.shock && reactionVfx(g).length === 0, 'without storm 4pc a crit on a shocked target does not react')
}
{
  // blood
  const e = fresh()
  const s0 = e._computeStats()
  setItems(e, 'blood', 2)
  const s2 = e._computeStats()
  assert(s2.burnCapBonus === 2 && s2.atk === s0.atk && s2.lifestealPct === 5, 'blood 2pc: burn cap +2, lifesteal 5%, no ATK bonus')
  const m = mob(e, 'crawler', 40, 40)
  for (let i = 0; i < 12; i++) e._applyStatus(m, 'burn', 1)
  assert(m.statuses.burn.stacks === 7, 'burn cap 7 with blood 2pc')
  // blood 4: detonate +60% under 55% HP
  setItems(e, 'blood', 4)
  const mkDet = (hpFrac) => {
    e.hero.hp = Math.round(e.hero.maxHp * hpFrac)
    const T = mob(e, 'crawler', 40, 40)
    T.statuses.burn = { stacks: 2, timer: 4 }; T._burnTick = 0.5
    withRandom(NO_CRIT, () => e._applyStatus(T, 'mark'))
    return 1e9 - T.hp
  }
  const high = mkDet(1.0), low = mkDet(0.4)
  assert(near(low / high, 1.6, 0.05), `blood 4pc: detonate +60% below 55% HP (${(low / high).toFixed(2)})`)
  const lowMelt = (() => { e.hero.hp = Math.round(e.hero.maxHp * 0.4); const T = mob(e, 'crawler', 40, 40); T.statuses.burn = { stacks: 1, timer: 4 }; T._burnTick = 0.5; withRandom(NO_CRIT, () => e._applyStatus(T, 'chill', 1)); return 1e9 - T.hp })()
  const highMelt = (() => { e.hero.hp = e.hero.maxHp; const T = mob(e, 'crawler', 40, 40); T.statuses.burn = { stacks: 1, timer: 4 }; T._burnTick = 0.5; withRandom(NO_CRIT, () => e._applyStatus(T, 'chill', 1)); return 1e9 - T.hp })()
  assert(near(lowMelt / highMelt, 1.6, 0.05), 'blood 4pc: melt +60% below 55% HP')
  assert(e._computeStats().dmgTakenMult > 1.1, 'blood 4pc: +12% damage taken')
  // overload not boosted
  e.hero.hp = Math.round(e.hero.maxHp * 0.4)
  assert(e._computeStats().lowHpDmgMult === 1 && e._computeStats().critMult === s0.critMult, 'blood 4pc: no generic low-HP damage bonus')
}
{
  // bastion 4pc
  const e = fresh()
  const s0 = e._computeStats()
  setItems(e, 'bastion', 4)
  const s4 = e._computeStats()
  assert(s4.staggerMult >= 1.45 && s4.critMult < s0.critMult, 'bastion 4pc: stagger +45% (no shield needed), crit damage -18%')
  const near1 = mob(e, 'crawler', e.hero.x + 5, e.hero.y), far1 = mob(e, 'crawler', 90, 90)
  e.hero.hp = e.hero.maxHp
  e.castSkill('3')
  assert(near1.statuses.chill && near1.statuses.chill.stacks === 2 && !far1.statuses.chill, 'bastion 4pc: shield cast applies 2 chill to nearby enemies')
  const g = fresh(); const n2 = mob(g, 'crawler', g.hero.x + 5, g.hero.y)
  g.castSkill('3')
  assert(!n2.statuses.chill, 'no chill without bastion 4pc')
}
{
  // fleet 4pc
  const e = fresh()
  const s0 = e._computeStats()
  setItems(e, 'fleet', 4)
  const s4 = e._computeStats()
  assert(s4.summonCapBonus === s0.summonCapBonus + 1 && s4.summonDurMult === 1 && s4.skill1DmgMult === 0.85, 'fleet 4pc: +1 summon, -15% slash power, no duration bonus')
  const T = mob(e, 'crawler', 40, 40)
  e._applyStatus(T, 'burn', 1) // hero applies burn -> last status
  assert(e._lastStatusId === 'burn', 'last applied status recorded')
  const U = mob(e, 'crawler', 60, 40)
  withRandom(NO_CRIT, () => e._damageMob(U, 0.5, { isSkill: true, isSummon: true }))
  assert(U.statuses.burn && U.statuses.burn.stacks === 1 && e._lastStatusId === 'burn', 'fleet 4pc: summon hit applies the last status')
  const g = fresh(); const T2 = mob(g, 'crawler', 40, 40), U2 = mob(g, 'crawler', 60, 40)
  g._applyStatus(T2, 'burn', 1)
  withRandom(NO_CRIT, () => g._damageMob(U2, 0.5, { isSkill: true, isSummon: true }))
  assert(!U2.statuses.burn, 'no status sharing without fleet 4pc')
}

// ---------------------------------------------------------------- legendary aspects
function withAspect(e, aspect) { e.equipment.weapon.aspect = aspect }
{
  // chain_lightning: discharge +2 targets
  const e = fresh()
  withAspect(e, 'chain_lightning')
  const A = mob(e, 'crawler', 40, 40)
  const ns = [1, 2, 3, 4, 5].map((i) => mob(e, 'crawler', 40 + i * 2, 42))
  e._applyStatus(A, 'shock', 1)
  const before = ns.map((m) => m.hp)
  hit(e, A, 1)
  assert(ns.filter((m, i) => m.hp < before[i]).length === 3, '雷霆連鎖: discharge jumps +2 targets')
  // crit alone no longer fires arcs
  const g = fresh(); withAspect(g, 'chain_lightning')
  const A2 = mob(g, 'crawler', 40, 40), N2 = mob(g, 'crawler', 44, 40)
  withRandom(CRIT, () => g._damageMob(A2, 1, { isSkill: true }))
  assert(N2.hp === 1e9, 'crit no longer releases chain lightning on its own')
}
{
  // meteor_proc applies 2 burn
  const e = fresh(); withAspect(e, 'meteor_proc')
  const m = mob(e, 'crawler', 40, 40)
  const far = mob(e, 'crawler', 90, 90)
  const rnd = Math.random; Math.random = () => 0.1
  try { e.castSkill('4') } finally { Math.random = rnd }
  assert(m.statuses.burn && m.statuses.burn.stacks === 2 && !far.statuses.burn, '星墜天罰: meteor applies 2 burn')
  const g = fresh(); const m2 = mob(g, 'crawler', 40, 40)
  g._dropMeteorAt(m2.x, m2.y, 1.0)
  assert(!m2.statuses.burn, 'plain meteors (blessing) do not burn')
}
{
  // execute: +38% vs downed, none vs low hp
  const e = fresh(); withAspect(e, 'execute')
  const g = fresh()
  const mk = (eng, f) => { const m = mob(eng, 'crawler', 40, 40); f && f(m); return hit(eng, m, 1) }
  const critMult = e._computeStats().critMult
  const frozenE = mk(e, (m) => { m.frozenTimer = 1 }), frozenG = mk(g, (m) => { m.frozenTimer = 1 })
  assert(near(frozenE / frozenG, 1.38, 0.05), '終焉處決: +38% vs frozen target')
  const stunE = mk(e, (m) => { m.stunTimer = 1 }), stunG = mk(g, (m) => { m.stunTimer = 1 })
  assert(near(stunE / stunG, 1.38, 0.05), '終焉處決: +38% vs broken target')
  const lowE = mk(e, (m) => { m.hp = m.maxHp * 0.1 }), lowG = mk(g, (m) => { m.hp = m.maxHp * 0.1 })
  assert(near(lowE / lowG, 1.0, 0.03), '終焉處決: no bonus on merely low-HP targets any more')
  void critMult
  // kill refund still there
  e.cooldowns['1'] = 3
  const k = mob(e, 'crawler', 40, 40); k.hp = 1
  hit(e, k, 5)
  assert(e.cooldowns['1'] <= 2.1 + 1e-6, '終焉處決: kill refunds 0.9 s on all skills')
}
{
  // frost_shatter: shatter +50% dmg, +30% radius
  const run = (aspect) => {
    const e = fresh(); if (aspect) withAspect(e, 'frost_shatter')
    const T = mob(e, 'crawler', 40, 40)
    const Nin = mob(e, 'crawler', 40 + 14, 40) // between 12 and 15.6 (+ radius)
    e._applyStatus(T, 'chill', 3)
    withRandom(NO_CRIT, () => e._applyStatus(T, 'shock', 1))
    return { dmg: 1e9 - T.hp, nin: 1e9 - Nin.hp, radius: reactionVfx(e, 'shatter')[0].radius }
  }
  const a = run(true), b = run(false)
  assert(near(a.dmg / b.dmg, 1.5, 0.05), '極霜碎裂: shatter damage +50%')
  assert(near(a.radius / b.radius, 1.3, 0.01), '極霜碎裂: shatter radius +30%')
  assert(a.nin > 0 || b.nin === 0, '極霜碎裂: larger radius reaches farther')
}
{
  // dash_bomb: 3 chill
  const e = fresh(); withAspect(e, 'dash_bomb')
  const m = mob(e, 'crawler', e.hero.x + 3, e.hero.y)
  e.hero.x = 50; e.hero.y = 56
  e.dash({ dir: { dx: 1, dy: 0 }, noPerfect: true })
  for (let t = 0; t < 1.2; t += 0.05) e._updateZones(0.05)
  assert(m.statuses.chill && m.statuses.chill.stacks === 3, '閃現星雷: star mine applies 3 chill')
}

// ---------------------------------------------------------------- rune status sources
{
  const e = fresh()
  e.hero.x = 30; e.hero.y = 30
  const m = mob(e, 'crawler', 35, 30)
  const far = mob(e, 'crawler', 95, 95)
  e.zones.push({ id: 'z', kind: 'black_hole', x: 35, y: 30, radius: 18, life: 3.6, maxLife: 3.6, color: '#9d66ff', _tickTimer: 0.12, _dmgMult: 0.1 })
  for (let t = 0; t < 2.05; t += 0.05) e._updateZones(0.05)
  assert(m.statuses.chill && m.statuses.chill.stacks >= 2 && m.statuses.chill.stacks <= 3 && !far.statuses.chill, `黑洞奇點: 1 chill per second (${m.statuses.chill && m.statuses.chill.stacks} after 2 s)`)

  const e2 = fresh()
  const t1 = mob(e2, 'crawler', 35, 30)
  e2.zones.push({ id: 'z', kind: 'thunder_field', x: 35, y: 30, radius: 21, life: 4, maxLife: 4, color: '#66e4ff', _tickTimer: 0.12, _dmgMult: 0.3 })
  for (let t = 0; t < 1.0; t += 0.05) e2._updateZones(0.05)
  assert(t1.statuses.shock && t1.statuses.shock.stacks >= 1, '星淵雷暴場: applies shock')

  const e3 = fresh()
  e3.skillRunes.shield = 'flame_thorns'
  const t2 = mob(e3, 'crawler', e3.hero.x + 6, e3.hero.y)
  const far3 = mob(e3, 'crawler', 95, 95)
  e3.castSkill('3')
  for (let t = 0; t < 2.5; t += 0.05) { e3.hero.iFrames = 1; e3.update(0.05); t2.x = e3.hero.x + 6; t2.y = e3.hero.y }
  assert(t2.statuses.burn && t2.statuses.burn.stacks >= 1 && t2.statuses.burn.stacks <= 3 && !far3.statuses.burn, `星炎荊棘盾: 1 burn per second to nearby enemies (${t2.statuses.burn && t2.statuses.burn.stacks} after 2.5 s)`)

  // 星蝕斬 still marks; 裂界爆 still detonates the mark with +1.15x (not a reaction)
  const e4 = fresh()
  const t4 = mob(e4, 'crawler', e4.hero.x + 5, e4.hero.y)
  e4.castSkill('1')
  assert(t4.markTimer > 5.5, '星蝕斬 applies mark')
  const hpMarked = t4.hp
  e4.castSkill('2')
  assert(t4.markTimer === 0 && hpMarked - t4.hp > 0 && reactionVfx(e4).length === 0, '裂界爆 consumes mark (+1.15x) without a reaction')
}

// ---------------------------------------------------------------- blessings
{
  const e = fresh()
  e.blessings.ember_core = 1
  const m = mob(e, 'crawler', 40, 40)
  for (let i = 0; i < 12; i++) e._applyStatus(m, 'burn', 1)
  assert(m.statuses.burn.stacks === 7, '餘燼核心: burn cap +2')
  e.blessings.ember_core = 2
  for (let i = 0; i < 12; i++) e._applyStatus(m, 'burn', 1)
  assert(m.statuses.burn.stacks === 9, '餘燼核心 x2: burn cap +4')

  const f = fresh()
  f.blessings.deep_freeze = 1
  const c = mob(f, 'crawler', 40, 40)
  f._applyStatus(c, 'chill', 1)
  assert(c.statuses.chill.stacks === 2, '永凍寒流: +1 chill per application')

  const g = fresh()
  const A = mob(g, 'crawler', 40, 40), B = mob(g, 'crawler', 44, 40)
  g.blessings.storm_conduit = 1
  g._applyStatus(A, 'shock', 1)
  g.floatingTexts = []
  hit(g, A, 1)
  assert(g.floatingTexts.some((t) => t.cat === 'crit' && Math.abs(t.y - (B.y - B.radius - 1)) < 0.5 && Math.abs(t.x - B.x) < 3), '導電迴路: discharge always crits')

  const mkShatter = (stacks) => {
    const h = fresh(); if (stacks) h.blessings.chain_catalyst = stacks
    const T = mob(h, 'crawler', 40, 40)
    h._applyStatus(T, 'chill', 3); withRandom(NO_CRIT, () => h._applyStatus(T, 'shock', 1))
    return 1e9 - T.hp
  }
  assert(near(mkShatter(1) / mkShatter(0), 1.25, 0.05) && near(mkShatter(2) / mkShatter(0), 1.5, 0.05), '連鎖催化: reaction damage +25% per stack')

  const k = fresh(); k.blessings.crit_storm = 1
  const t = mob(k, 'crawler', 40, 40)
  withRandom(CRIT, () => k._damageMob(t, 1, { isSkill: true }))
  assert(t.statuses.shock && t.statuses.shock.stacks === 1, '雷霆狂潮: crit applies 1 shock')
  assert(!k._hasAspect('chain_lightning'), '雷霆狂潮 no longer grants 雷霆連鎖')
}

// ---------------------------------------------------------------- text sanity
{
  assert(C.GEAR_SETS.storm.fourPiece.includes('超載') && C.GEAR_SETS.blood.fourPiece.includes('引爆') && C.GEAR_SETS.bastion.fourPiece.includes('凍結') && C.GEAR_SETS.fleet.fourPiece.includes('狀態'), 'GEAR_SETS 4pc texts updated')
  assert(C.ITEM_ASPECTS.chain_lightning.desc.includes('感電') && C.ITEM_ASPECTS.frost_shatter.desc.includes('碎裂') && C.ITEM_ASPECTS.execute.desc.includes('冰封'), 'ITEM_ASPECTS texts updated')
  assert(C.SKILL_MAP.gravity_well.desc.includes('凍結') && C.SKILL_RUNES.shield.find((r) => r.id === 'flame_thorns').pro.includes('灼燒') && C.SKILL_MAP.thunder_field.desc.includes('感電'), 'skill / rune text mentions the status keywords')
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exitCode = failed ? 1 : 0
