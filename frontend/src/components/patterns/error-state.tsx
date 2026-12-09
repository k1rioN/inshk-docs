import { Button } from '@/components/ui/button'
import { Icon } from '@/lib/icons'

type Props = {
  title?: string
  description?: string
  onRetry?: () => void
}

/** Ошибка загрузки. Никогда не показываем вместо неё пустой список. */
export function ErrorState({ title = 'Не удалось загрузить данные', description, onRetry }: Props) {
  return (
    <div role="alert" className="flex max-w-md flex-col items-center gap-3 text-center">
      <Icon name="error" size={24} className="text-destructive" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {description ? <p className="text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Повторить
        </Button>
      ) : null}
    </div>
  )
}
