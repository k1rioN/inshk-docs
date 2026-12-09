import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { api } from '@/api/generated'
import { PolytechLogo, VisualLoop } from '@/components/patterns/brand'
import { ErrorState } from '@/components/patterns/error-state'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { RequestForm } from '@/features/requests/request-form'
import { Icon } from '@/lib/icons'

/** Публичная часть: школа записывает класс без входа. Логика — planner.forms.RequestForm на бэкенде. */
function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-8">
          <Link to="/request" aria-label="Заявка в Инженерную школу">
            <PolytechLogo className="h-9" />
          </Link>
          <span className="hidden border-l pl-4 text-[0.8125rem] text-muted-foreground sm:inline">Инженерная школа · заявки для школ</span>
          <Link to="/login" className="ml-auto text-[0.8125rem] font-semibold hover:underline">
            Вход для сотрудников
          </Link>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="py-6 text-center text-xs text-muted-foreground">© Московский Политех · Инженерная школа</footer>
    </div>
  )
}

const STEPS = ['Заполните заявку — 5 минут', 'Координатор подберёт время и аудитории', 'Он свяжется с вами по телефону или почте из заявки']

export function PublicRequestPage() {
  api.useAuthCsrfRetrieveQuery() // cookie csrftoken до отправки формы
  const options = api.usePublicRequestFormRetrieveQuery()
  const [create] = api.usePublicRequestsCreateMutation()
  const navigate = useNavigate()

  return (
    <PublicShell>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-12">
        <aside className="relative lg:sticky lg:top-8 lg:self-start">
          <p className="text-xs font-extrabold tracking-[0.08em] text-brand-foreground uppercase">Для школ</p>
          <h1 className="mt-3 text-[2.25rem] leading-[1.1] font-extrabold tracking-tight text-balance max-sm:text-[1.75rem]">
            Запишите класс на занятия в Инженерной школе
          </h1>
          <p className="mt-4 text-sm text-muted-foreground text-pretty">
            Выберите мероприятие или отдельные мастер-классы и удобные дни. Расписание подберём сами.
          </p>
          <ol className="mt-6 space-y-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-[0.8125rem]">
                <span className={i === 0 ? 'grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-white' : 'grid size-6 shrink-0 place-items-center rounded-full border bg-card text-xs font-bold'}>
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
          <VisualLoop name="red" className="mt-10 hidden w-64 lg:block" />
        </aside>

        <div>
          {options.isError ? (
            <ErrorState description="Форма временно недоступна. Попробуйте обновить страницу чуть позже." onRetry={options.refetch} />
          ) : !options.data ? (
            <div className="space-y-6">
              <Skeleton className="h-56 rounded-xl" />
              <Skeleton className="h-72 rounded-xl" />
            </div>
          ) : (
            <RequestForm
              mode="public"
              options={options.data}
              submitLabel="Отправить заявку"
              footnote={<p className="text-xs text-muted-foreground">Ответим в течение двух рабочих дней.</p>}
              submit={async (payload) => {
                const created = await create({ requestCreate: payload }).unwrap()
                navigate(`/request/done/${created.id}`)
              }}
            />
          )}
        </div>
      </div>
    </PublicShell>
  )
}

export function PublicRequestDonePage() {
  const id = Number(useParams().id)
  const summary = api.usePublicRequestsRetrieveQuery({ id }, { skip: !Number.isFinite(id) })
  const s = summary.data

  return (
    <PublicShell>
      <div className="relative isolate overflow-hidden px-4 py-12 sm:py-20">
        <VisualLoop name="red" className="absolute top-1/3 right-[-8rem] -z-10 hidden w-[36rem] opacity-90 lg:block" />
        <section className="mx-auto max-w-xl rounded-2xl border bg-card px-6 py-8 text-center shadow-sm sm:px-10">
          {summary.isError ? (
            <>
              <h1 className="text-2xl font-bold">Заявка не найдена</h1>
              <p className="mt-2 text-sm text-muted-foreground">Детали заявки видны только в том браузере, из которого её отправили.</p>
            </>
          ) : !s ? (
            <Skeleton className="mx-auto h-48 rounded-xl" />
          ) : (
            <>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-status-assigned-bg text-status-assigned">
                <Icon name="success" size={24} />
              </span>
              <h1 className="mt-4 text-[1.75rem] font-bold tracking-tight">Заявка отправлена</h1>
              <p className="mt-2 text-sm text-muted-foreground text-pretty">
                Номер заявки — {s.id}. Координатор проверит свободные аудитории и свяжется с вами{s.email ? ` — в том числе по адресу ${s.email}` : ''}.
              </p>
              <dl className="mt-6 grid gap-2.5 rounded-xl bg-muted px-5 py-4 text-left text-[0.8125rem] sm:grid-cols-[9rem_1fr]">
                {s.event ? <Row label="Мероприятие">{s.event}</Row> : null}
                {s.master_classes.length ? <Row label="Мастер-классы">{s.master_classes.join('; ')}</Row> : null}
                {s.days.length ? <Row label="Удобные дни">{s.days.join(' · ')}</Row> : null}
                <Row label="Группа">
                  {[s.school, s.classes, `${s.participants} уч.`].filter(Boolean).join(' · ')}
                </Row>
                {s.site ? <Row label="Площадка">{s.site}</Row> : null}
              </dl>
            </>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="outline" asChild>
              <Link to="/request">Отправить ещё одну заявку</Link>
            </Button>
            <Button variant="ghost" asChild>
              <a href="https://mospolytech.ru/" rel="noopener">
                На сайт Политеха
              </a>
            </Button>
          </div>
        </section>
      </div>
    </PublicShell>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </>
  )
}
