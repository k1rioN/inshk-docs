import type { Transition, Variants } from 'motion/react'

/**
 * Motion-токены. Источник правды — этот файл и CSS-переменные --motion-* в index.css.
 * Правила (docs/frontend-ui.md): анимируем только transform/opacity,
 * вход ≤ 300 мс, выход ≈ 70% от входа, без анимаций ради анимаций.
 */
export const duration = {
  fast: 0.12,
  base: 0.2,
  slow: 0.3,
  max: 0.4,
} as const

export const ease = {
  enter: [0.2, 0, 0, 1],
  exit: [0.4, 0, 1, 1],
} as const

export const spring = {
  snappy: { type: 'spring', stiffness: 500, damping: 40, mass: 1 },
  soft: { type: 'spring', stiffness: 260, damping: 30, mass: 1 },
} as const satisfies Record<string, Transition>

export const enter: Transition = { duration: duration.base, ease: ease.enter }
export const exit: Transition = { duration: duration.base * 0.7, ease: ease.exit }

/** Смена страницы: короткий подъём на 4px. Без ухода «в сторону» — это не слайдер. */
export const page: Variants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: enter },
}

/** Появление списка/сетки карточек: каскад 30 мс, не больше 8 элементов с задержкой. */
export const stagger = (step = 0.03): Variants => ({
  animate: { transition: { staggerChildren: step } },
})

export const rise: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: enter },
}
