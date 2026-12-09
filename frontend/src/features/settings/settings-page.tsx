import { useState } from 'react'
import { toast } from 'sonner'

import { api, type Settings } from '@/api/generated'
import { ErrorState } from '@/components/patterns/error-state'
import { FormErrors, NO_ERRORS, Panel, readErrors, SchemaField, type ApiFormErrors, type FieldValue } from '@/components/patterns/form'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

/** Правила распределения (ScheduleSettings): перерывы, шаг сетки и прочее — поля описывает сервер. */
export function SettingsPage() {
  const settings = api.usePlannerSettingsRetrieveQuery()
  return (
    <div className="max-w-3xl">
      <PageHeader title="Настройки распределения" description="Эти правила учитывают автоматическое распределение и проверки при ручной постановке в сетке." />
      {settings.isError ? <ErrorState onRetry={settings.refetch} /> : !settings.data ? <Skeleton className="h-80 rounded-xl" /> : <SettingsForm data={settings.data} />}
    </div>
  )
}

function SettingsForm({ data }: { data: Settings }) {
  const [values, setValues] = useState<Record<string, FieldValue>>(data.values)
  const [errors, setErrors] = useState<ApiFormErrors>(NO_ERRORS)
  const [save, { isLoading }] = api.usePlannerSettingsUpdateMutation()
  const dirty = JSON.stringify(values) !== JSON.stringify(data.values)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      const fresh = await save({ settingsUpdate: { values } }).unwrap()
      setValues(fresh.values)
      setErrors(NO_ERRORS)
      toast.success('Настройки сохранены. Они применятся при следующем распределении.')
    } catch (err) {
      const parsed = readErrors(err)
      setErrors(parsed)
      toast.error(parsed.detail ?? 'Не удалось сохранить.')
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Panel title="Правила">
        <div className="space-y-4">
          <FormErrors errors={errors.nonField} />
          <div className="grid gap-4 sm:grid-cols-2">
            {data.fields.map((f) => (
              <SchemaField
                key={f.name}
                field={f}
                value={values[f.name]}
                error={errors.fields[f.name]}
                onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))}
                className={f.type === 'checkbox' || f.type === 'textarea' || f.type === 'multiselect' ? 'sm:col-span-2' : undefined}
              />
            ))}
          </div>
        </div>
      </Panel>
      <div className="flex gap-2">
        <Button type="submit" disabled={isLoading || !dirty}>
          {isLoading ? 'Сохраняем…' : 'Сохранить'}
        </Button>
        {dirty ? (
          <Button type="button" variant="ghost" onClick={() => setValues(data.values)}>
            Сбросить
          </Button>
        ) : null}
      </div>
    </form>
  )
}
