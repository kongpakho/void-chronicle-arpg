// Ice Pillar Skill (area) — live preview: https://00gamedevs.com/en/effects/ice-pillar-skill/
// package import: import createVFX from '00gamedevs-vfx/effects/ice-pillar-skill';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add ice-pillar-skill --dir ./src/vfx
// note: imports shared runtime from ../../runtime/icePillar.js (use the cli or website for a standalone single file)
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
// Ice Pillar Skill: +Z forward, +Y up, flat XZ ground.
// Single shot; add group, update(deltaSeconds), reset to replay, dispose at teardown.
// stop/hit/shatterNow break the current pillars early. No collision, camera or automatic animation loop.
// size scales the full effect; speed scales time; density changes mist opacity; detail changes rim brightness.
// IcePillarSkillVFX is also exported for cast(origin,direction,overrides), updateConfig and optional autoLoop.
import { IcePillarSkillVFX, createIcePillarEffect } from '../../runtime/icePillar.js';
const preset={"id":"ice-pillar-skill","name":"冰柱突刺","english":"Ice Pillar Skill","category":"area","color":"#22b8f0","description":"冰柱沿地面向前竄起，冒出寒霧，最後炸成四散的碎冰。","tags":"冰柱 冰晶 突刺 寒霧 破裂 動漫 Ice Pillar Skill frost crystal shatter","schools":["ice"],"kind":2,"variant":0,"seed":713,"duration":3.416666666666667,"burst":true,"maxParticles":395,"defaultDensity":0.65,"previewTime":1,"thumbnailTime":1,"lifecycle":{"start":0,"end":3.416666666666667}};
export const defaultOptions={"color":"#22b8f0","size":1,"speed":1,"density":0.65,"detail":1};
export default function createVFX(options={}){return createIcePillarEffect(preset,{...defaultOptions,...options});}
export {IcePillarSkillVFX};
