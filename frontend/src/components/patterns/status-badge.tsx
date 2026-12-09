import { cn } from '@/lib/utils'

export type Status = 'pending' | 'assigned' | 'conflict' | 'repeat'
export type RequestStatus = 'new' | 'accepted' | 'rejected'

const LABEL: Record<Status, string> = {
  pending: 'Ожидает',
  assigned: 'Назначено',
  conflict: 'Конфликт',
  repeat: 'Повтор',
}

const TONE: Record<Status, string> = {
  pending: 'text-status-pending bg-status-pending-bg',
  assigned: 'text-status-assigned bg-status-assigned-bg',
  conflict: 'text-status-conflict bg-status-conflict-bg',
  repeat: 'text-status-repeat bg-status-repeat-bg',
}

/** Цвет полоски слева у карточек занятий — тот же статус. */
export const STATUS_BAR: Record<Status, string> = {
  pending: 'before:bg-status-pending',
  assigned: 'before:bg-status-assigned',
  conflict: 'before:bg-status-conflict',
  repeat: 'before:bg-status-repeat',
}

/** Статус всегда = цвет + текст (не только цвет: доступность и печать в ч/б). */
export function StatusBadge({ status, children, className }: { status: Status; children?: string; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-semibold whitespace-nowrap', TONE[status], className)}>
      {children ?? LABEL[status]}
    </span>
  )
}

const REQUEST: Record<RequestStatus, [Status, string]> = {
  new: ['pending', 'Новая'],
  accepted: ['assigned', 'Принята'],
  rejected: ['conflict', 'Отклонена'],
}

export function RequestStatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const [tone, label] = REQUEST[status]
  return (
    <StatusBadge status={tone} className={className}>
      {label}
    </StatusBadge>
  )
}
