import { motion } from 'motion/react'
import { NavLink, useLocation } from 'react-router'

import { NAV, findNavItem } from '@/app/nav'
import { hasAnyRole } from '@/app/roles'
import { useUser } from '@/app/auth'
import { PolytechLogo } from '@/components/patterns/brand'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { Icon } from '@/lib/icons'
import { spring } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { UserMenu } from './user-menu'

export function AppSidebar() {
  const user = useUser()
  const { pathname } = useLocation()
  const current = findNavItem(pathname)
  const { isMobile, setOpenMobile } = useSidebar()
  // На телефоне меню — выезжающая панель поверх страницы: после выбора пункта закрываем её.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 pt-5 pb-3 group-data-[collapsible=icon]:px-2">
        <NavLink to="/" onClick={closeOnMobile} className="flex flex-col gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <PolytechLogo tone="light" className="h-9 group-data-[collapsible=icon]:hidden" />
          <span className="text-[11px] font-extrabold tracking-[0.08em] text-sidebar-foreground uppercase group-data-[collapsible=icon]:hidden">
            Инженерная школа
          </span>
          <img src="/brand/logo-mark-white.png" alt="" aria-hidden className="hidden h-8 w-8 group-data-[collapsible=icon]:block" />
        </NavLink>
      </SidebarHeader>

      <SidebarContent className="gap-1 px-1">
        {NAV.map((group) => {
          const items = group.items.filter((i) => hasAnyRole(user.roles, i.roles))
          if (items.length === 0) return null
          return (
            <SidebarGroup key={group.label} className="py-1.5">
              <SidebarGroupLabel className="h-7 text-[11px] font-extrabold tracking-[0.08em] text-sidebar-foreground/70 uppercase">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {items.map((item) => {
                    const active = current?.to === item.to
                    return (
                      <SidebarMenuItem key={item.to} className="relative">
                        {active ? (
                          // Индикатор «переезжает» между пунктами — единственная заметная анимация навигации.
                          <motion.span
                            layoutId="nav-indicator"
                            transition={spring.snappy}
                            className="absolute inset-y-2 -left-3 w-[3px] rounded-r-full bg-sidebar-primary"
                            aria-hidden
                          />
                        ) : null}
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={item.soon ? `${item.label} — скоро` : item.label}
                          className={cn('h-10 gap-3 rounded-lg px-3 text-[0.875rem] [&_svg]:size-5', item.soon && !active && 'text-sidebar-foreground/55')}
                        >
                          <NavLink to={item.to} end={item.to === '/'} onClick={closeOnMobile}>
                            <Icon name={item.icon} active={active} size={20} className={active ? 'text-sidebar-primary' : undefined} />
                            <span>{item.label}</span>
                            {item.soon ? <Icon name="lock" size={14} className="ml-auto opacity-70 group-data-[collapsible=icon]:hidden" /> : null}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
