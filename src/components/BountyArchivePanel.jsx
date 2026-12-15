import React, { useState } from 'react'
import { BESTIARY_ENTRIES, EXPLORE_ZONES } from '../game/constants.js'
import { MobIcon } from './GameIcon.jsx'

export default function BountyArchivePanel({ hud, engine, quests, claimableQuests, onSyncHud }) {
  const [bountyTab, setBountyTab] = useState('quests')
  const achievements = typeof engine?.getAchievementList === 'function' ? engine.getAchievementList() : []
  const claimableAch = achievements.filter((a) => a.claimable)
  const bestiaryMap = hud.bestiary || {}
  const discoveredCount = BESTIARY_ENTRIES.filter((b) => (bestiaryMap[b.kind] || 0) > 0).length

  return (
    <div className="bounty-panel-wrap">
      <div className="subtab-bar">
        <button type="button" className={bountyTab === 'quests' ? 'active' : ''} onClick={() => setBountyTab('quests')}>
          📜 日常懸賞 {claimableQuests.length > 0 ? `(${claimableQuests.length})` : ''}
        </button>
        <button type="button" className={bountyTab === 'achievements' ? 'active' : ''} onClick={() => setBountyTab('achievements')}>
          🏆 成就里程碑 {claimableAch.length > 0 ? `(${claimableAch.length})` : ''}
        </button>
        <button type="button" className={bountyTab === 'bestiary' ? 'active' : ''} onClick={() => setBountyTab('bestiary')}>
          📖 怪物與頭目圖鑑 ({discoveredCount}/{BESTIARY_ENTRIES.length})
        </button>
      </div>

      {bountyTab === 'quests' && (
        <>
          <div className="bounty-header-bar">
            <div>
              <b>📜 星墜懸賞看板 · 循環賞金委託</b>
              <small>完成懸賞可領取星幣、星晶、稀世星淵核心與經驗，領取後自動升級為更高階委託！</small>
            </div>
            <button
              type="button"
              className="primary-cta bounty-claim-all"
              disabled={claimableQuests.length === 0}
              onClick={() => {
                claimableQuests.forEach((q) => engine.claimQuest?.(q.id))
                onSyncHud?.()
              }}
            >
              一鍵領取全部 ({claimableQuests.length})
            </button>
          </div>

          <div className="bounty-cards-grid">
            {quests.map((q) => {
              const done = !q.claimed && q.progress >= q.goal
              const pct = Math.min(100, (q.progress / Math.max(1, q.goal)) * 100)
              const lockedZone =
                q.unlockZoneId && !hud.zoneProgress?.[q.unlockZoneId]?.unlocked
                  ? EXPLORE_ZONES.find((z) => z.id === q.unlockZoneId)
                  : null
              return (
                <article key={q.id} className={`bounty-card ${done ? 'completed' : ''} ${lockedZone ? 'locked' : ''}`}>
                  <div className="bounty-card-top">
                    <span className="bounty-tier-chip">TIER {q.tier || 1}</span>
                    <b>{q.title}</b>
                    <span className="bounty-progress-num">
                      {q.progress} / {q.goal}
                    </span>
                  </div>
                  <p>{q.desc}</p>
                  {lockedZone && <p className="quest-lock-note">🔒 解鎖「{lockedZone.name}」後開放</p>}
                  <div className="quest-bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <div className="bounty-card-foot">
                    <div className="bounty-reward-chips">
                      {q.rewardGold > 0 && <span className="gold">🪙 {q.rewardGold}</span>}
                      {q.rewardCrystals > 0 && <span className="crystal">◆ {q.rewardCrystals}</span>}
                      {q.rewardCores > 0 && <span className="core">❖ {q.rewardCores} 核心</span>}
                      {q.rewardExp > 0 && <span className="exp">+{q.rewardExp} EXP</span>}
                    </div>
                    <button
                      type="button"
                      className="upgrade-btn"
                      disabled={!done}
                      onClick={() => {
                        engine.claimQuest?.(q.id)
                        onSyncHud?.()
                      }}
                    >
                      {done ? '領取賞金' : '進行中'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      {bountyTab === 'achievements' && (
        <>
          <div className="bounty-header-bar">
            <div>
              <b>🏆 星界成就里程碑</b>
              <small>達成永久戰鬥與探索里程碑，領取一次性星幣、星晶與星淵核心獎賞。</small>
            </div>
            <button
              type="button"
              className="primary-cta bounty-claim-all"
              disabled={claimableAch.length === 0}
              onClick={() => {
                claimableAch.forEach((a) => engine.claimAchievement?.(a.id))
                onSyncHud?.()
              }}
            >
              一鍵領取 ({claimableAch.length})
            </button>
          </div>
          <div className="bounty-cards-grid">
            {achievements.map((a) => {
              const pct = Math.min(100, (a.progress / Math.max(1, a.goal)) * 100)
              return (
                <article key={a.id} className={`bounty-card ${a.claimable ? 'completed' : ''} ${a.claimed ? 'claimed' : ''}`}>
                  <div className="bounty-card-top">
                    <span className="bounty-tier-chip" style={{ color: a.color, borderColor: a.color }}>
                      {a.icon}
                    </span>
                    <b>{a.name}</b>
                    <span className="bounty-progress-num">
                      {a.progress.toLocaleString()} / {a.goal.toLocaleString()}
                    </span>
                  </div>
                  <p>{a.desc}</p>
                  <div className="quest-bar">
                    <i style={{ width: `${pct}%`, background: a.color }} />
                  </div>
                  <div className="bounty-card-foot">
                    <div className="bounty-reward-chips">
                      {a.reward?.gold > 0 && <span className="gold">🪙 {a.reward.gold.toLocaleString()}</span>}
                      {a.reward?.crystals > 0 && <span className="crystal">◆ {a.reward.crystals.toLocaleString()}</span>}
                      {a.reward?.cores > 0 && <span className="core">❖ {a.reward.cores} 核心</span>}
                    </div>
                    <button
                      type="button"
                      className="upgrade-btn"
                      disabled={!a.claimable}
                      onClick={() => {
                        engine.claimAchievement?.(a.id)
                        onSyncHud?.()
                      }}
                    >
                      {a.claimed ? '✓ 已領取' : a.claimable ? '領取獎勵' : '未達成'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      {bountyTab === 'bestiary' && (
        <>
          <div className="bounty-header-bar">
            <div>
              <b>📖 異界造物與區域頭目圖鑑</b>
              <small>擊敗各類敵人自動解鎖詳細戰術情報與應對技巧，知己知彼百戰百勝。</small>
            </div>
            <span className="bestiary-count-pill">
              已遭遇 {discoveredCount} / {BESTIARY_ENTRIES.length}
            </span>
          </div>
          <div className="bestiary-grid">
            {BESTIARY_ENTRIES.map((entry) => {
              const kills = bestiaryMap[entry.kind] || 0
              const isBoss = entry.kind.startsWith('boss_')
              const iconKind = isBoss ? 'boss' : entry.kind
              return (
                <article key={entry.kind} className={`bestiary-card ${isBoss ? 'is-boss' : ''} ${kills > 0 ? 'seen' : ''}`}>
                  <div className="bestiary-card-head">
                    <span className="bestiary-icon">
                      <MobIcon kind={iconKind} size={22} />
                    </span>
                    <div>
                      <b>{entry.name}</b>
                      <small>{entry.role}</small>
                    </div>
                    <span className="bestiary-kills">{kills > 0 ? `已擊敗 ${kills.toLocaleString()}` : '尚未擊敗'}</span>
                  </div>
                  <p className="bestiary-lore">{entry.lore}</p>
                  <p className="bestiary-tip">💡 {entry.tip}</p>
                </article>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
