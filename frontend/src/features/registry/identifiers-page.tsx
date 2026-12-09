import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { api, type LookupResult } from '@/api/generated'
import { useUser } from '@/app/auth'
import { hasAnyRole } from '@/app/roles'
import { useConfirm } from '@/components/patterns/confirm'
import { ErrorState } from '@/components/patterns/error-state'
import { errorMessage, Field, FormErrors, NO_ERRORS, Panel, readErrors } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { fmtDate, plural } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { Mono, Pill, TableCard, TD, TH, TR } from './shared'

export function IdentifiersPage() {
  const user = useUser()
  const canIssue = hasAnyRole(user.roles, ['admin', 'operator'])
  const canLookup = hasAnyRole(user.roles, ['pdn_officer'])

  return (
    <div>
      <PageHeader
        title="Идентификаторы"
        description="Каждый участник получает логин (ivanov.ii) и обезличенный код ES-XXXXX. В выгрузках результатов виден только код — ФИО по нему находит уполномоченный по ПДн, и каждый такой поиск пишется в журнал."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <ByEvent canIssue={canIssue} />
        {canLookup ? (
          <LookupPanel />
        ) : (
          <Panel title="Узнать ФИО по коду">
            <p className="text-[0.8125rem] text-muted-foreground">Обратный поиск доступен только уполномоченному по ПДн. Роль назначает администратор в разделе «Пользователи и роли».</p>
          </Panel>
        )}
      </div>
    </div>
  )
}

function ByEvent({ canIssue }: { canIssue: boolean }) {
  const events = api.useRegistryEventsListQuery()
  const missing = api.useRegistryParticipantsListQuery({ ids: 'missing', limit: 1 })
  const [issue, { isLoading }] = api.useRegistryIdentifiersIssueCreateMutation()
  const confirm = useConfirm()

  async function run(eventId: number | null, title: string) {
    const ok = await confirm({
      title: 'Выдать логины и коды?',
      description: `Получат ${title}, у кого их ещё нет. Уже выданные не меняются — их можно смело раздавать повторно.`,
      confirmLabel: 'Выдать',
    })
    if (!ok) return
    try {
      const r = await issue({ issue: eventId ? { event_id: eventId } : { all_missing: true } }).unwrap()
      toast.success(r.issued ? `Выдано: ${r.issued}` : 'У всех уже есть ID — ничего не изменилось.')
    } catch (e) {
      toast.error(errorMessage(e, 'Не удалось выдать ID.'))
    }
  }

  if (events.isError) return <ErrorState onRetry={events.refetch} />
  if (!events.data) return <Skeleton className="h-64 rounded-xl" />
  const left = missing.data?.count ?? 0

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4">
        <div>
          <p className="font-semibold">{left ? `Без ID: ${left} ${plural(left, 'участник', 'участника', 'участников')}` : 'У всех участников есть ID'}</p>
          <p className="text-[0.8125rem] text-muted-foreground">Логин строится по ФИО, при совпадении добавляется цифра: ivanov.ii2.</p>
        </div>
        {canIssue && left ? (
          <Button onClick={() => run(null, 'все участники')} disabled={isLoading}>
            <Icon name="identifiers" size={18} />
            Выдать всем
          </Button>
        ) : null}
      </div>

      {!events.data.length ? (
        <p className="text-muted-foreground">
          Мероприятий с участниками пока нет. <Link to="/participants/import" className="underline">Загрузите таблицу</Link>, чтобы они появились.
        </p>
      ) : (
        <TableCard minWidth={640}>
          <thead>
            <tr className="border-b">
              <th className={TH}>Мероприятие</th>
              <th className={cn(TH, 'w-32')}>Участников</th>
              <th className={cn(TH, 'w-40')}>С ID</th>
              {canIssue ? <th className={cn(TH, 'w-32')} /> : null}
            </tr>
          </thead>
          <tbody>
            {events.data.map((e) => {
              const done = e.with_ids >= e.participants
              return (
                <tr key={e.id} className={TR}>
                  <td className={TD}>
                    <Link to={`/participants?event=${e.id}`} className="font-semibold hover:underline">
                      {e.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">{fmtDate(e.date)}</p>
                  </td>
                  <td className={cn(TD, 'tabular-nums')}>{e.participants}</td>
                  <td className={TD}>
                    <Pill tone={done ? 'assigned' : 'pending'}>
                      {e.with_ids} из {e.participants}
                    </Pill>
                  </td>
                  {canIssue ? (
                    <td className={cn(TD, 'text-right')}>
                      {done ? null : (
                        <Button size="sm" variant="outline" disabled={isLoading} onClick={() => run(e.id, `участники «${e.title}»`)}>
                          Выдать
                        </Button>
                      )}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </TableCard>
      )}
    </div>
  )
}

function LookupPanel() {
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [found, setFound] = useState<LookupResult | null>(null)
  const [errors, setErrors] = useState(NO_ERRORS)
  const [lookup, { isLoading }] = api.useRegistryIdentifiersLookupCreateMutation()

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors(NO_ERRORS)
    setFound(null)
    try {
      setFound(await lookup({ lookup: { value: value.trim(), reason: reason.trim() } }).unwrap())
    } catch (err) {
      const parsed = readErrors(err)
      if (Object.keys(parsed.fields).length || parsed.nonField.length) setErrors(parsed)
      else toast.error(errorMessage(err, 'Не нашли участника с таким кодом или логином.'))
    }
  }

  return (
    <Panel title="Узнать ФИО по коду">
      <form onSubmit={onSubmit} className="grid gap-4">
        <p className="flex gap-2 rounded-lg bg-status-pending-bg px-3 py-2 text-xs text-status-pending">
          <Icon name="lock" size={16} className="shrink-0" />
          Каждый запрос попадает в журнал вместе с причиной и вашим логином.
        </p>
        <Field label="Код или логин" required error={errors.fields.value} help="Например, ES-7K4QM или ivanov.ii">
          {(id, d) => <Input id={id} aria-describedby={d} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" autoComplete="off" />}
        </Field>
        <Field label="Зачем нужно ФИО" required error={errors.fields.reason} help="Например: «вручение диплома победителю, запрос школы № 1535»">
          {(id, d) => <Textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />}
        </Field>
        <FormErrors errors={errors.nonField} />
        <Button type="submit" disabled={isLoading || !value.trim() || reason.trim().length < 5}>
          <Icon name="search" size={18} />
          {isLoading ? 'Ищем…' : 'Найти'}
        </Button>
      </form>

      {found ? (
        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t pt-4 text-sm">
          <dt className="text-muted-foreground">ФИО</dt>
          <dd className="font-semibold">
            <Link to={`/participants/${found.id}`} className="hover:underline">
              {found.full_name}
            </Link>
          </dd>
          <dt className="text-muted-foreground">Школа</dt>
          <dd>
            {found.school}
            {found.school_class ? `, ${found.school_class}` : ''}
          </dd>
          {found.birth_date ? (
            <>
              <dt className="text-muted-foreground">Дата рождения</dt>
              <dd>{fmtDate(found.birth_date)}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Логин / код</dt>
          <dd>
            <Mono>{found.login}</Mono> · <Mono>{found.code}</Mono>
          </dd>
        </dl>
      ) : null}
    </Panel>
  )
}
