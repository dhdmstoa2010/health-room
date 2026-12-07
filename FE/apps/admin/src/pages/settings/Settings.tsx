import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import { useCallback, useEffect, useState } from 'react'
import {
  DEFAULT_LOCAL_SETTINGS, deleteExpiredData, fetchSettings, saveSettings, useLocalSettings, type ServerSettings,
} from '@/lib/data'
import { errorMessage } from '@/lib/api'
import { Field } from '@/components/common/field'
import { LoadState } from '@/components/common/load-state'
import { PageHeader } from '@/components/common/page-header'
import { useConfirm } from '@/components/common/confirm'

export default function Settings() {
  const [local, setLocal] = useLocalSettings()
  const [draft, setDraft] = useState({ ...local, approvalText: local.approvalLine.join(', ') })
  const [saved, setSaved] = useState<ServerSettings | null>(null)
  const [server, setServer] = useState<ServerSettings | null>(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      fetchSettings()
        .then((s) => {
          setSaved(s)
          setServer(s)
          setLoadError('')
        })
        .catch((e: unknown) => setLoadError(errorMessage(e))),
    [],
  )
  useEffect(() => void load(), [load])

  const patch = (p: Partial<ServerSettings>) => setServer((s) => (s ? { ...s, ...p } : s))

  const save = async () => {
    const approvalLine = draft.approvalText.split(',').map((s) => s.trim()).filter(Boolean)
    if (!approvalLine.length) return setMessage('결재 라인은 1개 이상 입력하세요.')
    if (draft.dailyRows < 1 || draft.dailyRows > 100) return setMessage('보건일지 생성 건수는 1~100 사이여야 합니다.')
    if (server && (!server.schoolName.trim() || !server.teacherName.trim())) return setMessage('학교명과 보건교사명을 입력하세요.')
    if (server && !(server.retentionYears >= 1)) return setMessage('데이터 보관기간은 1년 이상이어야 합니다.')
    setLocal({ dailyRows: draft.dailyRows, approvalLine, statsResetMonth: draft.statsResetMonth })
    if (!server) return setMessage('출력·통계 설정만 저장했습니다. 서버 설정은 불러오지 못했습니다.')
    setBusy(true)
    try {
      const next = await saveSettings(server)
      setSaved(next)
      setServer(next)
      setMessage('저장했습니다.')
    } catch (e) {
      setMessage(`출력·통계 설정은 저장했지만 서버 설정은 저장하지 못했습니다. ${errorMessage(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const { ask, dialog } = useConfirm()

  // 서버는 저장된 보관기간을 기준으로 지우며, 미리 건수를 알려주는 기능이 없다
  const purge = () => {
    if (!saved || !server) return setMessage('서버 설정을 불러온 뒤에 사용할 수 있습니다.')
    if (server.retentionYears !== saved.retentionYears) return setMessage('바꾼 보관기간을 먼저 저장하세요.')
    ask(
      `${saved.retentionYears}년이 지난 보건일지, 병원치료, 약품 구입, 약품 수불 기록을 모두 영구 삭제합니다. 약품 재고 계산도 달라질 수 있으며 삭제 건수는 삭제한 뒤에 알 수 있습니다.`,
      async () => {
        setBusy(true)
        try {
          const r = await deleteExpiredData()
          setMessage(
            `${r.cutoffDate} 이전 데이터 ${r.totalDeletedCount}건을 삭제했습니다. (보건일지 ${r.deletedHealthLogs}, 병원치료 ${r.deletedHospitalTreatments}, 약품 구입 ${r.deletedMedicinePurchases}, 약품 수불 ${r.deletedMedicineLedgers})`,
          )
        } catch (e) {
          setMessage(errorMessage(e))
        } finally {
          setBusy(false)
        }
      },
      { title: '영구 삭제하시겠습니까?', confirmLabel: '영구 삭제' },
    )
  }

  return (
    <>
      {dialog}
      <PageHeader title="환경설정" desc="운영 기준값 설정" />
      <LoadState of={[{ loading: !server && !loadError, error: loadError, reload: load }]} />
      <Card className="gap-0 p-5" style={{ maxWidth: 560 }}>
        {server && (
          <>
            <Field label="학교명">
              <Input maxLength={100} value={server.schoolName} onChange={(e) => patch({ schoolName: e.target.value })} />
            </Field>
            <Field label="보건교사명">
              <Input maxLength={50} value={server.teacherName} onChange={(e) => patch({ teacherName: e.target.value })} />
            </Field>
            <Field label="학생 키오스크 접수">
              <NativeSelect value={server.kioskEnabled ? 'on' : 'off'} onChange={(e) => patch({ kioskEnabled: e.target.value === 'on' })}>
                <option value="on">접수 받기</option>
                <option value="off">접수 중지</option>
              </NativeSelect>
            </Field>
            <Field label="데이터 보관기간(년)">
              <input type="number" className="input" min={1} max={30} value={server.retentionYears} onChange={(e) => patch({ retentionYears: Number(e.target.value) })} />
            </Field>
          </>
        )}
        <p className="muted" style={{ marginBottom: 12 }}>아래 세 항목은 서버에 저장 기능이 없어 이 브라우저에만 저장됩니다.</p>
        <Field label="보건일지 생성 건수" hint="일괄출력 시 1장에 표시할 행 수">
          <input type="number" className="input" min={1} max={100} value={draft.dailyRows} onChange={(e) => setDraft({ ...draft, dailyRows: Number(e.target.value) })} />
        </Field>
        <Field label="결재 라인" hint="쉼표로 구분 (예: 담당, 교감, 교장). 출력물 결재란에 표시됩니다.">
          <Input value={draft.approvalText} onChange={(e) => setDraft({ ...draft, approvalText: e.target.value })} />
        </Field>
        <Field label="통계 초기화 시점" hint="통계가 시작되는 월 (학년도 시작월)">
          <NativeSelect value={draft.statsResetMonth} onChange={(e) => setDraft({ ...draft, statsResetMonth: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}월</option>)}
          </NativeSelect>
        </Field>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Button variant="default" disabled={busy} onClick={() => void save()}>저장</Button>
          <Button variant="outline" onClick={() => setDraft({ ...DEFAULT_LOCAL_SETTINGS, approvalText: DEFAULT_LOCAL_SETTINGS.approvalLine.join(', ') })}>출력·통계 기본값</Button>
          <span className="spacer" />
          <Button variant="outline" className="text-destructive" disabled={busy || !server} onClick={purge}>보관기간 경과 데이터 삭제</Button>
        </div>
        {message && <p style={{ marginTop: 12, color: 'var(--green-dark)' }}>{message}</p>}
      </Card>
    </>
  )
}
