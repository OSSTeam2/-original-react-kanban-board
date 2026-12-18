# 📚 LMS 과제 칸반 보드 (OSS Team 2)

> 오픈소스 [`leriuz/react-kanban-board`](https://github.com/leriuz/react-kanban-board) (MIT License)를 기반으로, 여러 과목에 흩어진 대학 LMS 과제를 **마감일(D-Day)·진행 상태·제출 여부·채점 성적·캘린더 일정** 중심으로 한 화면에서 관리할 수 있도록 확장한 React 웹 애플리케이션입니다.

## 배포 및 팀 정보

- **팀명**: 한동대학교 오픈소스 스튜디오 02분반 2조 (**차원준**, **신태현**)
- **GitHub 저장소**: https://github.com/OSSTeam2/-original-react-kanban-board
- **Vercel 배포 URL**: https://original-react-kanban-board.vercel.app/
- **원본 오픈소스**: https://github.com/leriuz/react-kanban-board (MIT License)

---

## 주요 기능 및 원본 오픈소스 대비 확장 내용

원본 `leriuz/react-kanban-board`의 단일 English 수동 칸반 보드를 대학생의 실제 LMS 과제 워크플로우에 맞게 다음과 같이 확장했습니다.

| 구분 | 기능명 | 주요 구현 내용 |
| --- | --- | --- |
| **F1 (기본 칸반 확장)** | 과제 보드·통합 검색·테마 | 3컬럼(`시작 전`·`진행 중`·`제출 완료`) DnD 및 상태별 현황 숫자 강조, 수동 CRUD·삭제 확인 모달(`ConfirmDialog`), **과제명·과목명 통합 검색**, 과목·동적 D-Day 필터, **화이트(기본)/다크 모드 전환**, `localStorage` 자동 영속화 |
| **F2 (Open API 연동)** | Canvas LMS REST API v1 | `GET /api/v1/courses?include[]=total_scores` 및 `/assignments?include[]=submission` 다중 페이지네이션(`Link` 헤더) 연동(`src/canvasApi.js`), Vite 개발 프록시(`/canvas-api`)로 토큰 보안 분리, 공개 Vercel 배포 환경에서는 안전한 **예시 과제(Demo Mode)** 제공 ([API 테스트 기록](docs/OPEN_API_TEST.md)) |
| **F3-1 (동기화 & 반응형 UI)** | 위치 보존·모바일 빠른 이동 | 재동기화 시 사용자가 옮겨 둔 미제출 카드 위치(`시작 전`/`진행 중`)와 수동 추가 카드 보존(`syncLmsCards`), 카드 `자세히` 펼침 구조, 데스크톱·태블릿 3열 및 모바일 1열 상태 탭·빠른 이동·자동 탭 전환·포커스 |
| **F3-2 (제출 무결성 제어)** | 미제출 차단·제출 완료 잠금 | 미제출 LMS 카드의 `제출 완료` 수동 이동 차단 및 **LMS에서 제출하기** 안내 배너, 제출 완료 LMS 카드 역이동 잠금, 카드 수정 모달 2중 방어(`cardRules.js`), LMS 제출 확인 시 `제출 완료` 자동 이동 |
| **알림 & 캘린더** | D-Day 알림·FullCalendar v6 | 사용자 D-Day 기준(`D-1`·`D-2`·`D-3`·`D-7`) 동적 연동, **D-1(24h) 긴급·D-3(72h) 임박 2단계 상단 배너**(`바로 보기` 필터 자동 해제), 앱 내 알림 센터·OS 데스크톱 자동 알림(Web Notification API), **FullCalendar v6(MIT)** 월간·주간·목록 뷰 및 선택 과제 상세 패널 |
| **성적 시각화** | Canvas 공식 성적·도장 UI | 과목별 공식 성적(`total_scores`) 및 `omit_from_final_grade` 미반영 제외 집계(`ScoreSummary`), `points_possible=0`·`not_graded` 무배점 과제 `채점 대기` 오표시 제외, 완료 카드 **`제출완!`·`✓ 지각!` 도장** 및 점수 배지 |

---

## 사용 기술 및 CSS Framework

| 분류 | 기술 스택 |
| --- | --- |
| **Frontend** | `React 18` (`react`, `react-dom`), `Vite 5` (`@vitejs/plugin-react`) |
| **CSS Framework & UI** | **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`), CSS 변수 기반 화이트/다크 이중 테마, `lucide-react` |
| **Calendar Open Source** | **FullCalendar v6** (`@fullcalendar/react`, `daygrid`, `list`, MIT License) |
| **Open API & Web API** | `Canvas LMS REST API v1` (로컬 Vite Proxy 경유), `Web Notification API` |
| **Test** | `Node.js` 내장 테스트 러너 (`node:test`, `node:assert/strict`) — 자동화 단위 테스트 **39건** |
| **Collaboration & Deploy** | `Git` / `GitHub` (Issues, Feature Branch, PR 상호 코드 리뷰), `Vercel` 자동 배포 |

---

## 설치·실행 및 테스트 방법

```bash
git clone https://github.com/OSSTeam2/-original-react-kanban-board.git
cd ./-original-react-kanban-board
npm install
npm run dev
```

브라우저에서 **http://localhost:5173** 을 열고 **⋯ → 예시 과제 불러오기**를 선택하면 예시 과제가 표시됩니다. 공개 Vercel 배포본에서는 상단의 **예시 과제 불러오기** 버튼으로 체험할 수 있으며, 다시 불러와도 과제가 중복되지 않고 옮겨 둔 미제출 카드 위치가 유지됩니다.

로컬에 `.env.local`이 설정된 경우에는 상단의 **LMS 동기화** 버튼으로 실제 Canvas 과목·과제·공식 성적을 가져올 수 있고, 각 카드의 **LMS에서 열기 / 확인** 링크로 해당 과제 페이지로 이동합니다. 개인 할 일은 **⋯ → 직접 추가**로 등록할 수 있으며, 상단 `🌙`/`☀️` 버튼으로 화이트(기본)·다크 모드를 전환할 수 있습니다.

### 주요 스크립트

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | Vite 개발 서버 실행 (`http://localhost:5173`) |
| `npm run build` | 프로덕션 번들 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과 로컬 미리보기 |
| `npm test` | 이동 제어·동기화·알림·캘린더·성적·페이지네이션·필터·카드 상세 자동화 단위 테스트 실행 (**39건**) |
| `npm run api:test` | Canvas LMS REST API 호출 및 민감정보 자동 마스킹 검증 (로컬 `.env.local` 필요) |

---

## Canvas LMS Open API 보안 분리 안내

- 실제 액세스 토큰, 학번, 개인 과제 데이터는 절대 Git 저장소에 커밋하지 않습니다(`.gitignore`에 `.env.local` 등록).
- 환경 변수는 `VITE_` 접두사 없는 `CANVAS_BASE_URL`, `CANVAS_API_TOKEN`만 사용하여 프로덕션 번들(`dist/`)에 포함되지 않으며, 로컬 개발 시에만 `vite.config.js`의 `/canvas-api` 프록시 헤더로 주입됩니다.
- 자동 마스킹된 API 호출 검증 결과는 [docs/OPEN_API_TEST.md](docs/OPEN_API_TEST.md)에서 확인할 수 있습니다.

---

## 팀원별 담당 기능

| 팀원 | GitHub | 주요 담당 영역 |
| --- | --- | --- |
| **차원준** | [@chawj1234](https://github.com/chawj1234) | 오픈소스 PoC, Canvas REST API 로컬 연동 및 다중 페이지네이션(`canvasApi.js`, `vite.config.js`), Tailwind CSS v4·`lucide-react` 도입, 모바일 컬럼 탭·다크 테마 버튼·모바일 캘린더 개선, 검색창 복원·캘린더 선택 상세 패널·카드 `자세히` 펼침·`ScoreSummary` 분리 및 관련 단위 테스트, PR 상호 코드 리뷰 |
| **신태현** | [@shintaehyeon](https://github.com/shintaehyeon) | 원본 오픈소스 기반 3컬럼 LMS 데이터 모델·재동기화 위치 보존 병합(`data.js`, `lmsSync.js`), F3-2 미제출 차단·제출 완료 잠금·수정 2중 방어(`cardRules.js`), 모바일 빠른 이동·자동 탭 전환, D-Day 자동 알림·D-1/D-3 2단계 배너·FullCalendar v6 캘린더 뷰, Canvas 공식 성적(`total_scores`)·미반영/무배점 보정·`제출완!`/`✓ 지각!` 도장 UI, 화이트/다크 이중 테마·과목명 통합 검색, 핵심 단위 테스트·API 마스킹 스크립트·문서 정리, PR 상호 코드 리뷰 |

---

## 프로젝트 구조

```text
├── docs/
│   └── OPEN_API_TEST.md          # Canvas LMS Open API 선정 및 마스킹 호출 테스트 기록
├── scripts/
│   └── test-canvas-api.mjs       # 민감정보 자동 마스킹 API 호출 테스트 스크립트
├── tests/
│   ├── alertsAndCalendar.test.mjs # D-Day 알림·2단계 배너·FullCalendar 매핑 테스트
│   ├── canvasApi.test.mjs        # Canvas Link 헤더 페이지네이션·공식 성적 유지 테스트
│   ├── cardDetails.test.mjs      # 카드 자세히 펼침·도장·점수 배지 렌더링 테스트
│   ├── lmsKanban.test.mjs        # F3-1/F3-2 이동 제어·동기화·마감 경계값 테스트
│   ├── lmsScores.test.mjs        # 점수 매핑·미반영/무배점 제외 성적 요약 테스트
│   └── taskFilters.test.mjs      # 과제명·과목명 검색·마감 필터·바로 보기 해제 테스트
├── src/
│   ├── components/
│   │   ├── Board.jsx             # 데스크톱 3열 보드 및 모바일 컬럼 탭 UI
│   │   ├── CalendarView.jsx      # FullCalendar v6 월간·주간·목록 뷰 및 선택 과제 상세 패널
│   │   ├── CalendarView.css      # 캘린더 반응형 및 라이트/다크 스타일
│   │   ├── Card.jsx              # 과목·마감·제출완/지각 도장·점수 필·자세히 펼침 카드
│   │   ├── CardModal.jsx         # 과제 등록·수정 모달 (LMS 카드 완료 체크 잠금 포함)
│   │   ├── Column.jsx            # 드롭 대상 컬럼 및 상태별 현황 숫자 배지
│   │   ├── ConfirmDialog.jsx     # 카드 삭제 및 보드 초기화 확인 모달
│   │   ├── DeadlineAlertPanel.jsx # 앱 내 D-Day 마감 알림 센터 팝오버
│   │   ├── FilterBar.jsx         # 과제명·과목명 검색, 과목 필터, 동적 D-Day 임박 필터
│   │   └── ScoreSummary.jsx      # 과목별 공식 성적·누적 점수 접이식 요약
│   ├── hooks/
│   │   ├── useDeadlineAlerts.js  # D-Day 설정·Web Notification API 자동 알림 훅
│   │   ├── useDragAndDrop.js     # HTML5 네이티브 드래그 앤 드롭 훅
│   │   └── useLocalStorage.js    # 브라우저 LocalStorage 영속화 훅
│   ├── utils/
│   │   ├── calendarView.js       # FullCalendar 이벤트 매핑·초기 달 계산
│   │   ├── cardRules.js          # F3-2 이동 제어·제출 잠금·수정 2중 방어·빠른 이동 규칙
│   │   ├── data.js               # 3컬럼 정의, D-Day 계산, 예시 LMS 데이터
│   │   ├── deadlineAlerts.js     # D-Day 알림 필터·2단계 배너 선별·중복 방지
│   │   ├── lmsSync.js            # 재동기화 위치 보존 병합 및 Canvas API 매핑 어댑터
│   │   ├── scoreUtils.js         # 카드별 점수 표시·미반영/무배점 제외 누적 성적 계산
│   │   └── taskFilters.js        # 통합 검색·필터 정렬·바로 보기 필터 자동 해제
│   ├── canvasApi.js              # Canvas LMS REST API v1 페이지네이션 조회 클라이언트
│   ├── App.jsx                   # 메인 보드·테마·알림·동기화 오케스트레이션
│   ├── App.css                   # Tailwind CSS v4 진입점 및 라이트/다크 테마 토큰
│   └── main.jsx                  # React 진입점
├── LICENSE                       # MIT License
├── package.json
└── vite.config.js                # Vite + Tailwind CSS v4 플러그인 및 Canvas 개발 프록시
```

---

## 원본 오픈소스 출처 및 License

- **원본 오픈소스**: [`leriuz/react-kanban-board`](https://github.com/leriuz/react-kanban-board)
- **License**: [MIT License](LICENSE)
