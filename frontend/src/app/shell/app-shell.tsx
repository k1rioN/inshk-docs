import { motion } from 'motion/react'
import { Outlet, useLocation } from 'react-router'

import { findNavItem } from '@/app/nav'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Icon } from '@/lib/icons'
import { page } from '@/lib/motion'
import { AppSidebar } from './app-sidebar'
import { CommandPalette, useCommandPalette } from './command-palette'

export function AppShell() {
  const location = useLocation()
  const current = findNavItem(location.pathname)
  const palette = useCommandPalette()

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-3 border-b bg-card/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-card/80 max-sm:px-4">
          <SidebarTrigger className="-ml-2 text-muted-foreground" />
          <span className="truncate font-semibold">{current?.label ?? 'Страница'}</span>
          <Button
            variant="outline"
            className="ml-auto h-10 w-64 justify-start gap-2 font-medium text-muted-foreground max-sm:w-10 max-sm:px-0 max-sm:justify-center"
            onClick={() => palette.setOpen(true)}
          >
            <Icon name="search" size={18} />
            <span className="max-sm:sr-only">Переход и поиск</span>
            <Kbd className="ml-auto max-sm:hidden">Ctrl K</Kbd>
          </Button>
        </header>

        {/* Только вход, без exit: при AnimatePresence mode="wait" уходящая обёртка уже рендерит
            <Outlet/> нового маршрута — новая страница мелькала, исчезала и появлялась снова. */}
        <motion.div
          key={location.pathname}
          variants={page}
          initial="initial"
          animate="animate"
          className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-8"
        >
          <Outlet />
        </motion.div>
      </SidebarInset>
      <CommandPalette open={palette.open} onOpenChange={palette.setOpen} />
    </SidebarProvider>
  )
}
