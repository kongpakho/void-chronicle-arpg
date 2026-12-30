// Celestial Arrow Rain (area) — live preview: https://00gamedevs.com/en/effects/celestial-arrow-rain/
// package import: import createVFX from '00gamedevs-vfx/effects/celestial-arrow-rain';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add celestial-arrow-rain --dir ./src/vfx
// note: imports shared runtime from ../../runtime/celestialArrowRain.js (use the cli or website for a standalone single file)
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
// 星穹箭雨 / Celestial Arrow Rain — Three.js 0.187.0 / WebGL2.
// 4.5 visual seconds. Ground center is the local origin, XZ ground, +Y up.
// Add fx.group, update(deltaSeconds), reset() to replay, dispose() at teardown.
// Local canvas textures are generated on first update and shared between live casts.
// No external textures, extra rendering pass, camera argument, collision or damage.
import { createCelestialArrowRainEffect, normalizeCelestialArrowRainOptions } from '../../runtime/celestialArrowRain.js';
const preset={"id":"celestial-arrow-rain","name":"星穹箭雨","english":"Celestial Arrow Rain","category":"area","kind":2,"variant":21,"schools":["light","arcane"],"color":"#0ea5e9","seed":202611,"duration":4.5,"burst":true,"maxParticles":810,"lifecycle":{"start":0.46,"end":1.15},"previewTime":2.63,"thumbnailTime":2.63,"quantity":{"min":10,"max":180,"default":110,"label":"箭雨數量","unit":"支","help":"調整落下的小箭數量；最後一支巨箭固定出現。"},"spread":{"min":0.5,"max":1.5,"default":1,"label":"落點散布範圍","help":"調整箭雨落點、法陣與地面光波的範圍。"},"description":"藍金法陣召來斜落的箭雨，最後一支巨箭擊地，激起光柱與裂紋。","tags":"星穹 星光 聖光 魔法 巨箭 箭雨 藍金 落擊 地裂 法陣 celestial arrow rain gold blue magic impact"};
export const defaultOptions={"size":1,"speed":1,"quantity":110,"spread":1};
export default function createVFX(options={}){return createCelestialArrowRainEffect(preset,{...defaultOptions,...options});}
