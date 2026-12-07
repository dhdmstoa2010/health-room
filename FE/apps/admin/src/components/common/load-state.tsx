import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** 서버에서 읽는 중이거나 실패했을 때의 안내. 빈 목록과 실패를 구분해 보여준다. */
export function LoadState({ of }: { of: { loading: boolean; error: string; reload: () => unknown }[] }) {
  const failed = of.filter((r) => r.error)
  if (failed.length) {
    return (
      <Card className="no-print mb-4 flex-row items-center gap-3 p-4" role="alert">
        <p className="flex-1 text-sm text-destructive">불러오지 못했습니다. {failed[0].error}</p>
        <Button variant="outline" size="sm" onClick={() => failed.forEach((r) => void r.reload())}>다시 시도</Button>
      </Card>
    )
  }
  return of.some((r) => r.loading) ? <p className="muted no-print" style={{ marginBottom: 8 }}>불러오는 중…</p> : null
}
