import type { IconName } from '@/lib/icons'

export type CatalogKind = 'building' | 'event' | 'master_class' | 'room' | 'school' | 'teacher'

/** Подписи для кнопок и заголовков: сервер отдаёт только название справочника. */
export const KINDS: Record<CatalogKind, { one: string; add: string; icon: IconName; hint: string }> = {
  building: { one: 'Корпус', add: 'Добавить корпус', icon: 'place', hint: 'Адреса площадок и корпуса' },
  room: { one: 'Аудитория', add: 'Добавить аудиторию', icon: 'grid', hint: 'Вместимость, ПК, доски и окна доступности' },
  master_class: { one: 'Мастер-класс', add: 'Добавить мастер-класс', icon: 'certs', hint: 'Длительность, оборудование, преподаватели' },
  event: { one: 'Мероприятие', add: 'Добавить мероприятие', icon: 'schedule', hint: 'Программы на конкретную дату' },
  school: { one: 'Школа', add: 'Добавить школу', icon: 'participants', hint: 'Школы-партнёры и их классы' },
  teacher: { one: 'Преподаватель', add: 'Добавить преподавателя', icon: 'identifiers', hint: 'Кто ведёт мастер-классы' },
}

export const isKind = (k: string | undefined): k is CatalogKind => k !== undefined && k in KINDS
