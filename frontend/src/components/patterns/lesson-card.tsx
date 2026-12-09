import type { ReactNode } from 'react'

import type { Lesson } from '@/api/generated'
import { STATUS_BAR, StatusBadge } from '@/components/patterns/status-badge'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Карточка занятия, которое ждёт решения: школа, длительность, причина, доступные дни. */
export function LessonCard({ lesson, action, className, compact }: { lesson: Lesson; action?: ReactNode; className?: string; compact?: boolean }) {
  return (
    <article
      className={cn(
        'relative flex flex-col gap-1.5 overflow-hidden rounded-xl border bg-card py-3 pr-4 pl-5 before:absolute before:inset-y-0 before:left-0 before:w-1',
        STATUS_BAR[lesson.status],
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <h3 className="min-w-0 flex-1 font-semibold text-pretty">{lesson.title}</h3>
        {action}
      </div>
      <p className="text-xs text-muted-foreground">
        {lesson.school}
        {lesson.classes ? `, ${lesson.classes}` : ''} · {lesson.participants} {plural(lesson.participants, 'человек', 'человека', 'человек')} ·{' '}
        {lesson.duration} мин
      </p>
      <div>
        <StatusBadge status={lesson.status}>{lesson.status_display ? capitalize(lesson.status_display) : undefined}</StatusBadge>
      </div>
      {lesson.reason ? <p className="text-xs text-status-conflict text-pretty">{lesson.reason}</p> : null}
      {!compact && lesson.days.length ? <p className="text-xs text-muted-foreground">Дни: {lesson.days.join('; ')}</p> : null}
    </article>
  )
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
