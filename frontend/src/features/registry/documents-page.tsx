import { Link } from 'react-router'

import { api } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { PageHeader } from '@/components/patterns/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtStamp } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { EventSelect, Mono, Pager, Pill, SearchBox, TableCard, TD, TH, TR, useParam } from './shared'

const LIMIT = 50
const KIND_TONE = { winner: 'brand', prizer: 'assigned', part: 'neutral' } as const

/** Реестр выданных дипломов и сертификатов: номер, кому, за что, кто напечатал. */
export function DocumentsPage() {
  const [q] = useParam('q')
  const [event, setEvent] = useParam('event')
  const [offsetRaw, setOffset] = useParam('offset')
  const offset = Number(offsetRaw) || 0
  const page = api.useRegistryDocumentsRetrieveQuery({ q: q || undefined, event: event ? Number(event) : undefined, limit: LIMIT, offset })

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link to="/certs" className="inline-flex items-center gap-1 text-[0.8125rem] text-muted-foreground hover:text-foreground">
            <Icon name="back" size={16} />
            Дипломы
          </Link>
        }
        title="Реестр документов"
        description="Каждый напечатанный диплом и сертификат получает номер ИШ-ГГГГ-NNNNNN. По номеру можно подтвердить подлинность документа."
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Поиск документа" placeholder="Номер или ФИО" />
        <EventSelect value={event} onChange={setEvent} className="w-80 max-sm:w-full" />
      </div>

      {page.isError ? (
        <ErrorState onRetry={page.refetch} />
      ) : !page.data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !page.data.results.length ? (
        <EmptyState icon="documents" title="Документов нет" description={q || event ? 'Попробуйте снять фильтры.' : 'Номера появятся, когда напечатаете дипломы по мероприятию из реестра участников.'} />
      ) : (
        <>
          <TableCard minWidth={900} fetching={page.isFetching}>
            <thead>
              <tr className="border-b">
                <th className={cn(TH, 'w-44')}>Номер</th>
                <th className={TH}>Кому</th>
                <th className={TH}>Мероприятие</th>
                <th className={cn(TH, 'w-40')}>Документ</th>
                <th className={cn(TH, 'w-40')}>Выдан</th>
              </tr>
            </thead>
            <tbody>
              {page.data.results.map((d) => (
                <tr key={d.id} className={TR}>
                  <td className={TD}>
                    <Mono>{d.number}</Mono>
                  </td>
                  <td className={TD}>
                    <Link to={`/participants/${d.participant}`} className="font-semibold hover:underline">
                      {d.participant_name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{d.school}</p>
                  </td>
                  <td className={cn(TD, 'text-[0.8125rem]')}>{(d.event?.title as string | undefined) ?? '—'}</td>
                  <td className={TD}>
                    <Pill tone={KIND_TONE[d.kind]}>{d.kind_label}</Pill>
                    {d.award ? <p className="mt-1 text-xs text-muted-foreground">{d.award}</p> : null}
                  </td>
                  <td className={cn(TD, 'text-[0.8125rem] text-muted-foreground')}>
                    {fmtStamp(d.issued_at)}
                    <br />
                    {d.issued_by}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
          <Pager count={page.data.count} limit={LIMIT} offset={offset} onOffset={(n) => setOffset(n ? String(n) : '')} noun={['документ', 'документа', 'документов']} />
        </>
      )}
    </div>
  )
}
