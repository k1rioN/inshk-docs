import type { FormField } from '@/api/generated'
import { Checkbox, FormErrors, NativeSelect } from '@/components/patterns/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Icon } from '@/lib/icons'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- значения строки — то, что описано в fields
export type InlineRow = { id?: number | null; [field: string]: any }

/** Вложенная таблица справочника (окна аудитории, классы школы) по описанию полей с сервера. */
export function InlineRows({
  fields,
  rows,
  onChange,
  rowErrors = [],
  formErrors = [],
  addLabel = 'Добавить строку',
}: {
  fields: FormField[]
  rows: InlineRow[]
  onChange: (rows: InlineRow[]) => void
  rowErrors?: Record<string, string[]>[]
  formErrors?: string[]
  addLabel?: string
}) {
  const update = (i: number, name: string, value: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [name]: value } : r)))
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, f.type === 'checkbox' ? false : '']))

  return (
    <div className="space-y-2">
      <FormErrors errors={formErrors} />
      {rows.length ? null : <p className="text-sm text-muted-foreground">Строк пока нет.</p>}
      {rows.map((row, i) => {
        const err = rowErrors[i] ?? {}
        const messages = Object.values(err).flat()
        return (
          <div key={row.id ?? `new-${i}`} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {fields.map((f) => {
                const label = `Строка ${i + 1}: ${f.label}`
                const invalid = Boolean(err[f.name] || err.__all__)
                if (f.type === 'checkbox')
                  return <Checkbox key={f.name} label={f.label} checked={Boolean(row[f.name])} onChange={(e) => update(i, f.name, e.target.checked)} />
                if (f.type === 'select')
                  return (
                    <NativeSelect
                      key={f.name}
                      aria-label={label}
                      aria-invalid={invalid}
                      className="w-56"
                      options={f.choices}
                      placeholder={f.empty_label || '—'}
                      value={String(row[f.name] ?? '')}
                      onChange={(e) => update(i, f.name, e.target.value)}
                    />
                  )
                return (
                  <Input
                    key={f.name}
                    aria-label={label}
                    aria-invalid={invalid}
                    placeholder={f.type === 'text' ? f.label : undefined}
                    type={f.type === 'textarea' ? 'text' : f.type}
                    className={f.type === 'time' ? 'w-28' : f.type === 'date' ? 'w-40' : f.type === 'number' ? 'w-28' : 'w-56'}
                    value={row[f.name] ?? ''}
                    onChange={(e) => update(i, f.name, e.target.value)}
                  />
                )
              })}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Удалить строку ${i + 1}`}
                className="size-9 text-muted-foreground hover:text-destructive"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
              >
                <Icon name="trash" size={18} />
              </Button>
            </div>
            {messages.length ? <p className="text-xs text-destructive">{messages.join(' ')}</p> : null}
          </div>
        )
      })}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, blank()])}>
        <Icon name="plus" size={16} />
        {addLabel}
      </Button>
    </div>
  )
}
