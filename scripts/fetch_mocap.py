"""Fetch only the pinned CMU BVHs used by the offline motion pipeline."""

import argparse
import hashlib
from pathlib import Path
import tempfile
import urllib.request


OUTPUT = Path(__file__).resolve().parents[1] / "art_raw" / "kinetics"
COMMIT = "09a07f54f3bbb58797325f009282d0b2048a2871"
SOURCE = f"https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/{COMMIT}/data/002"
# Raw byte length, frame count including the reference pose, SHA-256.
CLIPS = {
    "02_01": (260091, 344, "cf56db43157acc3d200b3d4215523f54d354a8926bea67e1f6c8031bd335ba7e"),
    "02_03": (135012, 174, "6f4d38b92b041221030de2e1058903e0f7a8fa08f9c6c9efabf7df9a128011ac"),
    "02_07": (1706582, 2252, "40999e80d85823b2a10f0d1175065d86543d22cd115bad759d3c10ddf712c6de"),
}


def verify(clip, data):
    size, frames, digest = CLIPS[clip]
    if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"expected {size} bytes and SHA-256 {digest}")
    rows = data.splitlines()
    motion = rows.index(b"MOTION")
    header = [f"Frames: {frames}".encode(), b"Frame Time: .0083333"]
    if rows[motion + 1:motion + 3] != header:
        raise ValueError("invalid BVH motion header")
    poses = rows[motion + 3:]
    if len(poses) != frames or any(len(row.split()) != 96 for row in poses):
        raise ValueError("invalid frame or channel count")


def obtain(clip, verify_only, refresh):
    path = OUTPUT / f"{clip}.bvh"
    if verify_only or (path.is_file() and not refresh):
        verify(clip, path.read_bytes())
        return "verified"
    with urllib.request.urlopen(f"{SOURCE}/{path.name}", timeout=45) as response:
        data = response.read(CLIPS[clip][0] + 1)
    verify(clip, data)
    # Never partially overwrite an input being used by a concurrent retarget.
    OUTPUT.mkdir(parents=True, exist_ok=True)
    tmp = tempfile.NamedTemporaryFile(dir=OUTPUT, delete=False)
    temp_path = Path(tmp.name)
    try:
        with tmp:
            tmp.write(data)
        temp_path.replace(path)
    finally:
        temp_path.unlink(missing_ok=True)
    return "fetched and verified"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--clip", action="append", choices=CLIPS, help="Repeat to select a subset.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-only", action="store_true", help="Check local files without networking.")
    mode.add_argument("--refresh", action="store_true", help="Fetch and verify before replacing cached files.")
    args = parser.parse_args()
    for clip in dict.fromkeys(args.clip or CLIPS):
        try:
            result = obtain(clip, args.verify_only, args.refresh)
        except (OSError, ValueError) as exc:
            raise SystemExit(f"{clip}.bvh: {exc}") from exc
        print(f"{clip}.bvh: {result}, {CLIPS[clip][1]} frames")


if __name__ == "__main__":
    main()
