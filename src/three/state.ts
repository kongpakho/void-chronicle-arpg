// Shared axes are (x, y) on the simulation floor and (x, height, y) in Three.
export interface Point {x: number; y: number}
export interface Actor extends Point {
  id: string; vx: number; vy: number; hp: number; maxHp: number; stridePhase: number; animState: string
  hitFlash: number; hurtTimer: number; shield: number; aimAngle: number; actionTimer: number; actionDuration: number
  action: string; comboStep: number; dashTimer: number; chargeRatio: number; chargeColor: string; whirlTimer: number
  isDead: boolean; alive: boolean; kind: string; bossId: string; color: string; radius: number; phase: number
  markTimer: number; stagger: number; maxStagger: number; frozenTimer: number; guardActive: boolean
  affixLabel: string; affixColor: string; attackAnim: number; attackDuration: number; windupTimer: number
  windupDuration: number; stunTimer: number; brokenTimer: number; wardShield: number; name: string
}
export interface Effect extends Point {
  color: string; radius: number; life: number; maxLife: number; elapsed: number; duration: number
  size: number; type: string; angle: number; x2: number; y2: number; shape: string; innerRadius: number
  arc: number; width: number; text: string; cat: string; isCrit: boolean; kind: string; friendly: boolean
  vx: number; vy: number; trail: Point[]; risk: boolean; rarity: string
}
export interface Simulation {
  equipment: Record<string, {rarity: string}>
  hero: Actor; mobs: Actor[]; targetId: string; zoneThemeIndex: number; scene: string; stageModeId: string
  _cameraZoomPulse: number; wave: number; waveState: string; duel: {guard: number; riposte: number}; moveMarker: Point | null
  projectiles: Effect[]; hazards: Effect[]; telegraphs: Effect[]; vfx: Effect[]; particles: Effect[]
  chests: Effect[]; shrines: Effect[]; lootDrops: Effect[]; allies: Effect[]; floatingTexts: Effect[]
  orbitBlades: Effect[]; decoys: Effect[]; sentinels: Effect[]; zones: Effect[]; routeChoices: Effect[]
  afterimages: Effect[]; cooldowns: {dash: number}; screenShake: number; settings: Record<string, unknown>
  _autoActive(): boolean; _isHeroInsideTelegraph(): boolean
  nearbyStation(): {id: string} | null
  update(dt: number): void
  setPointerWorld(x: number, y: number): void
  handleArenaClick(x: number, y: number): string | boolean
  hitTestArena(x: number, y: number): string | null
}
