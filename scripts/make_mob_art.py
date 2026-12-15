"""Build derived monster art from the project's own sprites (no outside assets).

Usage (from the project folder):  python scripts/make_mob_art.py

Writes public/sprites/derived/*.webp and public/sprites/derived/derived.json:
  - signature art for kinds that had no art of their own (bomber, charger, sniper, spore_nest):
    recoloured from a related sprite plus painted-on parts (bomber sacs, charger horns),
    or drawn from scratch (spore_nest)
  - zone variants <kind>_z2..z4 for the original monsters, recoloured to each zone's palette
Real art in public/sprites/ (e.g. a future bomber.png) always wins over derived art in game.
Re-run after changing any source sprite.
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "public" / "sprites"
OUT = SPRITES / "derived"
OUT_SIZE = 384
POSES = ["windup", "attack", "hurt"]

# Zone accent hues (degrees) for zone variants: 2 azure-fault -> gold, 3 crimson-abyss -> crimson,
# 4 emerald-ruins -> emerald. Zone 1 uses the original art.
ZONE_HUES = {2: 44, 3: 352, 4: 140}
# mode 'full' recolours the whole body (monsters painted in one hue), 'accent' only the glowing parts.
ZONE_KINDS = {
    "crawler": "full",
    "hound": "accent",
    "guardian": "accent",
    "archer": "accent",
    "warden": "full",
}


# Zone bosses share one sprite; each zone recolours its crimson armour (gold trim kept):
# 2 azure (審判者), 3 deep violet (噬星者), 4 emerald (旗艦型). Bosses are drawn large, so 512 px.
BOSS_HUES = {2: 205, 3: 282, 4: 150}
BOSS_SIZE = 512


# Hero gear looks: overlay layers that recolour one region of the hero sprite, drawn on top of
# the original in game (see render/heroLook.js). Region = hue window (+ blade: right of x=280).
# Looks missing here (blade 'legendary', glow 'rare', cloth with no set) are the original art.
HERO_POSES = ["", "windup", "attack", "hurt"]
HERO_REGIONS = {
    "blade": {"centre": 35, "half": 40, "smin": 0.25, "vmin": 0.45, "xmin": 280},
    "cloth": {"centre": 272, "half": 26, "smin": 0.3, "vmin": 0.15, "xmin": 0},
    "glow": {"centre": 188, "half": 22, "smin": 0.35, "vmin": 0.45, "xmin": 0},
}
# (target hue or None to keep, saturation multiplier, value multiplier)
HERO_LOOKS = {
    "blade": {  # weapon rarity
        "common": (210, 0.12, 0.92),
        "rare": (195, 1.0, 1.0),
        "epic": (282, 1.0, 1.0),
        "mythic": (342, 1.05, 1.0),
    },
    "cloth": {  # set with the most pieces (2+)
        "storm": (192, 1.0, 1.0),
        "blood": (348, 1.05, 0.95),
        "bastion": (128, 0.95, 1.0),
        "fleet": (46, 1.0, 1.05),
        "frost": (195, 0.4, 1.2),
        "eclipse": (285, 0.85, 0.62),
        "titan": (20, 1.05, 1.0),
        "chrono": (168, 0.95, 1.0),
    },
    "glow": {  # best of helm / armor rarity
        "common": (210, 0.15, 0.7),
        "epic": (285, 1.0, 1.0),
        "legendary": (45, 1.0, 1.05),
        "mythic": (340, 1.0, 1.0),
    },
}


# ---------------------------------------------------------------- colour helpers
def to_arr(img):
    return np.asarray(img.convert("RGBA"), dtype=np.float32) / 255.0


def to_img(arr):
    return Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8), "RGBA")


def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    nz = d > 1e-6
    rm = nz & (mx == r)
    gm = nz & (mx == g) & ~rm
    bm = nz & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    h = h / 6.0
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return np.stack([h, s, mx], -1)


def hsv_to_rgb(hsv):
    h, s, v = hsv[..., 0] % 1.0, hsv[..., 1], hsv[..., 2]
    i = np.floor(h * 6).astype(int) % 6
    f = h * 6 - np.floor(h * 6)
    p = v * (1 - s)
    q = v * (1 - f * s)
    t = v * (1 - (1 - f) * s)
    choices = [
        np.stack([v, t, p], -1),
        np.stack([q, v, p], -1),
        np.stack([p, v, t], -1),
        np.stack([p, q, v], -1),
        np.stack([t, p, v], -1),
        np.stack([v, p, q], -1),
    ]
    out = np.zeros(h.shape + (3,), dtype=np.float32)
    for k in range(6):
        out[i == k] = choices[k][i == k]
    return out


def smoothstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def accent_hue(img):
    """Dominant hue (degrees) of the saturated, bright pixels."""
    a = to_arr(img)
    hsv = rgb_to_hsv(a[..., :3])
    w = (a[..., 3] > 0.6) * smoothstep(hsv[..., 1], 0.35, 0.7) * smoothstep(hsv[..., 2], 0.35, 0.75)
    ang = hsv[..., 0] * 2 * np.pi
    x = (np.cos(ang) * w).sum()
    y = (np.sin(ang) * w).sum()
    return (np.degrees(np.arctan2(y, x)) + 360) % 360


def recolor(img, rotate_deg, mode="full", sat=1.0, val=1.0, accent_sat=1.0, hue_window=None):
    """hue_window=(centre_deg, half_width_deg): only recolour hues near the centre (keeps e.g. gold trim)."""
    a = to_arr(img)
    hsv = rgb_to_hsv(a[..., :3])
    if mode == "full":
        weight = np.ones_like(hsv[..., 0])
    else:
        # only the glowing accents: clearly saturated and not in deep shadow
        weight = smoothstep(hsv[..., 1], 0.42, 0.62) * smoothstep(hsv[..., 2], 0.3, 0.55)
    if hue_window is not None:
        centre, half = hue_window
        dist = np.abs(((hsv[..., 0] * 360 - centre + 540) % 360) - 180)
        weight = weight * np.clip((half - dist) / 18.0, 0, 1) * smoothstep(hsv[..., 1], 0.12, 0.3)
    hsv[..., 0] = hsv[..., 0] + (rotate_deg / 360.0) * weight
    glow = smoothstep(hsv[..., 1], 0.35, 0.7) * smoothstep(hsv[..., 2], 0.4, 0.8)
    hsv[..., 1] = np.clip(hsv[..., 1] * sat * (1 + (accent_sat - 1) * glow), 0, 1)
    hsv[..., 2] = np.clip(hsv[..., 2] * val, 0, 1)
    rgb = hsv_to_rgb(hsv)
    return to_img(np.concatenate([rgb, a[..., 3:4]], -1))


def hue_shift_to(img, target_deg, mode, **kw):
    src = accent_hue(img)
    return recolor(img, ((target_deg - src + 540) % 360) - 180, mode, **kw)


# ---------------------------------------------------------------- shape helpers
def alpha_mask(img):
    return np.asarray(img.split()[-1]) > 160


def top_contour(mask, x, band=5):
    """Topmost opaque row around column x (None if the column is empty)."""
    h, w = mask.shape
    cols = mask[:, max(0, x - band): min(w, x + band + 1)]
    rows = np.where(cols.any(1))[0]
    return int(rows[0]) if len(rows) else None


def radial_ball(size, inner, mid, outer, highlight=True):
    """Painted glossy sphere of diameter `size`."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2
    r = np.hypot(xx - c, yy - c) / c
    # light from the upper left
    lr = np.hypot(xx - c * 0.72, yy - c * 0.62) / c
    t = np.clip(lr / 1.25, 0, 1)
    inner, mid, outer = (np.array(v, np.float32) / 255 for v in (inner, mid, outer))
    col = np.where(
        (t < 0.5)[..., None],
        inner + (mid - inner) * (t / 0.5)[..., None],
        mid + (outer - mid) * ((t - 0.5) / 0.5)[..., None],
    )
    alpha = np.clip((1 - r) * size / 2.2, 0, 1)
    out = np.concatenate([col, alpha[..., None]], -1)
    img = to_img(out)
    if highlight:
        d = ImageDraw.Draw(img)
        hs = size * 0.2
        d.ellipse([c * 0.55 - hs / 2, c * 0.45 - hs / 2, c * 0.55 + hs / 2, c * 0.45 + hs / 2 * 0.7], fill=(255, 255, 240, 200))
    # dark rim
    rim = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([1, 1, size - 2, size - 2], outline=(30, 8, 6, 235), width=max(2, size // 22))
    img.alpha_composite(rim)
    return img


def glow_layer(size_wh, blobs, color, blur):
    layer = Image.new("RGBA", size_wh, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for cx, cy, r in blobs:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
    return layer.filter(ImageFilter.GaussianBlur(blur))


def add_glow_under(img, blobs, color, blur):
    g = glow_layer(img.size, blobs, color, blur)
    base = Image.new("RGBA", img.size, (0, 0, 0, 0))
    base.alpha_composite(g)
    base.alpha_composite(img)
    return base


def bezier(p0, p1, p2, n=24):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2 = (np.array(p, np.float32) for p in (p0, p1, p2))
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2


# ---------------------------------------------------------------- signature art
def make_bomber(src, pose):
    img = hue_shift_to(src, 24, "full", sat=1.05, val=0.92, accent_sat=1.25)
    mask = alpha_mask(img)
    xs = np.where(mask.any(0))[0]
    x0, x1 = xs[0], xs[-1]
    bw = x1 - x0
    swell = 1.18 if pose == "windup" else 1.0
    sacs = []
    for frac, rad in ((0.3, 0.058), (0.43, 0.072), (0.56, 0.052)):
        x = int(x0 + bw * frac)
        top = top_contour(mask, x)
        if top is None:
            continue
        r = int(bw * rad * swell)
        sacs.append((x, top + int(r * 0.85), r))
    hot = (255, 214, 90, 200) if pose != "hurt" else (255, 255, 255, 210)
    img = add_glow_under(img, [(x, y, r * 1.6) for x, y, r in sacs], hot, 22)
    for x, y, r in sacs:
        ball = radial_ball(2 * r, (255, 250, 200), (255, 150, 40), (150, 28, 10))
        img.alpha_composite(ball, (x - r, y - r))
        # crack lines across each sac
        d = ImageDraw.Draw(img)
        d.line([(x - r * 0.5, y - r * 0.1), (x - r * 0.1, y + r * 0.15), (x + r * 0.35, y - r * 0.05)], fill=(255, 250, 210, 230), width=max(2, r // 9))
    return img


def make_charger(src, pose):
    img = hue_shift_to(src, 10, "accent", sat=1.0, val=0.86, accent_sat=1.3)
    img = recolor(img, 0, "full", sat=1.15, val=1.0)
    mask = alpha_mask(img)
    xs = np.where(mask.any(0))[0]
    x0, x1 = xs[0], xs[-1]
    bw = x1 - x0
    hx = int(x1 - bw * 0.13)
    top = top_contour(mask, hx, band=10)
    if top is None:
        return img
    d = ImageDraw.Draw(img)
    for side, (dx, lift, reach, thick) in enumerate(((-bw * 0.03, 0.16, 0.12, 0.034), (bw * 0.03, 0.19, 0.15, 0.04))):
        base = (hx + dx, top + bw * 0.035)
        ctrl = (hx + dx + bw * reach * 0.2, top - bw * lift)
        tip = (hx + dx + bw * reach, top - bw * lift * 0.82)
        spine = bezier(base, ctrl, tip, 28)
        normals = np.gradient(spine, axis=0)
        normals = np.stack([-normals[:, 1], normals[:, 0]], -1)
        normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-6
        width = np.linspace(bw * thick, 1.2, len(spine))[:, None]
        left = spine + normals * width
        right = spine - normals * width
        poly = [tuple(p) for p in np.concatenate([left, right[::-1]])]
        d.polygon(poly, fill=(52, 30, 24, 255), outline=(18, 8, 6, 255))
        # ember edge on the leading side
        d.line([tuple(p) for p in left[6:]], fill=(255, 140, 60, 255), width=max(2, int(bw * 0.008)))
        d.line([tuple(p) for p in spine[14:]], fill=(255, 215, 150, 200), width=max(1, int(bw * 0.004)))
    if pose == "windup":
        img = add_glow_under(img, [(hx, top, bw * 0.12)], (255, 90, 40, 150), 18)
    return img


def make_sniper(src, pose):
    return hue_shift_to(src, 305, "accent", sat=1.0, val=0.9, accent_sat=1.35)


def make_spore_nest(pose):
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rng = np.random.default_rng(7)
    swell = 1.14 if pose == "windup" else 1.0
    flat = 0.9 if pose == "hurt" else 1.0
    # ground mound
    mound = radial_ball(380, (96, 52, 120), (52, 24, 72), (20, 8, 32), highlight=False).resize((380, int(170 * flat)))
    img.alpha_composite(mound, (66, int(330 + (1 - flat) * 60)))
    # roots / tendrils spreading on the ground
    d = ImageDraw.Draw(img)
    for k in range(9):
        ang = np.pi * (0.05 + 0.9 * k / 8)
        sx, sy = 256 + np.cos(ang) * 120, 430
        ex, ey = 256 + np.cos(ang) * 230, 430 + np.sin(ang) * 18 + rng.uniform(-8, 12)
        pts = bezier((sx, sy - 10), ((sx + ex) / 2, sy + rng.uniform(-30, 10)), (ex, ey), 16)
        d.line([tuple(p) for p in pts], fill=(70, 30, 90, 255), width=9)
        d.line([tuple(p) for p in pts[:10]], fill=(160, 90, 220, 200), width=2)
    # main body bulb
    body = radial_ball(int(250 * swell), (190, 120, 235), (98, 46, 140), (34, 12, 54))
    bx = 256 - body.width // 2
    by = int(395 - body.height * 0.92 * flat)
    body = body.resize((body.width, int(body.height * flat)))
    img = add_glow_under(img, [(256, by + body.height * 0.5, body.width * 0.55)], (200, 90, 255, 90), 30)
    img.alpha_composite(body, (bx, by))
    d = ImageDraw.Draw(img)
    # veins over the bulb
    for k in range(7):
        x = bx + body.width * (0.18 + 0.64 * k / 6)
        pts = bezier((x, by + body.height * 0.9), (x + rng.uniform(-25, 25), by + body.height * 0.5), (256 + (x - 256) * 0.35, by + body.height * 0.12), 18)
        d.line([tuple(p) for p in pts], fill=(48, 14, 70, 220), width=5)
        d.line([tuple(p) for p in pts], fill=(220, 120, 255, 120), width=1)
    # glowing pods on and around the bulb
    pods = [(-0.33, 0.55, 46), (0.34, 0.5, 50), (0.0, 0.14, 40), (-0.5, 0.86, 34), (0.52, 0.84, 36)]
    pod_glow = (255, 120, 230, 200) if pose != "hurt" else (255, 255, 255, 200)
    blobs = []
    for px, py, pr in pods:
        cx = 256 + px * body.width
        cy = by + py * body.height
        blobs.append((cx, cy, pr * 1.5 * swell))
    img = add_glow_under(img, blobs, pod_glow, 20)
    for px, py, pr in pods:
        r = int(pr * swell)
        cx = int(256 + px * body.width)
        cy = int(by + py * body.height)
        pod = radial_ball(2 * r, (255, 225, 255), (240, 90, 220), (110, 20, 120))
        img.alpha_composite(pod, (cx - r, cy - r))
        # pod mouth
        ImageDraw.Draw(img).ellipse([cx - r * 0.28, cy - r * 0.12, cx + r * 0.28, cy + r * 0.2], fill=(60, 6, 60, 230))
    # spore specks
    d = ImageDraw.Draw(img)
    for _ in range(26):
        x = rng.uniform(120, 392)
        y = rng.uniform(by - 40, by + 60)
        r = rng.uniform(2, 5)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(240, 180, 255, int(rng.uniform(90, 200))))
    return img


# ---------------------------------------------------------------- hero gear layers
def hero_layer(img, region, look):
    """The region of `img` recoloured to `look`, transparent elsewhere (same 512 canvas)."""
    a = to_arr(img)
    hsv = rgb_to_hsv(a[..., :3])
    dist = np.abs(((hsv[..., 0] * 360 - region["centre"] + 540) % 360) - 180)
    w = (
        np.clip((region["half"] - dist) / 10.0, 0, 1)
        * smoothstep(hsv[..., 1], region["smin"], region["smin"] + 0.15)
        * smoothstep(hsv[..., 2], region["vmin"], region["vmin"] + 0.15)
    )
    if region["xmin"]:
        w[:, : region["xmin"]] = 0
    target, sat, val = look
    if target is not None:
        hsv[..., 0] = hsv[..., 0] + ((target - region["centre"]) / 360.0)
    hsv[..., 1] = np.clip(hsv[..., 1] * sat, 0, 1)
    hsv[..., 2] = np.clip(hsv[..., 2] * val, 0, 1)
    rgb = hsv_to_rgb(hsv)
    alpha = a[..., 3] * w
    return to_img(np.concatenate([rgb, alpha[..., None]], -1))


def make_hero_layers(written):
    out = {"poses": [], "layers": {}}
    for pose in HERO_POSES:
        src = load(f"hero_{pose}" if pose else "hero")
        if src is None:
            continue
        out["poses"].append(pose)
        for region, looks in HERO_LOOKS.items():
            out["layers"].setdefault(region, list(looks))
            for look, spec in looks.items():
                name = f"hero{'_' + pose if pose else ''}__{region}_{look}"
                save(hero_layer(src, HERO_REGIONS[region], spec), name, written, 512)
    return out


# ---------------------------------------------------------------- output
def save(img, name, written, size=OUT_SIZE):
    if img.size != (size, size):
        img = img.resize((size, size), Image.LANCZOS)
    img.save(OUT / f"{name}.webp", "WEBP", quality=88, method=6)
    written.append(name)


def load(name):
    p = SPRITES / f"{name}.png"
    return Image.open(p).convert("RGBA") if p.exists() else None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()
    manifest = {"size": OUT_SIZE, "kinds": {}, "zones": {}}
    written = []

    signature = {
        "bomber": ("crawler", make_bomber),
        "charger": ("hound", make_charger),
        "sniper": ("archer", make_sniper),
    }
    for kind, (src_key, fn) in signature.items():
        base = load(src_key)
        if base is None:
            continue
        save(fn(base, None), kind, written)
        poses = []
        for pose in POSES:
            src = load(f"{src_key}_{pose}")
            if src is not None:
                save(fn(src, pose), f"{kind}_{pose}", written)
                poses.append(pose)
        manifest["kinds"][kind] = poses

    save(make_spore_nest(None), "spore_nest", written)
    for pose in ("windup", "hurt"):
        save(make_spore_nest(pose), f"spore_nest_{pose}", written)
    manifest["kinds"]["spore_nest"] = ["windup", "hurt"]

    for zone, hue in ZONE_HUES.items():
        zkinds = {}
        for kind, mode in ZONE_KINDS.items():
            base = load(kind)
            if base is None:
                continue
            src_hue = accent_hue(base)
            rot = ((hue - src_hue + 540) % 360) - 180
            kw = {"accent_sat": 1.15}
            if zone == 3:
                kw["val"] = 0.96
            save(recolor(base, rot, mode, **kw), f"{kind}_z{zone}", written)
            poses = []
            for pose in POSES:
                src = load(f"{kind}_{pose}")
                if src is not None:
                    save(recolor(src, rot, mode, **kw), f"{kind}_z{zone}_{pose}", written)
                    poses.append(pose)
            zkinds[kind] = poses
        boss = load("boss")
        if boss is not None and zone in BOSS_HUES:
            src_hue = accent_hue(boss)
            rot = ((BOSS_HUES[zone] - src_hue + 540) % 360) - 180
            kw = {"mode": "full", "accent_sat": 1.1, "hue_window": (src_hue, 60)}
            save(recolor(boss, rot, **kw), f"boss_z{zone}", written, BOSS_SIZE)
            poses = []
            for pose in POSES:
                src = load(f"boss_{pose}")
                if src is not None:
                    save(recolor(src, rot, **kw), f"boss_z{zone}_{pose}", written, BOSS_SIZE)
                    poses.append(pose)
            zkinds["boss"] = poses
        manifest["zones"][str(zone)] = zkinds

    manifest["hero"] = make_hero_layers(written)

    (OUT / "derived.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total = sum((OUT / f"{n}.webp").stat().st_size for n in written)
    print(f"wrote {len(written)} images ({total / 1024:.0f} KiB) to {OUT}")


if __name__ == "__main__":
    main()
