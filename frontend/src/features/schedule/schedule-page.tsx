import { useSearchParams } from 'react-router'

import { api, type Report } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { NativeSelect } from '@/components/patterns/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { plural, todayIso } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

type Kind = 'day' | 'school' | 'teacher'
const KINDS: { key: Kind; label: string }[] = [
  { key: 'day', label: 'По дню' },
  { key: 'school', label: 'По школе' },
  { key: 'teacher', label: 'По преподавателю' },
]

/** Итоговые таблицы расписания (planner/reports.py): та же выборка уходит в Excel. */
export function SchedulePage() {
  const [params, setParams] = useSearchParams()
  const kind = (KINDS.some((k) => k.key === params.get('kind')) ? params.get('kind') : 'day') as Kind
  const date = params.get('date') || todayIso()
  const school = params.get('school') ?? ''
  const teacher = params.get('teacher') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''

  const arg = {
    kind,
    ...(kind === 'day' ? { date } : { from: from || undefined, to: to || undefined }),
    ...(kind === 'school' && school ? { school: Number(school) } : {}),
    ...(kind === 'teacher' && teacher ? { teacher: Number(teacher) } : {}),
  }
  const report = api.usePlannerReportsRetrieveQuery(arg)

  const set = (patch: Record<string, string>) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      return next
    })

  const query = new URLSearchParams(Object.entries(arg).flatMap(([k, v]) => (k !== 'kind' && v !== undefined ? [[k, String(v)]] : []))).toString()
  const xlsx = `/api/v1/planner/reports/${kind}/xlsx/${query ? `?${query}` : ''}`
  const needsChoice = (kind === 'school' && !school) || (kind === 'teacher' && !teacher)
  const data = report.data

  return (
    <div className="print:text-[11px]">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5">
        <div className="min-w-0 space-y-1">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-balance">{data?.title ?? 'Расписание'}</h1>
          <p className="text-[0.8125rem] text-muted-foreground print:hidden">Итоговая таблица для площадок и преподавателей. Выгрузка — тот же список в Excel.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="outline" asChild disabled={!data?.rows.length}>
            <a href={xlsx} download>
              <Icon name="download" size={18} />
              Выгрузить в Excel
            </a>
          </Button>
          <Button variant="outline" onClick={() => window.print()} disabled={!data?.rows.length}>
            <Icon name="print" size={18} />
            Печать
          </Button>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <div role="tablist" aria-label="Вид расписания" className="flex rounded-lg border bg-card p-1">
          {KINDS.map((k) => (
            <button
              key={k.key}
              role="tab"
              aria-selected={k.key === kind}
              onClick={() => set({ kind: k.key })}
              className={cn(
                'h-8 rounded-md px-3 text-[0.8125rem] font-semibold transition-colors',
                k.key === kind ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
        {kind === 'day' ? (
          <Input type="date" aria-label="Дата" className="w-44" value={date} onChange={(e) => set({ date: e.target.value })} />
        ) : (
          <>
            <NativeSelect
              aria-label={kind === 'school' ? 'Школа' : 'Преподаватель'}
              className="w-64"
              placeholder={kind === 'school' ? '— выберите школу —' : '— выберите преподавателя —'}
              options={(kind === 'school' ? data?.schools : data?.teachers) ?? []}
              value={kind === 'school' ? school : teacher}
              onChange={(e) => set({ [kind]: e.target.value })}
            />
            <label className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
              с
              <Input type="date" className="w-40" value={from} onChange={(e) => set({ from: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
              по
              <Input type="date" className="w-40" value={to} onChange={(e) => set({ to: e.target.value })} />
            </label>
          </>
        )}
      </div>

      {report.isError ? (
        <ErrorState onRetry={report.refetch} />
      ) : !data ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : needsChoice ? (
        <EmptyState icon="schedule" title={kind === 'school' ? 'Выберите школу' : 'Выберите преподавателя'} description="Покажем все занятия за период — или за всё время, если даты не заданы." />
      ) : !data.rows.length ? (
        <EmptyState icon="schedule" title="Занятий нет" description={kind === 'day' ? 'На этот день ничего не поставлено. Распределите заявки в сетке дня.' : 'За выбранный период занятий нет.'} />
      ) : (
        <ReportTable report={data} fetching={report.isFetching} />
      )}
    </div>
  )
}

const BOLD = new Set(['Аудитория', 'Мастер-класс'])

function ReportTable({ report, fetching }: { report: Report; fetching: boolean }) {
  const col = (name: string) => report.columns.indexOf(name)
  const rooms = new Set(report.rows.map((r) => `${r[col('Площадка')]}|${r[col('Аудитория')]}`))
  const sites = new Set(report.rows.map((r) => r[col('Площадка')]))
  const people = col('Участников') >= 0 ? report.rows.reduce((s, r) => s + (Number(r[col('Участников')]) || 0), 0) : 0
  const n = report.rows.length

  return (
    <>
      <div className={cn('overflow-x-auto rounded-xl border bg-card transition-opacity print:overflow-visible print:rounded-none', fetching && 'opacity-60')}>
        <table className="stack w-full min-w-[880px] text-sm print:min-w-0">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-xs font-semibold text-muted-foreground">
              {report.columns.map((c) => (
                <th key={c} className={cn('px-4 py-3', c === 'Участников' && 'text-right')}>
                  {c === 'Участников' ? 'Чел.' : c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row, i) => (
              <tr key={i} className="border-b last:border-0">
                {row.map((cell, j) => {
                  const name = report.columns[j]!
                  return (
                    <td key={j} className={cn('px-4 py-3', BOLD.has(name) && 'font-semibold', name === 'Участников' && 'text-right tabular-nums', name === 'Время' && 'whitespace-nowrap tabular-nums')}>
                      {name === 'Пометка' && cell ? <Mark value={cell} /> : name === 'Преподаватель' && (!cell || cell === '—') ? <span className="text-muted-foreground">не назначен</span> : cell}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <Icon name="check" size={14} />
          {n} {plural(n, 'занятие', 'занятия', 'занятий')}
        </li>
        {col('Аудитория') >= 0 ? (
          <li className="flex items-center gap-1.5">
            <Icon name="check" size={14} />
            {rooms.size} {plural(rooms.size, 'аудитория', 'аудитории', 'аудиторий')} на {sites.size} {plural(sites.size, 'площадке', 'площадках', 'площадках')}
          </li>
        ) : null}
        {people ? (
          <li className="flex items-center gap-1.5">
            <Icon name="check" size={14} />
            {people} {plural(people, 'участник', 'участника', 'участников')}
          </li>
        ) : null}
      </ul>
    </>
  )
}

function Mark({ value }: { value: string }) {
  const manual = value.includes('вручную')
  return (
    <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', manual ? 'bg-purple/10 text-purple' : 'bg-status-assigned-bg text-status-assigned')}>
      {value}
    </span>
  )
}
