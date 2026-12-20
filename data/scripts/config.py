"""Shared settings for the Domroy data pipeline. Change values here, not in the scripts."""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "data" / "raw"
CLEAN = REPO / "data" / "clean"

# Coordinate systems: store in WGS84, measure in UTM zone 48N (metres).
CRS_STORE = "EPSG:4326"
CRS_METRIC = "EPSG:32648"

# Download window. Wider than Phnom Penh on purpose; everything is clipped to the
# Phnom Penh boundary polygon later. Facilities in a 3 km ring outside the city are
# kept only for distance calculations, so edge hexes are not penalised unfairly.
BBOX = (104.62, 11.33, 105.10, 11.82)  # xmin, ymin, xmax, ymax
CONTEXT_BUFFER_M = 3000

# Overture Maps release, pinned so rebuilds give the same result.
OVERTURE_RELEASE = "2026-12-16.0"
OVERTURE_BUCKET = "overturemaps-us-west-2"
OVERTURE_REGION = "us-west-2"
PHNOM_PENH_OSM_RELATION = "r2199033"  # OSM relation id of the Phnom Penh boundary

# Meta / CIESIN High Resolution Settlement Layer (population per ~30 m cell).
HRSL_URL = "https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/hrsl_general-latest.vrt"

# WorldPop Cambodia 2025, 100 m, constrained, release R2025A (CC BY 4.0).
WORLDPOP_URL = ("https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/KHM/v1/"
                "100m/constrained/khm_pop_2025_CN_100m_R2025A_v1.tif")

# Hex grid: H3 resolution 8 = average edge ~0.53 km, area ~0.74 km2 ("about 500 m cells").
H3_RES = 8

# Reference point for the land-price proxy: Independence Monument, Phnom Penh.
CITY_CENTRE = (11.5564, 104.9282)  # lat, lon
LAND_PRICE_PROXY_KM = {"high": 4.0, "mid": 9.0}  # < 4 km high, 4-9 km mid, else low

# Facility filtering (Overture Places taxonomy -> facility type).
PLACE_MIN_CONFIDENCE = 0.5
PLACE_TYPE_MAP = {
    # clinic vertical
    "hospital": "hospital",
    "outpatient_care_facility": "clinic",
    "primary_care_or_general_clinic": "clinic",
    "family_practice": "clinic",
    "doctors_office": "clinic",
    "medical_center": "clinic",
    "pediatric_clinic": "clinic",
    "maternity_center": "clinic",
    "emergency_or_urgent_care_facility": "clinic",
    "urgent_care_clinic": "clinic",
    "community_health_center": "clinic",
    "pharmacy": "pharmacy",
    # school vertical
    "school": "school",
    "private_school": "school",
    "public_school": "school",
    "elementary_school": "school",
    "middle_school": "school",
    "high_school": "school",
    "preschool": "kindergarten",
    "kindergarten": "kindergarten",
    "day_care_preschool": "kindergarten",
}
# Generic categories ("health_care", "education") are kept only when the name says what it is.
GENERIC_NAME_RULES = {
    "health_care": [
        (r"hospital|មន្ទីរពេទ្យ", "hospital"),
        (r"pharma|ឱសថ|drug ?store", "pharmacy"),
        (r"clinic|គ្លីនិក|health cent|មណ្ឌលសុខភាព|polyclinic|medical cent", "clinic"),
    ],
    "education": [
        (r"kindergarten|preschool|pre-school|nursery|មត្តេយ្យ", "kindergarten"),
        (r"primary school|high school|secondary school|international school|"
         r"\bschool\b|សាលា|វិទ្យាល័យ|អនុវិទ្យាល័យ", "school"),
    ],
}
# Names that mark an Overture place as out of scope (dental, cosmetic, spa, tutoring...).
# Case-insensitive. Keeps the two verticals close to "primary care" and
# "general schooling".
EXCLUDE_NAME_PATTERN = (
    r"dental|dentist|ធ្មេញ|cosmetic|beauty|aesthetic|laser|spa\b|massage|veterinar|pet |"
    r"tutor|abacus|ucmas|driving|language center|english center|computer"
)

# OSM land-use polygons (via Overture base theme) -> facility type.
LANDUSE_TYPE_MAP = {
    "school": "school",
    "kindergarten": "kindergarten",
    "hospital": "hospital",
    "clinic": "clinic",
}
# OSM tags (from an Overpass export, optional) -> facility type.
OSM_AMENITY_MAP = {
    "hospital": "hospital",
    "clinic": "clinic",
    "doctors": "clinic",
    "pharmacy": "pharmacy",
    "school": "school",
    "kindergarten": "kindergarten",
}
VERTICAL = {
    "hospital": "clinic",
    "clinic": "clinic",
    "pharmacy": "clinic",
    "school": "school",
    "kindergarten": "school",
}

# De-duplication: same vertical, closer than this and similar name.
DEDUPE_DISTANCE_M = 50.0
DEDUPE_NAME_SIMILARITY = 0.6

# Road score: class weights for road length per km2 inside a hex.
ROAD_CLASS_WEIGHT = {
    "motorway": 1.0,
    "trunk": 1.0,
    "primary": 1.0,
    "secondary": 0.8,
    "tertiary": 0.6,
    "residential": 0.4,
    "living_street": 0.4,
    "unclassified": 0.4,
    "service": 0.2,
}
ROAD_SCORE_CAP_PERCENTILE = 95

SCORING_CONFIG = Path(__file__).resolve().parent / "scoring_config.json"
