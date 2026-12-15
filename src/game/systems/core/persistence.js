import { soundEngine } from '../../audio.js'
import { normalizeItem } from '../../items.js'
import { applySaveData, buildSavePayload, clearSave, readSave, writeSave, BACKUP_REASON_LABELS, decodeSaveText, encodeSaveCode, encodeSaveFile, getSaveSummary, listBackups, readBackup, readSaveMeta, writeBackup, writeSaveMeta } from '../../save.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== SAVE / LOAD & 2.0 VETERAN MIGRATION ====================

/** @this {GameEngine} */
export function _normalizeItem(item) {
  return normalizeItem(item)
}

/** @this {GameEngine} */
export function _loadSave() {
  const { data, migratedFrom, legacyV1, corrupt, restoredFrom } = readSave()
  if (corrupt) {
    this._pendingSaveNotice = restoredFrom
      ? `⚠ 主存檔損毀，已從 ${new Date(restoredFrom.savedAt).toLocaleString()} 的備份還原（損毀的資料已另外保存）。`
      : '⚠ 主存檔損毀且沒有可用的備份，已從新進度開始（損毀的資料已另外保存）。'
  }
  if (!data) {
    if (legacyV1) {
      // One-time Veteran Migration Gift if 2.0 save exists!
      this.gold += 800
      this.crystals += 120
      this.cores += 2
      this.skillPoints += 3
      this._veteranGiftClaimed = true
      this._pendingVeteranNotice = true
    }
    return
  }
  try {
    applySaveData(this, data)
    this._loadedSaveMeta = {
      migratedFrom,
      lastSeen: typeof data.lastSeen === 'number' ? data.lastSeen : null,
      afkState: data.afkState && typeof data.afkState === 'object' ? data.afkState : null,
      needsZoneGrandfather: Boolean(data._migratedFromV3) || !data.zoneProgress,
    }
  } catch {
    // Ignore corrupt save data
  }
  soundEngine.setSfxEnabled(this.settings.sfx)
  soundEngine.setBgmEnabled(this.settings.bgm)
  soundEngine.setMasterVolume?.(this.settings.masterVolume)
  soundEngine.setSfxVolume?.(this.settings.sfxVolume)
  soundEngine.setBgmVolume?.(this.settings.bgmVolume)
}

/** @this {GameEngine} */
export function _saveState() {
  if (this._saveBlocked) return false
  if (this._saveGuard && !this._saveGuard()) {
    // another tab took over: stop writing so this (now stale) tab never overwrites its progress
    this._saveBlocked = true
    return false
  }
  const ok = writeSave(buildSavePayload(this))
  this._saveWriteFailed = !ok
  if (!ok && !this._saveFailNotified) {
    this._saveFailNotified = true
    const msg = '⚠ 存檔寫入失敗（瀏覽器儲存空間不足或被停用）。請到 ⚙ 設定 →「存檔管理」匯出存檔備份。'
    this._notify(msg, '#ff7a95')
    this._pushChat('系統', msg, 'system')
  }
  return ok
}

// ---------- save safety: export / import / backups / tab lock ----------

/** UI hook: returns false once another tab owns the game (saves stop for good in this tab). */
/** @this {GameEngine} */
export function setSaveGuard(fn) {
  this._saveGuard = typeof fn === 'function' ? fn : null
}

/** Stops all saving in this tab (another tab owns the game). */
/** @this {GameEngine} */
export function blockSaves() {
  this._saveBlocked = true
}

/** @this {GameEngine} */
export function isSaveBlocked() {
  return Boolean(this._saveBlocked)
}

/** Current progress as a save code + .json file text; records the export time. */
/** @this {GameEngine} */
export function exportSave(now = Date.now()) {
  const payload = buildSavePayload(this)
  const stamp = new Date(now)
  const pad = (n) => String(n).padStart(2, '0')
  const fileName = `void-chronicle-Lv${this.level}-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.json`
  writeSaveMeta({ lastExportAt: now })
  return { code: encodeSaveCode(payload), fileText: encodeSaveFile(payload, now), fileName, summary: getSaveSummary(payload) }
}

/** Validates pasted / uploaded text without touching the current save. */
/** @this {GameEngine} */
export function previewImportSave(text) {
  const res = decodeSaveText(text)
  if (!res.ok) return { ok: false, error: res.error, message: res.message }
  return { ok: true, summary: getSaveSummary(res.data), migratedFrom: res.migratedFrom, source: res.source, current: getSaveSummary(buildSavePayload(this)) }
}

// Writes `data` as the main save after backing up the current progress, then freezes saving so the
// page can reload into it (the reload runs the normal load path, migrations included).
/** @this {GameEngine} */
export function _replaceSaveWith(data, backupReason) {
  if (this._saveBlocked) return { ok: false, message: '這個分頁已停止存檔（遊戲在其他分頁開啟中），無法匯入或還原。' }
  writeBackup(buildSavePayload(this), backupReason)
  // No offline payout for the time the imported save spent outside this browser
  const next = { ...data, lastSeen: Date.now(), afkState: null }
  if (!writeSave(next)) return { ok: false, message: '寫入失敗：瀏覽器儲存空間不足或被停用。' }
  this._saveBlocked = true
  this._reloadPending = true
  return { ok: true }
}

/** @this {GameEngine} */
export function importSave(text) {
  const res = decodeSaveText(text)
  if (!res.ok) return { ok: false, error: res.error, message: res.message }
  return this._replaceSaveWith(res.data, 'pre-import')
}

/** Backups newest first, without the save data itself. */
/** @this {GameEngine} */
export function getSaveBackups() {
  return listBackups().map((b) => ({
    key: b.key,
    savedAt: b.savedAt,
    reason: b.reason,
    reasonLabel: BACKUP_REASON_LABELS[b.reason] || b.reason,
    summary: b.summary,
  }))
}

/** @this {GameEngine} */
export function restoreSaveBackup(key) {
  const entry = readBackup(key)
  if (!entry) return { ok: false, message: '找不到這份備份。' }
  const res = decodeSaveText(JSON.stringify(entry.data))
  if (!res.ok) return { ok: false, message: res.message }
  return this._replaceSaveWith(res.data, 'pre-restore')
}

/** @this {GameEngine} */
export function getSaveSafetyInfo() {
  const meta = readSaveMeta()
  return {
    lastExportAt: Number.isFinite(meta.lastExportAt) ? meta.lastExportAt : null,
    writeFailed: Boolean(this._saveWriteFailed),
    blocked: Boolean(this._saveBlocked),
    reloadPending: Boolean(this._reloadPending),
  }
}

/** @this {GameEngine} */
export function resetSave() {
  if (!this._saveBlocked) writeBackup(buildSavePayload(this), 'pre-reset')
  clearSave()
  this._initDefaults()
  this._recomputeMaxHp(true)
  this._enterHubState(false)
  soundEngine.setBossIntensity(false)
  this._notify('已重置遊戲存檔', '#70e8ff')
  this._pushChat('系統', '已重置存檔，回到星墜觀測據點。', 'system')
}
