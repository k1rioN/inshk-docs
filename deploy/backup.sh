#!/bin/sh
# Резервное копирование PostgreSQL для сервиса backup из docker-compose.yml.
# Формат custom (-Fc): сжатый, восстанавливается через pg_restore (см. DEPLOY.md).
set -eu

interval=$(( ${BACKUP_INTERVAL_HOURS:-24} * 3600 ))
keep=${BACKUP_KEEP_DAYS:-14}

while true; do
  name="/backups/${PGDATABASE}-$(date +%Y-%m-%d_%H%M).dump"
  if pg_dump -Fc -f "$name.part"; then
    mv "$name.part" "$name"
    echo "backup: $name ($(du -h "$name" | cut -f1))"
  else
    rm -f "$name.part"
    echo "backup: ОШИБКА pg_dump, следующая попытка через час" >&2
    sleep 3600
    continue
  fi
  find /backups -name '*.dump' -mtime +"$keep" -print -delete | sed 's/^/backup: удалена старая копия /'
  sleep "$interval"
done
