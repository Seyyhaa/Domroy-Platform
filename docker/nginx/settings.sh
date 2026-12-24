#!/bin/sh
# Runs inside the nginx container when it starts. Fills in ${...} in https.conf or tunnel.conf.
case "${BETTER_AUTH_URL:-}" in
  https://*) ;;
  *) echo "BETTER_AUTH_URL in .env must start with https://" >&2; exit 1 ;;
esac
SITE_HOST="${BETTER_AUTH_URL#https://}"
SITE_HOST="${SITE_HOST%%/*}"
# Let's Encrypt gives an IP address only a certificate for 6 days. A domain gets the normal kind.
case "$SITE_HOST" in
  *[!0-9.]*) CERT_PROFILE=classic ;;
  *) CERT_PROFILE=shortlived ;;
esac
export SITE_HOST CERT_PROFILE
mkdir -p /etc/nginx/templates
cp "/etc/nginx/entry/${NGINX_ENTRY:-https}.conf" /etc/nginx/templates/default.conf.template
