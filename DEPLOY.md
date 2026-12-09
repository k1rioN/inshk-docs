# Развёртывание на сервере

Стенд — четыре контейнера из `docker-compose.yml`:

| Сервис | Что делает |
|---|---|
| `db` | PostgreSQL 16, данные в томе `pgdata` |
| `backend` | Django + gunicorn; при старте применяет миграции |
| `web` | nginx: собранный фронт и прокси `/api/` на backend — один адрес, без CORS |
| `backup` | `pg_dump` при старте и далее по расписанию в каталог `backups/` |

Для HTTPS на своём домене добавляется `docker-compose.https.yml` — Caddy сам получает и продлевает сертификат.

## Что нужно

- Linux-сервер (подойдёт ВМ вуза или VPS): 2 vCPU, 2 ГБ RAM, 20 ГБ диска.
- Docker Engine 24+ с плагином compose (`docker compose version`).
- Для HTTPS — домен, DNS-запись которого указывает на сервер, и открытые порты 80 и 443.

## Первый запуск

```bash
git clone <репозиторий> engineering-school && cd engineering-school
cp .env.example .env
```

Заполните `.env`:

| Переменная | Значение |
|---|---|
| `POSTGRES_PASSWORD` | длинный случайный пароль БД |
| `DJANGO_SECRET_KEY` | `python3 -c "import secrets; print(secrets.token_urlsafe(50))"` — без него backend не запустится |
| `DJANGO_ALLOWED_HOSTS` | адрес, по которому открывают сайт: `school.example.ru` или IP |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | тот же адрес со схемой и портом: `https://school.example.ru` |
| `DJANGO_SECURE_COOKIES` | `1`, если сайт открывают по HTTPS |

Запуск без HTTPS (внутренняя сеть, проверка):

```bash
docker compose up -d --build
docker compose ps                      # backend и db — healthy
```

Сайт — `http://<сервер>:8080` (порт меняется через `WEB_PORT`).

Запуск с HTTPS (в `.env` задан `SITE_DOMAIN`, `DJANGO_SECURE_COOKIES=1`):

```bash
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Первый администратор:

```bash
docker compose exec backend python manage.py createsuperuser
```

Остальных сотрудников администратор заводит в разделе «Пользователи и роли» или командой
`docker compose exec backend python manage.py add_user <логин> --role operator` (подробно — [ЗАПУСК.md](ЗАПУСК.md#6-учётные-записи-сотрудников-и-роли)).
Группы ролей создаются миграцией.

## Обновление

```bash
git pull
docker compose up -d --build           # миграции применятся при старте backend
```

Перед обновлением с изменением схемы БД сделайте внеплановую копию (ниже).

## Резервные копии

Сервис `backup` делает `pg_dump` сразу после запуска сервера (когда миграции уже применены) и затем каждые `BACKUP_INTERVAL_HOURS` часов (по умолчанию 24).
Копии старше `BACKUP_KEEP_DAYS` дней (по умолчанию 14) удаляются. Каталог — `BACKUP_DIR` (по умолчанию `./backups`).

Копия лежит на том же диске, что и база. Раз в неделю переносите свежий файл на другой носитель, например `rsync` на внешний сервер или в облако вуза.

Внеплановая копия:

```bash
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > backups/manual-$(date +%F).dump
```

Восстановление (сайт на это время останавливаем):

```bash
docker compose stop backend web
docker compose exec -T db sh -c 'pg_restore --clean --if-exists -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/school-2026-12-08_0300.dump
docker compose start backend web
```

Проверяйте восстановление хотя бы раз в семестр на отдельной машине: копия, которую ни разу не восстанавливали, — не копия.

## Журналы и диагностика

```bash
docker compose logs -f backend         # ошибки Django и запросы gunicorn
docker compose logs backup             # когда и какого размера были копии
docker compose exec backend python manage.py check --deploy
```

Действия пользователей (входы, загрузки таблиц, выдача ID, поиск ФИО по коду) — в разделе «Журнал действий» на сайте.

## Персональные данные

- База и копии содержат ФИО школьников: доступ к серверу и каталогу `backups/` — только у администратора.
- `.env` не попадает в git и в образы (`.dockerignore`).
- ФИО по обезличенному коду видит только роль «Уполномоченный по ПДн», каждый такой поиск пишется в журнал с причиной.
