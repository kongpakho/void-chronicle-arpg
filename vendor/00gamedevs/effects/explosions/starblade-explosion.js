// Starfire Explosion (explosions) — live preview: https://00gamedevs.com/en/effects/starblade-explosion/
// package import: import createVFX from '00gamedevs-vfx/effects/starblade-explosion';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add starblade-explosion --dir ./src/vfx
// note: imports shared runtime from ../../runtime/starfire.js (use the cli or website for a standalone single file)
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
// Starfire Explosion — Three.js 0.187.0 / WebGL2.
// Single-shot, 2.15 visual seconds; local ground origin, XZ plane, +Y up.
// Add group to your scene, call update(deltaSeconds), reset to replay, dispose at teardown.
// size/speed are the only appearance controls. Fixed palette and seeded replay.
// stop/hit are compatibility no-ops. No terrain modification, collision or external textures.
import * as THREE from 'three';
import { createStarbladeExplosion } from '../../runtime/starfire.js';
const preset={"id":"starblade-explosion","name":"星焰爆破","english":"Starfire Explosion","category":"burst","color":"#ffd35a","description":"白熱火光瞬間炸開，拋出碎石與火星，留下裂紋和翻滾濃煙。","tags":"星焰 爆破 爆炸 火光 碎石 濃煙 裂紋 starfire explosion blast fire debris smoke cracks","schools":["light","fire"],"kind":3,"variant":0,"seed":829661,"duration":2.15,"burst":true,"maxParticles":2738,"defaultDensity":0.5,"previewTime":0.18,"thumbnailTime":0.18,"lifecycle":{"start":0,"end":1.93}};
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createStarbladeExplosion(THREE,preset,{...defaultOptions,...options});}
