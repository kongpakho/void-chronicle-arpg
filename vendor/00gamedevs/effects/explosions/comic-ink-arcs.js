// Comic Ink Arcs (explosions) — live preview: https://00gamedevs.com/en/effects/comic-ink-arcs/
// package import: import createVFX from '00gamedevs-vfx/effects/comic-ink-arcs';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add comic-ink-arcs --dir ./src/vfx
// note: imports shared runtime from ../../runtime/comicInk.js (use the cli or website for a standalone single file)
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
// Comic Ink Arcs: warm-black pointed arcs, 8 styles; no fire, debris or external assets.
// duration = 0.03 + inkArcDuration (default 0.78s). XZ arcs, +Y up.
// setOptions preserves elapsed time. Finite values are clamped; style/count rounded.
// Add group, update(deltaSeconds), reset to replay, dispose at teardown.
import * as THREE from 'three';
import { createComicInkArcs, id, styleNames } from '../../runtime/comicInk.js';
const preset={"id":"comic-ink-arcs","name":"漫畫墨弧","english":"Comic Ink Arcs","category":"burst","color":"#241D1A","description":"尖頭墨色圓弧向外散開，逐漸變細淡去，可切換八種筆觸。","tags":"墨線 圓弧 漫畫 衝擊 黑色 手繪 ink arc comic impact brush","schools":[],"kind":3,"variant":0,"seed":20261108,"duration":1.53,"burst":true,"maxParticles":32,"defaultDensity":0.28125,"previewTime":0.25,"thumbnailTime":0.25,"lifecycle":{"start":0.03,"end":1.53}};
export const defaultOptions={"size":1,"speed":1,"inkStyle":0,"inkArcCount":9,"inkArcWidth":0.25,"inkArcLength":0.9,"inkRadius":0.7,"inkSpeed":1,"inkIrregularity":0,"inkDryness":0.46,"inkOpacity":0.9,"inkArcDuration":0.75,"inkFadeStart":0.45};
export default function createVFX(options={}){return createComicInkArcs(THREE,{...defaultOptions,...options});}
