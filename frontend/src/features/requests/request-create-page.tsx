import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { api } from '@/api/generated'
import { ErrorState } from '@/components/patterns/error-state'
import { PageHeader } from '@/components/patterns/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { Icon } from '@/lib/icons'
import { RequestForm } from './request-form'

export function RequestCreatePage() {
  const navigate = useNavigate()
  const options = api.usePlannerRequestFormRetrieveQuery()
  const [create] = api.usePlannerRequestsCreateMutation()

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={
          <Link to="/requests" className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground">
            <Icon name="back" size={16} />
            Заявки
          </Link>
        }
        title="Новая заявка"
        description="Заявка от школы по телефону или почте. Проверки те же, что у формы на сайте, кроме согласия на обработку данных."
      />
      {options.isError ? (
        <ErrorState onRetry={options.refetch} />
      ) : !options.data ? (
        <div className="space-y-6">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : (
        <RequestForm
          mode="staff"
          options={options.data}
          submitLabel="Создать заявку"
          submit={async (payload) => {
            const created = await create({ requestCreate: payload }).unwrap()
            toast.success(`Заявка №${created.id} создана.`)
            navigate(`/requests/${created.id}`)
          }}
        />
      )}
    </div>
  )
}
