import { CalendarDays, Pencil, Pill, Trash2 } from 'lucide-react'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/common/date-picker'
import { useState } from 'react'
import { nameMap, today, useCodes, usePurchases, type Purchase } from '@/lib/data'
import { Empty } from '@/components/common/empty'
import { Field } from '@/components/common/field'
import { Modal } from '@/components/common/modal'
import { PageHeader } from '@/components/common/page-header'
import { LoadState } from '@/components/common/load-state'
import { useConfirm } from '@/components/common/confirm'

const blank = (): Purchase => ({
  id: '', date: today(), medicineId: '', medicineName: '', qty: 1, unitPrice: 0, supplier: '', unit: null, expiryDate: null,
})

export default function Purchases() {
  const crud = usePurchases()
  const codeList = useCodes()
  const codes = codeList.items
  const names = nameMap(codes)
  const medicines = codes.filter((c) => c.group === 'medicine' && c.active)
  const [editing, setEditing] = useState<Purchase | null>(null)
  const patch = (p: Partial<Purchase>) => setEditing((e) => (e ? { ...e, ...p } : e))
  const rows = [...crud.items].sort((a, b) => b.date.localeCompare(a.date))

  const { ask, dialog } = useConfirm()
  return (
    <>
      {dialog}
      <PageHeader
        title="약품구입등록"
        desc="약품 구입수량 등록"
        actions={<Button variant="default" onClick={() => setEditing(blank())}>+ 구입 등록</Button>}
      />
      <LoadState of={[crud, codeList]} />
      <Card className="gap-0 p-5 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead><CalendarDays aria-hidden="true" />보건일자</TableHead><TableHead><Pill aria-hidden="true" />약품 / 공급처</TableHead><TableHead className="num">구입수량</TableHead><TableHead className="num">단가</TableHead><TableHead>관리</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><b>{r.date}</b></TableCell>
                <TableCell><b>{names[r.medicineId] ?? r.medicineName}</b><small>{r.supplier || '공급처 없음'}</small></TableCell>
                <TableCell className="num">{r.qty}</TableCell><TableCell className="num">{r.unitPrice.toLocaleString()}</TableCell>
                <TableCell className="actions">
                  <Button variant="outline" size="sm" onClick={() => setEditing({ ...r })}><Pencil aria-hidden="true" />수정</Button>
                  <Button variant="outline" className="text-destructive" size="sm" onClick={() => ask(`약품구입: ${r.date} ${names[r.medicineId] ?? r.medicineName} ${r.qty}개`, () => crud.remove(r))}><Trash2 aria-hidden="true" />삭제</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!crud.loading && !crud.error && !rows.length && <Empty>등록된 구입 내역이 없습니다.</Empty>}
      </Card>

      {editing && (
        <Modal
          title="약품 구입 등록"
          onClose={() => setEditing(null)}
          onSubmit={async () => {
            if (!editing.medicineId || editing.qty < 1) return alert('약품과 1 이상의 수량을 입력하세요.')
            if (!(editing.unitPrice >= 0)) return alert('단가는 0 이상이어야 합니다.')
            const medicineName = names[editing.medicineId] ?? editing.medicineName
            if (await crud.save({ ...editing, medicineName })) setEditing(null)
          }}
        >
          <Field label="보건일자"><DatePicker value={editing.date} onChange={(v) => patch({ date: v })} /></Field>
          <Field label="약품" hint="목록에 없는 약품은 공통코드등록에서 먼저 추가하세요.">
            <NativeSelect value={editing.medicineId} onChange={(e) => patch({ medicineId: e.target.value })}>
              <option value="">선택</option>
              {medicines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              {editing.medicineId && !medicines.some((m) => m.id === editing.medicineId) && <option value={editing.medicineId}>{names[editing.medicineId] ?? editing.medicineName}</option>}
            </NativeSelect>
          </Field>
          <Field label="구입수량"><input type="number" min={1} className="input" value={editing.qty} onChange={(e) => patch({ qty: Number(e.target.value) })} /></Field>
          <Field label="단가(원)"><input type="number" min={0} className="input" value={editing.unitPrice} onChange={(e) => patch({ unitPrice: Number(e.target.value) })} /></Field>
          <Field label="공급처"><Input maxLength={100} value={editing.supplier} onChange={(e) => patch({ supplier: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
