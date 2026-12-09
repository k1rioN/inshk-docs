import { cn } from '@/lib/utils'

/**
 * Официальный логотип Московского Политеха (брендбук, «Основной вариант / Web / RU»).
 * Берём официальные PNG (уменьшены из 7501×1986): в официальном SVG знак — растр под маской
 * с luminosity-фильтром, и Chrome рисует его с ошибкой (точка выезжает за кольцо).
 */
export function PolytechLogo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <img
      src={tone === 'light' ? '/brand/logo-white.png' : '/brand/logo-black.png'}
      alt="Московский Политех"
      width={151}
      height={40}
      className={cn('h-10 w-auto object-contain object-left select-none', className)}
      draggable={false}
    />
  )
}

type LoopName = 'red' | 'white' | 'thin-red'

/** Элемент визуального кода — «петля». Декор: скрыт от скринридеров. */
export function VisualLoop({ name, className }: { name: LoopName; className?: string }) {
  return <img src={`/brand/loop-${name}.svg`} alt="" aria-hidden className={cn('pointer-events-none select-none', className)} draggable={false} />
}
