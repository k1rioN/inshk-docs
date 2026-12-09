import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { api } from '@/api/generated'
import { PolytechLogo, VisualLoop } from '@/components/patterns/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { rise, stagger } from '@/lib/motion'

const schema = z.object({
  username: z.string().trim().min(1, 'Введите логин'),
  password: z.string().min(1, 'Введите пароль'),
})
type Values = z.infer<typeof schema>

/** Разрешаем возврат только на внутренние пути — без open redirect. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

function errorText(error: unknown) {
  if (typeof error === 'object' && error && 'status' in error) {
    if (error.status === 400) return 'Неверный логин или пароль.'
    if (error.status === 403) return 'Сессия устарела. Обновите страницу и попробуйте снова.'
    if (error.status === 'FETCH_ERROR') return 'Нет связи с сервером.'
  }
  return 'Не удалось войти. Попробуйте ещё раз.'
}

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  api.useAuthCsrfRetrieveQuery() // ставит cookie csrftoken до отправки формы
  const me = api.useAuthMeRetrieveQuery()
  const [login, { isLoading, error, reset }] = api.useAuthLoginCreateMutation()

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } })

  if (me.data) return <Navigate to={next} replace />

  async function onSubmit(values: Values) {
    try {
      await login({ login: values }).unwrap()
      navigate(next, { replace: true })
    } catch {
      form.setFocus('password')
    }
  }

  const { errors } = form.formState

  return (
    <div className="grid min-h-svh bg-card lg:grid-cols-[4fr_5fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:py-10">
        <PolytechLogo className="self-start" />

        <motion.div
          variants={stagger(0.05)}
          initial="initial"
          animate="animate"
          className="mx-auto flex w-full max-w-[34rem] flex-1 flex-col justify-center gap-8 py-12"
        >
          <motion.div variants={rise} className="space-y-3">
            <h1 className="text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">Вход в платформу</h1>
            <p className="text-[0.8125rem] text-muted-foreground">Для сотрудников Инженерной школы. Доступ выдаёт администратор платформы.</p>
          </motion.div>

          <motion.form variants={rise} onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-5" onChange={() => error && reset()}>
            <div className="grid gap-2">
              <Label htmlFor="username">Логин</Label>
              <Input
                id="username"
                autoComplete="username"
                autoFocus
                aria-invalid={!!errors.username}
                aria-describedby={errors.username ? 'username-error' : undefined}
                {...form.register('username')}
              />
              {errors.username ? (
                <p id="username-error" className="text-xs text-destructive">
                  {errors.username.message}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Пароль</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                {...form.register('password')}
              />
              {errors.password ? (
                <p id="password-error" className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="rounded-md bg-destructive/8 px-3 py-2 text-destructive">
                {errorText(error)}
              </p>
            ) : null}

            <Button type="submit" size="lg" disabled={isLoading} className="w-full">
              {isLoading ? 'Входим…' : 'Войти'}
            </Button>
          </motion.form>
        </motion.div>
      </div>

      {/* Колонки 640:800, как в макете 1440. Тёмная карточка с полями, как сайдбар; красный — только тонкая петля.
          Петля масштабируется с панелью, низ — на уровне первого поля. */}
      <div className="relative m-4 hidden overflow-hidden rounded-[28px] bg-sidebar lg:block" aria-hidden>
        <VisualLoop name="thin-red" className="absolute bottom-[calc(50%-40px)] -left-[6%] w-[125%] max-w-none" />
        <div className="absolute right-16 bottom-16 left-16 max-w-[35rem] space-y-4 text-white">
          <p className="text-xs font-extrabold tracking-[0.08em] text-white/60 uppercase">Платформа Инженерной школы</p>
          <p className="text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">Мероприятия, участники, расписание и документы — в одном месте</p>
        </div>
      </div>
    </div>
  )
}
