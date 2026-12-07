import { useCallback, useEffect, useState } from 'react'
import { fetchCatalog, type Catalog } from './api'

/** 학급·증상·처치 목록. refreshKey 가 바뀔 때(다음 학생)마다 새로 읽어 어드민의 변경을 반영한다. */
export function useCatalog(refreshKey: number) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    fetchCatalog()
      .then((next) => {
        if (!alive) return
        setCatalog(next)
        setFailed(false)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [refreshKey, attempt])

  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }, [])

  return { catalog, failed, retry }
}
