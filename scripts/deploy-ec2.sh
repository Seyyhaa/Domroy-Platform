#!/usr/bin/env bash
# Puts Domroy on an AWS EC2 server: website, API, database and nginx with HTTPS, all in Docker.
# Run it again to update. Accounts, listings and settings stay. Steps: docs/11_aws_ec2.md
#
#   bash scripts/deploy-ec2.sh <key.pem> <IP address of the server> [domain]
set -euo pipefail

stop() { printf '\n%s\n' "$*" >&2; exit 1; }
step() { printf '\n=== %s\n' "$*"; }

[ $# -ge 2 ] || stop "Use: bash scripts/deploy-ec2.sh <key.pem> <IP address of the server> [domain]"
key=$1 ip=$2 domain=${3:-}

[ -f "$key" ] || stop "There is no key file at: $key"
[[ $ip =~ ^[0-9]+(\.[0-9]+){3}$ ]] || stop "Not an IP address: $ip. Copy the Elastic IP from the AWS console."
[[ -z $domain || $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || stop "Write the domain like this: domroy.example.com"
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Only committed files go online, so what runs is always a version that is in Git.
git diff --quiet HEAD || stop "Some changes are not committed yet. Commit them first, then run this again:
$(git diff --name-only HEAD)"

ssh_ec2() {
  ssh -i "$key" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=30 "ubuntu@$ip" "$@"
}

step "Sending $(git log -1 --format='%h "%s"') to $ip"
git -c core.autocrlf=false archive --format=tar.gz HEAD |
  ssh_ec2 'set -e; mkdir -p domroy; cd domroy; rm -rf code; mkdir code; tar -xz -C code' ||
  stop "Can't reach the server. Check that it runs, that the security group allows SSH (port 22) from your address, and that the key belongs to this server."

ssh_ec2 "bash domroy/code/scripts/ec2-server.sh '$ip' '$domain'" ||
  stop "The server stopped with the message above."

# From here and not on the server, because this also tests the security group.
url=$(ssh_ec2 "sed -n 's/^BETTER_AUTH_URL=//p' domroy/.env")
step "Waiting for $url. The first certificate can take a minute"
for _ in {1..30}; do
  # Windows can't check if a new certificate was withdrawn, and would refuse it.
  if curl -fsS --ssl-no-revoke --max-time 10 -o /dev/null "$url/api/health" 2>/dev/null &&
    curl -fsS --ssl-no-revoke --max-time 10 -o /dev/null "$url/" 2>/dev/null; then
    step "Domroy is online: $url"
    exit 0
  fi
  sleep 5
done

ssh_ec2 "cd domroy/code && sudo docker compose ps && sudo docker compose logs --tail 10" || true
stop "Domroy runs on the server, but $url doesn't answer. See \"When something is wrong\" in docs/11_aws_ec2.md."
