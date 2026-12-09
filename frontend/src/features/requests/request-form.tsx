import { useState, type ReactNode } from 'react'

import type { RequestCreate, RequestFormOptions } from '@/api/generated'
import { Checkbox, Field, FormErrors, NativeSelect, NO_ERRORS, readErrors, type ApiFormErrors } from '@/components/patterns/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DaysEditor, EMPTY_DAY, type DayRow } from './days-editor'

type Kind = 'event' | 'master_classes'

type State = {
  kind: Kind
  event: string
  event_master_classes: number[]
  master_classes: number[]
  school: string
  school_name: string
  classes_text: string
  participants: string
  site: string
  contact_name: string
  contact_position: string
  phone: string
  email: string
  comment: string
  consent: boolean
  accept_now: boolean
}

const INITIAL: State = {
  kind: 'event',
  event: '',
  event_master_classes: [],
  master_classes: [],
  school: '',
  school_name: '',
  classes_text: '',
  participants: '',
  site: '',
  contact_name: '',
  contact_position: '',
  phone: '',
  email: '',
  comment: '',
  consent: false,
  accept_now: true,
}

/**
 * Заявка на мастер-классы: одна форма для школы (public) и сотрудника (staff).
 * Валидирует бэкенд — те же Django-формы, что у старой HTML-версии; здесь только раскладка ошибок.
 */
export function RequestForm({
  options,
  mode,
  submit,
  submitLabel,
  footnote,
}: {
  options: RequestFormOptions
  mode: 'public' | 'staff'
  submit: (payload: RequestCreate) => Promise<unknown>
  submitLabel: string
  footnote?: ReactNode
}) {
  const [s, setS] = useState<State>(() => ({ ...INITIAL, kind: options.events.length ? 'event' : 'master_classes' }))
  const [days, setDays] = useState<DayRow[]>([{ ...EMPTY_DAY }])
  const [errors, setErrors] = useState<ApiFormErrors>(NO_ERRORS)
  const [pending, setPending] = useState(false)
  const set = <K extends keyof State>(k: K, v: State[K]) => setS((prev) => ({ ...prev, [k]: v }))
  const err = (name: string) => errors.fields[name]

  const event = options.events.find((e) => String(e.id) === s.event)
  const school = options.schools.find((x) => String(x.id) === s.school)
  const mcById = new Map(options.master_classes.map((m) => [m.id, m]))

  function chooseEvent(id: string) {
    const ev = options.events.find((e) => String(e.id) === id)
    setS((prev) => ({ ...prev, event: id, event_master_classes: ev ? [...ev.master_class_ids] : [] }))
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    const payload: RequestCreate = {
      kind: s.kind,
      event: s.kind === 'event' && s.event ? Number(s.event) : null,
      event_master_classes: s.kind === 'event' ? s.event_master_classes : [],
      master_classes: s.kind === 'master_classes' ? s.master_classes : [],
      school: s.school ? Number(s.school) : null,
      school_name: s.school ? '' : s.school_name,
      classes_text: s.classes_text,
      participants: s.participants === '' ? null : Number(s.participants),
      site: s.site,
      contact_name: s.contact_name,
      contact_position: s.contact_position,
      phone: s.phone,
      email: s.email,
      comment: s.comment,
      ...(mode === 'public' ? { consent: s.consent } : { accept_now: s.accept_now }),
      days: s.kind === 'master_classes' ? days.filter((d) => d.date || d.id) : [],
    }
    try {
      await submit(payload)
      setErrors(NO_ERRORS)
    } catch (error) {
      const parsed = readErrors(error)
      setErrors(parsed)
      // Ошибка может быть ниже экрана — поднимаемся к первой.
      requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') ?? document.querySelector('[role="alert"]'))?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    } finally {
      setPending(false)
    }
  }

  const n = (k: Kind) => (k === s.kind ? 'border-primary bg-brand-subtle' : 'bg-card hover:bg-muted/60')

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormErrors errors={[errors.detail, ...errors.nonField].filter((x): x is string => Boolean(x))} />

      <Step n={1} title="На что заявка">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="На что заявка">
          <KindCard
            checked={s.kind === 'event'}
            onSelect={() => set('kind', 'event')}
            className={n('event')}
            title="Мероприятие"
            text={options.events.length ? 'Готовая программа на конкретную дату: день инженера, интенсив' : 'Ближайших мероприятий пока нет'}
            disabled={!options.events.length}
          />
          <KindCard
            checked={s.kind === 'master_classes'}
            onSelect={() => set('kind', 'master_classes')}
            className={n('master_classes')}
            title="Отдельные мастер-классы"
            text="Выберите мастер-классы и удобные дни — мы подберём время"
          />
        </div>

        {s.kind === 'event' ? (
          <div className="grid gap-4">
            <Field label="Мероприятие" required error={err('event')}>
              {(id, d) => (
                <NativeSelect
                  id={id}
                  aria-describedby={d}
                  aria-invalid={Boolean(err('event'))}
                  placeholder="— выберите мероприятие —"
                  options={options.events.map((e) => ({ value: String(e.id), label: `${e.title} · ${fmtDate(e.date)}, ${e.time_from}–${e.time_to}` }))}
                  value={s.event}
                  onChange={(e) => chooseEvent(e.target.value)}
                />
              )}
            </Field>
            {event ? (
              <CheckList
                legend="Мастер-классы мероприятия"
                help="Лишние можно снять."
                error={err('event_master_classes')}
                items={event.master_class_ids.map((id) => mcById.get(id)).filter((m) => m !== undefined)}
                selected={s.event_master_classes}
                onChange={(v) => set('event_master_classes', v)}
              />
            ) : null}
          </div>
        ) : (
          <CheckList
            legend="Мастер-классы"
            error={err('master_classes')}
            items={options.master_classes}
            selected={s.master_classes}
            onChange={(v) => set('master_classes', v)}
          />
        )}
      </Step>

      <Step n={2} title="Школа и класс">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Школа" error={err('school')} className="sm:col-span-2">
            {(id, d) => (
              <NativeSelect
                id={id}
                aria-describedby={d}
                placeholder="— нет в списке, введу вручную —"
                options={options.schools.map((x) => ({ value: String(x.id), label: x.name }))}
                value={s.school}
                onChange={(e) => set('school', e.target.value)}
              />
            )}
          </Field>
          {!s.school ? (
            <TextField label="Название школы" required className="sm:col-span-2" value={s.school_name} onChange={(v) => set('school_name', v)} error={err('school_name')} />
          ) : null}
          <TextField
            label="Классы"
            required
            help={school?.classes.length ? `В справочнике: ${school.classes.join(', ')}` : 'Например: 9а, 9б'}
            value={s.classes_text}
            onChange={(v) => set('classes_text', v)}
            error={err('classes_text')}
          />
          <TextField
            label="Количество учеников"
            required
            type="number"
            help="Может быть меньше класса."
            value={s.participants}
            onChange={(v) => set('participants', v)}
            error={err('participants')}
          />
          <Field label="Площадка" error={err('site')} className="sm:col-span-2">
            {(id, d) => <NativeSelect id={id} aria-describedby={d} options={options.sites} placeholder="любая" value={s.site} onChange={(e) => set('site', e.target.value)} />}
          </Field>
        </div>
      </Step>

      {s.kind === 'master_classes' ? (
        <Step n={3} title="Доступные дни" description="Когда класс может приехать. Чем больше вариантов, тем проще подобрать время.">
          <DaysEditor days={days} onChange={setDays} rowErrors={errors.rows} formErrors={errors.nonForm} />
        </Step>
      ) : null}

      <Step n={s.kind === 'master_classes' ? 4 : 3} title="Контактное лицо">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="ФИО" required value={s.contact_name} onChange={(v) => set('contact_name', v)} error={err('contact_name')} autoComplete="name" />
          <TextField
            label="Должность"
            required
            help="Например, классный руководитель"
            value={s.contact_position}
            onChange={(v) => set('contact_position', v)}
            error={err('contact_position')}
          />
          <TextField label="Телефон" required type="tel" value={s.phone} onChange={(v) => set('phone', v)} error={err('phone')} autoComplete="tel" />
          <TextField label="Email" type="email" value={s.email} onChange={(v) => set('email', v)} error={err('email')} autoComplete="email" />
          <Field label="Комментарий" error={err('comment')} className="sm:col-span-2">
            {(id, d) => <Textarea id={id} aria-describedby={d} rows={3} className="bg-card" value={s.comment} onChange={(e) => set('comment', e.target.value)} />}
          </Field>
        </div>
      </Step>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-6 py-5">
        <div className="grid gap-1">
          {mode === 'public' ? (
            <>
              <Checkbox label="Согласен(на) на обработку персональных данных" checked={s.consent} onChange={(e) => set('consent', e.target.checked)} />
              {err('consent') ? <p className="pl-7 text-xs text-destructive">{err('consent')!.join(' ')}</p> : null}
            </>
          ) : (
            <Checkbox label="Сразу принять заявку" checked={s.accept_now} onChange={(e) => set('accept_now', e.target.checked)} />
          )}
          {footnote}
        </div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? 'Отправляем…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

function Step({ n, title, description, children }: { n: number; title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-6 max-sm:p-4">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-[0.8125rem] font-bold text-white tabular-nums">{n}</span>
        <div className="space-y-0.5 pt-0.5">
          <h2 className="text-base font-bold">{title}</h2>
          {description ? <p className="text-[0.8125rem] text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function KindCard({
  checked,
  onSelect,
  title,
  text,
  className,
  disabled,
}: {
  checked: boolean
  onSelect: () => void
  title: string
  text: string
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      className={cn('flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50', className)}
    >
      <span className={cn('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-2', checked ? 'border-primary' : 'border-input')}>
        {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
      </span>
      <span className="grid gap-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-muted-foreground text-pretty">{text}</span>
      </span>
    </button>
  )
}

function CheckList({
  legend,
  help,
  error,
  items,
  selected,
  onChange,
}: {
  legend: string
  help?: string
  error?: string[]
  items: { id: number; title: string; duration_min: number }[]
  selected: number[]
  onChange: (v: number[]) => void
}) {
  const set = new Set(selected)
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-[0.8125rem] font-semibold">
        {legend} <span className="text-brand-foreground">*</span>
      </legend>
      {items.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((m) => (
            <label
              key={m.id}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                set.has(m.id) ? 'border-primary bg-brand-subtle' : 'hover:bg-muted/60',
              )}
            >
              <input
                type="checkbox"
                className="size-[18px] shrink-0 accent-primary"
                checked={set.has(m.id)}
                aria-invalid={Boolean(error?.length)}
                onChange={(e) => {
                  const next = new Set(set)
                  if (e.target.checked) next.add(m.id)
                  else next.delete(m.id)
                  onChange([...next])
                }}
              />
              <span className="min-w-0 flex-1 font-semibold">{m.title}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{m.duration_min} мин</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Мастер-классов пока нет.</p>
      )}
      {error?.length ? <p className="text-xs text-destructive">{error.join(' ')}</p> : help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
    </fieldset>
  )
}

function TextField({
  label,
  value,
  onChange,
  error,
  help,
  required,
  type = 'text',
  className,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string[]
  help?: string
  required?: boolean
  type?: string
  className?: string
  autoComplete?: string
}) {
  return (
    <Field label={label} required={required} help={help} error={error} className={className}>
      {(id, d) => (
        <Input
          id={id}
          aria-describedby={d}
          aria-invalid={Boolean(error?.length)}
          type={type}
          min={type === 'number' ? 1 : undefined}
          inputMode={type === 'number' ? 'numeric' : undefined}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  )
}
