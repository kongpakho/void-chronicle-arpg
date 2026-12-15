"""Prepare AI-generated pose sprites and rebuild public/sprites/poses.json.

Usage (from the project folder):  python scripts/prep_sprites.py

For every image in public/sprites/:
  - .jpg / .jpeg / .webp files are converted to .png (the original is moved to art_raw/)
  - a flat background (white or any solid color touching the border) is made transparent
  - the image is padded to a square and resized to 512x512, keeping the framing
Then poses.json is rewritten from the files that exist.
Images that are already 512x512 with a transparent border are left untouched.
"""

from collections import deque
import json
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "public" / "sprites"
RAW = ROOT / "art_raw"
SIZE = 512
KEYS = ["hero", "crawler", "hound", "guardian", "boss", "sentinel", "archer", "warden", "spore_nest", "bomber", "sniper", "charger", "treasure_imp"]
NEW_BASE_KEYS = ["archer", "warden", "spore_nest", "bomber", "sniper", "charger", "treasure_imp"]
POSES = ["windup", "attack", "hurt"]
BG_TOLERANCE = 38
SENTINEL = (1, 254, 3)


def border_points(w, h, step=16):
    pts = set()
    for x in range(0, w, step):
        pts.add((x, 0))
        pts.add((x, h - 1))
    for y in range(0, h, step):
        pts.add((0, y))
        pts.add((w - 1, y))
    pts.update({(w - 1, 0), (0, h - 1), (w - 1, h - 1)})
    return pts


def has_transparent_border(img):
    w, h = img.size
    alpha = img.getchannel("A")
    return all(alpha.getpixel(p) < 16 for p in border_points(w, h, 32))


def _is_near_white(px):
    r, g, b = px
    return min(r, g, b) >= 232 and (max(r, g, b) - min(r, g, b)) <= 20


def _clear_enclosed_white_holes(rgb):
    """Find enclosed near-white regions surrounded by dark ink/outline and flood-fill them."""
    w, h = rgb.size
    px = rgb.load()
    visited = bytearray(w * h)
    min_area = max(16, (w * h) // 45000)

    for y in range(1, h - 1):
        row_off = y * w
        for x in range(1, w - 1):
            idx = row_off + x
            if visited[idx]:
                continue
            p = px[x, y]
            if p == SENTINEL or not _is_near_white(p):
                continue

            # BFS this near-white component.
            q = deque([(x, y)])
            visited[idx] = 1
            comp = []
            border_nonwhite = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if nx < 0 or ny < 0 or nx >= w or ny >= h:
                        continue
                    nidx = ny * w + nx
                    np = px[nx, ny]
                    if np == SENTINEL:
                        continue
                    if _is_near_white(np):
                        if not visited[nidx]:
                            visited[nidx] = 1
                            q.append((nx, ny))
                    else:
                        border_nonwhite.append((nx, ny))

            if len(comp) < min_area or not border_nonwhite:
                continue

            # Sample up to 4px outward from the component edge to check whether it's enclosed
            # by dark ink outlines (background hole) vs. bright colored glow (highlight core).
            dark_hits = 0
            samples = 0
            for bx, by in border_nonwhite[::max(1, len(border_nonwhite) // 200)]:
                found_dark = False
                for oy in range(-4, 5):
                    yy = by + oy
                    if yy < 0 or yy >= h:
                        continue
                    for ox in range(-4, 5):
                        xx = bx + ox
                        if xx < 0 or xx >= w:
                            continue
                        sp = px[xx, yy]
                        if sp == SENTINEL or _is_near_white(sp):
                            continue
                        lum = (sp[0] * 299 + sp[1] * 587 + sp[2] * 114) // 1000
                        if lum < 120:
                            found_dark = True
                            break
                    if found_dark:
                        break
                samples += 1
                if found_dark:
                    dark_hits += 1

            if samples > 0 and (dark_hits / samples) >= 0.30:
                seed = max(comp, key=lambda c: sum(px[c]))
                ImageDraw.floodfill(rgb, seed, SENTINEL, thresh=BG_TOLERANCE)
                for cx, cy in comp:
                    px[cx, cy] = SENTINEL


def remove_flat_background(img):
    """Flood-fill the background from the border (and enclosed white holes) and make it transparent."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    for p in border_points(w, h):
        px = rgb.getpixel(p)
        if px == SENTINEL:
            continue
        ImageDraw.floodfill(rgb, p, SENTINEL, thresh=BG_TOLERANCE)

    # Also remove enclosed white background holes (e.g. inside halos, bowstrings, torn capes).
    _clear_enclosed_white_holes(rgb)

    out = img.copy()
    src_alpha = img.getchannel("A")
    rgb_px = rgb.load()
    alpha = Image.new("L", (w, h))
    a_px = alpha.load()
    s_px = src_alpha.load()
    for y in range(h):
        for x in range(w):
            a_px[x, y] = 0 if rgb_px[x, y] == SENTINEL else s_px[x, y]

    # Soften & decontaminate the 1-2px fringe so white halos don't show on dark arenas.
    edge = alpha.copy()
    e_px = edge.load()
    out_px = out.load()
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not a_px[x, y]:
                continue
            touches_bg = (
                not a_px[x - 1, y]
                or not a_px[x + 1, y]
                or not a_px[x, y - 1]
                or not a_px[x, y + 1]
            )
            if touches_bg:
                r, g, b, _ = out_px[x, y]
                # If the fringe pixel is bright near-white, drop it or dim it to avoid white halo.
                if min(r, g, b) >= 185 and (max(r, g, b) - min(r, g, b)) <= 35:
                    e_px[x, y] = 0
                else:
                    e_px[x, y] = a_px[x, y] // 2
    out.putalpha(edge)
    return out


def to_square(img):
    w, h = img.size
    if w == h:
        return img
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - w) // 2, (side - h) // 2))
    return canvas


def process(path):
    img = Image.open(path).convert("RGBA")
    if img.size == (SIZE, SIZE) and has_transparent_border(img) and path.suffix.lower() == ".png":
        return False
    if not has_transparent_border(img):
        img = remove_flat_background(img)
    img = to_square(img).resize((SIZE, SIZE), Image.LANCZOS)
    target = path.with_suffix(".png")
    if path.suffix.lower() != ".png":
        RAW.mkdir(exist_ok=True)
        shutil.move(str(path), RAW / path.name)
    img.save(target, optimize=True)
    return True


def main():
    changed = []
    for path in sorted(SPRITES.iterdir()):
        if path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
            continue
        try:
            if process(path):
                changed.append(path.with_suffix(".png").name)
        except Exception as exc:  # keep going on one bad file
            print(f"  ! {path.name}: {exc}", file=sys.stderr)

    present = {p.stem for p in SPRITES.glob("*.png")}
    manifest = {}
    bases = [k for k in NEW_BASE_KEYS if k in present]
    if bases:
        manifest["_base"] = bases
    for key in KEYS:
        poses = [pose for pose in POSES if f"{key}_{pose}" in present]
        if poses:
            manifest[key] = poses
    (SPRITES / "poses.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"Processed {len(changed)} image(s): {', '.join(changed) or '-'}")
    print("poses.json:", json.dumps(manifest, ensure_ascii=False))
    expected = [f"{k}_{p}" for k in KEYS for p in POSES if not (k == "sentinel" and p != "attack")] + NEW_BASE_KEYS
    missing = [name for name in expected if name not in present]
    if missing:
        print(f"Still missing {len(missing)}: {', '.join(missing)}")


if __name__ == "__main__":
    main()
