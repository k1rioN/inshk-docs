import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { api, type CatalogItem, type FormField } from '@/api/generated'
import { useConfirm } from '@/components/patterns/confirm'
import { EmptyState } from '@/components/patterns/empty-state'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, FormErrors, NO_ERRORS, Panel, readErrors, SchemaField, type ApiFormErrors, type FieldValue } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { InlineRows, type InlineRow } from './inline-rows'
import { isKind, KINDS, type CatalogKind } from './kinds'

const Back = ({ to, children }: { to: string; children: string }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground">
    <Icon name="back" size={16} />
    {children}
  </Link>
)

/* ---------- /catalog ---------- */

export function CatalogIndexPage() {
  const sections = api.usePlannerCatalogSectionsQuery()
  return (
    <div>
      <PageHeader title="Справочники" description="Данные, на которых работает распределение: площадки, аудитории, мастер-классы, школы и преподаватели." />
      {sections.isError ? (
        <ErrorState onRetry={sections.refetch} />
      ) : !sections.data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sections.data.map((s) => {
            const meta = isKind(s.kind) ? KINDS[s.kind] : null
            return (
              <Link key={s.kind} to={`/catalog/${s.kind}`} className="group flex flex-col gap-3 rounded-xl border bg-card p-5 transition-colors hover:border-input hover:bg-muted/40">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg bg-brand-subtle text-brand-foreground">
                    <Icon name={meta?.icon ?? 'catalog'} size={20} />
                  </span>
                  <span className="text-2xl font-bold tabular-nums">{s.count}</span>
                </div>
                <div>
                  <h2 className="font-bold group-hover:underline">{s.title}</h2>
                  {meta ? <p className="text-[0.8125rem] text-muted-foreground">{meta.hint}</p> : null}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ---------- /catalog/:kind ---------- */

export function CatalogListPage() {
  const kind = useParams().kind
  if (!isKind(kind)) return <EmptyState icon="catalog" title="Такого справочника нет" action={<Back to="/catalog">Справочники</Back>} />
  return <CatalogList kind={kind} />
}

function CatalogList({ kind }: { kind: CatalogKind }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [search, setSearch] = useState(q)
  const list = api.usePlannerCatalogListQuery({ kind, q: q || undefined })
  const meta = KINDS[kind]

  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== q) setParams(search.trim() ? { q: search.trim() } : {})
    }, 300)
    return () => clearTimeout(t)
  }, [search, q, setParams])

  const n = list.data?.rows.length ?? 0
  return (
    <div>
      <PageHeader
        eyebrow={<Back to="/catalog">Справочники</Back>}
        title={list.data?.title ?? meta.one}
        description={list.data ? `${n} ${plural(n, 'запись', 'записи', 'записей')}${q ? ' по запросу' : ''}. ${meta.hint}.` : meta.hint}
        actions={
          <Button asChild>
            <Link to={`/catalog/${kind}/new`}>
              <Icon name="plus" size={18} />
              {meta.add}
            </Link>
          </Button>
        }
      />
      <div className="mb-4 flex justify-end">
        <div className="relative w-72 max-sm:w-full">
          <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Поиск" placeholder="Поиск" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      {list.isError ? (
        <ErrorState onRetry={list.refetch} />
      ) : !list.data ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : !list.data.rows.length ? (
        <EmptyState icon={meta.icon} title={q ? 'Ничего не нашлось' : 'Пока пусто'} description={q ? 'Проверьте написание.' : `Нажмите «${meta.add}».`} />
      ) : (
        <div className={cn('overflow-x-auto rounded-xl border bg-card transition-opacity', list.isFetching && 'opacity-60')}>
          <table className="stack w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs font-semibold text-muted-foreground">
                {list.data.headers.map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
                <th className="w-14" />
              </tr>
            </thead>
            <tbody>
              {list.data.rows.map((r) => (
                <tr key={r.id} className="border-b transition-colors last:border-0 hover:bg-muted/60">
                  {r.cells.map((c, i) => (
                    <td key={i} className={cn('px-4 py-3', i === 0 ? 'font-semibold' : c === '—' && 'text-muted-foreground')}>
                      {i === 0 ? (
                        <Link to={`/catalog/${kind}/${r.id}`} className="text-link hover:underline">
                          {c}
                        </Link>
                      ) : (
                        c
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" asChild>
                      <Link to={`/catalog/${kind}/${r.id}`} aria-label={`Изменить: ${r.cells[0]}`}>
                        <Icon name="edit" size={18} />
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------- /catalog/:kind/new и /catalog/:kind/:id ---------- */

export function CatalogItemPage() {
  const params = useParams()
  const kind = params.kind
  const id = params.id === 'new' || params.id === undefined ? null : Number(params.id)
  if (!isKind(kind)) return <EmptyState icon="catalog" title="Такого справочника нет" action={<Back to="/catalog">Справочники</Back>} />
  return id === null ? <NewItem kind={kind} /> : <ExistingItem kind={kind} id={id} />
}

function NewItem({ kind }: { kind: CatalogKind }) {
  const item = api.usePlannerCatalogNewRetrieveQuery({ kind })
  if (item.isError) return <ErrorState onRetry={item.refetch} />
  if (!item.data) return <Skeleton className="h-96 rounded-xl" />
  return <ItemForm kind={kind} item={item.data} />
}

function ExistingItem({ kind, id }: { kind: CatalogKind; id: number }) {
  const item = api.usePlannerCatalogItemQuery({ kind, id })
  if (item.isError)
    return (item.error as { status?: number }).status === 404 ? (
      <EmptyState icon="catalog" title="Запись не найдена" description="Возможно, её уже удалили." action={<Back to={`/catalog/${kind}`}>К списку</Back>} />
    ) : (
      <ErrorState onRetry={item.refetch} />
    )
  if (!item.data) return <Skeleton className="h-96 rounded-xl" />
  // key: после сохранения форма берёт свежие значения с сервера (новые строки получают id).
  return <ItemForm key={JSON.stringify(item.data.inline?.rows.map((r) => r.id) ?? [])} kind={kind} item={item.data} />
}

/** Подряд идущие флажки — одной строкой, как «Доски» в макете. */
function groupFields(fields: FormField[]) {
  const groups: FormField[][] = []
  for (const f of fields) {
    const last = groups.at(-1)
    if (f.type === 'checkbox' && last?.[0]?.type === 'checkbox') last.push(f)
    else groups.push([f])
  }
  return groups
}

const WIDE_TYPES = new Set(['textarea', 'multiselect'])

function ItemForm({ kind, item }: { kind: CatalogKind; item: CatalogItem }) {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const meta = KINDS[kind]
  const [values, setValues] = useState<Record<string, FieldValue>>(item.values)
  const [rows, setRows] = useState<InlineRow[]>(item.inline?.rows ?? [])
  const [errors, setErrors] = useState<ApiFormErrors>(NO_ERRORS)
  const [create, { isLoading: creating }] = api.usePlannerCatalogCreateMutation()
  const [update, { isLoading: updating }] = api.usePlannerCatalogUpdateMutation()
  const [destroy, { isLoading: deleting }] = api.usePlannerCatalogDestroyMutation()
  const saving = creating || updating

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      if (item.id === null) {
        const saved = await create({ kind, catalogSave: { values } }).unwrap()
        toast.success(`Сохранено: «${saved.label}».`)
        // Окна аудитории и классы школы заводятся уже у созданной записи.
        navigate(kind === 'room' || kind === 'school' ? `/catalog/${kind}/${saved.id}` : `/catalog/${kind}`, { replace: true })
      } else {
        await update({ kind, id: item.id, catalogSave: { values, ...(item.inline ? { inline: rows } : {}) } }).unwrap()
        setErrors(NO_ERRORS)
        toast.success('Изменения сохранены.')
      }
    } catch (err) {
      const parsed = readErrors(err)
      setErrors(parsed)
      toast.error(parsed.detail ?? 'Не удалось сохранить.')
    }
  }

  async function onDelete() {
    if (item.id === null) return
    const yes = await confirm({
      title: `Удалить «${item.label}»?`,
      description: 'Запись исчезнет из справочника. Если на неё ссылаются заявки или занятия, удалить не получится.',
      confirmLabel: 'Удалить',
      danger: true,
    })
    if (!yes) return
    try {
      await destroy({ kind, id: item.id }).unwrap()
      toast.success('Запись удалена.')
      navigate(`/catalog/${kind}`, { replace: true })
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось удалить запись.'))
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-5xl">
      <PageHeader
        eyebrow={<Back to={`/catalog/${kind}`}>{item.title}</Back>}
        title={item.id === null ? `Новая запись: ${meta.one.toLowerCase()}` : `${meta.one} ${item.label}`}
        actions={
          item.id !== null ? (
            <Button type="button" variant="ghost" className="text-brand-foreground hover:text-brand-foreground" onClick={onDelete} disabled={deleting}>
              <Icon name="trash" size={18} />
              Удалить
            </Button>
          ) : null
        }
      />
      <div className="space-y-6">
        <Panel title="Параметры">
          <div className="space-y-4">
            <FormErrors errors={errors.nonField} />
            <div className="grid gap-4 sm:grid-cols-2">
              {groupFields(item.fields).map((group) =>
                group.length > 1 ? (
                  <div key={group[0]!.name} className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
                    {group.map((f) => (
                      <SchemaField key={f.name} field={f} value={values[f.name]} error={errors.fields[f.name]} onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))} />
                    ))}
                  </div>
                ) : (
                  <SchemaField
                    key={group[0]!.name}
                    field={group[0]!}
                    value={values[group[0]!.name]}
                    error={errors.fields[group[0]!.name]}
                    onChange={(v) => setValues((p) => ({ ...p, [group[0]!.name]: v }))}
                    className={WIDE_TYPES.has(group[0]!.type) ? 'sm:col-span-2' : undefined}
                  />
                ),
              )}
            </div>
          </div>
        </Panel>

        {item.inline ? (
          <Panel title={item.inline.title}>
            {kind === 'room' ? <p className="-mt-2 mb-4 text-[0.8125rem] text-muted-foreground">Когда аудиторию можно занимать. Окна можно менять и в сетке на день.</p> : null}
            <InlineRows fields={item.inline.fields} rows={rows} onChange={setRows} rowErrors={errors.rows} formErrors={errors.nonForm} addLabel={kind === 'room' ? 'Добавить окно' : 'Добавить класс'} />
            {kind === 'room' ? (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs text-muted-foreground">
                <Icon name="info" size={16} className="shrink-0" />
                Занятия, которые после изменения окна перестанут в него помещаться, получат статус «конфликт».
              </p>
            ) : null}
          </Panel>
        ) : item.id === null && (kind === 'room' || kind === 'school') ? (
          <p className="text-[0.8125rem] text-muted-foreground">{kind === 'room' ? 'Окна доступности' : 'Классы'} можно будет добавить после сохранения.</p>
        ) : null}

        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Сохраняем…' : item.id === null ? 'Создать' : 'Сохранить'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate(`/catalog/${kind}`)}>
            Отменить
          </Button>
        </div>
      </div>
    </form>
  )
}
