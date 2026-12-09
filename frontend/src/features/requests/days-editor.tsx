import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { FormErrors } from '@/components/patterns/form'
import { Icon } from '@/lib/icons'
import { todayIso } from '@/lib/format'

export type DayRow = { id?: number; date: string; time_from: string; time_to: string }

export const EMPTY_DAY: DayRow = { date: '', time_from: '10:00', time_to: '15:00' }

/** Доступные дни: дата и интервал «с — по». Строки без id — новые, удалённые строки сервер удалит. */
export function DaysEditor<T extends DayRow>({
  days,
  onChange,
  rowErrors = [],
  formErrors = [],
  max = 10,
}: {
  days: T[]
  onChange: (days: T[]) => void
  rowErrors?: Record<string, string[]>[]
  formErrors?: string[]
  max?: number
}) {
  const update = (i: number, patch: Partial<DayRow>) => onChange(days.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  return (
    <div className="space-y-2">
      <FormErrors errors={formErrors} />
      {days.map((d, i) => {
        const err = rowErrors[i] ?? {}
        const messages = [...(err.__all__ ?? []), ...(err.date ?? []), ...(err.time_from ?? []), ...(err.time_to ?? [])]
        return (
          <div key={d.id ?? `new-${i}`} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label={`День ${i + 1}: дата`}
                min={todayIso()}
                className="w-40 max-sm:order-[-2] max-sm:w-auto max-sm:flex-1 max-sm:basis-[calc(100%-2.75rem)]"
                value={d.date}
                aria-invalid={Boolean(err.date || err.__all__)}
                onChange={(e) => update(i, { date: e.target.value })}
              />
              <span className="text-sm text-muted-foreground">с</span>
              <Input
                type="time"
                aria-label={`День ${i + 1}: с`}
                className="w-28 max-sm:w-auto max-sm:flex-1"
                value={d.time_from}
                aria-invalid={Boolean(err.time_from || err.__all__)}
                onChange={(e) => update(i, { time_from: e.target.value })}
              />
              <span className="text-sm text-muted-foreground">по</span>
              <Input
                type="time"
                aria-label={`День ${i + 1}: по`}
                className="w-28 max-sm:w-auto max-sm:flex-1"
                value={d.time_to}
                aria-invalid={Boolean(err.time_to || err.__all__)}
                onChange={(e) => update(i, { time_to: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Удалить день ${i + 1}`}
                className="size-9 text-muted-foreground hover:text-destructive max-sm:order-[-1]"
                onClick={() => onChange(days.filter((_, j) => j !== i))}
              >
                <Icon name="trash" size={18} />
              </Button>
            </div>
            {messages.length ? <p className="text-xs text-destructive">{messages.join(' ')}</p> : null}
          </div>
        )
      })}
      {days.length < max ? (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...days, { ...EMPTY_DAY } as T])}>
          <Icon name="plus" size={16} />
          Добавить день
        </Button>
      ) : null}
    </div>
  )
}
