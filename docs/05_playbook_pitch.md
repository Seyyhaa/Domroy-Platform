# 05_playbook_pitch.md: Playbook, slides, pitch, validation (child of PARENT.md)

**Owner:** Kruy Seyha (everyone writes their own section) · **Delivers by:** Playbook mostly done 24 Dec, slides 25 Dec 17:00

## Goal
Meet submission requirements and score well: digital Playbook, pitching slides, 3-minute pitch, plus real evidence for the problem and the business.

## Playbook outline (organizer's required format)
| Section | Content | Writer |
|---|---|---|
| Introduction | Team, project | Kruy Seyha |
| 1. Problem identification | Problem, root causes, users, evidence | Kruy Seyha |
| 2. Solution development | Brainstorm, existing solutions and gaps, UVP, features, prototype and flow | Kruy Seyha + Sophat Panhaseth |
| 3. Business model | Customers, TAM/SAM/SOM, competitors, revenue, costs, canvas | Kruy Seyha |
| 4. Open data and processing | Sources, quality, ETL, privacy | Lean Sokkong |
| 5. MVP and vibe coding | Stack, tools, AI assistants, prompts, testing, Git, deploy | Eang Lang |
| 6. Pitching | Structure and demo approach | Kruy Seyha |
| 7. Challenges and lessons | Real problems and fixes | everyone |
| 8. Conclusion | Achievements and future | Kruy Seyha |

Keep a running log (decisions, problems, screenshots) so the Playbook is not written on the last night.

## Facts we can already use (real open data, 20 Dec build)
- 2.56 million people in Phnom Penh (WorldPop 2025 estimate), 804 hexes, 96 Sangkats.
- **377,792 people (14.8%) live more than 1 km from a clinic, hospital, doctor or health centre, and 34,660 children (5.4%) more than 1 km from a school.** The data has 765 health places and 1,121 schools and kindergartens in the city, without pharmacies.
- Five new clinics in the right places would reach 56,432 of these people, and five new schools 8,122 of the children (`docs/04_scoring_ai.md`).
- Praek Pnov has one health place per 19,901 people. Chamkar Mon has one per 1,316 (`docs/data_quality.md`).
- 3,039 coffee shops and 3,730 restaurants (for the small-business story).
- Say out loud: distances are straight lines; population is an estimate; the data can miss places, and with only OpenStreetMap and official lists 29.2% of people would be beyond 1 km; there is no open rating or foot-traffic data.
- Verify every figure against the files before it goes on a slide as final.

## Positioning (from the refined scope)
> Domroy transforms Phnom Penh's open geospatial data into explainable location intelligence, helping decision-makers identify potential infrastructure gaps, entrepreneurs compare business locations, and people discover properties available for rent or sale.

Order in the pitch: **Infrastructure Intelligence is the core**, Business Location Intelligence the second use case, the Property Marketplace a connected discovery feature.

Core principles to say or show:
1. Evidence before explanation: every score and sentence traces to data.
2. Separate engines, connected experience.
3. Transparent limits: estimates, missing data and demo listings are labelled.
4. Deterministic scoring: AI explains, it does not calculate.
5. Trustworthy marketplace: status shown, demo labelled, nothing called verified.
6. **No pay-to-rank:** payments never change a gap or suitability score.

Wording: "potential service-gap indicator" (not "unmet need"), "relative suitability" (not "chance of success"), "within 1 km" (not "walking distance").

## Evidence to collect (to replace mock stats)
- 3 short conversations: a clinic or school owner, a broker, an NGO staff member. Record the date, role and one quote each (with permission). If time allows, add one small business owner (for example a cafe owner).
- 3–5 sourced numbers (population, access, facility counts) with links. Anything illustrative must be labelled.
- A competitor table: existing tools (real-estate listing sites, generic maps) and what they lack. Do not name or attack other teams.
- Market sizing as a simple, honest estimate: number of clinics, schools and NGOs in Phnom Penh from OSM/ODC (SAM), and a realistic first-year share (SOM).

## Business canvas (one page)
See PARENT.md and v3 plan. Free explorer, pay-per-report, Pro subscription, featured listings (later), NGO contracts. Show the break-even sentence: `price × customers > monthly cost`.

## 3-minute demo narrative (from the refined scope)
| Time | Beat |
|---|---|
| 0:00–0:40 | **Problem:** public and private decision-makers lack clear location evidence; property seekers lack an easy way to find places in the right area. One real story or number. |
| 0:40–1:25 | **Infrastructure Intelligence:** Phnom Penh map, healthcare or education gap layer, Top-5. Open one result and explain its population and facility evidence. |
| 1:25–2:05 | **Business Location Intelligence:** pick Coffee shop, compare two or three areas, explain the residents nearby and the competitor count. *If not built by 23 Dec, give these 40 s to the infrastructure demo and say "the same engine answers 'where should I open a cafe?'" in one line.* |
| 2:05–2:40 | **Property Marketplace:** select an area, show matching rent or sale listings in their own panel, open one (location, price, details, contact). Say "demo data" out loud. |
| 2:40–3:00 | **Vision:** open data + explainable intelligence + property discovery, with scores never bought by listings. Business model and ask in one sentence. |

Rules: one demo path, no jargon, say "demo data" out loud, have a backup video. Open data and AI method (four sources, one score without weights, AI explains only) goes on a slide and into Q&A, since the narrative has no separate beat for it.

## Slide list (6–8 slides)
1. Title and one-liner · 2. Problem with evidence · 3. Solution: three engines, one map · 4. Demo (screens) · 5. Open data, how the score works, how AI explains · 6. Business model and market (no pay-to-rank) · 7. Roadmap (after-hackathon list) and impact · 8. Team and thank you

## Likely judge questions (prepare answers)
- Where does your data come from and how fresh is it?
- Why is this site number one? (it reaches the most people who are not within 1 km of a clinic today: 14,104)
- Why does the centre not rank top when it has the most people? (almost everyone there is already within 1 km of one)
- Do you know which cafes are popular? (no: no open rating or foot-traffic data exists)
- What does the AI actually do? (explains the score from a structured evidence object; the score is a deterministic formula; a template is used if the model fails)
- Why this score? (it counts who is left out; the earlier weighted formula put the well-served centre on top; an exact search finds the same five sites)
- Does a high score mean I can rent there? (no: scores and listings are separate; listings show only what is posted in Domroy)
- Can landlords pay to rank higher? (not in the scores, ever; featured listings later, visibly labelled)
- How do you make money, and why will landlords and operators pay?
- Are the listings real? (answer honestly: demo data now, real ones after launch)
- How is this different from a normal property site or map?
- What are the data's limits and how do you handle errors?
- What happens when the free data is wrong?

## Acceptance tests
- [ ] Playbook has all 8 sections in the required order
- [ ] 3 interview quotes recorded with dates
- [ ] Every statistic has a source or an "illustrative" label
- [ ] Pitch and slides never call a listing verified, never say "traffic" or "footfall", and say scores are not affected by payments
- [ ] Pitch rehearsed out loud at 2:45 or less, twice
- [ ] Backup demo video recorded (45 seconds)
- [ ] Slides submitted before 25 Dec 17:00
- [ ] AI invoice printed, signed, and submitted

## Agent prompt template
> Draft Playbook section `<n>` from the facts in `PARENT.md` and the child file `<file>`. Use only facts in those files and mark any gap as TODO. Keep it plain, under 400 words.
