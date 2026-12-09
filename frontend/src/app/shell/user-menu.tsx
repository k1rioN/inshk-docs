import { useNavigate } from 'react-router'
import { useDispatch } from 'react-redux'
import { toast } from 'sonner'

import { baseApi } from '@/api/base'
import { api } from '@/api/generated'
import { useUser } from '@/app/auth'
import { ROLE_TITLES, type Role } from '@/app/roles'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { Icon } from '@/lib/icons'

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export function UserMenu() {
  const user = useUser()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const [logout, { isLoading }] = api.useAuthLogoutCreateMutation()
  const role = (user.roles[0] as Role | undefined) ?? null

  async function onLogout() {
    try {
      await logout().unwrap()
    } catch {
      toast.error('Не удалось выйти. Попробуйте ещё раз.')
      return
    }
    dispatch(baseApi.util.resetApiState())
    navigate('/login', { replace: true })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <Avatar className="size-9 rounded-full">
                <AvatarFallback className="rounded-full bg-purple text-xs font-bold text-white">
                  {initials(user.full_name)}
                </AvatarFallback>
              </Avatar>
              <span className="grid min-w-0 leading-tight">
                <span className="truncate font-medium text-sidebar-accent-foreground">{user.full_name}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{role ? ROLE_TITLES[role] : 'Без роли'}</span>
              </span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
            <DropdownMenuLabel className="font-normal">
              <span className="block font-medium">{user.username}</span>
              <span className="block text-xs text-muted-foreground">
                {user.roles.length ? user.roles.map((r) => ROLE_TITLES[r as Role] ?? r).join(', ') : 'Роли не назначены'}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLogout} disabled={isLoading}>
              <Icon name="logout" size={16} />
              Выйти
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
