# Signals for small-business locations

The business scores are in `data/domroy-data/final/business_areas.json`: one record per hex, for coffee shops, restaurants and pharmacies, at 500 m, 1 km and 2 km. The places are in `businesses.csv` beside it.

| Field | Meaning |
|---|---|
| `people_within` | residents within the radius |
| `competitors` | places of the same type in the open data. The real number can be higher |
| `residents_per_shop` | people_within / (competitors + 1). The +1 is the user's own shop |
| `room_score` | share of hexes, 0 to 100, that this hex beats on residents_per_shop |
| `demand_score` | the same for people_within |
| `room_steady` | true when counting less certain records moves room_score by 10 points or less |
| `nearest` | the eight nearest places |

- There are no weights. Always show the competitor count next to the score.
- The city has 3,039 coffee shops (including cafes, tea and bubble-tea shops) and 3,730 restaurants in the data.
- Scores are empty where fewer than 1,000 people live within the radius.
- **Pharmacies have no room_score**, because too many are missing from the open data.
- The scores do not know rent, visitors, office workers, traffic, ratings or sales. They are not a chance of success.
- AI may explain a score in plain words. It never calculates one.
- **22 more business types are scored with the same formula** since 24 December. Which types, and why others only show counts, is in `data/places/README.md`.
