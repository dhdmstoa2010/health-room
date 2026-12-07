import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/common/date-picker'
import { CalendarDays, ClipboardList, Pencil, Stethoscope, Trash2, UserRound, CalendarArrowUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  ETC_SYMPTOM, changeLogDate, classLabel, nameMap, today, useClasses, useCodes, useLogs, type HealthLog,
} from '@/lib/data'
import { errorMessage } from '@/lib/api'
import { BarList } from '@/components/common/bar-list'
import { ClassSelect } from '@/components/common/class-select'
import { Empty } from '@/components/common/empty'
import { Field } from '@/components/common/field'
import { Modal } from '@/components/common/modal'
import { PageHeader } from '@/components/common/page-header'
import { LoadState } from '@/components/common/load-state'
import { countBy } from '@/lib/stats'
import { symptomColors } from '@/lib/palette'
import { useConfirm } from '@/components/common/confirm'
import { SearchInput } from '@/components/common/search-input'

function SymptomBadge({ name, color }: { name?: string; color?: string }) {
  if (!name) return <Badge variant="secondary">-</Badge>
  return <Badge variant="outline" style={color ? { color, background: `color-mix(in srgb, ${color} 12%, white)`, borderColor: `color-mix(in srgb, ${color} 30%, white)` } : undefined}>{name}</Badge>
}

const monthStart = () => today().slice(0, 8) + '01'

const blank = (): HealthLog => ({
  id: '', date: today(), time: new Date().toTimeString().slice(0, 5), grade: 0, classNo: 0, number: 0,
  studentName: '', symptomId: '', symptomDetail: '', treatment: '', medicines: [], note: '', treatmentCode: null, gender: null,
})

export default function HealthLogs() {
  const codeList = useCodes()
  const codes = codeList.items
  const symColors = useMemo(() => symptomColors(codes), [codes])
  const classList = useClasses()
  const classes = classList.items
  const names = nameMap(codes)
  const symptoms = codes.filter((c) => c.group === 'symptom' && c.active)
  const medicines = codes.filter((c) => c.group === 'medicine' && c.active)

  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(today())
  const logs = useLogs(from, to)
  const [keyword, setKeyword] = useState('')
  const [editing, setEditing] = useState<HealthLog | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [moving, setMoving] = useState<{ log: HealthLog; date: string } | null>(null)

  const rows = useMemo(
    () =>
      logs.items
        .filter((l) => !keyword || [l.studentName, l.treatment, l.symptomDetail].some((v) => v.includes(keyword)))
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)),
    [logs.items, keyword],
  )

  // 약품 수불 / 증상 분류 통계 (조회된 보건일지 기준)
  const stats = useMemo(() => {
    const symptom = Object.entries(countBy(rows, (r) => names[r.symptomId] ?? '미분류'))
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
    const used: Record<string, number> = {}
    for (const r of rows) for (const m of r.medicines) {
      const label = names[m.medicineId] ?? m.name
      used[label] = (used[label] ?? 0) + m.qty
    }
    const medicine = Object.entries(used).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
    return { symptom, medicine }
  }, [rows, names])

  const openNew = () => { setEditing(blank()); setIsNew(true) }
  const openEdit = (l: HealthLog) => { setEditing(structuredClone(l)); setIsNew(false) }

  const submit = async () => {
    if (!editing) return
    if (!editing.grade || !(editing.number > 0) || !editing.studentName.trim() || !editing.symptomId) {
      alert('학년반, 번호, 학생 이름, 증상분류는 필수입니다.')
      return
    }
    const meds = editing.medicines
      .filter((m) => m.medicineId && m.qty > 0)
      .map((m) => ({ ...m, name: names[m.medicineId] ?? m.name }))
    if (await logs.save({ ...editing, studentName: editing.studentName.trim(), medicines: meds })) setEditing(null)
  }

  const patch = (p: Partial<HealthLog>) => setEditing((e) => (e ? { ...e, ...p } : e))

  const { ask, dialog } = useConfirm()
  return (
    <>
      {dialog}
      <PageHeader
        title="보건일지"
        desc="방문 학생의 증상·처치 내역 관리"
        actions={<Button variant="default" onClick={openNew}>+ 보건일지 등록</Button>}
      />

      <LoadState of={[logs, codeList, classList]} />

      <div>
        <Card className="gap-0 p-5">
          <div className="toolbar">
            <DatePicker value={from} onChange={(v) => setFrom(v)} />
            <span>~</span>
            <DatePicker value={to} onChange={(v) => setTo(v)} />
            <SearchInput placeholder="학생 이름 / 처치 검색" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            <span className="spacer" />
            <span className="muted">총 {rows.length}건</span>
          </div>
          <div className="table-wrap">
            <Table className="two-line">
              <TableHeader>
                <TableRow>
                  <TableHead><CalendarDays aria-hidden="true" />일시</TableHead>
                  <TableHead><UserRound aria-hidden="true" />학생</TableHead>
                  <TableHead><Stethoscope aria-hidden="true" />증상</TableHead>
                  <TableHead><ClipboardList aria-hidden="true" />처치 / 약품</TableHead>
                  <TableHead>관리</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <b>{l.date}</b>
                      <small>{l.time}</small>
                    </TableCell>
                    <TableCell>
                      <div className="person">
                        <i aria-hidden="true">{l.studentName.slice(0, 1)}</i>
                        <div>
                          <b>{l.studentName}</b>
                          <small>{classLabel(l.grade, l.classNo)} {l.number}번</small>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <SymptomBadge name={names[l.symptomId] ?? l.symptomId} color={symColors[names[l.symptomId]]} />
                      <small>{l.symptomDetail || '상세 없음'}</small>
                    </TableCell>
                    <TableCell>
                      <b>{l.treatment || '-'}</b>
                      <small>{l.medicines.map((m) => `${names[m.medicineId] ?? m.name} ${m.qty}`).join(', ') || '약품 없음'}</small>
                    </TableCell>
                    <TableCell className="actions">
                      <Button variant="outline" size="sm" onClick={() => openEdit(l)}><Pencil aria-hidden="true" />수정</Button>
                      <Button variant="outline" size="sm" onClick={() => setMoving({ log: l, date: l.date })}><CalendarArrowUp aria-hidden="true" />일자변경</Button>
                      <Button variant="outline" className="text-destructive" size="sm" onClick={() => ask(`보건일지: ${l.date} ${classLabel(l.grade, l.classNo)} ${l.studentName}`, () => logs.remove(l))}><Trash2 aria-hidden="true" />삭제</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!logs.loading && !logs.error && !rows.length && <Empty>조회된 보건일지가 없습니다.</Empty>}
          </div>
        </Card>

        <div className="grid cols-2" style={{ marginTop: 16, alignItems: 'start' }}>
          <Card className="gap-0 p-5">
            <h2>증상분류 통계</h2>
            <BarList items={stats.symptom} colors={symColors} />
          </Card>
          <Card className="gap-0 p-5">
            <h2>약품 사용(출고)</h2>
            <BarList items={stats.medicine} />
            <Button variant="outline" size="sm" style={{ marginTop: 12 }} onClick={() => void logs.reload()}>통계 재계산</Button>
          </Card>
        </div>
      </div>

      {editing && (
        <Modal title={isNew ? '보건일지 등록' : '보건일지 수정'} onClose={() => setEditing(null)} onSubmit={submit}>
          <div className="row">
            <Field label="일자"><DatePicker value={editing.date} onChange={(v) => patch({ date: v })} /></Field>
            <Field label="시간"><input type="time" className="input" value={editing.time} onChange={(e) => patch({ time: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label="학년반">
              <ClassSelect classes={classes} grade={editing.grade} classNo={editing.classNo} onChange={(g, c) => patch({ grade: g, classNo: c })} />
            </Field>
            <Field label="번호"><input type="number" min={1} className="input" value={editing.number || ''} onChange={(e) => patch({ number: Number(e.target.value) })} /></Field>
            <Field label="학생 이름"><Input value={editing.studentName} onChange={(e) => patch({ studentName: e.target.value })} /></Field>
          </div>
          <Field label="증상분류">
            <NativeSelect value={editing.symptomId} onChange={(e) => patch({ symptomId: e.target.value })}>
              <option value="">선택</option>
              {symptoms.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              {/* 키오스크 직접 입력, 또는 사용안함으로 바뀐 기존 증상 */}
              {!symptoms.some((s) => s.id === ETC_SYMPTOM) && <option value={ETC_SYMPTOM}>기타</option>}
              {editing.symptomId && editing.symptomId !== ETC_SYMPTOM && !symptoms.some((s) => s.id === editing.symptomId) && (
                <option value={editing.symptomId}>{names[editing.symptomId] ?? editing.symptomId}</option>
              )}
            </NativeSelect>
          </Field>
          <Field label="증상 상세"><Input maxLength={255} value={editing.symptomDetail} onChange={(e) => patch({ symptomDetail: e.target.value })} /></Field>
          <Field label="처치 내용">
            <Textarea maxLength={255} value={editing.treatment} onChange={(e) => patch({ treatment: e.target.value })} />
          </Field>
          <Field label="처치 약품">
            {editing.medicines.map((m, i) => (
              <div className="row" key={i} style={{ marginBottom: 6 }}>
                <NativeSelect value={m.medicineId} onChange={(e) => patch({ medicines: editing.medicines.map((x, j) => (j === i ? { ...x, medicineId: e.target.value } : x)) })}>
                  <option value="">약품 선택</option>
                  {medicines.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  {m.medicineId && !medicines.some((c) => c.id === m.medicineId) && <option value={m.medicineId}>{names[m.medicineId] ?? m.name}</option>}
                </NativeSelect>
                <input type="number" min={1} className="input" value={m.qty} onChange={(e) => patch({ medicines: editing.medicines.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)) })} />
                <Button variant="outline" type="button" size="sm" style={{ flex: '0 0 auto' }} onClick={() => patch({ medicines: editing.medicines.filter((_, j) => j !== i) })}>삭제</Button>
              </div>
            ))}
            <div><Button variant="outline" type="button" size="sm" onClick={() => patch({ medicines: [...editing.medicines, { medicineId: '', qty: 1, name: '' }] })}>+ 약품 추가</Button></div>
          </Field>
          <Field label="비고"><Input value={editing.note} onChange={(e) => patch({ note: e.target.value })} /></Field>
        </Modal>
      )}

      {moving && (
        <Modal
          title="보건일지 일자변경"
          onClose={() => setMoving(null)}
          submitLabel="변경"
          onSubmit={async () => {
            if (!moving.date) return
            try {
              await changeLogDate(moving.log.id, moving.date)
              setMoving(null)
            } catch (e) {
              alert(errorMessage(e))
            }
            await logs.reload()
          }}
        >
          <p className="muted" style={{ marginBottom: 12 }}>{moving.log.studentName} · {names[moving.log.symptomId]} · 현재 {moving.log.date}</p>
          <Field label="변경할 일자">
            <DatePicker value={moving.date} onChange={(v) => setMoving({ ...moving, date: v })} />
          </Field>
        </Modal>
      )}
    </>
  )
}
