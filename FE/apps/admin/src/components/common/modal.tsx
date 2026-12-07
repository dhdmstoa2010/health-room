import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

export function Modal({
  title, onClose, onSubmit, submitLabel = '저장', submitVariant = 'default', children,
}: {
  title: string
  onClose: () => void
  /** 서버에 저장하는 동안에는 버튼이 잠긴다 */
  onSubmit?: () => unknown
  submitLabel?: string
  submitVariant?: 'default' | 'destructive'
  children: ReactNode
}) {
  const [pending, setPending] = useState(false)
  const submit = async () => {
    if (!onSubmit || pending) return
    setPending(true)
    try {
      await onSubmit()
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="gap-0 p-0">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="border-b border-border px-6 py-4"><DialogTitle>{title}</DialogTitle></div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
            <Button variant="outline" type="button" onClick={onClose}>취소</Button>
            {onSubmit && <Button type="submit" variant={submitVariant} disabled={pending}>{pending ? '저장 중…' : submitLabel}</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
