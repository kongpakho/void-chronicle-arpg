// Energy Shield (shields) — live preview: https://00gamedevs.com/en/effects/energy-shield/
// package import: import createVFX from '00gamedevs-vfx/effects/energy-shield';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add energy-shield --dir ./src/vfx
// note: imports shared runtime from ../../runtime/energyShield.js (use the cli or website for a standalone single file)
/*!
00GameDevs exported assets — original code only
This license applies only to original code delivered by the VFX, Shader and Object copy/download functions. Website UI code, branding, avatars and promotional images are not licensed by this notice. Third-party code retains its own copyright and license.

The MIT License

Copyright (c) 2026 00GameDevs (@00vchannel)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

Third-party dependency: Three.js (including its addons).
Keep the notices supplied with each dependency when distributing your game.
The notice below does not replace any additional notices in imported modules.

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
// 能量護盾 / Energy Shield — Three.js r187 / WebGL1 & WebGL2 (Zero-FBO Single-Pass).
// Add fx.group to the scene, call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) for zero first-cast shader compile hitch.
// Exact welded Goldberg GP(4,0) geodesic dual (162 planar hex/pentagon cells, zero IcosahedronGeometry cracks, verified outward winding) with back-then-front hollow shell layering.
// 22 logical layers / 21 distinct layer types mega-batched into 14 compact GPU materials (8 sustain draw calls / 4,856 tris, 14 peak shatter draw calls / 10,170 tris, ref-counted shared GPU geometry cache, Uint16 indices, 100% WebGL1/GLSL ES 1.00 & WebGL2 compatible).
// Deterministic 3-act combat timeline at default settings (6.5s): 0.50s bottom-to-top hex assembly, 5.00s controllable active sustain with gentle magnetic-levitation drift and zero electric clutter, and 1.00s ending-only relentless strobing forked lightning & rapid outward shatter.
// Full 3D game shield API: fx.triggerHit(worldPosOrDir, strength) / fx.hit(...), fx.shatter(impactPointOrDir), fx.release() / fx.stop(), fx.setHealthRatio(0..1), fx.recycle(opts), fx.getHitboxInfo(out), fx.containsPoint(worldPoint), fx.isInShatterRange(worldPoint), fx.getLightIntensity(), plus lifecycle callbacks (onDeployStart, onShieldActive, onDeployComplete, onHit, onShatterStart, onShatterDamage, onReleaseStart, onComplete).
// Set centerY:0 when attaching directly to a character torso; default centerY:2.45 floats cleanly above ground y=0 with ground caustic flush at y=0.015.
// Supports size, speed, radius, sustainDuration, infiniteSustain, intensity, glowIntensity, lightningIntensity, lightningFlickerRate, tileDriftAmp, tileDriftSpeed, rimBlend, shatterForce, integrity, density, quality ('high'|'medium'|'low'), and 5 palette colors.
// seek(seconds) scrubs deterministically; reset() replays; dispose() releases owned GPU resources and auto-frees shared buffers on last ref. Procedural GLSL only; zero camera shake, Impact Frame, offscreen FBOs, or external assets.
import { ENERGY_SHIELD, ENERGY_SHIELD_DEFAULTS, ENERGY_SHIELD_LAYER_ORDER, ENERGY_SHIELD_MAX_PARTICLES, createEnergyShieldEffect, disposeSharedEnergyShieldResources, normalizeEnergyShieldOptions } from '../../runtime/energyShield.js';
export {ENERGY_SHIELD,ENERGY_SHIELD_DEFAULTS,ENERGY_SHIELD_LAYER_ORDER,ENERGY_SHIELD_MAX_PARTICLES,normalizeEnergyShieldOptions,disposeSharedEnergyShieldResources};
export const defaultOptions={"size":1,"radius":2.2,"centerY":2.45,"shatterRangeMult":1.75,"startDuration":0.5,"sustainDuration":5,"shatterDuration":1,"deployActiveRatio":0.72,"shatterDamageDelay":0.06,"infiniteSustain":false,"speed":1,"intensity":1.12,"glowIntensity":1,"lightningIntensity":1.15,"lightningFlickerRate":1,"tileDriftAmp":1,"tileDriftSpeed":1,"rimBlend":1,"shatterForce":1,"integrity":1,"density":1,"showGroundCaustic":true,"groundYOffset":null,"frustumCulled":true,"colorCore":"#fff2e8","colorPrimary":"#2478ff","colorGrid":"#68eeff","colorMid":"#9a5eff","colorRim":"#ff8db4","quality":"high","seed":40821};
export default function createVFX(options={}){return createEnergyShieldEffect({"id":"energy-shield","seed":40821,"lifecycle":{"start":0.5,"end":1}},{...defaultOptions,...options});}
