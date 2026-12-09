import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { api, type ImportApplied, type ImportPreviewRead, type ImportRow, type ImportUpload } from '@/api/generated'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, Field, Panel } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtStamp, plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { EventSelect, Pill, TableCard, TD, TH, TR, type Tone } from './shared'

const BACK = (
  <Link to="/participants" className="inline-flex items-center gap-1 text-[0.8125rem] text-muted-foreground hover:text-foreground">
    <Icon name="back" size={16} />
    Участники
  </Link>
)

export function ImportPage() {
  const { id } = useParams()
  return id ? <PreviewStep id={Number(id)} /> : <UploadStep />
}

// ---------- Шаг 1: файл ----------

function UploadStep() {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [event, setEvent] = useState('')
  const [drag, setDrag] = useState(false)
  const [upload, { isLoading }] = api.useRegistryImportsCreateMutation()
  const history = api.useRegistryImportsListQuery()

  async function send(file: File | undefined) {
    if (!file) return
    const body = new FormData()
    body.append('file', file)
    if (event) body.append('event_id', event)
    try {
      // multipart: генератор описывает тело как объект, а fetch отправит FormData как есть.
      const r = await upload({ importUpload: body as unknown as ImportUpload }).unwrap()
      navigate(`/participants/import/${r.batch.id}`)
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось прочитать файл.'))
    }
  }

  return (
    <div>
      <PageHeader eyebrow={BACK} title="Загрузка таблицы участников" description="Сначала покажем, что получится, — база изменится только после подтверждения." />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="1. Таблица">
          <div className="grid gap-5">
            <Field label="Мероприятие" help="Если выбрать, участники и их результаты привяжутся к нему — из них потом печатаются дипломы.">
              {(fid) => <EventSelect id={fid} value={event} onChange={setEvent} placeholder="Без мероприятия — только реестр" />}
            </Field>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                void send(e.dataTransfer.files[0])
              }}
              disabled={isLoading}
              className={cn(
                'flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
                drag ? 'border-brand bg-brand-subtle' : 'border-input hover:bg-muted/60',
              )}
            >
              <Icon name="upload" size={32} className="text-muted-foreground" />
              <span className="font-semibold">{isLoading ? 'Читаем файл…' : 'Перетащите файл сюда или нажмите, чтобы выбрать'}</span>
              <span className="text-[0.8125rem] text-muted-foreground">.xlsx или .csv, до 10 МБ</span>
            </button>
            <input ref={input} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => void send(e.target.files?.[0])} />
          </div>
        </Panel>

        <Panel title="Какие колонки нужны">
          <ul className="space-y-2 text-[0.8125rem]">
            <li>
              <b>ФИО</b> — одной колонкой или три: Фамилия, Имя, Отчество
            </li>
            <li>
              <b>Школа</b> — «Школа № 1535» и «школа №1535» считаются одной
            </li>
            <li>
              <b>Класс</b> — «10 а», «10-А», «10A» превратятся в «10А»
            </li>
            <li className="text-muted-foreground">
              Необязательно: Дата рождения, Команда, Тематика, Статус_награда, Баллы, Наставник — как в таблице для дипломов
            </li>
          </ul>
          <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Один человек = ФИО + школа. Если класс в новой таблице другой, новая запись не создаётся — участник отмечается для проверки.
          </p>
        </Panel>
      </div>

      <h2 className="mt-10 mb-3 text-base font-bold">Прошлые загрузки</h2>
      {history.isLoading ? (
        <Skeleton className="h-32 rounded-xl" />
      ) : !history.data?.length ? (
        <p className="text-muted-foreground">Загрузок ещё не было.</p>
      ) : (
        <TableCard minWidth={760}>
          <thead>
            <tr className="border-b">
              <th className={TH}>Файл</th>
              <th className={TH}>Мероприятие</th>
              <th className={cn(TH, 'w-40')}>Когда, кто</th>
              <th className={cn(TH, 'w-56')}>Итог</th>
            </tr>
          </thead>
          <tbody>
            {history.data.map((b) => (
              <tr key={b.id} className={TR}>
                <td className={TD}>
                  {b.status === 'preview' ? (
                    <Link to={`/participants/import/${b.id}`} className="font-semibold hover:underline">
                      {b.file_name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{b.file_name}</span>
                  )}
                </td>
                <td className={TD}>{b.event?.title ?? <span className="text-muted-foreground">—</span>}</td>
                <td className={cn(TD, 'text-[0.8125rem] text-muted-foreground')}>
                  {fmtStamp(b.created_at)}
                  <br />
                  {b.created_by}
                </td>
                <td className={cn(TD, 'text-[0.8125rem]')}>
                  {b.status === 'applied' ? (
                    <span>
                      новых {(b.stats as ImportApplied).created ?? 0}, на проверку {(b.stats as ImportApplied).review ?? 0}
                    </span>
                  ) : b.status === 'cancelled' ? (
                    <Pill>Отменён</Pill>
                  ) : (
                    <Pill tone="pending">Ждёт подтверждения</Pill>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
    </div>
  )
}

// ---------- Шаг 2: предпросмотр ----------

const STATUS: Record<ImportRow['status'], { label: string; tone: Tone; hint: string }> = {
  new: { label: 'Новый', tone: 'assigned', hint: 'будут добавлены' },
  existing: { label: 'Уже есть', tone: 'neutral', hint: 'не дублируются' },
  review: { label: 'Проверить', tone: 'pending', hint: 'класс отличается' },
  duplicate: { label: 'Повтор', tone: 'repeat', hint: 'дважды в файле' },
  error: { label: 'Ошибка', tone: 'conflict', hint: 'будут пропущены' },
}
const ORDER: ImportRow['status'][] = ['new', 'existing', 'review', 'duplicate', 'error']

function PreviewStep({ id }: { id: number }) {
  const q = api.useRegistryImportsRetrieveQuery({ id })
  if (q.isError) return <ErrorState onRetry={q.refetch} />
  if (!q.data) return <Skeleton className="h-96 rounded-xl" />
  return <Preview data={q.data} />
}

function Preview({ data }: { data: ImportPreviewRead }) {
  const navigate = useNavigate()
  const [show, setShow] = useState<ImportRow['status'] | ''>('')
  const [result, setResult] = useState<ImportApplied | null>(null)
  const [apply, { isLoading: applying }] = api.useRegistryImportsApplyCreateMutation()
  const [cancel, { isLoading: cancelling }] = api.useRegistryImportsCancelCreateMutation()
  const { batch, stats } = data
  const rows = show ? data.rows.filter((r) => r.status === show) : data.rows
  const done = batch.status !== 'preview'

  async function onApply() {
    try {
      setResult(await apply({ id: batch.id }).unwrap())
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onCancel() {
    try {
      await cancel({ id: batch.id }).unwrap()
      toast.success('Загрузка отменена, данные файла удалены')
      navigate('/participants/import')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  if (result) return <Applied result={result} batchEvent={batch.event?.title} />

  return (
    <div>
      <PageHeader
        eyebrow={BACK}
        title={batch.file_name}
        description={
          <>
            Распознаны колонки: {data.columns.join(', ')}.{batch.event ? ` Мероприятие: «${batch.event.title}».` : ''}
          </>
        }
        actions={
          done ? (
            <Pill>{batch.status === 'applied' ? 'Уже применён' : 'Отменён'}</Pill>
          ) : (
            <>
              <Button variant="outline" onClick={onCancel} disabled={cancelling || applying}>
                Отменить
              </Button>
              <Button onClick={onApply} disabled={applying || stats.new + stats.existing + stats.review === 0}>
                <Icon name="check" size={18} />
                {applying ? 'Применяем…' : `Добавить ${stats.new} ${plural(stats.new, 'участника', 'участников', 'участников')}`}
              </Button>
            </>
          )
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {ORDER.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setShow(show === s ? '' : s)}
            aria-pressed={show === s}
            className={cn('rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/60', show === s && 'border-foreground')}
          >
            <Pill tone={STATUS[s].tone}>{STATUS[s].label}</Pill>
            <p className="mt-2 text-2xl font-bold tabular-nums">{stats[s]}</p>
            <p className="text-xs text-muted-foreground">{STATUS[s].hint}</p>
          </button>
        ))}
      </div>
      {stats.new_schools ? (
        <p className="mb-4 text-[0.8125rem] text-muted-foreground">
          Новых школ в справочнике: {stats.new_schools} — они добавятся при подтверждении.
        </p>
      ) : null}

      {!rows.length ? (
        <EmptyState title="Таких строк нет" />
      ) : (
        <TableCard minWidth={980}>
          <thead>
            <tr className="border-b">
              <th className={cn(TH, 'w-16')}>Строка</th>
              <th className={TH}>ФИО</th>
              <th className={TH}>Школа</th>
              <th className={cn(TH, 'w-20')}>Класс</th>
              <th className={TH}>Результат</th>
              <th className={cn(TH, 'w-72')}>Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.row} className={TR}>
                <td className={cn(TD, 'text-muted-foreground tabular-nums')}>{r.row}</td>
                <td className={TD}>{[r.last_name, r.first_name, r.middle_name].filter(Boolean).join(' ') || <span className="text-muted-foreground">—</span>}</td>
                <td className={TD}>
                  {r.school || '—'}
                  {r.school_new && r.status !== 'error' ? <span className="ml-1 text-xs text-muted-foreground">(новая)</span> : null}
                </td>
                <td className={cn(TD, 'tabular-nums')}>{r.school_class || r.school_class_raw || '—'}</td>
                <td className={cn(TD, 'text-[0.8125rem] text-muted-foreground')}>{[r.award, r.team, r.score && `${r.score} б.`].filter(Boolean).join(' · ') || '—'}</td>
                <td className={TD}>
                  <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
                  {r.message ? <p className="mt-1 text-xs text-muted-foreground">{r.message}</p> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
    </div>
  )
}

function Applied({ result, batchEvent }: { result: ImportApplied; batchEvent?: string }) {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <Icon name="success" size={32} className="mx-auto text-status-assigned" />
      <h1 className="mt-4 text-[1.75rem] font-bold">Таблица загружена</h1>
      <p className="mt-2 text-muted-foreground">
        Новых участников: <b className="text-foreground">{result.created}</b>
        {result.review ? `, отмечено для проверки: ${result.review}` : ''}
        {result.skipped ? `, пропущено строк: ${result.skipped}` : ''}
        {result.schools_created ? `, новых школ: ${result.schools_created}` : ''}.
        {batchEvent ? ` Привязано к «${batchEvent}»: ${result.participations}.` : ''}
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="outline" asChild>
          <Link to="/participants/import">Загрузить ещё</Link>
        </Button>
        <Button asChild>
          <Link to={result.review ? '/participants?filter=review' : '/participants'}>{result.review ? 'К проверке' : 'К участникам'}</Link>
        </Button>
      </div>
    </div>
  )
}
