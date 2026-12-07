import { Pencil, School, Trash2, UserRound } from 'lucide-react'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useRef, useState } from 'react'
import { classLabel, currentSchoolYear, uploadClassExcel, useClasses, type ClassInfo } from '@/lib/data'
import { Empty } from '@/components/common/empty'
import { Field } from '@/components/common/field'
import { Modal } from '@/components/common/modal'
import { PageHeader } from '@/components/common/page-header'
import { LoadState } from '@/components/common/load-state'
import { errorMessage } from '@/lib/api'
import { useConfirm } from '@/components/common/confirm'

export default function Classes() {
  const crud = useClasses()
  const fileRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState<ClassInfo | null>(null)
  const [message, setMessage] = useState('')
  const rows = [...crud.items].sort((a, b) => a.grade - b.grade || a.classNo - b.classNo)

  const save = async () => {
    if (!editing) return
    if (!(editing.grade > 0) || !(editing.classNo > 0)) return alert('학년과 반은 1 이상의 숫자여야 합니다.')
    if (crud.items.some((c) => c.id !== editing.id && c.grade === editing.grade && c.classNo === editing.classNo)) {
      return alert('이미 등록된 학년반입니다.')
    }
    if (!(editing.studentCount >= 0)) return alert('학생 수는 0 이상의 숫자여야 합니다.')
    if (await crud.save(editing)) setEditing(null)
  }

  const upload = async (file: File) => {
    setMessage('업로드 중…')
    try {
      const r = await uploadClassExcel(file)
      setMessage(`${r.totalProcessed}건을 처리했습니다. (신규 ${r.insertedCount}건, 갱신 ${r.updatedCount}건)`)
    } catch (e) {
      setMessage(errorMessage(e))
    }
    await crud.reload()
  }

  const { ask, dialog } = useConfirm()
  return (
    <>
      {dialog}
      <PageHeader
        title="학년반등록"
        desc="학년·반 정보 관리"
        actions={
          <>
            <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}>엑셀 업로드</Button>{' '}
            <Button variant="default" onClick={() => setEditing({ id: '', schoolYear: currentSchoolYear(), grade: 1, classNo: 1, teacher: '', studentCount: 25 })}>+ 학년반 등록</Button>
          </>
        }
      />
      <LoadState of={[crud]} />
      {message && <Card className="gap-0 p-5" style={{ marginBottom: 16 }}>{message}</Card>}
      <p className="muted" style={{ marginBottom: 8 }}>{currentSchoolYear()}학년도 학년반 · 엑셀 양식(.xlsx): 1행 제목 / A열 학년도 · B열 학년 · C열 반 · D열 담임 · E열 학생 수 (이미 있는 학년반은 담임과 학생 수를 덮어쓰며, 빈 칸도 그대로 반영됩니다)</p>
      <Card className="gap-0 p-5 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead><School aria-hidden="true" />학년반</TableHead><TableHead><UserRound aria-hidden="true" />담임</TableHead><TableHead className="num">학생 수</TableHead><TableHead>관리</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell><b>{classLabel(c.grade, c.classNo)}</b></TableCell><TableCell>{c.teacher}</TableCell><TableCell className="num">{c.studentCount}</TableCell>
                <TableCell className="actions">
                  <Button variant="outline" size="sm" onClick={() => setEditing({ ...c })}><Pencil aria-hidden="true" />수정</Button>
                  <Button variant="outline" className="text-destructive" size="sm" onClick={() => ask(`학년반: ${classLabel(c.grade, c.classNo)}`, () => crud.remove(c))}><Trash2 aria-hidden="true" />삭제</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!crud.loading && !crud.error && !rows.length && <Empty>등록된 학년반이 없습니다.</Empty>}
      </Card>

      {editing && (
        <Modal title="학년반" onClose={() => setEditing(null)} onSubmit={save}>
          <div className="row">
            <Field label="학년"><input type="number" min={1} className="input" value={editing.grade} onChange={(e) => setEditing({ ...editing, grade: Number(e.target.value) })} /></Field>
            <Field label="반"><input type="number" min={1} className="input" value={editing.classNo} onChange={(e) => setEditing({ ...editing, classNo: Number(e.target.value) })} /></Field>
          </div>
          <Field label="담임"><Input value={editing.teacher} onChange={(e) => setEditing({ ...editing, teacher: e.target.value })} /></Field>
          <Field label="학생 수" hint="키오스크의 번호 버튼 개수로 사용합니다."><input type="number" min={0} className="input" value={editing.studentCount} onChange={(e) => setEditing({ ...editing, studentCount: Number(e.target.value) })} /></Field>
        </Modal>
      )}
    </>
  )
}
