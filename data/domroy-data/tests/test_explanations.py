"""Every number and claim in the 20 texts, checked against the frozen files without using src/explain.py."""
import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
TEXTS = json.loads((ROOT / "final" / "explanations.json").read_text())
TOP = json.loads((ROOT / "final" / "top5.json").read_text())
DIGITS = str.maketrans("០១២៣៤៥៦៧៨៩", "0123456789")
SITES = [(t, TOP[t["service"]]["sites"][t["rank"] - 1]) for t in TEXTS["sites"]]


def numbers(s):
    s = re.sub(r"(?<=\d)[.,](?=\d{3})", "", s.translate(DIGITS))
    return sorted(int(n) for n in re.findall(r"\d+", s))


def test_twenty_texts_for_the_right_sites():
    assert [(t["service"], t["rank"]) for t in TEXTS["sites"]] == [(s, r) for s in ("health", "education") for r in range(1, 6)]
    assert all(t["sangkat"] == x["sangkat"] for t, x in SITES)


def test_only_true_numbers_and_the_same_in_both_languages():
    for t, x in SITES:
        first = [1, x["newly_reached"]] + ([5, 17] if t["service"] == "education" else [])
        kept = round(200 * x["stability"]["kept_when_10pct_removed"])
        third = [x["reached_on_its_own"]["with_doubtful_places"]] if t["status"] == "unconfirmed" else [5, kept, 200, 10]
        want = [sorted(first), [x["nearest_now"]["distance_m"]], sorted(third), []]
        for lang in ("en", "km"):
            assert [numbers(s["text"]) for s in t[lang]] == want, (t["sangkat"], lang)


def test_certainty_and_names_match():
    names = json.loads((ROOT / "config" / "explanations.json").read_text())["nearest_names"]
    for t, x in SITES:
        near = x["nearest_now"]
        if near["name"]:
            n = names[near["id"]]
            for lang in ("en", "km"):
                assert n[lang] in t[lang][1]["text"]
                assert n[lang] in near["name"] or n.get("translated") == lang
        else:
            assert "no recorded name" in t["en"][1]["text"]
        if t["status"] != "unconfirmed":
            assert t["status"] == x["stability"]["label"]
            assert ("steady" in t["en"][2]["text"]) == (t["status"] == "strong")
            assert ("មិនសូវប្រាកដ" in t["km"][2]["text"]) == (t["status"] == "sensitive")
    review = pd.read_csv(ROOT / "config" / "site_review.csv").set_index(["service", "cell_sangkat"]).ok_to_recommend
    for t, _ in SITES:
        assert (t["status"] == "unconfirmed") == (review[(t["service"], t["sangkat"])] == "unconfirmed")


def test_no_promises_and_right_script():
    for t, _ in SITES:
        en, km = (" ".join(s["text"] for s in t[k]) for k in ("en", "km"))
        assert not re.search(r"\b(best|guarantee|profit|will|proves?|safe|need a clinic)\b", en, re.I)
        assert not re.search("[ក-៹]", en)
        assert len(re.findall("[ក-៹]", km)) > 150 and "{" not in en + km
