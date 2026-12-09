import { useId, type ReactNode } from 'react'

import type { FormField } from '@/api/generated'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

/** Ответ 400 от форм API: ошибки полей, формы и строк вложенной таблицы. */
export type ApiFormErrors = {
  detail?: string
  fields: Record<string, string[]>
  nonField: string[]
  rows: Record<string, string[]>[]
  nonForm: string[]
}

export const NO_ERRORS: ApiFormErrors = { fields: {}, nonField: [], rows: [], nonForm: [] }

type Raw = { status?: unknown; data?: { detail?: string; form?: { fields?: Record<string, string[]>; non_field?: string[] }; inline?: { rows?: Record<string, string[]>[]; non_form?: string[] } } }

export function readErrors(error: unknown): ApiFormErrors {
  const e = error as Raw | undefined
  const data = e?.data
  if (!data || typeof data !== 'object') return { ...NO_ERRORS, detail: 'Нет связи с сервером. Попробуйте ещё раз.' }
  return {
    detail: data.detail,
    fields: data.form?.fields ?? {},
    nonField: data.form?.non_field ?? [],
    rows: data.inline?.rows ?? [],
    nonForm: data.inline?.non_form ?? [],
  }
}

/** Текст ошибки для тоста из любого ответа API. */
export function errorMessage(error: unknown, fallback = 'Не удалось выполнить действие.') {
  const detail = (error as Raw | undefined)?.data?.detail
  return typeof detail === 'string' && detail ? detail : fallback
}

type FieldProps = {
  label: ReactNode
  required?: boolean
  help?: string
  error?: string[]
  children: (id: string, describedBy?: string) => ReactNode
  className?: string
}

/** Подпись + поле + подсказка/ошибка (Figma Input: Label 13/SemiBold, Helper 12). */
export function Field({ label, required, help, error, children, className }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const hasHint = Boolean(error?.length || help)
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <label htmlFor={id} className="text-[0.8125rem] font-semibold">
        {label}
        {required ? <span className="text-brand-foreground"> *</span> : null}
      </label>
      {children(id, hasHint ? hintId : undefined)}
      {error?.length ? (
        <p id={hintId} className="text-xs text-destructive">
          {error.join(' ')}
        </p>
      ) : help ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {help}
        </p>
      ) : null}
    </div>
  )
}

type SelectProps = React.ComponentProps<'select'> & { options: { value: string; label: string }[]; placeholder?: string }

/** Нативный select в стиле Figma Select: те же 40px, рамка border/strong и шеврон. */
export function NativeSelect({ options, placeholder, className, ...props }: SelectProps) {
  return (
    <div className={cn('relative', className)}>
      <select
        className="h-10 w-full min-w-0 appearance-none truncate rounded-lg border border-input bg-card pr-9 pl-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive"
        {...props}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}

/** Чекбокс 18px с подписью справа (Figma Checkbox). */
export function Checkbox({ label, className, ...props }: React.ComponentProps<'input'> & { label?: ReactNode }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5 text-sm select-none', props.disabled && 'cursor-not-allowed opacity-60', className)}>
      <input type="checkbox" className="size-[18px] shrink-0 cursor-pointer rounded accent-primary" {...props} />
      {label}
    </label>
  )
}

export function Radio({ label, className, ...props }: React.ComponentProps<'input'> & { label?: ReactNode }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5 text-sm select-none', className)}>
      <input type="radio" className="size-[18px] shrink-0 cursor-pointer accent-primary" {...props} />
      {label}
    </label>
  )
}

export type FieldValue = string | number | boolean | string[] | null | undefined

/** Поле по описанию из API (FormField): тип, подпись, варианты — как в Django-форме. */
export function SchemaField({
  field,
  value,
  onChange,
  error,
  className,
}: {
  field: FormField
  value: FieldValue
  onChange: (v: FieldValue) => void
  error?: string[]
  className?: string
}) {
  if (field.type === 'checkbox')
    return (
      <div className={cn('grid gap-1', className)}>
        <Checkbox label={field.label} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        {error?.length ? <p className="text-xs text-destructive">{error.join(' ')}</p> : field.help ? <p className="pl-7 text-xs text-muted-foreground">{field.help}</p> : null}
      </div>
    )

  if (field.type === 'multiselect') {
    const selected = new Set(Array.isArray(value) ? value : [])
    return (
      <fieldset className={cn('grid gap-2', className)}>
        <legend className="mb-1.5 text-[0.8125rem] font-semibold">{field.label}</legend>
        {field.choices.length ? (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {field.choices.map((c) => (
              <Checkbox
                key={c.value}
                label={c.label}
                checked={selected.has(c.value)}
                onChange={(e) => {
                  const next = new Set(selected)
                  if (e.target.checked) next.add(c.value)
                  else next.delete(c.value)
                  onChange([...next])
                }}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Вариантов пока нет.</p>
        )}
        {error?.length ? <p className="text-xs text-destructive">{error.join(' ')}</p> : field.help ? <p className="text-xs text-muted-foreground">{field.help}</p> : null}
      </fieldset>
    )
  }

  return (
    <Field label={field.label} required={field.required} help={field.help} error={error} className={className}>
      {(id, describedBy) => {
        const common = { id, 'aria-describedby': describedBy, 'aria-invalid': Boolean(error?.length) }
        if (field.type === 'select')
          return (
            <NativeSelect
              {...common}
              options={field.choices}
              // Пустой вариант уже есть в choices (например, «любая» у площадки) — второй не нужен.
              placeholder={field.choices.some((c) => c.value === '') ? undefined : field.empty_label || (field.required ? '— выберите —' : '—')}
              value={String(value ?? '')}
              onChange={(e) => onChange(e.target.value)}
            />
          )
        if (field.type === 'textarea')
          return <Textarea {...common} rows={3} className="bg-card" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
        return (
          <Input
            {...common}
            type={field.type === 'number' ? 'number' : field.type}
            value={value === null || value === undefined ? '' : String(value)}
            onChange={(e) => onChange(field.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)}
          />
        )
      }}
    </Field>
  )
}

/** Карточка-секция: заголовок H3 и содержимое (Figma Card / Step). */
export function Panel({ title, aside, children, className, bodyClassName }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card', className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-1">
          <h2 className="text-base font-bold">{title}</h2>
          {aside ? <div className="text-[0.8125rem] text-muted-foreground">{aside}</div> : null}
        </div>
      ) : null}
      <div className={cn('p-6', title && 'pt-4', bodyClassName)}>{children}</div>
    </section>
  )
}

export function FormErrors({ errors }: { errors: string[] }) {
  if (!errors.length) return null
  return (
    <div role="alert" className="rounded-lg bg-status-conflict-bg px-3 py-2 text-[0.8125rem] text-status-conflict">
      {errors.map((e) => (
        <p key={e}>{e}</p>
      ))}
    </div>
  )
}
