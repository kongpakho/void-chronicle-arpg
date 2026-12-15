// Standard Gamepad API bridge for VOID CHRONICLE ARPG.
// Supports Xbox / DualSense / Switch Pro standard mappings:
//   Left Stick / D-Pad : Smooth 360-degree movement
//   A (0)              : Dash / Perfect Dodge
//   X (2), Y (3), B (1), LB (4), RB (5) : Skills 1..5 (supports hold-to-charge!)
//   RT (7)             : Ultimate
//   LT (6)             : Cycle Target
//   L3 (10) / R3 (11)  : Hold to strike / Guard
//   Back/Select (8)    : Toggle Auto-Battle

const SKILL_BUTTONS = [
  { btn: 2, slot: '1' }, // X
  { btn: 3, slot: '2' }, // Y
  { btn: 1, slot: '3' }, // B
  { btn: 4, slot: '4' }, // LB
  { btn: 5, slot: '5' }, // RB
]

const STICK_DEADZONE = 0.22

export class GamepadBridge {
  constructor() {
    this._prevButtons = new Map()
    this._hadStickInput = false
    this.connectedName = null
  }

  _pressed(gp, index) {
    const b = gp.buttons?.[index]
    if (!b) return false
    return Boolean(b.pressed || b.value > 0.5)
  }

  poll(engine, { paused = false } = {}) {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return false
    let pads
    try {
      pads = navigator.getGamepads()
    } catch {
      return false
    }
    const gp = pads ? Array.from(pads).find((p) => p && p.connected) : null
    if (engine.duel) engine.duel.padHeld = Boolean(gp && !paused && this._pressed(gp, 10))
    if (!gp) {
      if (this._hadStickInput) {
        engine.setMoveVector(0, 0)
        this._hadStickInput = false
      }
      this.connectedName = null
      return false
    }

    this.connectedName = gp.id || 'Gamepad'
    if (paused) {
      if (this._hadStickInput) {
        engine.setMoveVector(0, 0)
        this._hadStickInput = false
      }
      return true
    }

    // 1) Left stick + D-pad movement
    let ax = Number(gp.axes?.[0] || 0)
    let ay = Number(gp.axes?.[1] || 0)
    if (Math.hypot(ax, ay) < STICK_DEADZONE) {
      ax = 0
      ay = 0
    }
    const dLeft = this._pressed(gp, 14) ? -1 : 0
    const dRight = this._pressed(gp, 15) ? 1 : 0
    const dUp = this._pressed(gp, 12) ? -1 : 0
    const dDown = this._pressed(gp, 13) ? 1 : 0
    const dx = dLeft + dRight !== 0 ? dLeft + dRight : ax
    const dy = dUp + dDown !== 0 ? dUp + dDown : ay

    if (dx !== 0 || dy !== 0) {
      engine.setMoveVector(dx, dy)
      this._hadStickInput = true
    } else if (this._hadStickInput) {
      engine.setMoveVector(0, 0)
      this._hadStickInput = false
    }

    const edgeDown = (idx) => {
      const now = this._pressed(gp, idx)
      const prev = Boolean(this._prevButtons.get(idx))
      return now && !prev
    }
    const edgeUp = (idx) => {
      const now = this._pressed(gp, idx)
      const prev = Boolean(this._prevButtons.get(idx))
      return !now && prev
    }

    // 2) Skills 1..5 (press & release to support charge skills)
    for (const { btn, slot } of SKILL_BUTTONS) {
      if (edgeDown(btn)) engine.beginSkillInput(slot)
      else if (edgeUp(btn)) engine.releaseSkillInput(slot)
    }

    // 3) Dash, Ult, Target, Auto
    if (edgeDown(11)) engine.guard?.()
    if (edgeDown(0)) engine.dash()
    if (edgeDown(7)) engine.castUltimate()
    if (edgeDown(6)) engine.cycleTarget()
    if (edgeDown(8)) engine.toggleAuto()

    // Save button snapshot
    const len = Math.min(18, gp.buttons?.length || 0)
    for (let i = 0; i < len; i++) {
      this._prevButtons.set(i, this._pressed(gp, i))
    }
    return true
  }
}

export const gamepadBridge = new GamepadBridge()
