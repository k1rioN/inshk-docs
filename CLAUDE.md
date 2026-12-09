# Правила проекта

- Язык интерфейса, комментариев и коммитов — русский.
- Backend: новый код REST — в `backend/api/` (или отдельные приложения по разделам), не в `planner/`. Каждый эндпоинт с `@extend_schema`, после изменения API — обновить `frontend/openapi.json` и `pnpm api:gen`.
- Права: проверка ролей на backend обязательна; `RoleGate`/`nav.ts` на фронте — только UX.
- Обратный поиск по идентификатору (ID → ФИО) — только роли admin / pdn_officer и только с записью в журнал.
- Frontend: иконки только через `@/lib/icons`; анимации — токены из `@/lib/motion`, только transform/opacity, ≤ 300 мс.
- Загрузка, пусто, ошибка, нет прав — четыре разных состояния. Ошибку загрузки не показывать пустым списком.
- Перед коммитом фронта: `pnpm build && pnpm lint && pnpm unslop`. Backend: `python manage.py test` (без Docker — `DJANGO_DB=sqlite`).
