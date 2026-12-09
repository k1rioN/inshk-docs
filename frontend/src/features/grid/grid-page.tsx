import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { api, type CheckResult, type Grid, type GridRoom, type GridWindow, type Lesson } from '@/api/generated'
import { useConfirm } from '@/components/patterns/confirm'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, NativeSelect } from '@/components/patterns/form'
import { LessonCard } from '@/components/patterns/lesson-card'
import { StatusBadge } from '@/components/patterns/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtDayWeek, fmtShort } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { WindowDialog, type WindowDraft } from './window-dialog'
import { fromMin, toMin } from './time'

/**
 * Сетка дня — порт planner/static/planner/grid.js.
 * Перетаскивание ставит занятие, мягкие правила спрашивают подтверждение (force), жёсткие — запрещают.
 */
export function GridPage() {
  const [params, setParams] = useSearchParams()
  const date = params.get('date') ?? undefined
  const grid = api.usePlannerGridRetrieveQuery({ date })
  const go = (d: string) => setParams({ date: d })

  if (grid.isError) return <ErrorState onRetry={grid.refetch} />
  if (!grid.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-2/3 rounded-lg" />
        <Skeleton className="h-[32rem] rounded-xl" />
      </div>
    )
  return <GridView data={grid.data} go={go} fetching={grid.isFetching} />
}

function GridView({ data, go, fetching }: { data: Grid; go: (d: string) => void; fetching: boolean }) {
  const confirm = useConfirm()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [windowDraft, setWindowDraft] = useState<WindowDraft | null>(null)
  const [distribute, { isLoading: distributing }] = api.usePlannerDistributeCreateMutation()
  const [place] = api.usePlannerLessonsPlaceCreateMutation()

  const all = useMemo(() => new Map([...data.lessons, ...data.unplaced].map((l) => [l.id, l])), [data])
  const selected = selectedId !== null ? (all.get(selectedId) ?? null) : null

  // Диапазон — по окнам и занятиям дня, но не уже 09:00–17:00 (как в grid.js, только компактнее).
  const [dayStart, dayEnd] = useMemo(() => {
    let start = 9 * 60
    let end = 17 * 60
    for (const r of data.rooms)
      for (const w of r.windows) {
        start = Math.min(start, Math.floor(toMin(w.time_from) / 60) * 60)
        end = Math.max(end, Math.ceil(toMin(w.time_to) / 60) * 60)
      }
    for (const l of data.lessons)
      if (l.start && l.end) {
        start = Math.min(start, Math.floor(toMin(l.start) / 60) * 60)
        end = Math.max(end, Math.ceil(toMin(l.end) / 60) * 60)
      }
    return [start, end]
  }, [data])

  const sites = useMemo(() => {
    const map = new Map<string, GridRoom[]>()
    for (const r of data.rooms) map.set(r.site, [...(map.get(r.site) ?? []), r])
    return [...map]
  }, [data.rooms])

  /** Поставить с проверкой правил: ошибки — нельзя, предупреждения — спросить и повторить с force. */
  async function placeLesson(lesson: Lesson, roomId: number, start: string) {
    const body = { date: data.date, room_id: roomId, start }
    try {
      let res: CheckResult = await place({ id: lesson.id, place: body }).unwrap()
      if (res.errors.length) return void toast.error(`Нельзя: ${res.errors.join('; ')}`)
      if (!res.ok && res.warnings.length) {
        const yes = await confirm({
          title: 'Поставить, несмотря на предупреждения?',
          description: res.warnings.map((w) => `• ${w}`).join('\n'),
          confirmLabel: 'Всё равно поставить',
        })
        if (!yes) return
        res = await place({ id: lesson.id, place: { ...body, force: true } }).unwrap()
        if (res.errors.length) return void toast.error(`Нельзя: ${res.errors.join('; ')}`)
      }
      setSelectedId(lesson.id)
      toast.success(`«${lesson.title}» — ${start}`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onDistribute() {
    try {
      const r = await distribute().unwrap()
      toast.success(`Назначено: ${r.assigned}, конфликтов: ${r.conflicts}, повторов: ${r.repeats}.`)
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось распределить заявки.'))
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-center gap-3 pb-5">
        <Button variant="outline" size="icon" aria-label="Предыдущий день" onClick={() => go(data.prev)}>
          <Icon name="prev" size={18} />
        </Button>
        <Input type="date" aria-label="Дата" className="w-44" value={data.date} onChange={(e) => e.target.value && go(e.target.value)} />
        <Button variant="outline" size="icon" aria-label="Следующий день" onClick={() => go(data.next)}>
          <Icon name="next" size={18} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[1.75rem] max-sm:order-first max-sm:basis-full leading-tight font-bold tracking-tight text-balance">Расписание на {fmtDayWeek(data.date)}</h1>
        <Button onClick={onDistribute} disabled={distributing}>
          <Icon name="distribute" size={18} />
          {distributing ? 'Распределяем…' : 'Распределить заявки'}
        </Button>
      </header>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {data.window_dates.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[0.8125rem] text-muted-foreground">Дни с окнами:</span>
            {data.window_dates.map((d) => (
              <button
                key={d}
                onClick={() => go(d)}
                aria-current={d === data.date ? 'date' : undefined}
                className={cn(
                  'h-9 rounded-full border px-4 text-[0.8125rem] font-semibold tabular-nums transition-colors',
                  d === data.date ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
                )}
              >
                {fmtShort(d)}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Icon name="info" size={16} />
          Перетащите занятие в строку аудитории. Клик по окну — изменить, двойной клик по пустому месту — новое окно.
        </p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        {data.rooms.length ? (
          <div className={cn('overflow-hidden rounded-xl border bg-card transition-opacity', fetching && 'opacity-70')}>
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                <Timeline
                  sites={sites}
                  lessons={data.lessons}
                  dayStart={dayStart}
                  dayEnd={dayEnd}
                  step={data.grid_step_min}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onDrop={(id, roomId, start) => {
                    const lesson = all.get(id)
                    if (lesson) void placeLesson(lesson, roomId, start)
                  }}
                  onWindow={(room, w, at) =>
                    setWindowDraft(
                      w
                        ? { room, id: w.id, time_from: w.time_from, time_to: w.time_to }
                        : { room, id: null, time_from: at!, time_to: fromMin(Math.min(toMin(at!) + 240, dayEnd)) },
                    )
                  }
                />
              </div>
            </div>
            <Legend />
          </div>
        ) : (
          <EmptyState icon="grid" title="Аудиторий пока нет" description="Добавьте корпуса и аудитории в справочниках — затем задайте окна на день." />
        )}

        <aside className="space-y-6">
          {selected ? (
            <LessonDetails key={selected.id} lesson={selected} data={data} onClose={() => setSelectedId(null)} onPlace={placeLesson} />
          ) : (
            <div className="rounded-xl border border-dashed border-input bg-card px-5 py-6 text-center text-sm text-muted-foreground">
              Выберите занятие в сетке или в списке ниже.
            </div>
          )}
          <section>
            <h2 className="mb-3 flex items-baseline gap-2 text-base font-bold">
              Не распределены <span className="text-[0.8125rem] font-medium text-muted-foreground tabular-nums">{data.unplaced.length}</span>
            </h2>
            {data.unplaced.length ? (
              <div className="space-y-2">
                {data.unplaced.map((l) => (
                  <div
                    key={l.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/lesson', String(l.id))
                      e.dataTransfer.setData('text/grab', '0')
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                    className={cn('cursor-grab rounded-xl active:cursor-grabbing', selectedId === l.id && 'ring-2 ring-foreground')}
                  >
                    <LessonCard
                      lesson={l}
                      action={
                        <Button variant="ghost" size="sm" className="-mt-1 -mr-2 h-7 px-2 text-link" onClick={() => setSelectedId(l.id)}>
                          Открыть
                        </Button>
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Все занятия распределены.</p>
            )}
          </section>
        </aside>
      </div>

      <WindowDialog draft={windowDraft} date={data.date} onClose={() => setWindowDraft(null)} />
    </div>
  )
}

/* ---------- сетка ---------- */

type TimelineProps = {
  sites: [string, GridRoom[]][]
  lessons: Lesson[]
  dayStart: number
  dayEnd: number
  step: number
  selectedId: number | null
  onSelect: (id: number) => void
  onDrop: (lessonId: number, roomId: number, start: string) => void
  onWindow: (room: GridRoom, w: GridWindow | null, at?: string) => void
}

const LABEL_W = 'w-34 shrink-0'

function Timeline({ sites, lessons, dayStart, dayEnd, ...rest }: TimelineProps) {
  const span = dayEnd - dayStart
  const hours = Array.from({ length: span / 60 }, (_, i) => dayStart + i * 60)
  const pct = (min: number) => `${((min - dayStart) / span) * 100}%`

  return (
    <div className="text-sm">
      <div className="flex border-b bg-muted/60 text-xs text-muted-foreground">
        <div className={cn(LABEL_W, 'px-4 py-2.5')}>Аудитория</div>
        <div className="relative flex-1">
          {hours.map((h) => (
            <span key={h} className="absolute top-2.5 pl-1.5 tabular-nums" style={{ left: pct(h) }}>
              {fromMin(h)}
            </span>
          ))}
        </div>
      </div>
      {sites.map(([site, rooms]) => (
        <div key={site}>
          <div className="flex items-center gap-2 border-b bg-muted/60 px-4 py-2 text-xs font-semibold">
            <Icon name="place" size={16} className="text-muted-foreground" />
            {site}
          </div>
          {rooms.map((room) => (
            <RoomRow key={room.id} room={room} lessons={lessons.filter((l) => l.room_id === room.id)} hours={hours} pct={pct} dayStart={dayStart} span={span} {...rest} />
          ))}
        </div>
      ))}
    </div>
  )
}

function RoomRow({
  room,
  lessons,
  hours,
  pct,
  dayStart,
  span,
  step,
  selectedId,
  onSelect,
  onDrop,
  onWindow,
}: Omit<TimelineProps, 'sites' | 'dayEnd'> & { room: GridRoom; hours: number[]; pct: (m: number) => string; span: number }) {
  const track = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)

  /** Минуты от позиции курсора, с шагом сетки; grab — где схватили блок (в минутах от его начала). */
  function snap(clientX: number, grabMin = 0) {
    const rect = track.current!.getBoundingClientRect()
    const min = ((clientX - rect.left) / rect.width) * span - grabMin
    const last = Math.floor((span - 1) / step)
    return dayStart + Math.max(0, Math.min(last, Math.round(min / step))) * step
  }

  return (
    <div className="flex border-b last:border-b-0">
      <div className={cn(LABEL_W, 'border-r px-4 py-3')}>
        <div className="font-semibold">{room.label}</div>
        <div className="text-xs text-muted-foreground">
          {room.capacity} мест{room.pc ? ` · ${room.pc} ПК` : ''}
        </div>
      </div>
      <div
        ref={track}
        className={cn('relative min-h-15 flex-1 bg-muted/70', over && 'outline-2 -outline-offset-2 outline-primary outline-dashed')}
        onDoubleClick={(e) => {
          if (e.target === e.currentTarget) onWindow(room, null, fromMin(snap(e.clientX)))
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          if (!over) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const id = Number(e.dataTransfer.getData('text/lesson'))
          const grabPx = Number(e.dataTransfer.getData('text/grab') || 0)
          if (!id) return
          const grabMin = (grabPx / track.current!.getBoundingClientRect().width) * span
          onDrop(id, room.id, fromMin(snap(e.clientX, grabMin)))
        }}
      >
        {room.windows.map((w) => (
          <button
            key={w.id}
            type="button"
            title={`Окно ${w.time_from}–${w.time_to}. Нажмите, чтобы изменить.`}
            aria-label={`${room.label}: окно ${w.time_from}–${w.time_to}`}
            className="absolute inset-y-0 bg-card transition-colors hover:bg-brand-subtle/50"
            style={{ left: pct(toMin(w.time_from)), width: `${((toMin(w.time_to) - toMin(w.time_from)) / span) * 100}%` }}
            onClick={() => onWindow(room, w)}
            onDoubleClick={(e) => e.stopPropagation()}
          />
        ))}
        {hours.map((h) => (
          <span key={h} aria-hidden className="pointer-events-none absolute inset-y-0 border-l" style={{ left: pct(h) }} />
        ))}
        {lessons.map((l) => {
          if (!l.start || !l.end) return null
          const from = toMin(l.start)
          const width = ((toMin(l.end) - from) / span) * 100
          return (
            <button
              key={l.id}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/lesson', String(l.id))
                e.dataTransfer.setData('text/grab', String(e.clientX - e.currentTarget.getBoundingClientRect().left))
                e.dataTransfer.effectAllowed = 'move'
              }}
              onClick={() => onSelect(l.id)}
              onDoubleClick={(e) => e.stopPropagation()}
              title={`${l.title}\n${l.school}, ${l.classes} (${l.participants} чел.)\n${l.start}–${l.end}`}
              aria-pressed={selectedId === l.id}
              className={cn(
                'absolute inset-y-1.5 z-10 cursor-grab overflow-hidden rounded-lg px-2 py-1.5 text-left text-white active:cursor-grabbing',
                l.status === 'conflict'
                  ? 'border-2 border-dashed border-status-conflict bg-status-conflict-bg text-status-conflict'
                  : l.is_manual
                    ? 'bg-blue'
                    : 'bg-primary',
                selectedId === l.id && 'ring-2 ring-foreground ring-offset-1',
              )}
              style={{ left: `calc(${pct(from)} + 1px)`, width: `calc(${width}% - 2px)` }}
            >
              <span className="block truncate text-xs font-semibold">{l.title}</span>
              <span className="block truncate text-[0.6875rem] opacity-90 tabular-nums">
                {l.start}–{l.end} · {l.school}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Legend() {
  const item = (swatch: string, label: string) => (
    <span className="inline-flex items-center gap-2">
      <span className={cn('size-3 rounded-[3px]', swatch)} />
      {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 border-t px-4 py-3 text-xs text-muted-foreground">
      {item('bg-primary', 'поставлено автоматически')}
      {item('bg-blue', 'поставлено вручную')}
      {item('border-2 border-dashed border-status-conflict bg-status-conflict-bg', 'конфликт')}
      {item('border bg-card', 'окно аудитории')}
      {item('bg-muted', 'аудитория закрыта')}
    </div>
  )
}

/* ---------- карточка занятия ---------- */

function LessonDetails({
  lesson: l,
  data,
  onClose,
  onPlace,
}: {
  lesson: Lesson
  data: Grid
  onClose: () => void
  onPlace: (l: Lesson, roomId: number, start: string) => Promise<void>
}) {
  const confirm = useConfirm()
  const [setTeacher, { isLoading: savingTeacher }] = api.usePlannerLessonsTeacherCreateMutation()
  const [unplace, { isLoading: unplacing }] = api.usePlannerLessonsUnplaceCreateMutation()
  const [remove, { isLoading: removing }] = api.usePlannerLessonsDestroyMutation()
  const room = data.rooms.find((r) => r.id === l.room_id)
  const [moveRoom, setMoveRoom] = useState(String(l.room_id ?? data.rooms[0]?.id ?? ''))
  const [moveAt, setMoveAt] = useState(l.start ?? '10:00')

  async function onTeacher(value: string) {
    try {
      const res = await setTeacher({ id: l.id, teacherChange: { teacher_id: value ? Number(value) : null } }).unwrap()
      if (res.errors.length) toast.error(`Нельзя: ${res.errors.join('; ')}`)
      else toast.success('Преподаватель назначен.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onDelete() {
    const yes = await confirm({ title: 'Удалить занятие из заявки?', description: `«${l.title}» исчезнет из заявки и сетки.`, confirmLabel: 'Удалить', danger: true })
    if (!yes) return
    try {
      await remove({ id: l.id }).unwrap()
      onClose()
      toast.success('Занятие удалено.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5" aria-label="Выбранное занятие">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-pretty">{l.title}</h2>
          <p className="text-[0.8125rem] text-muted-foreground">
            {l.school}
            {l.classes ? `, ${l.classes}` : ''} · {l.participants} чел.
          </p>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-2 size-8" aria-label="Закрыть" onClick={onClose}>
          <Icon name="close" size={18} />
        </Button>
      </div>

      <ul className="space-y-1.5 text-[0.8125rem]">
        <li className="flex items-center gap-2">
          <Icon name="clock" size={16} className="text-muted-foreground" />
          {l.date && l.start ? `${fmtShort(l.date)}, ${l.start}–${l.end} · ${l.duration} мин` : `Не поставлено · ${l.duration} мин`}
        </li>
        {room ? (
          <li className="flex items-center gap-2">
            <Icon name="place" size={16} className="text-muted-foreground" />
            {room.label} · {room.site}
          </li>
        ) : null}
        {room || l.needs_pc ? (
          <li className="flex items-center gap-2">
            <Icon name="documents" size={16} className="text-muted-foreground" />
            {[room ? `${room.capacity} мест` : null, room?.pc ? `${room.pc} ПК` : null, l.needs_pc ? 'нужны ПК' : null].filter(Boolean).join(' · ')}
          </li>
        ) : null}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={l.status}>{l.status_display.charAt(0).toUpperCase() + l.status_display.slice(1)}</StatusBadge>
        {l.room_id ? <span className="text-xs text-muted-foreground">{l.is_manual ? 'вручную' : 'автоматически'}</span> : null}
      </div>
      {l.reason ? <p className="text-xs text-status-conflict text-pretty">{l.reason}</p> : null}

      <div className="grid gap-1.5">
        <label htmlFor={`teacher-${l.id}`} className="text-[0.8125rem] font-semibold">
          Преподаватель
        </label>
        <NativeSelect
          id={`teacher-${l.id}`}
          placeholder="— не назначен —"
          options={data.teachers.map((t) => ({ value: String(t.id), label: t.name }))}
          value={String(l.teacher_id ?? '')}
          disabled={savingTeacher}
          onChange={(e) => onTeacher(e.target.value)}
        />
      </div>

      {/* Перенос без мыши: тот же запрос, что и перетаскивание. */}
      <details className="group rounded-lg border px-3 py-2">
        <summary className="cursor-pointer text-[0.8125rem] font-semibold select-none">{l.room_id ? 'Перенести' : 'Поставить'} на {fmtShort(data.date)}</summary>
        <div className="mt-3 grid gap-2">
          <NativeSelect aria-label="Аудитория" options={data.rooms.map((r) => ({ value: String(r.id), label: `${r.label} · ${r.site}` }))} value={moveRoom} onChange={(e) => setMoveRoom(e.target.value)} />
          <div className="flex gap-2">
            <Input type="time" aria-label="Начало" step={data.grid_step_min * 60} value={moveAt} onChange={(e) => setMoveAt(e.target.value)} />
            <Button variant="outline" disabled={!moveRoom || !moveAt} onClick={() => onPlace(l, Number(moveRoom), moveAt)}>
              ОК
            </Button>
          </div>
        </div>
      </details>

      <div className="grid gap-2">
        <Button variant="outline" asChild>
          <Link to={`/requests/${l.request_id}`}>
            <Icon name="documents" size={18} />
            Открыть заявку №{l.request_id}
          </Link>
        </Button>
        {l.room_id ? (
          <Button
            variant="outline"
            disabled={unplacing}
            onClick={async () => {
              try {
                await unplace({ id: l.id }).unwrap()
                toast.success('Занятие снято с сетки.')
              } catch (e) {
                toast.error(errorMessage(e))
              }
            }}
          >
            <Icon name="close" size={18} />
            Снять с сетки
          </Button>
        ) : null}
        <Button variant="ghost" className="text-brand-foreground hover:text-brand-foreground" disabled={removing} onClick={onDelete}>
          <Icon name="trash" size={18} />
          Удалить занятие
        </Button>
      </div>
    </section>
  )
}
