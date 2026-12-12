#!/bin/zsh
# Serve My Museo to the internet from this Mac, free:
# a production server on port 3300 plus a tunnel that gives it HTTPS.
#   1. MUSEO_DIST_DIR=.next-public npm run build     (after code changes)
#   2. scripts/serve-public.sh   — or let launchd run it at login
#      (~/Library/LaunchAgents/com.mymuseo.serve.plist)
# With a fixed ngrok domain in .public-domain (one line) the site is always at
# https://<that domain>. Without it, a Cloudflare quick tunnel prints a
# temporary https://….trycloudflare.com address instead.
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "${0:A:h}/.."
# Port 3300 belongs to this script alone: clear a server a previous run left behind.
lsof -ti tcp:3300 -sTCP:LISTEN | xargs kill 2>/dev/null; sleep 1
owner=$(sqlite3 .data/museo.sqlite "SELECT email FROM users ORDER BY rowid LIMIT 1;")
MUSEO_DIST_DIR=.next-public MUSEO_PAID_AI_EMAILS="$owner" PORT=3300 caffeinate -i npm start &
trap 'trap - EXIT INT TERM; lsof -ti tcp:3300 -sTCP:LISTEN | xargs kill 2>/dev/null; kill 0 2>/dev/null' EXIT INT TERM
sleep 4
domain=${MUSEO_PUBLIC_DOMAIN:-$(cat .public-domain 2>/dev/null)}
if [[ -n $domain ]]; then
  echo "My Museo: https://$domain"
  ngrok http --url="$domain" 3300 --log=stdout --log-level=warn
else
  cloudflared tunnel --url http://localhost:3300
fi
