import { PolytechLogo } from '@/components/patterns/brand'

/** Первичная загрузка сессии. Только знак: запрос /me обычно короче 200 мс, спиннер мелькал бы. */
export function FullscreenLoader() {
  return (
    <div className="grid min-h-svh place-items-center" aria-busy="true" aria-live="polite">
      <PolytechLogo className="h-12 opacity-80" />
      <span className="sr-only">Загрузка…</span>
    </div>
  )
}
