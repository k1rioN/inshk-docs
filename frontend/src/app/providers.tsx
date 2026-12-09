import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'

import { store } from '@/app/store'
import { ConfirmProvider } from '@/components/patterns/confirm'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      {/* reducedMotion="user": при «уменьшить движение» в ОС transform-анимации отключаются. */}
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          <ConfirmProvider>{children}</ConfirmProvider>
          <Toaster position="bottom-right" />
        </TooltipProvider>
      </MotionConfig>
    </Provider>
  )
}
