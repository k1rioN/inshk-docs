import type { ReactNode } from 'react'

type Props = {
  title: string
  description?: ReactNode
  /** Над заголовком: «назад» или надзаголовок. */
  eyebrow?: ReactNode
  /** Основное действие страницы — одно. Остальное во вторичных кнопках. */
  actions?: ReactNode
}

/** Заголовок страницы как в Figma: H1 28/Bold + Body S серым, действия справа. */
export function PageHeader({ title, description, eyebrow, actions }: Props) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div className="min-w-0 space-y-1">
        {eyebrow}
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-balance">{title}</h1>
        {description ? <p className="max-w-prose text-[0.8125rem] text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {actions ? <div className="flex max-w-full min-w-0 shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
