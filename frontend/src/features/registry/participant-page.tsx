import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { api, type ParticipantDetailRead } from '@/api/generated'
import { useUser } from '@/app/auth'
import { hasAnyRole } from '@/app/roles'
import { useConfirm } from '@/components/patterns/confirm'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, Field, FormErrors, NO_ERRORS, Panel, readErrors, type ApiFormErrors } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtDate, fmtShort, fmtStamp } from '@/lib/format'
import { Icon } from '@/lib/icons'

import { Mono, Pill } from './shared'

export function ParticipantPage() {
  const { id } = useParams()
  const q = api.useRegistryParticipantsRetrieveQuery({ id: Number(id) })
  if (q.isError) return <ErrorState onRetry={q.refetch} />
  if (!q.data) return <Skeleton className="h-96 rounded-xl" />
  return <ParticipantView key={q.data.id} p={q.data} />
}

function ParticipantView({ p }: { p: ParticipantDetailRead }) {
  const user = useUser()
  const canEdit = hasAnyRole(user.roles, ['admin', 'operator'])
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [save, { isLoading: saving }] = api.useRegistryParticipantsPartialUpdateMutation()
  const [remove, { isLoading: removing }] = api.useRegistryParticipantsDestroyMutation()
  const [issue, { isLoading: issuing }] = api.useRegistryIdentifiersIssueCreateMutation()
  const [form, setForm] = useState({
    last_name: p.last_name,
    first_name: p.first_name,
    middle_name: p.middle_name ?? '',
    school_class: p.school_class ?? '',
    birth_date: p.birth_date ?? '',
  })
  const [errors, setErrors] = useState<ApiFormErrors>(NO_ERRORS)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== ((p[k] as string | null | undefined) ?? ''))

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    setErrors(NO_ERRORS)
    try {
      await save({ id: p.id, patchedParticipantUpdate: { ...form, birth_date: form.birth_date || null } }).unwrap()
      toast.success('Сохранено')
    } catch (err) {
      setErrors(readErrors(err))
    }
  }

  async function onReviewed() {
    try {
      await save({ id: p.id, patchedParticipantUpdate: { needs_review: false } }).unwrap()
      toast.success('Отметка снята')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function onIssue() {
    try {
      await issue({ issue: { participant_ids: [p.id] } }).unwrap()
      toast.success('Логин и код выданы')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function onDelete() {
    const ok = await confirm({
      title: 'Удалить участника?',
      description: `${p.full_name} пропадёт из реестра вместе с участием в мероприятиях. Если ему уже выдавали документы, удалить не получится.`,
      confirmLabel: 'Удалить',
      danger: true,
    })
    if (!ok) return
    try {
      await remove({ id: p.id }).unwrap()
      toast.success('Участник удалён')
      navigate('/participants')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link to="/participants" className="inline-flex items-center gap-1 text-[0.8125rem] text-muted-foreground hover:text-foreground">
            <Icon name="back" size={16} />
            Участники
          </Link>
        }
        title={p.full_name}
        description={`${p.school.name}${p.school_class ? `, ${p.school_class} класс` : ''} · в реестре с ${fmtDate(p.created_at.slice(0, 10))}`}
        actions={
          canEdit ? (
            <Button variant="destructive" onClick={onDelete} disabled={removing}>
              <Icon name="trash" size={18} />
              Удалить
            </Button>
          ) : null
        }
      />

      {p.needs_review ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-pending/30 bg-status-pending-bg px-5 py-4 text-status-pending">
          <div className="flex items-start gap-3">
            <Icon name="info" size={20} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Нужна проверка</p>
              <p className="text-[0.8125rem]">{p.review_note || 'Данные в новой таблице расходятся с реестром.'} Исправьте класс, если он изменился, и снимите отметку.</p>
            </div>
          </div>
          {canEdit ? (
            <Button variant="outline" onClick={onReviewed} disabled={saving}>
              <Icon name="check" size={18} />
              Проверено
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Panel title="Данные участника">
            <form onSubmit={onSave} className="grid gap-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Фамилия" required error={errors.fields.last_name}>
                  {(fid, d) => <Input id={fid} aria-describedby={d} value={form.last_name} onChange={set('last_name')} disabled={!canEdit} />}
                </Field>
                <Field label="Имя" required error={errors.fields.first_name}>
                  {(fid, d) => <Input id={fid} aria-describedby={d} value={form.first_name} onChange={set('first_name')} disabled={!canEdit} />}
                </Field>
                <Field label="Отчество" error={errors.fields.middle_name}>
                  {(fid, d) => <Input id={fid} aria-describedby={d} value={form.middle_name} onChange={set('middle_name')} disabled={!canEdit} />}
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Класс" help="Например: 10А" error={errors.fields.school_class}>
                  {(fid, d) => <Input id={fid} aria-describedby={d} value={form.school_class} onChange={set('school_class')} disabled={!canEdit} />}
                </Field>
                <Field label="Дата рождения" error={errors.fields.birth_date}>
                  {(fid, d) => <Input id={fid} type="date" aria-describedby={d} value={form.birth_date} onChange={set('birth_date')} disabled={!canEdit} />}
                </Field>
              </div>
              <FormErrors errors={[...errors.nonField, ...errors.nonForm]} />
              {canEdit ? (
                <div>
                  <Button type="submit" disabled={!dirty || saving}>
                    {saving ? 'Сохраняем…' : 'Сохранить'}
                  </Button>
                </div>
              ) : null}
            </form>
          </Panel>

          <Panel title="Мероприятия" aside={p.participations.length || undefined}>
            {p.participations.length ? (
              <ul className="divide-y">
                {p.participations.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-semibold">{x.event.title}</p>
                      <p className="text-[0.8125rem] text-muted-foreground">
                        {fmtShort(x.event.date)}
                        {x.team ? ` · команда «${x.team}»` : ''}
                        {x.theme ? ` · ${x.theme}` : ''}
                        {x.score ? ` · ${x.score} баллов` : ''}
                      </p>
                    </div>
                    {x.award ? <Pill tone={/побед/i.test(x.award) ? 'brand' : /приз/i.test(x.award) ? 'repeat' : 'neutral'}>{x.award}</Pill> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Пока не участвовал ни в одном мероприятии из реестра.</p>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Идентификаторы">
            {p.login && p.code ? (
              <dl className="grid gap-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Логин</dt>
                  <dd>
                    <Mono className="text-base font-semibold">{p.login}</Mono>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Обезличенный код — для результатов без ФИО</dt>
                  <dd>
                    <Mono className="text-base font-semibold">{p.code}</Mono>
                  </dd>
                </div>
                {p.ids_issued_at ? <p className="text-xs text-muted-foreground">Выданы {fmtStamp(p.ids_issued_at)}</p> : null}
              </dl>
            ) : (
              <div className="space-y-3">
                <p className="text-muted-foreground">Логин и код ещё не выданы.</p>
                {canEdit ? (
                  <Button variant="outline" onClick={onIssue} disabled={issuing}>
                    <Icon name="identifiers" size={18} />
                    Выдать
                  </Button>
                ) : null}
              </div>
            )}
          </Panel>

          <Panel title="Выданные документы" aside={p.issued_documents.length || undefined}>
            {p.issued_documents.length ? (
              <ul className="divide-y">
                {p.issued_documents.map((d) => (
                  <li key={d.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Mono className="font-semibold">{d.number}</Mono>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {d.kind_label}
                      {d.event ? ` · ${d.event.title}` : ''} · {fmtStamp(d.issued_at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Документов пока нет.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}
