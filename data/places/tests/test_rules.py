"""The naming rules, on real names that went wrong while the rules were written."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from common import TYPES  # noqa: E402,F401
from build import classify  # noqa: E402


@pytest.mark.parametrize("name, category, kind", [
    ("Queen Spa", "beauty_salon", "spa_and_massage"),
    ("Vienne KTV", "hotel", "karaoke"),
    ("បុប្ផាភួងកាត់ដេរ", "specialty_school", "tailor"),
    ("Washington Hospital Phnompenh", "spa", None),
    ("Phnom Penh Special Economic Zone", "hotel", None),
    ("PKAA Embassy", "embassy", None),
    ("Vivo Cambodia", "post_office", None),
    ("Lucky Supermarket", "grocery_store", "supermarket"),
    ("Brother Property Service", "real_estate_service", "real_estate_office"),
    ("Anything", "river", None),
])
def test_classify(name, category, kind):
    assert classify(name, category)[0] == kind
