import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { api, type RequestListItem } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { RequestStatusBadge } from '@/components/patterns/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtShort, fmtStamp, plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

type Tab = 'new' | 'accepted' | 'rejected' | 'all'
const TABS: Tab[] = ['new', 'accepted', 'rejected', 'all']

export function RequestsPage() {
  const [params, setParams] = useSearchParams()
  const status = (TABS.includes(params.get('status') as Tab) ? params.get('status') : 'new') as Tab
  const q = params.get('q') ?? ''
  const [search, setSearch] = useState(q)

  // Поиск — с задержкой, чтобы не дёргать API на каждую букву.
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() === q) return
      setParams((p) => {
        const next = new URLSearchParams(p)
        if (search.trim()) next.set('q', search.trim())
        else next.delete('q')
        return next
      })
    }, 300)
    return () => clearTimeout(t)
  }, [search, q, setParams])

  const list = api.usePlannerRequestsListQuery({ status, q: q || undefined })
  const [distributeAll, { isLoading: distributing }] = api.usePlannerDistributeCreateMutation()

  async function onDistributeAll() {
    try {
      const r = await distributeAll().unwrap()
      toast.success(
        `Распределено: назначено ${r.assigned}` + (r.conflicts ? `, конфликтов ${r.conflicts}` : '') + (r.repeats ? `, повторов ${r.repeats}` : ''),
      )
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось распределить заявки.'))
    }
  }

  const setTab = (t: Tab) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('status', t)
      return next
    })

  return (
    <div>
      <PageHeader
        title="Заявки"
        description="Заявки школ на мастер-классы и мероприятия. Принятые заявки распределяются по свободным окнам аудиторий."
        actions={
          <>
            <Button variant="outline" onClick={onDistributeAll} disabled={distributing}>
              <Icon name="distribute" size={18} />
              {distributing ? 'Распределяем…' : 'Распределить все принятые'}
            </Button>
            <Button asChild>
              <Link to="/requests/new">
                <Icon name="plus" size={18} />
                Новая заявка
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Статус заявки" className="flex flex-wrap gap-2">
          {(list.data?.tabs ?? TABS.map((key) => ({ key, label: TAB_LABEL[key], count: undefined }))).map((t) => {
            const active = t.key === status
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key as Tab)}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[0.8125rem] font-semibold transition-colors',
                  active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
                )}
              >
                {t.label}
                {t.count !== undefined ? (
                  <span className={cn('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-background/20' : 'bg-muted text-muted-foreground')}>
                    {t.count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        <div className="relative w-72 max-sm:w-full">
          <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Поиск заявок"
            placeholder="Школа, контакт или №"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {list.isError ? (
        <ErrorState onRetry={list.refetch} />
      ) : list.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : !list.data?.results.length ? (
        <EmptyState
          icon="requests"
          title={q ? 'Ничего не нашлось' : status === 'new' ? 'Новых заявок нет' : 'Заявок нет'}
          description={q ? 'Проверьте написание или поищите по номеру заявки.' : 'Заявки появятся, когда школы заполнят форму или вы заведёте заявку вручную.'}
        />
      ) : (
        <RequestsTable rows={list.data.results} fetching={list.isFetching} />
      )}
    </div>
  )
}

const TAB_LABEL: Record<Tab, string> = { new: 'Новые', accepted: 'Принятые', rejected: 'Отклонённые', all: 'Все' }

function RequestsTable({ rows, fetching }: { rows: RequestListItem[]; fetching: boolean }) {
  return (
    <div className={cn('overflow-x-auto rounded-xl border bg-card transition-opacity', fetching && 'opacity-60')}>
      <table className="stack w-full min-w-[960px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
            <th className="w-16 px-4 py-3">№</th>
            <th className="w-28 px-4 py-3">Подана</th>
            <th className="px-4 py-3">Школа, классы</th>
            <th className="px-4 py-3">На что</th>
            <th className="w-16 px-4 py-3 text-right">Чел.</th>
            <th className="px-4 py-3">Дни</th>
            <th className="w-28 px-4 py-3">Статус</th>
            <th className="w-52 px-4 py-3">Занятия</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b transition-colors last:border-0 hover:bg-muted/60">
              <td className="px-4 py-3 tabular-nums">
                <Link to={`/requests/${r.id}`} className="font-semibold hover:underline">
                  {r.id}
                </Link>
              </td>
              <td className="px-4 py-3 text-muted-foreground tabular-nums">{fmtStamp(r.created_at)}</td>
              <td className="px-4 py-3">
                <Link to={`/requests/${r.id}`} className="font-semibold hover:underline">
                  {r.school}
                </Link>
                {r.classes ? <div className="text-xs text-muted-foreground">{r.classes}</div> : null}
              </td>
              <td className="px-4 py-3">{r.event || <span className="text-muted-foreground">отдельные мастер-классы</span>}</td>
              <td className="px-4 py-3 text-right tabular-nums">{r.participants}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">{r.days.length ? r.days.map(shortDay).join(', ') : '—'}</td>
              <td className="px-4 py-3">
                <RequestStatusBadge status={r.status} />
              </td>
              <td className="px-4 py-3 text-[0.8125rem]">
                <LessonsSummary row={r} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** «15.12.2026 10:00–14:00» → «15.12» — в таблице хватает даты. */
function shortDay(day: string) {
  const m = day.match(/^(\d{2})\.(\d{2})/)
  if (m) return `${m[1]}.${m[2]}`
  const iso = day.match(/^\d{4}-\d{2}-\d{2}/)
  return iso ? fmtShort(iso[0]) : day
}

function LessonsSummary({ row }: { row: RequestListItem }) {
  if (!row.lessons_total) return <span className="text-muted-foreground">—</span>
  const text = `${row.lessons_assigned} из ${row.lessons_total}`
  if (row.lessons_problem)
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-status-conflict">
        <Icon name="error" size={16} />
        {text} · {row.lessons_problem} {plural(row.lessons_problem, 'проблема', 'проблемы', 'проблем')}
      </span>
    )
  return <span className={row.lessons_assigned === row.lessons_total ? 'text-status-assigned' : 'text-muted-foreground'}>{text} назначено</span>
}
