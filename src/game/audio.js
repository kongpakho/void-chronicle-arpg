/**
 * Multi-layered procedural Web Audio API sound & adaptive music engine.
 * Features stereo algorithmic reverb, master dynamics compressor, polyphony
 * throttling, volume sliders, elemental reaction SFX, and per-zone adaptive BGM.
 * Safely guarded for headless / Node environments without window or AudioContext.
 */

const BGM_THEMES = {
  hub: {
    drone: [55.0, 82.41], // A1 + E2 warm sanctuary fifth
    scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25],
    stepMs: 740,
    filterHz: 340,
    arpWave: 'sine',
    pulseKick: false,
  },
  'obsidian-rift': {
    drone: [58.27, 87.31], // Bb1 + F2 mysterious Dorian
    scale: [233.08, 261.63, 293.66, 349.23, 392.0, 466.16, 523.25, 587.33],
    stepMs: 560,
    filterHz: 410,
    arpWave: 'triangle',
    pulseKick: true,
  },
  'azure-fault': {
    drone: [61.74, 92.5], // B1 + F#2 crystalline expanse
    scale: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
    stepMs: 520,
    filterHz: 480,
    arpWave: 'sine',
    pulseKick: true,
  },
  'crimson-abyss': {
    drone: [49.0, 73.42], // G1 + D2 dark Phrygian tension
    scale: [196.0, 207.65, 246.94, 261.63, 293.66, 311.13, 392.0, 415.3],
    stepMs: 470,
    filterHz: 460,
    arpWave: 'sawtooth',
    pulseKick: true,
  },
  'emerald-ruins': {
    drone: [51.91, 77.78], // Ab1 + Eb2 ancient sci-fi flagship
    scale: [207.65, 246.94, 277.18, 311.13, 369.99, 415.3, 493.88, 554.37],
    stepMs: 490,
    filterHz: 500,
    arpWave: 'triangle',
    pulseKick: true,
  },
}

const BOSS_ARP_NOTES = [196.0, 233.08, 261.63, 293.66, 311.13, 392.0, 466.16, 523.25]

class SoundEngine {
  constructor() {
    this.ctx = null
    this.compressor = null
    this.masterGain = null
    this.sfxGain = null
    this.bgmGain = null
    this.reverbSend = null
    this.reverbNode = null
    this.noiseBuffer = null

    this.sfxEnabled = true
    this.bgmEnabled = false
    this.masterVolume = 0.85
    this.sfxVolume = 0.8
    this.bgmVolume = 0.45
    this.bossIntensity = false
    this.themeId = 'hub'

    this._bgmNodes = null
    this._bgmTimer = null
    this._bgmStopTimeout = null
    this._arpStep = 0
    this._lastPlayed = Object.create(null)
  }

  _getAudioContextCtor() {
    if (typeof window === 'undefined') return null
    return window.AudioContext || window.webkitAudioContext || null
  }

  _createReverbImpulse(ctx, duration = 1.35, decay = 2.6) {
    const rate = ctx.sampleRate
    const len = Math.floor(rate * duration)
    const buf = ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch)
      for (let i = 0; i < len; i += 1) {
        const env = Math.pow(1 - i / len, decay)
        data[i] = (Math.random() * 2 - 1) * env
      }
    }
    return buf
  }

  _ensureCtx() {
    if (this.ctx) return this.ctx
    const AudioCtx = this._getAudioContextCtor()
    if (!AudioCtx) return null

    try {
      const ctx = new AudioCtx()
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -14
      compressor.knee.value = 18
      compressor.ratio.value = 4.5
      compressor.attack.value = 0.004
      compressor.release.value = 0.14

      const master = ctx.createGain()
      const sfx = ctx.createGain()
      const bgm = ctx.createGain()

      master.gain.value = this.masterVolume
      sfx.gain.value = this.sfxEnabled ? this.sfxVolume : 0
      bgm.gain.value = 0

      // Stereo algorithmic space reverb send for cinematic depth
      const reverb = ctx.createConvolver()
      reverb.buffer = this._createReverbImpulse(ctx)
      const reverbGain = ctx.createGain()
      reverbGain.gain.value = 0.22
      reverb.connect(reverbGain)
      reverbGain.connect(compressor)

      sfx.connect(compressor)
      sfx.connect(reverb)
      bgm.connect(compressor)
      bgm.connect(reverb)

      compressor.connect(master)
      master.connect(ctx.destination)

      this.ctx = ctx
      this.compressor = compressor
      this.masterGain = master
      this.sfxGain = sfx
      this.bgmGain = bgm
      this.reverbNode = reverb
      this.reverbSend = reverbGain
      this.noiseBuffer = this._createNoiseBuffer(ctx)
      return ctx
    } catch {
      return null
    }
  }

  _createNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 1.4)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1
    }
    return buffer
  }

  _throttle(key, minMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const prev = this._lastPlayed[key] || 0
    if (now - prev < minMs) return false
    this._lastPlayed[key] = now
    return true
  }

  _jitter(scale = 0.04) {
    return 1 + (Math.random() * 2 - 1) * scale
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

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol) || 0))
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.03)
    }
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0))
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime
      this.sfxGain.gain.cancelScheduledValues(now)
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.03)
    }
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(vol) || 0))
    if (this.ctx && this.bgmGain && this.bgmEnabled) {
      const now = this.ctx.currentTime
      this.bgmGain.gain.cancelScheduledValues(now)
      this.bgmGain.gain.setTargetAtTime(0.32 * this.bgmVolume, now, 0.06)
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled)
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime
      this.sfxGain.gain.cancelScheduledValues(now)
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.04)
    }
  }

  setBgmEnabled(enabled) {
    const next = Boolean(enabled)
    if (next === this.bgmEnabled && (!next || this._bgmTimer)) return
    this.bgmEnabled = next

    if (!this.ctx) return
    if (next) {
      this._startBgm()
    } else {
      this._stopBgm()
    }
  }

  setTheme(themeId = 'hub') {
    const next = BGM_THEMES[themeId] ? themeId : 'hub'
    if (this.themeId === next) return
    this.themeId = next
    const cfg = BGM_THEMES[next]
    if (this.ctx && this._bgmNodes) {
      const now = this.ctx.currentTime
      const { osc1, osc2, padFilter } = this._bgmNodes
      osc1?.frequency?.setTargetAtTime(cfg.drone[0], now, 0.45)
      osc2?.frequency?.setTargetAtTime(cfg.drone[1], now, 0.45)
      if (padFilter) {
        padFilter.frequency.setTargetAtTime(this.bossIntensity ? Math.max(540, cfg.filterHz + 160) : cfg.filterHz, now, 0.45)
      }
    }
    if (this.bgmEnabled && this._bgmTimer) {
      clearInterval(this._bgmTimer)
      this._bgmTimer = setInterval(() => {
        if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return
        this._triggerBgmPulse()
      }, this.bossIntensity ? Math.round(cfg.stepMs * 0.78) : cfg.stepMs)
    }
  }

  setBossIntensity(isBoss) {
    const next = Boolean(isBoss)
    if (this.bossIntensity === next) return
    this.bossIntensity = next

    const cfg = BGM_THEMES[this.themeId] || BGM_THEMES.hub
    if (this.ctx && this._bgmNodes) {
      const now = this.ctx.currentTime
      const { padFilter, droneGain } = this._bgmNodes
      if (padFilter) {
        padFilter.frequency.setTargetAtTime(next ? Math.max(560, cfg.filterHz + 180) : cfg.filterHz, now, 0.4)
      }
      if (droneGain) {
        droneGain.gain.setTargetAtTime(next ? 0.34 : 0.22, now, 0.35)
      }
    }
    if (this.bgmEnabled && this._bgmTimer) {
      clearInterval(this._bgmTimer)
      this._bgmTimer = setInterval(() => {
        if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return
        this._triggerBgmPulse()
      }, next ? Math.round(cfg.stepMs * 0.76) : cfg.stepMs)
    }
  }

  _startBgm() {
    const ctx = this._ensureCtx()
    if (!ctx || !this.bgmGain) return

    if (this._bgmStopTimeout) {
      clearTimeout(this._bgmStopTimeout)
      this._bgmStopTimeout = null
    }

    const cfg = BGM_THEMES[this.themeId] || BGM_THEMES.hub
    const now = ctx.currentTime
    this.bgmGain.gain.cancelScheduledValues(now)
    this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now)
    this.bgmGain.gain.linearRampToValueAtTime(0.32 * this.bgmVolume, now + 0.8)

    if (!this._bgmNodes) {
      const padFilter = ctx.createBiquadFilter()
      padFilter.type = 'lowpass'
      padFilter.frequency.value = this.bossIntensity ? Math.max(560, cfg.filterHz + 180) : cfg.filterHz
      padFilter.Q.value = 1.9

      const droneGain = ctx.createGain()
      droneGain.gain.value = this.bossIntensity ? 0.34 : 0.22

      const osc1 = ctx.createOscillator()
      osc1.type = 'sawtooth'
      osc1.frequency.value = cfg.drone[0]

      const osc2 = ctx.createOscillator()
      osc2.type = 'triangle'
      osc2.frequency.value = cfg.drone[1]

      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 0.16
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 95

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
      }, this.bossIntensity ? Math.round(cfg.stepMs * 0.76) : cfg.stepMs)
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
    this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now)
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
    const cfg = BGM_THEMES[this.themeId] || BGM_THEMES.hub
    const scale = this.bossIntensity ? BOSS_ARP_NOTES : cfg.scale
    const pattern = [0, 2, 4, 3, 5, 4, 2, 6]
    const idx = pattern[this._arpStep % pattern.length]
    const note = scale[idx % scale.length]
    this._arpStep += 1

    // Crystalline melodic arpeggio voice
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = this.bossIntensity ? 'sawtooth' : cfg.arpWave
    osc.frequency.setValueAtTime(note, now)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(this.bossIntensity ? 1650 : 1120, now)
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.5)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(this.bossIntensity ? 0.11 : 0.085, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.54)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.bgmGain)

    osc.start(now)
    osc.stop(now + 0.58)

    // Harmonic fifth chime every 4 beats
    if (this._arpStep % 4 === 1) {
      const shimmer = ctx.createOscillator()
      const sGain = ctx.createGain()
      shimmer.type = 'sine'
      shimmer.frequency.setValueAtTime(note * 1.5, now)
      sGain.gain.setValueAtTime(0.0001, now)
      sGain.gain.linearRampToValueAtTime(0.045, now + 0.04)
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72)
      shimmer.connect(sGain)
      sGain.connect(this.bgmGain)
      shimmer.start(now)
      shimmer.stop(now + 0.75)
    }

    // Sub-bass kick pulse in combat / boss themes
    if (this.bossIntensity || (cfg.pulseKick && this._arpStep % 2 === 0)) {
      const sub = ctx.createOscillator()
      const subGain = ctx.createGain()
      sub.type = 'sine'
      const root = this.bossIntensity ? cfg.drone[0] * 1.12 : cfg.drone[0]
      sub.frequency.setValueAtTime(root * 2.1, now)
      sub.frequency.exponentialRampToValueAtTime(Math.max(32, root * 0.78), now + 0.24)

      subGain.gain.setValueAtTime(0.0001, now)
      subGain.gain.linearRampToValueAtTime(this.bossIntensity ? 0.24 : 0.13, now + 0.012)
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3)

      sub.connect(subGain)
      subGain.connect(this.bgmGain)
      sub.start(now)
      sub.stop(now + 0.34)
    }
  }

  _canPlay() {
    if (!this.sfxEnabled || this.sfxVolume <= 0 || this.masterVolume <= 0) return null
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
    attack = 0.008,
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
    env.gain.linearRampToValueAtTime(gain, t0 + 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)

    src.connect(filter)
    filter.connect(env)
    env.connect(this.sfxGain)
    src.start(t0)
    src.stop(t0 + duration + 0.03)
  }

  playSlash(comboStep = 0) {
    if (!this._throttle('slash', 45)) return
    const pitchBoost = (1 + (comboStep % 3) * 0.12) * this._jitter(0.04)
    // Blade air-slice whoosh + metallic ring + low punch
    this._playNoise({
      duration: 0.13,
      gain: 0.24,
      filterType: 'bandpass',
      freq: 2200 * pitchBoost,
      endFreq: 480,
      q: 1.8,
    })
    this._playTone({
      type: 'triangle',
      freq: 560 * pitchBoost,
      endFreq: 145,
      duration: 0.13,
      gain: 0.2,
      attack: 0.004,
    })
    this._playTone({
      type: 'sine',
      freq: 1480 * pitchBoost,
      endFreq: 920 * pitchBoost,
      duration: 0.08,
      gain: 0.07,
      attack: 0.003,
    })
  }

  playNova() {
    if (!this._throttle('nova', 70)) return
    this._playTone({ type: 'sine', freq: 115, endFreq: 36, duration: 0.44, gain: 0.3 })
    this._playTone({ type: 'sawtooth', freq: 165, endFreq: 48, duration: 0.38, gain: 0.2, filterFreq: 900 })
    this._playTone({ type: 'triangle', freq: 440, endFreq: 880, duration: 0.24, gain: 0.13, delay: 0.02 })
    this._playNoise({ duration: 0.36, gain: 0.24, filterType: 'lowpass', freq: 2000, endFreq: 160 })
  }

  playShield() {
    this._playTone({ type: 'sine', freq: 330, endFreq: 660, duration: 0.28, gain: 0.2 })
    this._playTone({ type: 'triangle', freq: 495, endFreq: 740, duration: 0.32, gain: 0.14, delay: 0.04 })
    this._playTone({ type: 'sine', freq: 990, endFreq: 1320, duration: 0.22, gain: 0.08, delay: 0.08 })
  }

  playHeal() {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, idx) => {
      this._playTone({ type: 'sine', freq: f, duration: 0.3, gain: 0.13, delay: idx * 0.05 })
    })
  }

  playSummon() {
    this._playTone({ type: 'triangle', freq: 293.66, endFreq: 587.33, duration: 0.26, gain: 0.18 })
    this._playTone({ type: 'sine', freq: 880, endFreq: 1174.66, duration: 0.3, gain: 0.14, delay: 0.07 })
    this._playTone({ type: 'sine', freq: 1318.5, duration: 0.28, gain: 0.1, delay: 0.14 })
  }

  playDash() {
    if (!this._throttle('dash', 60)) return
    this._playNoise({ duration: 0.15, gain: 0.21, filterType: 'highpass', freq: 950, endFreq: 2800 })
    this._playTone({ type: 'sine', freq: 340, endFreq: 820, duration: 0.13, gain: 0.15 })
  }

  playPerfectDodge() {
    // Dramatic time-dilation pitch drop + crystalline astral chime
    this._playTone({ type: 'sawtooth', freq: 640, endFreq: 130, duration: 0.34, gain: 0.18, filterFreq: 1300 })
    this._playTone({ type: 'sine', freq: 1046.5, endFreq: 1046.5, duration: 0.5, gain: 0.22, delay: 0.04 })
    this._playTone({ type: 'sine', freq: 1567.98, duration: 0.45, gain: 0.16, delay: 0.09 })
    this._playTone({ type: 'triangle', freq: 2093.0, duration: 0.42, gain: 0.1, delay: 0.13 })
  }

  playUltimate() {
    this._playTone({ type: 'sine', freq: 92, endFreq: 38, duration: 0.65, gain: 0.32 })
    this._playTone({ type: 'sawtooth', freq: 110, endFreq: 440, duration: 0.36, gain: 0.2, filterFreq: 1700 })
    this._playNoise({ duration: 0.48, gain: 0.24, filterType: 'bandpass', freq: 650, endFreq: 2600, delay: 0.05 })
    const chord = [440, 554.37, 659.25, 880, 1108.73, 1318.51]
    chord.forEach((f, idx) => {
      this._playTone({
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        freq: f,
        duration: 0.58,
        gain: 0.13,
        delay: 0.13 + idx * 0.048,
      })
    })
  }

  playReaction(reactionId = 'detonate') {
    if (!this._throttle(`react_${reactionId}`, 75)) return
    if (reactionId === 'shatter') {
      // Crystalline ice shatter + deep impact
      this._playTone({ type: 'sine', freq: 130, endFreq: 45, duration: 0.26, gain: 0.26 })
      ;[1480, 1975, 2637, 3136].forEach((f, i) => {
        this._playTone({ type: 'triangle', freq: f * this._jitter(0.03), endFreq: f * 0.72, duration: 0.16, gain: 0.12, delay: i * 0.02 })
      })
      this._playNoise({ duration: 0.14, gain: 0.2, filterType: 'highpass', freq: 3000 })
    } else if (reactionId === 'overload') {
      // Electric snap + thunder boom
      this._playTone({ type: 'sine', freq: 120, endFreq: 42, duration: 0.32, gain: 0.28 })
      this._playTone({ type: 'sawtooth', freq: 1620, endFreq: 240, duration: 0.18, gain: 0.16, filterFreq: 3400 })
      this._playNoise({ duration: 0.22, gain: 0.22, filterType: 'bandpass', freq: 2400, endFreq: 600, q: 1.8 })
    } else if (reactionId === 'melt') {
      // Searing steam hiss + warm resonant chord
      this._playNoise({ duration: 0.28, gain: 0.22, filterType: 'bandpass', freq: 2600, endFreq: 900, q: 1.4 })
      this._playTone({ type: 'triangle', freq: 392, endFreq: 784, duration: 0.26, gain: 0.16 })
      this._playTone({ type: 'sine', freq: 150, endFreq: 55, duration: 0.28, gain: 0.22 })
    } else {
      // Detonate: heavy incendiary boom
      this._playTone({ type: 'sine', freq: 135, endFreq: 36, duration: 0.38, gain: 0.3 })
      this._playTone({ type: 'sawtooth', freq: 220, endFreq: 58, duration: 0.3, gain: 0.18, filterFreq: 820 })
      this._playNoise({ duration: 0.32, gain: 0.25, filterType: 'lowpass', freq: 1600, endFreq: 180 })
    }
  }

  playHit(isCrit = false) {
    if (!this._throttle(isCrit ? 'crit' : 'hit', isCrit ? 35 : 42)) return
    const j = this._jitter(0.06)
    if (isCrit) {
      this._playTone({ type: 'sine', freq: 135 * j, endFreq: 48, duration: 0.14, gain: 0.24, attack: 0.003 })
      this._playTone({ type: 'triangle', freq: 760 * j, endFreq: 260, duration: 0.13, gain: 0.2, attack: 0.003 })
      this._playTone({ type: 'sine', freq: 1380 * j, duration: 0.12, gain: 0.14, delay: 0.015 })
      this._playNoise({ duration: 0.08, gain: 0.17, filterType: 'bandpass', freq: 2400 * j })
    } else {
      this._playTone({ type: 'sine', freq: 115 * j, endFreq: 52, duration: 0.08, gain: 0.16, attack: 0.003 })
      this._playTone({ type: 'triangle', freq: 270 * j, endFreq: 115, duration: 0.085, gain: 0.13, attack: 0.004 })
      this._playNoise({ duration: 0.055, gain: 0.09, filterType: 'bandpass', freq: 1500 * j })
    }
  }

  playPlayerHit(absorbedByShield = false) {
    if (!this._throttle('playerHit', 55)) return
    if (absorbedByShield) {
      this._playTone({ type: 'sine', freq: 820, endFreq: 440, duration: 0.15, gain: 0.18 })
      this._playTone({ type: 'triangle', freq: 1180, endFreq: 700, duration: 0.12, gain: 0.1 })
    } else {
      this._playTone({ type: 'sine', freq: 120, endFreq: 42, duration: 0.2, gain: 0.26 })
      this._playTone({ type: 'sawtooth', freq: 170, endFreq: 64, duration: 0.18, gain: 0.18, filterFreq: 720 })
      this._playNoise({ duration: 0.12, gain: 0.18, filterType: 'lowpass', freq: 900 })
    }
  }

  playTelegraph() {
    if (!this._throttle('telegraph', 85)) return
    this._playTone({ type: 'sine', freq: 660, endFreq: 880, duration: 0.14, gain: 0.12 })
  }

  playBossRoar() {
    this._playTone({ type: 'sine', freq: 88, endFreq: 34, duration: 0.78, gain: 0.32 })
    this._playTone({ type: 'sawtooth', freq: 132, endFreq: 42, duration: 0.72, gain: 0.24, filterFreq: 560 })
    this._playTone({ type: 'square', freq: 98, endFreq: 38, duration: 0.68, gain: 0.14, filterFreq: 400, delay: 0.04 })
    this._playNoise({ duration: 0.65, gain: 0.24, filterType: 'lowpass', freq: 720, endFreq: 160 })
  }

  playLoot(rarity = 'rare') {
    if (rarity === 'mythic') {
      ;[587.33, 739.99, 880, 1174.66, 1479.98, 1760].forEach((f, idx) => {
        this._playTone({ type: idx % 2 === 0 ? 'triangle' : 'sine', freq: f, duration: 0.5, gain: 0.16, delay: idx * 0.055 })
      })
      this._playNoise({ duration: 0.25, gain: 0.1, filterType: 'highpass', freq: 2400, delay: 0.08 })
    } else if (rarity === 'legendary') {
      ;[659.25, 880, 1108.73, 1318.51, 1760].forEach((f, idx) => {
        this._playTone({ type: 'sine', freq: f, duration: 0.38, gain: 0.15, delay: idx * 0.055 })
      })
    } else if (rarity === 'epic') {
      ;[587.33, 783.99, 1174.66].forEach((f, idx) => {
        this._playTone({ type: 'triangle', freq: f, duration: 0.26, gain: 0.13, delay: idx * 0.05 })
      })
    } else {
      if (!this._throttle('lootRare', 55)) return
      this._playTone({ type: 'sine', freq: 680, duration: 0.16, gain: 0.11 })
      this._playTone({ type: 'sine', freq: 920, duration: 0.18, gain: 0.11, delay: 0.045 })
    }
  }

  playLightning() {
    if (!this._throttle('lightning', 50)) return
    const j = this._jitter(0.06)
    this._playNoise({
      duration: 0.17,
      gain: 0.21,
      filterType: 'bandpass',
      freq: 2800 * j,
      endFreq: 760,
      q: 2.0,
    })
    this._playTone({
      type: 'sawtooth',
      freq: 1480 * j,
      endFreq: 260,
      duration: 0.15,
      gain: 0.15,
      attack: 0.004,
      filterFreq: 3200,
    })
    this._playTone({
      type: 'sine',
      freq: 2100 * j,
      endFreq: 880,
      duration: 0.12,
      gain: 0.1,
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
        gain: 0.14,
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

  playBreak(isBoss = true) {
    if (!this._throttle('break', 120)) return
    this._playNoise({
      duration: isBoss ? 0.24 : 0.14,
      gain: isBoss ? 0.34 : 0.22,
      filterType: 'bandpass',
      freq: 2800,
      endFreq: 680,
      q: 1.4,
    })
    this._playTone({
      type: 'sine',
      freq: isBoss ? 140 : 180,
      endFreq: 42,
      duration: isBoss ? 0.36 : 0.22,
      gain: isBoss ? 0.34 : 0.22,
      attack: 0.004,
      reverb: 0.35,
    })
    const notes = isBoss ? [783.99, 1046.5, 1567.98] : [659.25, 987.77]
    notes.forEach((f, idx) => {
      this._playTone({
        type: 'triangle',
        freq: f,
        duration: isBoss ? 0.42 : 0.24,
        gain: isBoss ? 0.16 : 0.11,
        delay: 0.03 + idx * 0.04,
        reverb: 0.4,
      })
    })
  }

  playLevelUp() {
    ;[440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) => {
      this._playTone({ type: 'triangle', freq: f, duration: 0.34, gain: 0.15, delay: idx * 0.065 })
    })
  }

  playEquip() {
    this._playTone({ type: 'triangle', freq: 420, endFreq: 680, duration: 0.11, gain: 0.14 })
    this._playTone({ type: 'sine', freq: 840, duration: 0.14, gain: 0.11, delay: 0.05 })
  }

  playUiClick() {
    if (!this._throttle('ui', 30)) return
    this._playTone({ type: 'sine', freq: 760, endFreq: 540, duration: 0.05, gain: 0.085 })
  }

  playCoin() {
    if (!this._throttle('coin', 55)) return
    const j = this._jitter(0.03)
    this._playTone({ type: 'sine', freq: 1318.51 * j, endFreq: 1396.91 * j, duration: 0.09, gain: 0.13, attack: 0.004 })
    this._playTone({ type: 'triangle', freq: 1760.0 * j, duration: 0.15, gain: 0.12, attack: 0.005, delay: 0.04 })
    this._playTone({ type: 'sine', freq: 2637.02 * j, duration: 0.13, gain: 0.075, attack: 0.005, delay: 0.075 })
  }

  playForge(success = true) {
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
