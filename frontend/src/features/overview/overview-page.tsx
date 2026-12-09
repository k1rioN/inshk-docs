import { motion } from 'motion/react'
import { Link } from 'react-router'

import { api, type Lesson } from '@/api/generated'
import { useUser } from '@/app/auth'
import { hasAnyRole } from '@/app/roles'
import { VisualLoop } from '@/components/patterns/brand'
import { ErrorState } from '@/components/patterns/error-state'
import { LessonCard } from '@/components/patterns/lesson-card'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtDay, plural } from '@/lib/format'
import { Icon, type IconName } from '@/lib/icons'
import { rise, stagger } from '@/lib/motion'

export function OverviewPage() {
  const user = useUser()
  const firstName = user.full_name.split(' ')[0]
  const planner = hasAnyRole(user.roles, ['admin', 'operator'])
  const overview = api.usePlannerOverviewRetrieveQuery(undefined, { skip: !planner })
  const data = overview.data

  const summary = !planner
    ? hasAnyRole(user.roles, ['pdn_officer'])
      ? 'Участники, идентификаторы и журнал действий — в меню слева.'
      : 'Расписание и обезличенные результаты — в меню слева.'
    : data
      ? `${capitalize(fmtDay(data.date))}: ${data.lessons_on_date} ${plural(data.lessons_on_date, 'занятие', 'занятия', 'занятий')}, ` +
        `новых заявок — ${data.new_requests}.` +
        (data.problems ? ` ${data.problems} ${plural(data.problems, 'занятие ждёт', 'занятия ждут', 'занятий ждут')} решения — откройте сетку дня.` : '')
      : 'Собираем сводку по заявкам и расписанию…'

  return (
    <div className="space-y-6">
      {/* Тёмная карточка, как сайдбар и вход; красный — только тонкая петля. */}
      <section className="relative isolate overflow-hidden rounded-xl bg-sidebar px-10 py-10 text-white max-sm:px-6 max-sm:py-8">
        <VisualLoop name="thin-red" className="absolute right-[-6%] -bottom-4 -z-10 w-[560px] max-w-none max-md:hidden" />
        <p className="text-xs font-extrabold tracking-[0.08em] text-white/60 uppercase">Инженерная школа · Московский Политех</p>
        <h1 className="mt-3 text-[2.5rem] leading-[1.1] font-extrabold tracking-tight max-sm:text-[2rem]">Здравствуйте, {firstName}</h1>
        <p className="mt-3 max-w-xl text-[0.875rem] text-white/80 text-pretty">{summary}</p>
      </section>

      {planner ? <PlannerSummary /> : null}
    </div>
  )
}

function PlannerSummary() {
  // Тот же запрос, что в шапке: RTK Query отдаёт его из кеша, второго обращения к API нет.
  const { data, isLoading, error, refetch } = api.usePlannerOverviewRetrieveQuery()
  if (error)
    return (
      <div className="grid place-items-center rounded-xl border bg-card py-12">
        <ErrorState description="Сводка не загрузилась. Остальные разделы работают." onRetry={refetch} />
      </div>
    )

  const stats: { label: string; value?: number; hint: string; icon: IconName; to: string }[] = [
    { label: 'Новые заявки', value: data?.new_requests, hint: 'ждут решения', icon: 'requests', to: '/requests' },
    { label: 'Конфликты', value: data?.problems, hint: 'нужно решить вручную', icon: 'error', to: '/grid' },
    {
      label: 'Занятий в день',
      value: data?.lessons_on_date,
      hint: data ? `в ${data.rooms_on_date} ${plural(data.rooms_on_date, 'аудитории', 'аудиториях', 'аудиториях')}` : '',
      icon: 'schedule',
      to: data ? `/grid?date=${data.date}` : '/grid',
    },
    { label: 'Не распределены', value: data?.unplaced, hint: 'ждут распределения', icon: 'distribute', to: '/grid' },
  ]

  return (
    <>
      <p className="text-xs font-extrabold tracking-[0.08em] text-muted-foreground uppercase">
        {data ? `Ближайший день — ${fmtDay(data.date)}` : 'Ближайший день'}
      </p>

      <motion.section variants={stagger()} initial="initial" animate="animate" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Сводка">
        {stats.map((s) => (
          <motion.div key={s.label} variants={rise}>
            <Link
              to={s.to}
              className="group flex h-full flex-col gap-3 rounded-xl border bg-card p-5 transition-colors duration-(--motion-fast) hover:border-input"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.8125rem] text-muted-foreground">{s.label}</span>
                <span className="grid size-8 place-items-center rounded-lg bg-brand-subtle text-brand-foreground">
                  <Icon name={s.icon} size={18} />
                </span>
              </div>
              {isLoading ? <Skeleton className="h-9 w-12" /> : <span className="tabular text-[2rem] leading-none font-bold">{s.value ?? 0}</span>}
              <span className="text-xs text-muted-foreground">{s.hint}</span>
            </Link>
          </motion.div>
        ))}
      </motion.section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="space-y-3" aria-labelledby="attention">
          <div className="flex items-center justify-between">
            <h2 id="attention" className="text-base font-bold">
              Требуют внимания
            </h2>
            <Link to="/requests" className="text-[0.8125rem] font-semibold text-link hover:underline">
              Все заявки →
            </Link>
          </div>
          {isLoading ? (
            <Skeleton className="h-32 rounded-xl" />
          ) : data?.attention.length ? (
            data.attention.map((l) => <LessonCard key={l.id} lesson={l} action={<Link to={`/requests/${l.request_id}`} className="text-xs font-semibold text-link hover:underline">Заявка №{l.request_id}</Link>} />)
          ) : (
            <p className="rounded-xl border border-dashed px-5 py-8 text-center text-muted-foreground">Конфликтов и повторов нет — всё распределено по правилам.</p>
          )}
        </section>

        <section className="self-start overflow-hidden rounded-xl border bg-card" aria-labelledby="upcoming">
          <div className="flex items-center justify-between px-5 pt-4 pb-3">
            <h2 id="upcoming" className="text-base font-bold">
              Ближайшие занятия
            </h2>
            <Link to={data ? `/grid?date=${data.date}` : '/grid'} className="text-[0.8125rem] font-semibold text-link hover:underline">
              Сетка →
            </Link>
          </div>
          {isLoading ? (
            <div className="space-y-2 px-5 pb-5">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : data?.upcoming.length ? (
            <ul>
              {data.upcoming.map((l) => (
                <UpcomingRow key={l.id} lesson={l} />
              ))}
            </ul>
          ) : (
            <p className="border-t px-5 py-6 text-muted-foreground">На ближайший день занятий нет.</p>
          )}
        </section>
      </div>
    </>
  )
}

function UpcomingRow({ lesson }: { lesson: Lesson }) {
  return (
    <li className="flex gap-4 border-t px-5 py-3">
      <div className="w-11 shrink-0">
        <p className="tabular font-semibold">{lesson.start}</p>
        <p className="tabular text-xs text-muted-foreground">{lesson.end}</p>
      </div>
      <div className="min-w-0">
        <p className="truncate font-semibold">{lesson.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {lesson.room} · {lesson.school}
          {lesson.classes ? `, ${lesson.classes}` : ''}
        </p>
      </div>
    </li>
  )
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
