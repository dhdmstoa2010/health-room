import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage, query } from '@/lib/api'

/* ---------- types ---------- */
export type CodeGroup = 'symptom' | 'medicine'
/** id 는 보건일지·구입 내역이 참조하는 코드 값(code), serverId 는 수정·삭제에 쓰는 DB id */
export type Code = {
  id: string
  serverId: string
  group: CodeGroup
  name: string
  active: boolean
  sortOrder: number
  parentCode: string | null
  description: string | null
}
export type ClassInfo = { id: string; schoolYear: number; grade: number; classNo: number; teacher: string; studentCount: number }
export type MedUse = { medicineId: string; qty: number; name: string }
export type HealthLog = {
  id: string
  date: string
  time: string
  grade: number
  classNo: number
  number: number
  studentName: string
  symptomId: string
  symptomDetail: string
  treatment: string
  medicines: MedUse[]
  note: string
  /** 화면에서 고치지 않지만 수정할 때 그대로 돌려보내야 하는 값 */
  treatmentCode: string | null
  gender: string | null
}
export type HospitalCare = {
  id: string
  date: string
  grade: number
  classNo: number
  number: number
  studentName: string
  hospital: string
  transport: string
  reason: string
  action: string
}
export type Chronic = {
  id: string
  schoolYear: number
  grade: number
  classNo: number
  number: number
  studentName: string
  disease: string
  contact: string
  guide: string
  registeredAt: string
}
export type Purchase = {
  id: string
  date: string
  medicineId: string
  medicineName: string
  qty: number
  unitPrice: number
  supplier: string
  unit: string | null
  expiryDate: string | null
}
/** stock 은 이 기록을 남긴 직후의 서버 재고 (서버는 마지막 기록의 stock 으로 재고 부족을 판단한다) */
export type LedgerRow = { id: number; date: string; medicineId: string; kind: '입고' | '출고'; qty: number; stock: number; note: string }
export type Schedule = {
  id: string
  date: string
  endDate: string
  time: string
  endTime: string
  category: string
  title: string
  content: string
}
export type ServerSettings = { schoolName: string; teacherName: string; retentionYears: number; kioskEnabled: boolean }
/** 서버에 없는 출력·통계용 설정. 이 브라우저에만 저장한다. */
export type LocalSettings = { dailyRows: number; approvalLine: string[]; statsResetMonth: number }

/* ---------- helpers ---------- */
export const pad = (n: number) => String(n).padStart(2, '0')

export function dateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const today = () => dateStr(new Date())

/** 백엔드는 달력 연도를 학년도로 쓴다 */
export const currentSchoolYear = () => new Date().getFullYear()

export const classLabel = (grade: number, classNo: number) => `${grade}학년 ${classNo}반`

const hhmm = (time: string | null) => time?.slice(0, 5) ?? ''
const text = (value: string | null) => value ?? ''
const orNull = (value: string) => value.trim() || null

/* ---------- 서버 목록 상태 ---------- */
export type Resource<T> = {
  items: T[]
  loading: boolean
  error: string
  reload: () => Promise<void>
  /** 실패하면 서버 메시지를 알리고 false */
  save: (item: T) => Promise<boolean>
  remove: (item: T) => Promise<boolean>
}

type Adapter<T> = {
  list: () => Promise<T[]>
  save: (item: T) => Promise<unknown>
  remove: (item: T) => Promise<unknown>
}

function useResource<T>(adapter: Adapter<T>, key = ''): Resource<T> {
  const [state, setState] = useState<{ key: string | null; items: T[]; error: string }>({ key: null, items: [], error: '' })
  // adapter 는 렌더마다 새로 만들어지지만 조회 조건은 key 로만 바뀐다
  const [version, setVersion] = useState(0)
  const [waiters] = useState<(() => void)[]>(() => [])

  useEffect(() => {
    let alive = true
    adapter
      .list()
      .then((items) => alive && setState({ key, items, error: '' }))
      .catch((e: unknown) => alive && setState({ key, items: [], error: errorMessage(e) }))
      .finally(() => alive && waiters.splice(0).forEach((done) => done()))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])

  const reload = useCallback(
    () =>
      new Promise<void>((done) => {
        waiters.push(done)
        setVersion((v) => v + 1)
      }),
    [waiters],
  )

  const mutate = async (job: Promise<unknown>) => {
    let ok = true
    try {
      await job
    } catch (e) {
      ok = false
      alert(errorMessage(e))
    }
    // 실패해도 서버 상태가 일부 바뀌었을 수 있어 다시 읽는다
    await reload()
    return ok
  }

  return {
    items: state.items,
    loading: state.key !== key,
    error: state.error,
    reload,
    save: (item) => mutate(adapter.save(item)),
    remove: (item) => mutate(adapter.remove(item)),
  }
}

/** id 가 비어 있으면 등록(POST), 있으면 수정(PUT) */
const upsert = (base: string, id: string, body: unknown) => api(id ? `${base}/${id}` : base, id ? 'PUT' : 'POST', body)
const destroy = (base: string, id: string) => api(`${base}/${id}`, 'DELETE')

/* ---------- 공통코드 ---------- */
type CodeDto = {
  id: number
  groupCode: string
  code: string
  codeName: string
  parentCode: string | null
  sortOrder: number
  useYn: boolean
  description: string | null
}

const GROUP_CODE: Record<CodeGroup, string> = { symptom: 'SYMPTOM', medicine: 'MEDICINE' }

const toCode = (group: CodeGroup, d: CodeDto): Code => ({
  id: d.code,
  serverId: String(d.id),
  group,
  name: d.codeName,
  active: d.useYn,
  sortOrder: d.sortOrder,
  parentCode: d.parentCode,
  description: d.description,
})

async function listCodes(): Promise<Code[]> {
  const groups = await Promise.all(
    (Object.keys(GROUP_CODE) as CodeGroup[]).map(async (group) => {
      const rows = await api<CodeDto[]>(`/common-codes${query({ groupCode: GROUP_CODE[group] })}`)
      return rows.map((d) => toCode(group, d))
    }),
  )
  return groups.flat()
}

export const useCodes = () =>
  useResource<Code>({
    list: listCodes,
    save: (c) => {
      const body = {
        codeName: c.name,
        parentCode: c.parentCode,
        sortOrder: c.sortOrder,
        useYn: c.active,
        description: c.description,
      }
      return c.serverId
        ? api(`/common-codes/${c.serverId}`, 'PUT', body)
        : api('/common-codes', 'POST', { ...body, groupCode: GROUP_CODE[c.group], code: c.id })
    },
    remove: (c) => destroy('/common-codes', c.serverId),
  })

/** 새 코드의 코드 값 */
export const newCodeValue = (group: CodeGroup) =>
  `${group === 'symptom' ? 'SYM' : 'MED'}_${Date.now().toString(36).toUpperCase()}`

/** 키오스크에서 증상을 직접 입력하면 이 코드로 접수된다 */
export const ETC_SYMPTOM = 'ETC'

/* ---------- 학년반 ---------- */
type ClassDto = { id: number; schoolYear: number; grade: number; classNo: number; teacherName: string | null; studentCount: number }

export const useClasses = () =>
  useResource<ClassInfo>({
    list: async () =>
      (await api<ClassDto[]>(`/grade-classes${query({ schoolYear: currentSchoolYear() })}`)).map((d) => ({
        id: String(d.id),
        schoolYear: d.schoolYear,
        grade: d.grade,
        classNo: d.classNo,
        teacher: text(d.teacherName),
        studentCount: d.studentCount,
      })),
    save: (c) =>
      upsert('/grade-classes', c.id, {
        schoolYear: c.schoolYear,
        grade: c.grade,
        classNo: c.classNo,
        teacherName: orNull(c.teacher),
        studentCount: c.studentCount,
      }),
    remove: (c) => destroy('/grade-classes', c.id),
  })

export function uploadClassExcel(file: File) {
  const form = new FormData()
  form.append('file', file)
  return api<{ totalProcessed: number; insertedCount: number; updatedCount: number }>('/grade-classes/excel-upload', 'POST', form)
}

/* ---------- 보건일지 ---------- */
type LogDto = {
  id: number
  visitDate: string
  visitTime: string
  grade: number
  classNo: number
  studentNo: number
  studentName: string
  gender: string | null
  symptomCode: string
  symptomDetail: string | null
  treatmentCode: string | null
  treatmentDetail: string | null
  memo: string | null
  medicines: { medicineCode: string; medicineName: string; quantity: number }[]
}

const toLog = (d: LogDto): HealthLog => ({
  id: String(d.id),
  date: d.visitDate,
  time: hhmm(d.visitTime),
  grade: d.grade,
  classNo: d.classNo,
  number: d.studentNo,
  studentName: d.studentName,
  symptomId: d.symptomCode,
  symptomDetail: text(d.symptomDetail),
  treatment: text(d.treatmentDetail),
  medicines: d.medicines.map((m) => ({ medicineId: m.medicineCode, qty: m.quantity, name: m.medicineName })),
  note: text(d.memo),
  treatmentCode: d.treatmentCode,
  gender: d.gender,
})

/** 기간 안의 보건일지 전체 (일자·시간 오름차순). 날짜를 비우면 제한 없음. */
export const useLogs = (from = '', to = '') =>
  useResource<HealthLog>(
    {
      list: async () => (await api<LogDto[]>(`/health-logs/print${query({ startDate: from, endDate: to })}`)).map(toLog),
      save: (l) =>
        upsert('/health-logs', l.id, {
          visitDate: l.date,
          visitTime: l.time || null,
          grade: l.grade,
          classNo: l.classNo,
          studentNo: l.number,
          studentName: l.studentName,
          gender: l.gender,
          symptomCode: l.symptomId,
          symptomDetail: orNull(l.symptomDetail),
          treatmentCode: l.treatmentCode,
          treatmentDetail: orNull(l.treatment),
          memo: orNull(l.note),
          medicines: l.medicines.map((m) => ({ medicineCode: m.medicineId, medicineName: m.name, quantity: m.qty })),
        }),
      remove: (l) => destroy('/health-logs', l.id),
    },
    `${from}~${to}`,
  )

export const changeLogDate = (id: string, targetDate: string) =>
  api('/health-logs/change-date', 'PATCH', { ids: [Number(id)], targetDate })

/* ---------- 병원치료 ---------- */
type HospitalDto = {
  id: number
  visitDate: string
  grade: number
  classNo: number
  studentNo: number
  studentName: string
  symptom: string
  hospitalName: string
  companion: string | null
  treatmentResult: string | null
}

export const useHospital = () =>
  useResource<HospitalCare>({
    list: async () =>
      (await api<HospitalDto[]>('/hospital-treatments')).map((d) => ({
        id: String(d.id),
        date: d.visitDate,
        grade: d.grade,
        classNo: d.classNo,
        number: d.studentNo,
        studentName: d.studentName,
        hospital: d.hospitalName,
        transport: text(d.companion),
        reason: d.symptom,
        action: text(d.treatmentResult),
      })),
    save: (h) =>
      upsert('/hospital-treatments', h.id, {
        visitDate: h.date,
        grade: h.grade,
        classNo: h.classNo,
        studentNo: h.number,
        studentName: h.studentName,
        symptom: h.reason,
        hospitalName: h.hospital,
        companion: orNull(h.transport),
        treatmentResult: orNull(h.action),
      }),
    remove: (h) => destroy('/hospital-treatments', h.id),
  })

/* ---------- 요양호자 ---------- */
type ChronicDto = {
  id: number
  schoolYear: number
  grade: number
  classNo: number
  studentNo: number
  studentName: string
  diseaseName: string
  emergencyContact: string | null
  careGuide: string | null
  createdAt: string | null
}

export const useChronic = () =>
  useResource<Chronic>({
    list: async () =>
      (await api<ChronicDto[]>('/care-students')).map((d) => ({
        id: String(d.id),
        schoolYear: d.schoolYear,
        grade: d.grade,
        classNo: d.classNo,
        number: d.studentNo,
        studentName: d.studentName,
        disease: d.diseaseName,
        contact: text(d.emergencyContact),
        guide: text(d.careGuide),
        registeredAt: d.createdAt?.slice(0, 10) ?? '',
      })),
    save: (c) =>
      upsert('/care-students', c.id, {
        schoolYear: c.schoolYear,
        grade: c.grade,
        classNo: c.classNo,
        studentNo: c.number,
        studentName: c.studentName,
        diseaseName: c.disease,
        emergencyContact: orNull(c.contact),
        careGuide: orNull(c.guide),
      }),
    remove: (c) => destroy('/care-students', c.id),
  })

/* ---------- 약품 구입 / 수불 ---------- */
type PurchaseDto = {
  id: number
  purchaseDate: string
  medicineCode: string
  medicineName: string
  unit: string | null
  quantity: number
  unitPrice: number
  supplier: string | null
  expiryDate: string | null
}

export const usePurchases = () =>
  useResource<Purchase>({
    list: async () =>
      (await api<PurchaseDto[]>('/medicine-purchases')).map((d) => ({
        id: String(d.id),
        date: d.purchaseDate,
        medicineId: d.medicineCode,
        medicineName: d.medicineName,
        qty: d.quantity,
        unitPrice: d.unitPrice,
        supplier: text(d.supplier),
        unit: d.unit,
        expiryDate: d.expiryDate,
      })),
    save: (p) =>
      upsert('/medicine-purchases', p.id, {
        purchaseDate: p.date,
        medicineCode: p.medicineId,
        medicineName: p.medicineName,
        unit: p.unit,
        quantity: p.qty,
        unitPrice: p.unitPrice,
        supplier: orNull(p.supplier),
        expiryDate: p.expiryDate,
      }),
    remove: (p) => destroy('/medicine-purchases', p.id),
  })

type LedgerDto = {
  id: number
  ledgerDate: string
  medicineCode: string
  ioType: 'IN' | 'OUT'
  inQuantity: number
  outQuantity: number
  stockQuantity: number
  remark: string | null
}

/** 전체 입출고 기록. 이월 재고 계산에 이전 기간도 필요해서 한 번에 읽는다. */
export const useLedger = () =>
  useResource<LedgerRow>({
    list: async () =>
      (await api<LedgerDto[]>('/medicine-ledgers')).map((d) => ({
        id: d.id,
        date: d.ledgerDate,
        medicineId: d.medicineCode,
        kind: d.ioType === 'IN' ? '입고' : '출고',
        qty: d.ioType === 'IN' ? d.inQuantity : d.outQuantity,
        stock: d.stockQuantity,
        note: text(d.remark),
      })),
    save: () => Promise.reject(new Error('수불 기록은 직접 수정할 수 없습니다.')),
    remove: () => Promise.reject(new Error('수불 기록은 직접 삭제할 수 없습니다.')),
  })

/* ---------- 일정 ---------- */
type ScheduleDto = {
  id: number
  title: string
  startDate: string
  endDate: string
  startTime: string | null
  endTime: string | null
  category: string | null
  content: string | null
}

export const useSchedules = () =>
  useResource<Schedule>({
    list: async () =>
      (await api<ScheduleDto[]>('/schedules')).map((d) => ({
        id: String(d.id),
        date: d.startDate,
        endDate: d.endDate,
        time: hhmm(d.startTime),
        endTime: hhmm(d.endTime),
        category: d.category ?? '기타',
        title: d.title,
        content: text(d.content),
      })),
    save: (s) =>
      upsert('/schedules', s.id, {
        title: s.title,
        startDate: s.date,
        endDate: s.endDate < s.date ? s.date : s.endDate,
        startTime: s.time || null,
        endTime: s.endTime || null,
        category: s.category,
        content: orNull(s.content),
      }),
    remove: (s) => destroy('/schedules', s.id),
  })

/* ---------- 설정 ---------- */
export const fetchSettings = () => api<ServerSettings>('/settings')
export const saveSettings = ({ schoolName, teacherName, retentionYears, kioskEnabled }: ServerSettings) =>
  api<ServerSettings>('/settings', 'PUT', { schoolName, teacherName, retentionYears, kioskEnabled })
export const deleteExpiredData = () =>
  api<{
    cutoffDate: string
    deletedHealthLogs: number
    deletedHospitalTreatments: number
    deletedMedicinePurchases: number
    deletedMedicineLedgers: number
    totalDeletedCount: number
  }>('/settings/expired-data', 'DELETE')

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  dailyRows: 20,
  approvalLine: ['담당', '교감', '교장'],
  statsResetMonth: 3,
}

const LOCAL_SETTINGS_KEY = 'health-room:admin:settings'

export function useLocalSettings() {
  const [value, setValue] = useState<LocalSettings>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SETTINGS_KEY)
      if (raw) return { ...DEFAULT_LOCAL_SETTINGS, ...(JSON.parse(raw) as Partial<LocalSettings>) }
    } catch {
      /* 저장소를 못 읽으면 기본값 사용 */
    }
    return DEFAULT_LOCAL_SETTINGS
  })
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(value))
    } catch {
      /* 저장 실패는 무시 */
    }
  }, [value])
  return [value, setValue] as const
}

/** Code 값 → 이름 */
export function nameMap(codes: Code[]): Record<string, string> {
  return { [ETC_SYMPTOM]: '기타', ...Object.fromEntries(codes.map((c) => [c.id, c.name])) }
}
