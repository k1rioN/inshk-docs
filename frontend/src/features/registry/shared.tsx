import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'

import { api } from '@/api/generated'
import { NativeSelect } from '@/components/patterns/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fmtShort, plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

export type Tone = 'neutral' | 'pending' | 'assigned' | 'conflict' | 'repeat' | 'brand'

const TONE: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  pending: 'bg-status-pending-bg text-status-pending',
  assigned: 'bg-status-assigned-bg text-status-assigned',
  conflict: 'bg-status-conflict-bg text-status-conflict',
  repeat: 'bg-status-repeat-bg text-status-repeat',
  brand: 'bg-brand-subtle text-brand-foreground',
}

/** Метка-статус: цвет + текст, как StatusBadge планировщика. */
export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold whitespace-nowrap', TONE[tone], className)}>{children}</span>
}

/** Код и логин — моноширинно, чтобы их было удобно сверять и переписывать. */
export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono text-[0.8125rem] tracking-tight', className)}>{children}</span>
}

/** Строка поиска с задержкой: значение уходит в ?q= через 300 мс. */
export function SearchBox({ label, placeholder, className }: { label: string; placeholder: string; className?: string }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [value, setValue] = useState(q)
  useEffect(() => {
    const t = setTimeout(() => {
      if (value.trim() === q) return
      setParams((p) => {
        const next = new URLSearchParams(p)
        if (value.trim()) next.set('q', value.trim())
        else next.delete('q')
        next.delete('offset')
        return next
      })
    }, 300)
    return () => clearTimeout(t)
  }, [value, q, setParams])
  return (
    <div className={cn('relative w-72 max-sm:w-full', className)}>
      <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label={label} placeholder={placeholder} className="pl-9" value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  )
}

/** Параметр адресной строки как состояние фильтра. */
export function useParam(name: string) {
  const [params, setParams] = useSearchParams()
  const value = params.get(name) ?? ''
  const set = (v: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (v) next.set(name, v)
      else next.delete(name)
      if (name !== 'offset') next.delete('offset')
      return next
    })
  return [value, set] as const
}

export function EventSelect({
  value,
  onChange,
  placeholder = 'Все мероприятия',
  className,
  id,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  id?: string
}) {
  const events = api.useRegistryEventsListQuery()
  return (
    <NativeSelect
      id={id}
      aria-label="Мероприятие"
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      options={(events.data ?? []).map((e) => ({ value: String(e.id), label: `${e.title} · ${fmtShort(e.date)}` }))}
    />
  )
}

/** Постраничная навигация «назад / вперёд» с подписью «1–50 из 230». */
export function Pager({ count, limit, offset, onOffset, noun }: { count: number; limit: number; offset: number; onOffset: (n: number) => void; noun: [string, string, string] }) {
  if (count <= limit && offset === 0) return <p className="mt-3 text-xs text-muted-foreground">{`${count} ${plural(count, ...noun)}`}</p>
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
      <span className="tabular-nums">
        {offset + 1}–{Math.min(offset + limit, count)} из {count}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - limit))}>
          <Icon name="prev" size={16} />
          Назад
        </Button>
        <Button variant="outline" size="sm" disabled={offset + limit >= count} onClick={() => onOffset(offset + limit)}>
          Вперёд
          <Icon name="next" size={16} />
        </Button>
      </div>
    </div>
  )
}

/** Таблица в карточке — тот же вид, что у заявок. */
export function TableCard({ children, fetching, minWidth = 880 }: { children: ReactNode; fetching?: boolean; minWidth?: number }) {
  return (
    <div className={cn('overflow-x-auto rounded-xl border bg-card transition-opacity', fetching && 'opacity-60')}>
      <table className="stack w-full text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  )
}

export const TH = 'px-4 py-3 text-left text-xs font-semibold text-muted-foreground'
export const TD = 'px-4 py-3 align-top'
export const TR = 'border-b transition-colors last:border-0 hover:bg-muted/60'
