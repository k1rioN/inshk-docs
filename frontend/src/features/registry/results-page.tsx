import { api } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtShort, plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { EventSelect, Mono, Pill, TableCard, TD, TH, TR, useParam } from './shared'

const AWARD_TONE = (award: string) => (/побед/i.test(award) ? 'brand' : /призер|призёр/i.test(award) ? 'assigned' : 'neutral')

export function ResultsPage() {
  const [event, setEvent] = useParam('event')
  const q = api.useRegistryResultsListQuery({ event: event ? Number(event) : undefined })
  const xlsx = `/api/v1/registry/results/xlsx/${event ? `?event=${event}` : ''}`

  return (
    <div>
      <PageHeader
        title="Результаты"
        description="Обезличенная выгрузка: вместо ФИО — код участника. Её можно пересылать школам и партнёрам без согласия на передачу ПДн."
        actions={
          <Button asChild variant="outline">
            <a href={xlsx} download>
              <Icon name="download" size={18} />
              Скачать Excel
            </a>
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <EventSelect value={event} onChange={setEvent} className="w-96 max-sm:w-full" />
        {q.data ? <span className="text-xs text-muted-foreground">{`${q.data.length} ${plural(q.data.length, 'строка', 'строки', 'строк')}`}</span> : null}
      </div>

      {q.isError ? (
        <ErrorState onRetry={q.refetch} />
      ) : !q.data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !q.data.length ? (
        <EmptyState icon="reports" title="Результатов пока нет" description="Они появятся после загрузки таблицы мероприятия и выдачи ID участникам." />
      ) : (
        <TableCard minWidth={960} fetching={q.isFetching}>
          <thead>
            <tr className="border-b">
              <th className={cn(TH, 'w-32')}>Код</th>
              <th className={TH}>Школа</th>
              <th className={cn(TH, 'w-20')}>Класс</th>
              {event ? null : <th className={TH}>Мероприятие</th>}
              <th className={TH}>Команда · тематика</th>
              <th className={cn(TH, 'w-20 text-right')}>Баллы</th>
              <th className={cn(TH, 'w-36')}>Награда</th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((r, i) => (
              <tr key={`${r.code}-${r.event}-${i}`} className={TR}>
                <td className={TD}>{r.code ? <Mono>{r.code}</Mono> : <span className="text-xs text-muted-foreground">нет ID</span>}</td>
                <td className={TD}>{r.school}</td>
                <td className={cn(TD, 'tabular-nums')}>{r.school_class || '—'}</td>
                {event ? null : (
                  <td className={TD}>
                    {r.event}
                    <p className="text-xs text-muted-foreground">{fmtShort(r.event_date)}</p>
                  </td>
                )}
                <td className={cn(TD, 'text-[0.8125rem]')}>{[r.team, r.theme].filter(Boolean).join(' · ') || '—'}</td>
                <td className={cn(TD, 'text-right tabular-nums')}>{r.score || '—'}</td>
                <td className={TD}>{r.award ? <Pill tone={AWARD_TONE(r.award)}>{r.award}</Pill> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
    </div>
  )
}
