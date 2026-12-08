// Save safety: export / import codes, migration on import, rolling backups, corruption fallback,
// write-failure notice, single-tab lock and the engine save guard.
const store = new Map()
let failWrites = false
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => {
    if (failWrites) throw new Error('QuotaExceededError')
    store.set(k, String(v))
  },
  removeItem: (k) => store.delete(k),
  key: (i) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
}
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const S = await import(base + 'save.js')

let passed = 0
let failed = 0
const assert = (c, msg) => {
  if (!c) {
    failed++
    console.error('FAIL:', msg)
  } else {
    passed++
    console.log('ok  -', msg)
  }
}

function fresh() {
  store.clear()
  failWrites = false
  const e = new GameEngine()
  e._notify = () => {}
  return e
}

// ---------------------------------------------------------------- 1. codes and files
{
  const e = fresh()
  e.gold = 123456
  e.level = 9
  e.presets[0].name = '星雷爆發'
  const ex = e.exportSave(1_800_000_000_000)
  assert(/^VC5\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(ex.code), 'save code is VC5.<base64url>.<checksum>')
  assert(/^void-chronicle-Lv9-\d{8}-\d{4}\.json$/.test(ex.fileName), `file name carries level and time (${ex.fileName})`)
  const dec = S.decodeSaveText(ex.code)
  assert(dec.ok && dec.source === 'code' && dec.data.gold === 123456 && dec.data.level === 9, 'code round-trips gold / level')
  assert(dec.data.presets?.[0]?.name === '星雷爆發', 'non-ASCII text (preset names) survives the code')
  const wrapped = ex.code.slice(0, 40) + '\n' + ex.code.slice(40, 90) + '  \n' + ex.code.slice(90)
  assert(S.decodeSaveText(wrapped).ok, 'line breaks / spaces pasted into a code are ignored')
  const file = S.decodeSaveText(ex.fileText)
  assert(file.ok && file.source === 'file' && file.data.gold === 123456, '.json export file round-trips')
  const raw = S.decodeSaveText(JSON.stringify(S.buildSavePayload(e)))
  assert(raw.ok && raw.source === 'raw', 'a raw save object (localStorage copy) is accepted')
  assert(Number.isFinite(S.readSaveMeta().lastExportAt), 'exportSave records lastExportAt')
  assert(e.getSaveSafetyInfo().lastExportAt === 1_800_000_000_000, 'getSaveSafetyInfo exposes lastExportAt')

  const lastChar = ex.code.slice(-1)
  const bad = S.decodeSaveText(ex.code.slice(0, -1) + (lastChar === '0' ? '1' : '0'))
  assert(!bad.ok && bad.error === 'checksum', 'changed checksum → checksum error')
  const mid = ex.code.split('.')
  const flipped = mid[1].slice(0, 30) + (mid[1][30] === 'A' ? 'B' : 'A') + mid[1].slice(31)
  assert(S.decodeSaveText(`${mid[0]}.${flipped}.${mid[2]}`).error === 'checksum', 'edited payload → checksum error')
  assert(S.decodeSaveText(ex.code.slice(0, 200)).ok === false, 'truncated code is rejected')
  assert(S.decodeSaveText('').error === 'empty', 'empty input → empty error')
  assert(S.decodeSaveText('hello world').error === 'format', 'garbage → format error')
  const f = JSON.parse(ex.fileText)
  f.data.gold = 999999999
  assert(S.decodeSaveText(JSON.stringify(f)).error === 'checksum', 'edited .json file → checksum error')
  assert(S.decodeSaveText(JSON.stringify({ ...S.buildSavePayload(e), version: 99 })).error === 'newer', 'save from a newer version → newer error')
  assert(S.decodeSaveText(JSON.stringify({ gold: 5 })).error === 'invalid', 'missing level / equipment → invalid')
  assert(typeof S.SAVE_IMPORT_ERRORS.checksum === 'string' && bad.message === S.SAVE_IMPORT_ERRORS.checksum, 'errors carry a player-facing message')
}

// ---------------------------------------------------------------- 2. old versions migrate on import
{
  const e = fresh()
  const v4 = { ...S.buildSavePayload(e), version: 4, level: 12, skillLevels: { 1: 4, 2: 2 }, skillRunes: {}, unlockedRunes: {} }
  delete v4.loadout
  delete v4.presets
  const r4 = S.decodeSaveText(JSON.stringify(v4))
  assert(r4.ok && r4.migratedFrom === 4 && r4.data.version === 5 && Array.isArray(r4.data.loadout), 'v4 save migrates to v5 on import')
  assert(r4.data.skillLevels.slash === 4, 'v4 key-based skill level moves to the skill id')
  const v3 = { ...v4, version: 3 }
  const r3 = S.decodeSaveText(JSON.stringify(v3))
  assert(r3.ok && r3.migratedFrom === 3 && r3.data._migratedFromV3 === true, 'v3 save migrates through v4 to v5')
  const pv = e.previewImportSave(JSON.stringify(v4))
  assert(pv.ok && pv.summary.level === 12 && pv.current.level === e.level && pv.migratedFrom === 4, 'previewImportSave returns imported + current summaries')
}

// ---------------------------------------------------------------- 3. engine import
{
  const src = fresh()
  src.gold = 55555
  src.level = 14
  src.zoneProgress.frontier_obsidian.cleared = true
  const code = src.exportSave().code

  const e = fresh()
  e.gold = 777
  e._saveState()
  const before = Date.now()
  const res = e.importSave(code)
  assert(res.ok && e.isSaveBlocked() && e.getSaveSafetyInfo().reloadPending, 'importSave succeeds and freezes saving until reload')
  e.gold = 1
  assert(e._saveState() === false && JSON.parse(store.get(S.SAVE_KEY)).gold === 55555, 'frozen tab cannot overwrite the imported save')
  const saved = JSON.parse(store.get(S.SAVE_KEY))
  assert(saved.lastSeen >= before && saved.afkState === null, 'imported save gets lastSeen = now and no AFK state (no offline payout)')
  const safety = S.listBackups().find((b) => b.reason === 'pre-import')
  assert(safety && safety.data.gold === 777, 'pre-import backup holds the replaced progress')
  const reloaded = new GameEngine()
  assert(reloaded.gold === 55555 && reloaded.level === 14 && reloaded.zoneProgress.frontier_obsidian.cleared, 'reload runs into the imported progress')
  assert(!reloaded.pendingOfflineReward, 'no offline reward is generated by importing')
  assert(e.importSave('nope').ok === false, 'bad text → importSave fails without touching the save')

  const blocked = fresh()
  blocked.blockSaves()
  assert(blocked.importSave(code).ok === false, 'a tab that lost the lock cannot import')
}

// ---------------------------------------------------------------- 4. backups
{
  const e = fresh()
  for (let i = 0; i < 5; i++) {
    e.gold = 1000 + i
    S.writeBackup(S.buildSavePayload(e), 'auto', localStorage, 1000 + i)
  }
  let list = S.listBackups()
  assert(list.length === 3 && list.map((b) => b.data.gold).join(',') === '1004,1003,1002', 'auto backups keep the newest 3, newest first')
  S.writeBackup({ ...S.buildSavePayload(e), gold: 42 }, 'pre-reset', localStorage, 2000)
  S.writeBackup({ ...S.buildSavePayload(e), gold: 43 }, 'auto', localStorage, 3000)
  list = S.listBackups()
  assert(list.length === 4 && list.some((b) => b.reason === 'pre-reset' && b.data.gold === 42), 'safety backup lives outside the auto rotation')
  const ui = e.getSaveBackups()
  assert(ui[0].reasonLabel === '自動備份' && ui[0].summary.gold === 43 && !('data' in ui[0]), 'getSaveBackups returns labels + summaries only')

  const target = list.find((b) => b.data.gold === 1003)
  e.gold = 9
  const r = e.restoreSaveBackup(target.key)
  assert(r.ok && JSON.parse(store.get(S.SAVE_KEY)).gold === 1003, 'restoreSaveBackup writes the chosen backup')
  assert(S.listBackups().some((b) => b.reason === 'pre-restore' && b.data.gold === 9), 'restoring backs up the current progress first')
  assert(e.restoreSaveBackup('void_chronicle_save_v5').ok === false, 'restore only accepts backup keys')

  const r2 = fresh()
  r2.gold = 31337
  r2.resetSave()
  assert(S.listBackups().some((b) => b.reason === 'pre-reset' && b.data.gold === 31337), 'resetSave keeps a pre-reset backup')
  assert(r2.gold !== 31337, 'resetSave still resets the progress')

  const p = fresh()
  p._backupTimer = S.AUTO_BACKUP_INTERVAL_S - 0.01
  p.update(0.05)
  assert(S.listBackups().some((b) => b.reason === 'auto'), 'engine writes an auto backup every AUTO_BACKUP_INTERVAL_S')
}

// ---------------------------------------------------------------- 5. corruption fallback
{
  const e = fresh()
  e.gold = 4242
  S.writeBackup(S.buildSavePayload(e), 'auto', localStorage, 5000)
  store.set(S.SAVE_KEY, '{"level": 3, "gold": ')
  const loaded = new GameEngine()
  assert(loaded.gold === 4242, 'corrupt main save → newest backup is loaded')
  const kept = [...store.keys()].filter((k) => k.startsWith(S.CORRUPT_KEY_PREFIX))
  assert(kept.length === 1 && store.get(kept[0]) === '{"level": 3, "gold": ', 'the corrupt text is kept aside, not overwritten')
  assert(typeof loaded._pendingSaveNotice === 'object' || loaded._pendingSaveNotice === null, 'corruption notice is consumed by the constructor')

  store.clear()
  store.set(S.SAVE_KEY, 'not json at all')
  const r = S.readSave()
  assert(r.corrupt && r.data === null && !r.restoredFrom, 'corrupt save without backups → fresh start flagged corrupt')
  store.clear()
  for (let i = 0; i < 4; i++) S.quarantineCorruptSave(`bad${i}`, localStorage, [9, 10, 99, 100][i])
  const copies = [...store.keys()].filter((k) => k.startsWith(S.CORRUPT_KEY_PREFIX)).sort((a, b) => Number(a.split('_').pop()) - Number(b.split('_').pop()))
  assert(copies.length === 2 && store.get(copies[1]) === 'bad3' && store.get(copies[0]) === 'bad2', 'only the newest 2 corrupt copies are kept (numeric order)')
}

// ---------------------------------------------------------------- 6. write failure
{
  const e = fresh()
  let notices = 0
  e._notify = () => {
    notices++
  }
  failWrites = true
  assert(e._saveState() === false && e.getSaveSafetyInfo().writeFailed, 'failed write is reported')
  e._saveState()
  e._saveState()
  assert(notices === 1, 'the write-failure notice is shown once')
  failWrites = false
  assert(e._saveState() === true && !e.getSaveSafetyInfo().writeFailed, 'writeFailed clears after a good write')
}

// ---------------------------------------------------------------- 7. tab lock + save guard
{
  store.clear()
  const t0 = 1_000_000
  assert(S.claimTabLock('A', localStorage, t0), 'tab A claims the free lock')
  assert(!S.claimTabLock('B', localStorage, t0 + 1000), 'tab B cannot claim while A is fresh')
  assert(S.isTabLockedByOther('B', localStorage, t0 + 1000) && !S.isTabLockedByOther('A', localStorage, t0 + 1000), 'isTabLockedByOther is per tab')
  assert(S.claimTabLock('A', localStorage, t0 + 5000), 'owner refreshes its own lock')
  assert(S.claimTabLock('B', localStorage, t0 + 5000 + S.TAB_LOCK_TTL_MS + 1), 'stale lock (closed / frozen tab) can be taken')
  assert(!S.claimTabLock('A', localStorage, t0 + 5000 + S.TAB_LOCK_TTL_MS + 2), 'the old owner is now locked out')
  assert(S.claimTabLock('A', localStorage, t0 + 5000 + S.TAB_LOCK_TTL_MS + 3, true), 'force takes the lock over')
  S.releaseTabLock('B')
  assert(S.readTabLock()?.tabId === 'A', 'release by a non-owner does nothing')
  S.releaseTabLock('A')
  assert(S.readTabLock() === null, 'owner release clears the lock')

  const e = fresh()
  e.gold = 111
  e._saveState()
  let allow = true
  e.setSaveGuard(() => allow)
  e.gold = 222
  assert(e._saveState() === true && JSON.parse(store.get(S.SAVE_KEY)).gold === 222, 'guard allowing → saves')
  allow = false
  e.gold = 333
  assert(e._saveState() === false && e.isSaveBlocked(), 'guard refusing → save skipped and tab blocked')
  allow = true
  e.gold = 444
  assert(e._saveState() === false && JSON.parse(store.get(S.SAVE_KEY)).gold === 222, 'once blocked the tab never saves again (even if the guard recovers)')
  assert(typeof e.exportSave().code === 'string', 'a blocked tab can still export its progress')
}

console.log(failed ? `\n${failed} FAILED (${passed} passed)` : `\nall ${passed} passed`)
process.exitCode = failed ? 1 : 0
