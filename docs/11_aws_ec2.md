# 11_aws_ec2.md: Put Domroy on AWS EC2 (child of PARENT.md)

One command puts everything on one server: the website, the API, the database and nginx with HTTPS. It uses the same Docker setup as `10_docker.md`.

| Part | Runs as | Who can reach it |
|---|---|---|
| nginx: HTTPS, and the way in | `nginx` | everyone, ports 80 and 443 |
| Website (Next.js) | `web` | only nginx |
| API (Express) | `api` | only nginx and the website |
| Database (MongoDB 8.0) | `db` | only the API |

## 1. Create the server, once
In the AWS console, choose the region **Singapore** at the top right. Then **EC2 > Launch instance**:

| Setting | Choose |
|---|---|
| Image | Ubuntu Server 24.04 LTS |
| Instance type | `t3.small` (2 GB of memory) or larger |
| Key pair | Create new, type ED25519, format `.pem`. Keep the file outside this project and never share it |
| Network: SSH (22) | allow from **My IP** |
| Network: HTTPS (443) and HTTP (80) | allow from **the internet** (0.0.0.0/0) |
| Storage | **20 GB** gp3. The normal 8 GB is too small |

Then **Elastic IPs > Allocate**, and **Associate** it with the server. Without it, the address changes when the server stops.

The server, the disk and the address cost money for as long as they exist, also when nobody visits.

## 2. Deploy
Commit your work first: only committed files go online. Then open **Git Bash** in the main folder:

```bash
bash scripts/deploy-ec2.sh ~/Downloads/domroy.pem 13.250.1.2
```

Use your own key file and Elastic IP. The first time takes several minutes. At the end it shows the address of the website. HTTPS works without a domain too.

**With a domain:** first add an A record that points to the Elastic IP. Then add the domain to the command:

```bash
bash scripts/deploy-ec2.sh ~/Downloads/domroy.pem 13.250.1.2 domroy.example.com
```

**To update later**, commit and run the same command again. Accounts, listings and settings stay. The site is away for a few seconds.

## On a server that another project already uses
Our server also runs MotoKH, and its nginx has ports 80 and 443. There, visitors reach Domroy through **Cloudflare Tunnel**: the server calls Cloudflare, so no port has to be open, and MotoKH is not touched. The domain must be in Cloudflare.

1. **Disk:** the script needs 9 GB free the first time. In the AWS console: **EC2 > Volumes >** choose the volume **> Modify**. Then, on the server, use the new space: `sudo growpart /dev/nvme0n1 1 && sudo resize2fs /dev/nvme0n1p1`
2. **Tunnel:** in the Cloudflare dashboard, open **Networking > Tunnels** in the normal menu, not Zero Trust, which first asks you to activate a plan. Choose **Create Tunnel**, with the name `domroy`. Cloudflare then shows an install command. Don't run it. Only copy the token in it: the long text that starts with `eyJ`.
3. Open the tunnel, then **Routes > Add route > Published application**: your domain, with the service URL `http://nginx:80`. This makes the DNS record by itself, so don't add an A record.
4. **Token:** in Git Bash, run this with your own key and address, paste the token and press Enter. You won't see it while you paste. Never put it in a chat or in Git.
   ```bash
   ssh -t -i ~/Downloads/domroy.pem ubuntu@13.250.1.2 'mkdir -p domroy; read -rsp "Token: " t; (umask 077; echo "TUNNEL_TOKEN=$t" >> domroy/.env)'
   ```
5. Deploy as in step 2, with the domain. The script sees the token and uses the tunnel (`compose.tunnel.yaml`).

Domroy then has a memory limit, and the script only ever removes Domroy's own old images. On a shared server, never run `docker system prune` or `docker compose down -v`.

## 3. Demo listings, once
Connect to the server. All commands from here on run there:

```bash
ssh -i ~/Downloads/domroy.pem ubuntu@13.250.1.2
cd ~/domroy/code
sudo docker compose exec api node dist/scripts/seed-demo.js
```

## 4. Thida's AI and Telegram, optional
The settings are in `~/domroy/.env` on the server. The first deploy makes the file, with its own secret for sign-in.

```bash
nano ~/domroy/.env             # add a line, for example LLM_API_KEY=...
cd ~/domroy/code
sudo docker compose up -d      # use the new settings
```

All settings are in `10_docker.md`. Use a Telegram bot on one server only. If Render uses it too, both get only part of the messages.

## 5. Everyday commands
Run them in `~/domroy/code`, with `sudo` in front.

| What | Command |
|---|---|
| Is everything healthy? | `sudo docker compose ps` |
| What does the API say? | `sudo docker compose logs -f api` |
| Problems with HTTPS | `sudo docker compose logs nginx` |
| Save a backup | `sudo docker compose exec -T db mongodump --quiet --archive --gzip --db domroy > ~/domroy-backup.gz` |

Copy the backup to your computer. **If you terminate the server, the database is gone.** From Git Bash on your computer:

```bash
scp -i ~/Downloads/domroy.pem ubuntu@13.250.1.2:domroy-backup.gz ~/
```

## When something is wrong
| Message | Do this |
|---|---|
| Can't reach the server | Your internet address may have changed. In the security group, set SSH to **My IP** again |
| The website doesn't answer | Allow ports 80 and 443 from 0.0.0.0/0 in the security group. With a tunnel: `sudo docker compose logs tunnel`, and check that the public hostname points to `http://nginx:80` |
| The disk is too small | Make the volume larger, see step 1 under "On a server that another project already uses" |
| The browser suddenly can't open a secure connection | `sudo docker compose restart nginx`. nginx's certificate module 0.4.2 can stop using a good certificate when one renewal fails. A fix is made, but was not released yet on 24 December 2026. Without a domain, the certificate is renewed every few days, so a domain is safer for a longer time |
