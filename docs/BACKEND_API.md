# 백엔드 연동 명세 (구현 기준)

이 레포 `main`의 `BE/`(커밋 `a5dde69`) 컨트롤러·DTO·서비스 코드를 기준으로 정리했습니다.
[API.md](./API.md)는 프론트 초안이며, 다른 부분은 이 문서가 우선합니다.

## 환경변수

| 앱 | 파일 | 값 |
|---|---|---|
| 어드민 | `FE/apps/admin/.env.local` | `VITE_API_URL=https://<host>/api/admin` |
| 키오스크 | `FE/apps/user/.env.local` | `VITE_API_URL=https://<host>/api/user` |

## 공통

- 응답: `{ success, code, message, data }`. 생성도 `200`, 삭제도 본문이 있습니다.
- 오류 상태: 입력 오류·재고 부족 `400`, 인증 실패 `401`, 없음 `404`, 중복·사용 중 `409`.
- 날짜 `YYYY-MM-DD`, 시간 `HH:mm:ss`(보낼 때는 `HH:mm` 가능).
- `/api/user/**`는 인증이 없습니다(키오스크 토큰 없음). `/api/admin/**`은 로그인·재발급을 빼고 `Bearer` 토큰이 필요합니다.
- CORS는 모든 origin 허용.

## 인증

| 요청 | 본문 | `data` |
|---|---|---|
| `POST /auth/login` | `{ loginId, password }` | `{ accessToken, refreshToken, tokenType, loginId, name }` |
| `POST /auth/reissue` | `{ refreshToken }` | 위와 동일 (리프레시 토큰도 새로 발급) |
| `POST /auth/logout` | 없음 | 없음 |

접속 토큰 1시간, 리프레시 토큰 14일. 어드민은 `loginId`를 `admin`으로 고정합니다. `401`이면 재발급 후 한 번 다시 요청하고, 재발급이 거절되면 로그아웃합니다.

## 키오스크 (`/api/user`)

| 요청 | 설명 |
|---|---|
| `GET /grade-classes` | 올해 학년·반(없으면 전체), `studentCount`(번호 버튼 개수) |
| `GET /symptoms` | 사용 중인 증상 `{ code, codeName, parentCode, description }[]` |
| `GET /treatments?symptomCode=` | 생략하면 전체. `parentCode`가 증상 코드 |
| `POST /visit` | `{ grade, classNo, studentNo, studentName, symptomCode, symptomDetail?, treatmentCode?, treatmentDetail?, gender?, memo? }` |

- 방문 일시는 서버 시각으로 기록되고 `sourceType`은 `KIOSK`입니다.
- 설정에서 `kioskEnabled`가 꺼져 있으면 `400`과 안내 메시지를 돌려줍니다.
- 학생 조회 API가 없어 **이름을 키오스크에서 직접 입력**합니다.
- 직접 입력한 증상은 `symptomCode=ETC`, 내용은 `symptomDetail`로 보냅니다. 서버는 증상 코드가 실제로 있는지 검사하지 않습니다.

## 어드민 (`/api/admin`)

| 영역 | 요청 | 주요 필드 |
|---|---|---|
| 학년반 | `GET /grade-classes?schoolYear=&grade=` · `POST` · `PUT /{id}` · `DELETE /{id}` | `schoolYear, grade, classNo, teacherName, studentCount` (`PUT`에는 `schoolYear` 없음) |
| 학년반 엑셀 | `POST /grade-classes/excel-upload` (`file`) | 열: 학년도, 학년, 반, 담임, 학생 수 |
| 보건일지 | `GET /health-logs`(페이지) · `GET /health-logs/print?startDate=&endDate=&grade=` · `GET /{id}` · `POST` · `PUT /{id}` · `DELETE /{id}` | `visitDate, visitTime, grade, classNo, studentNo, studentName, gender, symptomCode, symptomDetail, treatmentCode, treatmentDetail, memo, medicines[{ medicineCode, medicineName, quantity }]` |
| 일자 변경 | `PATCH /health-logs/change-date` | `{ ids, targetDate }` → `{ updatedCount, targetDate }` |
| 병원치료 | `/hospital-treatments` (`?startDate=&endDate=&grade=&keyword=`) | `visitDate, grade, classNo, studentNo, studentName, symptom, hospitalName, companion, treatmentResult` |
| 요양호자 | `/care-students` (`?schoolYear=&grade=&classNo=&keyword=`) | `schoolYear, grade, classNo, studentNo, studentName, diseaseName, emergencyContact, careGuide` |
| 약품 구입 | `/medicine-purchases` (`?startDate=&endDate=&keyword=`) | `purchaseDate, medicineCode, medicineName, unit, quantity, unitPrice, totalPrice?, supplier, expiryDate` |
| 약품 수불 | `GET /medicine-ledgers?startDate=&endDate=&medicineCode=` | `ledgerDate, ioType(IN/OUT), inQuantity, outQuantity, stockQuantity, refId, remark` |
| 공통코드 | `GET /common-codes?groupCode=&useYn=` · `POST` · `PUT /{id}` · `DELETE /{id}` | `groupCode(SYMPTOM/TREATMENT/MEDICINE), code, codeName, parentCode, sortOrder, useYn, description` |
| 일정 | `/schedules` · `GET /schedules/calendar?year=&month=` | `title, startDate, endDate, startTime, endTime, category, content` |
| 설정 | `GET/PUT /settings` · `POST /settings/reset` · `DELETE /settings/expired-data` | `schoolName, teacherName, retentionYears, kioskEnabled` |

`/dashboard`, `/statistics/*`, `GET /health-logs`(페이지), `/schedules/calendar`, `/settings/reset`는 프론트에서 쓰지 않습니다. 대시보드와 통계는 보건일지·수불 목록으로 계산합니다(서버 응답에 화면 항목 일부가 없고, 월간 통계는 달력 연도 기준입니다).

### 재고

- 서버는 약품별로 **가장 나중에 기록된(id가 가장 큰) 수불의 `stockQuantity`**를 현재 재고로 보고, 이보다 많이 쓰는 보건일지·구입 수정·구입 삭제를 `400`으로 거절합니다.
- 프론트의 "현재 재고"(대시보드·수불부)도 같은 값을 씁니다. 수불부 표의 기간별 이월·누계는 입출고를 더해 계산합니다.

## 프론트에만 저장하는 값

일괄출력 행 수, 결재 라인, 통계 시작 월은 서버에 없어 브라우저 `localStorage`에 저장합니다.

## 백엔드와 상의할 것

코드를 읽고 확인한 내용입니다.

1. **학생 명단**: 이름 조회 API가 없고, `/api/user/visit`은 인증 없이 누구나 호출할 수 있습니다(학생 건강정보가 외부에서 임의로 쌓일 수 있음).
2. **보안 기본값**: `application.yml`에 JWT 비밀키와 DB 비밀번호(`root1234`) 기본값이 있어 환경변수를 빠뜨려도 서버가 그대로 뜹니다. 초기 관리자 비밀번호 `admin1234`가 코드에 있고, 비밀번호 변경 API가 없습니다.
3. **일자 변경**: `change-date`는 수불 기록의 날짜를 바꾸지 않습니다.
4. **수불 날짜**: 보건일지·구입을 삭제하면 보정 기록이 삭제한 날(오늘) 날짜로 남고, 보건일지를 수정하면 원복 기록이 새 방문 일자로 남아 수불부의 날짜별 누계가 실제와 달라 보일 수 있습니다.
5. **보관기간 삭제**: 미리 건수를 확인할 수 없습니다. 만료 이후 기록이 없는 약품만 이월 기록을 남기므로, 만료 전후 기록이 모두 있는 약품은 수불부 표의 이월·누계가 서버 재고와 달라질 수 있습니다(현재 재고 표시는 서버 값이라 맞음).
6. **학년도**: 달력 연도를 학년도로 씁니다. 1~2월에는 학교의 학년도와 다를 수 있습니다.

공통코드 삭제는 이제 서버에서도 사용 중(하위 코드·보건일지·투약·구입)이면 `409`로 막습니다.
