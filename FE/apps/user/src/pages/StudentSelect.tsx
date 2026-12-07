import { useCallback, useEffect, useState } from 'react'
import { PageTitle } from '@/components/Shell'
import { Button } from '@/components/ui/button'
import { useEnterKey } from '@/components/useEnterKey'
import { fetchStudents, type ClassInfo, type Student } from '../lib/api'
import type { Flow } from '../lib/useFlow'

/** show=false여도 자리는 유지해(invisible) 화면 높이를 항상 꽉 채운다. */
// 학년 > 반 > 번호 순으로 중요도가 낮아지도록 라벨·버튼 크기를 단계별로 줄인다
const LEVEL = {
  1: { label: 'mb-3 text-xl font-bold text-foreground', button: 'h-16 text-2xl' },
  2: { label: 'mb-2.5 text-lg font-semibold text-foreground/80', button: 'h-14 text-xl' },
  3: { label: 'mb-2 text-base font-semibold text-muted-foreground', button: 'h-12 text-lg' },
} as const

function Section({ label, show, level, children }: { label: string; show: boolean; level: 1 | 2 | 3; children: React.ReactNode }) {
  return (
    <section
      className={`flex flex-col ${show ? 'animate-in fade-in slide-in-from-top-2 duration-200' : 'invisible'}`}
    >
      <h2 className={LEVEL[level].label}>{label}</h2>
      {children}
    </section>
  )
}

/** 학년 → 반 → 번호를 한 페이지에서 단계적으로 노출하고, 이름은 서버에서 번호로 찾는다. */
export function StudentSelect({ classes, flow, onNext }: { classes: ClassInfo[]; flow: Flow; onNext: (f: Flow) => void }) {
  const [grade, setGrade] = useState(flow.grade)
  const [classNo, setClassNo] = useState(flow.classNo)
  const [number, setNumber] = useState(flow.number)
  // 어느 반의 목록인지 함께 들고 있어, 반을 바꾼 직후 이전 반 학생이 보이지 않게 한다
  const [roster, setRoster] = useState<{ key: string; students: Student[] } | null>(null)
  const [failed, setFailed] = useState(false)

  const grades = [...new Set(classes.map((c) => c.grade))].sort((a, b) => a - b)
  const classNos = [...new Set(classes.filter((c) => c.grade === grade).map((c) => c.classNo))].sort((a, b) => a - b)
  const selected = classes.find((c) => c.grade === grade && c.classNo === classNo)
  const key = `${grade}-${classNo}`
  const students = roster?.key === key ? roster.students : []
  const student = students.find((s) => s.number === number)

  useEffect(() => {
    if (!grade || !classNo) return
    let alive = true
    setFailed(false)
    fetchStudents(grade, classNo)
      .then((students) => alive && setRoster({ key: `${grade}-${classNo}`, students }))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [grade, classNo])

  const pickGrade = (g: number) => {
    if (g === grade) return
    setGrade(g)
    setClassNo(null) // 학년이 바뀌면 반·번호 초기화
    setNumber(null)
  }
  const pickClass = (c: number) => {
    if (c === classNo) return
    setClassNo(c)
    setNumber(null) // 반이 바뀌면 번호 초기화
  }

  const ready = !!(selected && student)
  const submit = useCallback(() => {
    if (selected && student) onNext({ step: 'symptom', grade, classNo, number: student.number, name: student.name })
  }, [selected, student, grade, classNo, onNext])
  useEnterKey(ready, submit)

  return (
    <>
      <PageTitle divider title="보건실 접수" sub="학년, 반, 번호를 골라 주세요." />
      <div className="flex flex-col gap-6">
        <Section label="학년" show level={1}>
          <div className="grid grid-cols-3 gap-5">
            {grades.map((g) => (
              <Button key={g} variant={grade === g ? 'default' : 'outline'} className={LEVEL[1].button} onClick={() => pickGrade(g)}>
                {g}학년
              </Button>
            ))}
          </div>
        </Section>
        <Section label="반" show={!!grade} level={2}>
          {grade && (
            <div className="grid grid-cols-4 gap-5">
              {classNos.map((c) => (
                <Button key={c} variant={classNo === c ? 'default' : 'outline'} className={LEVEL[2].button} onClick={() => pickClass(c)}>
                  {c}반
                </Button>
              ))}
            </div>
          )}
        </Section>
        <Section label="번호" show={!!(grade && classNo)} level={3}>
          {grade && classNo && (
            <div className="grid grid-cols-4 gap-5 md:grid-cols-8">
              {students.map(({ number: n }) => (
                <Button
                  key={n}
                  variant={number === n ? 'default' : 'outline'}
                  className={LEVEL[3].button}
                  onClick={() => setNumber(n)}
                >
                  {n}
                </Button>
              ))}
            </div>
          )}
        </Section>
      </div>
      {!classes.length && <p className="mt-4 text-sm text-destructive" role="alert">등록된 학급이 없어요. 보건 선생님께 알려 주세요.</p>}
      {failed && <p className="mt-4 text-sm text-destructive" role="alert">학생 목록을 불러오지 못했어요. 보건 선생님께 알려 주세요.</p>}
      {ready && (
        <div className="mt-6 flex items-center justify-end gap-6">
          <p className="text-[1.2rem] font-semibold" role="status">{student.name}</p>
          <Button className="h-[54px] min-w-[144px] text-[1.05rem]" onClick={submit}>다음</Button>
        </div>
      )}
    </>
  )
}
