/** Коды ролей совпадают с backend/api/roles.py. */
export type Role = 'admin' | 'operator' | 'pdn_officer' | 'viewer'

export const ROLE_TITLES: Record<Role, string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  pdn_officer: 'Уполномоченный по ПДн',
  viewer: 'Наблюдатель',
}

export function hasAnyRole(userRoles: readonly string[], allowed?: readonly Role[]) {
  if (!allowed || allowed.length === 0) return true
  return allowed.some((r) => userRoles.includes(r))
}
