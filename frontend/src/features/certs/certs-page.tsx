import '@fontsource/montserrat/300.css'
import '@fontsource/montserrat/400.css'
import '@fontsource/montserrat/700.css'
import '@fontsource/montserrat/800.css'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { api } from '@/api/generated'
import { EventSelect } from '@/features/registry/shared'

import { Field, NativeSelect } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { awardGroup, CH, CW, DOC_TYPES, downloadBlob, jpegBlob, norm, parseParticipants, pdfFromJpegs, renderCert, VARIANTS, type AwardGroup, type Participant } from './core'

/**
 * Печать дипломов и сертификатов — порт certs_print.html одногруппника.
 * Всё в браузере: таблица не уходит на сервер, бланки рисуются на canvas, PDF собирается без библиотек.
 */

type Preset = 'all' | 'winner' | 'prizer' | 'diplomas' | 'part'
const PRESETS: { key: Preset; label: string; test: (g: AwardGroup) => boolean }[] = [
  { key: 'all', label: 'Все', test: () => true },
  { key: 'winner', label: 'Победители — I место', test: (g) => g === 'winner' },
  { key: 'prizer', label: 'Призёры — II и III', test: (g) => g === 'prizer' },
  { key: 'diplomas', label: 'Все дипломы', test: (g) => g !== 'part' },
  { key: 'part', label: 'Только сертификаты', test: (g) => g === 'part' },
]

const FILTERS: [keyof Participant | 'doc', string][] = [
  ['doc', 'Тип документа'],
  ['award', 'Статус награды'],
  ['theme', 'Тематика'],
  ['date', 'Дата'],
  ['team', 'Команда'],
  ['school', 'Школа'],
  ['grade', 'Класс'],
  ['mentor', 'Наставник'],
]

const docOf = (p: Participant) => p.type || DOC_TYPES[awardGroup(p.award)]
const valueOf = (p: Participant, k: keyof Participant | 'doc') => (k === 'doc' ? docOf(p) : (p[k] ?? ''))

const BADGE: Record<AwardGroup, string> = {
  winner: 'bg-purple/10 text-purple',
  prizer: 'bg-status-assigned-bg text-status-assigned',
  part: 'bg-status-pending-bg text-status-pending',
}

export function CertsPage() {
  /** Источник: файл с компьютера или мероприятие из реестра (тогда известны id участников и выданные номера пишутся в реестр). */
  const [file, setFile] = useState<{ name: string; list: Participant[]; eventId?: number; ids?: number[] } | null>(null)
  const [eventPick, setEventPick] = useState('')
  const [eventTitle, setEventTitle] = useState('')
  const [loadEvent, eventSource] = api.useLazyRegistryEventsCertsRetrieveQuery()
  const [issueDocs] = api.useRegistryDocumentsCreateMutation()
  const [fileError, setFileError] = useState('')
  const [reading, setReading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const [preset, setPreset] = useState<Preset>('all')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [choice, setChoice] = useState<Record<AwardGroup, string>>({ winner: 'winner1', prizer: 'prizer', part: 'part-blue' })
  const [preview, setPreview] = useState<Participant | null>(null)
  const [progress, setProgress] = useState('')
  const [sheets, setSheets] = useState<string[]>([])
  const cache = useRef(new Map<string, Blob>())

  const all = useMemo(() => file?.list ?? [], [file])
  const onBlank = (p: Participant): Participant => ({ ...p, event: eventTitle })
  const variantFor = (p: Participant) => VARIANTS.find((v) => v.id === choice[awardGroup(p.award)]) ?? VARIANTS[0]!

  const shown = useMemo(() => {
    const test = PRESETS.find((x) => x.key === preset)!.test
    const query = norm(q)
    return all.flatMap((p, i) => {
      if (!test(awardGroup(p.award))) return []
      for (const [k] of FILTERS) if (filters[k] && valueOf(p, k) !== filters[k]) return []
      if (query && !norm(`${p.name} ${p.team} ${p.school} ${p.theme}`).includes(query)) return []
      return [i]
    })
  }, [all, preset, filters, q])

  // Изменили отбор — выбраны все показанные (как в исходной странице).
  const [lastShown, setLastShown] = useState(shown)
  if (lastShown !== shown) {
    setLastShown(shown)
    setSelected(new Set(shown))
  }

  async function readFile(f: File | undefined) {
    if (!f) return
    setReading(true)
    setFileError('')
    try {
      let res
      if (/\.(xlsx|xls)$/i.test(f.name)) {
        // SheetJS грузим только когда нужен — это ~400 КБ.
        const XLSX = await import('xlsx')
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' })
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]!]!, { header: 1, defval: '' })
        res = parseParticipants(rows)
      } else {
        res = parseParticipants(await f.text())
      }
      if (res.error) return setFileError(res.error)
      applyList({ name: f.name, list: res.list })
      setEventPick('')
    } catch (e) {
      setFileError(`Не удалось прочитать файл: ${e instanceof Error ? e.message : 'неизвестная ошибка'}`)
    } finally {
      setReading(false)
    }
  }

  function applyList(next: NonNullable<typeof file>) {
    cache.current.clear()
    setFile(next)
    setPreset('all')
    setFilters({})
    setQ('')
  }

  async function readEvent(id: string) {
    setEventPick(id)
    if (!id) return
    setFileError('')
    try {
      const src = await loadEvent({ id: Number(id) }).unwrap()
      const res = parseParticipants(src.rows)
      if (res.error) return setFileError(res.error)
      setEventTitle(src.event.title)
      applyList({ name: src.event.title, list: res.list, eventId: src.event.id, ids: src.participant_ids })
    } catch {
      setFileError('Не удалось загрузить участников мероприятия.')
    }
  }

  /** После печати — номера в реестр документов (только для мероприятия из реестра). */
  async function recordIssued() {
    if (!file?.eventId || !file.ids) return
    const items = [...selected].sort((a, b) => a - b).flatMap((i) => {
      const p = all[i]!
      const id = file.ids![i]
      return id ? [{ participant_id: id, kind: awardGroup(p.award), template: variantFor(p).id, award: p.award }] : []
    })
    if (!items.length) return
    try {
      const r = await issueDocs({ documentIssue: { event_id: file.eventId, items } }).unwrap()
      toast.success(`В реестр записано ${r.length} ${plural(r.length, 'документ', 'документа', 'документов')}: ${r[0]!.number}${r.length > 1 ? ` … ${r[r.length - 1]!.number}` : ''}`)
    } catch {
      toast.error('Документы напечатаны, но номера не записались в реестр. Повторите печать позже.')
    }
  }

  async function renderSelected() {
    const idx = [...selected].sort((a, b) => a - b)
    const canvas = document.createElement('canvas')
    const out: Blob[] = []
    for (let n = 0; n < idx.length; n++) {
      const p = all[idx[n]!]!
      const v = variantFor(p)
      const key = `${idx[n]}|${v.id}|${eventTitle}`
      let blob = cache.current.get(key)
      if (!blob) {
        await renderCert(canvas, onBlank(p), v)
        blob = await jpegBlob(canvas)
        cache.current.set(key, blob)
      }
      out.push(blob)
      setProgress(`Рисуем бланки: ${n + 1} из ${idx.length}`)
      if (n % 2 === 1) await new Promise((r) => setTimeout(r, 0))
    }
    return out
  }

  async function onPrint() {
    try {
      const blobs = await renderSelected()
      sheets.forEach((u) => URL.revokeObjectURL(u))
      const urls = blobs.map((b) => URL.createObjectURL(b))
      setSheets(urls)
      setProgress('Отправляем на печать…')
      await new Promise((r) => setTimeout(r, 50))
      await Promise.all([...document.querySelectorAll<HTMLImageElement>('#cert-print img')].map((im) => im.decode().catch(() => undefined)))
      printSheets()
      await recordIssued()
    } finally {
      setProgress('')
    }
  }

  async function onPdf() {
    try {
      const blobs = await renderSelected()
      setProgress('Собираем PDF…')
      const bytes = await Promise.all(blobs.map(async (b) => new Uint8Array(await b.arrayBuffer())))
      downloadBlob(pdfFromJpegs(bytes, CW, CH), `Дипломы и сертификаты (${blobs.length} шт).pdf`)
      toast.success(`PDF готов: ${blobs.length} ${plural(blobs.length, 'лист', 'листа', 'листов')}.`)
      await recordIssued()
    } finally {
      setProgress('')
    }
  }

  const options = (k: keyof Participant | 'doc') =>
    [...new Set(all.map((p) => valueOf(p, k)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true })).map((v) => ({ value: v, label: v }))

  const counts = { winner: 0, prizer: 0, part: 0 }
  for (const i of selected) counts[awardGroup(all[i]!.award)]++
  const busy = Boolean(progress)
  const allShownSelected = shown.length > 0 && shown.every((i) => selected.has(i))

  return (
    <div>
      <PageHeader
        title="Дипломы и сертификаты"
        description="Выберите мероприятие из реестра или загрузите таблицу, отберите нужных и распечатайте пачкой или скачайте один PDF. Дипломы по мероприятию получают номера в реестре документов."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/certs/registry">
                <Icon name="documents" size={18} />
                Реестр документов
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <a href="/api/v1/planner/certs/template.xlsx" download>
                <Icon name="download" size={18} />
                Шаблон Excel
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/api/v1/planner/certs/template.csv" download>
                <Icon name="download" size={18} />
                Шаблон CSV
              </a>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Step n={1} title="Участники" hint="Мероприятие из реестра или файл .xlsx / .csv">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <EventSelect value={eventPick} onChange={(v) => void readEvent(v)} placeholder="Выбрать мероприятие из реестра…" className="min-w-0 flex-1" />
            {eventSource.isFetching ? <span className="text-xs text-muted-foreground">Загружаем…</span> : null}
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              void readFile(e.dataTransfer.files[0])
            }}
            className={cn('flex flex-wrap items-center gap-4 rounded-xl border-2 border-dashed p-4 transition-colors', dragOver ? 'border-primary bg-brand-subtle' : 'border-input bg-muted/40')}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-subtle text-brand-foreground">
              <Icon name="upload" size={20} />
            </span>
            <div className="min-w-0 flex-1 basis-48 text-sm">
              {file ? (
                <>
                  <p className="truncate font-semibold">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Загружено {file.list.length} {plural(file.list.length, 'участник', 'участника', 'участников')}
                    {file.eventId ? ' из реестра · номера документов запишутся после печати' : ' · файл не уходит на сервер, перетащите другой, чтобы заменить'}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">{reading ? 'Читаем файл…' : 'Перетащите файл сюда или выберите на компьютере.'}</p>
              )}
              {fileError ? (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {fileError}
                </p>
              ) : null}
            </div>
            <Button variant="outline" onClick={() => input.current?.click()} disabled={reading}>
              Выбрать файл
            </Button>
            <input
              ref={input}
              type="file"
              hidden
              accept=".xlsx,.xls,.csv,text/csv,text/plain"
              onChange={(e) => {
                void readFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          <Field label="Название на бланке" help="Например, Образовательные бои. Для мероприятия из реестра подставляется само.">
            {(id, describedBy) => (
              <Input id={id} aria-describedby={describedBy} value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} />
            )}
          </Field>
        </Step>

        <Step n={2} title="Шаблон оформления" hint="Для каждой группы — свой бланк">
          <TemplatePicker choice={choice} onChoose={(g, id) => setChoice((c) => ({ ...c, [g]: id }))} sampleFor={(g) => all.find((p) => awardGroup(p.award) === g)} eventTitle={eventTitle} />
        </Step>
      </div>

      {file ? (
        <div className="mt-6">
          <Step n={3} title="Отбор участников" hint="Быстрые выборки, фильтры и поиск по ФИО, команде или школе">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((x) => {
                  const n = all.filter((p) => x.test(awardGroup(p.award))).length
                  const active = preset === x.key
                  return (
                    <button
                      key={x.key}
                      onClick={() => setPreset(x.key)}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[0.8125rem] font-semibold transition-colors',
                        active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
                      )}
                    >
                      {x.label}
                      <span className={cn('text-xs tabular-nums', active ? 'opacity-70' : 'text-muted-foreground')}>{n}</span>
                    </button>
                  )
                })}
              </div>
              <div className="relative w-72 max-sm:w-full">
                <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" aria-label="Поиск участников" placeholder="ФИО, команда или школа" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </div>

            <details className="rounded-lg border px-4 py-2.5">
              <summary className="cursor-pointer text-[0.8125rem] font-semibold select-none">
                Фильтры по столбцам{Object.values(filters).filter(Boolean).length ? ` · ${Object.values(filters).filter(Boolean).length}` : ''}
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {FILTERS.map(([k, label]) => (
                  <label key={k} className="grid gap-1.5 text-[0.8125rem] font-semibold">
                    {label}
                    <NativeSelect options={options(k)} placeholder="Все" value={filters[k] ?? ''} onChange={(e) => setFilters((f) => ({ ...f, [k]: e.target.value }))} />
                  </label>
                ))}
              </div>
              {Object.values(filters).some(Boolean) ? (
                <Button variant="ghost" size="sm" className="mt-2 text-brand-foreground" onClick={() => setFilters({})}>
                  Сбросить фильтры
                </Button>
              ) : null}
            </details>

            <div className="max-h-[32rem] overflow-auto rounded-xl border">
              <table className="stack w-full min-w-[760px] text-sm">
                <thead className="sticky top-0 z-10 bg-muted">
                  <tr className="text-left text-xs font-semibold text-muted-foreground">
                    <th className="w-12 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Выбрать всех показанных"
                        className="size-[18px] accent-primary"
                        checked={allShownSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = !allShownSelected && shown.some((i) => selected.has(i))
                        }}
                        onChange={(e) => setSelected(e.target.checked ? new Set(shown) : new Set())}
                      />
                    </th>
                    <th className="px-4 py-3">ФИО</th>
                    <th className="px-4 py-3">Документ</th>
                    <th className="px-4 py-3">Тематика</th>
                    <th className="px-4 py-3">Команда</th>
                    <th className="px-4 py-3">Школа, класс</th>
                    <th className="px-4 py-3">Дата</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((i) => {
                    const p = all[i]!
                    const g = awardGroup(p.award)
                    const on = selected.has(i)
                    return (
                      <tr key={i} className={cn('border-t', on ? 'bg-brand-subtle/60' : 'hover:bg-muted/50')}>
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Выбрать: ${p.name}`}
                            className="size-[18px] accent-primary"
                            checked={on}
                            onChange={(e) =>
                              setSelected((s) => {
                                const next = new Set(s)
                                if (e.target.checked) next.add(i)
                                else next.delete(i)
                                return next
                              })
                            }
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <button type="button" className="text-left font-semibold text-link hover:underline" onClick={() => setPreview(p)}>
                            {p.name}
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={cn('inline-flex rounded-md px-2 py-0.5 text-xs font-semibold', BADGE[g])}>
                            {docOf(p)}
                            {p.award && p.award !== docOf(p) ? ` — ${p.award}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">{p.theme || '—'}</td>
                        <td className="px-4 py-2.5">{p.team ? `«${p.team.replace(/^[«"]|[»"]$/g, '')}»` : '—'}</td>
                        <td className="px-4 py-2.5">
                          {p.school}
                          {p.grade ? `, ${p.grade}` : ''}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{p.date || '—'}</td>
                      </tr>
                    )
                  })}
                  {!shown.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        Никого не нашлось по заданным условиям.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Показано {shown.length} из {all.length} · нажмите на ФИО, чтобы открыть готовый бланк
            </p>
          </Step>
        </div>
      ) : null}

      {file ? (
        <div className="sticky bottom-4 z-30 mt-6 print:hidden">
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sidebar px-5 py-4 text-white shadow-lg">
            <div className="mr-auto min-w-0">
              <p className="font-bold">
                Выбрано {selected.size} из {all.length}
                {selected.size ? (
                  <span className="font-medium text-white/70">
                    {' '}
                    · победители {counts.winner}, призёры {counts.prizer}, участники {counts.part}
                  </span>
                ) : null}
              </p>
              <p className="text-xs text-white/70" aria-live="polite">
                {progress || 'В диалоге печати: A4, альбомная, масштаб 100%, поля — нет'}
              </p>
            </div>
            <Button variant="outline" className="border-white bg-white text-foreground hover:bg-white/90" onClick={onPrint} disabled={busy || !selected.size}>
              <Icon name="print" size={18} />
              Печать пачкой
            </Button>
            <Button onClick={onPdf} disabled={busy || !selected.size}>
              <Icon name="download" size={18} />
              Скачать единый PDF
            </Button>
          </div>
        </div>
      ) : null}

      <PreviewDialog participant={preview && onBlank(preview)} variant={preview ? variantFor(preview) : null} onClose={() => setPreview(null)} />

      {createPortal(
        <div id="cert-print" aria-hidden>
          {sheets.map((u) => (
            <div key={u} className="cert-sheet">
              <img src={u} alt="" />
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}

/** Печать только бланков: на время диалога печати прячем приложение и ставим A4 альбомную без полей. */
function printSheets() {
  const style = document.createElement('style')
  style.textContent = `@page{size:A4 landscape;margin:0}
@media print{
  body>*:not(#cert-print){display:none!important}
  html,body{margin:0!important;padding:0!important;background:#fff!important}
  #cert-print{display:block!important}
  #cert-print *{print-color-adjust:exact;-webkit-print-color-adjust:exact}
  .cert-sheet{width:297mm;height:209.4mm;overflow:hidden;break-after:page}
  .cert-sheet:last-child{break-after:auto}
  .cert-sheet img{display:block;width:100%;height:100%;object-fit:fill}
}`
  document.head.append(style)
  window.addEventListener('afterprint', () => style.remove(), { once: true })
  window.print()
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6 max-sm:p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-[0.8125rem] font-bold text-background">{n}</span>
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
      </div>
      {children}
    </section>
  )
}

const GROUPS: { key: AwardGroup; label: string }[] = [
  { key: 'winner', label: 'Победителям' },
  { key: 'prizer', label: 'Призёрам' },
  { key: 'part', label: 'Участникам' },
]

// Короткие подписи карточек: полное название группы уже в переключателе.
const CARD_LABEL: Record<string, string> = {
  winner1: 'Классический',
  winner2: 'С названием турнира',
  prizer: 'Классический',
  'part-blue': 'Синий',
  'part-dots': 'Серые точки',
}

// Образец для превью, пока файл не загружен. Константа: иначе превью перерисовывалось бы на каждый рендер.
const sample = (award: string): Participant => ({ name: 'Иванова Анна Сергеевна', team: 'Инженеры', school: 'Школа № 1', grade: '9', theme: '', score: '', award, type: '', mentor: '', date: '' })
const SAMPLES: Record<AwardGroup, Participant> = { winner: sample('Победитель'), prizer: sample('Призёр'), part: sample('Участник') }

function TemplatePicker({ choice, onChoose, sampleFor, eventTitle }: { choice: Record<AwardGroup, string>; onChoose: (g: AwardGroup, id: string) => void; sampleFor: (g: AwardGroup) => Participant | undefined; eventTitle: string }) {
  const [group, setGroup] = useState<AwardGroup>('winner')
  const variants = VARIANTS.filter((v) => v.group === group)
  const base = sampleFor(group) ?? SAMPLES[group]
  // Отложенное значение: превью не перерисовываются на каждую букву.
  const title = useDeferredValue(eventTitle)
  const person = useMemo(() => ({ ...base, event: title }), [base, title])
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {GROUPS.map((g) => {
          const active = g.key === group
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setGroup(g.key)}
              aria-pressed={active}
              className={cn(
                'inline-flex h-9 items-center rounded-full border px-4 text-[0.8125rem] font-semibold transition-colors',
                active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
              )}
            >
              {g.label}
            </button>
          )
        })}
      </div>
      <div role="radiogroup" aria-label={`Бланк: ${DOC_TYPES[group].toLowerCase()}`} className="grid grid-cols-3 gap-3 max-sm:grid-cols-2">
        {variants.map((v) => {
          const on = choice[group] === v.id
          return (
            <button key={v.id} type="button" role="radio" aria-checked={on} onClick={() => onChoose(group, v.id)} className="group grid content-start gap-2 text-left">
              <span
                className={cn(
                  'block overflow-hidden rounded-lg border bg-white transition-[border-color,box-shadow]',
                  on ? 'border-primary ring-1 ring-primary' : 'group-hover:border-foreground/40',
                )}
              >
                <Thumb participant={person} variant={v} />
              </span>
              <span className={cn('flex items-center gap-1.5 text-[0.8125rem]', on ? 'font-semibold' : 'text-muted-foreground')}>
                {on ? <Icon name="success" size={16} className="shrink-0 text-primary" /> : null}
                {CARD_LABEL[v.id] ?? v.label}
              </span>
            </button>
          )
        })}
      </div>
      {variants.length === 1 ? <p className="text-xs text-muted-foreground">Для этой группы пока один бланк.</p> : null}
    </div>
  )
}

/** Уменьшенная копия настоящего бланка: рисуем в полном размере и сжимаем. */
function Thumb({ participant, variant }: { participant: Participant; variant: (typeof VARIANTS)[number] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const full = document.createElement('canvas')
    void renderCert(full, participant, variant).then(() => {
      const c = ref.current
      if (!live || !c) return
      c.width = 400
      c.height = Math.round((400 * CH) / CW)
      const ctx = c.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(full, 0, 0, c.width, c.height)
    })
    return () => {
      live = false
    }
  }, [participant, variant])
  return <canvas ref={ref} aria-hidden className="block aspect-[1684/1190] h-auto w-full" />
}

function PreviewDialog({ participant, variant, onClose }: { participant: Participant | null; variant: (typeof VARIANTS)[number] | null; onClose: () => void }) {
  return (
    <Dialog open={participant !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {participant?.name} · {participant ? docOf(participant) : ''}
          </DialogTitle>
        </DialogHeader>
        {participant && variant ? (
          <canvas
            className="h-auto w-full rounded-lg border bg-white"
            ref={(c) => {
              if (c) void renderCert(c, participant, variant)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
