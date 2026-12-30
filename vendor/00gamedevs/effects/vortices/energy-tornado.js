// Energy Tornado (vortices) — live preview: https://00gamedevs.com/en/effects/energy-tornado/
// package import: import createVFX from '00gamedevs-vfx/effects/energy-tornado';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add energy-tornado --dir ./src/vfx
// note: imports shared runtime from ../../runtime/energyTornado.js (use the cli or website for a standalone single file)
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
// 能量龍捲 / Energy Tornado — Three.js r187 / WebGL1 & WebGL2 (Zero-FBO Single-Pass).
// Add fx.group at ground level (+Y up), call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) for zero first-cast shader compile hitch.
// 23 distinct Boss-scale cinema VFX layers mega-batched into 15-16 draw calls (~15.3k triangles, zero per-frame GPU buffer uploads, 100% GPU vertex-shader instanced particles across all 5 particle systems, shared ref-counted 128x128 seamless periodic FBM DataTexture & geometry pool, frustumCulled:true, <=6 vertex attributes, Uint16 indices, fog:false, toneMapped:false, 100% WebGL1 & WebGL2 compatible).
// Deterministic 3-act Boss timeline at default settings (6.5s): 0.50s helical texture-eruption startup (zero rubber bounce deformation), 5.00s controllable active sustain (or holdSustain:true + fx.release()/fx.stop()), and 1.00s rapid vortex dissipation.
// Full Boss combat & movement API: startupDuration, sustainDuration, dissolveDuration, holdSustain, funnelWidth (default 1.40, up to 3.50), swayAmount (default 1.50, up to 4.50), spinSpeed, hitRadius, pullRadius, hitHeight, damageStartDelay, hitInterval, moveSpeed, leanResponse, quality ('high'|'medium'|'low'|'auto'), detectRecommendedQuality(renderer), fx.setPosition(), fx.setTargetPosition(), fx.setVelocity(), fx.setSustainDuration(), fx.release()/fx.stop(), fx.hit(), fx.isDamageActive(), fx.getHitbox(), fx.containsPoint(), fx.getPullForce(), fx.getLightIntensity(), plus lifecycle callbacks (onPhaseChange, onDamageWindowStart, onHitTick, onDamageWindowEnd, onComplete).
// seek(seconds)/setTime(seconds) scrub deterministically; reset() replays; dispose() releases owned GPU materials and auto-frees shared buffers on last ref. Procedural DataTexture only; zero camera shake, Impact Frame, offscreen FBOs, or external assets.
import { ENERGY_TORNADO, ENERGY_TORNADO_DEFAULTS, ENERGY_TORNADO_DURATION, ENERGY_TORNADO_LAYERS, ENERGY_TORNADO_MAX_PARTICLES, createEnergyTornadoEffect, detectRecommendedQuality, normalizeEnergyTornadoOptions } from '../../runtime/energyTornado.js';
export {ENERGY_TORNADO,ENERGY_TORNADO_DURATION,ENERGY_TORNADO_MAX_PARTICLES,ENERGY_TORNADO_DEFAULTS,ENERGY_TORNADO_LAYERS,detectRecommendedQuality,normalizeEnergyTornadoOptions};
export const defaultOptions={"size":1,"speed":1,"startupDuration":0.5,"sustainDuration":5,"dissolveDuration":1,"holdSustain":false,"funnelWidth":1.4,"spinSpeed":1,"swayAmount":1.5,"intensity":1.18,"inkContrast":1.28,"glowIntensity":1,"density":1,"hitRadius":2.85,"pullRadius":4.75,"hitHeight":6.75,"damageStartDelay":0.22,"damageEndOffset":0.18,"hitInterval":0.5,"moveSpeed":0,"leanResponse":1,"colorCore":"#f4feff","colorPrimary":"#24ddff","colorMid":"#1258ff","colorInk":"#060c20","colorAccent":"#7c68ff","quality":"high","frustumCulled":true,"seed":48271};
export default function createVFX(options={}){return createEnergyTornadoEffect({"id":"energy-tornado","seed":48271,"lifecycle":{"start":0.5,"end":1}},{...defaultOptions,...options});}
