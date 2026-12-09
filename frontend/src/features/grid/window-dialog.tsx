import { useState } from 'react'
import { toast } from 'sonner'

import { api, type GridRoom } from '@/api/generated'
import { useConfirm } from '@/components/patterns/confirm'
import { errorMessage, Field } from '@/components/patterns/form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { fmtShort, plural } from '@/lib/format'

export type WindowDraft = { room: GridRoom; id: number | null; time_from: string; time_to: string }

/** Окно аудитории: когда она свободна для занятий в этот день. Вместо prompt() из grid.js. */
export function WindowDialog({ draft, date, onClose }: { draft: WindowDraft | null; date: string; onClose: () => void }) {
  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        {draft ? <WindowForm key={`${draft.room.id}-${draft.id}-${draft.time_from}`} draft={draft} date={date} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function WindowForm({ draft, date, onClose }: { draft: WindowDraft; date: string; onClose: () => void }) {
  const confirm = useConfirm()
  const [from, setFrom] = useState(draft.time_from)
  const [to, setTo] = useState(draft.time_to)
  const [save, { isLoading }] = api.usePlannerWindowsCreateMutation()

  async function send(body: Parameters<typeof save>[0]['window'], ok: string) {
    try {
      const res = await save({ window: body }).unwrap()
      toast.success(ok)
      if (res.released)
        toast.warning(`${res.released} ${plural(res.released, 'занятие перестало', 'занятия перестали', 'занятий перестали')} помещаться — статус «конфликт».`)
      onClose()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function onDelete() {
    if (!draft.id) return
    const yes = await confirm({
      title: 'Удалить окно?',
      description: 'Занятия в этом окне получат статус «конфликт» и будут ждать нового места.',
      confirmLabel: 'Удалить окно',
      danger: true,
    })
    if (yes) await send({ id: draft.id, delete: true }, 'Окно удалено.')
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void send(
          draft.id ? { id: draft.id, time_from: from, time_to: to } : { room_id: draft.room.id, date, time_from: from, time_to: to },
          draft.id ? 'Окно изменено.' : 'Окно добавлено.',
        )
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {draft.room.label}: {draft.id ? 'окно' : 'новое окно'} на {fmtShort(date)}
        </DialogTitle>
        <DialogDescription>Время, когда аудитория свободна для мастер-классов.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <Field label="С">{(id) => <Input id={id} type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="По">{(id) => <Input id={id} type="time" required value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      <DialogFooter className="sm:justify-between">
        {draft.id ? (
          <Button type="button" variant="ghost" className="text-brand-foreground" onClick={onDelete} disabled={isLoading}>
            Удалить окно
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={isLoading || !from || !to}>
          Сохранить
        </Button>
      </DialogFooter>
    </form>
  )
}
