"""Download the Open Development Cambodia files in config/sources.json. Raw files are never edited.

    python src/download.py [--force]
"""
import json
import sys
from datetime import datetime, timezone

from common import RAW, SOURCES, write_json
import fetch  # the frozen release's downloader

HOST = "https://data.opendevelopmentmekong.net"


def main():
    path = RAW / "inventory.json"
    inventory = json.loads(path.read_text()) if path.exists() else {}
    for source in SOURCES.values():
        for file, link in source["files"].items():
            target = RAW / file
            if "--force" not in sys.argv and file in inventory and target.exists():
                continue
            modified = fetch.fetch_http(HOST + link, target)
            inventory[file] = {"url": HOST + link, "licence": source["licence"], "source_last_modified": modified,
                               "bytes": target.stat().st_size, "sha256": fetch.sha256(target),
                               "downloaded_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
            write_json(path, inventory, indent=2)
            print("ok  ", file, target.stat().st_size)


if __name__ == "__main__":
    main()
