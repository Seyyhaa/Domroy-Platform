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

## Two audiences in the pitch (proposed)
Lead with clinics and schools (problem, impact, open data). Mention the Business finder in one line as the second market ("the same engine answers 'should I open a cafe here?'"). Confirm this order with the team lead.

## Evidence to collect (to replace mock stats)
- 3 short conversations: a clinic or school owner, a broker, an NGO staff member. Record the date, role and one quote each (with permission). If time allows, add one small business owner (for example a cafe owner).
- 3–5 sourced numbers (population, access, facility counts) with links. Anything illustrative must be labelled.
- A competitor table: existing tools (real-estate listing sites, generic maps) and what they lack. Do not name or attack other teams.
- Market sizing as a simple, honest estimate: number of clinics, schools and NGOs in Phnom Penh from OSM/ODC (SAM), and a realistic first-year share (SOM).

## Business canvas (one page)
See PARENT.md and v3 plan. Free explorer, pay-per-report, Pro subscription, featured listings (later), NGO contracts. Show the break-even sentence: `price × customers > monthly cost`.

## 3-minute pitch skeleton (about 2:45)
| Time | Beat |
|---|---|
| 0:00 | **Hook:** one real story or number about choosing a site badly |
| 0:20 | **Problem:** scattered data, guesswork, cost of a wrong site |
| 0:45 | **Solution:** Explore, Analyze, Recommend, Listings in one line each |
| 1:05 | **Live demo (about 80 seconds):** an underserved Khan, gap map, Top-5 with reasons, a zone's listings (optional 10 s: Business finder for cafes) |
| 2:25 | **Open data and AI:** four sources, explainable scoring, AI explains but does not decide, honest limits |
| 2:35 | **Business and scale:** who pays, two sides, Phnom Penh then provinces |
| 2:45 | **Close:** one-sentence ask or vision |

Rules: one story, one demo path, no jargon, say "demo data" out loud, have a backup video.

## Slide list (6–8 slides)
1. Title and one-liner · 2. Problem with evidence · 3. Solution and flow · 4. Demo (screens) · 5. Open data and how scoring works · 6. Business model and market · 7. Roadmap and impact · 8. Team and thank you

## Likely judge questions (prepare answers)
- Where does your data come from and how fresh is it?
- Why is this site number one? (show factor breakdown)
- Why does the centre not rank top when it has the most people? (supply per person: it already has the most facilities)
- Do you know which cafes are popular? (no: no open rating or foot-traffic data exists; we use open proxies and say so)
- What does the AI actually do? (explains the score in plain language; the score is a transparent formula)
- How do you make money, and why will landlords and operators pay?
- Are the listings real? (answer honestly: demo data now, real ones after launch)
- How is this different from a normal property site or map?
- What are the data's limits and how do you handle errors?
- What happens when the free data is wrong?

## Acceptance tests
- [ ] Playbook has all 8 sections in the required order
- [ ] 3 interview quotes recorded with dates
- [ ] Every statistic has a source or an "illustrative" label
- [ ] Pitch rehearsed out loud at 2:45 or less, twice
- [ ] Backup demo video recorded (45 seconds)
- [ ] Slides submitted before 25 Dec 17:00
- [ ] AI invoice printed, signed, and submitted

## Agent prompt template
> Draft Playbook section `<n>` from the facts in `PARENT.md` and the child file `<file>`. Use only facts in those files and mark any gap as TODO. Keep it plain, under 400 words.
