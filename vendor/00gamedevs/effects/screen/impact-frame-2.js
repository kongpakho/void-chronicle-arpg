// Impact Frame 2 (screen) — live preview: https://00gamedevs.com/en/effects/impact-frame-2/
// package import: import createVFX from '00gamedevs-vfx/effects/impact-frame-2';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add impact-frame-2 --dir ./src/vfx
// note: imports shared runtime from ../../runtime/impactTwo.js (use the cli or website for a standalone single file)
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
// 衝擊幀 2 / Impact Frame 2 — Three.js r187 / WebGL2. Contains rapid flashes.
// Live color + depth post-process. Use fx.render(renderer,scene,camera) IN PLACE OF
// renderer.render(scene,camera), including after fx.finished. Draw your HUD last.
// The optional fx.group contains no artwork. Do not render the game scene twice.
// During loading: await fx.prewarm(renderer,camera,scene) on the gameplay output,
// then fx.seek(fx.duration) to park it. Call fx.reset() to trigger a prepared shot.
// Color returns at fx.duration (11/30 s). Keep calling update and render
// until fx.settled so the last stroke can fade by fx.visualDuration (20/30 s).
// seekVisual(seconds) scans both phases. seek(duration) still parks immediately.
// Use an opaque WebGL output with depth. Draw transparent effects before this
// pass. Non-depth-writing materials do not occlude the final light stroke.
// One shot, no explosion or camera changes. At constant speed, start this
// sequence fx.duration / fx.settings.speed seconds BEFORE your own hit.
// Update fx.update(deltaSeconds) once per game frame. On the transition to
// fx.finished the scene returns to color, leaving that same frame free for the hit.
// Optional fx.setCenter({x,y}) uses bottom-left viewport UV, default (.5,.5).
// fx.setTarget(object3D) follows a scene object and protects its visible opaque silhouette.
// Optional second argument: a world contact point, separate from the silhouette.
// A Vector3 alone follows a point. setCenter stops tracking. Hidden, invalid or
// missing anchors use the manual center. Use a mesh or small group for the depth pass.
// fx.seek(visualSeconds) scrubs, fx.seek(fx.duration) hides, fx.reset() replays in place.
// Reuse this instance. fx.dispose() releases its resources.
import { createImpactTwoEffect, normalizeImpactTwoOptions } from '../../runtime/impactTwo.js';
export const defaultOptions=normalizeImpactTwoOptions({"color":"#ffffff","secondaryColor":"#000000","size":1,"speed":1,"density":1,"detail":1,"strength":1,"sceneContrast":1,"starPower":1,"dragLength":1,"backgroundInk":0.68});
export default function createVFX(options={}){return createImpactTwoEffect({id:'impact-frame-2'},{...defaultOptions,...options});}
