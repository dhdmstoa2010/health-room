import { PersonCell } from '@/components/common/person-cell'
import { CalendarDays, HeartPulse, Pencil, Phone, Trash2, UserRound } from 'lucide-react'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useState } from 'react'
import { classLabel, currentSchoolYear, useChronic, useClasses, type Chronic as ChronicT } from '@/lib/data'
import { ClassSelect } from '@/components/common/class-select'
import { Empty } from '@/components/common/empty'
import { Field } from '@/components/common/field'
import { Modal } from '@/components/common/modal'
import { PageHeader } from '@/components/common/page-header'
import { LoadState } from '@/components/common/load-state'
import { useConfirm } from '@/components/common/confirm'

const blank = (): ChronicT => ({
  id: '', schoolYear: currentSchoolYear(), grade: 0, classNo: 0, number: 0, studentName: '', disease: '', contact: '', guide: '', registeredAt: '',
})

export default function Chronic() {
  const crud = useChronic()
  const classes = useClasses()
  const [editing, setEditing] = useState<ChronicT | null>(null)
  const patch = (p: Partial<ChronicT>) => setEditing((e) => (e ? { ...e, ...p } : e))
  const rows = [...crud.items].sort((a, b) => a.grade - b.grade || a.classNo - b.classNo)

  const { ask, dialog } = useConfirm()
  return (
    <>
      {dialog}
      <PageHeader
        title="요양호자등록"
        desc="지속 관리 대상 학생 등록"
        actions={<Button variant="default" onClick={() => setEditing(blank())}>+ 요양호자 등록</Button>}
      />
      <LoadState of={[crud, classes]} />
      <Card className="gap-0 p-5 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead><UserRound aria-hidden="true" />학생</TableHead><TableHead><HeartPulse aria-hidden="true" />병명 / 관리 안내</TableHead><TableHead><Phone aria-hidden="true" />비상연락처</TableHead><TableHead><CalendarDays aria-hidden="true" />등록일</TableHead><TableHead>관리</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell><PersonCell name={r.studentName} sub={`${classLabel(r.grade, r.classNo)} ${r.number}번`} /></TableCell>
                <TableCell><Badge variant="secondary">{r.disease}</Badge><small>{r.guide || '안내 없음'}</small></TableCell>
                <TableCell><b>{r.contact || '-'}</b></TableCell><TableCell>{r.registeredAt}</TableCell>
                <TableCell className="actions">
                  <Button variant="outline" size="sm" onClick={() => setEditing({ ...r })}><Pencil aria-hidden="true" />수정</Button>
                  <Button variant="outline" className="text-destructive" size="sm" onClick={() => ask(`요양호자: ${classLabel(r.grade, r.classNo)} ${r.studentName} (${r.disease})`, () => crud.remove(r))}><Trash2 aria-hidden="true" />삭제</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!crud.loading && !crud.error && !rows.length && <Empty>등록된 요양호자가 없습니다.</Empty>}
      </Card>

      {editing && (
        <Modal
          title="요양호자 등록"
          onClose={() => setEditing(null)}
          onSubmit={async () => {
            if (!editing.grade || !(editing.number > 0) || !editing.studentName.trim() || !editing.disease.trim()) return alert('학년반, 번호, 이름, 병명은 필수입니다.')
            if (await crud.save(editing)) setEditing(null)
          }}
        >
          <div className="row">
            <Field label="학년반"><ClassSelect classes={classes.items} grade={editing.grade} classNo={editing.classNo} onChange={(g, c) => patch({ grade: g, classNo: c })} /></Field>
            <Field label="번호"><input type="number" min={1} className="input" value={editing.number || ''} onChange={(e) => patch({ number: Number(e.target.value) })} /></Field>
            <Field label="학생 이름"><Input value={editing.studentName} onChange={(e) => patch({ studentName: e.target.value })} /></Field>
          </div>
          <Field label="병명"><Input maxLength={150} value={editing.disease} onChange={(e) => patch({ disease: e.target.value })} /></Field>
          <Field label="비상연락처"><Input maxLength={100} value={editing.contact} onChange={(e) => patch({ contact: e.target.value })} /></Field>
          <Field label="관리 안내" hint="증상, 주의할 점, 대처 방법"><Textarea value={editing.guide} onChange={(e) => patch({ guide: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
