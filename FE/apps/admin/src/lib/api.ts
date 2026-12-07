import { authFetch } from '@/lib/auth'

type Envelope<T> = { success?: boolean; message?: string; data?: T }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** 어드민 API 호출. 공통 응답({ success, code, message, data })에서 data 만 돌려준다. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  let res: Response
  try {
    res = await authFetch(path, {
      method,
      headers: body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null
  if (!res.ok || !json?.success) {
    // success 필드가 없는 응답은 백엔드가 아닌 곳(배포 플랫폼 등)에서 온 것이라 메시지를 그대로 쓰지 않는다
    const message = json?.success === false && json.message ? json.message : `요청에 실패했습니다. (HTTP ${res.status})`
    throw new ApiError(res.status, message)
  }
  return json.data as T
}

/** 값이 있는 항목만 쿼리 문자열로 */
export function query(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') q.set(key, String(value))
  const text = q.toString()
  return text ? `?${text}` : ''
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.')
