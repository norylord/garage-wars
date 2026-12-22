#!/bin/sh
# npm run deploy   собирает игру и ставит её на сервер. Игроки получат новую версию сами, идущие раунды прервутся.
set -e
cd "$(dirname "$0")/.."
[ ! -f .env ] || . ./.env
host="${DEPLOY_HOST:?Укажи DEPLOY_HOST в .env, образец в .env.example}"
ssh="${DEPLOY_SSH:-ssh}"
node scripts/pack.mjs --server
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C release/app client server package.json -C ../../deploy compose.yml | $ssh "$host" '
  set -e
  mkdir -p /opt/garage-wars/new && cd /opt/garage-wars
  tar -xzf - --no-same-owner -C new && mv new/compose.yml compose.yml
  chmod -R a+rX new
  rm -rf old; [ ! -d app ] || mv app old; mv new app
  docker compose up -d --force-recreate --quiet-pull
  for i in $(seq 20); do sleep 1; if wget -qO /dev/null http://127.0.0.1:2567/ 2>/dev/null || curl -sf -o /dev/null http://127.0.0.1:2567/; then echo "Сервер обновлён"; exit 0; fi; done
  echo "Сервер не отвечает:"; docker logs --tail 20 garage-wars; exit 1'
