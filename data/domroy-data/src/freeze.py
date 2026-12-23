"""Record or check the frozen release.

    python src/freeze.py          writes final/run_info.json (commit everything first)
    python src/freeze.py --check  confirms that no frozen file has changed
"""
import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from importlib.metadata import version

from geo import CFG, ROOT

FOLDERS = ["raw", "config", "src", "final", "reports"]
SKIP = {"final/run_info.json", "final/explanations.json", "src/explain.py", "config/explanations.json"}  # written after the freeze
PACKAGES = ["geopandas", "pandas", "numpy", "scipy", "shapely", "h3", "rasterio", "rapidfuzz"]


def checksums():
    files = sorted(p for d in FOLDERS for p in (ROOT / d).rglob("*") if p.is_file() and "__pycache__" not in p.parts)
    names = {p.relative_to(ROOT).as_posix(): p for p in files}
    return {n: hashlib.sha256(p.read_bytes()).hexdigest() for n, p in names.items() if n not in SKIP}


def main():
    target = ROOT / "final" / "run_info.json"
    if "--check" in sys.argv:
        old, new = json.loads(target.read_text())["sha256"], checksums()
        wrong = sorted(n for n in old if new.get(n) != old[n])
        print(f"{len(old) - len(wrong)} of {len(old)} frozen files unchanged", wrong)
        sys.exit(bool(wrong))

    def git(*a):
        return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    if git("status", "--porcelain"):
        sys.exit("Commit all changes before freezing.")
    top = json.loads((ROOT / "final" / "top5.json").read_text())
    target.write_text(json.dumps({
        "frozen_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "code_commit": git("rev-parse", "HEAD"),
        "python": sys.version.split()[0], "packages": {p: version(p) for p in PACKAGES}, "settings": CFG,
        "top5": {s: [{"rank": x["rank"], "sangkat": x["sangkat"], "newly_reached": x["newly_reached"], "label": x["stability"]["label"]}
                     for x in top[s]["sites"][:5]] for s in top},
        "open_questions": ["School site 1 (Preaek Ta Sek) is unconfirmed: it is not known whether E-Growth Education Center, 249 m away, "
                           "or the advertised international school teaches full-time grades."],
        "sha256": checksums()}, indent=2, ensure_ascii=False) + "\n")
    print("frozen", len(checksums()), "files")


if __name__ == "__main__":
    main()
