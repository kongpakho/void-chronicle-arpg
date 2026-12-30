// Anime Flame Flow (beams) — live preview: https://00gamedevs.com/en/effects/anime-flame-shield/
// package import: import createVFX from '00gamedevs-vfx/effects/anime-flame-shield';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add anime-flame-shield --dir ./src/vfx
// note: imports shared runtime from ../../runtime/animeFlame.js (use the cli or website for a standalone single file)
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
// 烈焰繞流 / Anime Flame Flow — Three.js 0.187.0 / WebGL2.
// SRGBColorSpace / NoToneMapping / opaque full-frame canvas.
// Add fx.group; update all instances with deltaSeconds, then call fx.render(renderer,scene,camera) once.
// REQUIRED: fx.render replaces renderer.render and includes every Anime Flame Flow in this scene.
// REQUIRED render uses hardware depth in the base/emission mesh passes and authored glow; there is no separate depth prepass. Other glow families / custom postprocessing are not composed automatically.
// Three controls: color, size and speed. Translation, rotation and positive uniform scale are supported.
// Fixed local nozzle, sphere and cube layout; +Y up. setAim(targetWorld) selects the nearest positive ray hit; a miss advances up to 10 local units and disperses within 1 visual second per birth.
// setAim accepts a world-space Vector3 or finite {x,y,z}, converted through parent/group transforms and size; call after changing those transforms or size.
// Default aim is the sphere. Instanced solid fire blobs (WebGL2) widen into free fire, cool into smoke and wrap thick fire around the front/sides of a hit prop. The back may remain exposed.
// Bounded material history: at most 384 records, a 64-slot GPU birth ring written only at spawn, 2 visual seconds, no 3D density texture and no ray marching. No gas simulation.
// 7 retained VFX roles plus 2 ordinary neutral solid props. Removed slots 2,6,8,9,10,12,13 are empty. No contact flash, secondary particles or pressure waves.
// Start 0.25 visual seconds, sustain until stop(), then a 2-second tail. stop prevents new births; in-flight material may reach its original target.
// New aim affects future births. Existing material retains root-local birth state and target; aiming after stop does not move the tail or ignite a new target.
// One base pass, one emission pass and a three-scale glow composite are shared per renderer/scene. Cooled smoke emits no glow but still absorbs fire behind it; neutral props are non-emissive.
// Perspective and orthographic cameras are supported; solid fire and cold smoke write hardware depth; idle/hidden instances skip postprocessing.
// reset preserves aim, settings and transform; dispose releases owned resources. No pointer/DOM handlers, automatic loop, camera, terrain, damage or arbitrary-mesh collision solver.
// Seven visual roles retain indices 0,1,3,5,7,11,14; prop index 4. setLayer(-1) restores all; removed indices stay empty.
import { createAnimeFlameShieldEffect } from '../../runtime/animeFlame.js';
const preset={"id":"anime-flame-shield","name":"烈焰繞流","english":"Anime Flame Flow","category":"beam","color":"#ff761f","description":"火焰撞上圓球或方塊，沿表面翻捲，最後散成濃煙。","tags":"火焰 圓球 方塊 瞄準 動漫 卡通 繞流 火柱 煙霧 Anime Flame Flow sphere cube aim fire smoke toon","schools":["fire"],"kind":7,"variant":0,"seed":261109,"duration":6.25,"burst":false,"maxParticles":0,"defaultDensity":1,"previewTime":2,"thumbnailTime":2,"previewActiveDuration":4,"lifecycle":{"start":0.25,"end":2},"renderStyle":"toon"};
export const defaultOptions={"color":"#ff761f","size":1,"speed":1};
export default function createVFX(options={}){return createAnimeFlameShieldEffect(preset,{...defaultOptions,...options});}
