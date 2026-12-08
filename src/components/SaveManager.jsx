import React, { useMemo, useRef, useState } from 'react'

function formatAgo(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return '從未'
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return '剛剛'
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`
  return `${Math.floor(s / 86400)} 天前`
}

function formatTime(ts) {
  return Number.isFinite(ts) && ts > 0 ? new Date(ts).toLocaleString() : '—'
}

function SummaryLine({ summary }) {
  if (!summary) return null
  return (
    <span className="save-summary">
      Lv.{summary.level} · 星幣 {summary.gold.toLocaleString()} · 星晶 {summary.crystals.toLocaleString()} · 高塔 {summary.highestTowerFloor} 層 ·
      通關 {summary.zonesCleared}/{summary.zonesTotal} 區 · 背包 {summary.inventory} 件
    </span>
  )
}

function downloadText(fileName, text) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function copyText(text, fallbackEl) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    if (fallbackEl) {
      fallbackEl.focus()
      fallbackEl.select()
      try {
        return document.execCommand('copy')
      } catch {
        return false
      }
    }
    return false
  }
}

/**
 * 設定 → 存檔管理: export (code / file), import with preview, rolling backups with restore.
 * Import and restore back up the current progress first, then reload the page into the new save.
 */
export default function SaveManager({ engine }) {
  const [refresh, setRefresh] = useState(0)
  const [exported, setExported] = useState(null)
  const [note, setNote] = useState(null)
  const [importText, setImportText] = useState('')
  const [preview, setPreview] = useState(null)
  const [confirmImport, setConfirmImport] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(null)
  const codeRef = useRef(null)
  const fileRef = useRef(null)

  const info = useMemo(() => engine?.getSaveSafetyInfo?.() || {}, [engine, refresh])
  const backups = useMemo(() => engine?.getSaveBackups?.() || [], [engine, refresh])
  const blocked = Boolean(info.blocked)

  const doExport = () => {
    const res = engine?.exportSave?.()
    if (!res) return
    setExported(res)
    setRefresh((n) => n + 1)
    return res
  }

  const onCopy = async () => {
    const res = exported || doExport()
    if (!res) return
    // the textarea renders on the next frame when the code was just generated
    await new Promise((r) => setTimeout(r, 0))
    const ok = await copyText(res.code, codeRef.current)
    setNote(ok ? { ok: true, text: '已複製存檔碼。貼到記事本或其他裝置保存。' } : { ok: false, text: '無法自動複製，請手動全選下方存檔碼複製。' })
  }

  const onDownload = () => {
    const res = doExport()
    if (!res) return
    downloadText(res.fileName, res.fileText)
    setNote({ ok: true, text: `已下載 ${res.fileName}` })
  }

  const runPreview = (text) => {
    setConfirmImport(false)
    const res = engine?.previewImportSave?.(text)
    setPreview(res || null)
  }

  const onFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      setImportText(text)
      runPreview(text)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const afterReplace = (res) => {
    if (res?.ok) {
      setNote({ ok: true, text: '完成，正在重新載入遊戲…' })
      setTimeout(() => window.location.reload(), 300)
    } else {
      setNote({ ok: false, text: res?.message || '操作失敗' })
    }
  }

  return (
    <section className="save-manager" aria-label="存檔管理">
      <div className="save-manager-head">
        <h4>存檔管理</h4>
        <small>
          存檔只存在這個瀏覽器、這個網址。換瀏覽器、換網址或清除瀏覽器資料前，請先匯出。上次匯出：
          <b className={info.lastExportAt ? '' : 'warn'}>{formatAgo(info.lastExportAt)}</b>
        </small>
      </div>

      {blocked && <p className="save-alert">這個分頁已停止存檔（遊戲在其他分頁開啟中），無法匯入或還原。</p>}
      {info.writeFailed && <p className="save-alert">最近一次存檔寫入失敗，請立刻匯出存檔備份。</p>}

      {/* ---- export ---- */}
      <div className="save-block">
        <b>匯出目前進度</b>
        <div className="save-actions">
          <button type="button" className="save-btn primary" onClick={onCopy}>
            📋 複製存檔碼
          </button>
          <button type="button" className="save-btn" onClick={onDownload}>
            ⬇ 下載存檔檔案
          </button>
        </div>
        {exported && (
          <textarea
            ref={codeRef}
            className="save-code-box"
            readOnly
            value={exported.code}
            onFocus={(e) => e.target.select()}
            aria-label="存檔碼"
          />
        )}
      </div>

      {/* ---- import ---- */}
      <div className="save-block">
        <b>匯入存檔</b>
        <small>貼上存檔碼，或選擇下載的存檔檔案。匯入前會自動備份目前進度。</small>
        <textarea
          className="save-code-box"
          placeholder="在這裡貼上 VC5. 開頭的存檔碼"
          value={importText}
          disabled={blocked}
          onChange={(e) => {
            setImportText(e.target.value)
            setPreview(null)
            setConfirmImport(false)
          }}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          aria-label="要匯入的存檔碼"
        />
        <div className="save-actions">
          <button type="button" className="save-btn" disabled={blocked || !importText.trim()} onClick={() => runPreview(importText)}>
            🔍 檢查存檔
          </button>
          <button type="button" className="save-btn" disabled={blocked} onClick={() => fileRef.current?.click()}>
            📂 選擇存檔檔案
          </button>
          <input ref={fileRef} type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={onFile} />
        </div>

        {preview && !preview.ok && <p className="save-alert">{preview.message}</p>}
        {preview?.ok && (
          <div className="save-preview">
            <div>
              <small>要匯入的存檔{preview.migratedFrom ? `（舊版 v${preview.migratedFrom}，會自動轉換）` : ''}</small>
              <SummaryLine summary={preview.summary} />
              <small>存檔時間：{formatTime(preview.summary?.lastSeen)}</small>
            </div>
            <div>
              <small>目前進度（會被取代，但會先備份）</small>
              <SummaryLine summary={preview.current} />
            </div>
            {!confirmImport ? (
              <button type="button" className="save-btn primary" onClick={() => setConfirmImport(true)}>
                匯入這份存檔
              </button>
            ) : (
              <div className="save-actions">
                <span className="save-confirm-text">確定用這份存檔取代目前進度？</span>
                <button type="button" className="save-btn danger" onClick={() => afterReplace(engine?.importSave?.(importText))}>
                  確定匯入
                </button>
                <button type="button" className="save-btn" onClick={() => setConfirmImport(false)}>
                  取消
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---- backups ---- */}
      <div className="save-block">
        <b>本機備份</b>
        <small>每 10 分鐘自動備份一次（保留 3 份），匯入、還原或重置前也會另外備份。備份同樣存在這個瀏覽器裡。</small>
        {backups.length === 0 ? (
          <p className="save-empty">目前還沒有備份。</p>
        ) : (
          <ul className="save-backup-list">
            {backups.map((b) => (
              <li key={b.key}>
                <div>
                  <b>{b.reasonLabel}</b>
                  <small>
                    {formatTime(b.savedAt)}（{formatAgo(b.savedAt)}）
                  </small>
                  <SummaryLine summary={b.summary} />
                </div>
                {confirmRestore === b.key ? (
                  <span className="save-actions">
                    <button type="button" className="save-btn danger" onClick={() => afterReplace(engine?.restoreSaveBackup?.(b.key))}>
                      確定還原
                    </button>
                    <button type="button" className="save-btn" onClick={() => setConfirmRestore(null)}>
                      取消
                    </button>
                  </span>
                ) : (
                  <button type="button" className="save-btn" disabled={blocked} onClick={() => setConfirmRestore(b.key)}>
                    還原
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {note && <p className={`save-note ${note.ok ? 'ok' : 'warn'}`}>{note.text}</p>}
    </section>
  )
}
