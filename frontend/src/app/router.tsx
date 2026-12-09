import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'

import { NAV_ITEMS, PLANNER, ROLES } from '@/app/nav'
import { RequireAuth } from '@/app/auth'
import { RoleGate } from '@/app/role-gate'
import { AppShell } from '@/app/shell/app-shell'
import { LoginPage } from '@/features/auth/login-page'
import { ModulePage } from '@/features/modules/module-page'
import { NotFoundPage } from '@/features/modules/not-found-page'
import { OverviewPage } from '@/features/overview/overview-page'
import { CatalogIndexPage, CatalogItemPage, CatalogListPage } from '@/features/catalog/catalog-pages'
import { GridPage } from '@/features/grid/grid-page'
import { PublicRequestDonePage, PublicRequestPage } from '@/features/public/public-request-pages'
import { RequestCreatePage } from '@/features/requests/request-create-page'
import { RequestPage } from '@/features/requests/request-page'
import { RequestsPage } from '@/features/requests/requests-page'
import { SchedulePage } from '@/features/schedule/schedule-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { AuditPage } from '@/features/admin/audit-page'
import { UsersPage } from '@/features/admin/users-page'
import { DocumentsPage } from '@/features/registry/documents-page'
import { IdentifiersPage } from '@/features/registry/identifiers-page'
import { ImportPage } from '@/features/registry/import-page'
import { ParticipantPage } from '@/features/registry/participant-page'
import { ParticipantsPage } from '@/features/registry/participants-page'
import { ResultsPage } from '@/features/registry/results-page'
import { Skeleton } from '@/components/ui/skeleton'

// Дипломы тянут ядро с фоновыми картинками (~100 КБ) и SheetJS — грузим отдельно.
const CertsPage = lazy(() => import('@/features/certs/certs-page').then((m) => ({ default: m.CertsPage })))

const planner = (element: ReactNode) => <RoleGate roles={PLANNER}>{element}</RoleGate>

/** Разделы планировщика: логика на бэкенде (planner), здесь — экраны поверх /api/v1/planner/. */
const PLANNER_ROUTES: RouteObject[] = [
  { path: 'requests', element: planner(<RequestsPage />) },
  { path: 'requests/new', element: planner(<RequestCreatePage />) },
  { path: 'requests/:id', element: planner(<RequestPage />) },
  { path: 'grid', element: planner(<GridPage />) },
  { path: 'schedule', element: <RoleGate roles={ROLES.schedule}>{<SchedulePage />}</RoleGate> },
  {
    path: 'certs',
    element: planner(
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <CertsPage />
      </Suspense>,
    ),
  },
  { path: 'catalog', element: planner(<CatalogIndexPage />) },
  { path: 'catalog/:kind', element: planner(<CatalogListPage />) },
  { path: 'catalog/:kind/:id', element: planner(<CatalogItemPage />) },
  { path: 'settings', element: planner(<SettingsPage />) },
]

/** Реестр участников, идентификаторы, документы и администрирование — /api/v1/registry/, /users/, /audit/. */
const REGISTRY_ROUTES: RouteObject[] = [
  { path: 'participants', element: <RoleGate roles={ROLES.participants}>{<ParticipantsPage />}</RoleGate> },
  { path: 'participants/import', element: planner(<ImportPage />) },
  { path: 'participants/import/:id', element: planner(<ImportPage />) },
  { path: 'participants/:id', element: <RoleGate roles={ROLES.participants}>{<ParticipantPage />}</RoleGate> },
  { path: 'identifiers', element: <RoleGate roles={ROLES.identifiers}>{<IdentifiersPage />}</RoleGate> },
  { path: 'results', element: <ResultsPage /> },
  { path: 'certs/registry', element: planner(<DocumentsPage />) },
  { path: 'audit', element: <RoleGate roles={ROLES.audit}>{<AuditPage />}</RoleGate> },
  { path: 'users', element: <RoleGate roles={['admin']}>{<UsersPage />}</RoleGate> },
]

const ready = new Set([...PLANNER_ROUTES, ...REGISTRY_ROUTES].map((r) => `/${r.path!.split('/')[0]}`))

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  // Форма для школ — без входа.
  { path: '/request', element: <PublicRequestPage /> },
  { path: '/request/done/:id', element: <PublicRequestDonePage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <OverviewPage /> },
      ...PLANNER_ROUTES,
      ...REGISTRY_ROUTES,
      // Разделы без своей фичи — общая заглушка «скоро».
      ...NAV_ITEMS.filter((i) => i.to !== '/' && !ready.has(i.to)).map((i) => ({
        path: `${i.to.slice(1)}/*`,
        element: (
          <RoleGate roles={i.roles}>
            <ModulePage />
          </RoleGate>
        ),
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
