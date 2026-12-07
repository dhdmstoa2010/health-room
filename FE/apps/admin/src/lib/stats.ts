import type { LedgerRow } from '@/lib/data'

/** 통계 초기화 시점(월)부터 시작하는 12개월 (학년도 기준) */
export function academicMonths(year: number, resetMonth: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = ((resetMonth - 1 + i) % 12) + 1
    const y = resetMonth - 1 + i >= 12 ? year + 1 : year
    return { key: `${y}-${String(m).padStart(2, '0')}`, label: `${m}월` }
  })
}

/** 현재 날짜가 속한 학년도 */
export function currentAcademicYear(resetMonth: number): number {
  const now = new Date()
  return now.getMonth() + 1 >= resetMonth ? now.getFullYear() : now.getFullYear() - 1
}

export function countBy<T>(rows: T[], keyOf: (r: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) out[keyOf(r)] = (out[keyOf(r)] ?? 0) + 1
  return out
}

/** 약품 하나의 입출고 내역 (일자순, 같은 날은 기록된 순서) */
export function ledgerFor(medicineId: string, ledger: LedgerRow[]): LedgerRow[] {
  return ledger.filter((e) => e.medicineId === medicineId).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
}

export const signedQty = (e: LedgerRow) => (e.kind === '입고' ? e.qty : -e.qty)

export function stockOf(medicineId: string, ledger: LedgerRow[]): number {
  return ledgerFor(medicineId, ledger).reduce((s, e) => s + signedQty(e), 0)
}
