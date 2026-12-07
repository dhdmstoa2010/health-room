import { useSyncExternalStore } from 'react'

/**
 * 어드민 인증(비밀번호 전용).
 * - VITE_API_URL(예: https://host/api/admin)이 있으면 POST {VITE_API_URL}/auth/login 으로 서버에 검증한다.
 *   화면은 비밀번호만 받으므로 loginId 는 기본 관리자 계정으로 고정한다.
 * - 없으면 개발 모드(`npm run dev`)에서만 목업으로 동작하며 VITE_ADMIN_PASSWORD(기본 admin1234)와 비교한다.
 *   운영 빌드에서는 서버 없이 로그인할 수 없다.
 */
const TOKEN_KEY = 'health-room:admin:token'
const REFRESH_KEY = 'health-room:admin:refresh-token'
const ADMIN_LOGIN_ID = 'admin'
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
const MOCK_PASSWORD = (import.meta.env.VITE_ADMIN_PASSWORD as string | undefined) ?? 'admin1234'

export class LoginError extends Error {
  kind: 'wrong' | 'network'
  constructor(kind: 'wrong' | 'network', message: string) {
    super(message)
    this.kind = kind
  }
}

/* ---------- 토큰 저장 (탭을 닫으면 로그아웃되도록 sessionStorage) ---------- */
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch {
    /* 저장소를 못 쓰면 로그인 유지가 안 될 뿐이다 */
  }
}

export const getToken = () => read(TOKEN_KEY)

function setTokens(access: string | null, refresh: string | null = null) {
  write(TOKEN_KEY, access)
  write(REFRESH_KEY, refresh)
  emit()
}

/* ---------- API ---------- */
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** POST /auth/login  { loginId, password } → 200 { data: { accessToken } } / 401 비밀번호 불일치 */
export async function login(password: string): Promise<void> {
  if (!API_URL) {
    if (!import.meta.env.DEV) throw new LoginError('network', '서버 주소(VITE_API_URL)가 설정되지 않았습니다.')
    await delay(300)
    if (password !== MOCK_PASSWORD) throw new LoginError('wrong', '비밀번호가 올바르지 않습니다.')
    return setTokens('mock-admin-token')
  }

  let res: Response
  try {
    res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginId: ADMIN_LOGIN_ID, password }),
    })
  } catch {
    throw new LoginError('network', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (res.status === 401) throw new LoginError('wrong', '비밀번호가 올바르지 않습니다.')
  if (!res.ok) throw new LoginError('network', '로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  const tokens = await readTokens(res)
  if (!tokens) throw new LoginError('network', '로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  setTokens(tokens.access, tokens.refresh)
}

async function readTokens(res: Response) {
  const body = (await res.json().catch(() => null)) as { data?: { accessToken?: string; refreshToken?: string } } | null
  const access = body?.data?.accessToken
  return access ? { access, refresh: body?.data?.refreshToken ?? null } : null
}

export function logout() {
  const token = getToken()
  // 서버의 리프레시 토큰도 폐기한다. 실패해도 화면은 바로 로그아웃한다.
  if (API_URL && token) {
    void fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
  }
  setTokens(null)
}

let reissuing: Promise<boolean> | null = null

/** 접속 토큰 재발급. 리프레시 토큰은 한 번 쓰면 바뀌므로 동시에 여러 번 호출하지 않는다. */
function reissue(): Promise<boolean> {
  reissuing ??= (async () => {
    const refreshToken = read(REFRESH_KEY)
    if (!API_URL || !refreshToken) return false
    const res = await fetch(`${API_URL}/auth/reissue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (res.status === 400 || res.status === 401) return false
    const tokens = res.ok ? await readTokens(res) : null
    // 서버 장애는 로그아웃 사유가 아니다
    if (!tokens) throw new Error('토큰 재발급에 실패했습니다.')
    // 그 사이에 로그아웃했다면 토큰을 되살리지 않는다
    if (read(REFRESH_KEY) !== refreshToken) return false
    setTokens(tokens.access, tokens.refresh)
    return true
  })().finally(() => {
    reissuing = null
  })
  return reissuing
}

/** 인증이 필요한 API 호출용: Authorization 헤더 + 401 이면 재발급 후 한 번 더, 그래도 안 되면 로그아웃 */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return fetch(`${API_URL ?? ''}${path}`, { ...init, headers })
  }
  const used = getToken()
  let res = await send(used)
  if (res.status !== 401) return res
  // 다른 요청이 이미 재발급했다면 새 토큰으로 바로 다시 보낸다
  if (getToken() !== used || (await reissue())) res = await send(getToken())
  if (res.status === 401) setTokens(null)
  return res
}

/** 현재 로그인 여부 */
export function useAuthed(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => getToken() !== null,
  )
}
