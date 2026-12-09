import type { IconComponent } from 'runeicons-react'
// Глубокие импорты: корневой модуль тянет весь каталог (~600 КБ).
import { ArrowLeft } from 'runeicons-react/icons/ArrowLeft'
import { Calendar } from 'runeicons-react/icons/Calendar'
import { CalendarFill } from 'runeicons-react/icons/CalendarFill'
import { ChartBar } from 'runeicons-react/icons/ChartBar'
import { Check } from 'runeicons-react/icons/Check'
import { ChevronDown } from 'runeicons-react/icons/ChevronDown'
import { ChevronLeft } from 'runeicons-react/icons/ChevronLeft'
import { ChevronRight } from 'runeicons-react/icons/ChevronRight'
import { CircleAlert } from 'runeicons-react/icons/CircleAlert'
import { CircleCheck } from 'runeicons-react/icons/CircleCheck'
import { Clock } from 'runeicons-react/icons/Clock'
import { CloudUpload } from 'runeicons-react/icons/CloudUpload'
import { Eye } from 'runeicons-react/icons/Eye'
import { FileDown } from 'runeicons-react/icons/FileDown'
import { FileText } from 'runeicons-react/icons/FileText'
import { FileTextFill } from 'runeicons-react/icons/FileTextFill'
import { FingerprintPattern } from 'runeicons-react/icons/FingerprintPattern'
import { FolderClosed } from 'runeicons-react/icons/FolderClosed'
import { FolderClosedFill } from 'runeicons-react/icons/FolderClosedFill'
import { Funnel } from 'runeicons-react/icons/Funnel'
import { House } from 'runeicons-react/icons/House'
import { HouseFill } from 'runeicons-react/icons/HouseFill'
import { Inbox } from 'runeicons-react/icons/Inbox'
import { InboxFill } from 'runeicons-react/icons/InboxFill'
import { Info } from 'runeicons-react/icons/Info'
import { LayoutGrid } from 'runeicons-react/icons/LayoutGrid'
import { LayoutGridFill } from 'runeicons-react/icons/LayoutGridFill'
import { Lock } from 'runeicons-react/icons/Lock'
import { LogOut } from 'runeicons-react/icons/LogOut'
import { MapPin } from 'runeicons-react/icons/MapPin'
import { PanelLeftClose } from 'runeicons-react/icons/PanelLeftClose'
import { Pencil } from 'runeicons-react/icons/Pencil'
import { Phone } from 'runeicons-react/icons/Phone'
import { Plus } from 'runeicons-react/icons/Plus'
import { Printer } from 'runeicons-react/icons/Printer'
import { RotateCcw } from 'runeicons-react/icons/RotateCcw'
import { Search } from 'runeicons-react/icons/Search'
import { Send } from 'runeicons-react/icons/Send'
import { Settings } from 'runeicons-react/icons/Settings'
import { SettingsFill } from 'runeicons-react/icons/SettingsFill'
import { ShieldCheck } from 'runeicons-react/icons/ShieldCheck'
import { ShieldCheckFill } from 'runeicons-react/icons/ShieldCheckFill'
import { Sparkles } from 'runeicons-react/icons/Sparkles'
import { Star } from 'runeicons-react/icons/Star'
import { StarFill } from 'runeicons-react/icons/StarFill'
import { Trash } from 'runeicons-react/icons/Trash'
import { Users } from 'runeicons-react/icons/Users'
import { X } from 'runeicons-react/icons/X'

import { cn } from '@/lib/utils'

/**
 * Единственная точка входа для иконок в коде фич.
 * Правило: outline в интерфейсе, fill — только для активного состояния (пункт меню, выбранная вкладка).
 * Набор совпадает со страницей «Иконки» в Figma.
 */
export const icons = {
  overview: { base: House, active: HouseFill },
  requests: { base: Inbox, active: InboxFill },
  grid: { base: LayoutGrid, active: LayoutGridFill },
  schedule: { base: Calendar, active: CalendarFill },
  certs: { base: Star, active: StarFill },
  catalog: { base: FolderClosed, active: FolderClosedFill },
  settings: { base: Settings, active: SettingsFill },
  participants: { base: Users, active: Users },
  identifiers: { base: FingerprintPattern, active: FingerprintPattern },
  reports: { base: ChartBar, active: ChartBar },
  audit: { base: ShieldCheck, active: ShieldCheckFill },
  documents: { base: FileText, active: FileTextFill },
  lock: { base: Lock, active: Lock },
  search: { base: Search, active: Search },
  logout: { base: LogOut, active: LogOut },
  success: { base: CircleCheck, active: CircleCheck },
  error: { base: CircleAlert, active: CircleAlert },
  info: { base: Info, active: Info },
  panel: { base: PanelLeftClose, active: PanelLeftClose },
  plus: { base: Plus, active: Plus },
  trash: { base: Trash, active: Trash },
  edit: { base: Pencil, active: Pencil },
  check: { base: Check, active: Check },
  close: { base: X, active: X },
  back: { base: ArrowLeft, active: ArrowLeft },
  prev: { base: ChevronLeft, active: ChevronLeft },
  next: { base: ChevronRight, active: ChevronRight },
  down: { base: ChevronDown, active: ChevronDown },
  clock: { base: Clock, active: Clock },
  place: { base: MapPin, active: MapPin },
  distribute: { base: Sparkles, active: Sparkles },
  print: { base: Printer, active: Printer },
  download: { base: FileDown, active: FileDown },
  upload: { base: CloudUpload, active: CloudUpload },
  filter: { base: Funnel, active: Funnel },
  phone: { base: Phone, active: Phone },
  send: { base: Send, active: Send },
  view: { base: Eye, active: Eye },
  undo: { base: RotateCcw, active: RotateCcw },
} satisfies Record<string, { base: IconComponent; active: IconComponent }>

export type IconName = keyof typeof icons

type IconProps = {
  name: IconName
  active?: boolean
  /** px; по сетке 16 / 18 / 20 / 24 / 32 */
  size?: 14 | 16 | 18 | 20 | 24 | 32
  className?: string
  /** Если иконка несёт смысл без текста рядом — дайте подпись. Иначе она скрыта от скринридеров. */
  label?: string
}

export function Icon({ name, active = false, size = 20, className, label }: IconProps) {
  const Glyph = active ? icons[name].active : icons[name].base
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center [&>svg]:block', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Glyph size={size} />
    </span>
  )
}
