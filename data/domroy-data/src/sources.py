"""Write final/sources.json: the source, licence and version list the app shows."""
import json

from geo import ROOT


def main():
    inv = json.loads((ROOT / "raw" / "inventory.json").read_text())
    keep = ("name", "url", "licence", "version", "downloaded_at", "sha256")
    out = [{"file": f, **{k: v.get(k) for k in keep}} for f, v in inv.items()]
    (ROOT / "final" / "sources.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
