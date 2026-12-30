// Thunder Plasma Dart (projectiles) — live preview: https://00gamedevs.com/en/effects/plasma-dart/
// package import: import createVFX from '00gamedevs-vfx/effects/plasma-dart';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add plasma-dart --dir ./src/vfx
// note: imports shared runtime from ../../runtime/plasmaDart.js (use the cli or website for a standalone single file)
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
// 雷霆電漿尖矢 / Thunder Plasma Dart — Three.js r187 / WebGL1 & WebGL2 (Zero-FBO Single-Pass).
// Add fx.group to the scene, call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) for zero first-cast shader compile hitch.
// 26 distinct layers mega-batched into 10 compact GPU materials (6-8 active draw calls/frame, zero offscreen FBOs, Uint16 indices, 100% WebGL1/GLSL ES 1.00 & WebGL2 safe).
// Deterministic 2.449-second 3-stage combat timeline at speed 1: railgun muzzle forge (0-0.38s), 100% linear constant-velocity flight (24 m/s, zero ease-in/ease-out, zero ground decals during flight), and snappy 1.65s sky thunderbolt + Lichtenberg ground rupture detonation.
// Full 3D game projectile API: fx.aim(origin, target, { groundY, impactSurface, impactNormal, curveArc, travelSpeed, chargeDuration, autoHit }), fx.setDirection(dir, speed, origin), fx.setProjectileState({ position, direction, tipAligned }), fx.launch(), fx.hit(worldPos, { surface, normal }), fx.stop() (high-voltage electric flicker-vanish with zero unwanted explosion), fx.recycle(opts), fx.getTipWorldPosition(), fx.getLightIntensity().
// Supports quality:'high'|'medium'|'low', forwardAxis:'+x'|'+z', flightMode:'linear'|'accelerate', skyBoltHeight (0 for indoor/ceiling-safe), impactSurface:'ground'|'normal'|'air', intensity, arcChaos, flickerRate, trailIntensity, impactScale, density, glowIntensity, and 5 electric palette colors.
// seek(seconds) scrubs deterministically; reset() replays; dispose() releases owned GPU resources. Procedural DataTextures only; zero camera shake or external assets.
import { PLASMA_DART, PLASMA_DART_DEFAULTS, PLASMA_DART_DURATION, PLASMA_DART_MAX_PARTICLES, PLASMA_DART_TIMING, PLASMA_DART_TIP_OFFSET, clearPlasmaDartSharedCache, createPlasmaDartEffect, derivePlasmaDartPalette, normalizePlasmaDartOptions, plasmaDartTip } from '../../runtime/plasmaDart.js';
export {PLASMA_DART,PLASMA_DART_TIP_OFFSET,PLASMA_DART_DEFAULTS,PLASMA_DART_TIMING,PLASMA_DART_DURATION,PLASMA_DART_MAX_PARTICLES,plasmaDartTip,derivePlasmaDartPalette,normalizePlasmaDartOptions,clearPlasmaDartSharedCache};
export const defaultOptions={"size":1,"speed":1,"travelSpeed":24,"chargeDuration":0.38,"impactDuration":1.65,"skyBoltHeight":8.5,"flightMode":"linear","forwardAxis":"+x","holdCharge":false,"intensity":1.12,"arcChaos":1.1,"flickerRate":1,"trailIntensity":1.05,"impactScale":1,"density":1,"glowIntensity":1,"colorCore":"#f7fdff","colorPrimary":"#2ae2ff","colorMid":"#5e2bff","colorDeep":"#0c042b","colorAccent":"#b64cff","impactSurface":"ground","quality":"high"};
export default function createVFX(options={}){return createPlasmaDartEffect({"id":"plasma-dart","seed":30307,"lifecycle":{"start":0.38,"end":1.65,"hitEnd":1.65}},{...defaultOptions,...options});}
