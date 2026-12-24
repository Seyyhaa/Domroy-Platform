# Data quality

Results frozen on 23 December 2026. The full audit is in `data/domroy-data/reports/`.

## Summary

| Item | Value |
|---|---|
| People in the city | 2,558,395 (WorldPop 2025 estimate), 642,282 of them aged 5 to 17 |
| Hexes | 804 with their centre in the city, 2,544,507 people |
| Health places | 765: 502 clinics, 151 hospitals, 73 doctors, 39 health centres. 752 count for coverage |
| Education places | 1,121: 1,070 schools, 51 kindergartens. 1,079 count for coverage |
| People more than 1 km from a health place | **377,792 (14.8%)** |
| Children more than 1 km from a school | **34,660 (5.4%)** |
| Sample data | None |

## People and places per Khan

| Khan | People | Health places | Education places | People per health place |
|---|---:|---:|---:|---:|
| Pur SenChey | 341,519 | 78 | 141 | 4,378 |
| Mean Chey | 316,884 | 55 | 87 | 5,762 |
| Russey Keo | 305,736 | 58 | 69 | 5,271 |
| Saensokh | 221,486 | 92 | 148 | 2,407 |
| Praek Pnov | 218,910 | 11 | 35 | 19,901 |
| Chbar Ampov | 190,404 | 40 | 82 | 4,760 |
| Chraoy Chongvar | 186,817 | 23 | 40 | 8,122 |
| Dangkao | 181,766 | 22 | 73 | 8,262 |
| Doun Penh | 181,153 | 100 | 67 | 1,812 |
| Tuol Kouk | 170,077 | 91 | 129 | 1,869 |
| Chamkar Mon | 160,586 | 122 | 180 | 1,316 |
| Prampir Meakkakra | 83,054 | 60 | 28 | 1,384 |

Counted places only. 13 of 96 Sangkats have no health place and 7 have no education place.

## Main problems and what was done

1. **Overture mixes in other things.** Dental, beauty, eye, laboratory, pharmacy, language and hobby places were taken out by rule. The rules and removed rows are in the reports.
2. **Many Overture points share one placeholder position.** Points shared by 10 or more places stay in the list but do not count for coverage.
3. **The same place appears in several sources.** Records were merged by distance and name, and all source ids are kept.
4. **The commune layer is about 530 m off.** It was moved to match the OpenStreetMap Khans.
5. **Health centres were missing from the maps.** Official lists from Open Development Cambodia were added.

## Known limits

- **The health result depends on Overture.** With only OpenStreetMap and the official lists, 29.2% of people are beyond 1 km instead of 14.8%.
- The list holds what is published online or officially. Informal and very new places can be missing.
- Types were checked by name on 100 random places: 96 were right. No site was visited.
- Population is a model estimate. Compared with the 2019 census in 26 Sangkats, the estimate for 2025 is 17% higher at the median.
- Distances are straight lines, not travel time. Rivers and bridges matter.
- The Top 5 depends on the 1 km radius. With 500 m or 2 km, most of the sites change.
- School site 1 (Preaek Ta Sek) is unconfirmed: it is not known whether the schools near it teach full-time grades.
- The land band comes from 2011 tax values and is missing for 506 of 804 hexes.
- No open source here has ratings, visits, traffic or opening status.

The 66 shop and place types added on 24 December have their own sources, cleaning steps and limits in `data/places/README.md`.
