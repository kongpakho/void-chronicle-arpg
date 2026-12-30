import * as THREE from "three";
var __vfxModule = (function(exports, three) {

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") {
			for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) {
					__defProp(to, key, {
						get: ((k) => from[k]).bind(null, key),
						enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
					});
				}
			}
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));

//#endregion
three = __toESM(three, 1);

//#region src/effects/grand-flying-slash-runtime.js
/**
	* Grand Flying Slash V9 (大飛斬 · 一體式連續變形月鐮劍氣波 ＋ 電影級三維動效 ＋ Web 遊戲極致最佳化)
	* ------------------------------------------------------------------------------------------------------
	* - 100% From-Scratch Unified Monolithic GPU-Morphing Architecture:
	*     * ONE SINGLE continuous 3D beveled-airfoil crescent energy wave (`heroCrescentBlade` + `heroInnerEnergyCore`
	*       + `heroUpperCalligraphyArc`) smoothly morphing on the GPU (`position` -> `aMorphPos`) from a wide 182-deg
	*       reference draw-slash into a razor-sleek 148-deg long-horned flying moon-scythe crescent — ZERO two-blade
	*       swaps, ZERO backward prow jump, ZERO plane flip, ZERO frozen wait between swing and flight!
	*     * Causal left-hip Iaido ignition anchored directly at the blade draw start (`u = 0`) inside the tilted slash plane.
	*     * Swallowtail V-tapered world-space aerodynamic wake (`flightConcaveFlowTail`) with twin inner-shoulder plumes,
	*       sculpted center concave notch, and zero wingtip contrails (replaces boxy flat wake).
	*     * Crisp sharp anime energy & pattern silhouettes with ZERO dark/black outlines (`dark edge`), paired with soft
	*       billowing non-sharp impact vapor clouds (`hitSoftSmokeClouds`), vivid on both dark and bright backgrounds.
	*     * 25 distinct stylized 3D visual layer types (25/25 isolated visibility), 100% pure floating midair
	*       (ZERO ground textures, ZERO upright arch, ZERO impact frames, exact 0% clean exit).
	* - Web-Game Ready & Ultra-Optimized (100% Single-Pass Native Rendering!):
	*     * 100% Single-Pass In-Scene Calibrated Level-2 Analytic Glow -> ZERO offscreen FBO passes, ZERO extra
	*       WebGLRenderTarget VRAM, works natively with plain `renderer.render(scene, camera)`, EffectComposer,
	*       React Three Fiber, hardware MSAA, AgX/ACES tone mapping, and multi-player concurrent casts!
	*     * 100% GPU vertex-shader morphing & kinematics -> 0.00 KB/frame dynamic CPU->GPU buffer uploads!
	*     * 25 logical layers mega-batched into 10 strict painter-order GPU meshes (2-7 active draw calls/frame)!
	*     * Refcounted shared 128x128 procedural noise texture + shared static geometry pool + prewarmGrandFlyingSlash()
	*     * Full WebGL1 + WebGL2 + Mobile + Three.js r128–r187+ compatibility (precision guards, COLORSPACE_CHUNK,
	*       fog: false, Uint16 indices, <= 6 attributes, unrolled burst slot lookups, Zero-GC getHitState(out)).
	*/
	const GRAND_FLYING_SLASH = Object.freeze({
		duration: 1.22,
		start: .09,
		end: .42,
		launchTime: .178,
		impactTime: .365,
		color: "#16ecff",
		seed: 2026,
		maxParticles: 220
	});
	const GRAND_FLYING_SLASH_DURATION = GRAND_FLYING_SLASH.duration;
	const GRAND_FLYING_SLASH_MAX_PARTICLES = GRAND_FLYING_SLASH.maxParticles;
	const GRAND_FLYING_SLASH_DEFAULTS = Object.freeze({
		size: 1,
		speed: 1,
		slashRadius: 4.15,
		innerRadiusRatio: .25,
		arcAngleDeg: 182,
		travelDistance: 9.2,
		chargeDuration: .09,
		swingDuration: .16,
		flightDuration: .55,
		dissipateDuration: .42,
		hitWindowStart: .1,
		hitWindowEnd: .84,
		slashTiltDeg: -15,
		slashPitchDeg: 6,
		slashHeight: 1.55,
		flightMode: "easeOut",
		forwardAxis: "+z",
		pierceMode: true,
		autoImpact: true,
		impactRatio: .3,
		intensity: 1.14,
		scallopDepth: 1.06,
		density: 1,
		glowIntensity: 1,
		colorCore: "#f8feff",
		colorPrimary: "#16ecff",
		colorMid: "#1266ff",
		colorDeep: "#122c9e",
		colorAccent: "#8ef9ff",
		quality: "high",
		seed: 2026
	});
	function gfsFiniteRange(v, min, max, fallback) {
		const n = Number(v);
		return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
	}
	function gfsHexColor(v, fallback) {
		return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : fallback;
	}
	function normalizeGrandFlyingSlashOptions(options = {}) {
		const o = options && typeof options === "object" ? options : {};
		const quality = o.quality === "low" || o.quality === "medium" || o.quality === "auto" ? o.quality : "high";
		const flightMode = o.flightMode === "linear" ? "linear" : "easeOut";
		const forwardAxis = o.forwardAxis === "+x" ? "+x" : "+z";
		return {
			size: gfsFiniteRange(o.size, .25, 3, 1),
			speed: gfsFiniteRange(o.speed, .15, 3, 1),
			slashRadius: gfsFiniteRange(o.slashRadius, 2, 8, 4.15),
			innerRadiusRatio: gfsFiniteRange(o.innerRadiusRatio, .12, .55, .25),
			arcAngleDeg: gfsFiniteRange(o.arcAngleDeg, 90, 240, 182),
			travelDistance: gfsFiniteRange(o.travelDistance, 0, 22, 9.2),
			chargeDuration: gfsFiniteRange(o.chargeDuration, 0, .35, .09),
			swingDuration: gfsFiniteRange(o.swingDuration, .06, .5, .16),
			flightDuration: gfsFiniteRange(o.flightDuration, .2, 1.6, .55),
			dissipateDuration: gfsFiniteRange(o.dissipateDuration, .12, 1.2, .42),
			hitWindowStart: gfsFiniteRange(o.hitWindowStart, 0, 1.5, .1),
			hitWindowEnd: gfsFiniteRange(o.hitWindowEnd, .05, 3, .84),
			slashTiltDeg: gfsFiniteRange(o.slashTiltDeg, -45, 45, -15),
			slashPitchDeg: gfsFiniteRange(o.slashPitchDeg, -30, 30, 6),
			slashHeight: gfsFiniteRange(o.slashHeight, .2, 6, 1.55),
			flightMode,
			forwardAxis,
			pierceMode: o.pierceMode === void 0 ? true : Boolean(o.pierceMode),
			autoImpact: o.autoImpact === void 0 ? true : Boolean(o.autoImpact),
			impactRatio: gfsFiniteRange(o.impactRatio, .05, .9, .3),
			intensity: gfsFiniteRange(o.intensity, .45, 1.85, 1.14),
			scallopDepth: gfsFiniteRange(o.scallopDepth, .3, 1.8, 1.06),
			density: gfsFiniteRange(o.density, .25, 1, 1),
			glowIntensity: gfsFiniteRange(o.glowIntensity, 0, 2, 1),
			colorCore: gfsHexColor(o.colorCore, "#f8feff"),
			colorPrimary: gfsHexColor(o.colorPrimary ?? o.color, "#16ecff"),
			colorMid: gfsHexColor(o.colorMid, "#1266ff"),
			colorDeep: gfsHexColor(o.colorDeep, "#122c9e"),
			colorAccent: gfsHexColor(o.colorAccent, "#8ef9ff"),
			quality,
			seed: Math.floor(gfsFiniteRange(o.seed, 1, 2147483647, 2026)) >>> 0 || 2026
		};
	}
	const GRAND_FLYING_SLASH_LAYER_NAMES = Object.freeze([
		"iaidoStarGlint",
		"iaidoVortexThreads",
		"iaidoPressureRing",
		"heroCrescentBlade",
		"heroInnerEnergyCore",
		"heroUpperCalligraphyArc",
		"heroCalligraphyForks",
		"swingSplashPetals",
		"originAirScarArc",
		"flightLeadingAirLip",
		"flightConcaveFlowTail",
		"flightVortexRibbons",
		"flightEdgeFilaments",
		"flightVelocitySlivers",
		"finaleDecompVeil",
		"finaleBladeFragments",
		"finaleBrushPetals",
		"finaleAuraDust",
		"hitCleaveFlash",
		"hitSpatialRiftCut",
		"hitExitLanceCone",
		"hitCrescentShockArcs",
		"hitSoftSmokeClouds",
		"hitDirectionalSparks",
		"hitMicroArcs"
	]);
	const MAX_HIT_BURSTS = 4;
	const SCYTHE_HALF_SPAN_RAD = Math.PI * .41;
	const SCYTHE_COS_EDGE = Math.cos(SCYTHE_HALF_SPAN_RAD);
	const SCYTHE_COS_INV = 1 / (1 - SCYTHE_COS_EDGE);
	const EASE_SOFT_START_NORM = 1 / 1.045;
	const QUALITY_BUDGETS = Object.freeze({
		high: {
			splashPetals: 40,
			velocitySlivers: 52,
			hitSmoke: 12,
			hitSparks: 36,
			finalePetals: 34,
			finaleDust: 46,
			finaleSilks: 5,
			wakeU: 36,
			wakeS: 10,
			bladeU: 60,
			coreU: 48,
			upperU: 72,
			forkS: 14,
			airScarS: 44,
			lipU: 48,
			vortS: 18,
			filS: 18,
			decompU: 42,
			fragS: 18,
			silkS: 20,
			petalS: 5,
			lanceS: 10,
			shockS: 20,
			arcBolts: 8,
			arcS: 11,
			riftS: 10,
			ringS: 32,
			iaidoVortS: 12
		},
		medium: {
			splashPetals: 28,
			velocitySlivers: 36,
			hitSmoke: 9,
			hitSparks: 24,
			finalePetals: 24,
			finaleDust: 32,
			finaleSilks: 4,
			wakeU: 26,
			wakeS: 8,
			bladeU: 46,
			coreU: 36,
			upperU: 52,
			forkS: 10,
			airScarS: 32,
			lipU: 36,
			vortS: 14,
			filS: 14,
			decompU: 32,
			fragS: 14,
			silkS: 16,
			petalS: 4,
			lanceS: 8,
			shockS: 16,
			arcBolts: 6,
			arcS: 8,
			riftS: 8,
			ringS: 24,
			iaidoVortS: 10
		},
		low: {
			splashPetals: 18,
			velocitySlivers: 22,
			hitSmoke: 6,
			hitSparks: 16,
			finalePetals: 16,
			finaleDust: 20,
			finaleSilks: 3,
			wakeU: 18,
			wakeS: 6,
			bladeU: 34,
			coreU: 26,
			upperU: 36,
			forkS: 8,
			airScarS: 24,
			lipU: 26,
			vortS: 10,
			filS: 10,
			decompU: 22,
			fragS: 10,
			silkS: 12,
			petalS: 3,
			lanceS: 6,
			shockS: 12,
			arcBolts: 5,
			arcS: 6,
			riftS: 6,
			ringS: 18,
			iaidoVortS: 8
		}
	});
	function resolveQualityTier(q) {
		if (q === "high" || q === "medium" || q === "low") return q;
		if (q === "auto" && typeof navigator !== "undefined") {
			const cores = navigator.hardwareConcurrency || 4;
			const mem = Number(navigator.deviceMemory) || 8;
			const touch = (navigator.maxTouchPoints || 0) > 1;
			const mobileUa = typeof navigator.userAgent === "string" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
			if ((touch || mobileUa) && (cores <= 4 || mem <= 4)) return "low";
			if (touch || mobileUa || cores <= 4 || mem <= 4) return "medium";
		}
		return "high";
	}
	const COLORSPACE_CHUNK = three.ShaderChunk && three.ShaderChunk.colorspace_fragment ? "#include <colorspace_fragment>" : three.ShaderChunk && three.ShaderChunk.encodings_fragment ? "#include <encodings_fragment>" : "";
	const FRAG_PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
	const NOISE_GLSL = `
uniform sampler2D uNoiseTex;
float texFbm(vec2 p) { return texture2D(uNoiseTex, p * 0.16).r; }
float texRidge(vec2 p) { return texture2D(uNoiseTex, p * 0.14).g; }
float texBillow(vec2 p) { return texture2D(uNoiseTex, p * 0.15).b; }
float texFine(vec2 p) { return texture2D(uNoiseTex, p * 0.32).a; }
`;
	const TRAVEL_Z_GLSL = `
float evalTravelZ(float t, float tLaunch, float flightSpan, float travelDist, float linearMode, float stopTime) {
  float tEff = (stopTime >= 0.0) ? min(t, stopTime) : t;
  if (travelDist <= 0.001 || flightSpan <= 0.001 || tEff <= tLaunch) return 0.0;
  float s = clamp((tEff - tLaunch) / flightSpan, 0.0, 1.0);
  float fracLin = s;
  float fastOut = 1.0 - pow(1.0 - s, 2.05);
  float softStart = s / (s + 0.045);
  float fracEase = clamp((fastOut * softStart) / 0.9569378, 0.0, 1.0);
  return travelDist * mix(fracEase, fracLin, linearMode);
}
`;
	const PICK_BURST_GLSL = `
uniform vec4 uBurstPosScale[4];
uniform vec4 uBurstAgeDur[4];
void pickBurst(float slotF, out vec4 ps, out vec4 ad) {
  int slot = int(slotF + 0.5);
  if (slot == 0) { ps = uBurstPosScale[0]; ad = uBurstAgeDur[0]; }
  else if (slot == 1) { ps = uBurstPosScale[1]; ad = uBurstAgeDur[1]; }
  else if (slot == 2) { ps = uBurstPosScale[2]; ad = uBurstAgeDur[2]; }
  else { ps = uBurstPosScale[3]; ad = uBurstAgeDur[3]; }
}
`;
	function mulberry32(seed) {
		let a = seed >>> 0 || 1;
		return () => {
			a |= 0;
			a = a + 1831565813 | 0;
			let t = Math.imul(a ^ a >>> 15, 1 | a);
			t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
			return ((t ^ t >>> 14) >>> 0) / 4294967296;
		};
	}
	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}
	function lerp(a, b, t) {
		return a + (b - a) * t;
	}
	function smoothstep(e0, e1, x) {
		const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
		return t * t * (3 - 2 * t);
	}
	function evalFlightFraction(s, isLinear) {
		const sc = clamp(s, 0, 1);
		if (isLinear) return sc;
		return clamp((1 - Math.pow(1 - sc, 2.05)) * (sc / (sc + .045)) / EASE_SOFT_START_NORM, 0, 1);
	}
	function evalDrawProfile(u, rOut, innerRatio, arcRad, out) {
		const uc = clamp(u, 0, 1);
		const th = (uc - .5) * arcRad;
		const sinT = Math.sin(th);
		const cosT = Math.cos(th);
		const sSin = Math.sin(uc * Math.PI);
		const ro = rOut * (.76 + .24 * Math.pow(Math.max(0, sSin), .5));
		const leadBias = .44 + .56 * smoothstep(.02, .4, uc);
		const widthEnv = Math.pow(Math.max(0, sSin), .54) * leadBias;
		const ri = Math.max(.24 * (rOut / 4.15), ro - (ro - rOut * innerRatio) * widthEnv);
		const res = out || {};
		res.outX = sinT * ro;
		res.outZ = cosT * ro;
		res.inX = sinT * ri;
		res.inZ = cosT * ri;
		res.rOut = ro;
		res.rIn = ri;
		res.th = th;
		return res;
	}
	function evalFlightScytheProfile(u, rOut, out) {
		const uc = clamp(u, 0, 1);
		const scaleR = rOut / 4.15;
		const thB = (uc - .5) * (SCYTHE_HALF_SPAN_RAD * 2);
		const sinP = Math.sin(uc * Math.PI);
		const cosNorm = clamp((Math.cos(thB) - SCYTHE_COS_EDGE) * SCYTHE_COS_INV, 0, 1);
		const outX = Math.sin(thB) * 3.88 * scaleR;
		const outZ = (.62 + 3.53 * Math.pow(cosNorm, .92)) * scaleR;
		const chord = 1.12 * Math.pow(Math.max(0, sinP), .88) * scaleR;
		const inX = outX * (1 - .09 * Math.pow(Math.max(0, sinP), 1.15));
		const inZ = outZ - chord;
		const res = out || {};
		res.outX = outX;
		res.outZ = outZ;
		res.inX = inX;
		res.inZ = inZ;
		res.chord = chord;
		res.th = thB;
		return res;
	}
	function getDrawOriginLocal(rOut, arcRad, out) {
		const p = evalDrawProfile(.055, rOut, .25, arcRad, _tmpProfA);
		const res = out || new three.Vector3();
		res.set(lerp(p.inX, p.outX, .65), .05 * (rOut / 4.15), lerp(p.inZ, p.outZ, .65));
		return res;
	}
	const _tmpProfA = {};
	const _tmpProfB = {};
	let _sharedNoiseTex = null;
	let _sharedNoiseRefs = 0;
	function fillTileFbmChannel(buf, N, basePeriod, octaves, seed, stride, offset, mode, warpSrc) {
		const invN = 1 / N;
		let norm = 0;
		for (let o = 0, a = .5; o < octaves; o++, a *= .5) norm += a;
		const invNorm = 1 / norm;
		if (mode === 2) {
			const pArr = new Int32Array(octaves);
			const sArr = new Int32Array(octaves);
			const aArr = new Float32Array(octaves);
			for (let o = 0, p = basePeriod, a = .5; o < octaves; o++, p <<= 1, a *= .5) {
				pArr[o] = p;
				sArr[o] = seed + o * 37;
				aArr[o] = a * invNorm;
			}
			let k = 0;
			for (let y = 0; y < N; y++) {
				const v0 = y * invN;
				for (let x = 0; x < N; x++) {
					const b1 = warpSrc[k++];
					const u = x * invN + b1 * .14;
					const v = v0 - b1 * .14;
					let sum = 0;
					for (let o = 0; o < octaves; o++) {
						const p = pArr[o], sd = sArr[o];
						const fx = u * p, fy = v * p;
						const ix = Math.floor(fx), iy = Math.floor(fy);
						const tx = fx - ix, ty = fy - iy;
						const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
						const x0 = ix >= 0 ? ix % p : (ix % p + p) % p;
						const x1 = x0 + 1 < p ? x0 + 1 : 0;
						const y0 = iy >= 0 ? iy % p : (iy % p + p) % p;
						const y1 = y0 + 1 < p ? y0 + 1 : 0;
						const sy0 = Math.imul(y0, 668265263) + Math.imul(sd, 1442695041);
						const sy1 = Math.imul(y1, 668265263) + Math.imul(sd, 1442695041);
						const sx0 = Math.imul(x0, 374761393);
						const sx1 = Math.imul(x1, 374761393);
						let h = Math.imul(sx0 + sy0 ^ sx0 + sy0 >>> 13, 1274126177);
						const n00 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
						h = Math.imul(sx1 + sy0 ^ sx1 + sy0 >>> 13, 1274126177);
						const n10 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
						h = Math.imul(sx0 + sy1 ^ sx0 + sy1 >>> 13, 1274126177);
						const n01 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
						h = Math.imul(sx1 + sy1 ^ sx1 + sy1 >>> 13, 1274126177);
						const n11 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
						const a0 = n00 + (n10 - n00) * sx;
						sum += (a0 + (n01 + (n11 - n01) * sx - a0) * sy) * aArr[o];
					}
					const bVal = clamp(b1 * .45 + sum * .55, 0, 1);
					buf[(k - 1) * stride + offset] = bVal * 255 + .5 | 0;
				}
			}
			return;
		}
		const acc = new Float32Array(N * N);
		const uScale = mode === 1 ? 2 : 1;
		const vScale = mode === 1 ? .5 : 1;
		const x0Tab = new Int32Array(N);
		const x1Tab = new Int32Array(N);
		const sxTab = new Float32Array(N);
		for (let o = 0, p = basePeriod, a = .5; o < octaves; o++, p <<= 1, a *= .5) {
			const w = a * invNorm;
			const sdTerm = Math.imul(seed + o * 37, 1442695041);
			for (let x = 0; x < N; x++) {
				const fx = x * invN * uScale * p;
				const ix = fx | 0;
				const tx = fx - ix;
				sxTab[x] = tx * tx * (3 - 2 * tx);
				const xm = ix % p;
				x0Tab[x] = Math.imul(xm, 374761393);
				x1Tab[x] = Math.imul(xm + 1 < p ? xm + 1 : 0, 374761393);
			}
			for (let y = 0; y < N; y++) {
				const fy = y * invN * vScale * p;
				const iy = fy | 0;
				const ty = fy - iy;
				const sy = ty * ty * (3 - 2 * ty);
				const ym = iy % p;
				const sy0 = Math.imul(ym, 668265263) + sdTerm;
				const sy1 = Math.imul(ym + 1 < p ? ym + 1 : 0, 668265263) + sdTerm;
				const row = y * N;
				for (let x = 0; x < N; x++) {
					const sx0 = x0Tab[x], sx1 = x1Tab[x], sx = sxTab[x];
					let h = Math.imul(sx0 + sy0 ^ sx0 + sy0 >>> 13, 1274126177);
					const n00 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
					h = Math.imul(sx1 + sy0 ^ sx1 + sy0 >>> 13, 1274126177);
					const n10 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
					h = Math.imul(sx0 + sy1 ^ sx0 + sy1 >>> 13, 1274126177);
					const n01 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
					h = Math.imul(sx1 + sy1 ^ sx1 + sy1 >>> 13, 1274126177);
					const n11 = ((h ^ h >>> 16) >>> 0) * 23283064365386963e-26;
					const a0 = n00 + (n10 - n00) * sx;
					acc[row + x] += (a0 + (n01 + (n11 - n01) * sx - a0) * sy) * w;
				}
			}
		}
		if (mode === 3) {
			warpSrc.set(acc);
			return;
		}
		const len = N * N;
		if (mode === 1) for (let i = 0; i < len; i++) {
			const g = Math.pow(clamp(1 - Math.abs(acc[i] * 2 - 1), 0, 1), 1.45);
			buf[i * stride + offset] = g * 255 + .5 | 0;
		}
		else for (let i = 0; i < len; i++) buf[i * stride + offset] = acc[i] * 255 + .5 | 0;
	}
	function acquireSharedNoiseTexture() {
		if (!_sharedNoiseTex) {
			const N = 128;
			const data = /* @__PURE__ */ new Uint8Array(65536);
			const b1Tmp = /* @__PURE__ */ new Float32Array(16384);
			fillTileFbmChannel(data, N, 6, 4, 17, 4, 0, 0, null);
			fillTileFbmChannel(data, N, 6, 4, 91, 4, 1, 1, null);
			fillTileFbmChannel(data, N, 4, 4, 211, 4, 2, 3, b1Tmp);
			fillTileFbmChannel(data, N, 6, 3, 307, 4, 2, 2, b1Tmp);
			fillTileFbmChannel(data, N, 14, 3, 521, 4, 3, 0, null);
			const tex = new three.DataTexture(data, N, N, three.RGBAFormat);
			tex.wrapS = three.RepeatWrapping;
			tex.wrapT = three.RepeatWrapping;
			tex.minFilter = three.LinearMipmapLinearFilter;
			tex.magFilter = three.LinearFilter;
			tex.generateMipmaps = true;
			tex.needsUpdate = true;
			_sharedNoiseTex = tex;
		}
		_sharedNoiseRefs++;
		return _sharedNoiseTex;
	}
	function releaseSharedNoiseTexture() {
		if (_sharedNoiseRefs <= 0) return;
		_sharedNoiseRefs--;
		if (_sharedNoiseRefs === 0 && _sharedNoiseTex) {
			_sharedNoiseTex.dispose();
			_sharedNoiseTex = null;
		}
	}
	function restoreGrandFlyingSlashContext() {
		if (_sharedNoiseTex) _sharedNoiseTex.needsUpdate = true;
		for (const entry of _sharedGeoPool.values()) for (const g of Object.values(entry.geos)) {
			for (const attr of Object.values(g.attributes)) attr.needsUpdate = true;
			if (g.index) g.index.needsUpdate = true;
		}
	}
	function setCompactIndex(geo, idx, vertCount) {
		const Arr = vertCount <= 65535 ? Uint16Array : Uint32Array;
		geo.setIndex(new three.BufferAttribute(new Arr(idx), 1));
	}
	function setGeoBounds(geo, cx, cy, cz, radius) {
		geo.boundingSphere = new three.Sphere(new three.Vector3(cx, cy, cz), radius);
		const r = radius;
		geo.boundingBox = new three.Box3(new three.Vector3(cx - r, cy - r, cz - r), new three.Vector3(cx + r, cy + r, cz + r));
	}
	function buildIaidoStarGeo(rOut) {
		const s = rOut / 4.15;
		const pos = [];
		const uv = [];
		const idx = [];
		const addQuad = (w, h, rotZ, planeTiltX) => {
			const base = pos.length / 3;
			const c = Math.cos(rotZ), sn = Math.sin(rotZ);
			const cp = Math.cos(planeTiltX), sp = Math.sin(planeTiltX);
			const pts = [
				[-w, -h],
				[w, -h],
				[w, h],
				[-w, h]
			];
			const uvs = [
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			];
			for (let i = 0; i < 4; i++) {
				const rx = pts[i][0] * c - pts[i][1] * sn;
				const ry = pts[i][0] * sn + pts[i][1] * c;
				pos.push(rx, ry * cp, ry * sp);
				uv.push(uvs[i][0], uvs[i][1]);
			}
			idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		};
		addQuad(1.96 * s, 1.96 * s, 0, 0);
		addQuad(1.74 * s, 1.74 * s, 0, Math.PI * .5);
		addQuad(1.6 * s, 1.6 * s, Math.PI * .25, Math.PI * .28);
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 0, 2.4 * s);
		return geo;
	}
	function buildIaidoVortexGeo(rOut, seed, segs = 12) {
		const s = rOut / 4.15;
		const rng = mulberry32(seed + 101);
		const count = 10;
		const pos = [];
		const uv = [];
		const params = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const a0 = k / count * Math.PI * 2 + rng() * .45;
			const rStart = (1.85 + rng() * 1.15) * s;
			const rEnd = .08 * s;
			const yOff = (rng() - .5) * .65 * s;
			const twist = (1.05 + rng() * .75) * (k % 2 === 0 ? 1 : -1);
			const widthMax = (.08 + rng() * .058) * s;
			const phase = rng();
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				const r = lerp(rStart, rEnd, Math.pow(t, .82));
				const a = a0 + twist * Math.pow(t, 1.15);
				const cx = Math.cos(a) * r;
				const cz = Math.sin(a) * r;
				const cy = yOff * (1 - t * .85);
				const w = widthMax * Math.sin(t * Math.PI);
				const nx = -Math.sin(a) * .35;
				const ny = .85;
				const nz = Math.cos(a) * .35;
				pos.push(cx - nx * w, cy - ny * w, cz - nz * w);
				pos.push(cx + nx * w, cy + ny * w, cz + nz * w);
				uv.push(t, 0, t, 1);
				params.push(phase, k / count, phase, k / count);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aParam", new three.Float32BufferAttribute(params, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 0, 3.2 * s);
		return geo;
	}
	function buildIaidoRingGeo(rOut, segs = 32) {
		const s = rOut / 4.15;
		const pos = [];
		const uv = [];
		const idx = [];
		const rings = [{
			rBase: .96 * s,
			wMax: .13 * s,
			y: .03 * s,
			ph: .3
		}, {
			rBase: .58 * s,
			wMax: .09 * s,
			y: -.02 * s,
			ph: 2.1
		}];
		for (let r = 0; r < rings.length; r++) {
			const rg = rings[r];
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const u = i / segs;
				const a = u * Math.PI * 2;
				const ca = Math.cos(a), sa = Math.sin(a);
				const brushMod = .25 + .75 * Math.pow(Math.sin(u * Math.PI * 2 + rg.ph) * .5 + .5, .85);
				const hw = rg.wMax * brushMod * .5;
				pos.push(ca * (rg.rBase - hw), rg.y, sa * (rg.rBase - hw));
				pos.push(ca * (rg.rBase + hw), rg.y + .02 * s, sa * (rg.rBase + hw));
				uv.push(u, 0, u, 1);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		setCompactIndex(geo, idx, pos.length / 3);
		setGeoBounds(geo, 0, 0, 0, 2.2 * s);
		return geo;
	}
	function computeWeldedManifoldNormals(positions, indices) {
		const count = positions.length / 3;
		const nx = new Float32Array(count);
		const ny = new Float32Array(count);
		const nz = new Float32Array(count);
		for (let i = 0; i < indices.length; i += 3) {
			const i0 = indices[i] * 3;
			const i1 = indices[i + 1] * 3;
			const i2 = indices[i + 2] * 3;
			const ax = positions[i1] - positions[i0];
			const ay = positions[i1 + 1] - positions[i0 + 1];
			const az = positions[i1 + 2] - positions[i0 + 2];
			const bx = positions[i2] - positions[i0];
			const by = positions[i2 + 1] - positions[i0 + 1];
			const bz = positions[i2 + 2] - positions[i0 + 2];
			const cx = ay * bz - az * by;
			const cy = az * bx - ax * bz;
			const cz = ax * by - ay * bx;
			nx[indices[i]] += cx;
			ny[indices[i]] += cy;
			nz[indices[i]] += cz;
			nx[indices[i + 1]] += cx;
			ny[indices[i + 1]] += cy;
			nz[indices[i + 1]] += cz;
			nx[indices[i + 2]] += cx;
			ny[indices[i + 2]] += cy;
			nz[indices[i + 2]] += cz;
		}
		const out = new Float32Array(positions.length);
		for (let i = 0; i < count; i++) {
			const len = Math.hypot(nx[i], ny[i], nz[i]) || 1;
			out[i * 3] = nx[i] / len;
			out[i * 3 + 1] = ny[i] / len;
			out[i * 3 + 2] = nz[i] / len;
		}
		return out;
	}
	function buildMorphingHeroCrescentGeo(rOut, innerRatio, arcRad, uSegs = 60) {
		const scaleR = rOut / 4.15;
		const ringProfile = [
			[
				0,
				0,
				0
			],
			[
				.32,
				.52,
				.44
			],
			[
				.74,
				1,
				1
			],
			[
				.94,
				.4,
				.46
			],
			[
				1,
				0,
				0
			],
			[
				.94,
				-.34,
				-.44
			],
			[
				.74,
				-.78,
				-.92
			],
			[
				.32,
				-.38,
				-.4
			],
			[
				0,
				0,
				0
			]
		];
		const rCount = ringProfile.length;
		const posA = [];
		const posB = [];
		const uv = [];
		const aSide = [];
		const idx = [];
		for (let i = 0; i <= uSegs; i++) {
			const u = i / uSegs;
			const sinP = Math.sin(u * Math.PI);
			const pA = evalDrawProfile(u, rOut, innerRatio, arcRad, _tmpProfA);
			const pB = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const thickA = .3 * Math.pow(Math.max(0, sinP), .68) * scaleR;
			const thickB = .3 * Math.pow(Math.max(0, sinP), .76) * scaleR;
			const dishA = .16 * Math.pow(Math.max(0, sinP), 1.05) * scaleR;
			const dishB = .08 * Math.pow(Math.max(0, sinP), 1.2) * scaleR;
			for (let j = 0; j < rCount; j++) {
				const [v, ysA, ysB] = ringProfile[j];
				const ax = lerp(pA.inX, pA.outX, v);
				const az = lerp(pA.inZ, pA.outZ, v);
				const ay = ysA * thickA + dishA * (v * v - .35);
				const bx = lerp(pB.inX, pB.outX, v);
				const bz = lerp(pB.inZ, pB.outZ, v);
				const by = ysB * thickB + dishB * (v - .45);
				posA.push(ax, ay, az);
				posB.push(bx, by, bz);
				uv.push(u, v);
				aSide.push(j < 4 ? 1 : j > 4 && j < 8 ? -1 : 0);
			}
		}
		for (let i = 0; i < uSegs; i++) {
			const row0 = i * rCount;
			const row1 = (i + 1) * rCount;
			for (let j = 0; j < rCount - 1; j++) {
				const a = row0 + j;
				const b = row1 + j;
				const c = row1 + j + 1;
				const d = row0 + j + 1;
				idx.push(a, d, b, b, d, c);
			}
		}
		const normA = computeWeldedManifoldNormals(posA, idx);
		const normB = computeWeldedManifoldNormals(posB, idx);
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(posA, 3));
		geo.setAttribute("normal", new three.Float32BufferAttribute(normA, 3));
		geo.setAttribute("aMorphPos", new three.Float32BufferAttribute(posB, 3));
		geo.setAttribute("aMorphNormal", new three.Float32BufferAttribute(normB, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSide", new three.Float32BufferAttribute(aSide, 1));
		setCompactIndex(geo, idx, posA.length / 3);
		setGeoBounds(geo, 0, .2 * scaleR, 1.8 * scaleR, 5.2 * scaleR);
		return geo;
	}
	function buildMorphingCoreRidgeGeo(rOut, innerRatio, arcRad, uSegs = 48) {
		const scaleR = rOut / 4.15;
		const posA = [];
		const posB = [];
		const uv = [];
		const idx = [];
		const strips = [{
			v0A: .915,
			v1A: 1.008,
			y0A: .02,
			y1A: .04,
			v0B: .87,
			v1B: 1.012,
			y0B: .02,
			y1B: .01
		}, {
			v0A: .925,
			v1A: .985,
			y0A: -.18,
			y1A: .22,
			v0B: .88,
			v1B: .96,
			y0B: -.22,
			y1B: .26
		}];
		for (let sIdx = 0; sIdx < strips.length; sIdx++) {
			const st = strips[sIdx];
			const base = posA.length / 3;
			for (let i = 0; i <= uSegs; i++) {
				const u = i / uSegs;
				const sinP = Math.sin(u * Math.PI);
				const env = Math.pow(Math.max(0, sinP), .7);
				const pA = evalDrawProfile(u, rOut, innerRatio, arcRad, _tmpProfA);
				const pB = evalFlightScytheProfile(u, rOut, _tmpProfB);
				const dishA = .14 * Math.pow(Math.max(0, sinP), 1.1) * scaleR;
				const dishB = .08 * Math.pow(Math.max(0, sinP), 1.2) * scaleR;
				const ax0 = lerp(pA.inX, pA.outX, st.v0A);
				const az0 = lerp(pA.inZ, pA.outZ, st.v0A);
				const ay0 = st.y0A * env * scaleR + dishA * .55;
				const ax1 = lerp(pA.inX, pA.outX, st.v1A);
				const az1 = lerp(pA.inZ, pA.outZ, st.v1A);
				const ay1 = st.y1A * env * scaleR + dishA * .65;
				const bx0 = lerp(pB.inX, pB.outX, st.v0B);
				const bz0 = lerp(pB.inZ, pB.outZ, st.v0B);
				const by0 = st.y0B * env * scaleR + dishB * .45;
				const bx1 = lerp(pB.inX, pB.outX, st.v1B);
				const bz1 = lerp(pB.inZ, pB.outZ, st.v1B);
				const by1 = st.y1B * env * scaleR + dishB * .55;
				posA.push(ax0, ay0, az0, ax1, ay1, az1);
				posB.push(bx0, by0, bz0, bx1, by1, bz1);
				uv.push(u, 0, u, 1);
			}
			for (let i = 0; i < uSegs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(posA, 3));
		geo.setAttribute("aMorphPos", new three.Float32BufferAttribute(posB, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		setCompactIndex(geo, idx, posA.length / 3);
		setGeoBounds(geo, 0, .2 * scaleR, 1.8 * scaleR, 5.2 * scaleR);
		return geo;
	}
	function buildMorphingUpperCalligraphyGeo(rOut, arcRad, uSegs = 72) {
		const scaleR = rOut / 4.15;
		const posA = [];
		const posB = [];
		const uv = [];
		const strandAttr = [];
		const idx = [];
		const strands = [
			{
				rOffA: 0,
				yOffA: .52,
				wRadA: .36,
				wYA: .05,
				zOffB: -.26,
				yOffB: .27,
				wB: .115,
				tiltB: .25,
				id: 0
			},
			{
				rOffA: .02,
				yOffA: .52,
				wRadA: .06,
				wYA: .14,
				zOffB: -.26,
				yOffB: .27,
				wB: .072,
				tiltB: 1.25,
				id: 0
			},
			{
				rOffA: .32,
				yOffA: .62,
				wRadA: .14,
				wYA: .03,
				zOffB: -.46,
				yOffB: -.24,
				wB: .078,
				tiltB: -.25,
				id: 1
			}
		];
		for (let sIdx = 0; sIdx < strands.length; sIdx++) {
			const st = strands[sIdx];
			const base = posA.length / 3;
			for (let i = 0; i <= uSegs; i++) {
				const u = i / uSegs;
				const sinP = Math.sin(u * Math.PI);
				const swell = Math.pow(Math.max(0, sinP), .62) * (.58 + .6 * smoothstep(.22, .76, u));
				const thA = (u - .56) * arcRad * .96;
				const rBaseA = rOut * (.46 + .18 * Math.sin(u * Math.PI * .92)) + st.rOffA * scaleR;
				const cxA = Math.sin(thA) * rBaseA;
				const czA = Math.cos(thA) * rBaseA;
				const cyA = (st.yOffA + .12 * Math.sin(u * Math.PI) + .04 * Math.cos(u * Math.PI * 2)) * scaleR;
				const hwR = st.wRadA * swell * scaleR;
				const hwY = st.wYA * swell * scaleR;
				const rxA = Math.sin(thA);
				const rzA = Math.cos(thA);
				const pB = evalFlightScytheProfile(.1 + u * .8, rOut, _tmpProfB);
				const cxB = lerp(pB.inX, pB.outX, .52);
				const czB = lerp(pB.inZ, pB.outZ, .52) + st.zOffB * Math.pow(Math.max(0, sinP), .9) * scaleR;
				const cyB = st.yOffB * Math.pow(Math.max(0, sinP), .82) * scaleR;
				const hwB = st.wB * Math.pow(Math.max(0, sinP), .84) * scaleR;
				const cosT = Math.cos(st.tiltB), sinT = Math.sin(st.tiltB);
				posA.push(cxA - rxA * hwR, cyA - hwY, czA - rzA * hwR);
				posA.push(cxA + rxA * hwR, cyA + hwY, czA + rzA * hwR);
				posB.push(cxB, cyB - hwB * sinT, czB - hwB * cosT);
				posB.push(cxB, cyB + hwB * sinT, czB + hwB * cosT);
				uv.push(u, 0, u, 1);
				strandAttr.push(st.id, st.id);
			}
			for (let i = 0; i < uSegs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(posA, 3));
		geo.setAttribute("aMorphPos", new three.Float32BufferAttribute(posB, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aStrand", new three.Float32BufferAttribute(strandAttr, 1));
		setCompactIndex(geo, idx, posA.length / 3);
		setGeoBounds(geo, 0, .5 * scaleR, 1.8 * scaleR, 4.9 * scaleR);
		return geo;
	}
	function buildMorphingBladeGlowHaloGeo(rOut, innerRatio, arcRad, uSegs = 48) {
		const scaleR = rOut / 4.15;
		const posA = [];
		const posB = [];
		const uv = [];
		const aKind = [];
		const idx = [];
		const base0 = 0;
		for (let i = 0; i <= uSegs; i++) {
			const u = i / uSegs;
			const sinP = Math.sin(u * Math.PI);
			const env = Math.pow(Math.max(0, sinP), .55);
			const pA = evalDrawProfile(u, rOut, innerRatio, arcRad, _tmpProfA);
			const pB = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const dishA = .16 * Math.pow(Math.max(0, sinP), 1.05) * scaleR;
			const dishB = .08 * Math.pow(Math.max(0, sinP), 1.2) * scaleR;
			const dirAx = pA.outX - pA.inX, dirAz = pA.outZ - pA.inZ;
			const lenA = Math.hypot(dirAx, dirAz) || 1;
			const nxA = dirAx / lenA, nzA = dirAz / lenA;
			const padOutA = (.5 * env + .16) * scaleR;
			const padInA = (.28 * env + .08) * scaleR;
			const dirBx = pB.outX - pB.inX, dirBz = pB.outZ - pB.inZ;
			const lenB = Math.hypot(dirBx, dirBz) || 1;
			const nxB = dirBx / lenB, nzB = dirBz / lenB;
			const padOutB = (.48 * env + .15) * scaleR;
			const padInB = (.3 * env + .08) * scaleR;
			posA.push(pA.inX - nxA * padInA, dishA * .15, pA.inZ - nzA * padInA);
			posA.push(pA.outX + nxA * padOutA, dishA * .72, pA.outZ + nzA * padOutA);
			posB.push(pB.inX - nxB * padInB, dishB * .1, pB.inZ - nzB * padInB);
			posB.push(pB.outX + nxB * padOutB, dishB * .65, pB.outZ + nzB * padOutB);
			uv.push(u, 0, u, 1);
			aKind.push(0, 0);
		}
		for (let i = 0; i < uSegs; i++) {
			const a = base0 + i * 2;
			idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
		}
		const base1 = posA.length / 3;
		for (let i = 0; i <= uSegs; i++) {
			const u = i / uSegs;
			const sinP = Math.sin(u * Math.PI);
			const env = Math.pow(Math.max(0, sinP), .62);
			const pA = evalDrawProfile(u, rOut, innerRatio, arcRad, _tmpProfA);
			const pB = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const dishA = .16 * Math.pow(Math.max(0, sinP), 1.05) * scaleR;
			const dishB = .08 * Math.pow(Math.max(0, sinP), 1.2) * scaleR;
			const hHalfA = (.72 * env + .14) * scaleR;
			const hHalfB = (.74 * env + .14) * scaleR;
			const ax = lerp(pA.inX, pA.outX, .9), az = lerp(pA.inZ, pA.outZ, .9);
			const bx = lerp(pB.inX, pB.outX, .88), bz = lerp(pB.inZ, pB.outZ, .88);
			posA.push(ax, dishA * .5 - hHalfA, az, ax, dishA * .5 + hHalfA, az);
			posB.push(bx, dishB * .45 - hHalfB, bz, bx, dishB * .45 + hHalfB, bz);
			uv.push(u, 0, u, 1);
			aKind.push(1, 1);
		}
		for (let i = 0; i < uSegs; i++) {
			const a = base1 + i * 2;
			idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(posA, 3));
		geo.setAttribute("aMorphPos", new three.Float32BufferAttribute(posB, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aKind", new three.Float32BufferAttribute(aKind, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .2 * scaleR, 1.8 * scaleR, 6 * scaleR);
		return geo;
	}
	function buildMorphingUpperGlowHaloGeo(rOut, arcRad, uSegs = 48) {
		const scaleR = rOut / 4.15;
		const posA = [];
		const posB = [];
		const uv = [];
		const strandAttr = [];
		const idx = [];
		const strands = [{
			rOffA: 0,
			yOffA: .52,
			wRadA: .82,
			wYA: .14,
			zOffB: -.26,
			yOffB: .27,
			wB: .29,
			tiltB: .25,
			id: 0
		}, {
			rOffA: .32,
			yOffA: .62,
			wRadA: .38,
			wYA: .08,
			zOffB: -.46,
			yOffB: -.24,
			wB: .2,
			tiltB: -.25,
			id: 1
		}];
		for (let sIdx = 0; sIdx < strands.length; sIdx++) {
			const st = strands[sIdx];
			const base = posA.length / 3;
			for (let i = 0; i <= uSegs; i++) {
				const u = i / uSegs;
				const sinP = Math.sin(u * Math.PI);
				const swell = Math.pow(Math.max(0, sinP), .58) * (.62 + .56 * smoothstep(.22, .76, u));
				const thA = (u - .56) * arcRad * .96;
				const rBaseA = rOut * (.46 + .18 * Math.sin(u * Math.PI * .92)) + st.rOffA * scaleR;
				const cxA = Math.sin(thA) * rBaseA;
				const czA = Math.cos(thA) * rBaseA;
				const cyA = (st.yOffA + .12 * Math.sin(u * Math.PI) + .04 * Math.cos(u * Math.PI * 2)) * scaleR;
				const hwR = st.wRadA * swell * scaleR;
				const hwY = st.wYA * swell * scaleR;
				const rxA = Math.sin(thA), rzA = Math.cos(thA);
				const pB = evalFlightScytheProfile(.1 + u * .8, rOut, _tmpProfB);
				const cxB = lerp(pB.inX, pB.outX, .52);
				const czB = lerp(pB.inZ, pB.outZ, .52) + st.zOffB * Math.pow(Math.max(0, sinP), .9) * scaleR;
				const cyB = st.yOffB * Math.pow(Math.max(0, sinP), .82) * scaleR;
				const hwB = st.wB * Math.pow(Math.max(0, sinP), .82) * scaleR;
				const cosT = Math.cos(st.tiltB), sinT = Math.sin(st.tiltB);
				posA.push(cxA - rxA * hwR, cyA - hwY, czA - rzA * hwR);
				posA.push(cxA + rxA * hwR, cyA + hwY, czA + rzA * hwR);
				posB.push(cxB, cyB - hwB * sinT, czB - hwB * cosT);
				posB.push(cxB, cyB + hwB * sinT, czB + hwB * cosT);
				uv.push(u, 0, u, 1);
				strandAttr.push(st.id, st.id);
			}
			for (let i = 0; i < uSegs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(posA, 3));
		geo.setAttribute("aMorphPos", new three.Float32BufferAttribute(posB, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aStrand", new three.Float32BufferAttribute(strandAttr, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .5 * scaleR, 1.8 * scaleR, 5.4 * scaleR);
		return geo;
	}
	function buildCalligraphyForksGeo(rOut, arcRad, segs = 14) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const uv = [];
		const aFork = [];
		const idx = [];
		const forks = [
			{
				u0: .64,
				u1: 1,
				rDelta: .24,
				yDelta: .01,
				w: .11
			},
			{
				u0: .7,
				u1: 1.03,
				rDelta: -.18,
				yDelta: .01,
				w: .09
			},
			{
				u0: .54,
				u1: .88,
				rDelta: .18,
				yDelta: -.01,
				w: .082
			},
			{
				u0: .04,
				u1: .36,
				rDelta: -.14,
				yDelta: .01,
				w: .085
			},
			{
				u0: .1,
				u1: .44,
				rDelta: .16,
				yDelta: -.01,
				w: .078
			},
			{
				u0: .38,
				u1: .72,
				rDelta: .14,
				yDelta: .01,
				w: .072
			}
		];
		for (let f = 0; f < forks.length; f++) {
			const fk = forks[f];
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				const u = lerp(fk.u0, fk.u1, t);
				const th = (u - .56) * arcRad * .96;
				const spread = Math.pow(t, 1.45);
				const r = rOut * (.46 + .18 * Math.sin(clamp(u, 0, 1) * Math.PI * .92)) + fk.rDelta * spread * scaleR;
				const cy = (.52 + .12 * Math.sin(clamp(u, 0, 1) * Math.PI) + fk.yDelta * spread) * scaleR;
				const hw = fk.w * Math.sin(t * Math.PI) * scaleR;
				const rx = Math.sin(th), rz = Math.cos(th);
				pos.push(rx * (r - hw), cy, rz * (r - hw));
				pos.push(rx * (r + hw), cy, rz * (r + hw));
				uv.push(t, 0, t, 1);
				aFork.push(u, u);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aForkU", new three.Float32BufferAttribute(aFork, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .5 * scaleR, 1.6 * scaleR, 4.7 * scaleR);
		return geo;
	}
	function buildSwingSplashPetalsGeo(rOut, arcRad, count, seed) {
		const scaleR = rOut / 4.15;
		const rng = mulberry32(seed + 209);
		const pos = [];
		const uv = [];
		const aOrigin = [];
		const aVel = [];
		const aLife = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const uc = clamp(.24 + Math.pow(k / Math.max(1, count - 1), .72) * .74 + (rng() - .5) * .04, .18, .97);
			const p = evalDrawProfile(uc, rOut, .25, arcRad, _tmpProfA);
			const radFrac = k % 5 === 0 && uc > .5 && uc < .78 ? 1.03 + rng() * .12 : .12 + rng() * .62;
			const ox = lerp(p.inX, p.outX, radFrac);
			const oz = lerp(p.inZ, p.outZ, radFrac);
			const oy = (.06 + rng() * .22) * scaleR;
			const tx = Math.cos(p.th);
			const tz = -Math.sin(p.th);
			const rx = Math.sin(p.th);
			const rz = Math.cos(p.th);
			const spdTang = (3.4 + rng() * 3.6) * scaleR;
			const spdRad = (.55 + rng() * 1.15) * scaleR;
			const vx = tx * spdTang + rx * spdRad;
			const vz = tz * spdTang + rz * spdRad;
			const vy = (rng() - .45) * .08 * scaleR;
			const hLen = Math.hypot(vx, vz) || 1;
			const fx = vx / hLen, fz = vz / hLen;
			const px = -fz, pz = fx;
			const slightBank = (rng() - .5) * .06;
			const birthDelay = uc * .088;
			const lifeSpan = .13 + rng() * .09;
			const shapeKind = rng();
			const len = (shapeKind < .42 ? .15 + rng() * .13 : .28 + rng() * .26) * scaleR;
			const wid = (shapeKind < .42 ? .095 + rng() * .07 : .075 + rng() * .06) * scaleR;
			const seedVal = rng();
			const base = pos.length / 3;
			const corners = [
				[-.5, -.5],
				[.5, -.5],
				[.5, .5],
				[-.5, .5]
			];
			const uvs = [
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			];
			for (let j = 0; j < 4; j++) {
				const lx = corners[j][0] * len;
				const lw = corners[j][1] * wid;
				pos.push(fx * lx + px * lw, lw * slightBank, fz * lx + pz * lw);
				uv.push(uvs[j][0], uvs[j][1]);
				aOrigin.push(ox, oy, oz);
				aVel.push(vx, vy, vz);
				aLife.push(birthDelay, lifeSpan, seedVal);
			}
			idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aOrigin", new three.Float32BufferAttribute(aOrigin, 3));
		geo.setAttribute("aVel", new three.Float32BufferAttribute(aVel, 3));
		geo.setAttribute("aLife", new three.Float32BufferAttribute(aLife, 3));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .4 * scaleR, 2 * scaleR, 6.2 * scaleR);
		return geo;
	}
	function buildOriginAirScarGeo(rOut, segs = 44) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const uv = [];
		const idx = [];
		const span = Math.PI * .76;
		for (let i = 0; i <= segs; i++) {
			const u = i / segs;
			const sinP = Math.sin(u * Math.PI);
			const th = (u - .5) * span;
			const sinT = Math.sin(th), cosT = Math.cos(th);
			const rOuter = (3.95 + .25 * Math.pow(sinP, .65)) * scaleR;
			const rInner = rOuter - .88 * Math.pow(sinP, .72) * scaleR;
			const yLift = .14 * Math.pow(sinP, 1.1) * scaleR;
			pos.push(sinT * rInner, yLift - .06 * scaleR, cosT * rInner);
			pos.push(sinT * rOuter, yLift + .06 * scaleR, cosT * rOuter);
			uv.push(u, 0, u, 1);
		}
		for (let i = 0; i < segs; i++) {
			const a = i * 2;
			idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		setCompactIndex(geo, idx, pos.length / 3);
		setGeoBounds(geo, 0, .15 * scaleR, 2.2 * scaleR, 5.4 * scaleR);
		return geo;
	}
	function buildFlightLeadingLipGeo(rOut, uSegs = 48) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const uv = [];
		const idx = [];
		const lips = [{
			yOut: 0,
			yBack: .34,
			zPush: .24,
			zPull: -.42
		}, {
			yOut: 0,
			yBack: -.32,
			zPush: .24,
			zPull: -.42
		}];
		for (let l = 0; l < lips.length; l++) {
			const lp = lips[l];
			const base = pos.length / 3;
			for (let i = 0; i <= uSegs; i++) {
				const u = i / uSegs;
				const sinP = Math.sin(u * Math.PI);
				const env = Math.pow(Math.max(0, sinP), .78);
				const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
				pos.push(p.outX * (1 - .03 * env), lp.yBack * env * scaleR, p.outZ + lp.zPull * env * scaleR);
				pos.push(p.outX * (1 + .02 * env), lp.yOut, p.outZ + lp.zPush * env * scaleR);
				uv.push(u, 0, u, 1);
			}
			for (let i = 0; i < uSegs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 2.4 * scaleR, 4.8 * scaleR);
		return geo;
	}
	function buildSwallowtailWakeGeo(rOut, uSegs = 36, sSegs = 10) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const uv = [];
		const aAnchor = [];
		const aWakeMeta = [];
		const idx = [];
		const sheets = [{ camber: .14 }, { camber: -.12 }];
		for (let sh = 0; sh < sheets.length; sh++) {
			const camberSign = sheets[sh].camber;
			const base = pos.length / 3;
			for (let j = 0; j <= sSegs; j++) {
				const s = j / sSegs;
				for (let i = 0; i <= uSegs; i++) {
					const u = i / uSegs;
					const uSpan = .14 + u * .72;
					const p = evalFlightScytheProfile(uSpan, rOut, _tmpProfB);
					const sinP = Math.sin(u * Math.PI);
					const shoulderL = Math.exp(-Math.pow((u - .27) / .14, 2));
					const shoulderR = Math.exp(-Math.pow((u - .73) / .14, 2));
					const tailLenScale = clamp(Math.pow(Math.max(0, sinP), 1.45) * .52 + (shoulderL + shoulderR) * .56, 0, 1.04) * Math.pow(Math.max(0, sinP), .92);
					const dishB = .08 * Math.pow(Math.max(0, Math.sin(uSpan * Math.PI)), 1.2) * scaleR;
					const ax = lerp(p.inX, p.outX, .3);
					const az = lerp(p.inZ, p.outZ, .3);
					const ay = dishB * (.3 - .45);
					pos.push(u, s, 0);
					uv.push(u, s);
					aAnchor.push(ax, ay, az);
					aWakeMeta.push(tailLenScale, sinP, camberSign * scaleR);
				}
			}
			const stride = uSegs + 1;
			for (let j = 0; j < sSegs; j++) for (let i = 0; i < uSegs; i++) {
				const a = base + j * stride + i;
				const b = a + 1;
				const c = a + stride + 1;
				const d = a + stride;
				idx.push(a, d, b, b, d, c);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aAnchor", new three.Float32BufferAttribute(aAnchor, 3));
		geo.setAttribute("aWakeMeta", new three.Float32BufferAttribute(aWakeMeta, 3));
		setCompactIndex(geo, idx, pos.length / 3);
		setGeoBounds(geo, 0, 0, 0, 8.5 * scaleR);
		return geo;
	}
	function buildVortexRibbonsGeo(rOut, sSegs = 18) {
		const scaleR = rOut / 4.15;
		const ribbons = [
			{
				u: .26,
				yBias: .14,
				twistSign: 1,
				lagMul: .96,
				width: .23,
				phase: .2
			},
			{
				u: .4,
				yBias: -.1,
				twistSign: -1,
				lagMul: .76,
				width: .19,
				phase: 1.6
			},
			{
				u: .6,
				yBias: .12,
				twistSign: 1,
				lagMul: .74,
				width: .19,
				phase: 3.1
			},
			{
				u: .74,
				yBias: -.14,
				twistSign: -1,
				lagMul: .94,
				width: .23,
				phase: 4.5
			}
		];
		const pos = [];
		const uv = [];
		const aAnchor = [];
		const aRibMeta = [];
		const idx = [];
		for (let r = 0; r < ribbons.length; r++) {
			const rb = ribbons[r];
			const p = evalFlightScytheProfile(rb.u, rOut, _tmpProfB);
			const ax = lerp(p.inX, p.outX, .28);
			const az = lerp(p.inZ, p.outZ, .28);
			const ay = rb.yBias * scaleR;
			const base = pos.length / 3;
			for (let i = 0; i <= sSegs; i++) {
				const s = i / sSegs;
				pos.push(s, -1, r);
				pos.push(s, 1, r);
				uv.push(s, 0, s, 1);
				aAnchor.push(ax, ay, az, ax, ay, az);
				aRibMeta.push(rb.twistSign, rb.lagMul, rb.width * scaleR, rb.phase);
				aRibMeta.push(rb.twistSign, rb.lagMul, rb.width * scaleR, rb.phase);
			}
			for (let i = 0; i < sSegs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aAnchor", new three.Float32BufferAttribute(aAnchor, 3));
		geo.setAttribute("aRibMeta", new three.Float32BufferAttribute(aRibMeta, 4));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 0, 8.5 * scaleR);
		return geo;
	}
	function buildEdgeFilamentsGeo(rOut, seed, segs = 18) {
		const scaleR = rOut / 4.15;
		const rng = mulberry32(seed + 313);
		const count = 10;
		const pos = [];
		const uv = [];
		const aMeta = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const uStart = .08 + k / count * .54 + rng() * .06;
			const uSpan = .2 + rng() * .18;
			const uEnd = Math.min(.93, uStart + uSpan);
			const ySign = (k % 2 === 0 ? 1 : -1) * (.07 + rng() * .07) * scaleR;
			const chordFrac = .62 + rng() * .3;
			const wMax = (.112 + rng() * .055) * scaleR;
			const phase = rng() * 6.283;
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				const u = lerp(uStart, uEnd, t);
				const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
				const env = Math.sin(t * Math.PI);
				const sinU = Math.sin(u * Math.PI);
				const wave = Math.sin(t * Math.PI * 2.5 + phase) * .045 * env * scaleR;
				const cx = lerp(p.inX, p.outX, chordFrac) + wave * .4;
				const cz = lerp(p.inZ, p.outZ, chordFrac) + wave * .3;
				const cy = ySign * sinU * env + Math.cos(t * Math.PI * 3 + phase) * .025 * env * scaleR;
				const hw = wMax * env;
				pos.push(cx, cy - hw * .55, cz - hw * .8);
				pos.push(cx, cy + hw * .55, cz + hw * .8);
				uv.push(t, 0, t, 1);
				aMeta.push(u, phase, u, phase);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aMeta", new three.Float32BufferAttribute(aMeta, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 2.6 * scaleR, 4.8 * scaleR);
		return geo;
	}
	function buildVelocitySliversGeo(rOut, count, seed) {
		const scaleR = rOut / 4.15;
		const rng = mulberry32(seed + 419);
		const pos = [];
		const uv = [];
		const aAnchor = [];
		const aSpec = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const u = .16 + rng() * .68;
			const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const chordFrac = .14 + rng() * .6;
			const ax = lerp(p.inX, p.outX, chordFrac);
			const az = lerp(p.inZ, p.outZ, chordFrac);
			const ay = (rng() - .5) * .46 * Math.sin(u * Math.PI) * scaleR;
			const phase = rng();
			const speedMul = .75 + rng() * .75;
			const len = (.72 + rng() * 1.06) * scaleR;
			const wid = (.082 + rng() * .086) * scaleR;
			for (let pl = 0; pl < 2; pl++) {
				const base = pos.length / 3;
				const c0 = pl === 0 ? [wid, 0] : [0, wid];
				pos.push(-c0[0], -c0[1], -.5 * len);
				pos.push(c0[0], c0[1], -.5 * len);
				pos.push(c0[0], c0[1], .5 * len);
				pos.push(-c0[0], -c0[1], .5 * len);
				uv.push(0, 0, 1, 0, 1, 1, 0, 1);
				for (let v = 0; v < 4; v++) {
					aAnchor.push(ax, ay, az);
					aSpec.push(phase, speedMul, len, wid);
				}
				idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aAnchor", new three.Float32BufferAttribute(aAnchor, 3));
		geo.setAttribute("aSpec", new three.Float32BufferAttribute(aSpec, 4));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 0, 0, 8.5 * scaleR);
		return geo;
	}
	function buildFinaleDecompVeilGeo(rOut, uSegs = 42) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const uv = [];
		const aDir = [];
		const idx = [];
		for (let i = 0; i <= uSegs; i++) {
			const u = i / uSegs;
			const sinP = Math.sin(u * Math.PI);
			const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const dx = Math.sin(p.th) * .42;
			const dz = Math.cos(p.th) * .92;
			const len = Math.hypot(dx, dz) || 1;
			const nx = dx / len, nz = dz / len;
			const yLift = .16 * Math.pow(sinP, 1.1) * scaleR;
			pos.push(p.inX, yLift - .1 * sinP * scaleR, p.inZ);
			pos.push(p.outX, yLift + .12 * sinP * scaleR, p.outZ);
			uv.push(u, 0, u, 1);
			aDir.push(nx, .12, nz, nx, .12, nz);
		}
		for (let i = 0; i < uSegs; i++) {
			const a = i * 2;
			idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aDir", new three.Float32BufferAttribute(aDir, 3));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .2 * scaleR, 2.8 * scaleR, 5.8 * scaleR);
		return geo;
	}
	function buildFinaleFragmentsGeo(rOut, silkCount, fragS = 18, silkS = 20) {
		const scaleR = rOut / 4.15;
		const pos = [];
		const off = [];
		const uv = [];
		const aBand = [];
		const aExtra = [];
		const idx = [];
		const bladeBands = [
			{
				u0: .05,
				u1: .34,
				chordMul: .84,
				yOff: -.04,
				delay: .015,
				life: .25,
				driftZ: .85,
				yLift: -.18,
				phase: .4
			},
			{
				u0: .35,
				u1: .65,
				chordMul: .96,
				yOff: .04,
				delay: 0,
				life: .27,
				driftZ: 1.18,
				yLift: .22,
				phase: 1.7
			},
			{
				u0: .66,
				u1: .95,
				chordMul: .84,
				yOff: -.02,
				delay: .022,
				life: .24,
				driftZ: .88,
				yLift: -.12,
				phase: 3
			}
		];
		const addRibbonBand = (cfg, bandType, segs) => {
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				const u = lerp(cfg.u0, cfg.u1, t);
				const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
				const midX = lerp(p.inX, p.outX, .56);
				const midZ = lerp(p.inZ, p.outZ, .56) + (cfg.zOff || 0) * scaleR;
				const midY = (cfg.yOff || 0) * scaleR;
				const dx = (p.outX - p.inX) * .5 * cfg.chordMul;
				const dz = (p.outZ - p.inZ) * .5 * cfg.chordMul;
				const dy = (bandType === 0 ? .16 : .1) * scaleR;
				pos.push(midX, midY, midZ, midX, midY, midZ);
				off.push(-dx, -dy, -dz, dx, dy, dz);
				uv.push(t, 0, t, 1);
				aBand.push(bandType, cfg.delay, cfg.life, cfg.driftZ * scaleR);
				aBand.push(bandType, cfg.delay, cfg.life, cfg.driftZ * scaleR);
				aExtra.push(u, cfg.yLift * scaleR, cfg.phase, 0);
				aExtra.push(u, cfg.yLift * scaleR, cfg.phase, 0);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		};
		for (let b = 0; b < bladeBands.length; b++) addRibbonBand(bladeBands[b], 0, fragS);
		const allSilks = [
			{
				u0: .1,
				u1: .48,
				chordMul: .36,
				zOff: -.25,
				yOff: .34,
				delay: .04,
				life: .3,
				driftZ: 1.42,
				yLift: .48,
				phase: .8
			},
			{
				u0: .52,
				u1: .9,
				chordMul: .36,
				zOff: -.28,
				yOff: -.26,
				delay: .05,
				life: .29,
				driftZ: 1.38,
				yLift: -.34,
				phase: 2.1
			},
			{
				u0: .22,
				u1: .78,
				chordMul: .34,
				zOff: -.62,
				yOff: .14,
				delay: .07,
				life: .32,
				driftZ: 1.62,
				yLift: .32,
				phase: 3.5
			},
			{
				u0: .06,
				u1: .36,
				chordMul: .34,
				zOff: -.52,
				yOff: -.18,
				delay: .06,
				life: .28,
				driftZ: 1.15,
				yLift: -.24,
				phase: 4.9
			},
			{
				u0: .64,
				u1: .94,
				chordMul: .34,
				zOff: -.54,
				yOff: .28,
				delay: .08,
				life: .28,
				driftZ: 1.22,
				yLift: .38,
				phase: 5.7
			}
		];
		const sc = Math.min(silkCount, allSilks.length);
		for (let s = 0; s < sc; s++) addRibbonBand(allSilks[s], 1, silkS);
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("normal", new three.Float32BufferAttribute(off, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aBand", new three.Float32BufferAttribute(aBand, 4));
		geo.setAttribute("aExtra", new three.Float32BufferAttribute(aExtra, 4));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .2 * scaleR, 3.2 * scaleR, 7.2 * scaleR);
		return geo;
	}
	function buildFinaleBrushPetalsGeo(rOut, count, seed, segs = 5) {
		const scaleR = rOut / 4.15;
		const rng = mulberry32(seed + 523);
		const pos = [];
		const uv = [];
		const aAnchor = [];
		const aDrift = [];
		const aTiming = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const uc = clamp(.06 + k / Math.max(1, count - 1) * .88 + (rng() - .5) * .03, .05, .95);
			const p = evalFlightScytheProfile(uc, rOut, _tmpProfB);
			const cFrac = .22 + rng() * .72;
			const ax = lerp(p.inX, p.outX, cFrac);
			const az = lerp(p.inZ, p.outZ, cFrac);
			const ay = (rng() - .5) * .42 * scaleR;
			const pNext = evalFlightScytheProfile(Math.min(.99, uc + .02), rOut, {});
			const pPrev = evalFlightScytheProfile(Math.max(.01, uc - .02), rOut, {});
			const tangX = pNext.outX - pPrev.outX;
			const tangZ = pNext.outZ - pPrev.outZ;
			const tangYaw = Math.atan2(-tangZ, tangX) + (rng() - .5) * .24;
			const petalLen = (.58 + rng() * .64) * scaleR;
			const petalWid = (.048 + rng() * .052) * scaleR;
			const vx = ((uc < .5 ? -1 : 1) * (.72 + rng() * 1.15) + Math.sin(p.th) * .45) * scaleR;
			const vz = (1.75 + rng() * 1.95) * scaleR;
			const vy = (rng() - .3) * 1.25 * scaleR;
			const delay = .02 + rng() * .1;
			const life = .2 + rng() * .14;
			const rollSpd = (rng() - .5) * 2.2;
			const seedVal = rng();
			const arcSpan = three.MathUtils.degToRad(44);
			const rArc = petalLen / arcSpan;
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				const a = (t - .5) * arcSpan;
				const w = petalWid * Math.pow(Math.sin(t * Math.PI), .78);
				const cx = Math.sin(a) * rArc;
				const cz = (Math.cos(a) - Math.cos(arcSpan * .5)) * rArc;
				pos.push(cx, -w * .22, cz - w * .5);
				pos.push(cx, w * .22, cz + w * .5);
				uv.push(t, 0, t, 1);
				for (let m = 0; m < 2; m++) {
					aAnchor.push(ax, ay, az);
					aDrift.push(vx, vy, vz, tangYaw);
					aTiming.push(delay, life, rollSpd, seedVal);
				}
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aAnchor", new three.Float32BufferAttribute(aAnchor, 3));
		geo.setAttribute("aDrift", new three.Float32BufferAttribute(aDrift, 4));
		geo.setAttribute("aTiming", new three.Float32BufferAttribute(aTiming, 4));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .2 * scaleR, 3.5 * scaleR, 7.8 * scaleR);
		return geo;
	}
	function buildFinaleAuraDustGeo(rOut, count, seed) {
		const scaleR = rOut / 4.15;
		const rng = mulberry32(seed + 641);
		const pos = [];
		const uv = [];
		const aAnchor = [];
		const aTang = [];
		const aDrift = [];
		const aTiming = [];
		const idx = [];
		for (let k = 0; k < count; k++) {
			const u = .05 + rng() * .9;
			const p = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const pN = evalFlightScytheProfile(Math.min(.99, u + .02), rOut, {});
			const pP = evalFlightScytheProfile(Math.max(.01, u - .02), rOut, {});
			const tx = pN.outX - pP.outX;
			const tz = pN.outZ - pP.outZ;
			const tLen = Math.hypot(tx, tz) || 1;
			const wingSign = u < .5 ? -1 : 1;
			const cFrac = -.15 + rng() * 1.18;
			const ax = lerp(p.inX, p.outX, cFrac);
			const az = lerp(p.inZ, p.outZ, cFrac) - rng() * .55 * scaleR;
			const ay = (rng() - .42) * .95 * scaleR;
			const isStar = k % 3 === 0 ? 1 : 0;
			const sizeA = isStar ? (.31 + rng() * .26) * scaleR : (.36 + rng() * .4) * scaleR;
			const sizeB = isStar ? sizeA : (.095 + rng() * .072) * scaleR;
			const vx = wingSign * (.48 + rng() * .9) * scaleR;
			const vy = (.35 + rng() * 1.05) * scaleR;
			const vz = (1.35 + rng() * 1.75) * scaleR;
			const vLen = Math.hypot(vx, vy, vz) || 1;
			const delay = .04 + rng() * .15;
			const life = .18 + rng() * .17;
			const fx = vx / vLen * .78 + tx / tLen * wingSign * .22;
			const fy = vy / vLen * .78 + .14 * .22;
			const fz = vz / vLen * .78 + tz / tLen * wingSign * .22;
			const fLen = Math.hypot(fx, fy, fz) || 1;
			const base = pos.length / 3;
			const corners = [
				[-.5, -.5],
				[.5, -.5],
				[.5, .5],
				[-.5, .5]
			];
			const uvs = [
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			];
			for (let j = 0; j < 4; j++) {
				pos.push(corners[j][0], corners[j][1], 0);
				uv.push(uvs[j][0], uvs[j][1]);
				aAnchor.push(ax, ay, az);
				aTang.push(fx / fLen, fy / fLen, fz / fLen);
				aDrift.push(vx, vy, vz, isStar);
				aTiming.push(delay, life, sizeA, sizeB);
			}
			idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aAnchor", new three.Float32BufferAttribute(aAnchor, 3));
		geo.setAttribute("aTang", new three.Float32BufferAttribute(aTang, 3));
		geo.setAttribute("aDrift", new three.Float32BufferAttribute(aDrift, 4));
		geo.setAttribute("aTiming", new three.Float32BufferAttribute(aTiming, 4));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, .4 * scaleR, 3.5 * scaleR, 8.2 * scaleR);
		return geo;
	}
	function buildHitCleaveFlashGeo() {
		const pos = [], uv = [], aSlot = [], idx = [];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) {
			const planes = [
				{
					rx: 4.28,
					ry: 2.15,
					rotZ: -.26,
					rotY: 0,
					rotX: 0
				},
				{
					rx: 3.6,
					ry: 1.8,
					rotZ: -.26,
					rotY: 0,
					rotX: 1.42
				},
				{
					rx: 3.36,
					ry: 1.71,
					rotZ: -.26,
					rotY: .92,
					rotX: .12
				}
			];
			for (let p = 0; p < planes.length; p++) {
				const pl = planes[p];
				const base = pos.length / 3;
				const cz = Math.cos(pl.rotZ), sz = Math.sin(pl.rotZ);
				const cy = Math.cos(pl.rotY), sy = Math.sin(pl.rotY);
				const cx = Math.cos(pl.rotX), sx = Math.sin(pl.rotX);
				const pts = [
					[-pl.rx, -pl.ry],
					[pl.rx, -pl.ry],
					[pl.rx, pl.ry],
					[-pl.rx, pl.ry]
				];
				const uvs = [
					[0, 0],
					[1, 0],
					[1, 1],
					[0, 1]
				];
				for (let j = 0; j < 4; j++) {
					const x0 = pts[j][0] * cz - pts[j][1] * sz;
					const y0 = pts[j][0] * sz + pts[j][1] * cz;
					const y1 = y0 * cx, z1 = y0 * sx;
					const x2 = x0 * cy + z1 * sy;
					const z2 = -x0 * sy + z1 * cy;
					pos.push(x2, y1, z2);
					uv.push(uvs[j][0], uvs[j][1]);
					aSlot.push(slot);
				}
				idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6, 16);
		return geo;
	}
	function buildHitRiftCutGeo(segs = 10) {
		const pos = [], uv = [], aSlot = [], idx = [];
		const halfSpan = 1.68;
		const halfWid = .22;
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) {
			const tilts = [0, Math.PI * .5];
			for (let t = 0; t < tilts.length; t++) {
				const base = pos.length / 3;
				const ct = Math.cos(tilts[t]), st = Math.sin(tilts[t]);
				for (let i = 0; i <= segs; i++) {
					const u = i / segs;
					const s = u * 2 - 1;
					const x = s * halfSpan;
					const zBow = (1 - s * s) * .42;
					const w = halfWid * Math.pow(Math.max(0, 1 - s * s), .68);
					pos.push(x, -w * ct, zBow - w * st);
					pos.push(x, w * ct, zBow + w * st);
					uv.push(u, 0, u, 1);
					aSlot.push(slot, slot);
				}
				for (let i = 0; i < segs; i++) {
					const a = base + i * 2;
					idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
				}
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6, 16);
		return geo;
	}
	function buildHitExitLanceGeo(segs = 10) {
		const pos = [], uv = [], aSlot = [], aPlume = [], idx = [];
		const flares = [
			{
				ax: 0,
				ay: .02,
				len: 3.6,
				wid: .27,
				bendX: .22,
				bendY: .08,
				roll: -.26,
				delay: 0,
				phase: .3
			},
			{
				ax: -.34,
				ay: .14,
				len: 3.1,
				wid: .22,
				bendX: -.92,
				bendY: .42,
				roll: .45,
				delay: .01,
				phase: 1.4
			},
			{
				ax: .38,
				ay: -.14,
				len: 3.2,
				wid: .23,
				bendX: .96,
				bendY: -.36,
				roll: -.78,
				delay: .008,
				phase: 2.5
			},
			{
				ax: -.18,
				ay: -.26,
				len: 2.7,
				wid: .2,
				bendX: -.48,
				bendY: -.74,
				roll: 1.12,
				delay: .016,
				phase: 3.7
			},
			{
				ax: .2,
				ay: .28,
				len: 2.8,
				wid: .2,
				bendX: .52,
				bendY: .78,
				roll: -1.18,
				delay: .015,
				phase: 4.8
			},
			{
				ax: -.62,
				ay: -.06,
				len: 2.45,
				wid: .18,
				bendX: -1.35,
				bendY: -.18,
				roll: .12,
				delay: .022,
				phase: 5.4
			},
			{
				ax: .64,
				ay: .08,
				len: 2.5,
				wid: .18,
				bendX: 1.4,
				bendY: .2,
				roll: -.48,
				delay: .02,
				phase: 6
			},
			{
				ax: -.12,
				ay: .36,
				len: 2.25,
				wid: .17,
				bendX: -.28,
				bendY: .92,
				roll: 1.45,
				delay: .025,
				phase: 2.1
			},
			{
				ax: .14,
				ay: -.36,
				len: 2.2,
				wid: .17,
				bendX: .32,
				bendY: -.88,
				roll: -1.48,
				delay: .026,
				phase: 4.1
			}
		];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) for (let k = 0; k < flares.length; k++) {
			const fl = flares[k];
			const cr = Math.cos(fl.roll), sr = Math.sin(fl.roll);
			const base = pos.length / 3;
			for (let i = 0; i <= segs; i++) {
				const v = i / segs;
				const curve = Math.pow(v, 1.5);
				const cx = fl.ax * (.2 + .8 * v) + fl.bendX * curve;
				const cy = fl.ay * (.2 + .8 * v) + fl.bendY * curve;
				const cz = .06 + v * fl.len;
				const w = fl.wid * Math.pow(Math.sin(Math.pow(v, .55) * Math.PI), .92) * (1 - .35 * v);
				const wx = cr * w, wy = sr * w;
				const camX = -sr * w * .24, camY = cr * w * .24;
				pos.push(cx - wx, cy - wy, cz);
				pos.push(cx + camX, cy + camY, cz + .04 * (1 - v));
				pos.push(cx + wx, cy + wy, cz);
				uv.push(v, 0, v, .5, v, 1);
				aSlot.push(slot, slot, slot);
				aPlume.push(fl.delay, fl.phase, fl.delay, fl.phase, fl.delay, fl.phase);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 3;
				idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
				idx.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setAttribute("aPlume", new three.Float32BufferAttribute(aPlume, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6.5, 16);
		return geo;
	}
	function buildHitShockArcsGeo(segs = 20) {
		const pos = [], aThick = [], uv = [], aSlot = [], aRing = [], idx = [];
		const arcs = [
			{
				r0: .48,
				w: .22,
				span: 3.05,
				aOff: -.25,
				tiltX: .18,
				tiltY: .1,
				zOff: .25,
				delay: 0
			},
			{
				r0: .58,
				w: .2,
				span: 2.7,
				aOff: 2.85,
				tiltX: -.22,
				tiltY: -.14,
				zOff: .65,
				delay: .022
			},
			{
				r0: .44,
				w: .18,
				span: 2.5,
				aOff: 1.15,
				tiltX: .52,
				tiltY: .34,
				zOff: .95,
				delay: .044
			},
			{
				r0: .38,
				w: .16,
				span: 2.35,
				aOff: -1.75,
				tiltX: -.46,
				tiltY: -.3,
				zOff: 1.35,
				delay: .062
			}
		];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) for (let r = 0; r < arcs.length; r++) {
			const ar = arcs[r];
			const base = pos.length / 3;
			const cx = Math.cos(ar.tiltX), sx = Math.sin(ar.tiltX);
			const cy = Math.cos(ar.tiltY), sy = Math.sin(ar.tiltY);
			const rotPt = (x0, y0, z0) => {
				const y1 = y0 * cx - z0 * sx;
				const z1 = y0 * sx + z0 * cx;
				return [
					x0 * cy + z1 * sy,
					y1,
					-x0 * sy + z1 * cy
				];
			};
			for (let i = 0; i <= segs; i++) {
				const u = i / segs;
				const sinU = Math.sin(u * Math.PI);
				const a = ar.aOff + (u - .5) * ar.span;
				const ca = Math.cos(a), sa = Math.sin(a);
				const halfW = ar.w * .52 * Math.pow(sinU, .72);
				const cPt = rotPt(ca * ar.r0 * 1.15, sa * ar.r0 * .85, 0);
				const inPt = rotPt(ca * (ar.r0 - halfW) * 1.15, sa * (ar.r0 - halfW) * .85, -.11 * sinU);
				const outPt = rotPt(ca * (ar.r0 + halfW) * 1.15, sa * (ar.r0 + halfW) * .85, .06 * sinU);
				pos.push(cPt[0], cPt[1], cPt[2] + ar.zOff);
				aThick.push(inPt[0] - cPt[0], inPt[1] - cPt[1], inPt[2] - cPt[2]);
				pos.push(cPt[0], cPt[1], cPt[2] + ar.zOff);
				aThick.push(outPt[0] - cPt[0], outPt[1] - cPt[1], outPt[2] - cPt[2]);
				uv.push(u, 0, u, 1);
				aSlot.push(slot, slot);
				aRing.push(r, ar.delay, r, ar.delay);
			}
			for (let i = 0; i < segs; i++) {
				const a = base + i * 2;
				idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("aThick", new three.Float32BufferAttribute(aThick, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setAttribute("aRing", new three.Float32BufferAttribute(aRing, 2));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6.5, 16);
		return geo;
	}
	function buildHitSoftSmokeGeo(countPerSlot, seed) {
		const rng = mulberry32(seed + 733);
		const pos = [], uv = [], aSlot = [], aCloud = [], aMeta = [], idx = [];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) for (let k = 0; k < countPerSlot; k++) {
			const ang = k / countPerSlot * Math.PI * 2 + rng() * .55;
			const radSpd = 1 + rng() * 1.65;
			const vx = Math.cos(ang) * radSpd;
			const vy = Math.sin(ang) * radSpd * .68 + .3;
			const vz = .8 + rng() * 2.4;
			const sz = .44 + rng() * .4;
			const delay = .04 + rng() * .1;
			const spin = (rng() - .5) * 1.2;
			const seedVal = rng();
			const base = pos.length / 3;
			const octR = .488 / Math.cos(Math.PI / 8);
			for (let j = 0; j < 8; j++) {
				const oa = (j + .5) * (Math.PI * .25);
				const ox = Math.cos(oa) * octR;
				const oy = Math.sin(oa) * octR;
				pos.push(ox, oy, 0);
				uv.push(.5 + ox, .5 + oy);
				aSlot.push(slot);
				aCloud.push(vx, vy, vz, sz);
				aMeta.push(delay, spin, seedVal);
			}
			for (let j = 1; j < 7; j++) idx.push(base, base + j, base + j + 1);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setAttribute("aCloud", new three.Float32BufferAttribute(aCloud, 4));
		geo.setAttribute("aMeta", new three.Float32BufferAttribute(aMeta, 3));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6.5, 16);
		return geo;
	}
	function buildHitSparksGeo(countPerSlot, seed) {
		const rng = mulberry32(seed + 827);
		const pos = [], uv = [], aSlot = [], aVel = [], aSpec = [], idx = [];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) for (let k = 0; k < countPerSlot; k++) {
			const isCleaveSpray = k < Math.floor(countPerSlot * .35);
			let vx, vy, vz;
			if (isCleaveSpray) {
				vx = (k % 2 === 0 ? 1 : -1) * (4.5 + rng() * 6.5);
				vy = (rng() - .5) * 2.8;
				vz = (rng() - .15) * 3.5;
			} else {
				const ang = rng() * Math.PI * 2;
				const cone = .25 + rng() * .95;
				const spd = 6.2 + rng() * 8.5;
				vx = Math.cos(ang) * cone * spd * .62;
				vy = Math.sin(ang) * cone * spd * .52 + .6;
				vz = spd * .95;
			}
			const len = .56 + rng() * .84;
			const wid = .08 + rng() * .08;
			const life = .34 + rng() * .24;
			const seedVal = rng();
			const base = pos.length / 3;
			const corners = [
				[-.5, -.5],
				[.5, -.5],
				[.5, .5],
				[-.5, .5]
			];
			const uvs = [
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			];
			for (let j = 0; j < 4; j++) {
				pos.push(corners[j][0], corners[j][1], 0);
				uv.push(uvs[j][0], uvs[j][1]);
				aSlot.push(slot);
				aVel.push(vx, vy, vz, life);
				aSpec.push(len, wid, seedVal);
			}
			idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setAttribute("aVel", new three.Float32BufferAttribute(aVel, 4));
		geo.setAttribute("aSpec", new three.Float32BufferAttribute(aSpec, 3));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6.5, 16);
		return geo;
	}
	function buildHitMicroArcsGeo(seed, boltsPerSlot = 8, segs = 11) {
		const rng = mulberry32(seed + 947);
		const pos = [], uv = [], aSlot = [], aPhase = [], idx = [];
		for (let slot = 0; slot < MAX_HIT_BURSTS; slot++) for (let a = 0; a < boltsPerSlot; a++) {
			const ang = a / boltsPerSlot * Math.PI * 2 + (rng() - .5) * .3;
			const elev = (rng() - .48) * .72;
			const dirX = Math.cos(ang) * Math.cos(elev);
			const dirY = Math.sin(elev);
			const dirZ = Math.sin(ang) * Math.cos(elev) * .45 + .65;
			const dLen = Math.hypot(dirX, dirY, dirZ) || 1;
			const dx = dirX / dLen, dy = dirY / dLen, dz = dirZ / dLen;
			const p1x = -dz, p1z = dx;
			const p1l = Math.hypot(p1x, p1z) || 1;
			const u1x = p1x / p1l, u1y = 0, u1z = p1z / p1l;
			const u2x = dy * u1z - dz * u1y, u2y = dz * u1x - dx * u1z, u2z = dx * u1y - dy * u1x;
			const boltLen = 1.15 + rng() * .9;
			const phase = rng() * 6.283;
			const wRoot = .104 + rng() * .044;
			const curveAmp = (.14 + rng() * .1) * (a % 2 === 0 ? 1 : -1);
			for (let pl = 0; pl < 2; pl++) {
				const base = pos.length / 3;
				const wx = pl === 0 ? u1x : u2x;
				const wy = pl === 0 ? u1y : u2y;
				const wz = pl === 0 ? u1z : u2z;
				for (let i = 0; i <= segs; i++) {
					const t = i / segs;
					const env = Math.sin(t * Math.PI);
					const k1 = Math.sin(t * Math.PI * 1.8 + phase) * curveAmp * env + Math.sin(t * Math.PI * 6.5 + phase) * .038 * env;
					const k2 = Math.cos(t * Math.PI * 2.2 + phase) * curveAmp * .62 * env;
					const dist = .14 + t * boltLen;
					const cx = dx * dist + u1x * k1 + u2x * k2;
					const cy = dy * dist + u1y * k1 + u2y * k2;
					const cz = dz * dist + u1z * k1 + u2z * k2;
					const hw = wRoot * Math.pow(1 - t, 1.45) * smoothstep(0, .08, t);
					pos.push(cx - wx * hw, cy - wy * hw, cz - wz * hw);
					pos.push(cx + wx * hw, cy + wy * hw, cz + wz * hw);
					uv.push(t, 0, t, 1);
					aSlot.push(slot, slot);
					aPhase.push(phase, phase);
				}
				for (let i = 0; i < segs; i++) {
					const b = base + i * 2;
					idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
				}
			}
		}
		const geo = new three.BufferGeometry();
		geo.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		geo.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
		geo.setAttribute("aSlot", new three.Float32BufferAttribute(aSlot, 1));
		geo.setAttribute("aPhase", new three.Float32BufferAttribute(aPhase, 1));
		geo.setIndex(idx);
		setGeoBounds(geo, 0, 1.5, 6.5, 16);
		return geo;
	}
	const _sharedGeoPool = /* @__PURE__ */ new Map();
	function makeGeoPoolKey(tier, rOut, innerRatio, arcAngleDeg, seed) {
		return `${tier}|${Math.round(rOut * 100)}|${Math.round(innerRatio * 100)}|${Math.round(arcAngleDeg)}|${seed}`;
	}
	function mergePackedGeos(parts, extraSchemas, bounds) {
		let totalVerts = 0;
		let totalIdx = 0;
		for (let p = 0; p < parts.length; p++) {
			const g = parts[p].geo;
			totalVerts += g.attributes.position.count;
			totalIdx += g.index ? g.index.count : g.attributes.position.count;
		}
		const posArr = new Float32Array(totalVerts * 3);
		const uvArr = new Float32Array(totalVerts * 2);
		const extraArrs = {};
		for (let s = 0; s < extraSchemas.length; s++) extraArrs[extraSchemas[s].name] = new Float32Array(totalVerts * extraSchemas[s].size);
		const idxArr = new (totalVerts <= 65535 ? Uint16Array : Uint32Array)(totalIdx);
		let vOff = 0;
		let iOff = 0;
		for (let p = 0; p < parts.length; p++) {
			const part = parts[p];
			const g = part.geo;
			const pAttr = g.attributes.position;
			const uAttr = g.attributes.uv;
			const vc = pAttr.count;
			posArr.set(pAttr.array, vOff * 3);
			uvArr.set(uAttr.array, vOff * 2);
			for (let s = 0; s < extraSchemas.length; s++) {
				const sc = extraSchemas[s];
				const dst = extraArrs[sc.name];
				if (part.fill && part.fill[sc.name]) part.fill[sc.name](g, dst, vOff, vc);
			}
			if (g.index) {
				const srcIdx = g.index.array;
				for (let k = 0; k < srcIdx.length; k++) idxArr[iOff++] = srcIdx[k] + vOff;
			} else for (let k = 0; k < vc; k++) idxArr[iOff++] = k + vOff;
			vOff += vc;
			g.dispose();
		}
		const out = new three.BufferGeometry();
		out.setAttribute("position", new three.BufferAttribute(posArr, 3));
		out.setAttribute("uv", new three.BufferAttribute(uvArr, 2));
		for (let s = 0; s < extraSchemas.length; s++) {
			const sc = extraSchemas[s];
			out.setAttribute(sc.name, new three.BufferAttribute(extraArrs[sc.name], sc.size));
		}
		out.setIndex(new three.BufferAttribute(idxArr, 1));
		setGeoBounds(out, bounds[0], bounds[1], bounds[2], bounds[3]);
		return out;
	}
	const BATCH_GEO_NAMES = Object.freeze([
		"originNormalBatch",
		"originAddBatch",
		"waveNormalBatch",
		"waveAddBatch",
		"finaleNormalBatch",
		"finaleAddBatch",
		"hitNormalBatch",
		"hitAddBatch"
	]);
	function acquireSharedGeoBundle(tier, rOut, innerRatio, arcAngleDeg, seed) {
		const key = makeGeoPoolKey(tier, rOut, innerRatio, arcAngleDeg, seed);
		let entry = _sharedGeoPool.get(key);
		if (!entry) {
			const budget = QUALITY_BUDGETS[tier] || QUALITY_BUDGETS.high;
			const arcRad = three.MathUtils.degToRad(arcAngleDeg);
			const scaleR = rOut / 4.15;
			const drawOrigin = getDrawOriginLocal(rOut, arcRad, new three.Vector3());
			const dOx = drawOrigin.x, dOy = drawOrigin.y, dOz = drawOrigin.z;
			const splashGeoForNormal = buildSwingSplashPetalsGeo(rOut, arcRad, budget.splashPetals, seed);
			const splashGeoForGlow = buildSwingSplashPetalsGeo(rOut, arcRad, budget.splashPetals, seed);
			const sgPos = splashGeoForGlow.attributes.position.array;
			for (let i = 0; i < sgPos.length; i++) sgPos[i] *= 1.85;
			const originNormalBatch = mergePackedGeos([
				{
					geo: buildIaidoRingGeo(rOut, budget.ringS),
					fill: {
						aOrigin: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 3;
								dst[o] = dOx;
								dst[o + 1] = dOy;
								dst[o + 2] = dOz;
							}
						},
						aLife: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4 + 3] = 0;
						}
					}
				},
				{
					geo: buildCalligraphyForksGeo(rOut, arcRad, budget.forkS),
					fill: { aLife: (g, dst, vOff, vc) => {
						const src = g.attributes.aForkU.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = 0;
							dst[o + 1] = 0;
							dst[o + 2] = src[i];
							dst[o + 3] = 1;
						}
					} }
				},
				{
					geo: splashGeoForNormal,
					fill: {
						aOrigin: (g, dst, vOff) => {
							dst.set(g.attributes.aOrigin.array, vOff * 3);
						},
						aVel: (g, dst, vOff) => {
							dst.set(g.attributes.aVel.array, vOff * 3);
						},
						aLife: (g, dst, vOff, vc) => {
							const src = g.attributes.aLife.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = src[i * 3];
								dst[o + 1] = src[i * 3 + 1];
								dst[o + 2] = src[i * 3 + 2];
								dst[o + 3] = 2;
							}
						}
					}
				}
			], [
				{
					name: "aOrigin",
					size: 3
				},
				{
					name: "aVel",
					size: 3
				},
				{
					name: "aLife",
					size: 4
				}
			], [
				0,
				.45 * scaleR,
				2 * scaleR,
				6.8 * scaleR
			]);
			const originAddBatch = mergePackedGeos([
				{
					geo: buildIaidoVortexGeo(rOut, seed, budget.iaidoVortS),
					fill: {
						aOrigin: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 3;
								dst[o] = dOx;
								dst[o + 1] = dOy;
								dst[o + 2] = dOz;
							}
						},
						aMeta: (g, dst, vOff, vc) => {
							const src = g.attributes.aParam.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = 0;
								dst[o + 1] = src[i * 2];
								dst[o + 2] = src[i * 2 + 1];
								dst[o + 3] = 0;
							}
						}
					}
				},
				{
					geo: buildIaidoStarGeo(rOut),
					fill: {
						aOrigin: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 3;
								dst[o] = dOx;
								dst[o + 1] = dOy;
								dst[o + 2] = dOz;
							}
						},
						aMeta: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4] = 1;
						}
					}
				},
				{
					geo: buildOriginAirScarGeo(rOut, budget.airScarS),
					fill: { aMeta: (_g, dst, vOff, vc) => {
						for (let i = 0; i < vc; i++) dst[(vOff + i) * 4] = 2;
					} }
				},
				{
					geo: splashGeoForGlow,
					fill: {
						aOrigin: (g, dst, vOff) => {
							dst.set(g.attributes.aOrigin.array, vOff * 3);
						},
						aVel: (g, dst, vOff) => {
							dst.set(g.attributes.aVel.array, vOff * 3);
						},
						aMeta: (g, dst, vOff, vc) => {
							const src = g.attributes.aLife.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = 3;
								dst[o + 1] = src[i * 3];
								dst[o + 2] = src[i * 3 + 1];
								dst[o + 3] = src[i * 3 + 2];
							}
						}
					}
				}
			], [
				{
					name: "aOrigin",
					size: 3
				},
				{
					name: "aVel",
					size: 3
				},
				{
					name: "aMeta",
					size: 4
				}
			], [
				0,
				.35 * scaleR,
				2 * scaleR,
				6.8 * scaleR
			]);
			const waveAddBatch = mergePackedGeos([
				{
					geo: buildMorphingCoreRidgeGeo(rOut, innerRatio, arcRad, budget.coreU),
					fill: { aAux0: (g, dst, vOff, vc) => {
						const mp = g.attributes.aMorphPos.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = mp[i * 3];
							dst[o + 1] = mp[i * 3 + 1];
							dst[o + 2] = mp[i * 3 + 2];
							dst[o + 3] = 0;
						}
					} }
				},
				{
					geo: buildFlightLeadingLipGeo(rOut, budget.lipU),
					fill: { aAux0: (_g, dst, vOff, vc) => {
						for (let i = 0; i < vc; i++) dst[(vOff + i) * 4 + 3] = 1;
					} }
				},
				{
					geo: buildVortexRibbonsGeo(rOut, budget.vortS),
					fill: {
						aAux0: (g, dst, vOff, vc) => {
							const anc = g.attributes.aAnchor.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = anc[i * 3];
								dst[o + 1] = anc[i * 3 + 1];
								dst[o + 2] = anc[i * 3 + 2];
								dst[o + 3] = 2;
							}
						},
						aAux1: (g, dst, vOff) => {
							dst.set(g.attributes.aRibMeta.array, vOff * 4);
						}
					}
				},
				{
					geo: buildEdgeFilamentsGeo(rOut, seed, budget.filS),
					fill: {
						aAux0: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4 + 3] = 3;
						},
						aAux1: (g, dst, vOff, vc) => {
							const mt = g.attributes.aMeta.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = mt[i * 2];
								dst[o + 1] = mt[i * 2 + 1];
							}
						}
					}
				},
				{
					geo: buildVelocitySliversGeo(rOut, budget.velocitySlivers, seed),
					fill: {
						aAux0: (g, dst, vOff, vc) => {
							const anc = g.attributes.aAnchor.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = anc[i * 3];
								dst[o + 1] = anc[i * 3 + 1];
								dst[o + 2] = anc[i * 3 + 2];
								dst[o + 3] = 4;
							}
						},
						aAux1: (g, dst, vOff) => {
							dst.set(g.attributes.aSpec.array, vOff * 4);
						}
					}
				},
				{
					geo: buildMorphingBladeGlowHaloGeo(rOut, innerRatio, arcRad, budget.coreU),
					fill: {
						aAux0: (g, dst, vOff, vc) => {
							const mp = g.attributes.aMorphPos.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = mp[i * 3];
								dst[o + 1] = mp[i * 3 + 1];
								dst[o + 2] = mp[i * 3 + 2];
								dst[o + 3] = 5;
							}
						},
						aAux1: (g, dst, vOff, vc) => {
							const kd = g.attributes.aKind.array;
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4] = kd[i];
						}
					}
				},
				{
					geo: buildMorphingUpperGlowHaloGeo(rOut, arcRad, budget.coreU),
					fill: {
						aAux0: (g, dst, vOff, vc) => {
							const mp = g.attributes.aMorphPos.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = mp[i * 3];
								dst[o + 1] = mp[i * 3 + 1];
								dst[o + 2] = mp[i * 3 + 2];
								dst[o + 3] = 6;
							}
						},
						aAux1: (g, dst, vOff, vc) => {
							const st = g.attributes.aStrand.array;
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4] = st[i];
						}
					}
				}
			], [{
				name: "aAux0",
				size: 4
			}, {
				name: "aAux1",
				size: 4
			}], [
				0,
				.1 * scaleR,
				0,
				9 * scaleR
			]);
			const finaleFragsForNormal = buildFinaleFragmentsGeo(rOut, budget.finaleSilks, budget.fragS, budget.silkS);
			const finaleFragsForGlow = buildFinaleFragmentsGeo(rOut, budget.finaleSilks, Math.max(10, budget.fragS - 4), Math.max(12, budget.silkS - 4));
			const ffNorm = finaleFragsForGlow.attributes.normal.array;
			for (let i = 0; i < ffNorm.length; i++) ffNorm[i] *= 2.15;
			const finaleNormalBatch = mergePackedGeos([{
				geo: finaleFragsForNormal,
				fill: {
					aVecA: (g, dst, vOff) => {
						dst.set(g.attributes.normal.array, vOff * 3);
					},
					aBand: (g, dst, vOff) => {
						dst.set(g.attributes.aBand.array, vOff * 4);
					},
					aExtra: (g, dst, vOff, vc) => {
						const src = g.attributes.aExtra.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = src[i * 4];
							dst[o + 1] = src[i * 4 + 1];
							dst[o + 2] = src[i * 4 + 2];
							dst[o + 3] = -1;
						}
					}
				}
			}, {
				geo: buildFinaleBrushPetalsGeo(rOut, budget.finalePetals, seed, budget.petalS),
				fill: {
					aVecA: (g, dst, vOff) => {
						dst.set(g.attributes.aAnchor.array, vOff * 3);
					},
					aBand: (g, dst, vOff) => {
						dst.set(g.attributes.aDrift.array, vOff * 4);
					},
					aExtra: (g, dst, vOff) => {
						dst.set(g.attributes.aTiming.array, vOff * 4);
					}
				}
			}], [
				{
					name: "aVecA",
					size: 3
				},
				{
					name: "aBand",
					size: 4
				},
				{
					name: "aExtra",
					size: 4
				}
			], [
				0,
				.2 * scaleR,
				3.3 * scaleR,
				7.8 * scaleR
			]);
			const finaleAddBatch = mergePackedGeos([
				{
					geo: buildFinaleDecompVeilGeo(rOut, budget.decompU),
					fill: {
						aAnchor: (g, dst, vOff) => {
							dst.set(g.attributes.aDir.array, vOff * 3);
						},
						aDrift: (_g, dst, vOff, vc) => {
							for (let i = 0; i < vc; i++) dst[(vOff + i) * 4 + 3] = -1;
						}
					}
				},
				{
					geo: buildFinaleAuraDustGeo(rOut, budget.finaleDust, seed),
					fill: {
						aAnchor: (g, dst, vOff) => {
							dst.set(g.attributes.aAnchor.array, vOff * 3);
						},
						aTang: (g, dst, vOff) => {
							dst.set(g.attributes.aTang.array, vOff * 3);
						},
						aDrift: (g, dst, vOff) => {
							dst.set(g.attributes.aDrift.array, vOff * 4);
						},
						aTiming: (g, dst, vOff) => {
							dst.set(g.attributes.aTiming.array, vOff * 4);
						}
					}
				},
				{
					geo: finaleFragsForGlow,
					fill: {
						aAnchor: (g, dst, vOff) => {
							dst.set(g.attributes.normal.array, vOff * 3);
						},
						aDrift: (g, dst, vOff, vc) => {
							const b = g.attributes.aBand.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = b[i * 4];
								dst[o + 1] = b[i * 4 + 1];
								dst[o + 2] = b[i * 4 + 2];
								dst[o + 3] = -2;
							}
						},
						aTiming: (g, dst, vOff, vc) => {
							const ex = g.attributes.aExtra.array;
							const b = g.attributes.aBand.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = ex[i * 4];
								dst[o + 1] = ex[i * 4 + 1];
								dst[o + 2] = ex[i * 4 + 2];
								dst[o + 3] = b[i * 4 + 3];
							}
						}
					}
				}
			], [
				{
					name: "aAnchor",
					size: 3
				},
				{
					name: "aTang",
					size: 3
				},
				{
					name: "aDrift",
					size: 4
				},
				{
					name: "aTiming",
					size: 4
				}
			], [
				0,
				.35 * scaleR,
				3.3 * scaleR,
				8.6 * scaleR
			]);
			const hitNormalBatch = mergePackedGeos([
				{
					geo: buildHitSoftSmokeGeo(budget.hitSmoke, seed),
					fill: {
						aHit0: (g, dst, vOff, vc) => {
							const sl = g.attributes.aSlot.array, mt = g.attributes.aMeta.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = sl[i];
								dst[o + 1] = 0;
								dst[o + 2] = mt[i * 3];
								dst[o + 3] = mt[i * 3 + 1];
							}
						},
						aHit1: (g, dst, vOff) => {
							dst.set(g.attributes.aCloud.array, vOff * 4);
						},
						aHit2: (g, dst, vOff, vc) => {
							const mt = g.attributes.aMeta.array;
							for (let i = 0; i < vc; i++) dst[vOff + i] = mt[i * 3 + 2];
						}
					}
				},
				{
					geo: buildHitExitLanceGeo(budget.lanceS),
					fill: { aHit0: (g, dst, vOff, vc) => {
						const sl = g.attributes.aSlot.array, pl = g.attributes.aPlume.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = sl[i];
							dst[o + 1] = 1;
							dst[o + 2] = pl[i * 2];
							dst[o + 3] = pl[i * 2 + 1];
						}
					} }
				},
				{
					geo: buildHitShockArcsGeo(budget.shockS),
					fill: {
						aHit0: (g, dst, vOff, vc) => {
							const sl = g.attributes.aSlot.array, rg = g.attributes.aRing.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = sl[i];
								dst[o + 1] = 2;
								dst[o + 2] = rg[i * 2];
								dst[o + 3] = rg[i * 2 + 1];
							}
						},
						aHit1: (g, dst, vOff, vc) => {
							const tk = g.attributes.aThick.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = tk[i * 3];
								dst[o + 1] = tk[i * 3 + 1];
								dst[o + 2] = tk[i * 3 + 2];
								dst[o + 3] = 0;
							}
						}
					}
				},
				{
					geo: buildHitRiftCutGeo(budget.riftS),
					fill: { aHit0: (g, dst, vOff, vc) => {
						const sl = g.attributes.aSlot.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = sl[i];
							dst[o + 1] = 3;
						}
					} }
				}
			], [
				{
					name: "aHit0",
					size: 4
				},
				{
					name: "aHit1",
					size: 4
				},
				{
					name: "aHit2",
					size: 1
				}
			], [
				0,
				1.5,
				5.5,
				11.5
			]);
			const hitAddBatch = mergePackedGeos([
				{
					geo: buildHitMicroArcsGeo(seed, budget.arcBolts, budget.arcS),
					fill: { aHit0: (g, dst, vOff, vc) => {
						const sl = g.attributes.aSlot.array, ph = g.attributes.aPhase.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = sl[i];
							dst[o + 1] = 0;
							dst[o + 2] = ph[i];
							dst[o + 3] = 0;
						}
					} }
				},
				{
					geo: buildHitSparksGeo(budget.hitSparks, seed),
					fill: {
						aHit0: (g, dst, vOff, vc) => {
							const sl = g.attributes.aSlot.array, sp = g.attributes.aSpec.array;
							for (let i = 0; i < vc; i++) {
								const o = (vOff + i) * 4;
								dst[o] = sl[i];
								dst[o + 1] = 1;
								dst[o + 2] = sp[i * 3];
								dst[o + 3] = sp[i * 3 + 1];
							}
						},
						aHit1: (g, dst, vOff) => {
							dst.set(g.attributes.aVel.array, vOff * 4);
						},
						aHit2: (g, dst, vOff, vc) => {
							const sp = g.attributes.aSpec.array;
							for (let i = 0; i < vc; i++) dst[vOff + i] = sp[i * 3 + 2];
						}
					}
				},
				{
					geo: buildHitCleaveFlashGeo(),
					fill: { aHit0: (g, dst, vOff, vc) => {
						const sl = g.attributes.aSlot.array;
						for (let i = 0; i < vc; i++) {
							const o = (vOff + i) * 4;
							dst[o] = sl[i];
							dst[o + 1] = 2;
						}
					} }
				}
			], [
				{
					name: "aHit0",
					size: 4
				},
				{
					name: "aHit1",
					size: 4
				},
				{
					name: "aHit2",
					size: 1
				}
			], [
				0,
				1.5,
				5.5,
				11.5
			]);
			entry = {
				key,
				refs: 0,
				geos: {
					originNormalBatch,
					originAddBatch,
					waveNormalBatch: mergePackedGeos([
						{
							geo: buildSwallowtailWakeGeo(rOut, budget.wakeU, budget.wakeS),
							fill: {
								aWave0: (g, dst, vOff, vc) => {
									const anc = g.attributes.aAnchor.array;
									for (let i = 0; i < vc; i++) {
										const o = (vOff + i) * 4;
										dst[o] = anc[i * 3];
										dst[o + 1] = anc[i * 3 + 1];
										dst[o + 2] = anc[i * 3 + 2];
										dst[o + 3] = 0;
									}
								},
								aWave1: (g, dst, vOff, vc) => {
									const wm = g.attributes.aWakeMeta.array;
									for (let i = 0; i < vc; i++) {
										const o = (vOff + i) * 4;
										dst[o] = wm[i * 3];
										dst[o + 1] = wm[i * 3 + 1];
										dst[o + 2] = wm[i * 3 + 2];
										dst[o + 3] = 0;
									}
								}
							}
						},
						{
							geo: buildMorphingHeroCrescentGeo(rOut, innerRatio, arcRad, budget.bladeU),
							fill: {
								aWave0: (g, dst, vOff, vc) => {
									const mp = g.attributes.aMorphPos.array;
									for (let i = 0; i < vc; i++) {
										const o = (vOff + i) * 4;
										dst[o] = mp[i * 3];
										dst[o + 1] = mp[i * 3 + 1];
										dst[o + 2] = mp[i * 3 + 2];
										dst[o + 3] = 1;
									}
								},
								aWave1: (g, dst, vOff, vc) => {
									const nm = g.attributes.normal.array;
									const sd = g.attributes.aSide.array;
									for (let i = 0; i < vc; i++) {
										const o = (vOff + i) * 4;
										dst[o] = nm[i * 3];
										dst[o + 1] = nm[i * 3 + 1];
										dst[o + 2] = nm[i * 3 + 2];
										dst[o + 3] = sd[i];
									}
								},
								aWave2: (g, dst, vOff) => {
									dst.set(g.attributes.aMorphNormal.array, vOff * 3);
								}
							}
						},
						{
							geo: buildMorphingUpperCalligraphyGeo(rOut, arcRad, budget.upperU),
							fill: {
								aWave0: (g, dst, vOff, vc) => {
									const mp = g.attributes.aMorphPos.array;
									for (let i = 0; i < vc; i++) {
										const o = (vOff + i) * 4;
										dst[o] = mp[i * 3];
										dst[o + 1] = mp[i * 3 + 1];
										dst[o + 2] = mp[i * 3 + 2];
										dst[o + 3] = 2;
									}
								},
								aWave1: (g, dst, vOff, vc) => {
									const st = g.attributes.aStrand.array;
									for (let i = 0; i < vc; i++) dst[(vOff + i) * 4] = st[i];
								}
							}
						}
					], [
						{
							name: "aWave0",
							size: 4
						},
						{
							name: "aWave1",
							size: 4
						},
						{
							name: "aWave2",
							size: 3
						}
					], [
						0,
						.25 * scaleR,
						0,
						9 * scaleR
					]),
					waveAddBatch,
					finaleNormalBatch,
					finaleAddBatch,
					hitNormalBatch,
					hitAddBatch
				}
			};
			_sharedGeoPool.set(key, entry);
		}
		entry.refs++;
		return entry;
	}
	function releaseSharedGeoBundle(entry) {
		if (!entry) return;
		entry.refs--;
		if (entry.refs <= 0) {
			for (const g of Object.values(entry.geos)) g.dispose();
			_sharedGeoPool.delete(entry.key);
		}
	}
	function prewarmGrandFlyingSlash(renderer, options = {}) {
		const tex = acquireSharedNoiseTexture();
		const s = {
			...GRAND_FLYING_SLASH_DEFAULTS,
			...options
		};
		const bundle = acquireSharedGeoBundle(resolveQualityTier(s.quality), s.slashRadius, s.innerRadiusRatio, s.arcAngleDeg, s.seed);
		if (renderer && typeof renderer.compile === "function") {
			const tmpScene = new three.Scene();
			const tmpCam = new three.PerspectiveCamera(45, 1, .1, 100);
			tmpCam.position.set(0, 4, 12);
			tmpCam.lookAt(0, 1.5, 4);
			const fx = createGrandFlyingSlashEffect(options);
			tmpScene.add(fx.group);
			fx.setTime(.45);
			fx.triggerHitBurst(new three.Vector3(0, 1.5, 6), { burstAge: .08 });
			fx.group.traverse((o) => {
				o.visible = true;
			});
			renderer.compile(tmpScene, tmpCam);
			tmpScene.remove(fx.group);
			fx.dispose();
		}
		releaseSharedGeoBundle(bundle);
		releaseSharedNoiseTexture();
		return Boolean(tex);
	}
	const GFS_CALLBACK_KEYS = [
		"onSlashStart",
		"onHitWindowStart",
		"onHitWindowEnd",
		"onFlightStart",
		"onImpact",
		"onComplete"
	];
	function createGrandFlyingSlashEffect(specOrOptions = {}, maybeOptions) {
		const hasSpec = maybeOptions !== void 0 || specOrOptions && typeof specOrOptions === "object" && "id" in specOrOptions && !("slashRadius" in specOrOptions) && !("travelDistance" in specOrOptions);
		const spec = hasSpec && specOrOptions && typeof specOrOptions === "object" ? specOrOptions : {
			id: "grand-flying-slash",
			seed: GRAND_FLYING_SLASH.seed
		};
		const rawOptions = hasSpec ? maybeOptions && typeof maybeOptions === "object" ? maybeOptions : {} : specOrOptions && typeof specOrOptions === "object" ? specOrOptions : {};
		const settings = normalizeGrandFlyingSlashOptions(rawOptions.seed === void 0 && Number.isFinite(Number(spec.seed)) ? {
			...rawOptions,
			seed: Number(spec.seed)
		} : rawOptions);
		const callbacks = {};
		for (let i = 0; i < GFS_CALLBACK_KEYS.length; i++) {
			const k = GFS_CALLBACK_KEYS[i];
			if (typeof rawOptions[k] === "function") callbacks[k] = rawOptions[k];
		}
		const lifecycle = Object.freeze({
			start: Number.isFinite(spec?.lifecycle?.start) ? spec.lifecycle.start : GRAND_FLYING_SLASH.start,
			end: Number.isFinite(spec?.lifecycle?.end) ? spec.lifecycle.end : GRAND_FLYING_SLASH.end
		});
		const layers = [...GRAND_FLYING_SLASH_LAYER_NAMES];
		const boundingSphere = new three.Sphere(new three.Vector3(0, 1.55, 4.6), 10.5);
		let timelineVersion = 0;
		let manualHitTriggered = false;
		let hadActiveHitBurst = false;
		let cachedFinalZ = 0;
		let lastWaveZ = NaN;
		const noiseTex = acquireSharedNoiseTexture();
		const ownedMaterials = [];
		const registerMat = (mat, cacheKey) => {
			mat.fog = false;
			mat.dithering = false;
			if (cacheKey) mat.customProgramCacheKey = () => cacheKey;
			ownedMaterials.push(mat);
			return mat;
		};
		const uColorCore = { value: new three.Color(settings.colorCore) };
		const uColorPrimary = { value: new three.Color(settings.colorPrimary) };
		const uColorMid = { value: new three.Color(settings.colorMid) };
		const uColorDeep = { value: new three.Color(settings.colorDeep) };
		const uColorAccent = { value: new three.Color(settings.colorAccent) };
		const uIntensity = { value: settings.intensity };
		const uScallop = { value: settings.scallopDepth };
		const uDensity = { value: settings.density };
		const uGlow = { value: settings.glowIntensity };
		const uTime = { value: 0 };
		const uMorph = { value: 0 };
		const uHeadU = { value: 0 };
		const uTailU = { value: 0 };
		const uWaveAlpha = { value: 0 };
		const uSnapFlash = { value: 0 };
		const uDissolve = { value: 0 };
		const uTLaunch = { value: .175 };
		const uFlightSpan = { value: .625 };
		const uTravelDist = { value: settings.travelDistance };
		const uLinearMode = { value: 0 };
		const uStopTime = { value: -1 };
		const uScaleR = { value: settings.slashRadius / 4.15 };
		const uBurstPosScale = { value: Array.from({ length: MAX_HIT_BURSTS }, () => new three.Vector4(0, 0, 0, 0)) };
		const uBurstAgeDur = { value: Array.from({ length: MAX_HIT_BURSTS }, () => new three.Vector4(-1, .66, 0, 0)) };
		const group = new three.Group();
		group.name = "GrandFlyingSlashV10";
		const axisRoot = new three.Group();
		axisRoot.matrixAutoUpdate = false;
		group.add(axisRoot);
		const originSlashPlane = new three.Group();
		originSlashPlane.matrixAutoUpdate = false;
		axisRoot.add(originSlashPlane);
		const wavePlane = new three.Group();
		wavePlane.matrixAutoUpdate = false;
		axisRoot.add(wavePlane);
		const finalePlane = new three.Group();
		finalePlane.matrixAutoUpdate = false;
		axisRoot.add(finalePlane);
		const hitBurstGroup = new three.Group();
		hitBurstGroup.matrixAutoUpdate = false;
		hitBurstGroup.updateMatrix();
		axisRoot.add(hitBurstGroup);
		let geoBundle = acquireSharedGeoBundle(resolveQualityTier(settings.quality), settings.slashRadius, settings.innerRadiusRatio, settings.arcAngleDeg, settings.seed);
		const originAddMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.AdditiveBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorAccent,
				uIntensity,
				uDensity,
				uGlow,
				uIaidoProg: { value: 0 },
				uScarProg: { value: 0 },
				uLocalTime: { value: 0 },
				uSubAlpha: { value: new three.Vector4(0, 0, 0, 0) }
			},
			vertexShader: `
      attribute vec3 aOrigin;
      attribute vec3 aVel;
      attribute vec4 aMeta; // [lid (0..3), p1, p2, p3]
      uniform float uIaidoProg;
      uniform float uScarProg;
      uniform float uLocalTime;
      uniform float uDensity;
      uniform vec4 uSubAlpha;
      varying vec2 vUv;
      varying vec4 vMeta; // [lid, auxA, auxB, subAlpha]
      void main() {
        vUv = uv;
        float lid = aMeta.x;
        float subA = (lid < 0.5) ? uSubAlpha.x : ((lid < 1.5) ? uSubAlpha.y : ((lid < 2.5) ? uSubAlpha.z : uSubAlpha.w));
        if (subA < 0.005) {
          vMeta = vec4(lid, -1.0, 0.0, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 p;
        float auxA = aMeta.y;
        float auxB = aMeta.z;
        if (lid < 0.5) {
          // 0: iaidoVortexThreads
          p = aOrigin + position * mix(1.22, 0.32, smoothstep(0.0, 1.0, uIaidoProg));
        } else if (lid < 1.5) {
          // 1: iaidoStarGlint (geo already expanded 1.45x for Level-2 optical corona!)
          p = aOrigin + position * mix(0.35, 1.25, sin(clamp(uIaidoProg, 0.0, 1.0) * 3.14159));
        } else if (lid < 2.5) {
          // 2: originAirScarArc
          float expand = 1.0 + smoothstep(0.0, 1.0, uScarProg) * 0.24;
          p = vec3(position.x * expand, position.y * (1.0 + uScarProg * 0.35), position.z * expand + uScarProg * 0.45);
        } else {
          // 3: splashPetalGlowHalos (geo already expanded 1.85x!)
          float age = uLocalTime - aMeta.y;
          float lt = age / max(0.01, aMeta.z);
          auxA = lt;
          auxB = aMeta.w;
          if (lt <= 0.0 || lt >= 1.0 || aMeta.w > uDensity) {
            vMeta = vec4(lid, -1.0, auxB, 0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float dampT = (1.0 - exp(-lt * 2.5)) / 2.5 * aMeta.z;
          vec3 center = aOrigin + aVel * dampT;
          float scaleEnv = smoothstep(0.0, 0.14, lt) * (1.0 - smoothstep(0.58, 1.0, lt));
          p = center + position * (0.65 + 0.55 * scaleEnv);
        }
        vMeta = vec4(lid, auxA, auxB, subA);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uGlow;
      uniform float uIaidoProg;
      uniform float uScarProg;
      varying vec2 vUv;
      varying vec4 vMeta;
      void main() {
        float lid = vMeta.x;
        float subA = vMeta.w;
        if (subA < 0.005) discard;
        float gLvl = clamp(uGlow, 0.0, 2.0);
        if (lid < 0.5) {
          // 0: iaidoVortexThreads (geo widened 1.65x -> crisp core + soft cyan corona)
          float dAcross = abs(vUv.y * 2.0 - 1.0);
          float coreW = smoothstep(0.62, 0.28, dAcross);
          float glowW = exp(-dAcross * dAcross * 4.2) * (1.0 - smoothstep(0.70, 1.0, dAcross)) * 0.44 * gLvl;
          float head = fract(uIaidoProg * 1.35 + vMeta.y * 0.45);
          float trail = smoothstep(head - 0.55, head, vUv.x) * smoothstep(head + 0.06, head - 0.04, vUv.x);
          float tipFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float a = clamp((coreW + glowW) * trail * tipFade * subA, 0.0, 1.0);
          if (a < 0.008) discard;
          vec3 col = mix(uColorMid * 1.15, uColorPrimary * 1.15, vUv.x);
          col = mix(col, uColorCore * 1.38, smoothstep(0.55, 0.95, trail) * coreW);
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else if (lid < 1.5) {
          // 1: iaidoStarGlint (geo expanded 1.45x -> 1:1 BEFORE spikes + 3-scale Level-2 cyan aura)
          vec2 pRaw = vUv * 2.0 - 1.0;
          float dRaw = length(pRaw);
          vec2 p = pRaw * 1.45;
          float ax = abs(p.x), ay = abs(p.y);
          float d = length(p);
          float spikeH = smoothstep(0.11 * max(0.0, 1.0 - ax * 0.72), 0.0, ay) * smoothstep(1.0, 0.04, ax);
          float spikeV = smoothstep(0.09 * max(0.0, 1.0 - ay * 0.72), 0.0, ax) * smoothstep(1.0, 0.04, ay);
          float diag = smoothstep(0.16, 0.0, abs(ax - ay)) * smoothstep(0.55, 0.02, d) * 0.55;
          float core = smoothstep(0.24, 0.0, d);
          float shape = clamp(max(max(spikeH, spikeV), diag) + core * 0.9, 0.0, 1.5);
          float gTight = exp(-dRaw * dRaw * 13.0);
          float gMid   = exp(-dRaw * dRaw * 4.4);
          float gWide  = exp(-dRaw * dRaw * 1.8) * (1.0 - smoothstep(0.65, 1.0, dRaw));
          float aura   = (gTight * 0.42 + gMid * 0.22 + gWide * 0.07) * gLvl;
          float a = clamp((shape + aura * 0.75) * subA, 0.0, 1.0);
          if (a < 0.006) discard;
          vec3 coreCol = mix(uColorPrimary, uColorAccent, clamp(shape * 0.65, 0.0, 1.0));
          coreCol = mix(coreCol, uColorCore * 1.45, smoothstep(0.52, 1.05, shape));
          vec3 auraCol = mix(uColorMid * 1.15, uColorPrimary * 1.25, clamp(gTight * 1.1 + gMid * 0.6, 0.0, 1.0));
          vec3 col = coreCol * clamp(shape, 0.0, 1.25) + auraCol * aura * 0.78;
          gl_FragColor = vec4(col * uIntensity * subA, a);
        } else if (lid < 2.5) {
          // 2: originAirScarArc
          float sinU = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
          float streak = texRidge(vec2(vUv.x * 11.0, vUv.y * 2.5 - uScarProg * 1.6));
          float band = smoothstep(0.10, 0.45, vUv.y) * smoothstep(1.0, 0.80, vUv.y);
          float erode = smoothstep(uScarProg * 0.85 - 0.15, uScarProg * 0.85 + 0.20, streak * 0.72 + vUv.y * 0.42);
          float a = band * pow(max(0.0001, sinU), 0.65) * erode * subA;
          if (a < 0.012) discard;
          vec3 col = mix(uColorMid, uColorPrimary, vUv.y);
          col = mix(col, uColorCore * 1.22, smoothstep(0.66, 0.90, vUv.y) * (1.0 - uScarProg * 0.6));
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else {
          // 3: splashPetalGlowHalos (soft cyan Level-2 aura around cel splash droplets! Avoid SRC_ALPHA squaring!)
          float lt = vMeta.y;
          if (lt <= 0.0 || lt >= 1.0) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float d2 = dot(p, p);
          if (d2 >= 1.0) discard;
          float fade = smoothstep(0.0, 0.10, lt) * (1.0 - smoothstep(0.62, 1.0, lt));
          float halo = exp(-d2 * 4.4) * (1.0 - smoothstep(0.58, 1.0, sqrt(d2))) * fade * subA * gLvl * 0.44;
          if (halo < 0.008) discard;
          vec3 col = mix(uColorMid * 1.15, uColorPrimary * 1.25, exp(-d2 * 3.0));
          gl_FragColor = vec4(col * uIntensity, clamp(halo, 0.0, 0.58));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_origin_add");
		const waveNormalMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.NormalBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorDeep,
				uColorAccent,
				uIntensity,
				uScallop,
				uGlow,
				uTime,
				uMorph,
				uHeadU,
				uTailU,
				uSnapFlash,
				uDissolve,
				uTLaunch,
				uFlightSpan,
				uTravelDist,
				uLinearMode,
				uStopTime,
				uScaleR,
				uWakeLag: { value: .24 },
				uWaveNormAlpha: { value: new three.Vector3(0, 0, 0) }
			},
			vertexShader: `
      attribute vec4 aWave0; // sub0: [anchor.xyz, 0]; sub1: [morphPos.xyz, 1]; sub2: [morphPos.xyz, 2]
      attribute vec4 aWave1; // sub0: [lenScale, sinP, camber, 0]; sub1: [normal.xyz, side]; sub2: [strand, 0, 0, 0]
      attribute vec3 aWave2; // sub1: morphNormal.xyz
      uniform float uTime;
      uniform float uMorph;
      uniform float uTLaunch;
      uniform float uFlightSpan;
      uniform float uTravelDist;
      uniform float uLinearMode;
      uniform float uStopTime;
      uniform float uWakeLag;
      uniform float uScaleR;
      uniform vec3 uWaveNormAlpha;
      varying vec2 vUv;
      varying vec4 vPack; // [lid, lenScale_or_strand, grazing, subAlpha]
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      ${TRAVEL_Z_GLSL}
      void main() {
        vUv = uv;
        float lid = aWave0.w;
        float subA = (lid < 0.5) ? uWaveNormAlpha.x : ((lid < 1.5) ? uWaveNormAlpha.y : uWaveNormAlpha.z);
        if (subA < 0.005) {
          vPack = vec4(lid, 0.0, 0.0, 0.0);
          vWorldNormal = vec3(0.0, 1.0, 0.0);
          vViewDir = vec3(0.0, 0.0, 1.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        if (lid < 0.5) {
          float u = uv.x;
          float s = uv.y;
          float lenScale = aWave1.x;
          float sinP = aWave1.y;
          float camber = aWave1.z;
          float tFlightEndLocal = uTLaunch + uFlightSpan;
          float tNow = clamp(uTime, uTLaunch, tFlightEndLocal);
          float act4Decay = max(0.0, uTime - tFlightEndLocal);
          float lag = s * uWakeLag * max(0.05, lenScale) * (1.0 - smoothstep(0.0, 0.18, act4Decay) * 0.55);
          float zNow = evalTravelZ(tNow, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime);
          float tSample = max(uTLaunch, tNow - lag);
          float zDelta = evalTravelZ(tSample, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime) - zNow;
          float converge = mix(1.0, 0.74, pow(s, 1.30));
          float waveY = sin(u * 12.566 - uTime * 11.0 + s * 5.2) * 0.07 * sinP * s * uScaleR;
          float camberY = camber * sin(s * 3.14159) * sinP;
          vec3 localPos = vec3(
            aWave0.x * converge,
            aWave0.y + camberY + waveY,
            aWave0.z + zDelta - s * 0.16 * lenScale * uScaleR
          );
          vec3 approxN = normalize(vec3(0.0, sign(camber + 0.0001) * 0.92, 0.38));
          vec4 wp = modelMatrix * vec4(localPos, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * approxN);
          vViewDir = normalize(cameraPosition - wp.xyz);
          float grazing = mix(0.45, 1.0, smoothstep(0.05, 0.42, abs(dot(vWorldNormal, vViewDir))));
          vPack = vec4(0.0, lenScale, grazing, subA);
          gl_Position = projectionMatrix * viewMatrix * wp;
        } else if (lid < 1.5) {
          vec3 morphedPos = mix(position, aWave0.xyz, uMorph);
          vec3 morphedN = normalize(mix(aWave1.xyz, aWave2, uMorph));
          vec4 wp = modelMatrix * vec4(morphedPos, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * morphedN);
          vViewDir = normalize(cameraPosition - wp.xyz);
          vPack = vec4(1.0, aWave1.w, 1.0, subA);
          gl_Position = projectionMatrix * viewMatrix * wp;
        } else {
          vec3 p = mix(position, aWave0.xyz, uMorph);
          vWorldNormal = vec3(0.0, 1.0, 0.0);
          vViewDir = vec3(0.0, 0.0, 1.0);
          vPack = vec4(2.0, aWave1.x, 1.0, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uScallop;
      uniform float uGlow;
      uniform float uTime;
      uniform float uMorph;
      uniform float uHeadU;
      uniform float uTailU;
      uniform float uSnapFlash;
      uniform float uDissolve;
      varying vec2 vUv;
      varying vec4 vPack;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        float lid = vPack.x;
        float subA = vPack.w;
        if (subA < 0.005) discard;

        if (lid < 0.5) {
          // Sub 0: flightConcaveFlowTail (Swallowtail V-tapered aerodynamic wake)
          float u = vUv.x;
          float s = vUv.y;
          if (vPack.y < 0.02) discard;
          float flowS = s * 1.85 - uTime * 3.4;
          float broadStream = texFbm(vec2(u * 4.2, flowS * 0.55));
          float sharpVein = texRidge(vec2(u * 8.5 + (broadStream - 0.5) * 0.45, flowS * 0.95));
          float fineHair = texFine(vec2(u * 14.0, flowS * 1.35));
          float streamField = broadStream * 0.48 + sharpVein * 0.40 + fineHair * 0.12;
          float latEdge = min(u, 1.0 - u);
          float sideFeather = smoothstep(0.02, 0.26, latEdge + (sharpVein - 0.5) * 0.14);
          float tailLimit = (streamField * 0.68 + 0.16) * (0.45 + 0.55 * sideFeather);
          float tailErode = 1.0 - smoothstep(tailLimit, tailLimit + 0.26, s);
          float seamAttach = smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.84, 1.0, s));
          float hotVein = smoothstep(0.56, 0.86, sharpVein) * (1.0 - smoothstep(0.0, 0.72, s));
          float seamGlow = (1.0 - smoothstep(0.0, 0.24, s)) * smoothstep(0.28, 0.72, streamField);
          vec3 col = mix(uColorDeep * 1.15, uColorMid, smoothstep(0.20, 0.76, streamField));
          col = mix(col, uColorPrimary, clamp(hotVein * 0.85 + seamGlow * 0.65, 0.0, 1.0));
          col = mix(col, uColorAccent, smoothstep(0.62, 0.92, hotVein) * 0.55);
          col = mix(col, uColorCore * 1.18, smoothstep(0.75, 0.95, seamGlow) * (1.0 - s * 1.6));
          float a = tailErode * seamAttach * sideFeather * vPack.z * subA * (0.50 + 0.42 * hotVein + 0.25 * seamGlow);
          if (a < 0.012) discard;
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.86));
        } else if (lid < 1.5) {
          // Sub 1: heroCrescentBlade (Strict front-facing manifold culling -> ZERO internal overlap!)
          if (!gl_FrontFacing) discard;
          float u = vUv.x;
          float v = vUv.y;
          float curveLag = pow(max(0.0, 1.0 - v), 0.72) * 0.28 * (1.0 - uMorph);
          float diagHead = uHeadU - curveLag;
          float headProgress = clamp((diagHead - u) / 0.16, 0.0, 1.0);
          float activeSweep = (1.0 - smoothstep(0.92, 1.0, uHeadU)) * (1.0 - uMorph);
          float tipWidthMask = smoothstep(mix(0.0, 0.90 * (1.0 - pow(headProgress, 0.62)), activeSweep), 0.96, v);
          float headReveal = (1.0 - smoothstep(diagHead - 0.035, diagHead + 0.012, u)) * mix(1.0, tipWidthMask, activeSweep);
          float tailReveal = smoothstep(uTailU - 0.03, uTailU + 0.075, u);
          float sweepMask = headReveal * tailReveal;
          if (sweepMask < 0.008) discard;

          float sinU = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float tipTaper = smoothstep(0.0, 0.048, u) * smoothstep(1.0, 0.952, u);
          float scrollT = uTime * mix(1.8, 3.6, uMorph);
          float n1 = texFbm(vec2(u * 5.2 - scrollT * 0.28, v * 0.9));
          float radialBrush = texRidge(vec2(u * 22.0 - scrollT * 0.36, v * 0.44 - uTime * 0.32));
          float fineBrush = texFine(vec2(u * 40.0 - scrollT * 0.20, v * 0.56 - uTime * 0.90));
          float striation = mix(radialBrush, fineBrush, 0.36);

          float wA = abs(sin(u * 20.4 - scrollT * 1.3 + n1 * 2.5));
          float wB = abs(sin(u * 38.7 + 1.2 - scrollT * 2.1 - n1 * 1.9));
          float waveCrest = wA * 0.56 + wB * 0.44;
          float scAmp = (0.12 + 0.08 * sinU) * clamp(uScallop, 0.25, 1.8);
          float rimCutoff = mix(0.76, 0.60, uMorph) - waveCrest * scAmp * 0.95;
          float coreCutoff = mix(0.935, 0.895, uMorph) - waveCrest * scAmp * 0.44;

          float streakVal = smoothstep(0.14, 0.84, striation);
          float innerSoft = smoothstep(0.01, mix(0.28, 0.20, uMorph), v);

          float dissolveMask = 1.0;
          if (uDissolve > 0.001) {
            float shearNoise = texRidge(vec2(u * 12.0 + 0.3, v * 2.8 - uTime * 2.0));
            float cutLine = uDissolve * 1.18 - (1.0 - v) * 0.35 + (shearNoise - 0.5) * 0.32;
            dissolveMask = 1.0 - smoothstep(0.68, 0.82, cutLine);
          }

          float outerEdge = 1.0 - smoothstep(0.985, 1.004, v);
          float outerCyanRim = smoothstep(0.964, 0.988, v);
          float cyanBand = smoothstep(rimCutoff - 0.018, rimCutoff + 0.014, v);
          float whiteBand = smoothstep(coreCutoff - 0.015, coreCutoff + 0.014, v);

          float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
          float edgeViewFactor = smoothstep(0.22, 0.72, ndv);
          float glowBoost = 1.0 + 0.14 * clamp(uGlow, 0.0, 1.5);
          float whiteStrength = whiteBand * mix(0.42, 0.94, edgeViewFactor) * (1.0 - outerCyanRim * 0.44);

          vec3 royalFan = mix(uColorMid * 1.48, uColorPrimary * 0.98, 0.16 + streakVal * 0.52 + smoothstep(0.16, 0.72, v) * 0.40);
          vec3 cyanBody = mix(uColorPrimary * 0.98, uColorAccent * 0.98, smoothstep(rimCutoff, coreCutoff, v) * 0.50);
          vec3 col = mix(royalFan, cyanBody, cyanBand);
          col = mix(col, uColorCore * (1.04 + uSnapFlash * 0.42) * glowBoost, whiteStrength);
          col = mix(col, mix(uColorMid * 1.18, uColorPrimary * 1.10, 0.65), outerCyanRim * 0.56);
          col += uColorPrimary * (pow(max(0.0001, 1.0 - ndv), 2.2) * 0.18 * glowBoost) * (0.45 + 0.55 * cyanBand);

          float leadTipBoost = smoothstep(diagHead - 0.08, diagHead - 0.005, u) * (1.0 - uMorph);
          col = mix(col, uColorCore * 1.15, leadTipBoost * 0.30);

          float fanBase = innerSoft * (0.40 + 0.44 * streakVal) * smoothstep(0.01, 0.48, v + 0.18);
          float alphaBody = clamp(max(fanBase, cyanBand * 0.92) + whiteBand * 0.16, 0.0, 1.0);
          float a = alphaBody * outerEdge * sweepMask * tipTaper * dissolveMask * subA;
          if (a < 0.012) discard;

          vec3 finalCol = col * min(uIntensity, 1.12);
          float gSelf = clamp(uGlow, 0.0, 2.0);
          if (gSelf > 0.001) {
            float pk = max(finalCol.r, max(finalCol.g, finalCol.b));
            finalCol += finalCol * (smoothstep(0.24, 0.82, pk) * 0.24 * gSelf);
          }
          float maxC = max(finalCol.r, max(finalCol.g, finalCol.b));
          if (maxC > 0.90) finalCol *= (0.90 + (maxC - 0.90) / (1.0 + (maxC - 0.90) * 0.92)) / maxC;
          gl_FragColor = vec4(finalCol, clamp(a, 0.0, 0.96));
        } else {
          // Sub 2: heroUpperCalligraphyArc (Twin calligraphic arc + subtle Level-2 edge aura)
          float u = vUv.x;
          float v = vUv.y;
          float vStrand = vPack.y;
          float headDelayed = clamp((uHeadU - 0.04) / 0.92, 0.0, 1.0);
          float leadPinch = smoothstep(headDelayed + 0.005, headDelayed - 0.16, u);
          float activeSweep = (1.0 - smoothstep(0.92, 1.0, headDelayed)) * (1.0 - uMorph);
          float sweepMask = smoothstep(headDelayed + 0.01, headDelayed - 0.04, u);
          float sinU = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float across = 1.0 - abs(v * 2.0 - 1.0);
          float acrossPinched = across - (1.0 - leadPinch) * 0.88 * activeSweep;
          float brushGrain = texRidge(vec2(u * 10.0 - uTime * 2.8, v * 2.0 + vStrand * 1.7));
          float shape = smoothstep(0.04, 0.30, acrossPinched + (brushGrain - 0.5) * 0.05);
          float softHalo = smoothstep(0.0, 0.45, acrossPinched) * 0.28 * clamp(uGlow, 0.0, 1.5);
          float core = smoothstep(0.46, 0.80, acrossPinched);
          float flightAtten = mix(1.0, (vStrand < 0.5 ? 0.58 : 0.36), uMorph);
          float diss = 1.0 - smoothstep(0.15, 0.72, uDissolve);
          float a = clamp(shape + softHalo, 0.0, 1.0) * pow(max(0.0001, sinU), 0.38) * sweepMask * flightAtten * diss * subA;
          if (a < 0.014) discard;
          vec3 col = mix(uColorMid * 1.18, uColorPrimary * 1.08, smoothstep(0.08, 0.48, acrossPinched));
          col = mix(col, uColorAccent * 1.06, smoothstep(0.38, 0.66, acrossPinched));
          col = mix(col, uColorCore * (1.20 + 0.14 * clamp(uGlow, 0.0, 1.5)), core * smoothstep(0.22, 0.82, a));
          gl_FragColor = vec4(col * min(uIntensity, 1.15), clamp(a, 0.0, 0.98));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_wave_norm");
		const originNormalMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.NormalBlending,
			side: three.DoubleSide,
			uniforms: {
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorAccent,
				uIntensity,
				uDensity,
				uHeadU,
				uIaidoProg: { value: 0 },
				uLocalTime: { value: 0 },
				uSubAlpha: { value: new three.Vector3(0, 0, 0) }
			},
			vertexShader: `
      attribute vec3 aOrigin;
      attribute vec3 aVel;
      attribute vec4 aLife; // [birthDelay, lifeSpan, seedOrForkU, layerId (0=ring, 1=forks, 2=splash)]
      uniform float uIaidoProg;
      uniform float uLocalTime;
      uniform float uDensity;
      uniform vec3 uSubAlpha;
      varying vec2 vUv;
      varying vec4 vInfo; // [lifeT_or_forkU, seed, layerId, subAlpha]
      void main() {
        vUv = uv;
        float lid = aLife.w;
        float subA = (lid < 0.5) ? uSubAlpha.x : ((lid < 1.5) ? uSubAlpha.y : uSubAlpha.z);
        if (subA < 0.005) {
          vInfo = vec4(-1.0, 0.0, lid, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        if (lid < 0.5) {
          float sc = mix(1.48, 0.22, pow(clamp(uIaidoProg, 0.0, 1.0), 0.75));
          vInfo = vec4(0.0, 0.0, 0.0, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aOrigin + position * sc, 1.0);
        } else if (lid < 1.5) {
          vInfo = vec4(aLife.z, 0.0, 1.0, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        } else {
          float age = uLocalTime - aLife.x;
          float lt = age / max(0.01, aLife.y);
          vInfo = vec4(lt, aLife.z, 2.0, subA);
          if (lt <= 0.0 || lt >= 1.0 || aLife.z > uDensity) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float dampT = (1.0 - exp(-lt * 2.5)) / 2.5 * aLife.y;
          vec3 center = aOrigin + aVel * dampT;
          float scaleEnv = smoothstep(0.0, 0.14, lt) * (1.0 - smoothstep(0.58, 1.0, lt));
          vec3 p = center + position * (0.65 + 0.55 * scaleEnv);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uHeadU;
      varying vec2 vUv;
      varying vec4 vInfo;
      void main() {
        float subA = vInfo.w;
        if (subA < 0.005) discard;
        if (vInfo.z < 0.5) {
          float ring = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float sharp = smoothstep(0.58, 0.90, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float arcBreak = smoothstep(0.12, 0.45, abs(sin(vUv.x * 6.28318 * 2.0 + 0.5)));
          float a = ring * (0.55 + 0.45 * arcBreak) * subA;
          if (a < 0.01) discard;
          vec3 col = mix(uColorMid, uColorPrimary, vUv.y);
          col = mix(col, uColorCore * 1.3, sharp);
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.92));
        } else if (vInfo.z < 1.5) {
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float reveal = 1.0 - smoothstep(uHeadU - 0.06, uHeadU + 0.02, vInfo.x);
          float needle = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.35, vUv.x);
          float a = smoothstep(0.08, 0.42, across) * needle * reveal * subA;
          if (a < 0.012) discard;
          vec3 col = mix(uColorMid, uColorPrimary, across);
          col = mix(col, uColorCore * 1.25, smoothstep(0.45, 0.85, across));
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.92));
        } else {
          float vLifeT = vInfo.x;
          float vSeed = vInfo.y;
          if (vLifeT <= 0.0 || vLifeT >= 1.0) discard;
          float x = vUv.x * 2.0 - 1.0;
          float y = vUv.y * 2.0 - 1.0 - (1.0 - x * x) * 0.28 * (vSeed - 0.5);
          float wobble = sin(x * 5.2 + vSeed * 19.0) * 0.12 * (1.0 - abs(x));
          float headR = sqrt(max(0.0, 1.0 - max(0.0, (x - 0.08) / 0.92) * max(0.0, (x - 0.08) / 0.92)));
          float tailW = pow(smoothstep(-1.0, 0.30, x), 1.05);
          float widthAtX = max(0.0, tailW * headR + wobble);
          float mask = 1.0 - smoothstep(widthAtX - 0.04, widthAtX + 0.02, abs(y));
          float fade = smoothstep(0.0, 0.10, vLifeT) * (1.0 - smoothstep(0.62, 1.0, vLifeT));
          float a = mask * fade * subA;
          if (a < 0.03) discard;
          float celBand = step(0.32, (1.0 - abs(y) / max(0.08, widthAtX)) * smoothstep(-0.25, 0.65, x));
          vec3 baseCel = mix(uColorMid * 1.18, uColorPrimary, step(-0.35, x) * 0.72 + 0.28);
          vec3 col = mix(baseCel, mix(uColorAccent, uColorCore, 0.55), celBand * (vSeed > 0.38 ? 0.85 : 0.35));
          gl_FragColor = vec4(col * min(uIntensity, 1.08), clamp(a, 0.0, 0.96));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_origin_norm");
		const waveAddMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.AdditiveBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorAccent,
				uIntensity,
				uDensity,
				uGlow,
				uTime,
				uMorph,
				uHeadU,
				uTailU,
				uSnapFlash,
				uDissolve,
				uTLaunch,
				uFlightSpan,
				uTravelDist,
				uLinearMode,
				uStopTime,
				uScaleR,
				uWakeLag: { value: .24 },
				uSubAlphaA: { value: new three.Vector4(0, 0, 0, 0) },
				uSubAlphaB: { value: new three.Vector3(0, 0, 0) }
			},
			vertexShader: `
      attribute vec4 aAux0; // [morphOrAnchorX, Y, Z, layerId (0..6)]
      attribute vec4 aAux1; // sub2: aRibMeta; sub3: [uCenter, phase]; sub4: aSpec; sub5: [planeKind]; sub6: [strandId]
      uniform float uTime;
      uniform float uMorph;
      uniform float uTLaunch;
      uniform float uFlightSpan;
      uniform float uTravelDist;
      uniform float uLinearMode;
      uniform float uStopTime;
      uniform float uWakeLag;
      uniform float uDensity;
      uniform float uScaleR;
      uniform vec4 uSubAlphaA;
      uniform vec3 uSubAlphaB;
      varying vec2 vUv;
      varying vec4 vPack; // [layerId, auxA (phase/cycle/kind/strand), auxB (seed), subAlpha]
      ${TRAVEL_Z_GLSL}
      void main() {
        vUv = uv;
        float lid = aAux0.w;
        float subA = 0.0;
        if (lid < 0.5) subA = uSubAlphaA.x;
        else if (lid < 1.5) subA = uSubAlphaA.y;
        else if (lid < 2.5) subA = uSubAlphaA.z;
        else if (lid < 3.5) subA = uSubAlphaA.w;
        else if (lid < 4.5) subA = uSubAlphaB.x;
        else if (lid < 5.5) subA = uSubAlphaB.y;
        else subA = uSubAlphaB.z;

        if (subA < 0.005) {
          vPack = vec4(lid, -1.0, 0.0, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec3 p = position;
        float auxA = 0.0;
        float auxB = 0.0;

        if (lid < 0.5 || lid > 4.5) {
          p = mix(position, aAux0.xyz, uMorph);
          if (lid > 4.5) auxA = aAux1.x;
        } else if (lid < 1.5) {
          p = position;
        } else if (lid < 2.5) {
          float s = position.x;
          float side = position.y;
          float twistSign = aAux1.x;
          float lagMul = aAux1.y;
          float halfW = aAux1.z * sin(clamp(s, 0.0, 1.0) * 3.14159265);
          float phase = aAux1.w;
          float tNow = max(uTLaunch, uTime);
          float zNow = evalTravelZ(tNow, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime);
          float tSample = max(uTLaunch, uTime - s * uWakeLag * lagMul);
          float zDelta = evalTravelZ(tSample, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime) - zNow;
          float helixA = s * 7.5 * twistSign - uTime * 14.0 * twistSign + phase;
          float helixR = (0.05 + 0.18 * sin(s * 3.14159)) * uScaleR;
          float converge = mix(1.0, 0.76, pow(s, 1.25));
          vec3 center = vec3(
            aAux0.x * converge + cos(helixA) * helixR,
            aAux0.y + sin(helixA) * helixR * 0.80,
            aAux0.z + zDelta
          );
          vec3 ribbonDir = vec3(-sin(helixA), cos(helixA), 0.0);
          p = center + ribbonDir * (side * halfW);
        } else if (lid < 3.5) {
          auxA = aAux1.y;
          float jitter = sin(uv.x * 8.0 - uTime * 22.0 + aAux1.y) * 0.022 * sin(uv.x * 3.14159);
          p = position + vec3(0.0, jitter, jitter * 0.35);
        } else {
          auxB = aAux1.x;
          if (aAux1.x > uDensity) {
            vPack = vec4(lid, -1.0, auxB, 0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float cyc = fract((uTime - uTLaunch) * 2.6 * aAux1.y + aAux1.x);
          auxA = cyc;
          float tFlightEndLocal = uTLaunch + uFlightSpan;
          float tNow = clamp(uTime, uTLaunch, tFlightEndLocal);
          float zNow = evalTravelZ(tNow, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime);
          float tSample = max(uTLaunch, tNow - cyc * 0.22);
          float zDelta = evalTravelZ(tSample, uTLaunch, uFlightSpan, uTravelDist, uLinearMode, uStopTime) - zNow;
          float converge = mix(1.0, 0.76, cyc);
          float scatterAmt = smoothstep(0.88, 0.14, subA);
          float angJ = (aAux1.x - 0.5) * 1.45 * scatterAmt;
          float ca = cos(angJ), sa = sin(angJ);
          vec3 rotLoc = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca);
          vec3 center = vec3(
            aAux0.x * converge + (aAux1.x - 0.5) * 1.85 * scatterAmt * uScaleR,
            aAux0.y + (aAux1.y - 1.1) * 1.15 * scatterAmt * uScaleR,
            aAux0.z + zDelta - cyc * (0.48 + 1.18 * aAux1.y + 0.95 * scatterAmt) * uScaleR
          );
          float sc = smoothstep(0.0, 0.16, cyc) * (1.0 - smoothstep(0.55, 1.0, cyc));
          p = center + rotLoc * vec3(sc, sc, 0.65 + 0.55 * sc);
        }

        vPack = vec4(lid, auxA, auxB, subA);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uGlow;
      uniform float uTime;
      uniform float uMorph;
      uniform float uHeadU;
      uniform float uTailU;
      uniform float uSnapFlash;
      uniform float uDissolve;
      varying vec2 vUv;
      varying vec4 vPack;
      void main() {
        float lid = vPack.x;
        float subA = vPack.w;
        if (subA < 0.005) discard;
        float gLvl = clamp(uGlow, 0.0, 2.0);

        if (lid < 0.5) {
          float u = vUv.x, v = vUv.y;
          float sweepMask = (1.0 - smoothstep(uHeadU - 0.05, uHeadU + 0.01, u)) * smoothstep(uTailU - 0.02, uTailU + 0.06, u);
          float sinU = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float across = smoothstep(0.0, 0.24, v) * smoothstep(1.0, 0.72, v);
          float ridge = texRidge(vec2(u * 12.0 - uTime * 3.8, v * 2.0));
          float diss = 1.0 - smoothstep(0.35, 0.85, uDissolve + (1.0 - ridge) * 0.25);
          float a = across * pow(max(0.0001, sinU), 0.56) * sweepMask * diss * subA * (0.34 + 0.24 * uMorph + uSnapFlash * 0.42);
          if (a < 0.008) discard;
          vec3 col = mix(uColorPrimary, uColorAccent, 0.50);
          col = mix(col, uColorCore * (1.16 + uSnapFlash * 0.44), smoothstep(0.36, 0.84, across));
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else if (lid < 1.5) {
          float sinU = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
          float n = texRidge(vec2(vUv.x * 12.0, vUv.y * 2.5 - uTime * 4.5));
          float lip = smoothstep(0.08, 0.55, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
          float razor = smoothstep(0.80, 0.95, vUv.y);
          float a = lip * pow(max(0.0001, sinU), 0.72) * (0.44 + 0.46 * n) * subA * 0.58;
          if (a < 0.012) discard;
          vec3 col = mix(uColorPrimary * 1.05, uColorAccent * 0.96, vUv.y * 0.55);
          col = mix(col, uColorCore * 1.20, razor * smoothstep(0.28, 0.75, a));
          gl_FragColor = vec4(col * min(uIntensity, 1.12), clamp(a, 0.0, 0.78));
        } else if (lid < 2.5) {
          float s = vUv.x;
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float needle = smoothstep(0.0, 0.14, s) * (1.0 - smoothstep(0.45, 1.0, s));
          float sharp = smoothstep(0.10, 0.55, across);
          float a = sharp * needle * subA;
          if (a < 0.008) discard;
          vec3 col = mix(uColorMid, uColorPrimary, across);
          col = mix(col, uColorCore * 1.28, smoothstep(0.55, 0.92, across) * (1.0 - s * 0.65));
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else if (lid < 3.5) {
          // 3: flightEdgeFilaments (geo widened 1.72x -> crisp inner core + smooth cyan corona!)
          float dAcross = abs(vUv.y * 2.0 - 1.0);
          float coreAcross = max(0.0, 1.0 - dAcross * 1.72);
          float coreMask = smoothstep(0.15, 0.65, coreAcross);
          float corona = exp(-dAcross * dAcross * 4.5) * (1.0 - smoothstep(0.72, 1.0, dAcross)) * 0.42 * gLvl;
          float pulse = fract(uTime * 3.6 + vPack.y * 0.159);
          float arc = smoothstep(pulse - 0.52, pulse, vUv.x) * smoothstep(pulse + 0.14, pulse - 0.05, vUv.x);
          float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float a = clamp((coreMask + corona) * (0.35 + 0.65 * arc) * ends * subA, 0.0, 1.0);
          if (a < 0.008) discard;
          vec3 col = mix(uColorPrimary, uColorAccent, coreAcross);
          col = mix(col, uColorCore * 1.48, smoothstep(0.45, 0.88, coreAcross) * coreMask);
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else if (lid < 4.5) {
          // 4: flightVelocitySlivers (geo expanded 1.24x len, 2.55x wid -> razor needle core + lush elliptical blue-cyan aura!)
          float vCycle = vPack.y;
          float vSeed = vPack.z;
          if (vCycle < 0.0) discard;
          float staggerFade = smoothstep(vSeed * 0.62, vSeed * 0.62 + 0.36, subA);
          float dxRaw = abs(vUv.x * 2.0 - 1.0);
          float dyRaw = vUv.y;
          float dxC = dxRaw * 2.55;
          float dyC = (dyRaw - 0.5) * 1.24 + 0.5;
          float inLen = step(0.0, dyC) * step(dyC, 1.0);
          float widthAtY = smoothstep(0.0, 0.72, dyC) * smoothstep(1.0, 0.76, dyC) * inLen;
          float coreMask = 1.0 - smoothstep(widthAtY * 0.72, widthAtY + 0.09, dxC);
          float dyEll = (dyRaw - 0.56) / 0.52;
          float rEll2 = dxRaw * dxRaw * 1.05 + dyEll * dyEll * 0.88;
          float glowMask = exp(-rEll2 * 3.8) * (1.0 - smoothstep(0.66, 1.0, sqrt(rEll2))) * 0.52 * gLvl;
          float env = smoothstep(0.0, 0.16, vCycle) * (1.0 - smoothstep(0.58, 1.0, vCycle));
          float coreA = coreMask * env * staggerFade;
          float glowA = glowMask * env * staggerFade;
          float a = clamp(coreA + glowA, 0.0, 0.94);
          if (a < 0.010) discard;
          vec3 coreCol = mix(uColorMid * 1.18, uColorPrimary * 1.14, clamp(dyC, 0.0, 1.0));
          coreCol = mix(coreCol, uColorCore * 1.38, smoothstep(0.54, 0.90, clamp(dyC, 0.0, 1.0)) * clamp(1.0 - dxC, 0.0, 1.0));
          vec3 glowCol = mix(uColorMid * 1.22, uColorPrimary * 1.16, exp(-rEll2 * 2.8));
          // Un-square SRC_ALPHA while keeping alpha smoothly zeroed at quad borders for transparent WebGL / 2D Atlas!
          vec3 rgbPre = (coreCol * (coreA * 0.86) + glowCol * (glowA * 0.78)) * uIntensity;
          float outA = clamp(max(a, max(rgbPre.r, max(rgbPre.g, rgbPre.b))), 0.0, 1.0);
          gl_FragColor = vec4(rgbPre / max(outA, 0.001), outA);
        } else if (lid < 5.5) {
          // 5: heroBladeGlowHalo (dual-plane morphing Level-2 cyan aura -> un-squared SRC_ALPHA for crisp ~20px bloom!)
          float u = vUv.x;
          float v = vUv.y;
          float curveLag = pow(max(0.0, 1.0 - clamp(v * 1.25 - 0.06, 0.0, 1.0)), 0.72) * 0.28 * (1.0 - uMorph);
          float diagHead = uHeadU - curveLag;
          float sweepMask = (1.0 - smoothstep(diagHead - 0.04, diagHead + 0.025, u)) * smoothstep(uTailU - 0.02, uTailU + 0.06, u);
          float sinU = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float diss = 1.0 - smoothstep(0.10, 0.82, uDissolve);
          float isVert = vPack.y;
          float gEnv;
          float edgeKill;
          if (isVert < 0.5) {
            // Horizontal aura: blade razor rim peaks around v ~= 0.72, tight+mid smooth optical bleed past outer edge!
            float rimV = mix(0.74, 0.68, uMorph);
            float dOut = (v - rimV) / (1.0 - rimV);
            float dIn  = (rimV - v) / rimV;
            float d = (v >= rimV) ? dOut : (dIn * 0.92);
            gEnv = exp(-d * d * 7.5) * 0.26 + exp(-d * d * 2.6) * 0.13;
            edgeKill = smoothstep(0.0, 0.16, v) * smoothstep(1.0, 0.72, v);
          } else {
            // Vertical orthogonal glow skirt along razor crest (for grazing / side / low angles!)
            float d = abs(v * 2.0 - 1.0);
            gEnv = exp(-d * d * 7.2) * 0.20 + exp(-d * d * 2.6) * 0.09;
            edgeKill = 1.0 - smoothstep(0.66, 1.0, d);
          }
          float halo = gEnv * edgeKill * pow(max(0.0001, sinU), 0.48) * sweepMask * diss * subA * gLvl * (1.0 + uSnapFlash * 0.40);
          if (halo < 0.005) discard;
          vec3 col = mix(uColorMid * 1.16, uColorPrimary * 1.24, clamp(gEnv * 2.4, 0.0, 1.0));
          col = mix(col, uColorAccent * 1.18, smoothstep(0.22, 0.40, gEnv) * 0.48);
          gl_FragColor = vec4(col * min(uIntensity, 1.12), clamp(halo, 0.0, 0.48));
        } else {
          // 6: heroUpperGlowHalo (soft Level-2 cyan aura hugging upper calligraphy arc — un-squared SRC_ALPHA!)
          float u = vUv.x;
          float d = abs(vUv.y * 2.0 - 1.0);
          float headDelayed = clamp((uHeadU - 0.04) / 0.92, 0.0, 1.0);
          float sweepMask = smoothstep(headDelayed + 0.01, headDelayed - 0.04, u);
          float sinU = sin(clamp(u, 0.0, 1.0) * 3.14159265);
          float flightAtten = mix(1.0, (vPack.y < 0.5 ? 0.52 : 0.30), uMorph);
          float diss = 1.0 - smoothstep(0.15, 0.72, uDissolve);
          float gEnv = (exp(-d * d * 5.8) * 0.28 + exp(-d * d * 2.1) * 0.11) * (1.0 - smoothstep(0.66, 1.0, d));
          float halo = gEnv * pow(max(0.0001, sinU), 0.45) * sweepMask * flightAtten * diss * subA * gLvl;
          if (halo < 0.005) discard;
          vec3 col = mix(uColorMid * 1.14, uColorPrimary * 1.24, exp(-d * d * 4.0));
          gl_FragColor = vec4(col * min(uIntensity, 1.12), clamp(halo, 0.0, 0.42));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_wave_add");
		const finaleNormalMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.NormalBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorDeep,
				uColorAccent,
				uIntensity,
				uDensity,
				uScaleR,
				uAct4Time: { value: 0 },
				uSubAlpha: { value: new three.Vector2(0, 0) }
			},
			vertexShader: `
      attribute vec3 aVecA;  // sub0: cross-section offset; sub1: aAnchor
      attribute vec4 aBand;  // sub0: [bandType, delay, life, driftZ]; sub1: aDrift [vx, vy, vz, tangYaw]
      attribute vec4 aExtra; // sub0: [uOrig, yLift, phase, -1.0]; sub1: aTiming [delay, life, rollSpd, seedVal>=0]
      uniform float uAct4Time;
      uniform float uDensity;
      uniform float uScaleR;
      uniform vec2 uSubAlpha;
      varying vec2 vUv;
      varying vec4 vPack; // [layerId, bandType, ageT, activeT_or_subAlpha]
      void main() {
        vUv = uv;
        float isPetal = (aExtra.w >= -0.5) ? 1.0 : 0.0;
        float subA = (isPetal < 0.5) ? uSubAlpha.x : uSubAlpha.y;
        if (subA < 0.005) {
          vPack = vec4(isPetal, 0.0, -1.0, -1.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        if (isPetal < 0.5) {
          float vType = aBand.x;
          float age = uAct4Time - aBand.y;
          float ageT = age / max(0.01, aBand.z);
          if (ageT <= 0.0 || ageT >= 1.0) {
            vPack = vec4(0.0, vType, -1.0, -1.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float easeOut = 1.0 - pow(1.0 - ageT, 2.1);
          float shrink = smoothstep(0.18, 0.98, ageT) * 0.44;
          float uTail = shrink;
          float uHead = 1.0 - shrink * 0.85;
          float activeT = clamp((uv.x - uTail) / max(0.02, uHead - uTail), 0.0, 1.0);
          float needleProfile = pow(sin(activeT * 3.14159265), vType < 0.5 ? 0.92 : 1.32);
          float sideWave = sin(uv.x * 6.283 + aExtra.z - ageT * 4.5) * (vType < 0.5 ? 0.08 : 0.16) * easeOut * uScaleR;
          float wingSign = (aExtra.x < 0.48) ? -1.0 : ((aExtra.x > 0.52) ? 1.0 : 0.0);
          vec3 drift = vec3(
            wingSign * (vType < 0.5 ? 0.36 : 0.52) * easeOut * uScaleR,
            aExtra.y * easeOut + sideWave,
            aBand.w * easeOut
          );
          float widthMul = (vType < 0.5)
            ? (needleProfile * mix(1.0, 0.62, ageT))
            : max(0.28, needleProfile * mix(1.0, 0.68, ageT));
          vec3 p = position + drift + aVecA * widthMul;
          vPack = vec4(0.0, vType, ageT, activeT);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        } else {
          float age = uAct4Time - aExtra.x;
          float ageT = age / max(0.01, aExtra.y);
          if (ageT <= 0.0 || ageT >= 1.0 || aExtra.w > uDensity) {
            vPack = vec4(1.0, 0.0, -1.0, 0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float ease = 1.0 - pow(1.0 - ageT, 2.0);
          float sc = smoothstep(0.0, 0.14, ageT) * (1.0 - smoothstep(0.55, 1.0, ageT) * 0.55);
          float roll = aExtra.z * ease * 0.45;
          float cr = cos(roll), sr = sin(roll);
          vec3 lp = vec3(position.x, position.y * cr - position.z * sr, position.y * sr + position.z * cr) * sc;
          float cy = cos(aBand.w), sy = sin(aBand.w);
          vec3 rotP = vec3(lp.x * cy + lp.z * sy, lp.y, -lp.x * sy + lp.z * cy);
          vec3 center = aVecA + aBand.xyz * ease * aExtra.y;
          vPack = vec4(1.0, 0.0, ageT, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center + rotP, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform vec2 uSubAlpha;
      varying vec2 vUv;
      varying vec4 vPack;
      void main() {
        float vAgeT = vPack.z;
        if (vAgeT <= 0.0 || vAgeT >= 1.0) discard;
        if (vPack.x < 0.5) {
          float vType = vPack.y;
          float vActiveT = vPack.w;
          if (vActiveT <= 0.002 || vActiveT >= 0.998) discard;
          float v = vUv.y;
          float across = 1.0 - abs(v * 2.0 - 1.0);
          float tipEnv = smoothstep(0.0, 0.16, vActiveT) * smoothstep(1.0, 0.84, vActiveT);
          float fade = smoothstep(0.0, 0.10, vAgeT) * (1.0 - smoothstep(0.54, 1.0, vAgeT));
          if (vType < 0.5) {
            float windFlow = texFbm(vec2(vUv.x * 4.2 - vAgeT * 0.9, v * 3.4));
            float windStreak = texRidge(vec2(vUv.x * 6.8 - vAgeT * 1.4, v * 2.2));
            float shredField = windFlow * 0.52 + windStreak * 0.48;
            float cut = vAgeT * 0.88;
            float erode = smoothstep(cut - 0.06, cut + 0.08, shredField * 0.55 + v * 0.55);
            float a = smoothstep(0.12, 0.30, across) * tipEnv * erode * fade * uSubAlpha.x;
            if (a < 0.18) discard;
            vec3 col = mix(uColorMid * 1.24, uColorPrimary * 1.08, smoothstep(0.10, 0.62, v));
            col = mix(col, uColorAccent, smoothstep(0.50, 0.80, v) * 0.58);
            col = mix(col, uColorCore * 1.22, smoothstep(0.74, 0.92, v) * smoothstep(0.32, 0.80, a));
            gl_FragColor = vec4(col * uIntensity, clamp(smoothstep(0.16, 0.42, a) * 0.94, 0.0, 0.94));
          } else {
            float silkTipFade = smoothstep(0.06, 0.26, vActiveT) * smoothstep(0.94, 0.74, vActiveT);
            float a = smoothstep(0.06, 0.48, across) * silkTipFade * fade * uSubAlpha.x * 0.88;
            if (a < 0.03) discard;
            vec3 col = mix(uColorMid * 1.18, uColorPrimary, smoothstep(0.08, 0.52, across));
            col = mix(col, uColorAccent, smoothstep(0.42, 0.78, across));
            col = mix(col, uColorCore * 1.18, smoothstep(0.66, 0.94, across) * smoothstep(0.25, 0.75, a));
            gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.92));
          }
        } else {
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float ends = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float fade = smoothstep(0.0, 0.12, vAgeT) * (1.0 - smoothstep(0.56, 1.0, vAgeT));
          float a = smoothstep(0.08, 0.36, across) * ends * fade * vPack.w;
          if (a < 0.014) discard;
          vec3 col = mix(uColorMid, uColorPrimary, smoothstep(0.15, 0.72, vUv.y));
          col = mix(col, uColorAccent, smoothstep(0.45, 0.85, across) * 0.5);
          col = mix(col, uColorCore * 1.24, smoothstep(0.62, 0.94, vUv.y) * (1.0 - vAgeT * 0.55));
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.92));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs9_finale_norm");
		const finaleAddMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.AdditiveBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorAccent,
				uIntensity,
				uDensity,
				uGlow,
				uScaleR,
				uDecompProg: { value: 0 },
				uAct4Time: { value: 0 },
				uSubAlpha: { value: new three.Vector3(0, 0, 0) }
			},
			vertexShader: `
      attribute vec3 aAnchor; // sub0: aDir; sub1: aAnchor; sub2: cross-section offset (2.15x)
      attribute vec3 aTang;
      attribute vec4 aDrift;  // sub0: w=-1; sub1: [vx,vy,vz, isStar>=0]; sub2: [bandType, delay, life, -2]
      attribute vec4 aTiming; // sub1: [delay,life,sizeA,sizeB]; sub2: [uOrig, yLift, phase, driftZ]
      uniform float uDecompProg;
      uniform float uAct4Time;
      uniform float uDensity;
      uniform float uScaleR;
      uniform vec3 uSubAlpha;
      varying vec2 vUv;
      varying vec4 vPack; // [kind (0=decomp, 1=dust, 2=fragGlow), ageT_or_prog, isStar_or_activeT, subAlpha]
      void main() {
        vUv = uv;
        float kind = (aDrift.w < -1.5) ? 2.0 : ((aDrift.w < -0.5) ? 0.0 : 1.0);
        float subA = (kind < 0.5) ? uSubAlpha.x : ((kind < 1.5) ? uSubAlpha.y : uSubAlpha.z);
        if (subA < 0.005) {
          vPack = vec4(kind, -1.0, 0.0, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        if (kind < 0.5) {
          float push = (1.0 - pow(1.0 - clamp(uDecompProg, 0.0, 1.0), 2.2)) * 0.42 * uScaleR;
          vec3 p = position + aAnchor * push * (0.38 + 0.62 * uv.y);
          vPack = vec4(0.0, uDecompProg, 0.0, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        } else if (kind < 1.5) {
          float age = uAct4Time - aTiming.x;
          float ageT = age / max(0.01, aTiming.y);
          if (ageT <= 0.0 || ageT >= 1.0 || fract(aTiming.x * 13.7) > uDensity) {
            vPack = vec4(1.0, -1.0, aDrift.w, 0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float ease = 1.0 - pow(1.0 - ageT, 1.9);
          vec3 center = aAnchor + aDrift.xyz * ease * aTiming.y;
          vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
          vec3 mvTang = normalize(mat3(modelViewMatrix) * aTang + vec3(0.0001, 0.0, 0.0));
          vec2 dir2 = (aDrift.w > 0.5) ? vec2(1.0, 0.0) : normalize(mvTang.xy + vec2(0.0001, 0.0));
          vec2 perp2 = vec2(-dir2.y, dir2.x);
          float sc = smoothstep(0.0, 0.18, ageT) * (1.0 - smoothstep(0.55, 1.0, ageT));
          vec3 mvPos = mvCenter.xyz;
          mvPos.xy += dir2 * (position.x * aTiming.z * sc) + perp2 * (position.y * aTiming.w * sc);
          vPack = vec4(1.0, ageT, aDrift.w, subA);
          gl_Position = projectionMatrix * vec4(mvPos, 1.0);
        } else {
          // 2: finaleFragsForGlow (soft cyan Level-2 aura behind fractured blade bands & gossamer silks!)
          float vType = aDrift.x;
          float age = uAct4Time - aDrift.y;
          float ageT = age / max(0.01, aDrift.z);
          if (ageT <= 0.0 || ageT >= 1.0) {
            vPack = vec4(2.0, -1.0, -1.0, 0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float easeOut = 1.0 - pow(1.0 - ageT, 2.1);
          float shrink = smoothstep(0.18, 0.98, ageT) * 0.44;
          float uTail = shrink;
          float uHead = 1.0 - shrink * 0.85;
          float activeT = clamp((uv.x - uTail) / max(0.02, uHead - uTail), 0.0, 1.0);
          float needleProfile = pow(sin(activeT * 3.14159265), vType < 0.5 ? 0.92 : 1.32);
          float sideWave = sin(uv.x * 6.283 + aTiming.z - ageT * 4.5) * (vType < 0.5 ? 0.08 : 0.16) * easeOut * uScaleR;
          float wingSign = (aTiming.x < 0.48) ? -1.0 : ((aTiming.x > 0.52) ? 1.0 : 0.0);
          vec3 drift = vec3(
            wingSign * (vType < 0.5 ? 0.36 : 0.52) * easeOut * uScaleR,
            aTiming.y * easeOut + sideWave,
            aTiming.w * easeOut
          );
          float widthMul = (vType < 0.5)
            ? (needleProfile * mix(1.0, 0.62, ageT))
            : max(0.28, needleProfile * mix(1.0, 0.68, ageT));
          vec3 p = position + drift + aAnchor * widthMul;
          vPack = vec4(2.0, ageT, activeT, subA);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uGlow;
      varying vec2 vUv;
      varying vec4 vPack;
      void main() {
        float subA = vPack.w;
        if (subA < 0.005) discard;
        float gLvl = clamp(uGlow, 0.0, 2.0);
        if (vPack.x < 0.5) {
          float uProgress = vPack.y;
          float sinU = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
          float n = texRidge(vec2(vUv.x * 11.0, vUv.y * 2.8 - uProgress * 1.8));
          float lip = smoothstep(0.14, 0.68, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
          float erode = smoothstep(uProgress * 0.78 - 0.12, uProgress * 0.78 + 0.18, pow(n, 1.2) * 0.68 + vUv.y * 0.42);
          float softAura = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.55, vUv.y) * 0.28 * gLvl;
          float a = (lip * erode * 0.82 + softAura) * pow(max(0.0001, sinU), 0.68) * subA;
          if (a < 0.012) discard;
          vec3 col = mix(uColorMid * 1.45, uColorPrimary * 1.35, smoothstep(0.20, 0.85, vUv.y));
          col = mix(col, uColorCore * 1.28, smoothstep(0.76, 0.94, vUv.y) * smoothstep(0.38, 0.85, a));
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.84));
        } else if (vPack.x < 1.5) {
          // 1: finaleAuraDust (geo expanded 1.65x -> crisp 1:1 star/sliver core + soft cyan sparkle halo!)
          float vAgeT = vPack.y;
          if (vAgeT <= 0.0 || vAgeT >= 1.0) discard;
          vec2 pRaw = vUv * 2.0 - 1.0;
          float dRaw = length(pRaw);
          vec2 p = pRaw * 1.65;
          float d = length(p);
          float shape;
          if (vPack.z > 0.5) {
            float ax = abs(p.x), ay = abs(p.y);
            float sH = smoothstep(0.14 * max(0.0, 1.0 - ax * 0.72), 0.0, ay) * smoothstep(1.0, 0.06, ax);
            float sV = smoothstep(0.14 * max(0.0, 1.0 - ay * 0.72), 0.0, ax) * smoothstep(1.0, 0.06, ay);
            float glowHalo = exp(-dRaw * dRaw * 5.2) * (1.0 - smoothstep(0.68, 1.0, dRaw)) * 0.36 * gLvl;
            shape = max(max(sH, sV), smoothstep(0.28, 0.0, d)) + glowHalo;
          } else {
            float coreDia = 1.0 - smoothstep(0.58, 0.96, abs(p.x) + abs(p.y));
            float haloDia = exp(-dRaw * dRaw * 5.0) * (1.0 - smoothstep(0.68, 1.0, dRaw)) * 0.30 * gLvl;
            shape = coreDia + haloDia;
          }
          float fade = smoothstep(0.0, 0.16, vAgeT) * (1.0 - smoothstep(0.52, 1.0, vAgeT));
          float a = clamp(shape * fade * subA, 0.0, 1.0);
          if (a < 0.01) discard;
          vec3 col = mix(uColorPrimary, uColorAccent, smoothstep(0.18, 0.68, shape));
          col = mix(col, mix(uColorAccent, uColorCore, 0.58) * 1.24, smoothstep(0.68, 0.98, shape));
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else {
          // 2: finaleFragsForGlow (soft cyan Level-2 glow halo around Act 4 fractured bands & gossamer silks — un-squared!)
          float vAgeT = vPack.y;
          float vActiveT = vPack.z;
          if (vAgeT <= 0.0 || vAgeT >= 1.0 || vActiveT <= 0.002 || vActiveT >= 0.998) discard;
          float dAcross = abs(vUv.y * 2.0 - 1.0);
          float tipEnv = smoothstep(0.0, 0.18, vActiveT) * smoothstep(1.0, 0.82, vActiveT);
          float fade = smoothstep(0.0, 0.10, vAgeT) * (1.0 - smoothstep(0.54, 1.0, vAgeT));
          float gEnv = exp(-dAcross * dAcross * 4.4) * (1.0 - smoothstep(0.68, 1.0, dAcross));
          float a = gEnv * tipEnv * fade * subA * gLvl * 0.36;
          if (a < 0.006) discard;
          vec3 col = mix(uColorMid * 1.18, uColorPrimary * 1.26, exp(-dAcross * dAcross * 3.5));
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.46));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_finale_add");
		const hitNormalMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.NormalBlending,
			side: three.DoubleSide,
			uniforms: {
				uNoiseTex: { value: noiseTex },
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorDeep,
				uColorAccent,
				uIntensity,
				uDensity,
				uGlow,
				uBurstPosScale,
				uBurstAgeDur,
				uSubVis: { value: new three.Vector4(1, 1, 1, 1) }
			},
			vertexShader: `
      attribute vec4 aHit0; // [slot, layerId (0..3), p0, p1]
      attribute vec4 aHit1; // sub0: aCloud; sub2: [aThick.xyz, 0]
      attribute float aHit2; // sub0: seedVal
      ${PICK_BURST_GLSL}
      uniform float uDensity;
      uniform vec4 uSubVis;
      varying vec2 vUv;
      varying vec4 vPack; // [layerId, vT, seedOrPhaseOrRing, 0]
      void main() {
        vUv = uv;
        float lid = aHit0.y;
        float vis = (lid < 0.5) ? uSubVis.x : ((lid < 1.5) ? uSubVis.y : ((lid < 2.5) ? uSubVis.z : uSubVis.w));
        vec4 ps, ad;
        pickBurst(aHit0.x, ps, ad);
        if (vis < 0.5 || ps.w <= 0.0 || ad.x < 0.0) {
          vPack = vec4(lid, -1.0, 0.0, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        if (lid < 0.5) {
          // 0: hitSoftSmokeClouds
          float t = (ad.x - aHit0.z) / 0.56;
          vPack = vec4(0.0, t, aHit2, 0.0);
          if (t <= 0.0 || t >= 1.0 || aHit2 > uDensity) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float ease = 1.0 - pow(1.0 - t, 2.1);
          vec3 center = ps.xyz + aHit1.xyz * (ease * 0.58 * ps.w);
          float sc = aHit1.w * ps.w * (0.55 + 1.45 * ease);
          float ang = aHit0.w * t + aHit2 * 6.283;
          float ca = cos(ang), sa = sin(ang);
          vec2 rot = vec2(position.x * ca - position.y * sa, position.x * sa + position.y * ca) * sc;
          vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
          mvCenter.xy += rot;
          gl_Position = projectionMatrix * mvCenter;
        } else if (lid < 1.5) {
          // 1: hitExitLanceCone
          float t = (ad.x - aHit0.z) / 0.25;
          vPack = vec4(1.0, t, aHit0.w, 0.0);
          if (t <= 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float ease = 1.0 - pow(1.0 - t, 2.5);
          float lenSc = ps.w * (0.32 + 0.96 * ease);
          float radSc = ps.w * (0.55 + 0.65 * ease) * (1.0 - smoothstep(0.60, 1.0, t) * 0.45);
          vec3 p = vec3(position.x * radSc, position.y * radSc, position.z * lenSc);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(ps.xyz + p, 1.0);
        } else if (lid < 2.5) {
          // 2: hitCrescentShockArcs
          float t = (ad.x - aHit0.w) / 0.34;
          vPack = vec4(2.0, t, aHit0.z, 0.0);
          if (t <= 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float ease = 1.0 - pow(1.0 - t, 2.4);
          float radSc = ps.w * (0.56 + 1.88 * ease);
          float thickSc = ps.w * mix(1.08, 0.20, pow(ease, 0.72));
          vec3 centerPos = vec3(position.x * radSc, position.y * radSc, position.z * ps.w + ease * 1.10 * ps.w);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(ps.xyz + centerPos + aHit1.xyz * thickSc, 1.0);
        } else {
          // 3: hitSpatialRiftCut
          float t = ad.x / 0.38;
          vPack = vec4(3.0, t, 0.0, 0.0);
          if (t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float openCurve = 1.0 - pow(1.0 - min(1.0, (t + 0.08) * 4.5), 3.0);
          float zipShut = 1.0 - smoothstep(0.55, 1.0, t);
          float lenSc = ps.w * (0.58 + 0.78 * openCurve) * (0.28 + 0.72 * zipShut);
          float widSc = ps.w * mix(1.48, 0.16, pow(t, 0.60));
          float ca = 0.9659, sa = -0.2588;
          vec3 p = vec3(position.x * lenSc, position.y * widSc, position.z * lenSc);
          vec3 rot = vec3(p.x * ca - p.y * sa, p.x * sa + p.y * ca, p.z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(ps.xyz + rot, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      ${NOISE_GLSL}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uGlow;
      varying vec2 vUv;
      varying vec4 vPack;
      void main() {
        float lid = vPack.x;
        float vT = vPack.y;
        if (vT < 0.0 || vT >= 1.0) discard;

        if (lid < 0.5) {
          // 0: hitSoftSmokeClouds
          if (vT <= 0.0) discard;
          float vSeed = vPack.z;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r >= 0.96) discard;
          vec2 warpUv = vUv * 1.85 + vec2(vSeed * 4.1, -vT * 0.42);
          float w1 = texBillow(warpUv);
          float w2 = texFbm(warpUv * 1.65 + vec2(w1 * 0.65 - 0.32, -w1 * 0.55 + vT * 0.32));
          float cloud = w1 * 0.52 + w2 * 0.48;
          vec2 oA = vec2(cos(vSeed * 6.28), sin(vSeed * 6.28)) * 0.24;
          vec2 oB = vec2(cos(vSeed * 6.28 + 2.2), sin(vSeed * 6.28 + 2.2)) * 0.26;
          vec2 oC = vec2(cos(vSeed * 6.28 + 4.3), sin(vSeed * 6.28 + 4.3)) * 0.20;
          float lobe = max(
            1.0 - smoothstep(0.14, 0.68, length(p - oA)),
            max((1.0 - smoothstep(0.12, 0.64, length(p - oB))) * 0.92, (1.0 - smoothstep(0.12, 0.58, length(p - oC))) * 0.85)
          );
          float outerKill = 1.0 - smoothstep(0.68, 0.95, r);
          float wispMask = smoothstep(0.24 + vT * 0.22, 0.84, cloud * 0.64 + lobe * 0.58);
          float env = smoothstep(0.0, 0.14, vT) * (1.0 - smoothstep(0.45, 1.0, vT));
          float a = lobe * outerKill * wispMask * env * 0.46;
          if (a < 0.008) discard;
          vec3 vaporCol = mix(uColorMid * 1.25, uColorPrimary * 1.05, 0.48 + 0.42 * cloud);
          vaporCol = mix(vaporCol, uColorAccent, smoothstep(0.55, 0.92, cloud) * 0.42);
          vaporCol *= 1.0 + 0.30 * clamp(uGlow, 0.0, 1.5);
          gl_FragColor = vec4(vaporCol, clamp(a, 0.0, 0.48));
        } else if (lid < 1.5) {
          // 1: hitExitLanceCone
          if (vT <= 0.0) discard;
          float vPhase = vPack.z;
          float v = vUv.x;
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float n = texRidge(vec2(v * 3.6 - vT * 2.6 + vPhase * 0.3, vUv.y * 2.2 + vPhase));
          float tipMask = smoothstep(0.0, 0.12, v) * (1.0 - smoothstep(0.52 + n * 0.34, 0.96, v));
          float sideEdge = smoothstep(0.05 + (1.0 - n) * 0.20, 0.34 + (1.0 - n) * 0.16, across);
          float erode = smoothstep(vT * 0.84 - 0.12, vT * 0.84 + 0.12, n * 0.65 + (1.0 - v) * 0.42);
          float fade = smoothstep(0.0, 0.07, vT) * (1.0 - smoothstep(0.46, 1.0, vT));
          float rawA = tipMask * sideEdge * erode * fade * 0.95;
          if (rawA < 0.08) discard;
          float a = clamp(smoothstep(0.08, 0.30, rawA) * 0.94, 0.0, 0.94);
          vec3 col = mix(uColorMid * 1.24, uColorPrimary * 1.08, smoothstep(0.10, 0.58, across));
          col = mix(col, uColorAccent, smoothstep(0.46, 0.82, across) * (1.0 - v * 0.55) * 0.58);
          float rootHot = smoothstep(0.62, 0.92, across) * (1.0 - smoothstep(0.14, 0.58, v)) * smoothstep(0.40, 0.85, a);
          col = mix(col, uColorCore * 1.18, rootHot);
          gl_FragColor = vec4(col * min(uIntensity, 1.12), a);
        } else if (lid < 2.5) {
          // 2: hitCrescentShockArcs
          if (vT <= 0.0) discard;
          float retract = smoothstep(0.28, 0.98, vT) * 0.38;
          float tipEnv = smoothstep(retract, retract + 0.14, vUv.x) * smoothstep(1.0 - retract, 1.0 - retract - 0.14, vUv.x);
          float band = smoothstep(0.06, 0.42, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
          float sharpLead = smoothstep(0.45, 0.84, vUv.y);
          float fade = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.72, 1.0, vT));
          float a = band * tipEnv * fade * 0.92;
          if (a < 0.04) discard;
          vec3 col = mix(uColorMid * 1.50, uColorPrimary * 1.55, smoothstep(0.10, 0.65, vUv.y));
          col = mix(col, uColorAccent * 1.38, sharpLead * 0.68);
          col = mix(col, uColorCore * 1.38, smoothstep(0.62, 0.88, vUv.y) * (1.0 - smoothstep(0.45, 0.92, vT)) * 0.78);
          gl_FragColor = vec4(col * min(uIntensity, 1.18), clamp(a, 0.0, 0.92));
        } else {
          // 3: hitSpatialRiftCut
          float x = vUv.x * 2.0 - 1.0;
          float y = abs(vUv.y * 2.0 - 1.0);
          float profile = max(0.0, 1.0 - x * x);
          float mask = 1.0 - smoothstep(profile * 0.68, profile + 0.08, y);
          float core = 1.0 - smoothstep(profile * 0.25, profile * 0.48 + 0.02, y);
          float fade = 1.0 - smoothstep(0.45, 1.0, vT);
          float a = mask * fade;
          if (a < 0.015) discard;
          vec3 col = mix(uColorMid, uColorPrimary, smoothstep(0.15, 0.65, 1.0 - y));
          col = mix(col, uColorCore * 1.45, core);
          gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 0.95));
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs9_hit_norm");
		const hitAddMat = registerMat(new three.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: three.AdditiveBlending,
			side: three.DoubleSide,
			uniforms: {
				uColorCore,
				uColorPrimary,
				uColorMid,
				uColorAccent,
				uIntensity,
				uDensity,
				uGlow,
				uTime,
				uBurstPosScale,
				uBurstAgeDur,
				uSubVis: { value: new three.Vector3(1, 1, 1) }
			},
			vertexShader: `
      attribute vec4 aHit0; // [slot, layerId (0..2), phaseOrLen, wid]
      attribute vec4 aHit1; // sub1: [vx, vy, vz, life]
      attribute float aHit2; // sub1: seedVal
      ${PICK_BURST_GLSL}
      uniform float uTime;
      uniform float uDensity;
      uniform float uGlow;
      uniform vec3 uSubVis;
      varying vec2 vUv;
      varying vec3 vPack; // [layerId, vT, haloPad]
      void main() {
        vUv = uv;
        float lid = aHit0.y;
        float vis = (lid < 0.5) ? uSubVis.x : ((lid < 1.5) ? uSubVis.y : uSubVis.z);
        vec4 ps, ad;
        pickBurst(aHit0.x, ps, ad);
        if (vis < 0.5 || ps.w <= 0.0 || ad.x < 0.0) {
          vPack = vec3(lid, -1.0, 1.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        if (lid < 0.5) {
          // 0: hitMicroArcs
          float t = ad.x / 0.25;
          vPack = vec3(0.0, t, 1.0);
          if (t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float sc = ps.w * (0.72 + 0.65 * t);
          float snap = sin(uv.x * 10.0 - uTime * 32.0 + aHit0.z) * 0.04 * ps.w * sin(uv.x * 3.14159);
          vec3 p = ps.xyz + position * sc + vec3(snap, -snap * 0.7, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        } else if (lid < 1.5) {
          // 1: hitDirectionalSparks
          float t = ad.x / max(0.05, aHit1.w);
          vPack = vec3(1.0, t, 1.0);
          if (t >= 1.0 || aHit2 > uDensity) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float damp = (1.0 - exp(-t * 2.8)) / 2.8 * aHit1.w;
          vec3 center = ps.xyz + aHit1.xyz * (damp * ps.w);
          center.y -= 1.65 * t * t * aHit1.w * ps.w;
          vec3 instVel = aHit1.xyz * exp(-t * 2.8) + vec3(0.0, -3.3 * t * aHit1.w, 0.0);
          vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
          vec3 mvVel = normalize((modelViewMatrix * vec4(instVel, 0.0)).xyz + vec3(0.0001, 0.0, 0.0));
          vec2 dir2 = normalize(mvVel.xy + vec2(0.0001, 0.0));
          vec2 perp2 = vec2(-dir2.y, dir2.x);
          float lenSc = aHit0.z * ps.w * (1.25 - 0.65 * t);
          float widSc = aHit0.w * ps.w * (1.0 - 0.55 * t);
          mvCenter.xy += dir2 * (position.x * lenSc) + perp2 * (position.y * widSc);
          gl_Position = projectionMatrix * mvCenter;
        } else {
          // 2: hitCleaveFlash (geo ALREADY expanded 1.45x for single-pass Level-2 corona — NO double inflation!)
          float t = ad.x / 0.18;
          vPack = vec3(2.0, t, 1.45);
          if (t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float sc = ps.w * mix(1.22, 0.48, pow(t, 0.65));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(ps.xyz + position * sc, 1.0);
        }
      }
    `,
			fragmentShader: `
      ${FRAG_PRECISION}
      uniform vec3 uColorCore;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorMid;
      uniform vec3 uColorAccent;
      uniform float uIntensity;
      uniform float uGlow;
      varying vec2 vUv;
      varying vec3 vPack;
      void main() {
        float lid = vPack.x;
        float vT = vPack.y;
        if (vT < 0.0 || vT >= 1.0) discard;
        float gLvl = clamp(uGlow, 0.0, 2.0);
        if (lid < 0.5) {
          // 0: hitMicroArcs (geo widened 1.8x -> crisp electric bolt + cyan corona)
          float dAcross = abs(vUv.y * 2.0 - 1.0);
          float coreAcross = max(0.0, 1.0 - dAcross * 1.80);
          float coreMask = smoothstep(0.08, 0.50, coreAcross);
          float corona = exp(-dAcross * dAcross * 4.5) * (1.0 - smoothstep(0.70, 1.0, dAcross)) * 0.40 * gLvl;
          float tipTaper = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.68, 1.0, vUv.x));
          float fade = 1.0 - smoothstep(0.36, 1.0, vT);
          float a = clamp((coreMask + corona) * tipTaper * fade, 0.0, 1.0);
          if (a < 0.01) discard;
          vec3 col = mix(uColorPrimary, uColorAccent, smoothstep(0.25, 0.65, coreAcross));
          col = mix(col, uColorCore * 1.48, smoothstep(0.56, 0.90, coreAcross) * coreMask);
          gl_FragColor = vec4(col * uIntensity * a, a);
        } else if (lid < 1.5) {
          // 1: hitDirectionalSparks (geo expanded 1.18x len, 2.2x wid -> razor spark core + cyan streak halo)
          float dxRaw = vUv.x;
          float dyRaw = abs(vUv.y * 2.0 - 1.0);
          float dxC = (dxRaw - 0.5) * 1.18 + 0.5;
          float dyC = dyRaw * 2.20;
          float inLen = step(0.0, dxC) * step(dxC, 1.0);
          float wAtX = smoothstep(0.0, 0.74, dxC) * smoothstep(1.0, 0.78, dxC) * inLen;
          float coreMask = 1.0 - smoothstep(wAtX * 0.72, wAtX + 0.09, dyC);
          float dxEll = (dxRaw - 0.60) / 0.55;
          float r2 = dxEll * dxEll * 0.85 + dyRaw * dyRaw * 1.25;
          float halo = exp(-r2 * 4.6) * (1.0 - smoothstep(0.68, 1.0, sqrt(r2))) * 0.36 * gLvl;
          float fade = 1.0 - smoothstep(0.42, 1.0, vT);
          float coreA = coreMask * fade;
          float haloA = halo * fade;
          float a = clamp(coreA + haloA, 0.0, 1.0);
          if (a < 0.01) discard;
          vec3 coreCol = mix(uColorMid, uColorPrimary, clamp(dxC, 0.0, 1.0));
          coreCol = mix(coreCol, uColorAccent, smoothstep(0.45, 0.82, clamp(dxC, 0.0, 1.0)));
          coreCol = mix(coreCol, uColorCore * 1.50, smoothstep(0.60, 0.94, clamp(dxC, 0.0, 1.0)) * clamp(1.0 - dyC, 0.0, 1.0));
          vec3 col = coreCol * coreA + uColorPrimary * 1.22 * haloA;
          gl_FragColor = vec4(col * uIntensity, a);
        } else {
          // 2: hitCleaveFlash (1:1 BEFORE piercing diamond + rays, plus clean cyan-tinted Level-2 corona!)
          vec2 pRaw = vUv * 2.0 - 1.0;
          float dRaw = length(pRaw);
          vec2 p = pRaw * vPack.z;
          float ax = abs(p.x), ay = abs(p.y);
          float d = length(p);
          float wMain = 0.15 * pow(max(0.0, 1.0 - ax / 0.88), 1.85);
          float mainCleave = (wMain > 0.001 ? smoothstep(wMain, 0.0, ay) : 0.0) * pow(clamp(1.0 - ax / 0.88, 0.0, 1.0), 1.30);
          float wRayA = 0.085 * pow(max(0.0, 1.0 - d / 0.82), 1.95);
          float rayA = (wRayA > 0.001 ? smoothstep(wRayA, 0.0, abs(p.x * 0.42 - p.y * 0.90)) : 0.0) * pow(clamp(1.0 - d / 0.82, 0.0, 1.0), 1.60) * 0.96;
          float wRayB = 0.075 * pow(max(0.0, 1.0 - d / 0.76), 1.95);
          float rayB = (wRayB > 0.001 ? smoothstep(wRayB, 0.0, abs(p.x * 0.76 + p.y * 0.65)) : 0.0) * pow(clamp(1.0 - d / 0.76, 0.0, 1.0), 1.60) * 0.90;
          float diamond = pow(clamp(1.0 - (ax * 0.78 + ay * 1.22) / 0.44, 0.0, 1.0), 1.45);
          float sh = clamp(max(max(mainCleave, max(rayA, rayB)), diamond) * 1.24, 0.0, 1.50);
          float gTight = exp(-dRaw * dRaw * 12.0);
          float gMid   = exp(-dRaw * dRaw * 4.2);
          float gWide  = exp(-dRaw * dRaw * 1.7) * (1.0 - smoothstep(0.64, 1.0, dRaw));
          float aura   = (gTight * 0.30 + gMid * 0.18 + gWide * 0.06) * gLvl;
          float fade = pow(max(0.0, 1.0 - vT), 1.30);
          float a = clamp((sh + aura * 0.65) * fade, 0.0, 1.0);
          if (a < 0.015) discard;
          vec3 coreCol = mix(uColorPrimary * 1.48, uColorAccent * 1.42, smoothstep(0.16, 0.72, sh));
          coreCol = mix(coreCol, uColorCore * 1.78, smoothstep(0.46, 0.90, sh) * smoothstep(0.28, 0.80, a));
          vec3 auraCol = mix(uColorMid * 1.15, uColorPrimary * 1.28, clamp(gMid * 1.1 + gTight * 0.5, 0.0, 1.0));
          vec3 rgbPre = (coreCol * clamp(sh, 0.0, 1.02) + auraCol * (aura * 0.82)) * fade * uIntensity;
          float outA = clamp(max(a, max(rgbPre.r, max(rgbPre.g, rgbPre.b))), 0.0, 1.0);
          gl_FragColor = vec4(rgbPre / max(outA, 0.001), outA);
        }
        ${COLORSPACE_CHUNK}
      }
    `
		}), "gfs10_hit_add");
		const makeMesh = (name, mat, parent, renderOrder) => {
			const m = new three.Mesh(geoBundle.geos[name], mat);
			m.name = name;
			m.renderOrder = renderOrder;
			m.frustumCulled = true;
			m.matrixAutoUpdate = false;
			m.updateMatrix();
			parent.add(m);
			return m;
		};
		const batchMeshes = {
			originNormalBatch: makeMesh("originNormalBatch", originNormalMat, originSlashPlane, 16),
			originAddBatch: makeMesh("originAddBatch", originAddMat, originSlashPlane, 18),
			waveNormalBatch: makeMesh("waveNormalBatch", waveNormalMat, wavePlane, 14),
			waveAddBatch: makeMesh("waveAddBatch", waveAddMat, wavePlane, 18),
			finaleNormalBatch: makeMesh("finaleNormalBatch", finaleNormalMat, finalePlane, 15),
			finaleAddBatch: makeMesh("finaleAddBatch", finaleAddMat, finalePlane, 21),
			hitNormalBatch: makeMesh("hitNormalBatch", hitNormalMat, hitBurstGroup, 22),
			hitAddBatch: makeMesh("hitAddBatch", hitAddMat, hitBurstGroup, 26)
		};
		const layerEnabled = {};
		for (const name of GRAND_FLYING_SLASH_LAYER_NAMES) layerEnabled[name] = true;
		const hitBursts = Array.from({ length: MAX_HIT_BURSTS }, () => ({
			active: false,
			age: -1,
			duration: .66,
			scale: 1,
			localPos: new three.Vector3()
		}));
		let nextBurstSlot = 0;
		const cachedTimings = {
			tChargeEnd: .09,
			tSwingStart: .085,
			tLaunch: .175,
			tSwingEnd: .25,
			tFlightEnd: .8,
			totalDur: 1.22,
			flightSpan: .625,
			hasFlight: true
		};
		const state = {
			elapsed: 0,
			phase: "charge",
			finished: false,
			cancelled: false,
			disposed: false,
			hitWindowActive: false,
			currentTravelZ: 0,
			currentMorph: 0,
			currentHeadU: 0,
			currentTailU: 0,
			stopTime: -1,
			stopTravelZ: 0,
			effectiveSlashHeight: settings.slashHeight,
			lightIntensity: 0,
			firedSlashStart: false,
			firedHitStart: false,
			firedHitEnd: false,
			firedFlightStart: false,
			firedComplete: false
		};
		const _invM4 = new three.Matrix4();
		const _tmpLocal = new three.Vector3();
		new three.Vector3();
		function recomputeTimings() {
			const cDur = Math.max(0, Number(settings.chargeDuration) || 0);
			const sDur = Math.max(.06, Number(settings.swingDuration) || .16);
			const hasFlight = Math.max(0, Number(settings.travelDistance) || 0) > .05;
			const fDur = hasFlight ? Math.max(.08, Number(settings.flightDuration) || .55) : 0;
			const dDur = Math.max(.12, Number(settings.dissipateDuration) || .42);
			cachedTimings.tChargeEnd = cDur;
			cachedTimings.tSwingStart = Math.max(0, cDur - .015);
			cachedTimings.tLaunch = cDur + sDur * .55;
			cachedTimings.tSwingEnd = cDur + sDur;
			cachedTimings.tFlightEnd = cDur + sDur + fDur;
			cachedTimings.flightSpan = Math.max(.01, cachedTimings.tFlightEnd - cachedTimings.tLaunch);
			cachedTimings.totalDur = cachedTimings.tFlightEnd + dDur;
			cachedTimings.hasFlight = hasFlight;
		}
		function applyStaticTransforms() {
			recomputeTimings();
			const scale = Math.max(.1, Number(settings.size) || 1);
			Math.max(.5, Number(settings.slashRadius) || 4.15);
			three.MathUtils.degToRad(clamp(Number(settings.arcAngleDeg) || 182, 60, 260));
			const tilt = three.MathUtils.degToRad(Number(settings.slashTiltDeg) || -15);
			const pitch = three.MathUtils.degToRad(Number(settings.slashPitchDeg) || 6);
			const h = Number(settings.slashHeight);
			state.effectiveSlashHeight = Number.isFinite(h) ? h : 1.55;
			axisRoot.scale.setScalar(scale);
			axisRoot.rotation.set(0, settings.forwardAxis === "+x" ? Math.PI * .5 : 0, 0);
			axisRoot.updateMatrix();
			originSlashPlane.position.set(0, state.effectiveSlashHeight, 0);
			originSlashPlane.rotation.set(pitch, 0, -tilt);
			originSlashPlane.updateMatrix();
			wavePlane.position.set(0, state.effectiveSlashHeight, state.currentTravelZ);
			wavePlane.rotation.set(pitch, 0, -tilt);
			wavePlane.updateMatrix();
			lastWaveZ = state.currentTravelZ;
			cachedFinalZ = cachedTimings.hasFlight ? evalTravelZJS(cachedTimings.tFlightEnd) : 0;
			finalePlane.position.set(0, state.effectiveSlashHeight, cachedFinalZ);
			finalePlane.rotation.set(pitch, 0, -tilt);
			finalePlane.updateMatrix();
		}
		function syncSharedGeometries() {
			const tier = resolveQualityTier(settings.quality);
			const key = makeGeoPoolKey(tier, settings.slashRadius, settings.innerRadiusRatio, settings.arcAngleDeg, settings.seed);
			if (geoBundle && geoBundle.key === key) return;
			const prev = geoBundle;
			geoBundle = acquireSharedGeoBundle(tier, settings.slashRadius, settings.innerRadiusRatio, settings.arcAngleDeg, settings.seed);
			for (let i = 0; i < BATCH_GEO_NAMES.length; i++) {
				const name = BATCH_GEO_NAMES[i];
				batchMeshes[name].geometry = geoBundle.geos[name];
			}
			releaseSharedGeoBundle(prev);
		}
		function syncUniformConstants() {
			uColorCore.value.set(settings.colorCore);
			uColorPrimary.value.set(settings.colorPrimary);
			uColorMid.value.set(settings.colorMid);
			uColorDeep.value.set(settings.colorDeep);
			uColorAccent.value.set(settings.colorAccent);
			uIntensity.value = clamp(Number(settings.intensity) || 1.14, .2, 3);
			uScallop.value = clamp(Number(settings.scallopDepth) || 1.06, .1, 2.5);
			uDensity.value = clamp(Number(settings.density) || 1, .05, 1);
			uGlow.value = clamp(Number(settings.glowIntensity) || 1, 0, 2.5);
			uScaleR.value = (Number(settings.slashRadius) || 4.15) / 4.15;
			uTLaunch.value = cachedTimings.tLaunch;
			uFlightSpan.value = cachedTimings.flightSpan;
			uTravelDist.value = cachedTimings.hasFlight ? Math.max(0, Number(settings.travelDistance) || 0) : 0;
			uLinearMode.value = settings.flightMode === "linear" ? 1 : 0;
		}
		function syncHitBurstUniforms() {
			const useAuto = Boolean(settings.autoImpact) && cachedTimings.hasFlight && !manualHitTriggered && !state.cancelled;
			const autoHitTime = useAuto ? cachedTimings.tLaunch + cachedTimings.flightSpan * clamp(Number(settings.impactRatio) || .3, .05, .9) : 0;
			const autoDur = .66;
			const autoAge = state.elapsed - autoHitTime;
			const autoAlive = useAuto && autoAge >= 0 && autoAge < autoDur;
			if (!autoAlive && !manualHitTriggered && !hadActiveHitBurst) {
				hitBurstGroup.visible = false;
				batchMeshes.hitNormalBatch.visible = false;
				batchMeshes.hitAddBatch.visible = false;
				return false;
			}
			let anyActive = false;
			let anySmoke = false, anyLance = false, anyShock = false, anyRift = false;
			let anyArcs = false, anySparks = false, anyFlash = false;
			for (let i = 0; i < MAX_HIT_BURSTS; i++) {
				if (i === 0 && useAuto) {
					if (autoAlive) {
						const hitZ = evalTravelZJS(autoHitTime) + settings.slashRadius * .92;
						uBurstPosScale.value[0].set(0, state.effectiveSlashHeight, hitZ, 1.05);
						uBurstAgeDur.value[0].set(autoAge, autoDur, 0, 0);
						anyActive = true;
						if (autoAge < .7) anySmoke = true;
						if (autoAge < .3) anyLance = true;
						if (autoAge < .42) anyShock = true;
						if (autoAge < .38) anyRift = true;
						if (autoAge < .26) anyArcs = true;
						if (autoAge < .6) anySparks = true;
						if (autoAge < .18) anyFlash = true;
					} else {
						uBurstPosScale.value[0].set(0, 0, 0, 0);
						uBurstAgeDur.value[0].set(-1, autoDur, 0, 0);
					}
					continue;
				}
				const b = hitBursts[i];
				if (b.active && b.age >= 0 && b.age < b.duration) {
					uBurstPosScale.value[i].set(b.localPos.x, b.localPos.y, b.localPos.z, b.scale);
					uBurstAgeDur.value[i].set(b.age, b.duration, 0, 0);
					anyActive = true;
					if (b.age < .7) anySmoke = true;
					if (b.age < .3) anyLance = true;
					if (b.age < .42) anyShock = true;
					if (b.age < .38) anyRift = true;
					if (b.age < .26) anyArcs = true;
					if (b.age < .6) anySparks = true;
					if (b.age < .18) anyFlash = true;
				} else {
					uBurstPosScale.value[i].set(0, 0, 0, 0);
					uBurstAgeDur.value[i].set(-1, b.duration, 0, 0);
				}
			}
			hadActiveHitBurst = anyActive;
			if (!anyActive) {
				hitBurstGroup.visible = false;
				batchMeshes.hitNormalBatch.visible = false;
				batchMeshes.hitAddBatch.visible = false;
				return false;
			}
			const vSmoke = anySmoke && layerEnabled.hitSoftSmokeClouds ? 1 : 0;
			const vLance = anyLance && layerEnabled.hitExitLanceCone ? 1 : 0;
			const vShock = anyShock && layerEnabled.hitCrescentShockArcs ? 1 : 0;
			const vRift = anyRift && layerEnabled.hitSpatialRiftCut ? 1 : 0;
			const showNorm = vSmoke + vLance + vShock + vRift > .5;
			if (showNorm) hitNormalMat.uniforms.uSubVis.value.set(vSmoke, vLance, vShock, vRift);
			batchMeshes.hitNormalBatch.visible = showNorm;
			const vArcs = anyArcs && layerEnabled.hitMicroArcs ? 1 : 0;
			const vSparks = anySparks && layerEnabled.hitDirectionalSparks ? 1 : 0;
			const vFlash = anyFlash && layerEnabled.hitCleaveFlash ? 1 : 0;
			const showAdd = vArcs + vSparks + vFlash > .5;
			if (showAdd) hitAddMat.uniforms.uSubVis.value.set(vArcs, vSparks, vFlash);
			batchMeshes.hitAddBatch.visible = showAdd;
			hitBurstGroup.visible = showNorm || showAdd;
			return true;
		}
		function evalTravelZJS(t) {
			if (!cachedTimings.hasFlight) return 0;
			const tEff = state.stopTime >= 0 ? Math.min(t, state.stopTime) : t;
			if (tEff <= cachedTimings.tLaunch) return 0;
			const s = clamp((tEff - cachedTimings.tLaunch) / cachedTimings.flightSpan, 0, 1);
			return settings.travelDistance * evalFlightFraction(s, settings.flightMode === "linear");
		}
		function fireCallback(name, payload) {
			const fn = callbacks[name];
			if (typeof fn === "function") fn(payload);
		}
		function evaluateFrame(t, allowEvents) {
			const total = cachedTimings.totalDur;
			const tChargeEnd = cachedTimings.tChargeEnd;
			const tSwingStart = cachedTimings.tSwingStart;
			const tLaunch = cachedTimings.tLaunch;
			const tFlightEnd = cachedTimings.tFlightEnd;
			const hasFlight = cachedTimings.hasFlight;
			state.elapsed = Math.max(0, t);
			uTime.value = state.elapsed;
			uStopTime.value = state.stopTime;
			const anyHitBurst = syncHitBurstUniforms();
			if (state.cancelled || state.elapsed >= total) {
				state.phase = "finished";
				state.finished = !anyHitBurst;
				group.visible = anyHitBurst;
				state.hitWindowActive = false;
				state.lightIntensity = 0;
				originSlashPlane.visible = false;
				wavePlane.visible = false;
				finalePlane.visible = false;
				if (allowEvents && !state.firedHitEnd && state.firedHitStart) {
					state.firedHitEnd = true;
					fireCallback("onHitWindowEnd", api);
				}
				if (allowEvents && !state.firedComplete && !state.cancelled) {
					state.firedComplete = true;
					fireCallback("onComplete", api);
				}
				return;
			}
			if (state.finished) group.visible = true;
			state.finished = false;
			const hitStart = Math.max(0, Number(settings.hitWindowStart) || 0);
			const hitEnd = Math.min(total, Number(settings.hitWindowEnd) || total);
			const hitNow = !state.cancelled && state.elapsed >= hitStart && state.elapsed <= hitEnd;
			if (allowEvents) {
				if (!state.firedSlashStart && state.elapsed >= tSwingStart) {
					state.firedSlashStart = true;
					fireCallback("onSlashStart", api);
				}
				if (!state.firedHitStart && hitNow) {
					state.firedHitStart = true;
					fireCallback("onHitWindowStart", api);
				}
				if (!state.firedFlightStart && hasFlight && state.elapsed >= tLaunch) {
					state.firedFlightStart = true;
					fireCallback("onFlightStart", api);
				}
				if (state.firedHitStart && !state.firedHitEnd && state.elapsed > hitEnd) {
					state.firedHitEnd = true;
					fireCallback("onHitWindowEnd", api);
				}
			}
			state.hitWindowActive = hitNow;
			if (state.elapsed < tChargeEnd) state.phase = "charge";
			else if (!hasFlight && state.elapsed < tFlightEnd) state.phase = "swing";
			else if (state.elapsed < tLaunch) state.phase = "swing";
			else if (state.elapsed < tFlightEnd) state.phase = anyHitBurst ? "impact" : "flight";
			else state.phase = "dissipate";
			const travelZ = evalTravelZJS(state.elapsed);
			state.currentTravelZ = travelZ;
			const morphDur = Math.min(.18, cachedTimings.flightSpan * .42);
			const morphRaw = hasFlight ? smoothstep(tLaunch, tLaunch + morphDur, state.elapsed) : 0;
			state.currentMorph = morphRaw;
			const sweepDur = Math.max(.055, tLaunch + .012 - tSwingStart);
			const sweepT = clamp((state.elapsed - tSwingStart) / sweepDur, 0, 1);
			const headU = 1 - Math.pow(1 - sweepT, 2.35);
			const tailU = hasFlight ? 0 : smoothstep(tFlightEnd - .02, total - .08, state.elapsed) * .72;
			state.currentHeadU = headU;
			state.currentTailU = tailU;
			const act1Dur = Math.max(.001, tChargeEnd + .042);
			const showAct1 = tChargeEnd > .005 && state.elapsed < act1Dur;
			let act1P = 0;
			let act1Alpha = 0;
			if (showAct1) {
				act1P = clamp(state.elapsed / act1Dur, 0, 1);
				act1Alpha = smoothstep(0, .28, act1P) * (1 - smoothstep(.68, 1, act1P));
			}
			const act4Age = Math.max(0, state.elapsed - tFlightEnd);
			const waveIn = smoothstep(tSwingStart, tSwingStart + .025, state.elapsed);
			const snapFlash = smoothstep(0, .022, act4Age) * (1 - smoothstep(.022, .08, act4Age));
			const waveDissolve = smoothstep(.01, .095, act4Age);
			const waveAlpha = waveIn * (1 - smoothstep(.045, .105, act4Age));
			const showHero = state.elapsed >= tSwingStart && waveAlpha > .006;
			const aRing = act1Alpha > .01 && layerEnabled.iaidoPressureRing ? act1Alpha * .85 : 0;
			const forksAlpha = showHero ? waveIn * (1 - smoothstep(.08, .65, morphRaw)) * (1 - smoothstep(tFlightEnd - .04, tFlightEnd + .06, state.elapsed)) : 0;
			const splashLocalT = state.elapsed - tSwingStart;
			const splashAlpha = splashLocalT > 0 ? smoothstep(0, .018, splashLocalT) * (1 - smoothstep(.24, .34, splashLocalT)) : 0;
			const aForks = forksAlpha > .012 && layerEnabled.heroCalligraphyForks ? forksAlpha : 0;
			const aSplash = splashAlpha > .01 && layerEnabled.swingSplashPetals ? splashAlpha : 0;
			const showOriginNorm = aRing > .005 || aForks > .005 || aSplash > .005;
			if (showOriginNorm) {
				originNormalMat.uniforms.uIaidoProg.value = act1P;
				originNormalMat.uniforms.uLocalTime.value = Math.max(0, splashLocalT);
				originNormalMat.uniforms.uSubAlpha.value.set(aRing, aForks, aSplash);
			}
			batchMeshes.originNormalBatch.visible = showOriginNorm;
			const aVortex = act1Alpha > .01 && layerEnabled.iaidoVortexThreads ? act1Alpha * .92 : 0;
			const aStar = act1Alpha > .01 && layerEnabled.iaidoStarGlint ? act1Alpha * 1.15 : 0;
			const scarAge = state.elapsed - tLaunch;
			const scarDur = .14;
			let scarP = 0;
			let aScar = 0;
			if (hasFlight && scarAge > 0 && scarAge < scarDur && layerEnabled.originAirScarArc) {
				scarP = clamp(scarAge / scarDur, 0, 1);
				const sA = smoothstep(0, .14, scarP) * (1 - smoothstep(.42, 1, scarP)) * .88;
				if (sA > .01) aScar = sA;
			}
			const aSplashGlow = aSplash > .01 && uGlow.value > .005 ? aSplash : 0;
			const showOriginAdd = aVortex > .005 || aStar > .005 || aScar > .005 || aSplashGlow > .005;
			if (showOriginAdd) {
				originAddMat.uniforms.uIaidoProg.value = act1P;
				originAddMat.uniforms.uScarProg.value = scarP;
				originAddMat.uniforms.uLocalTime.value = Math.max(0, splashLocalT);
				originAddMat.uniforms.uSubAlpha.value.set(aVortex, aStar, aScar, aSplashGlow);
			}
			batchMeshes.originAddBatch.visible = showOriginAdd;
			originSlashPlane.visible = showOriginNorm || showOriginAdd;
			const flightIn = hasFlight ? smoothstep(tLaunch + .01, tLaunch + .11, state.elapsed) : 0;
			const flightLipOut = 1 - smoothstep(0, .09, act4Age);
			const wakeOut = 1 - smoothstep(.02, .16, act4Age);
			const sliverOut = 1 - smoothstep(0, .055, act4Age);
			const flightLipAlpha = flightIn * flightLipOut;
			const wakeAlpha = flightIn * wakeOut;
			const sliverAlpha = flightIn * sliverOut;
			const aWake = hasFlight && wakeAlpha > .01 && layerEnabled.flightConcaveFlowTail ? wakeAlpha * .94 : 0;
			const aBlade = showHero && layerEnabled.heroCrescentBlade ? waveAlpha : 0;
			const aUpper = showHero && layerEnabled.heroUpperCalligraphyArc ? waveAlpha : 0;
			const showWaveNorm = aWake > .005 || aBlade > .005 || aUpper > .005;
			const aCore = showHero && layerEnabled.heroInnerEnergyCore ? waveAlpha : 0;
			const aLip = hasFlight && flightLipAlpha > .01 && layerEnabled.flightLeadingAirLip ? flightLipAlpha * .88 : 0;
			const aVort = hasFlight && wakeAlpha > .01 && layerEnabled.flightVortexRibbons ? wakeAlpha * .72 : 0;
			const aFil = hasFlight && flightLipAlpha > .01 && layerEnabled.flightEdgeFilaments ? flightLipAlpha * .85 : 0;
			const aSliver = hasFlight && sliverAlpha > .01 && layerEnabled.flightVelocitySlivers ? sliverAlpha * .92 : 0;
			const aBladeHalo = showHero && layerEnabled.heroCrescentBlade && uGlow.value > .005 ? waveAlpha : 0;
			const aUpperHalo = showHero && layerEnabled.heroUpperCalligraphyArc && uGlow.value > .005 ? waveAlpha : 0;
			const showWaveAdd = aCore > .005 || aLip > .005 || aVort > .005 || aFil > .005 || aSliver > .005 || aBladeHalo > .005 || aUpperHalo > .005;
			if (showWaveNorm || showWaveAdd) {
				uMorph.value = morphRaw;
				uHeadU.value = headU;
				uTailU.value = tailU;
				uWaveAlpha.value = waveAlpha;
				uSnapFlash.value = snapFlash;
				uDissolve.value = waveDissolve;
				if (travelZ !== lastWaveZ) {
					wavePlane.position.z = travelZ;
					wavePlane.updateMatrix();
					lastWaveZ = travelZ;
				}
				if (showWaveNorm) waveNormalMat.uniforms.uWaveNormAlpha.value.set(aWake, aBlade, aUpper);
				batchMeshes.waveNormalBatch.visible = showWaveNorm;
				if (showWaveAdd) {
					waveAddMat.uniforms.uSubAlphaA.value.set(aCore, aLip, aVort, aFil);
					waveAddMat.uniforms.uSubAlphaB.value.set(aSliver, aBladeHalo, aUpperHalo);
				}
				batchMeshes.waveAddBatch.visible = showWaveAdd;
				wavePlane.visible = true;
			} else wavePlane.visible = false;
			const dDur = Math.max(.12, total - tFlightEnd);
			if (state.elapsed >= tFlightEnd && state.elapsed < total) {
				const act4GlobalOut = 1 - smoothstep(.84, 1, clamp(act4Age / dDur, 0, 1));
				const aFrags = act4Age < .4 && act4GlobalOut > .01 && layerEnabled.finaleBladeFragments ? act4GlobalOut : 0;
				const aPetals = act4Age < .38 && act4GlobalOut > .01 && layerEnabled.finaleBrushPetals ? act4GlobalOut : 0;
				const showFinNorm = aFrags > .005 || aPetals > .005;
				if (showFinNorm) {
					finaleNormalMat.uniforms.uAct4Time.value = act4Age;
					finaleNormalMat.uniforms.uSubAlpha.value.set(aFrags, aPetals);
				}
				batchMeshes.finaleNormalBatch.visible = showFinNorm;
				const decompDur = uGlow.value > .05 ? .24 : .105;
				const decompP = clamp(act4Age / decompDur, 0, 1);
				const rawDecomp = act4Age < decompDur ? smoothstep(0, .14, decompP) * (1 - smoothstep(.32, 1, decompP)) * .82 : 0;
				const aDecomp = rawDecomp > .01 && layerEnabled.finaleDecompVeil ? rawDecomp : 0;
				const aDust = act4GlobalOut > .01 && layerEnabled.finaleAuraDust ? act4GlobalOut * .96 : 0;
				const aFragGlow = aFrags > .01 && uGlow.value > .005 ? aFrags : 0;
				const showFinAdd = aDecomp > .005 || aDust > .005 || aFragGlow > .005;
				if (showFinAdd) {
					finaleAddMat.uniforms.uDecompProg.value = decompP;
					finaleAddMat.uniforms.uAct4Time.value = act4Age;
					finaleAddMat.uniforms.uSubAlpha.value.set(aDecomp, aDust, aFragGlow);
				}
				batchMeshes.finaleAddBatch.visible = showFinAdd;
				finalePlane.visible = showFinNorm || showFinAdd;
			} else finalePlane.visible = false;
			state.lightIntensity = clamp(act1Alpha * .65 + waveAlpha * (1.15 + snapFlash * .55) + (anyHitBurst ? .6 : 0), 0, 1.8);
		}
		function update(dt) {
			if (state.disposed || !Number.isFinite(dt) || dt <= 0) return api;
			timelineVersion++;
			const step = dt * Math.max(.05, Number(settings.speed) || 1);
			for (let i = 0; i < MAX_HIT_BURSTS; i++) {
				const b = hitBursts[i];
				if (b.active) {
					b.age += step;
					if (b.age >= b.duration) b.active = false;
				}
			}
			evaluateFrame(state.elapsed + step, true);
			return api;
		}
		function setTime(seconds) {
			if (state.disposed) return api;
			timelineVersion++;
			state.cancelled = false;
			evaluateFrame(Number.isFinite(seconds) ? Math.max(0, Number(seconds)) : 0, false);
			return api;
		}
		function reset(patch = null) {
			if (state.disposed) return api;
			timelineVersion++;
			if (patch && typeof patch === "object") {
				const normalized = normalizeGrandFlyingSlashOptions({
					...settings,
					...patch
				});
				Object.assign(settings, normalized);
				for (let i = 0; i < GFS_CALLBACK_KEYS.length; i++) {
					const k = GFS_CALLBACK_KEYS[i];
					if (k in patch) callbacks[k] = typeof patch[k] === "function" ? patch[k] : void 0;
				}
			}
			state.elapsed = 0;
			state.cancelled = false;
			group.visible = true;
			state.finished = false;
			state.stopTime = -1;
			state.stopTravelZ = 0;
			state.firedSlashStart = false;
			state.firedHitStart = false;
			state.firedHitEnd = false;
			state.firedFlightStart = false;
			state.firedComplete = false;
			manualHitTriggered = false;
			clearHitBursts();
			applyStaticTransforms();
			syncSharedGeometries();
			syncUniformConstants();
			evaluateFrame(0, false);
			return api;
		}
		function recycle(patch = null) {
			return reset(patch);
		}
		function clearHitBursts() {
			for (let i = 0; i < MAX_HIT_BURSTS; i++) {
				hitBursts[i].active = false;
				hitBursts[i].age = -1;
			}
			syncHitBurstUniforms();
			return api;
		}
		function triggerHitBurst(worldPos = null, opts = {}) {
			if (state.disposed) return api;
			manualHitTriggered = true;
			axisRoot.updateMatrixWorld(true);
			_invM4.copy(axisRoot.matrixWorld).invert();
			const slot = hitBursts[nextBurstSlot % MAX_HIT_BURSTS];
			nextBurstSlot = (nextBurstSlot + 1) % MAX_HIT_BURSTS;
			if (worldPos && typeof worldPos.x === "number") slot.localPos.set(worldPos.x, worldPos.y, worldPos.z).applyMatrix4(_invM4);
			else slot.localPos.set(0, state.effectiveSlashHeight, state.currentTravelZ + settings.slashRadius * .92);
			slot.active = true;
			slot.age = Math.max(0, Number(opts?.burstAge) || 0);
			slot.duration = Math.max(.25, Number(opts?.duration) || .66);
			slot.scale = Math.max(.25, Number(opts?.scale) || 1);
			syncHitBurstUniforms();
			return api;
		}
		function triggerImpact(worldPos = null, opts = {}) {
			if (state.disposed) return api;
			const stopFlight = opts?.stopFlight !== void 0 ? Boolean(opts.stopFlight) : !settings.pierceMode;
			if (stopFlight && state.stopTime < 0) {
				state.stopTime = state.elapsed;
				state.stopTravelZ = state.currentTravelZ;
				uStopTime.value = state.stopTime;
			}
			triggerHitBurst(worldPos, opts);
			fireCallback("onImpact", {
				effect: api,
				worldPos,
				stopFlight
			});
			evaluateFrame(state.elapsed, false);
			return api;
		}
		function cancel() {
			if (state.disposed) return api;
			state.cancelled = true;
			if (state.firedHitStart && !state.firedHitEnd) {
				state.firedHitEnd = true;
				fireCallback("onHitWindowEnd", api);
			}
			evaluateFrame(state.elapsed, false);
			return api;
		}
		function getHitState(out = null) {
			axisRoot.updateMatrixWorld(true);
			const scale = Math.max(.1, Number(settings.size) || 1);
			const scaleR = settings.slashRadius / 4.15;
			const target = out || {};
			const worldForward = (target.worldForward || new three.Vector3()).set(0, 0, 1).transformDirection(axisRoot.matrixWorld).normalize();
			const worldOrigin = (target.worldOrigin || new three.Vector3()).set(0, state.effectiveSlashHeight, 0).applyMatrix4(axisRoot.matrixWorld);
			const worldWaveCenter = (target.worldWaveCenter || new three.Vector3()).set(0, state.effectiveSlashHeight, state.currentTravelZ).applyMatrix4(axisRoot.matrixWorld);
			const morph = state.currentMorph;
			const isProj = cachedTimings.hasFlight && morph > .35;
			let hasBurst = false;
			for (let i = 0; i < MAX_HIT_BURSTS; i++) if (hitBursts[i].active && hitBursts[i].age >= 0 && hitBursts[i].age < hitBursts[i].duration) {
				hasBurst = true;
				break;
			}
			target.active = state.hitWindowActive;
			target.phase = state.phase;
			target.isProjectile = isProj;
			target.morphFactor = morph;
			target.elapsed = state.elapsed;
			target.duration = cachedTimings.totalDur;
			target.travelDistanceCurrent = state.currentTravelZ * scale;
			target.worldOrigin = worldOrigin;
			target.worldWaveCenter = worldWaveCenter;
			target.worldForward = worldForward;
			target.outerRadius = settings.slashRadius * scale;
			target.innerRadius = lerp(settings.slashRadius * settings.innerRadiusRatio, 3.01 * scaleR, morph) * scale;
			target.arcAngleRad = lerp(three.MathUtils.degToRad(settings.arcAngleDeg), SCYTHE_HALF_SPAN_RAD * 2, morph);
			target.sweptHeadU = state.currentHeadU;
			target.sweptTailU = state.currentTailU;
			target.halfHeight = .68 * scaleR * scale;
			target.hasActiveHitBurst = hasBurst;
			return target;
		}
		function isPointInHitbox(worldPoint, targetRadius = 0) {
			if (!state.hitWindowActive || !worldPoint) return false;
			const scale = Math.max(.1, Number(settings.size) || 1);
			const pad = Math.max(0, Number(targetRadius) || 0) / scale;
			const rOut = settings.slashRadius;
			const scaleR = rOut / 4.15;
			const arcRad = three.MathUtils.degToRad(settings.arcAngleDeg);
			const morph = state.currentMorph;
			wavePlane.updateMatrixWorld(true);
			_invM4.copy(wavePlane.matrixWorld).invert();
			_tmpLocal.set(worldPoint.x, worldPoint.y, worldPoint.z).applyMatrix4(_invM4);
			if (Math.abs(_tmpLocal.y) > .68 * scaleR + pad) return false;
			if (Math.abs(_tmpLocal.x) > rOut * 1.05 + pad) return false;
			if (_tmpLocal.z < -rOut * .45 - pad || _tmpLocal.z > rOut * 1.08 + pad) return false;
			const refZ = lerp(0, .35 * scaleR, morph);
			const u = clamp(Math.atan2(_tmpLocal.x, Math.max(.05, _tmpLocal.z - refZ)) / lerp(arcRad, SCYTHE_HALF_SPAN_RAD * 2, morph) + .5, 0, 1);
			if (u < state.currentTailU - .06 || u > state.currentHeadU + .06) return false;
			const pA = evalDrawProfile(u, rOut, settings.innerRadiusRatio, arcRad, _tmpProfA);
			const pB = evalFlightScytheProfile(u, rOut, _tmpProfB);
			const ox = lerp(pA.outX, pB.outX, morph);
			const oz = lerp(pA.outZ, pB.outZ, morph);
			const ix = lerp(pA.inX, pB.inX, morph);
			const iz = lerp(pA.inZ, pB.inZ, morph);
			const sx = ox - ix;
			const sz = oz - iz;
			const segLenSq = sx * sx + sz * sz;
			const proj = segLenSq > 1e-5 ? clamp(((_tmpLocal.x - ix) * sx + (_tmpLocal.z - iz) * sz) / segLenSq, 0, 1) : 0;
			const cx = ix + sx * proj;
			const cz = iz + sz * proj;
			return Math.hypot(_tmpLocal.x - cx, _tmpLocal.z - cz) <= pad + .24 * scaleR;
		}
		function setOptions(patch = {}) {
			if (state.disposed || !patch || typeof patch !== "object") return api;
			const normalized = normalizeGrandFlyingSlashOptions({
				...settings,
				...patch
			});
			Object.assign(settings, normalized);
			for (let i = 0; i < GFS_CALLBACK_KEYS.length; i++) {
				const k = GFS_CALLBACK_KEYS[i];
				if (k in patch) callbacks[k] = typeof patch[k] === "function" ? patch[k] : void 0;
			}
			applyStaticTransforms();
			syncSharedGeometries();
			syncUniformConstants();
			evaluateFrame(state.elapsed, false);
			return api;
		}
		function setLayerVisibility(name, visible) {
			if (name in layerEnabled) {
				layerEnabled[name] = Boolean(visible);
				evaluateFrame(state.elapsed, false);
			}
			return api;
		}
		async function prewarm(renderer, cameraArg, sceneArg) {
			if (state.disposed || !renderer || !cameraArg) return false;
			const swapped = Boolean(cameraArg.isScene && sceneArg && sceneArg.isCamera);
			const camera = swapped ? sceneArg : cameraArg;
			const scene = swapped ? cameraArg : sceneArg;
			const startVersion = timelineVersion;
			const savedT = state.elapsed;
			const savedVis = group.visible;
			let tmpScene = null;
			let prevParent = null;
			try {
				const targetScene = scene || (() => {
					tmpScene = new three.Scene();
					prevParent = group.parent;
					tmpScene.add(group);
					return tmpScene;
				})();
				originSlashPlane.visible = true;
				wavePlane.visible = true;
				finalePlane.visible = true;
				hitBurstGroup.visible = true;
				for (const m of Object.values(batchMeshes)) m.visible = true;
				if (typeof renderer.compileAsync === "function") await renderer.compileAsync(targetScene, camera);
				else if (typeof renderer.compile === "function") renderer.compile(targetScene, camera);
				return true;
			} finally {
				if (tmpScene && prevParent) prevParent.add(group);
				else if (tmpScene) tmpScene.remove(group);
				if (!state.disposed) {
					if (timelineVersion === startVersion) {
						evaluateFrame(savedT, false);
						group.visible = savedVis;
					} else evaluateFrame(state.elapsed, false);
				}
			}
		}
		function dispose() {
			if (state.disposed) return;
			state.disposed = true;
			state.finished = true;
			state.phase = "finished";
			group.visible = false;
			for (let i = 0; i < ownedMaterials.length; i++) ownedMaterials[i].dispose();
			ownedMaterials.length = 0;
			releaseSharedGeoBundle(geoBundle);
			geoBundle = null;
			releaseSharedNoiseTexture();
			if (group.parent) group.parent.remove(group);
		}
		applyStaticTransforms();
		syncUniformConstants();
		evaluateFrame(0, false);
		const api = {
			group,
			layers,
			settings,
			lifecycle,
			boundingSphere,
			layerNames: GRAND_FLYING_SLASH_LAYER_NAMES,
			get variationSeed() {
				return settings.seed;
			},
			get particleCount() {
				const b = QUALITY_BUDGETS[resolveQualityTier(settings.quality)] || QUALITY_BUDGETS.high;
				return b.splashPetals + b.velocitySlivers + b.hitSmoke + b.hitSparks + b.finalePetals + b.finaleDust;
			},
			get elapsed() {
				return state.elapsed;
			},
			get duration() {
				return cachedTimings.totalDur;
			},
			get cycleDuration() {
				return cachedTimings.totalDur;
			},
			get currentTime() {
				return state.elapsed;
			},
			get phase() {
				return state.phase;
			},
			get stage() {
				return state.phase;
			},
			get finished() {
				return state.finished;
			},
			get isHitActive() {
				return state.hitWindowActive;
			},
			get hasActiveHitBurst() {
				if (settings.autoImpact && cachedTimings.hasFlight && !manualHitTriggered && !state.cancelled) {
					const tHit = cachedTimings.tLaunch + cachedTimings.flightSpan * clamp(Number(settings.impactRatio) || .3, .05, .9);
					if (state.elapsed >= tHit && state.elapsed < tHit + .66) return true;
				}
				for (let i = 0; i < MAX_HIT_BURSTS; i++) if (hitBursts[i].active && hitBursts[i].age >= 0 && hitBursts[i].age < hitBursts[i].duration) return true;
				return false;
			},
			update,
			setTime,
			seek: setTime,
			reset,
			recycle,
			hit: triggerImpact,
			triggerImpact,
			triggerHitBurst,
			spawnHitEffect: triggerHitBurst,
			clearHitBursts,
			cancel,
			stop: cancel,
			setOptions,
			getHitState,
			isPointInHitbox,
			getLightIntensity: () => state.lightIntensity,
			setLayerVisibility,
			setLayerVisible: setLayerVisibility,
			getLayerNames: () => [...GRAND_FLYING_SLASH_LAYER_NAMES],
			prewarm,
			restoreContext: restoreGrandFlyingSlashContext,
			dispose
		};
		return api;
	}

//#endregion
exports.GRAND_FLYING_SLASH = GRAND_FLYING_SLASH;
exports.GRAND_FLYING_SLASH_DEFAULTS = GRAND_FLYING_SLASH_DEFAULTS;
exports.GRAND_FLYING_SLASH_DURATION = GRAND_FLYING_SLASH_DURATION;
exports.GRAND_FLYING_SLASH_LAYER_NAMES = GRAND_FLYING_SLASH_LAYER_NAMES;
exports.GRAND_FLYING_SLASH_MAX_PARTICLES = GRAND_FLYING_SLASH_MAX_PARTICLES;
exports.createGrandFlyingSlashEffect = createGrandFlyingSlashEffect;
exports.normalizeGrandFlyingSlashOptions = normalizeGrandFlyingSlashOptions;
exports.prewarmGrandFlyingSlash = prewarmGrandFlyingSlash;
exports.restoreGrandFlyingSlashContext = restoreGrandFlyingSlashContext;
return exports;
})({}, THREE);
const GRAND_FLYING_SLASH = __vfxModule.GRAND_FLYING_SLASH;
const GRAND_FLYING_SLASH_DEFAULTS = __vfxModule.GRAND_FLYING_SLASH_DEFAULTS;
const GRAND_FLYING_SLASH_DURATION = __vfxModule.GRAND_FLYING_SLASH_DURATION;
const GRAND_FLYING_SLASH_LAYER_NAMES = __vfxModule.GRAND_FLYING_SLASH_LAYER_NAMES;
const GRAND_FLYING_SLASH_MAX_PARTICLES = __vfxModule.GRAND_FLYING_SLASH_MAX_PARTICLES;
const createGrandFlyingSlashEffect = __vfxModule.createGrandFlyingSlashEffect;
const normalizeGrandFlyingSlashOptions = __vfxModule.normalizeGrandFlyingSlashOptions;
const prewarmGrandFlyingSlash = __vfxModule.prewarmGrandFlyingSlash;
const restoreGrandFlyingSlashContext = __vfxModule.restoreGrandFlyingSlashContext;
export { GRAND_FLYING_SLASH, GRAND_FLYING_SLASH_DEFAULTS, GRAND_FLYING_SLASH_DURATION, GRAND_FLYING_SLASH_LAYER_NAMES, GRAND_FLYING_SLASH_MAX_PARTICLES, createGrandFlyingSlashEffect, normalizeGrandFlyingSlashOptions, prewarmGrandFlyingSlash, restoreGrandFlyingSlashContext };
