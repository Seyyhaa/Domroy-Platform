#!/usr/bin/env bash
# The part of deploy-ec2.sh that runs on the server. It installs Docker the first time, then builds and starts.
#   ~/domroy/code   the newest version, replaced on every deploy
#   ~/domroy/.env   settings and secrets, made once and kept
set -euo pipefail

stop() { printf '\n%s\n' "$*" >&2; exit 1; }
step() { printf '\n=== %s\n' "$*"; }

ip=$1 domain=$2
settings=~/domroy/.env
tunnel=$(sed -n 's/^TUNNEL_TOKEN=//p' "$settings" 2>/dev/null || true)
cd ~/domroy/code

command -v apt-get >/dev/null || stop "This script needs Ubuntu. Choose Ubuntu Server 24.04 when you create the server."

if [ -n "$domain" ] && [ -z "$tunnel" ] && ! grep -q "^$ip " <<<"$(getent ahostsv4 "$domain")"; then
  stop "$domain doesn't point to $ip yet. Add an A record at your domain provider and wait a few minutes. With Cloudflare, choose \"DNS only\"."
fi

# Another project on this server keeps its ports.
if [ -z "$tunnel" ] && command -v docker >/dev/null &&
  [ -n "$(sudo ss -Htln '( sport = :80 or sport = :443 )')" ] && [ -z "$(sudo docker ps -q --filter name='^domroy-nginx-1$')" ]; then
  stop "Another program on this server already uses port 80 or 443. Use Cloudflare Tunnel, see docs/11_aws_ec2.md."
fi

if ! sudo docker image inspect domroy-web >/dev/null 2>&1 && [ "$(df --output=avail -m / | tail -1)" -lt 9000 ]; then
  stop "The disk is too small. Domroy needs 9 GB free the first time. Make the disk larger, see docs/11_aws_ec2.md."
fi

if ! docker compose version >/dev/null 2>&1; then
  step "Installing Docker"
  # A new server is still installing its own updates in the first minutes.
  sudo cloud-init status --wait >/dev/null 2>&1 || true
  export DEBIAN_FRONTEND=noninteractive
  sudo apt-get -o DPkg::Lock::Timeout=300 -qq update
  sudo -E apt-get -o DPkg::Lock::Timeout=300 -qq install -y docker.io docker-buildx docker-compose-v2 >/dev/null
  sudo systemctl enable --now docker
fi

# Building the website needs more memory than small servers have.
if [ "$(awk '/^MemTotal/ {print int($2 / 1024)}' /proc/meminfo)" -lt 3500 ] && [ -z "$(swapon --show)" ]; then
  step "Adding 2 GB of swap"
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

# Writes one setting. With "keep", a value that is already there stays.
setting() {
  if ! grep -q "^$1=" "$settings"; then
    echo "$1=$2" >>"$settings"
  elif [ "${3:-}" != keep ]; then
    sed -i "s#^$1=.*#$1=$2#" "$settings"
  fi
}
touch "$settings"
chmod 600 "$settings"
setting BETTER_AUTH_SECRET "$(openssl rand -base64 32)" keep
setting COMPOSE_PROFILES https
setting COMPOSE_FILE "compose.yaml${tunnel:+:compose.tunnel.yaml}"
# Without a domain in the command, a domain from an earlier deploy stays.
host=$(sed -n 's#^BETTER_AUTH_URL=https://##p' "$settings")
if [ -n "$domain" ]; then
  host=$domain
elif [[ ! $host =~ [a-z] ]]; then
  [ -z "$tunnel" ] || stop "Cloudflare Tunnel needs a domain. Add it at the end of the command."
  host=$ip
fi
setting BETTER_AUTH_URL "https://$host"
ln -sf "$settings" .env

# One by one, so a small server doesn't run out of memory.
for service in api web nginx; do
  step "Building $service"
  sudo docker compose build "$service"
done

step "Starting"
sudo docker compose up -d --wait --wait-timeout 300 --remove-orphans --quiet-pull || {
  sudo docker compose ps
  sudo docker compose logs --tail 30
  stop "Not everything started. The reason is in the lines above."
}
# Only Domroy's own images of earlier versions. Another project on this server keeps all of its images.
sudo docker image prune -f --filter label=com.docker.compose.project=domroy >/dev/null
