# Domroy

**Domroy** (Team Domner) is an open-data, AI-assisted site-selection map for Phnom Penh. It shows where clinics and schools are most needed, and connects operators with available spaces in those areas.

Built for the Open Data x AI Venture Hackathon 1.0. The full plan is in [`docs/PARENT.md`](docs/PARENT.md), which is the source of truth.

## Folder map

| Folder | What lives there | Spec |
|---|---|---|
| `docs/` | The plan: `PARENT.md` plus one child file per workstream | |
| `data/raw/` | Downloaded source datasets. **Ignored by Git**, never edited | `docs/01_data.md` |
| `data/clean/` | Cleaned output files (`hexes.json` and others). Committed | `docs/01_data.md` |
| `backend/` | Express + TypeScript REST API | `docs/02_backend.md` |
| `frontend/` | The website: map, Top 5, marketplace | `docs/03_frontend.md` |

Scoring is in `docs/04_scoring_ai.md`, and the Playbook and pitch are in `docs/05_playbook_pitch.md`.

## Quick start

Run `npm run dev` in the main folder to start both the API and the website. The first run also installs the packages. `npm run verify` runs every check.

Or use two terminals. The map and scores need no database. Accounts and listings do, see [`backend/README.md`](backend/README.md).

```bash
cd backend
npm install
npm run dev        # http://localhost:3000/api/health
```

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

To put it online, follow [`docs/07_deploy.md`](docs/07_deploy.md). To run everything with Docker, also the database, follow [`docs/10_docker.md`](docs/10_docker.md). For our own server on AWS, follow [`docs/11_aws_ec2.md`](docs/11_aws_ec2.md).

## Branch rules

1. **`main` is always deployable.** Nobody pushes straight to `main`.
2. **Work on short feature branches**, one task each, named like `data/hex-grid`, `backend/listings-api`, `frontend/top5-panel`. Merge within a day or two.
3. **Open a pull request before merging.** Someone else on the team looks at it first.
4. **Run `npm run check` first** inside `backend/` or `frontend/`. GitHub runs the same checks on every pull request. Only open or merge a PR when it is green.
5. If you change a shared contract (PARENT.md section 5), update `docs/PARENT.md` in the same PR and tell the team.

## Never commit

- API keys, tokens, passwords
- Database connection strings (for example `MONGODB_URI`)
- Your real `.env` file. Put new variable **names** in `.env.example` with fake values instead
- Raw datasets (`data/raw/`). They are large and some licences forbid sharing them

If you commit a secret by accident, tell the team straight away and change (rotate) the secret. Deleting the file afterwards is not enough, because it stays in Git history.

## Beginner Git guide

First time only:

```bash
git clone https://github.com/Seyyhaa/Domroy-Platform.git
cd Domroy-Platform
```

Every new task:

```bash
git checkout main
git pull                          # get the latest main
git checkout -b backend/listings-api   # make your own branch

# ...edit files...

cd backend && npm run check && cd ..   # must be green
git status                        # see what changed
git add <files>                   # stage the files you mean to commit
git commit -m "Add GET /api/listings"
git push -u origin backend/listings-api
```

Then open GitHub, click **Compare & pull request**, describe what you did, and ask a teammate to review. After it is merged, go back to `main` and `git pull`.

Useful habits:

- `git status` and `git diff` before every commit, so you know exactly what you are saving.
- Small commits with clear messages ("Add analyze endpoint", not "update").
- If `main` moved while you worked: `git checkout main && git pull && git checkout <your-branch> && git merge main`, fix any conflicts, run `npm run check`, then push.
- Stuck or confused? Ask before using `--force` or deleting anything.

## Working with AI agents

Give the agent the relevant child file from `docs/`, ask for one small change at a time, make it write tests first, and review the diff before you commit. Never let it invent packages, data or numbers. See PARENT.md section 7.
