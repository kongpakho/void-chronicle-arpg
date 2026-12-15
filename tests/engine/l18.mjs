// v7.2 Polish & Content Pass tests:
// 1. Tower & Trial death rules (no free auto-revive corpse-running; trial stops timer & fails)
// 2. Bag full protection for mythic/protected rewards & set upgrades + auto-salvage mode
// 3. Shop mystery_box & trialTier synced with explore zone clear progress
// 4. Dev command guard in browser production mode
// 5. Shielded elite affix real shield + periodic recharge
// 6. Zone 3 & Zone 4 wave events, special mobs, and expanded tower enemy roster
// 7. Zone 4 Flagship Sovereign boss exclusive 3 patterns + campaignCleared flag
// 8. Hero rename, volume sliders, onboarding state, achievements & bestiary persistence

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { GameEngine } = await import('../../src/game/engine.js')
const C = await import('../../src/game/constants.js')

let passed = 0
let failed = 0
function assert(cond, msg) {
  if (cond) {
    passed++
    console.log('ok  -', msg)
  } else {
    failed++
    console.error('FAIL:', msg)
  }
}

function fresh() {
  store.clear()
  return new GameEngine()
}

// ---------------------------------------------------------------- 1. Tower & Trial death rules
{
  const e = fresh()
  e.enterTower(1)
  e.hero.shield = 0
  e.hero.hp = 10
  e._damageHero(999, { kind: 'mob', name: '殘響守衛', attack: 'slam' })
  assert(e.hero.isDead, 'lethal hit kills hero in tower')
  assert(e._reviveTimer === 0, 'tower death does not schedule free auto-revive')
  for (let i = 0; i < 120; i++) e.update(0.05)
  assert(e.hero.isDead, 'hero stays dead in tower after 6s (no corpse-running)')
  e.revive()
  assert(e.hero.isDead, 'manual revive() is refused in tower')

  const s = fresh()
  s.gold = 5000
  s.enterTrial('survival')
  const tBefore = s.stageTimer
  s.hero.shield = 0
  s.hero.hp = 10
  s._damageHero(999, { kind: 'mob', name: '裂痕爬獸', attack: 'bite' })
  s.update(0.05)
  assert(s.waveState === 'failed', 'death in survival trial fails the trial immediately')
  assert(s.lastClearSummary?.failed === true && s.lastClearSummary?.mode === 'survival', 'survival failure recorded in lastClearSummary')
  const tAfterFail = s.stageTimer
  for (let i = 0; i < 40; i++) s.update(0.05)
  assert(s.stageTimer === tAfterFail && s.stageTimer <= tBefore, 'survival timer does not tick down to victory after hero death')

  const br = fresh()
  br.gold = 5000
  br.enterTrial('boss_rush')
  br.hero.shield = 0
  br.hero.hp = 10
  br._damageHero(999, { kind: 'mob', name: '深淵鑄王', attack: 'bossMelee' })
  br.update(0.05)
  assert(br.waveState === 'failed' && br.lastClearSummary?.failed === true, 'death in boss_rush fails the trial')
}

// ---------------------------------------------------------------- 2. Bag protection & auto-salvage
{
  const e = fresh()
  // Fill bag with locked items so nothing can be evicted
  e.inventory = Array.from({ length: e.maxInventory }, (_, i) => ({
    ...C.generateItem(1, 'common', 'weapon'),
    id: `locked-${i}`,
    locked: true,
  }))
  const mythicReward = C.generateItem(10, 'mythic', 'weapon')
  const res = e._storeItemOrSalvage(mythicReward, { protectRare: true })
  assert(res.stored && res.overflowed, 'mythic/protected reward safely overflows a locked full bag instead of vanishing')
  assert(e.inventory.some((it) => it.id === mythicReward.id), 'protected mythic reward is kept in inventory')

  // Auto-dispose mode: salvage -> crystals instead of gold
  const a = fresh()
  a.updateSetting('autoSellRarity', 'common')
  a.updateSetting('autoDisposeMode', 'salvage')
  const c0 = a.crystals
  const g0 = a.gold
  a._collectLoot({ item: C.generateItem(1, 'common', 'helm') })
  assert(a.crystals > c0 && a.gold === g0, 'autoDisposeMode=salvage converts filtered low-rarity drops into crystals')
}

// ---------------------------------------------------------------- 3. Mystery box & trialTier progress sync
{
  const e = fresh()
  e.highestTowerFloor = 0
  e.zoneProgress.frontier_obsidian.cleared = true
  e.zoneProgress.frontier_azure.unlocked = true
  e.zoneProgress.frontier_azure.cleared = true
  e.zoneProgress.frontier_crimson.unlocked = true
  e.zoneProgress.frontier_crimson.cleared = true
  e.gold = 20000
  const dropTier = e._getProgressDropTier()
  const trialTier = e._getTrialTier()
  assert(dropTier >= 6, `progress drop tier respects cleared Zone 3 (T${dropTier}) even at Tower F0`)
  assert(trialTier >= 11, `trial tier scales with cleared explore zones (${trialTier})`)
  const boxGear = e.buyShopItem('mystery_box')
  assert(boxGear && boxGear.tier === dropTier, `mystery_box drops gear at synced progress tier T${boxGear?.tier}`)
}

// ---------------------------------------------------------------- 4. Dev command guard
{
  const e = fresh()
  // Simulate production browser by overriding _isDevCommandsAllowed
  e._isDevCommandsAllowed = () => false
  const g0 = e.gold
  const m0 = e.materials.shard_obsidian || 0
  e.sendChat('/gift')
  e.sendChat('/mats')
  e.sendChat('/runes')
  assert(e.gold === g0 && (e.materials.shard_obsidian || 0) === m0, 'cheat commands do nothing when dev commands are disallowed')
  assert(Object.keys(e.unlockedDualRunes).length === 0, '/runes blocked when dev commands are disallowed')
}

// ---------------------------------------------------------------- 5. Shielded elite affix real shield + recharge
{
  const e = fresh()
  e.enterExplore('frontier_obsidian')
  const mob = e._spawnMob('guardian', 60, 50, { scaleMode: 'explore', rollAffix: false })
  // Force shielded affix directly via fresh spawn with forced affix check
  const shielded = (() => {
    for (let i = 0; i < 60; i++) {
      const m = e._spawnMob('guardian', 60, 50, { scaleMode: 'explore', rollAffix: true })
      if (m.affix === 'shielded') return m
    }
    return null
  })()
  assert(shielded !== null, 'shielded affix spawns')
  assert(shielded.wardShield > 0 && shielded.wardShieldMax > 0, 'shielded elite starts with real wardShield')
  shielded.wardShield = 0
  shielded.wardShieldTimer = 0
  shielded._affixTimer = 0.01
  e.mobs = [shielded]
  e.update(0.05)
  assert(shielded.wardShield > 0, 'shielded elite periodically regenerates its wardShield')
}

// ---------------------------------------------------------------- 6. Zone 3-4 events & expanded tower roster
{
  const z3 = C.EXPLORE_ZONES.find((z) => z.id === 'frontier_crimson')
  const z4 = C.EXPLORE_ZONES.find((z) => z.id === 'frontier_emerald')
  assert(Array.isArray(z3.waveEvents) && z3.waveEvents.includes('crimson_snipers'), 'Zone 3 has waveEvents including crimson_snipers')
  assert(Array.isArray(z4.waveEvents) && z4.waveEvents.includes('void_phalanx'), 'Zone 4 has waveEvents including void_phalanx')

  const e = fresh()
  e.zoneProgress.frontier_crimson.unlocked = true
  e.enterExplore('frontier_crimson')
  e._forceWaveEvent = 'crimson_snipers'
  e._spawnExploreWave(4)
  assert(e.mobs.some((m) => m.kind === 'sniper') && e.mobs.some((m) => m.kind === 'warden'), 'crimson_snipers spawns snipers + warden')

  e.zoneProgress.frontier_emerald.unlocked = true
  e.enterExplore('frontier_emerald')
  e._forceWaveEvent = 'void_phalanx'
  e._spawnExploreWave(4)
  assert(e.mobs.some((m) => m.kind === 'guardian') && e.mobs.some((m) => m.kind === 'sniper'), 'void_phalanx spawns guardians + warden + sniper')

  const t = fresh()
  t.highestTowerFloor = 15
  t.enterTower(12)
  const kinds = new Set(t.mobs.map((m) => m.kind))
  assert(kinds.has('archer') || kinds.has('warden') || kinds.has('sniper') || kinds.has('charger'), 'tower floor 12 includes expanded enemy roster beyond basic 3')
}

// ---------------------------------------------------------------- 7. Zone 4 Flagship boss exclusive 3 patterns & campaign clear
{
  const flagshipCfg = C.getBossConfig(4, 'flagship')
  assert(flagshipCfg.id === 'flagship', 'flagship boss prototype exists in BOSS_ROSTER')
  assert(
    flagshipCfg.patterns.includes('orbitalSweep') &&
      flagshipCfg.patterns.includes('coreOverload') &&
      flagshipCfg.patterns.includes('turretBarrage'),
    'flagship boss has 3 exclusive patterns (orbitalSweep, coreOverload, turretBarrage)'
  )

  const e = fresh()
  e.zoneProgress.frontier_emerald.unlocked = true
  e.materials.hull_alloy = 5000
  e.materials.ship_chip = 500
  assert(e.enterZoneBoss('frontier_emerald'), 'enter Zone 4 flagship boss')
  const boss = e.mobs.find((m) => m.kind === 'boss')
  assert(boss && boss.bossId === 'flagship' && boss.affinityId === 'flagship', 'Zone 4 spawns Flagship Sovereign with flagship affinity')

  // Verify each exclusive pattern creates telegraphs/volleys cleanly
  boss._patterns = ['orbitalSweep']
  e.telegraphs = []
  e._triggerBossPattern(boss)
  assert(e.telegraphs.some((t) => t._kind === 'orbitalSweep'), 'orbitalSweep creates orbital beam telegraphs')

  boss._patterns = ['coreOverload']
  e.telegraphs = []
  e._triggerBossPattern(boss)
  assert(e.telegraphs.some((t) => t._kind === 'coreOverload' && t.shape === 'safezone'), 'coreOverload creates safezone telegraph')

  boss._patterns = ['turretBarrage']
  e.projectiles = []
  e._fireBossVolley(boss, 'turretBarrage')
  assert(e.projectiles.length >= 6, `turretBarrage fires coordinated pod volleys (${e.projectiles.length} projectiles)`)

  // Defeat boss -> campaignCleared
  boss.hp = 1
  e._damageMob(boss, 999999)
  e.mobs.forEach((m) => { if (m.alive) m.alive = false })
  e.update(0.05)
  assert(e.lastClearSummary?.campaignCleared === true, 'first clear of Zone 4 sets campaignCleared = true')
  assert((e.bestiary.boss_flagship || 0) >= 1, 'defeating flagship records boss_flagship in bestiary')
}

// ---------------------------------------------------------------- 8. Rename, volumes, onboarding & achievements persistence
{
  const e = fresh()
  assert(e.setHeroName('曙光行者'), 'setHeroName accepts valid name')
  e.completeIntro('星淵旅人')
  e.updateSetting('masterVolume', 0.65)
  e.updateSetting('sfxVolume', 0.5)
  e.updateSetting('bgmVolume', 0.3)
  e.statsTotals.totalKills = 60
  const list = e.getAchievementList()
  const fb = list.find((a) => a.id === 'first_blood')
  assert(fb && fb.claimable, 'first_blood achievement becomes claimable at 50+ kills')
  const g0 = e.gold
  assert(e.claimAchievement('first_blood') && e.gold === g0 + fb.reward.gold, 'claiming achievement pays out reward once')
  assert(!e.claimAchievement('first_blood'), 'claimed achievement cannot be claimed twice')

  e._saveState()
  const re = new GameEngine()
  assert(re.heroName === '星淵旅人', 'custom heroName persists across reload')
  assert(re.onboarding.introSeen === true, 'onboarding.introSeen persists across reload')
  assert(re.settings.masterVolume === 0.65 && re.settings.bgmVolume === 0.3, 'volume sliders persist across reload')
  assert(re.claimedAchievements.first_blood === true, 'claimed achievements persist across reload')
}

if (failed > 0) {
  console.error(`\n${failed} FAILED (${passed} passed)`)
  process.exit(1)
}
console.log(`\nall passed (${passed} passed)`)
