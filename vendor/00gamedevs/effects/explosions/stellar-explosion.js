// Stellar Explosion Magic (explosions) — live preview: https://00gamedevs.com/en/effects/stellar-explosion/
// package import: import createVFX from '00gamedevs-vfx/effects/stellar-explosion';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add stellar-explosion --dir ./src/vfx
// note: imports shared runtime from ../../runtime/stellarExplosion.js (use the cli or website for a standalone single file)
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
// 星辰爆裂魔法 / Stellar Explosion Magic — Three.js r187 / WebGL2.
// Place fx.group at the ground strike (+Y up). The cast stays at local (-124, 4.8, 198), about 234 ground units from the strike. Call fx.update(deltaSeconds) and render normally.
// One 17.25-second cast at speed 1. Star trails build from five to 800 paths by 4.6 seconds at full density. Five seals open from 5.06 seconds. The beam drops at 6.95. The cast snaps shut by 7.20 and the beam detonates on contact at 7.25. The shock front reaches a radius of about 317 units at default spread. At 7.40 seconds the wind travels outward from the strike, passing 170 local units around 7.91 seconds and reaching a nominal radius of 404 units at 9.55 seconds at default spread. Flow slows and subsides by 13.75 seconds. Smoke lingers until the end. seek(seconds) uses visual time.
// Optional at load time: await fx.prewarm(renderer,camera,scene) before the first cast.
// reset() replays in place. dispose() releases resources. No external assets, camera or damage logic.
import { createStellarExplosionEffect } from '../../runtime/stellarExplosion.js';

export const defaultOptions={"color":"#ff3719","secondaryColor":"#28dfff","size":1,"speed":1,"detail":1,"density":1,"spread":1};
export default function createVFX(options={}){return createStellarExplosionEffect({id:"stellar-explosion"},{...defaultOptions,...options});}
