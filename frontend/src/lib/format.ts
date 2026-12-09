/** Даты в интерфейсе — по-русски и без часовых поясов: бэкенд отдаёт локальные даты YYYY-MM-DD. */

function parse(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1)
}

const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
const dayMonthWeek = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })
const short = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' })
const full = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateTime = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** «15 декабря» */
export const fmtDay = (iso: string) => dayMonth.format(parse(iso))
/** «15 декабря, вторник» */
export const fmtDayWeek = (iso: string) => {
  const d = parse(iso)
  return `${dayMonth.format(d)}, ${dayMonthWeek.formatToParts(d).find((p) => p.type === 'weekday')?.value ?? ''}`
}
/** «15.12» */
export const fmtShort = (iso: string) => short.format(parse(iso))
/** «15.12.2026» */
export const fmtDate = (iso: string) => full.format(parse(iso))
/** «08.12, 16:58» — для меток времени с сервера (ISO с зоной). */
export const fmtStamp = (iso: string) => dateTime.format(new Date(iso))

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(iso: string, n: number) {
  const d = parse(iso)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 1 ученик, 2 ученика, 5 учеников */
export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
