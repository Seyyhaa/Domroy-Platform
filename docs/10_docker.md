# 10_docker.md: Run Domroy with Docker (child of PARENT.md)

**The plan in `07_deploy.md` (Render, Vercel and Atlas) does not need Docker.** Use this guide when:
- we get our own server. For AWS EC2, one command does it all: `11_aws_ec2.md`,
- Render or Vercel doesn't work and we need a plan B, or
- someone wants everything on one computer, also accounts and listings.

| Part | Where |
|---|---|
| Website | `docker/web.Dockerfile` |
| API | `docker/api.Dockerfile` |
| Database | MongoDB 8.0, a ready-made image |
| nginx, only on a server | `docker/nginx/` |
| Cloudflare Tunnel, only on a shared server | `compose.tunnel.yaml` |
| All of it together | `compose.yaml` |

## On one computer
You need Docker with Compose. Stop `npm run dev` first, because both use port 5173. Then, in the main folder:

```bash
# 1. Once: make the secret for sign-in. Git ignores .env
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" >> .env

# 2. Build and start. The first time takes a few minutes
docker compose up -d --build

# 3. Once: add the demo listings
docker compose exec api node dist/scripts/seed-demo.js
```

Open http://localhost:5173. Only this computer can open it.

## On a server with a domain
1. Point the domain to the address of the server, and open ports 80 and 443.
2. Install Docker, then `git clone` this repository.
3. Make the secret as in step 1 above, and add two lines to `.env`:
   ```
   BETTER_AUTH_URL=https://domroy.example.com
   COMPOSE_PROFILES=https
   ```
4. Do steps 2 and 3 above. nginx gets the certificate by itself and renews it. Without a domain, write the IP address after `https://` instead.

Running takes about 450 MB of memory. Building needs more, so choose a server with 2 GB of memory or more (an estimate). The images and build files take about 6 GB of disk. `docker builder prune` frees about 2 GB of it.

## On a host that builds from a Dockerfile
For example Render with Docker, Railway, Fly.io or Google Cloud Run. Make two services from this repository, and use Atlas for the database (`07_deploy.md`, step 1).

| | API | Website |
|---|---|---|
| Dockerfile | `docker/api.Dockerfile` | `docker/web.Dockerfile` |
| Build folder (context) | the main folder | the main folder |
| Port | `PORT`, or 3000 | `PORT`, or 5173 |
| Health check | `/api/health` | `/` |
| Settings | `MONGODB_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | build argument `API_ORIGIN`: the address of the API, without `/api` |

## Settings in `.env`
| Name | When | Use |
|---|---|---|
| `BETTER_AUTH_SECRET` | always | Signs the sign-in cookies. After a change, everyone has to sign in again |
| `EMAIL_USER`, `EMAIL_PASSWORD` | optional | Password resets and email checks: `13_email.md` |
| `BETTER_AUTH_URL` | on a server | Public address of the website |
| `COMPOSE_PROFILES` | on a server | `https` turns on nginx, with HTTPS |
| `MONGODB_URI` | optional | Use Atlas instead of the database in Docker. It doesn't move the data |
| `LLM_API_KEY` and the other `LLM_` settings | optional | Thida's AI, see `09_thida_ai.md` |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | optional | "Continue with Google", see `11_google_login.md` |
| `TELEGRAM_BOT_TOKEN` | optional | Alerts, see `08_telegram_alerts.md` |
| `NEXT_PUBLIC_CARTO_KEY` | optional | Another background map |

After a change, run `docker compose up -d --build` again.

## Everyday commands
| What | Command |
|---|---|
| Is everything healthy? | `docker compose ps` |
| Read what the API says | `docker compose logs -f api` |
| Update to the newest code | `git pull && docker compose up -d --build` |
| Make someone an admin | `docker compose exec api node dist/scripts/make-admin.js name@example.com` |
| Save a backup | `docker compose exec -T db mongodump --quiet --archive --gzip --db domroy > ~/domroy-backup.gz` |
| Put the backup back | `docker compose exec -T db mongorestore --quiet --archive --gzip --drop < ~/domroy-backup.gz` |
| Stop. The data stays | `docker compose down` |
| Stop and **delete all accounts and listings** | `docker compose down -v` |

A backup holds people's accounts. Never put it in Git or in a chat.

## Safety
- Visitors can only reach the website. The API and the database have no open port. The database has no password, because only the API can reach it: never add `ports` to `db`.
- Secrets are given when the containers start. They are not in the images.
- Never use sign-in on the internet without HTTPS. Use nginx as above, or a host that adds HTTPS.
- When the database is down, the map and the scores keep working.

## Tested on 24 December 2026
With Docker 29 and Compose 5 on Ubuntu 22.04: building, starting, every page, sign-up, listings with photos, restart, a stopped database, backup and restore, and HTTPS with a test certificate (then still with Caddy, now nginx: `11_aws_ec2.md`). **Not tested yet:** a real domain, and the hosts in the table above.
