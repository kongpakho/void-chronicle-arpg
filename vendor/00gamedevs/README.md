# 00GameDevs VFX

The 109 effect modules, 48 shared runtime files, loader and catalog come from [00vchannel/00GameDevs-VFX-Library at 43f679ec](https://github.com/00vchannel/00GameDevs-VFX-Library/tree/43f679ec2d98a37c4ede64426d8ac6e55c3757fb). The CLI, demo site and gallery assets are excluded. Vite copies the [MIT and third-party notices](../../public/licenses/00gamedevs.txt) into the distribution.

The upstream package declares Three.js >=0.186.0. The local gallery at `/tests/vfx/library.html?audit` exercises all modules on r180. Repeat this smoke test before upgrading either side.

Production uses five weapon modules in `weaponLibrary.ts` and 29 world presets in `worldPresets.ts`. The shared shockwave counts once. Combat skips the refraction layers of spatial sweep, dimensional rend and black hole to avoid an extra scene render. The separate development gallery uses the original materials and render hooks.
