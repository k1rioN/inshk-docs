import { useState } from 'react'
import { toast } from 'sonner'

import { api, type RolesEnum, type User } from '@/api/generated'
import { useUser } from '@/app/auth'
import { ErrorState } from '@/components/patterns/error-state'
import { Checkbox, Field, FormErrors, NO_ERRORS, readErrors } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtStamp } from '@/lib/format'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { Pill, TableCard, TD, TH, TR } from '../registry/shared'

const ROLE_HINT: Record<RolesEnum, string> = {
  admin: 'Всё, включая пользователей и журнал',
  operator: 'Заявки, сетка, дипломы, загрузка участников',
  pdn_officer: 'Видит ФИО по коду, читает журнал',
  viewer: 'Только просмотр расписания и результатов',
}

type Editing = { mode: 'create' } | { mode: 'edit'; user: User } | null

export function UsersPage() {
  const q = api.useUsersRetrieveQuery()
  const [editing, setEditing] = useState<Editing>(null)

  return (
    <div>
      <PageHeader
        title="Пользователи и роли"
        description="Роль определяет, какие разделы видит сотрудник. Удалять учётные записи нельзя — только отключать: так в журнале остаётся, кто что делал."
        actions={
          <Button onClick={() => setEditing({ mode: 'create' })}>
            <Icon name="plus" size={18} />
            Добавить
          </Button>
        }
      />
      {q.isError ? (
        <ErrorState onRetry={q.refetch} />
      ) : !q.data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <TableCard minWidth={760}>
          <thead>
            <tr className="border-b">
              <th className={TH}>Сотрудник</th>
              <th className={TH}>Роли</th>
              <th className={cn(TH, 'w-40')}>Последний вход</th>
              <th className={cn(TH, 'w-28')}>Статус</th>
            </tr>
          </thead>
          <tbody>
            {q.data.users.map((u) => (
              <tr key={u.id} className={cn(TR, !u.is_active && 'opacity-60')}>
                <td className={TD}>
                  <button type="button" className="text-left font-semibold hover:underline" onClick={() => setEditing({ mode: 'edit', user: u })}>
                    {u.full_name || u.username}
                  </button>
                  <p className="text-xs text-muted-foreground">{u.username}</p>
                </td>
                <td className={TD}>
                  <div className="flex flex-wrap gap-1.5">
                    {u.is_superuser ? <Pill tone="brand">Суперпользователь</Pill> : null}
                    {u.roles.map((r) => (
                      <Pill key={r}>{q.data!.roles.find((x) => x.code === r)?.title ?? r}</Pill>
                    ))}
                    {!u.roles.length && !u.is_superuser ? <span className="text-xs text-muted-foreground">нет ролей</span> : null}
                  </div>
                </td>
                <td className={cn(TD, 'text-[0.8125rem] text-muted-foreground')}>{u.last_login ? fmtStamp(u.last_login) : 'не входил'}</td>
                <td className={TD}>{u.is_active ? <Pill tone="assigned">Активен</Pill> : <Pill>Отключён</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
      {editing && q.data ? <UserDialog editing={editing} roles={q.data.roles} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

function UserDialog({ editing, roles, onClose }: { editing: NonNullable<Editing>; roles: { code: string; title: string }[]; onClose: () => void }) {
  const me = useUser()
  const user = editing.mode === 'edit' ? editing.user : null
  const isMe = user?.username === me.username
  const [form, setForm] = useState({
    username: user?.username ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    password: '',
    roles: user?.roles ?? (['operator'] as RolesEnum[]),
    is_active: user?.is_active ?? true,
  })
  const [errors, setErrors] = useState(NO_ERRORS)
  const [create, c] = api.useUsersCreateMutation()
  const [update, u] = api.useUsersPartialUpdateMutation()
  const busy = c.isLoading || u.isLoading

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const toggleRole = (r: RolesEnum, on: boolean) => set('roles', on ? [...form.roles, r] : form.roles.filter((x) => x !== r))

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors(NO_ERRORS)
    const body = { ...form, password: form.password || undefined }
    try {
      if (user) {
        await update({ id: user.id, patchedUserWrite: { ...body, username: undefined } }).unwrap()
        toast.success('Изменения сохранены')
      } else {
        await create({ userWrite: body }).unwrap()
        toast.success(`Пользователь ${form.username} создан`)
      }
      onClose()
    } catch (err) {
      setErrors(readErrors(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{user ? (user.full_name || user.username) : 'Новый пользователь'}</DialogTitle>
          <DialogDescription>{user ? `Логин: ${user.username}` : 'Логин и пароль передайте сотруднику лично.'}</DialogDescription>
        </DialogHeader>
        <form id="user-form" onSubmit={onSubmit} className="grid gap-4">
          {user ? null : (
            <Field label="Логин" required error={errors.fields.username}>
              {(id, d) => <Input id={id} aria-describedby={d} value={form.username} onChange={(e) => set('username', e.target.value)} autoComplete="off" />}
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Фамилия" error={errors.fields.last_name}>
              {(id, d) => <Input id={id} aria-describedby={d} value={form.last_name} onChange={(e) => set('last_name', e.target.value)} />}
            </Field>
            <Field label="Имя" error={errors.fields.first_name}>
              {(id, d) => <Input id={id} aria-describedby={d} value={form.first_name} onChange={(e) => set('first_name', e.target.value)} />}
            </Field>
          </div>
          <Field label={user ? 'Новый пароль' : 'Пароль'} required={!user} error={errors.fields.password} help={user ? 'Оставьте пустым, чтобы не менять.' : 'Не короче 8 символов, не только цифры.'}>
            {(id, d) => <Input id={id} aria-describedby={d} type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />}
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-[0.8125rem] font-semibold">Роли</legend>
            {roles.map((r) => {
              const code = r.code as RolesEnum
              const locked = isMe && code === 'admin'
              return (
                <Checkbox
                  key={code}
                  checked={form.roles.includes(code)}
                  disabled={locked}
                  onChange={(e) => toggleRole(code, e.target.checked)}
                  label={
                    <span>
                      {r.title}
                      <span className="block text-xs text-muted-foreground">{locked ? 'Свою роль администратора снять нельзя' : ROLE_HINT[code]}</span>
                    </span>
                  }
                />
              )
            })}
            {errors.fields.roles ? <p className="text-xs text-destructive">{errors.fields.roles.join(' ')}</p> : null}
          </fieldset>
          {user ? <Checkbox label="Учётная запись активна" checked={form.is_active} disabled={isMe} onChange={(e) => set('is_active', e.target.checked)} /> : null}
          <FormErrors errors={errors.nonField} />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" form="user-form" disabled={busy}>
            {busy ? 'Сохраняем…' : user ? 'Сохранить' : 'Создать'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
