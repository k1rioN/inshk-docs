import type { Role } from '@/app/roles'
import type { IconName } from '@/lib/icons'

export type NavItem = {
  to: string
  label: string
  icon: IconName
  /** Пусто — видно всем авторизованным. */
  roles?: Role[]
  /** Что здесь — для заглушек и командной палитры. */
  hint: string
  /** Раздел ещё не сделан: в меню серый с замком, страница — «скоро». */
  soon?: boolean
}

export type NavGroup = { label: string; items: NavItem[] }

export const PLANNER: Role[] = ['admin', 'operator']

/** Кто видит разделы — те же правила, что в backend/api/permissions.py. */
export const ROLES = {
  schedule: ['admin', 'operator', 'viewer'],
  participants: ['admin', 'operator', 'pdn_officer'],
  identifiers: ['admin', 'operator', 'pdn_officer'],
  audit: ['admin', 'pdn_officer'],
} satisfies Record<string, Role[]>

/** Структура совпадает с сайдбаром в Figma: Работа / Участники / Данные / Администрирование. */
export const NAV: NavGroup[] = [
  {
    label: 'Работа',
    items: [
      { to: '/', label: 'Обзор', icon: 'overview', hint: 'Что требует внимания сегодня' },
      { to: '/requests', label: 'Заявки', icon: 'requests', roles: PLANNER, hint: 'Заявки школ на мастер-классы и их статусы' },
      { to: '/grid', label: 'Сетка на день', icon: 'grid', roles: PLANNER, hint: 'Аудитории и занятия на выбранный день' },
      { to: '/schedule', label: 'Расписание', icon: 'schedule', roles: ROLES.schedule, hint: 'Расписание по дню, школе или преподавателю, выгрузка в Excel' },
      { to: '/certs', label: 'Дипломы', icon: 'certs', roles: PLANNER, hint: 'Печать дипломов и сертификатов пачкой, реестр номеров' },
    ],
  },
  {
    label: 'Участники',
    items: [
      { to: '/participants', label: 'Участники', icon: 'participants', roles: ROLES.participants, hint: 'Реестр участников, загрузка таблиц без дублей' },
      { to: '/identifiers', label: 'Идентификаторы', icon: 'identifiers', roles: ROLES.identifiers, hint: 'Логины и коды ES-XXXXX, поиск ФИО по коду с записью в журнал' },
      { to: '/results', label: 'Результаты', icon: 'reports', hint: 'Обезличенные результаты по кодам участников, выгрузка в Excel' },
    ],
  },
  {
    label: 'Данные',
    items: [
      { to: '/catalog', label: 'Справочники', icon: 'catalog', roles: PLANNER, hint: 'Аудитории, корпуса, школы, преподаватели' },
      { to: '/settings', label: 'Настройки', icon: 'settings', roles: PLANNER, hint: 'Перерывы, шаг сетки, начало учебного года' },
    ],
  },
  {
    label: 'Администрирование',
    items: [
      { to: '/audit', label: 'Журнал действий', icon: 'audit', roles: ROLES.audit, hint: 'Кто, когда и что сделал, отдельно — действия с ПДн' },
      { to: '/users', label: 'Пользователи и роли', icon: 'lock', roles: ['admin'], hint: 'Учётные записи сотрудников и их роли' },
    ],
  },
]

export const NAV_ITEMS = NAV.flatMap((g) => g.items)

export function findNavItem(pathname: string) {
  return (
    NAV_ITEMS.filter((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`))).sort(
      (a, b) => b.to.length - a.to.length,
    )[0] ?? null
  )
}
