import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { api, type Lesson, type RequestDay, type RequestDetail } from '@/api/generated'
import { useConfirm } from '@/components/patterns/confirm'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, FormErrors, NativeSelect, NO_ERRORS, Panel, readErrors, SchemaField, type ApiFormErrors, type FieldValue } from '@/components/patterns/form'
import { RequestStatusBadge, StatusBadge } from '@/components/patterns/status-badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { fmtDate, fmtShort, fmtStamp } from '@/lib/format'
import { Icon, type IconName } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { DaysEditor } from './days-editor'

export function RequestPage() {
  const id = Number(useParams().id)
  const query = api.usePlannerRequestRetrieveQuery({ id }, { skip: !Number.isFinite(id) })

  if (query.isError) {
    const notFound = (query.error as { status?: number }).status === 404
    return notFound ? (
      <EmptyState icon="requests" title="Заявка не найдена" description="Возможно, её удалили или номер набран с ошибкой." action={<BackLink />} />
    ) : (
      <ErrorState onRetry={query.refetch} />
    )
  }
  if (!query.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-2/3 rounded-lg" />
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem] [&>*]:min-w-0">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    )
  return <RequestView req={query.data} />
}

function BackLink({ status }: { status?: string }) {
  return (
    <Link to={status ? `/requests?status=${status}` : '/requests'} className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground">
      <Icon name="back" size={16} />
      Заявки
    </Link>
  )
}

function RequestView({ req }: { req: RequestDetail }) {
  const values = req.edit_values
  return (
    <div>
      <header className="space-y-1 pb-6">
        <BackLink status={req.status} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-balance">
            Заявка №{req.id} · {req.school}
          </h1>
          <RequestStatusBadge status={req.status} />
          {req.is_distributed ? <StatusBadge status="assigned">Распределена</StatusBadge> : null}
        </div>
        <p className="text-[0.8125rem] text-muted-foreground">
          Подана {fmtStamp(req.created_at)} {req.source === 'form' ? 'через форму' : 'сотрудником'}
          {req.event ? ` · мероприятие «${req.event}»` : ''}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] [&>*]:min-w-0">
        <div className="space-y-6">
          <LessonsPanel req={req} />
          <EditPanel key={`${req.id}-${req.days.map((d) => d.id).join('.')}`} req={req} />
        </div>
        <aside className="space-y-6">
          <DecisionPanel req={req} />
          <Panel
            title={
              <span className="inline-flex items-center gap-2">
                <Icon name="clock" size={18} className="text-muted-foreground" />
                Доступные дни
              </span>
            }
          >
            {req.days.length ? (
              <ul className="space-y-1.5 text-sm">
                {req.days.map((d) => (
                  <li key={d.id ?? d.date} className="flex justify-between gap-3">
                    <span className="font-semibold">{fmtDate(d.date)}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {d.time_from}–{d.time_to}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Дни не указаны.</p>
            )}
            {req.event_id ? <p className="mt-3 text-xs text-muted-foreground">Заявка на мероприятие: дата задаётся в карточке мероприятия.</p> : null}
          </Panel>
          <Panel title="Контакт">
            <div className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">{String(values.contact_name ?? '') || '—'}</p>
                {values.contact_position ? <p className="text-muted-foreground">{String(values.contact_position)}</p> : null}
              </div>
              <div className="space-y-1">
                {values.phone ? (
                  <ContactLink icon="phone" href={`tel:${String(values.phone).replace(/[^\d+]/g, '')}`}>
                    {String(values.phone)}
                  </ContactLink>
                ) : null}
                {values.email ? (
                  <ContactLink icon="send" href={`mailto:${String(values.email)}`}>
                    {String(values.email)}
                  </ContactLink>
                ) : null}
              </div>
              {req.school_id ? (
                <Link to={`/catalog/school/${req.school_id}`} className="inline-block text-[0.8125rem] font-semibold text-link hover:underline">
                  {req.school} в справочнике
                </Link>
              ) : (
                <p className="text-xs text-muted-foreground">Школы пока нет в справочнике — она добавится при принятии заявки.</p>
              )}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}

function ContactLink({ icon, href, children }: { icon: IconName; href: string; children: ReactNode }) {
  return (
    <a href={href} className="flex items-center gap-2 text-link hover:underline">
      <Icon name={icon} size={16} />
      {children}
    </a>
  )
}

/* ---------- Занятия ---------- */

function LessonsPanel({ req }: { req: RequestDetail }) {
  const assigned = req.lessons.filter((l) => l.status === 'assigned').length
  const [masterClass, setMasterClass] = useState('')
  const [add, { isLoading: adding }] = api.usePlannerRequestsLessonsCreateMutation()

  async function onAdd() {
    if (!masterClass) return
    try {
      await add({ id: req.id, addLesson: { master_class_id: Number(masterClass) } }).unwrap()
      setMasterClass('')
      toast.success('Мастер-класс добавлен в заявку.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Panel title="Занятия" aside={req.lessons.length ? `${assigned} из ${req.lessons.length} назначено` : undefined} bodyClassName="px-0 pb-0">
      {req.lessons.length ? (
        <div className="overflow-x-auto">
          <table className="stack w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-y text-left text-xs font-semibold text-muted-foreground">
                <th className="px-6 py-2.5">Мастер-класс</th>
                <th className="px-3 py-2.5">Когда и где</th>
                <th className="px-3 py-2.5">Преподаватель</th>
                <th className="px-3 py-2.5">Статус</th>
                <th className="w-28 px-6 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {req.lessons.map((l) => (
                <LessonRow key={l.id} lesson={l} canToggleRepeat={!req.allow_repeat} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 pb-4 text-sm text-muted-foreground">В заявке нет мастер-классов.</p>
      )}
      {req.addable_master_classes.length ? (
        <div className="flex flex-wrap gap-2 border-t px-6 py-4">
          <NativeSelect
            aria-label="Мастер-класс для добавления"
            className="min-w-60 flex-1"
            placeholder="Добавить мастер-класс…"
            options={req.addable_master_classes}
            value={masterClass}
            onChange={(e) => setMasterClass(e.target.value)}
          />
          <Button variant="outline" onClick={onAdd} disabled={!masterClass || adding}>
            <Icon name="plus" size={18} />
            Добавить
          </Button>
        </div>
      ) : null}
    </Panel>
  )
}

function LessonRow({ lesson: l, canToggleRepeat }: { lesson: Lesson; canToggleRepeat: boolean }) {
  const confirm = useConfirm()
  const [unplace, { isLoading: unplacing }] = api.usePlannerLessonsUnplaceCreateMutation()
  const [toggle, { isLoading: toggling }] = api.usePlannerLessonsToggleRepeatCreateMutation()
  const [remove, { isLoading: removing }] = api.usePlannerLessonsDestroyMutation()
  const busy = unplacing || toggling || removing

  const run = async (p: Promise<unknown>, ok?: string) => {
    try {
      await p
      if (ok) toast.success(ok)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onDelete() {
    const yes = await confirm({
      title: 'Удалить занятие из заявки?',
      description: `«${l.title}» исчезнет из заявки и расписания. Вернуть можно, добавив мастер-класс заново.`,
      confirmLabel: 'Удалить',
      danger: true,
    })
    if (yes) await run(remove({ id: l.id }).unwrap(), 'Занятие удалено.')
  }

  return (
    <tr className="border-b align-top last:border-0">
      <td className="px-6 py-3">
        <div className="font-semibold">{l.title}</div>
        <div className="text-xs text-muted-foreground">
          {l.duration} мин{l.needs_pc ? ' · нужны ПК' : ''}
        </div>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        {l.date && l.room ? (
          <>
            <Link to={`/grid?date=${l.date}`} className="font-semibold hover:underline">
              {fmtShort(l.date)}, {l.start}–{l.end}
            </Link>
            <div className="text-xs text-muted-foreground">
              {l.room}
              {l.site ? ` · ${l.site}` : ''}
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">не поставлено</span>
        )}
      </td>
      <td className="px-3 py-3">{l.teacher || <span className="text-muted-foreground">—</span>}</td>
      <td className="max-w-64 px-3 py-3">
        <StatusBadge status={l.status}>{capitalize(l.status_display)}</StatusBadge>
        {l.reason ? (
          <p className="mt-1 text-xs text-status-conflict text-pretty">{l.reason}</p>
        ) : l.room ? (
          <p className="mt-1 text-xs text-muted-foreground">{l.is_manual ? 'вручную' : 'автоматически'}</p>
        ) : null}
        {l.allow_repeat ? <p className="mt-1 text-xs text-muted-foreground">повтор разрешён</p> : null}
      </td>
      <td className="px-6 py-3">
        <div className="flex justify-end gap-1">
          {canToggleRepeat && (l.status === 'repeat' || l.allow_repeat) ? (
            <RowAction
              icon={l.allow_repeat ? 'undo' : 'check'}
              label={l.allow_repeat ? 'Снова проверять повтор' : 'Разрешить повтор'}
              disabled={busy}
              onClick={() => run(toggle({ id: l.id }).unwrap(), l.allow_repeat ? 'Повтор снова проверяется.' : 'Повтор разрешён.')}
            />
          ) : null}
          {l.room ? <RowAction icon="close" label="Снять с расписания" disabled={busy} onClick={() => run(unplace({ id: l.id }).unwrap(), 'Занятие снято с расписания.')} /> : null}
          <RowAction icon="trash" label="Удалить из заявки" disabled={busy} onClick={onDelete} danger />
        </div>
      </td>
    </tr>
  )
}

function RowAction({ icon, label, onClick, disabled, danger }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className={cn('size-8 text-muted-foreground', danger ? 'hover:text-destructive' : 'hover:text-foreground')}
        >
          <Icon name={icon} size={18} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* ---------- Решение ---------- */

function DecisionPanel({ req }: { req: RequestDetail }) {
  const confirm = useConfirm()
  const [school, setSchool] = useState(req.accept_school_id)
  const [accept, { isLoading: accepting }] = api.usePlannerRequestsAcceptCreateMutation()
  const [reject, { isLoading: rejecting }] = api.usePlannerRequestsRejectCreateMutation()
  const [distribute, { isLoading: distributing }] = api.usePlannerRequestsDistributeCreateMutation()
  const busy = accepting || rejecting || distributing

  const run = async (p: Promise<RequestDetail>, ok: string) => {
    try {
      await p
      toast.success(ok)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onReject() {
    const yes = await confirm({
      title: 'Отклонить заявку?',
      description: req.status === 'accepted' ? 'Её занятия будут сняты с расписания.' : 'Школа останется в списке заявок со статусом «Отклонена».',
      confirmLabel: 'Отклонить',
      danger: true,
    })
    if (yes) await run(reject({ id: req.id }).unwrap(), 'Заявка отклонена.')
  }

  const onAccept = () => run(accept({ id: req.id, accept: { school_id: school ? Number(school) : null } }).unwrap(), 'Заявка принята.')

  return (
    <Panel title="Решение">
      {req.status === 'new' ? (
        <div className="space-y-4">
          {!req.school_id ? (
            <div className="grid gap-1.5">
              <label htmlFor="accept-school" className="text-[0.8125rem] font-semibold">
                Школа в справочнике
              </label>
              <NativeSelect id="accept-school" options={req.schools} placeholder="— добавить новую из заявки —" value={school} onChange={(e) => setSchool(e.target.value)} />
              <p className="text-xs text-muted-foreground text-pretty">
                Из заявки: «{req.school}»{req.classes ? `, классы ${req.classes}` : ''}. Если школы нет в справочнике, она и её классы добавятся при принятии.
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onAccept} disabled={busy}>
              <Icon name="check" size={18} />
              Принять
            </Button>
            <Button variant="outline" onClick={onReject} disabled={busy}>
              <Icon name="close" size={18} />
              Отклонить
            </Button>
          </div>
        </div>
      ) : req.status === 'accepted' ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground text-pretty">
            Распределение поставит занятия в свободные окна аудиторий с учётом перерывов и оборудования.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run(distribute({ id: req.id }).unwrap(), 'Заявка распределена.')} disabled={busy}>
              <Icon name="distribute" size={18} />
              {distributing ? 'Распределяем…' : 'Распределить'}
            </Button>
            <Button variant="outline" onClick={onReject} disabled={busy}>
              <Icon name="close" size={18} />
              Отклонить
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Заявка отклонена.</p>
          <Button variant="outline" onClick={onAccept} disabled={busy}>
            <Icon name="undo" size={18} />
            Всё-таки принять
          </Button>
        </div>
      )}
    </Panel>
  )
}

/* ---------- Данные заявки ---------- */

const WIDE = new Set(['classes', 'comment', 'allow_repeat', 'school_name'])

function EditPanel({ req }: { req: RequestDetail }) {
  const [values, setValues] = useState<Record<string, FieldValue>>(req.edit_values)
  const [days, setDays] = useState<RequestDay[]>(req.days)
  const [errors, setErrors] = useState<ApiFormErrors>(NO_ERRORS)
  const [save, { isLoading: saving }] = api.usePlannerRequestsPartialUpdateMutation()

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await save({ id: req.id, patchedRequestUpdate: { values, ...(req.event_id ? {} : { days }) } }).unwrap()
      setErrors(NO_ERRORS)
      toast.success('Изменения сохранены.')
    } catch (err) {
      const parsed = readErrors(err)
      setErrors(parsed)
      toast.error(parsed.detail ?? 'Не удалось сохранить.')
    }
  }

  return (
    <Panel title="Данные заявки">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormErrors errors={errors.nonField} />
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
          {req.edit_fields.map((f) => (
            <SchemaField
              key={f.name}
              field={f}
              value={values[f.name]}
              error={errors.fields[f.name]}
              onChange={(v) => setValues((prev) => ({ ...prev, [f.name]: v }))}
              className={WIDE.has(f.name) || f.type === 'textarea' || f.type === 'multiselect' ? 'sm:col-span-2' : undefined}
            />
          ))}
        </div>
        {!req.event_id ? (
          <div className="space-y-3 border-t pt-5">
            <h3 className="text-sm font-bold">Доступные дни</h3>
            <DaysEditor days={days} onChange={setDays} rowErrors={errors.rows} formErrors={errors.nonForm} />
          </div>
        ) : null}
        <div className="flex justify-end border-t pt-5">
          <Button type="submit" disabled={saving}>
            {saving ? 'Сохраняем…' : 'Сохранить'}
          </Button>
        </div>
      </form>
    </Panel>
  )
}
