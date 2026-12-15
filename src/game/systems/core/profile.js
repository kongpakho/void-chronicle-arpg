import { DEFAULT_KEYBINDS, EXPLORE_ZONES, MATERIALS, DUAL_RUNE_LIST, RUNE_MAX_RANK, clamp, generateItem, normalizeKeybindKey } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { evaluateAchievements } from '../../systems/achievements.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function toggleAuto() {
  soundEngine.unlock()
  if (this.stageModeId !== 'explore') {
    this._notify('自動戰鬥僅限探索區掛機；討伐戰、高塔與試煉需親手挑戰！', '#ff9d5c')
    return false
  }
  this.auto = !this.auto
  soundEngine.playUiClick()
  this._notify(
    this.auto ? '自動掛機：開啟（離線與背景分頁也會累積收益）' : '自動掛機：關閉',
    this.auto ? '#71e0a0' : '#c4bddb'
  )
  this._saveState()
  return this.auto
}

/** @this {GameEngine} */
export function updateSetting(key, value) {
  soundEngine.unlock()
  if (!(key in this.settings)) return
  if (key === 'autoSellRarity') {
    const valid = ['off', 'common', 'rare']
    this.settings.autoSellRarity = valid.includes(value) ? value : 'off'
  } else if (key === 'autoDisposeMode') {
    const valid = ['sell', 'salvage']
    this.settings.autoDisposeMode = valid.includes(value) ? value : 'sell'
  } else if (key === 'masterVolume' || key === 'sfxVolume' || key === 'bgmVolume') {
    const v = clamp(Number(value), 0, 1)
    this.settings[key] = Number.isFinite(v) ? Number(v.toFixed(2)) : 0.8
    if (key === 'masterVolume') soundEngine.setMasterVolume?.(this.settings.masterVolume)
    if (key === 'sfxVolume') soundEngine.setSfxVolume?.(this.settings.sfxVolume)
    if (key === 'bgmVolume') soundEngine.setBgmVolume?.(this.settings.bgmVolume)
    this._saveState()
    return
  } else {
    this.settings[key] = Boolean(value)
    if (key === 'sfx') soundEngine.setSfxEnabled(this.settings.sfx)
    if (key === 'bgm') soundEngine.setBgmEnabled(this.settings.bgm)
  }
  soundEngine.playUiClick()
  this._saveState()
}

/** @this {GameEngine} */
export function updateKeybind(action, rawKey) {
  if (!(action in DEFAULT_KEYBINDS)) return false
  const nk = normalizeKeybindKey(rawKey)
  if (!nk) return false
  const kb = { ...DEFAULT_KEYBINDS, ...(this.settings.keybinds || {}) }
  const prevKey = kb[action]
  if (prevKey === nk) return true
  for (const [other, val] of Object.entries(kb)) {
    if (other !== action && val === nk) {
      kb[other] = prevKey
    }
  }
  kb[action] = nk
  this.settings.keybinds = kb
  soundEngine.playUiClick()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function resetKeybinds() {
  this.settings.keybinds = { ...DEFAULT_KEYBINDS }
  soundEngine.playUiClick()
  this._notify('按鍵綁定已還原為預設值', '#72ebff')
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function setMoveVector(dx, dy) {
  const x = Number.isFinite(dx) ? clamp(dx, -1, 1) : 0
  const y = Number.isFinite(dy) ? clamp(dy, -1, 1) : 0
  const mag = Math.hypot(x, y)
  if (mag > 1) {
    this._analogMove = { x: x / mag, y: y / mag }
  } else if (mag < 0.08) {
    this._analogMove = { x: 0, y: 0 }
  } else {
    this._analogMove = { x, y }
  }
}

/** @this {GameEngine} */
export function setHeroName(rawName) {
  const cleaned = String(rawName || '').trim().slice(0, 16)
  if (!cleaned) return false
  this.heroName = cleaned
  soundEngine.playUiClick()
  this._notify(`角色名稱已更新為「${cleaned}」`, '#72ebff')
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function completeIntro(heroName = null) {
  soundEngine.unlock()
  if (heroName && String(heroName).trim()) {
    this.heroName = String(heroName).trim().slice(0, 16)
  }
  this.onboarding.introSeen = true
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function dismissOnboarding() {
  this.onboarding.introSeen = true
  this.onboarding.dismissed = true
  this.onboarding.done = true
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function markVictorySeen() {
  this.victorySeen = true
  this._saveState()
}

/** @this {GameEngine} */
export function getAchievementList() {
  return evaluateAchievements(this)
}

/** @this {GameEngine} */
export function claimAchievement(id) {
  soundEngine.unlock()
  const item = this.getAchievementList().find((a) => a.id === id)
  if (!item || !item.claimable) return false
  this.claimedAchievements[id] = true
  const r = item.reward || {}
  if (r.gold) this.gold += r.gold
  if (r.crystals) this.crystals += r.crystals
  if (r.cores) this.cores += r.cores
  soundEngine.playBlessing()
  const parts = []
  if (r.gold) parts.push(`+${r.gold.toLocaleString()} 星幣`)
  if (r.crystals) parts.push(`+${r.crystals.toLocaleString()} 星晶`)
  if (r.cores) parts.push(`+${r.cores} 星淵核心`)
  this._notify(`🏆 達成成就【${item.name}】：${parts.join('、')}`, item.color || '#ffd670')
  this._pushChat('系統', `已領取成就【${item.name}】獎勵（${parts.join('、')}）。`, 'system')
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function sendChat(text, channel = 'system') {
  soundEngine.unlock()
  const msg = String(text || '').trim()
  if (!msg) return

  if (msg.startsWith('/')) {
    const cmd = msg.toLowerCase().split(/\s+/)[0]
    const devAllowed = this._isDevCommandsAllowed()
    if (cmd === '/help') {
      this._pushChat(
        '系統',
        devAllowed
          ? '可用指令：/help (指令說明)、/hub (返回據點)、/clear (清除紀錄)；開發指令：/heal、/chest、/gift、/mats、/runes'
          : '可用指令：/help (指令說明)、/hub (返回據點)、/clear (清除紀錄)',
        'system'
      )
    } else if (cmd === '/hub') {
      this.returnToHub()
    } else if (cmd === '/clear') {
      this.chat = []
      this._pushChat('系統', '已清除戰鬥紀錄。', 'system')
    } else if (cmd === '/chest' || cmd === '/heal' || cmd === '/mats' || cmd === '/runes' || cmd === '/gift') {
      if (!devAllowed) {
        this._pushChat('系統', `指令 ${cmd} 為開發測試專用，正式版已停用。`, 'system')
        return
      }
      if (cmd === '/chest') {
        if (this.scene !== 'combat') {
          this._pushChat('系統', '請先進入探索區、高塔或試煉戰鬥後再召喚秘寶箱！', 'system')
        } else {
          this._spawnChest(this.hero.x + 8, this.hero.y, 'legendary')
          this._pushChat('系統', '已在英雄身旁召喚一座黃金秘寶箱！', 'system')
        }
      } else if (cmd === '/heal') {
        if (this.hero.isDead && this.stageModeId === 'zone_boss') {
          this._pushChat('系統', '區域討伐戰陣亡後無法以指令復活。', 'system')
          return
        }
        this.hero.isDead = false
        this.hero.hp = this.hero.maxHp
        this._gainResonance(25)
        soundEngine.playHeal()
        this._spawnFloatingText('系統完全恢復！', this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false)
        this._pushChat('系統', '英雄生命值已完全恢復，共鳴 +25。', 'system')
      } else if (cmd === '/mats') {
        const zone = this._getZone(this.activeZoneId) || EXPLORE_ZONES.find((z) => this._isZoneUnlocked(z.id) && !this.zoneProgress[z.id]?.cleared) || EXPLORE_ZONES[0]
        this._addMaterials({ [zone.commonMaterial]: 200, [zone.rareMaterial]: 20 })
        this._pushChat('系統', `測試補給：${MATERIALS[zone.commonMaterial].name} +200、${MATERIALS[zone.rareMaterial].name} +20。`, 'system')
        this._saveState()
      } else if (cmd === '/runes') {
        const allUnlocked = DUAL_RUNE_LIST.every((r) => this.getDualRuneRank(r.id) >= 1)
        for (const r of DUAL_RUNE_LIST) {
          const cur = this.getDualRuneRank(r.id)
          this.unlockedDualRunes[r.id] = allUnlocked ? Math.min(RUNE_MAX_RANK, cur + 1) : Math.max(1, cur)
        }
        this._notify(allUnlocked ? '測試補給：全部 24 顆符文階級 +1！' : '測試補給：已解鎖全部 24 顆雙槽符文（1 階）！', '#d49cff')
        this._pushChat('系統', allUnlocked ? '測試補給：全部 24 顆雙槽符文已升階（上限 3 階）。' : '測試補給：已解鎖全部 24 顆雙槽符文（1 階）。', 'system')
        this._saveState()
      } else if (cmd === '/gift') {
        this.gold += 300
        this.crystals += 60
        this.cores += 1
        const tier = this._getProgressDropTier()
        const bonusItem = generateItem(tier, Math.random() < 0.35 ? 'legendary' : 'epic', null, 0.1)
        this._storeItemOrSalvage(bonusItem, { protectRare: true })
        soundEngine.playLoot(bonusItem.rarity)
        this._notify(`補給禮包：+300G、+60 星晶、+1 核心與 [${bonusItem.name}]！`, '#ffd870')
        this._pushChat('系統', `已發放據點補給：+300 星幣、+60 星晶、+1 星淵核心與 ${bonusItem.name}！`, 'system')
        this._saveState()
      }
    } else {
      this._pushChat('系統', `未知指令：${cmd}，輸入 /help 查看說明。`, 'system')
    }
    return
  }

  void channel
  this._pushChat('系統', `戰鬥紀錄僅接受指令（例如 /help）。`, 'system')
}

/** @this {GameEngine} */
export function revive() {
  soundEngine.unlock()
  if (!this.hero.isDead) return
  if (this.stageModeId !== 'explore') {
    this._notify('手動挑戰模式無法原地復活，請重新挑戰或返回據點整備', '#ff7a95')
    return
  }
  this.hero.isDead = false
  this.hero.hp = this.hero.maxHp
  this.hero.shield = Math.round(this.hero.maxHp * 0.25)
  this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
  this.hero.shieldTimer = 4.0
  this.hero.iFrames = 1.6
  this.hero.action = 'idle'
  this._reviveTimer = 0
  soundEngine.playHeal()
  this._spawnVfx({ type: 'heal', x: this.hero.x, y: this.hero.y, radius: 14, color: '#71e0a0', duration: 0.45 })
  this._spawnFloatingText('星穹重塑完成！', this.hero.x, this.hero.y - 5, '#71e0a0', 16, true, true)
  // Level design: repeated deaths on one explore wave pull the run back (see _noteExploreDeath)
  const target = this._pendingPullback
  this._pendingPullback = null
  if (target && this.stageModeId === 'explore' && target < (this.wave || 1)) {
    const zoneId = this.activeZoneId
    this.mobs = []
    this.telegraphs = []
    this.projectiles = []
    this._spawnExploreWave(target)
    // resume point follows the pullback; best wave and milestones are kept separately
    if (zoneId && this.zoneProgress[zoneId]) this.zoneProgress[zoneId].wave = target
    this._setBanner(`退回第 ${target} 波`, '先在這裡穩定刷素材、強化裝備，再往前推進', 2.8, false)
    this._pushChat('系統', `連續陣亡，探索進度退回第 ${target} 波（里程碑獎勵不受影響）。`, 'system')
  }
}
