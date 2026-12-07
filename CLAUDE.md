# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

보건실(school health room) 관리 시스템. npm workspaces + Turborepo 모노레포로, 독립된 두 개의 React/Vite 앱과 아직 거의 쓰이지 않는 두 개의 공유 패키지로 구성되어 있다.

```
apps/user       학생 접수 키오스크 (kiosk)      http://localhost:5173
apps/admin      보건교사 어드민 (admin)         http://localhost:5174
packages/shared 공용 타입/유틸 (@health-room/shared) — 아직 거의 비어 있고 사용되지 않음
packages/ui     공용 컴포넌트 (@health-room/ui) — 아직 거의 비어 있고 사용되지 않음
docs/API.md          프론트 초안 API 명세 (BACKEND_API.md와 다르면 후자가 우선)
docs/BACKEND_API.md  실제 백엔드(BoGunSil repo) 기준 연동 명세 — API 형태의 기준 문서
```

두 앱 모두 `packages/ui`/`packages/shared`에 의존하지 않고 각자 `components/ui`(shadcn 스타일 프리미티브)와 `lib/api.ts`를 따로 가지고 있다. 공유 코드가 쓰이고 있다고 가정하지 말고, 먼저 각 앱의 `lib`/`components`를 확인할 것.

## 명령어

루트에서 실행 (Turborepo가 두 앱에 모두 적용):

```bash
npm install
npm run dev      # 두 앱 동시 실행 (admin :5174, user :5173)
npm run build    # 앱별로 tsc -b && vite build
npm run lint      # 앱별로 eslint .
```

앱별로는 `apps/admin` 또는 `apps/user`에서 실행:

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

두 앱 모두 테스트 러너가 설정되어 있지 않다. Vitest/Jest가 있다고 가정하지 말 것.

## 아키텍처

### 독립된 두 SPA, 공용 라우터 없음

두 앱 모두 React Router를 쓰지 않는다.

- **apps/user (키오스크)**: `useFlow`(`apps/user/src/lib/useFlow.ts`)가 이끄는 단일 선형 흐름. 단계/선택값을 쿼리스트링과 브라우저 히스토리에 동기화해서 라우터 없이도 뒤로가기/앞으로가기가 동작한다. 단계: `student → symptom → treatment → done`. `App.tsx`는 `useFlow`의 상태와 메모리상의 `symptom`/`treatment` 상태를 조합해 *실제* 단계를 계산한다(증상/처치는 의도적으로 URL에 싣지 않음). 유휴 타이머(`useIdleReset`, 90초)가 전체 흐름을 리셋해서, 입력 중 방치된 키오스크가 이전 학생 정보를 화면에 남기지 않게 한다.
- **apps/admin**: `App.tsx`에서 직접 구현한 해시 기반 라우팅. `window.location.hash`를 파싱해 `path`를 만들고 `ROUTES` 맵에서 찾아 렌더링하며, `hashchange` 때 다시 동기화한다. `NAV`(`apps/admin/src/layout/nav.ts`)는 `ROUTES`와 별도로 사이드바 그룹을 정의하므로, 페이지를 추가할 때 둘 다 같이 맞춰야 한다. `useAuthed()`가 앱 전체를 게이트한다: 인증 안 됐으면 `<Login />`만 렌더링.

### 인증 (admin에만 있음; 키오스크는 인증 없음)

`apps/admin/src/lib/auth.ts`가 기준 코드다:
- 비밀번호 전용 로그인(화면에 로그인 ID 입력란 없음; 백엔드 호출 시 `loginId`는 `admin`으로 고정).
- 토큰(access + refresh)은 `sessionStorage`에 저장된다(의도적인 선택 — 탭을 닫으면 로그아웃됨).
- `authFetch()`가 `fetch`를 감싼다: `Authorization: Bearer` 헤더를 넣고, 401이면 동시에 하나만 진행되는 `reissue()`로 재발급을 시도한 뒤 한 번 더 요청하며, 그래도 안 되면 토큰을 지우고 로그아웃한다.
- `VITE_API_URL`이 없으면 개발 모드(`import.meta.env.DEV`)에서만 목업 비밀번호(`VITE_ADMIN_PASSWORD`, 기본값 `admin1234`)로 로그인이 동작한다. 운영 빌드는 실제 백엔드 없이는 로그인 경로가 없다 — 이는 버그가 아니라 의도된 동작.
- `useAuthed()`는 `useSyncExternalStore` 훅이라, 로그인/로그아웃으로 인증 상태가 바뀌면 prop drilling 없이 구독자들이 다시 렌더링된다.

### API 계층

- 어드민: `apps/admin/src/lib/api.ts`가 `api<T>(path, method, body)`를 export한다. 이 함수는 `authFetch`를 거치고 백엔드 공통 응답 봉투 `{ success, code, message, data }`를 풀어서 `data`만 돌려준다. `apps/admin/src/lib/data.ts`의 어드민 데이터 훅들은 모두 이 `api()` 호출을 감싼 얇은 DTO 매퍼다 — 서버 연동된 어드민 기능을 추가/수정할 때 먼저 여기를 볼 것.
- 키오스크: `apps/user/src/lib/api.ts`는 인증이 없다(`docs/BACKEND_API.md`에 따르면 `/api/user/**`는 인증 없음). `useCatalog`(`apps/user/src/lib/useCatalog.ts`)는 `refreshKey`가 바뀔 때마다 카탈로그(학급/증상/처치)를 다시 읽어와서, 어드민 쪽 변경 사항이 새로고침 없이 키오스크에 반영되게 한다.
- `docs/BACKEND_API.md`가 API 계약(필드명, DTO 형태, 무엇이 `[확정]`이고 무엇이 백엔드와 아직 협의 중인지)의 기준 문서다. `docs/API.md`는 더 이전에 작성된 프론트엔드 초안이라, 둘이 다르면 `BACKEND_API.md`가 우선한다.
- 프론트 도메인 타입(`apps/admin/src/lib/data.ts`, 예: `Code.id`/`Code.serverId`)과 백엔드 DTO(`CodeDto` 등) 사이의 필드명 불일치는 의도된 변환 계층이지 중복이 아니다 — `Code.id`는 다른 레코드가 참조하는 비즈니스 코드 값(예: `SYM_ABC`)이고, `Code.serverId`는 PUT/DELETE에 필요한 DB row id다.
- 일부 설정은 백엔드에 저장소가 없어서 의도적으로 `localStorage`에만 둔다(`data.ts`의 `useLocalSettings`): 일괄출력 행 수, 결재 라인, 통계 시작 월. 이 값들을 서버에 영속시키려 하지 말 것.

### 환경변수

각 앱이 자신의 `.env.local`(커밋되지 않음)에서 `VITE_API_URL`을 읽는다:
- `apps/admin/.env.local` → `VITE_API_URL=https://<host>/api/admin`
- `apps/user/.env.local` → `VITE_API_URL=https://<host>/api/user`

어드민은 개발 모드 목업 로그인을 위해 `VITE_ADMIN_PASSWORD`도 읽는다.

### 스타일링

두 앱 모두 Tailwind v4(`@tailwindcss/vite`)와 `src/components/ui/`의 shadcn/ui 스타일 프리미티브를 쓴다. 어드민의 ESLint 설정은 `src/components/ui/**`에서 `react-refresh/only-export-components` 규칙을 명시적으로 끈다(이 컴포넌트들은 variants를 함께 export하기 때문). 새 ui 프리미티브를 추가할 때도 이 패턴을 따르고 lint 규칙과 싸우지 말 것.

### 경로 별칭

두 앱 모두 `@`를 `./src`로 별칭 처리한다(`vite.config.ts`에 설정되어 있고 `tsconfig.app.json`에도 동일하게 반영됨). 디렉터리를 두 단계 이상 건너가는 상대경로 대신 `@/...` import를 쓸 것.

### `_to_delete/`

이전 저장소 구조에서 남은 `.old` 파일들(`README.md.old`, `package-lock.json.old`)이다. 빌드에 포함되지 않으며 무시해도 안전하다.
