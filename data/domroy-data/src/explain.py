"""Explanations for the Top 5 clinic and school sites, in English and Khmer.

    python src/explain.py    writes final/explanations.json and reports/khmer_review.csv

The wording in config/explanations.json was written by an AI model. The AI never types a number: this script fills
each one in from the frozen final/top5.json, and records which fact each sentence rests on.
"""
import json

import pandas as pd

from geo import ROOT

KHMER = str.maketrans("0123456789", "០១២៣៤៥៦៧៨៩")
RUNS = 200


def number(n, lang):
    return f"{n:,}" if lang == "en" else f"{n:,}".replace(",", ".").translate(KHMER)


def main():
    words = json.loads((ROOT / "config" / "explanations.json").read_text())
    top = json.loads((ROOT / "final" / "top5.json").read_text())
    out, review = [], []
    for service in ("health", "education"):
        for x in top[service]["sites"][:5]:
            near = x["nearest_now"]
            name = words["nearest_names"][near["id"] if near["name"] else f"unnamed {near['type']}"]
            facts = {"newly": x["newly_reached"], "distance": near["distance_m"],
                     "kept": round(x["stability"]["kept_when_10pct_removed"] * RUNS),
                     "doubtful": x["reached_on_its_own"]["with_doubtful_places"]}
            unconfirmed = (service, x["sangkat"]) == ("education", "Preaek Ta Sek")
            label = "unconfirmed" if unconfirmed else x["stability"]["label"]
            row = {"service": service, "rank": x["rank"], "sangkat": x["sangkat"], "khan": x["khan"], "status": label, "facts": facts,
                   "nearest": near["name"]}
            for lang in ("en", "km"):
                fill = {k: number(v, lang) for k, v in facts.items()} | {"nearest": name[lang]}
                parts = [(service, "final/top5.json newly_reached"), ("nearest", "final/top5.json nearest_now"),
                         (label, "final/top5.json " + ("reached_on_its_own.with_doubtful_places" if unconfirmed else "stability"))]
                row[lang] = [{"text": words["sentences"][k][lang].format(**fill), "from": src} for k, src in parts]
                row[lang].append({"text": words["check_first"][service][x["sangkat"]][lang], "from": "config/site_review.csv"})
            out.append(row)
            review += [{"service": service, "rank": x["rank"], "sangkat": x["sangkat"], "english": e["text"], "khmer": k["text"],
                        "approved (yes/no)": "", "correction": ""} for e, k in zip(row["en"], row["km"])]
    (ROOT / "final" / "explanations.json").write_text(json.dumps(
        {"model": words["model"], "khmer_approved_by": words["khmer_approved_by"], "sites": out}, indent=1, ensure_ascii=False) + "\n")
    pd.DataFrame(review).to_csv(ROOT / "reports" / "khmer_review.csv", index=False, encoding="utf-8-sig")
    print(len(out) * 2, "texts")


if __name__ == "__main__":
    main()
