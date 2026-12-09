import { Link } from 'react-router'
import { toast } from 'sonner'

import { api, type ParticipantRead } from '@/api/generated'
import { useUser } from '@/app/auth'
import { hasAnyRole } from '@/app/roles'
import { useConfirm } from '@/components/patterns/confirm'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { EventSelect, Mono, Pager, Pill, SearchBox, TableCard, TD, TH, TR, useParam } from './shared'

const LIMIT = 50

export function ParticipantsPage() {
  const user = useUser()
  const canEdit = hasAnyRole(user.roles, ['admin', 'operator'])
  const confirm = useConfirm()
  const [q] = useParam('q')
  const [event, setEvent] = useParam('event')
  const [filter, setFilter] = useParam('filter')
  const [offsetRaw, setOffset] = useParam('offset')
  const offset = Number(offsetRaw) || 0

  const list = api.useRegistryParticipantsListQuery({
    q: q || undefined,
    event: event ? Number(event) : undefined,
    review: filter === 'review' || undefined,
    ids: filter === 'missing' ? 'missing' : undefined,
    limit: LIMIT,
    offset,
  })
  const missing = api.useRegistryParticipantsListQuery({ ids: 'missing', limit: 1 })
  const review = api.useRegistryParticipantsListQuery({ review: true, limit: 1 })
  const [issue, { isLoading: issuing }] = api.useRegistryIdentifiersIssueCreateMutation()

  const missingCount = missing.data?.count ?? 0

  async function onIssue() {
    const scope = event ? 'участникам выбранного мероприятия' : 'всем участникам'
    const ok = await confirm({
      title: 'Выдать логины и коды?',
      description: `Логин и обезличенный код получат ${scope}, у кого их ещё нет. Уже выданные не меняются.`,
      confirmLabel: 'Выдать',
    })
    if (!ok) return
    try {
      const r = await issue({ issue: event ? { event_id: Number(event) } : { all_missing: true } }).unwrap()
      toast.success(r.issued ? `Выдано: ${r.issued} ${plural(r.issued, 'участнику', 'участникам', 'участникам')}` : 'У всех уже есть ID — ничего не изменилось.')
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось выдать ID.'))
    }
  }

  const filters: { key: string; label: string; count?: number }[] = [
    { key: '', label: 'Все' },
    { key: 'review', label: 'На проверке', count: review.data?.count },
    { key: 'missing', label: 'Без ID', count: missingCount },
  ]

  return (
    <div>
      <PageHeader
        title="Участники"
        description="Единый список школьников из всех загруженных таблиц. Один человек — одна запись: совпадение ФИО и школы считается тем же участником."
        actions={
          canEdit ? (
            <>
              <Button variant="outline" onClick={onIssue} disabled={issuing || missingCount === 0}>
                <Icon name="identifiers" size={18} />
                {issuing ? 'Выдаём…' : 'Выдать ID'}
              </Button>
              <Button asChild>
                <Link to="/participants/import">
                  <Icon name="upload" size={18} />
                  Загрузить таблицу
                </Link>
              </Button>
            </>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Фильтр" className="flex flex-wrap gap-2">
          {filters.map((f) => {
            const active = f.key === filter
            return (
              <button
                key={f.key || 'all'}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[0.8125rem] font-semibold transition-colors',
                  active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
                )}
              >
                {f.label}
                {f.count !== undefined ? (
                  <span className={cn('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-background/20' : 'bg-muted text-muted-foreground')}>{f.count}</span>
                ) : null}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <EventSelect value={event} onChange={setEvent} className="w-64 max-sm:w-full" />
          <SearchBox label="Поиск участников" placeholder="ФИО, логин или код" />
        </div>
      </div>

      {list.isError ? (
        <ErrorState onRetry={list.refetch} />
      ) : list.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : !list.data?.results.length ? (
        <EmptyState
          icon="participants"
          title={q || event || filter ? 'Никого не нашлось' : 'Участников пока нет'}
          description={
            q || event || filter
              ? 'Измените фильтр или поищите по коду ES-…'
              : 'Загрузите таблицу участников мероприятия — дубли отсеются автоматически.'
          }
          action={
            canEdit && !(q || event || filter) ? (
              <Button asChild>
                <Link to="/participants/import">Загрузить таблицу</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ParticipantsTable rows={list.data.results} fetching={list.isFetching} />
          <Pager count={list.data.count} limit={LIMIT} offset={offset} onOffset={(n) => setOffset(n ? String(n) : '')} noun={['участник', 'участника', 'участников']} />
        </>
      )}
    </div>
  )
}

function ParticipantsTable({ rows, fetching }: { rows: ParticipantRead[]; fetching: boolean }) {
  return (
    <TableCard fetching={fetching} minWidth={920}>
      <thead>
        <tr className="border-b">
          <th className={TH}>ФИО</th>
          <th className={TH}>Школа</th>
          <th className={cn(TH, 'w-20')}>Класс</th>
          <th className={cn(TH, 'w-40')}>Логин</th>
          <th className={cn(TH, 'w-28')}>Код</th>
          <th className={cn(TH, 'w-28 text-right')}>Мероприятий</th>
          <th className={cn(TH, 'w-28 text-right')}>Документов</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className={TR}>
            <td className={TD}>
              <Link to={`/participants/${p.id}`} className="font-semibold hover:underline">
                {p.full_name}
              </Link>
              {p.needs_review ? (
                <div className="mt-1">
                  <Pill tone="pending">Проверить</Pill>
                </div>
              ) : null}
            </td>
            <td className={TD}>{p.school.name}</td>
            <td className={cn(TD, 'tabular-nums')}>{p.school_class || '—'}</td>
            <td className={TD}>{p.login ? <Mono>{p.login}</Mono> : <span className="text-muted-foreground">не выдан</span>}</td>
            <td className={TD}>{p.code ? <Mono>{p.code}</Mono> : <span className="text-muted-foreground">—</span>}</td>
            <td className={cn(TD, 'text-right tabular-nums')}>{p.events}</td>
            <td className={cn(TD, 'text-right tabular-nums')}>{p.documents}</td>
          </tr>
        ))}
      </tbody>
    </TableCard>
  )
}
