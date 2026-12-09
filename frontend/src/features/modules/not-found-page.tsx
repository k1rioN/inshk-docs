import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <p className="tabular text-sm font-semibold text-brand-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Такой страницы нет</h1>
      <p className="text-muted-foreground">Возможно, ссылка устарела или раздел недоступен для вашей роли.</p>
      <Button asChild variant="outline">
        <Link to="/">На обзор</Link>
      </Button>
    </div>
  )
}
