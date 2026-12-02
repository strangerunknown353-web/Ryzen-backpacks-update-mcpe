"""Packages the add-on: python3 tools/build.py  ->  dist/*.mcpack + dist/*.mcaddon"""
import json, pathlib, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PACKS = ["RyzenBackpacks_BP", "RyzenBackpacks_RP"]

def add_dir(zf, folder, prefix):
    for f in sorted(folder.rglob("*")):
        if f.is_file():
            zf.write(f, f"{prefix}/{f.relative_to(folder).as_posix()}")

def main():
    for p in PACKS:  # fail early on broken JSON
        for f in (ROOT / p).rglob("*.json"):
            json.loads(f.read_text(encoding="utf-8"))
    version = ".".join(map(str, json.loads((ROOT / PACKS[0] / "manifest.json").read_text())["header"]["version"]))
    DIST.mkdir(exist_ok=True)
    for p in PACKS:
        with zipfile.ZipFile(DIST / f"{p}_v{version}.mcpack", "w", zipfile.ZIP_DEFLATED) as zf:
            add_dir(zf, ROOT / p, p)
    with zipfile.ZipFile(DIST / f"RyzenBackpacks_v{version}.mcaddon", "w", zipfile.ZIP_DEFLATED) as zf:
        for p in PACKS:
            add_dir(zf, ROOT / p, p)
    print("Built", *sorted(x.name for x in DIST.iterdir()), sep="\n  ")

if __name__ == "__main__":
    main()
