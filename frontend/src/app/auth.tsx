import { createContext, useContext, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { api, type MeRead } from '@/api/generated'
import { FullscreenLoader } from '@/components/patterns/fullscreen-loader'
import { ErrorState } from '@/components/patterns/error-state'

const UserContext = createContext<MeRead | null>(null)

export function useUser(): MeRead {
  const user = useContext(UserContext)
  if (!user) throw new Error('useUser вызван вне <RequireAuth>')
  return user
}

function isAuthError(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && (error.status === 401 || error.status === 403)
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { data, error, isLoading, refetch } = api.useAuthMeRetrieveQuery()

  if (isLoading) return <FullscreenLoader />
  if (isAuthError(error)) {
    const next = location.pathname + location.search
    return <Navigate to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`} replace />
  }
  // Сбой сети или 500 — не выкидываем на логин, а честно говорим, что сервер недоступен.
  if (error || !data)
    return (
      <div className="grid min-h-svh place-items-center p-6">
        <ErrorState title="Сервер не отвечает" description="Проверьте, что backend запущен, и попробуйте ещё раз." onRetry={refetch} />
      </div>
    )

  return <UserContext.Provider value={data}>{children}</UserContext.Provider>
}
