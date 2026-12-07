import { PersonCell } from '@/components/common/person-cell'
import { CalendarDays, ClipboardList, Hospital as HospitalIcon, Pencil, Trash2, UserRound } from 'lucide-react'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/common/date-picker'
import { useState } from 'react'
import { classLabel, today, useClasses, useHospital, type HospitalCare } from '@/lib/data'
import { ClassSelect } from '@/components/common/class-select'
import { Empty } from '@/components/common/empty'
import { Field } from '@/components/common/field'
import { Modal } from '@/components/common/modal'
import { PageHeader } from '@/components/common/page-header'
import { LoadState } from '@/components/common/load-state'
import { useConfirm } from '@/components/common/confirm'

const blank = (): HospitalCare => ({
  id: '', date: today(), grade: 0, classNo: 0, number: 0, studentName: '', hospital: '', transport: '119', reason: '', action: '',
})

export default function Hospital() {
  const crud = useHospital()
  const classes = useClasses()
  const [editing, setEditing] = useState<HospitalCare | null>(null)
  const patch = (p: Partial<HospitalCare>) => setEditing((e) => (e ? { ...e, ...p } : e))
  const rows = [...crud.items].sort((a, b) => b.date.localeCompare(a.date))

  const { ask, dialog } = useConfirm()
  return (
    <>
      {dialog}
      <PageHeader
        title="병원치료등록"
        desc="병원 이송·치료 내역 등록"
        actions={<Button variant="default" onClick={() => setEditing(blank())}>+ 병원치료 등록</Button>}
      />
      <LoadState of={[crud, classes]} />
      <Card className="gap-0 p-5 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead><CalendarDays aria-hidden="true" />일자</TableHead><TableHead><UserRound aria-hidden="true" />학생</TableHead><TableHead><HospitalIcon aria-hidden="true" />병원 / 이송</TableHead><TableHead><ClipboardList aria-hidden="true" />사유 / 조치사항</TableHead><TableHead>관리</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><b>{r.date}</b></TableCell>
                <TableCell><PersonCell name={r.studentName} sub={`${classLabel(r.grade, r.classNo)} ${r.number}번`} /></TableCell>
                <TableCell><b>{r.hospital}</b>{r.transport && <small><Badge variant="default">{r.transport}</Badge></small>}</TableCell>
                <TableCell><b>{r.reason}</b><small>{r.action || '조치사항 없음'}</small></TableCell>
                <TableCell className="actions">
                  <Button variant="outline" size="sm" onClick={() => setEditing({ ...r })}><Pencil aria-hidden="true" />수정</Button>
                  <Button variant="outline" className="text-destructive" size="sm" onClick={() => ask(`병원치료: ${r.date} ${classLabel(r.grade, r.classNo)} ${r.studentName}`, () => crud.remove(r))}><Trash2 aria-hidden="true" />삭제</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!crud.loading && !crud.error && !rows.length && <Empty>등록된 병원치료 내역이 없습니다.</Empty>}
      </Card>

      {editing && (
        <Modal
          title="병원치료 등록"
          onClose={() => setEditing(null)}
          onSubmit={async () => {
            if (!editing.grade || !(editing.number > 0) || !editing.studentName.trim() || !editing.hospital.trim() || !editing.reason.trim()) return alert('학년반, 번호, 이름, 병원, 증상/사유는 필수입니다.')
            if (await crud.save(editing)) setEditing(null)
          }}
        >
          <div className="row">
            <Field label="일자"><DatePicker value={editing.date} onChange={(v) => patch({ date: v })} /></Field>
            <Field label="이송 방법">
              <NativeSelect value={editing.transport} onChange={(e) => patch({ transport: e.target.value })}>
                {/* 서버에는 자유 입력으로 저장되어 목록에 없는 값이 있을 수 있다 */}
                {[...new Set(['119', '보호자', '교직원 동행', '직접 방문', '기타', editing.transport])].map((t) => <option key={t} value={t}>{t || '선택 안 함'}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <div className="row">
            <Field label="학년반"><ClassSelect classes={classes.items} grade={editing.grade} classNo={editing.classNo} onChange={(g, c) => patch({ grade: g, classNo: c })} /></Field>
            <Field label="번호"><input type="number" min={1} className="input" value={editing.number || ''} onChange={(e) => patch({ number: Number(e.target.value) })} /></Field>
            <Field label="학생 이름"><Input value={editing.studentName} onChange={(e) => patch({ studentName: e.target.value })} /></Field>
          </div>
          <Field label="병원"><Input value={editing.hospital} onChange={(e) => patch({ hospital: e.target.value })} /></Field>
          <Field label="증상 / 사유"><Input maxLength={255} value={editing.reason} onChange={(e) => patch({ reason: e.target.value })} /></Field>
          <Field label="조치사항"><Textarea value={editing.action} onChange={(e) => patch({ action: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
