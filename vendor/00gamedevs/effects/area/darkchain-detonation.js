// Darkchain Sigil Rupture (area) — live preview: https://00gamedevs.com/en/effects/darkchain-detonation/
// package import: import createVFX from '00gamedevs-vfx/effects/darkchain-detonation';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add darkchain-detonation --dir ./src/vfx
// note: imports shared runtime from ../../runtime/darkchainDetonation.js (use the cli or website for a standalone single file)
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
// 闇鏈崩陣 / Darkchain Sigil Rupture — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// One 5.15-second cast at speed 1 (chain bind 0-2.6s, sigil collapse 2.6-3.3s, detonation 3.3-6.0s). seek(seconds) samples visual time; reset() replays.
// Supports quality:'high'|'medium'|'low'|'auto', prewarm(renderer,camera), and dispose() releasing GPU geometries, materials, and shared procedural textures.
// Procedural textures only; no external assets, gameplay collision, or camera shake.
import { DARKCHAIN, DARKCHAIN_BEATS, DARKCHAIN_GLYPHS, createDarkchainDetonationEffect, darkchainArcState, darkchainBreakTime, darkchainFieldArcState, darkchainFragmentSpeed, darkchainInkState, darkchainLayout, darkchainState, darkchainTension, normalizeDarkchainDetonationOptions, sampleDarkchainChain } from '../../runtime/darkchainDetonation.js';
export const defaultOptions={"color":"#8300ff","size":1,"speed":1,"density":0.5,"detail":1};
export default function createVFX(options={}){return createDarkchainDetonationEffect({"id":"darkchain-detonation","lifecycle":{"start":0.45,"end":1.35}},{...defaultOptions,...options});}
