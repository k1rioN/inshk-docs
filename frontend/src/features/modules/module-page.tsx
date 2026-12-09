import { useLocation } from 'react-router'

import { findNavItem } from '@/app/nav'
import { EmptyState } from '@/components/patterns/empty-state'
import { PageHeader } from '@/components/patterns/page-header'

/** Раздел из группы «Скоро»: честно говорим, что его пока нет и где взять данные сейчас. */
export function ModulePage() {
  const item = findNavItem(useLocation().pathname)
  if (!item) return null
  return (
    <>
      <PageHeader title={item.label} description={item.hint} />
      <EmptyState icon={item.icon} title="Раздел появится в следующем релизе" description={SOON_HINT[item.to] ?? 'Мы предупредим, когда он заработает.'} />
    </>
  )
}

const SOON_HINT: Record<string, string> = {
  '/participants': 'Пока списки участников загружаются таблицей в разделе «Дипломы». Здесь они будут собираться из заявок автоматически.',
  '/identifiers': 'Выдача идентификаторов и обратный поиск будут доступны уполномоченным по ПДн — с записью в журнал.',
  '/results': 'Результаты будут публиковаться по идентификаторам участников, без ФИО.',
  '/audit': 'Журнал покажет, кто и когда работал с персональными данными.',
  '/users': 'Пока учётные записи и роли настраиваются в админ-панели Django.',
}
