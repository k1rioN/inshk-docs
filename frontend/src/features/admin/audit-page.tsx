import { api } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { Checkbox, NativeSelect } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtStamp } from '@/lib/format'
import { cn } from '@/lib/utils'

import { Mono, Pager, Pill, SearchBox, TableCard, TD, TH, TR, useParam } from '../registry/shared'

const LIMIT = 50

const ACTIONS = [
  { value: 'ids', label: 'Идентификаторы и поиск ФИО' },
  { value: 'participant', label: 'Изменения участников' },
  { value: 'import', label: 'Загрузка таблиц' },
  { value: 'documents', label: 'Выдача документов' },
  { value: 'certs', label: 'Данные для дипломов' },
  { value: 'results', label: 'Выгрузки результатов' },
  { value: 'user', label: 'Пользователи и роли' },
  { value: 'auth', label: 'Входы в систему' },
  { value: 'api', label: 'Планировщик и справочники' },
]

export function AuditPage() {
  const [q] = useParam('q')
  const [action, setAction] = useParam('action')
  const [pdn, setPdn] = useParam('pdn')
  const [offsetRaw, setOffset] = useParam('offset')
  const offset = Number(offsetRaw) || 0

  const page = api.useAuditRetrieveQuery({ q: q || undefined, action: action || undefined, pdn: pdn === '1' || undefined, limit: LIMIT, offset })

  return (
    <div>
      <PageHeader title="Журнал действий" description="Кто, когда и что сделал в системе. Записи нельзя изменить или удалить из интерфейса. Действия с персональными данными отмечены отдельно." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Поиск по журналу" placeholder="Логин, код, описание…" />
        <NativeSelect aria-label="Тип действия" className="w-64 max-sm:w-full" value={action} onChange={(e) => setAction(e.target.value)} placeholder="Все действия" options={ACTIONS} />
        <Checkbox label="Только персональные данные" checked={pdn === '1'} onChange={(e) => setPdn(e.target.checked ? '1' : '')} />
      </div>

      {page.isError ? (
        <ErrorState onRetry={page.refetch} />
      ) : !page.data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !page.data.results.length ? (
        <EmptyState icon="audit" title="Записей нет" description={q || action || pdn ? 'Попробуйте снять фильтры.' : 'Здесь появятся действия пользователей.'} />
      ) : (
        <>
          <TableCard minWidth={900} fetching={page.isFetching}>
            <thead>
              <tr className="border-b">
                <th className={cn(TH, 'w-40')}>Когда</th>
                <th className={cn(TH, 'w-36')}>Кто</th>
                <th className={TH}>Что</th>
                <th className={cn(TH, 'w-44')}>Объект</th>
              </tr>
            </thead>
            <tbody>
              {page.data.results.map((e) => {
                const reason = typeof e.data?.reason === 'string' ? e.data.reason : ''
                return (
                  <tr key={e.id} className={TR}>
                    <td className={cn(TD, 'text-[0.8125rem] tabular-nums text-muted-foreground')}>{fmtStamp(e.created_at)}</td>
                    <td className={TD}>
                      <span className="font-semibold">{e.username || '—'}</span>
                      {e.ip ? <p className="text-xs text-muted-foreground">{e.ip}</p> : null}
                    </td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-2">
                        {e.pdn ? <Pill tone="conflict">ПДн</Pill> : null}
                        <span>{e.summary}</span>
                      </div>
                      {reason ? <p className="mt-1 text-xs text-muted-foreground">Причина: {reason}</p> : null}
                      <Mono className="text-xs text-muted-foreground">{e.action}</Mono>
                    </td>
                    <td className={cn(TD, 'text-[0.8125rem] text-muted-foreground')}>{e.object_type ? `${e.object_type} #${e.object_id}` : e.object_id || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </TableCard>
          <Pager count={page.data.count} limit={LIMIT} offset={offset} onOffset={(n) => setOffset(n ? String(n) : '')} noun={['запись', 'записи', 'записей']} />
        </>
      )}
    </div>
  )
}
