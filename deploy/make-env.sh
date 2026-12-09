#!/bin/sh
# То же, что make-env.ps1, для Linux и macOS. Запуск из корня проекта: sh deploy/make-env.sh [IP-адрес] [порт]
set -e
cd "$(dirname "$0")/.."
[ -f .env ] && { echo ".env уже есть — не трогаю. Удалите его, если нужен новый."; exit 1; }
HOST="$1"; PORT="${2:-8080}"
secret() { python3 -c "import secrets; print(secrets.token_urlsafe($1))"; }
HOSTS="localhost,127.0.0.1"; ORIGINS="http://localhost:$PORT,http://127.0.0.1:$PORT"
[ -n "$HOST" ] && { HOSTS="$HOSTS,$HOST"; ORIGINS="$ORIGINS,http://$HOST:$PORT"; }
sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(secret 24)|" \
    -e "s|^DJANGO_SECRET_KEY=.*|DJANGO_SECRET_KEY=$(secret 48)|" \
    -e "s|^DJANGO_ALLOWED_HOSTS=.*|DJANGO_ALLOWED_HOSTS=$HOSTS|" \
    -e "s|^DJANGO_CSRF_TRUSTED_ORIGINS=.*|DJANGO_CSRF_TRUSTED_ORIGINS=$ORIGINS|" \
    -e "s|^WEB_PORT=.*|WEB_PORT=$PORT|" .env.example > .env
echo "Готово: .env создан. Адрес сайта: http://localhost:$PORT${HOST:+ и http://$HOST:$PORT}"
