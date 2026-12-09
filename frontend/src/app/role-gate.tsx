import type { ReactNode } from 'react'

import { useUser } from '@/app/auth'
import { hasAnyRole, type Role } from '@/app/roles'
import { EmptyState } from '@/components/patterns/empty-state'

/** Нет прав ≠ пустой раздел и ≠ 404: говорим прямо, к кому идти. */
export function RoleGate({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const user = useUser()
  if (hasAnyRole(user.roles, roles)) return children
  return (
    <EmptyState
      icon="audit"
      title="Недостаточно прав"
      description="Этот раздел доступен другим ролям. Если он нужен вам для работы — обратитесь к администратору платформы."
    />
  )
}
