#!/bin/sh
# Starts NGINX. The one setting, GAME_API_URL, is put into the template with envsubst, and the result goes to /tmp
# because the root file system is read-only in the pod. Only that one variable is replaced, so NGINX's own variables
# ($request_id and the others) stay as they are.
set -eu
: "${GAME_API_URL:?GAME_API_URL must be set (for example http://game-api.gf-backend.svc.cluster.local:8080)}"
envsubst '${GAME_API_URL}' < /etc/harbour/nginx.conf.template > /tmp/nginx.conf
exec nginx -c /tmp/nginx.conf -g 'daemon off;'
