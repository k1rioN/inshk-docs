import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Options = {
  title: string
  description?: string
  confirmLabel?: string
  /** Разрушительное действие — красная кнопка подтверждения. */
  danger?: boolean
}

type Ask = (o: Options) => Promise<boolean>

const ConfirmContext = createContext<Ask | null>(null)

/** Вместо window.confirm: тот же вопрос, но в стиле платформы и с фокусом на «Отмена». */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Options | null>(null)
  const resolver = useRef<(v: boolean) => void>(null)

  const ask = useCallback<Ask>(
    (o) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve
        setOpts(o)
      }),
    [],
  )

  const close = (value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setOpts(null)
  }

  return (
    <ConfirmContext value={ask}>
      {children}
      <Dialog open={opts !== null} onOpenChange={(open) => !open && close(false)}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{opts?.title}</DialogTitle>
            {opts?.description ? <DialogDescription className="whitespace-pre-line">{opts.description}</DialogDescription> : null}
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" autoFocus onClick={() => close(false)}>
              Отмена
            </Button>
            <Button variant={opts?.danger ? 'destructive' : 'default'} onClick={() => close(true)}>
              {opts?.confirmLabel ?? 'Подтвердить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext>
  )
}

export function useConfirm() {
  const ask = useContext(ConfirmContext)
  if (!ask) throw new Error('useConfirm вне ConfirmProvider')
  return ask
}
