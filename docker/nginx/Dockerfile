# nginx in front of the website and the API, only on a server.
#   https.conf    nginx gets and renews its own certificate. Needs ports 80 and 443
#   tunnel.conf   Cloudflare does HTTPS and brings the visitors. Needs no port
FROM nginx:1.30
# A room with 250 people opens more connections than the 1024 that nginx allows by default.
RUN sed -i -e '1i load_module modules/ngx_http_acme_module.so;' \
  -e 's/worker_connections .*/worker_connections 8192;/' /etc/nginx/nginx.conf
COPY docker/nginx/site.conf /etc/nginx/site.conf
COPY docker/nginx/limits.conf /etc/nginx/conf.d/limits.conf
COPY docker/nginx/https.conf docker/nginx/tunnel.conf /etc/nginx/entry/
COPY --chmod=755 docker/nginx/settings.sh /docker-entrypoint.d/10-settings.envsh
VOLUME /var/lib/acme
EXPOSE 80 443
