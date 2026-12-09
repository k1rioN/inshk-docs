import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { NAV } from '@/app/nav'
import { hasAnyRole } from '@/app/roles'
import { useUser } from '@/app/auth'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Icon } from '@/lib/icons'

/** Ctrl/⌘+K — переход к разделу. Позже сюда же: поиск участника по ID, «создать мероприятие». */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const user = useUser()
  const navigate = useNavigate()

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Быстрый переход" description="Найдите раздел или действие" className="sm:max-w-xl">
      <Command>
        <CommandInput placeholder="Раздел или действие…" />
        <CommandList>
          <CommandEmpty>Ничего не нашлось.</CommandEmpty>
          {NAV.map((group) => {
            const items = group.items.filter((i) => hasAnyRole(user.roles, i.roles))
            if (!items.length) return null
            return (
              <CommandGroup key={group.label} heading={group.label}>
                {items.map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${item.label} ${item.hint}`}
                    onSelect={() => {
                      onOpenChange(false)
                      navigate(item.to)
                    }}
                  >
                    <Icon name={item.icon} size={16} />
                    <span className="shrink-0 whitespace-nowrap">{item.label}</span>
                    <span className="ml-auto min-w-0 truncate pl-3 text-right text-xs text-muted-foreground">{item.hint}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )
          })}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

export function useCommandPalette() {
  const [open, setOpen] = useState(false)
  return { open, setOpen }
}
