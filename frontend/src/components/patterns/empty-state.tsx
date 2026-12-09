import type { ReactNode } from 'react'

import { Icon, type IconName } from '@/lib/icons'
import { cn } from '@/lib/utils'

type Props = {
  icon?: IconName
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

/** Пустое состояние = подсказка, что сделать дальше. Не путать с ошибкой загрузки (ErrorState). */
export function EmptyState({ icon, title, description, action, className }: Props) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center', className)}>
      {icon ? <Icon name={icon} size={24} className="text-muted-foreground" /> : null}
      <div className="space-y-1">
        <p className="font-bold">{title}</p>
        {description ? <p className="mx-auto max-w-sm text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}
