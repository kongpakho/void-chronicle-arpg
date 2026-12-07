/**
 * Pure Web Audio API procedural sound & ambient music engine.
 * Safely guarded for headless / Node environments without window or AudioContext.
 */

const PENTATONIC_SCALE = [220, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33]
const BOSS_ARP_NOTES = [196.0, 233.08, 261.63, 293.66, 349.23, 392.0, 466.16]

class SoundEngine {
  constructor() {
    this.ctx = null
    this.masterGain = null
    this.sfxGain = null
    this.bgmGain = null
    this.noiseBuffer = null

    this.sfxEnabled = true
    this.bgmEnabled = false
    this.bossIntensity = false

    this._bgmNodes = null
    this._bgmTimer = null
    this._bgmStopTimeout = null
    this._arpStep = 0
  }

  _getAudioContextCtor() {
    if (typeof window === 'undefined') return null
    return window.AudioContext || window.webkitAudioContext || null
  }

  _ensureCtx() {
    if (this.ctx) return this.ctx
    const AudioCtx = this._getAudioContextCtor()
    if (!AudioCtx) return null

    try {
      const ctx = new AudioCtx()
      const master = ctx.createGain()
      const sfx = ctx.createGain()
      const bgm = ctx.createGain()

      master.gain.value = 0.85
      sfx.gain.value = this.sfxEnabled ? 0.72 : 0
      bgm.gain.value = 0

      sfx.connect(master)
      bgm.connect(master)
      master.connect(ctx.destination)

      this.ctx = ctx
      this.masterGain = master
      this.sfxGain = sfx
      this.bgmGain = bgm
      this.noiseBuffer = this._createNoiseBuffer(ctx)
      return ctx
    } catch {
      return null
    }
  }

  _createNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 1.2)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    return buffer
  }

  unlock() {
    const ctx = this._ensureCtx()
    if (!ctx) return false
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    if (this.bgmEnabled && !this._bgmTimer) {
      this._startBgm()
    }
    return true
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled)
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime
      this.sfxGain.gain.cancelScheduledValues(now)
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.72 : 0, now, 0.04)
    }
  }

  setBgmEnabled(enabled) {
    const next = Boolean(enabled)
    if (next === this.bgmEnabled && (!next || this._bgmTimer)) return
    this.bgmEnabled = next

    if (!this.ctx) {
      // Will auto-start on first user gesture unlock()
      return
    }
    if (next) {
      this._startBgm()
    } else {
      this._stopBgm()
    }
  }

  setBossIntensity(isBoss) {
    const next = Boolean(isBoss)
    if (this.bossIntensity === next) return
    this.bossIntensity = next

    if (this.ctx && this._bgmNodes) {
      const now = this.ctx.currentTime
      const { padFilter, droneGain } = this._bgmNodes
      if (padFilter) {
        padFilter.frequency.setTargetAtTime(next ? 520 : 320, now, 0.5)
      }
      if (droneGain) {
        droneGain.gain.setTargetAtTime(next ? 0.34 : 0.22, now, 0.4)
      }
    }
  }

  _startBgm() {
    const ctx = this._ensureCtx()
    if (!ctx || !this.bgmGain) return

    if (this._bgmStopTimeout) {
      clearTimeout(this._bgmStopTimeout)
      this._bgmStopTimeout = null
    }

    const now = ctx.currentTime
    this.bgmGain.gain.cancelScheduledValues(now)
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now)
    this.bgmGain.gain.linearRampToValueAtTime(0.26, now + 0.8)

    if (!this._bgmNodes) {
      const padFilter = ctx.createBiquadFilter()
      padFilter.type = 'lowpass'
      padFilter.frequency.value = this.bossIntensity ? 520 : 320
      padFilter.Q.value = 1.8

      const droneGain = ctx.createGain()
      droneGain.gain.value = this.bossIntensity ? 0.34 : 0.22

      const osc1 = ctx.createOscillator()
      osc1.type = 'sawtooth'
      osc1.frequency.value = 55 // A1 dark astral drone

      const osc2 = ctx.createOscillator()
      osc2.type = 'triangle'
      osc2.frequency.value = 82.41 // E2 fifth harmonic

      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 0.14
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 85

      lfo.connect(lfoGain)
      lfoGain.connect(padFilter.frequency)

      osc1.connect(padFilter)
      osc2.connect(padFilter)
      padFilter.connect(droneGain)
      droneGain.connect(this.bgmGain)

      osc1.start(now)
      osc2.start(now)
      lfo.start(now)

      this._bgmNodes = { osc1, osc2, lfo, lfoGain, padFilter, droneGain }
    }

    if (!this._bgmTimer) {
      this._bgmTimer = setInterval(() => {
        if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return
        this._triggerBgmPulse()
      }, 620)
    }
  }

  _stopBgm() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer)
      this._bgmTimer = null
    }
    if (!this.ctx || !this.bgmGain) return

    const now = this.ctx.currentTime
    this.bgmGain.gain.cancelScheduledValues(now)
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now)
    this.bgmGain.gain.linearRampToValueAtTime(0.0001, now + 0.45)

    const nodes = this._bgmNodes
    this._bgmNodes = null
    if (nodes) {
      this._bgmStopTimeout = setTimeout(() => {
        try {
          nodes.osc1.stop()
          nodes.osc2.stop()
          nodes.lfo.stop()
          nodes.osc1.disconnect()
          nodes.osc2.disconnect()
          nodes.lfo.disconnect()
          nodes.droneGain.disconnect()
        } catch {
          // Ignore already stopped nodes
        }
      }, 500)
    }
  }

  _triggerBgmPulse() {
    const ctx = this.ctx
    if (!ctx || !this.bgmGain) return
    const now = ctx.currentTime
    const scale = this.bossIntensity ? BOSS_ARP_NOTES : PENTATONIC_SCALE
    const note = scale[(this._arpStep * 2 + (this._arpStep % 3)) % scale.length]
    this._arpStep += 1

    // Subtle crystalline arpeggio pluck
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = this.bossIntensity ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(note, now)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(this.bossIntensity ? 1400 : 980, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.bgmGain)

    osc.start(now)
    osc.stop(now + 0.62)

    // Subtle deep bass pulse on alternate beats (stronger in boss fight)
    if (this._arpStep % 2 === 0 || this.bossIntensity) {
      const sub = ctx.createOscillator()
      const subGain = ctx.createGain()
      sub.type = 'sine'
      const root = this.bossIntensity ? 49 : 55
      sub.frequency.setValueAtTime(root * (this._arpStep % 4 === 0 ? 1 : 1.12), now)
      sub.frequency.exponentialRampToValueAtTime(root * 0.72, now + 0.35)

      subGain.gain.setValueAtTime(0.0001, now)
      subGain.gain.linearRampToValueAtTime(this.bossIntensity ? 0.2 : 0.11, now + 0.02)
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)

      sub.connect(subGain)
      subGain.connect(this.bgmGain)
      sub.start(now)
      sub.stop(now + 0.42)
    }
  }

  _canPlay() {
    if (!this.sfxEnabled) return null
    const ctx = this._ensureCtx()
    if (!ctx) return null
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    return ctx
  }

  _playTone({
    type = 'sine',
    freq = 440,
    endFreq = null,
    duration = 0.2,
    gain = 0.2,
    attack = 0.01,
    delay = 0,
    filterFreq = null,
  }) {
    const ctx = this._canPlay()
    if (!ctx || !this.sfxGain) return
    const t0 = ctx.currentTime + delay

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(20, freq), t0)
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration)
    }

    env.gain.setValueAtTime(0.0001, t0)
    env.gain.linearRampToValueAtTime(gain, t0 + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)

    if (filterFreq) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(filterFreq, t0)
      osc.connect(filter)
      filter.connect(env)
    } else {
      osc.connect(env)
    }

    env.connect(this.sfxGain)
    osc.start(t0)
    osc.stop(t0 + duration + 0.03)
  }

  _playNoise({
    duration = 0.15,
    gain = 0.18,
    filterType = 'bandpass',
    freq = 1200,
    endFreq = null,
    q = 1.2,
    delay = 0,
  }) {
    const ctx = this._canPlay()
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return
    const t0 = ctx.currentTime + delay

    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer

    const filter = ctx.createBiquadFilter()
    filter.type = filterType
    filter.frequency.setValueAtTime(freq, t0)
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration)
    }
    filter.Q.value = q

    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)

    src.connect(filter)
    filter.connect(env)
    env.connect(this.sfxGain)
    src.start(t0)
    src.stop(t0 + duration + 0.03)
  }

  playSlash(comboStep = 0) {
    const pitchBoost = 1 + (comboStep % 3) * 0.14
    this._playNoise({
      duration: 0.14,
      gain: 0.24,
      filterType: 'bandpass',
      freq: 1900 * pitchBoost,
      endFreq: 520,
      q: 1.5,
    })
    this._playTone({
      type: 'triangle',
      freq: 520 * pitchBoost,
      endFreq: 170,
      duration: 0.14,
      gain: 0.2,
      attack: 0.005,
    })
  }

  playNova() {
    this._playTone({ type: 'sawtooth', freq: 140, endFreq: 42, duration: 0.42, gain: 0.26, filterFreq: 850 })
    this._playTone({ type: 'sine', freq: 440, endFreq: 880, duration: 0.28, gain: 0.16, delay: 0.03 })
    this._playNoise({ duration: 0.36, gain: 0.24, filterType: 'lowpass', freq: 1800, endFreq: 180 })
  }

  playShield() {
    this._playTone({ type: 'sine', freq: 330, endFreq: 660, duration: 0.28, gain: 0.2 })
    this._playTone({ type: 'triangle', freq: 495, endFreq: 740, duration: 0.32, gain: 0.14, delay: 0.05 })
  }

  playHeal() {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, idx) => {
      this._playTone({ type: 'sine', freq: f, duration: 0.28, gain: 0.13, delay: idx * 0.055 })
    })
  }

  playSummon() {
    this._playTone({ type: 'triangle', freq: 293.66, endFreq: 587.33, duration: 0.26, gain: 0.18 })
    this._playTone({ type: 'sine', freq: 880, endFreq: 1174.66, duration: 0.3, gain: 0.14, delay: 0.08 })
    this._playTone({ type: 'sine', freq: 1318.5, duration: 0.26, gain: 0.1, delay: 0.15 })
  }

  playDash() {
    this._playNoise({ duration: 0.16, gain: 0.2, filterType: 'highpass', freq: 900, endFreq: 2600 })
    this._playTone({ type: 'sine', freq: 360, endFreq: 760, duration: 0.13, gain: 0.14 })
  }

  playPerfectDodge() {
    // Dramatic time-dilation pitch bend + crystalline bell chime
    this._playTone({ type: 'sawtooth', freq: 620, endFreq: 150, duration: 0.32, gain: 0.18, filterFreq: 1200 })
    this._playTone({ type: 'sine', freq: 1046.5, endFreq: 1046.5, duration: 0.48, gain: 0.22, delay: 0.04 })
    this._playTone({ type: 'sine', freq: 1567.98, duration: 0.44, gain: 0.16, delay: 0.09 })
    this._playTone({ type: 'triangle', freq: 2093.0, duration: 0.4, gain: 0.1, delay: 0.13 })
  }

  playUltimate() {
    // Orbital charge + cascading starlight chord
    this._playTone({ type: 'sawtooth', freq: 110, endFreq: 440, duration: 0.36, gain: 0.22, filterFreq: 1600 })
    this._playNoise({ duration: 0.45, gain: 0.22, filterType: 'bandpass', freq: 650, endFreq: 2400, delay: 0.05 })
    const chord = [440, 554.37, 659.25, 880, 1108.73, 1318.51]
    chord.forEach((f, idx) => {
      this._playTone({
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        freq: f,
        duration: 0.55,
        gain: 0.14,
        delay: 0.14 + idx * 0.05,
      })
    })
  }

  playHit(isCrit = false) {
    if (isCrit) {
      this._playTone({ type: 'triangle', freq: 720, endFreq: 240, duration: 0.14, gain: 0.22 })
      this._playTone({ type: 'sine', freq: 1240, duration: 0.12, gain: 0.15, delay: 0.02 })
      this._playNoise({ duration: 0.09, gain: 0.18, filterType: 'bandpass', freq: 2200 })
    } else {
      this._playTone({ type: 'triangle', freq: 260, endFreq: 110, duration: 0.09, gain: 0.15 })
      this._playNoise({ duration: 0.06, gain: 0.1, filterType: 'bandpass', freq: 1400 })
    }
  }

  playPlayerHit(absorbedByShield = false) {
    if (absorbedByShield) {
      this._playTone({ type: 'sine', freq: 780, endFreq: 420, duration: 0.15, gain: 0.18 })
      this._playTone({ type: 'triangle', freq: 1120, endFreq: 680, duration: 0.12, gain: 0.1 })
    } else {
      this._playTone({ type: 'sawtooth', freq: 165, endFreq: 68, duration: 0.18, gain: 0.22, filterFreq: 700 })
      this._playNoise({ duration: 0.12, gain: 0.18, filterType: 'lowpass', freq: 900 })
    }
  }

  playTelegraph() {
    this._playTone({ type: 'sine', freq: 660, endFreq: 880, duration: 0.14, gain: 0.12 })
  }

  playBossRoar() {
    this._playTone({ type: 'sawtooth', freq: 130, endFreq: 42, duration: 0.72, gain: 0.28, filterFreq: 520 })
    this._playTone({ type: 'square', freq: 98, endFreq: 38, duration: 0.68, gain: 0.16, filterFreq: 380, delay: 0.04 })
    this._playNoise({ duration: 0.65, gain: 0.24, filterType: 'lowpass', freq: 700, endFreq: 160 })
  }

  playLoot(rarity = 'rare') {
    if (rarity === 'mythic') {
      ;[587.33, 739.99, 880, 1174.66, 1479.98, 1760].forEach((f, idx) => {
        this._playTone({ type: idx % 2 === 0 ? 'triangle' : 'sine', freq: f, duration: 0.48, gain: 0.17, delay: idx * 0.055 })
      })
      this._playNoise({ duration: 0.25, gain: 0.1, filterType: 'highpass', freq: 2400, delay: 0.08 })
    } else if (rarity === 'legendary') {
      ;[659.25, 880, 1108.73, 1318.51, 1760].forEach((f, idx) => {
        this._playTone({ type: 'sine', freq: f, duration: 0.36, gain: 0.16, delay: idx * 0.055 })
      })
    } else if (rarity === 'epic') {
      ;[587.33, 783.99, 1174.66].forEach((f, idx) => {
        this._playTone({ type: 'triangle', freq: f, duration: 0.26, gain: 0.14, delay: idx * 0.05 })
      })
    } else {
      this._playTone({ type: 'sine', freq: 680, duration: 0.18, gain: 0.12 })
      this._playTone({ type: 'sine', freq: 920, duration: 0.2, gain: 0.12, delay: 0.05 })
    }
  }

  playLightning() {
    this._playNoise({
      duration: 0.18,
      gain: 0.22,
      filterType: 'bandpass',
      freq: 2800,
      endFreq: 760,
      q: 2.0,
    })
    this._playTone({
      type: 'sawtooth',
      freq: 1480,
      endFreq: 260,
      duration: 0.15,
      gain: 0.16,
      attack: 0.004,
      filterFreq: 3200,
    })
    this._playTone({
      type: 'sine',
      freq: 2100,
      endFreq: 880,
      duration: 0.12,
      gain: 0.11,
      delay: 0.025,
    })
  }

  playChest() {
    this._playNoise({
      duration: 0.1,
      gain: 0.14,
      filterType: 'highpass',
      freq: 1800,
      endFreq: 3600,
    })
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
    notes.forEach((f, idx) => {
      this._playTone({
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        freq: f,
        duration: 0.38,
        gain: 0.15,
        delay: 0.04 + idx * 0.05,
      })
    })
  }

  playBlessing() {
    const notes = [440, 587.33, 880, 1174.66, 1760]
    notes.forEach((f, idx) => {
      this._playTone({
        type: 'sine',
        freq: f,
        duration: 0.45,
        gain: 0.14,
        attack: 0.02,
        delay: idx * 0.06,
      })
    })
  }

  playLevelUp() {
    ;[440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) => {
      this._playTone({ type: 'triangle', freq: f, duration: 0.34, gain: 0.16, delay: idx * 0.065 })
    })
  }

  playEquip() {
    this._playTone({ type: 'triangle', freq: 420, endFreq: 680, duration: 0.11, gain: 0.14 })
    this._playTone({ type: 'sine', freq: 840, duration: 0.14, gain: 0.11, delay: 0.05 })
  }

  playUiClick() {
    this._playTone({ type: 'sine', freq: 760, endFreq: 540, duration: 0.055, gain: 0.09 })
  }

  playCoin() {
    this._playTone({ type: 'sine', freq: 1318.51, endFreq: 1396.91, duration: 0.09, gain: 0.14, attack: 0.004 })
    this._playTone({ type: 'triangle', freq: 1760.0, duration: 0.16, gain: 0.13, attack: 0.005, delay: 0.045 })
    this._playTone({ type: 'sine', freq: 2637.02, duration: 0.14, gain: 0.08, attack: 0.005, delay: 0.08 })
  }

  playForge(success = true) {
    // Metallic anvil strike
    this._playNoise({
      duration: 0.14,
      gain: 0.24,
      filterType: 'bandpass',
      freq: 2400,
      endFreq: 950,
      q: 2.2,
    })
    this._playTone({
      type: 'triangle',
      freq: 920,
      endFreq: 480,
      duration: 0.18,
      gain: 0.2,
      attack: 0.004,
    })

    if (success) {
      ;[587.33, 880.0, 1174.66, 1760.0].forEach((f, idx) => {
        this._playTone({
          type: idx % 2 === 0 ? 'triangle' : 'sine',
          freq: f,
          duration: 0.34,
          gain: 0.14,
          delay: 0.08 + idx * 0.055,
        })
      })
    } else {
      this._playTone({
        type: 'sawtooth',
        freq: 220,
        endFreq: 110,
        duration: 0.28,
        gain: 0.16,
        delay: 0.07,
        filterFreq: 680,
      })
      this._playTone({
        type: 'triangle',
        freq: 175,
        endFreq: 98,
        duration: 0.3,
        gain: 0.14,
        delay: 0.14,
      })
    }
  }
}

export const soundEngine = new SoundEngine()
