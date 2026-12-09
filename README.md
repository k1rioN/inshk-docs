# Инженерная школа — веб-платформа

Проект по дисциплине «Проектная деятельность», Московский Политех.

**Запустить готовый стенд (Docker, роли, демо-данные) — [ЗАПУСК.md](ЗАПУСК.md).** Документы (руководство пользователя, КТЗ, протокол тестирования, концепция, устав) — [docs/](docs/README.md).
Мероприятия, участники и их идентификаторы, расписание мастер-классов, документы (грамоты, сертификаты, дипломы).

| Папка | Что внутри |
|---|---|
| `backend/` | Django 5.2 + DRF + PostgreSQL. Основа — планировщик мастер-классов (`planner/`), новый REST API — `api/` |
| `frontend/` | React 19 + TypeScript + Vite, shadcn/ui (Radix) + Tailwind v4, Motion, RTK Query, Rune Icons |
| `docker-compose.yml` | Полный стенд: PostgreSQL, backend (gunicorn), web (nginx + собранный фронт), резервные копии |

## Быстрый старт для разработки (без Docker)

Нужны Python 3.12+, Node 24, pnpm 10.

```bash
# backend — режим SQLite, чтобы не поднимать PostgreSQL ради вёрстки
cd backend
python -m venv .venv && .venv/Scripts/activate   # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
export DJANGO_DB=sqlite                           # PowerShell: $env:DJANGO_DB="sqlite"
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8000

# frontend — в другом терминале
cd frontend
pnpm install
pnpm dev        # http://127.0.0.1:5173, /api проксируется на :8000
```

Суперпользователь видит все разделы. Пользователь с ролью: `python manage.py add_user <логин> --role operator`
(роли: `admin`, `operator`, `pdn_officer`, `viewer`). Демо-данные: `python manage.py demo_registry`.

## Полный стенд в Docker

```bash
cp .env.example .env   # заполнить POSTGRES_PASSWORD и DJANGO_SECRET_KEY
docker compose up --build
# http://localhost:8080
```

Сервер, HTTPS, резервные копии и восстановление — в [DEPLOY.md](DEPLOY.md).

## Контракт API

Backend генерирует OpenAPI-схему, фронт строит из неё типизированные хуки RTK Query.

```bash
cd backend && python manage.py spectacular --format openapi-json --file ../frontend/openapi.json
cd frontend && pnpm api:gen      # -> src/api/generated.ts
```

CI проверяет, что `frontend/openapi.json` совпадает с кодом backend.

## Проверки

| Команда | Что делает |
|---|---|
| `python manage.py test` (backend) | тесты планировщика и API |
| `pnpm build` (frontend) | проверка типов + сборка |
| `pnpm lint` | oxlint |
| `pnpm unslop` | детектор [unslop-anything](https://github.com/erkamyaman/unslop-anything): падает на заметных UI-проблемах |

## Как устроен фронтенд

- `src/app` — провайдеры, роутер, проверка входа (`RequireAuth`), роли (`RoleGate`), оболочка и навигация (`nav.ts`).
- `src/components/ui` — компоненты shadcn (правим под наш стиль, это наш код).
- `src/components/patterns` — общие паттерны: `PageHeader`, `EmptyState`, `ErrorState`, `StatusBadge`.
- `src/features/<раздел>` — экраны разделов. Пока у раздела нет API, роутер показывает заглушку `ModulePage`.
- `src/lib/motion.ts` — motion-токены; `src/lib/icons.tsx` — единственная точка импорта иконок.
- Токены цвета и motion — `src/index.css` (`:root`).

Принципы UI и motion подробно — в документе «Фронтенд — UI-архитектура и motion» в папке проекта.
