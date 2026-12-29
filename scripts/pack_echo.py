"""Pack local CC0 sources into the browser's v10 asset subset. Python 3.10+, FFmpeg."""
import argparse
import hashlib
import json
import struct
import subprocess
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "art_raw/v10"
OUT = ROOT / "public/echo"
PH = RAW / "polyhaven"
Q = RAW / "quaternius"


def verify():
    checks = json.loads((ROOT / "docs/echo-assets.json").read_text(encoding="utf-8"))
    for item in checks:
        data = (RAW / item["path"]).read_bytes()
        if len(data) != item["bytes"] or hashlib.sha256(data).hexdigest() != item["sha256"]:
            raise ValueError(f"Corrupt local asset: {item['path']}")
    print(f"Verified {len(checks)} source files")


def chunk(data, tag, pad=b"\0"):
    data += pad * (-len(data) % 4)
    return struct.pack("<I4s", len(data), tag) + data


def glb(path, doc, binary):
    doc["buffers"] = [{"byteLength": len(binary)}]
    body = chunk(json.dumps(doc, separators=(",", ":")).encode(), b"JSON", b" ") + chunk(binary, b"BIN\0")
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, len(body)+12) + body)


def actor():
    """Retain the skinned body, rest proportions and in-place clips. Strip face, hair, maps and unused tracks."""
    with ZipFile(Q / "Universal Base Characters[Standard].zip") as z:
        src = next(n for n in z.namelist() if n.endswith("Superhero_Male_FullBody.gltf"))
        base = json.loads(z.read(src))
        buf = z.read(src[:-4] + "bin")
    doc = {k: base[k] for k in ["asset", "scene", "scenes", "nodes", "skins"]}
    doc.update(bufferViews=[], accessors=[], animations=[])
    binary = bytearray()
    names = {n["name"]: i for i, n in enumerate(doc["nodes"])}
    # The first 65 nodes are the shared Quaternius skeleton. Preserve skin indices.
    doc["nodes"] = base["nodes"][:65] + [base["nodes"][names["SuperHero_Male"]], base["nodes"][names["Armature"]]]
    doc["nodes"][65]["mesh"] = 0
    doc["nodes"][66]["children"] = [65, names["root"]]
    doc["scenes"][0]["nodes"] = [66]
    indices = {}

    def copy(index):
        if index in indices:
            return indices[index]
        a = source["accessors"][index].copy()
        v = source["bufferViews"][a["bufferView"]].copy()
        start = v.get("byteOffset", 0)
        binary.extend(b"\0" * (-len(binary) % 4))
        v["byteOffset"] = len(binary)
        binary.extend(buf[start:start+v["byteLength"]])
        a["bufferView"] = len(doc["bufferViews"])
        doc["bufferViews"].append(v)
        indices[index] = len(doc["accessors"])
        doc["accessors"].append(a)
        return indices[index]

    source = base
    skin = doc["skins"][0]
    skin["inverseBindMatrices"] = copy(skin["inverseBindMatrices"])
    body = base["meshes"][2]["primitives"][0]
    attr = {k: copy(body["attributes"][k]) for k in ["POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0"]}
    doc["meshes"] = [{"name": "Gambeson", "primitives": [{"attributes": attr, "indices": copy(body["indices"])}]}]
    clips = {"Sword_Idle", "Jog_Fwd_Loop", "Roll", "Hit_Chest", "Sword_Attack", "Spell_Simple_Shoot",
             "Idle_Shield_Loop", "Sword_Regular_A", "Sword_Regular_B", "Sword_Regular_C", "Sword_Block", "Shield_OneShot"}
    for archive in sorted(Q.glob("Universal Animation*.zip")):
        with ZipFile(archive) as z:
            data = z.read(next(n for n in z.namelist() if n.endswith("_Standard.glb")))
        size = struct.unpack_from("<I", data, 12)[0]
        source, buf = json.loads(data[20:20+size]), data[28+size:]
        indices = {}
        for anim in source["animations"]:
            if anim["name"] not in clips:
                continue
            samplers, channels = [], []
            for channel in anim["channels"]:
                target = channel["target"]
                name = source["nodes"][target["node"]]["name"]
                if target["path"] != "rotation" and not (name == "pelvis" and target["path"] == "translation"):
                    continue
                sample = anim["samplers"][channel["sampler"]]
                channels.append({"sampler": len(samplers), "target": {"node": names[name], "path": target["path"]}})
                samplers.append({**sample, "input": copy(sample["input"]), "output": copy(sample["output"])})
            doc["animations"].append({"name": anim["name"], "samplers": samplers, "channels": channels})
    if clips != {a["name"] for a in doc["animations"]}:
        raise ValueError("Unexpected animation set")
    glb(OUT / "knight.glb", doc, binary)


def transcode(src, width, webp=False):
    options = ["-c:v", "libwebp", "-quality", "85"] if webp else ["-c:v", "mjpeg", "-q:v", "4"]
    return subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", str(src),
                                    "-vf", f"scale={width}:-2:flags=lanczos", *options, "-f", "image2pipe", "-"])


def prop(name, size):
    folder = PH / name
    doc = json.loads((folder / f"{name}_1k.gltf").read_text())
    binary = bytearray((folder / doc["buffers"][0]["uri"]).read_bytes())
    for image in doc["images"]:
        data = transcode(folder / image.pop("uri"), size)
        binary.extend(b"\0" * (-len(binary) % 4))
        image.update(mimeType="image/jpeg", bufferView=len(doc["bufferViews"]))
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)})
        binary.extend(data)
    glb(OUT / (name + ".glb"), doc, binary)


def surfaces(kits):
    for name, key, size in kits:
        for suffix in ("diff", "nor_gl", "arm"):
            term = "albedo" if suffix == "diff" and key == "leather" else suffix
            src = next((PH / name).glob(f"*_{term}_2k.jpg"))
            (OUT / f"{key}_{suffix}.webp").write_bytes(transcode(src, size, True))


def trial():
    actor()
    for name, size in [("gothic_statue", 512), ("large_iron_gate", 512), ("brass_candleholders", 256),
                       ("lantern_chandelier_01", 256)]:
        prop(name, size)
    surfaces([("monastery_stone_floor", "stone", 1536), ("church_bricks_03", "brick", 768),
              ("velour_velvet", "cloth", 512), ("metal_plate", "steel", 512),
              ("rusty_metal_02", "rust", 512), ("rock_boulder_cracked", "rock", 1024),
              ("brown_leather", "leather", 512), ("rubble", "rubble", 512)])
    (OUT / "chapel.hdr").write_bytes(next((PH / "abandoned_church").glob("*.hdr")).read_bytes())


def town():
    for name, size in [("large_castle_door", 512), ("wooden_crate_01", 384),
                       ("wine_barrel_01", 384), ("wooden_lantern_01", 256)]:
        prop(name, size)
    surfaces([("cobblestone_floor_001", "cobble", 1536), ("medieval_wood", "wood", 768),
              ("marble_01", "marble", 768)])
    (OUT / "dusk.hdr").write_bytes(next((PH / "qwantani_dusk_2_puresky").glob("*.hdr")).read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--town-only", action="store_true", help="Only rebuild Star Sanctuary assets")
    args = parser.parse_args()
    verify()
    OUT.mkdir(exist_ok=True)
    if not args.town_only:
        trial()
    town()
    print("Runtime MB", round(sum(p.stat().st_size for p in OUT.iterdir()) / 1e6, 2))
