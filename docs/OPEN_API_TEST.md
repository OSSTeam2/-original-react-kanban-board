# F2. Open API 탐색·선정 및 호출 테스트 기록 (Canvas LMS REST API)

> **보안 및 개인정보 보호 원칙**
> - 개인 액세스 토큰(`CANVAS_API_TOKEN`), 실제 학번, 사용자 ID, 실제 수강 과목명, 실제 과제명·제출물은 **절대 저장소나 문서에 공개하지 않습니다.**
> - 모든 테스트 출력은 [scripts/test-canvas-api.mjs](../scripts/test-canvas-api.mjs)를 통해 자동 마스킹된 형태만 기록합니다.

---

## 1. Open API 선정 요약

| 항목 | 내용 |
| --- | --- |
| 선정 API | **Canvas LMS REST API (v1)** |
| 공식 문서 | https://canvas.instructure.com/doc/api/ |
| 선정 이유 | 한동대 LMS가 Canvas 기반이므로 수강 과목·과제 마감일·제출 상태(`submission.workflow_state`)를 표준 REST JSON으로 직접 조회할 수 있음. |
| 인증 방식 | `Authorization: Bearer <PERSONAL_ACCESS_TOKEN>` (로컬 `.env.local` 비공개 관리, 공개 Vercel 배포에서는 Demo Mode 사용) |
| 호출 제한 및 이용 조건 | 1) **Rate Limit**: Canvas LMS는 토큰 단위 버킷 제한(`X-Rate-Limit-Remaining`, 초과 시 `403/429`)을 적용하므로 과도한 폴링을 피하고 사용자 클릭 시 수동 동기화 + `per_page` 파라미터로 요청 수를 최소화함.<br>2) **CORS 제약**: 브라우저에서 `lms.handong.edu`로 직접 `Authorization` 요청 시 CORS로 차단되므로 로컬 개발 시 Vite 서버 프록시(`/canvas-api`)를 사용함.<br>3) **보안·이용 범위(멘토 피드백 반영)**: 개인 액세스 토큰은 **개인 목적(로컬 환경)으로만 사용**하며, 공개 배포 웹에서 타 학생의 개인 토큰을 입력받거나 저장하지 않음. |
| 핵심 엔드포인트 | 1) `GET /api/v1/courses?enrollment_state=active`<br>2) `GET /api/v1/courses/:course_id/assignments?include[]=submission` |
| 카드 데이터 매핑 | `course.name` → `course`, `assignment.name` → `title`, `assignment.due_at` → `dueDate`, `submission.workflow_state` → `submitted`, `assignment.html_url` → `lmsUrl` ([lmsSync.js](../src/utils/lmsSync.js)) |

---

## 2. 로컬 테스트 실행 방법 (두 팀원 공통)

```bash
# 프로젝트 루트에 .env.local 파일을 만들고 아래 2줄을 입력 (.gitignore 처리됨)
# CANVAS_BASE_URL=https://lms.handong.edu
# CANVAS_API_TOKEN=여기에_본인_토큰_입력

npm run api:test
```

출력된 마스킹 결과를 아래 본인 섹션에 붙여 넣습니다.

---

## 3. 팀원별 실제 호출 테스트 기록

### 3.1 신태현 테스트 결과 (완료)

- **테스트 일시**: `2026-11-29 04:40:15 KST` (`2026-11-28T19:40:15.708Z`)
- **테스트 환경**: Node.js `fetch` (`npm run api:test` → `scripts/test-canvas-api.mjs`, `.env.local` 비공개 토큰 사용)

#### 요청 1: 수강 과목 목록 조회
```http
GET https://lms.handong.edu/api/v1/courses?enrollment_state=active&per_page=20
Authorization: Bearer <REDACTED_TOKEN>
Accept: application/json
```
- **HTTP 상태**: `200 OK`
- **응답 과목 수 (샘플 요청)**: `8건`
- **마스킹된 응답 JSON 예시**:
```json
[
  {
    "id": "<COURSE_ID_1>",
    "name": "<MASKED_COURSE_NAME_1>",
    "course_code": "<MASKED_COURSE_CODE_1>",
    "enrollment_term_id": "<TERM_ID>",
    "workflow_state": "available"
  },
  {
    "id": "<COURSE_ID_2>",
    "name": "<MASKED_COURSE_NAME_2>",
    "course_code": "<MASKED_COURSE_CODE_2>",
    "enrollment_term_id": "<TERM_ID>",
    "workflow_state": "available"
  }
]
```

#### 요청 2: 과목별 과제 및 제출 상태 조회 (과제 존재 과목 자동 탐색)
```http
GET https://lms.handong.edu/api/v1/courses/<COURSE_ID_SAMPLE>/assignments?include[]=submission&per_page=5
Authorization: Bearer <REDACTED_TOKEN>
Accept: application/json
```
- **탐색 결과**: 활성 과목 중 2번째 과목에서 실제 과제 목록 확인 (1번째 과목은 등록 과제 0건)
- **HTTP 상태**: `200 OK`
- **응답 과제 수 (샘플 요청)**: `5건`
- **마스킹된 응답 JSON 예시**:
```json
[
  {
    "id": "<ASSIGNMENT_ID_1>",
    "course_id": "<COURSE_ID_SAMPLE>",
    "name": "<MASKED_ASSIGNMENT_TITLE_1>",
    "due_at": "<ISO_DUE_DATE_MASKED>",
    "points_possible": 100,
    "published": true,
    "html_url": "https://<LMS_HOST>/courses/<COURSE_ID_SAMPLE>/assignments/<ASSIGNMENT_ID>",
    "submission": {
      "workflow_state": "graded",
      "submitted_at": "<ISO_SUBMITTED_AT_MASKED>",
      "late": false,
      "missing": false
    }
  },
  {
    "id": "<ASSIGNMENT_ID_2>",
    "course_id": "<COURSE_ID_SAMPLE>",
    "name": "<MASKED_ASSIGNMENT_TITLE_2>",
    "due_at": "<ISO_DUE_DATE_MASKED>",
    "points_possible": 100,
    "published": true,
    "html_url": "https://<LMS_HOST>/courses/<COURSE_ID_SAMPLE>/assignments/<ASSIGNMENT_ID>",
    "submission": {
      "workflow_state": "graded",
      "submitted_at": "<ISO_SUBMITTED_AT_MASKED>",
      "late": false,
      "missing": false
    }
  }
]
```

#### 테스트 확인 사항 및 설계 반영
- 두 엔드포인트 모두 `200 OK` 정상 응답 및 Bearer 토큰 인증 동작 확인.
- 실제 과제 응답에서 `name`, `due_at`, `points_possible`, `published`, `html_url`, `submission.workflow_state("graded")`, `submission.submitted_at`, `late`, `missing` 필드가 [lmsSync.js](../src/utils/lmsSync.js)의 `mapCanvasAssignmentToLmsItem` 매핑 구조와 일치함을 검증함.
- 1번째 활성 과목은 등록 과제가 0건(`[]`)이었으므로, 14주차 실연동([canvasApi.js](../src/canvasApi.js))에서는 모든 활성 과목을 병렬 조회하고 빈 과목이나 권한 없는 과목은 오류 없이 건너뛰도록 설계함.
- 출력에서 개인 토큰, 학번, 실제 과목명·과제명·마감일시·URL이 모두 자동 마스킹됨을 확인.

---

### 3.2 차원준 계정 테스트 결과

- **테스트 일시**: 2026-11-29 09:41:29 KST
- **테스트 환경**: `npm run api:test` (Node.js `fetch`)

#### 요청 1: 수강 과목 목록 조회
```http
GET https://lms.handong.edu/api/v1/courses?enrollment_state=active&per_page=20
Authorization: Bearer <REDACTED_TOKEN>
Accept: application/json
```
- **결과**: `200 OK`, 활성 과목 11건.
- **응답 필드 발췌**: `{"workflow_state":"available"}`

#### 요청 2: 과목별 과제 및 제출 상태 조회
```http
GET https://lms.handong.edu/api/v1/courses/<COURSE_ID_SAMPLE>/assignments?include[]=submission&per_page=5
Authorization: Bearer <REDACTED_TOKEN>
Accept: application/json
```
- **결과**: `200 OK`, 과제가 있는 과목에서 과제 샘플 5건 조회.
- **응답 필드 발췌**: `{"submission":{"workflow_state":"graded"}}`

---

## 4. 14주차 연동 설계 및 Loading / Error 처리 계획 (F2 완성)

- **데이터 처리 흐름**: `App.jsx` → `src/canvasApi.js`(`fetchMyLmsAssignments`, `/canvas-api` 로컬 프록시 호출) → `mapCanvasAssignmentToLmsItem` → `syncLmsCards` → `setBoard` → `localStorage` 영속화
- **Loading 상태 처리**: `isSyncing` boolean State를 두고 요청 중 동기화 버튼 비활성화(`disabled`) 및 "동기화 중..." 상태 표시로 중복 요청(Rate Limit 초과) 방지
- **Error 상태 처리**: `syncError` State로 아래 오류 유형을 구분해 인라인 경고 배너로 안내하며 기존 보드 카드 상태는 유지
  - `401 Unauthorized`: 개인 액세스 토큰 만료/오류 안내
  - `403 / 429`: 권한 부족 또는 Rate Limit 초과 시 잠시 후 재시도 안내
  - 공개 Vercel 환경(프록시 미지원) 또는 네트워크 오류: Demo Mode(가상 예시 데이터) 유지 안내
- **보안 분리 원칙 (멘토 피드백 반영)**: 공개 Vercel 배포는 **100% Demo Mode**로 유지하여 개인 토큰 유출 위험을 원천 차단하고, 실제 Canvas API 연동은 **개인 로컬 환경(`.env.local` + Vite 프록시)** 전용으로만 동작시킴.
