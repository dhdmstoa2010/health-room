/** 학생 키오스크 API ({VITE_API_URL} 예: https://host/api/user). 인증 없이 호출한다. */
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')

export type ClassInfo = { grade: number; classNo: number; studentCount: number }
export type Option = { code: string; codeName: string; parentCode: string | null }
export type Catalog = { classes: ClassInfo[]; symptoms: Option[]; treatments: Option[] }

/** 직접 입력한 증상은 이 코드로 접수하고 내용은 symptomDetail 에 담는다 */
const ETC_SYMPTOM = 'ETC'
const DEFAULT_TREATMENTS = ['휴식', '안정']

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) throw new ApiError('서버 주소(VITE_API_URL)가 설정되지 않았어요.')
  const res = await fetch(`${API_URL}${path}`, init)
  const json = (await res.json().catch(() => null)) as { success?: boolean; message?: string; data?: T } | null
  if (!res.ok || !json?.success) {
    // 백엔드 공통 응답이 아니면 학생에게 보여줄 수 없는 메시지로 본다
    if (json?.success === false && json.message) throw new ApiError(json.message)
    throw new Error(`HTTP ${res.status}`)
  }
  return json.data as T
}

export async function fetchCatalog(): Promise<Catalog> {
  const [classes, symptoms, treatments] = await Promise.all([
    request<ClassInfo[]>('/grade-classes'),
    request<Option[]>('/symptoms'),
    request<Option[]>('/treatments'),
  ])
  return { classes, symptoms, treatments }
}

export type Student = { number: number; name: string }

/**
 * 반의 학생 목록(번호·이름).
 * TODO: 서버 API 가 생기면 request<Student[]>(...) 로 바꾼다. 지금은 1~16번 임시 데이터.
 */
export async function fetchStudents(grade: number, classNo: number): Promise<Student[]> {
  return Array.from({ length: 16 }, (_, i) => ({ number: i + 1, name: `${grade}-${classNo} 학생${i + 1}` }))
}

const findSymptom = (catalog: Catalog, name: string) => catalog.symptoms.find((s) => s.codeName === name)

/** 화면에 보여줄 증상 이름. '기타'는 선택기가 직접 입력 항목으로 따로 보여준다. */
export const symptomNames = (catalog: Catalog) => catalog.symptoms.map((s) => s.codeName).filter((n) => n !== '기타')

/** 증상에 연결된 추천 처치. 없으면 기본값. */
export function treatmentNames(catalog: Catalog, symptom: string): string[] {
  const code = findSymptom(catalog, symptom)?.code
  const names = code ? catalog.treatments.filter((t) => t.parentCode === code).map((t) => t.codeName) : []
  return names.length ? names : DEFAULT_TREATMENTS
}

export type Visit = { grade: number; classNo: number; number: number; name: string; symptom: string; treatment: string }

export async function postVisit(catalog: Catalog, visit: Visit): Promise<void> {
  const symptom = findSymptom(catalog, visit.symptom)
  const treatment = catalog.treatments.find((t) => t.parentCode === symptom?.code && t.codeName === visit.treatment)
  await request('/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grade: visit.grade,
      classNo: visit.classNo,
      studentNo: visit.number,
      studentName: visit.name,
      symptomCode: symptom?.code ?? ETC_SYMPTOM,
      symptomDetail: symptom ? null : visit.symptom,
      treatmentCode: treatment?.code ?? null,
      treatmentDetail: visit.treatment,
    }),
  })
}
