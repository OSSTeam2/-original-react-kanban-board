# 📚 LMS 과제 칸반 보드 (OSS Team 2)

> 오픈소스 [`leriuz/react-kanban-board`](https://github.com/leriuz/react-kanban-board) (MIT License)를 기반으로, 여러 과목에 흩어진 대학 LMS 과제를 **마감일(D-Day)·진행 상태·제출 여부** 중심으로 한 화면에서 관리할 수 있도록 확장한 React 웹 애플리케이션입니다.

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
| **F1 (기본 칸반 확장)** | 과제 보드·필터·영속화 | 3컬럼(`시작 전` / `진행 중` / `제출 완료`) HTML5 드래그 앤 드롭, 수동 과제 등록·수정·삭제 확인 모달(`ConfirmDialog`), 과목별 필터 및 **48시간 내 마감 임박 필터**, `localStorage` 자동 영속화 |
| **F2 (Open API 연동)** | Canvas LMS REST API v1 | `GET /api/v1/courses` 및 `/assignments?include[]=submission` 연동(`src/canvasApi.js`), Vite 개발 프록시(`/canvas-api`)로 토큰 보안 분리, 공개 Vercel 배포 환경에서는 안전한 **예시 과제(Demo Mode)** 제공 ([API 테스트 기록](docs/OPEN_API_TEST.md)) |
| **F3-1 (동기화 & UI)** | 위치 보존 재동기화·반응형 UI | 재동기화 시 사용자가 옮겨 둔 미제출 카드 위치(`시작 전`/`진행 중`)와 수동 추가 카드 보존(`syncLmsCards`), 과목별 컬러 배지·마감 D-Day 표시, 모바일 컬럼 탭 전환 UI |
| **F3-2 (제출 무결성 제어)** | 미제출 차단·제출 완료 잠금 | 미제출 LMS 카드의 `제출 완료` 수동 이동 차단 및 **LMS에서 제출하기** 안내 배너, 제출 완료 LMS 카드 역이동 잠금, 카드 수정 2중 방어(`cardRules.js`), LMS 제출 확인 시 `제출 완료` 자동 이동 |

---

## 사용 기술 및 CSS Framework

| 분류 | 기술 스택 |
| --- | --- |
| **Frontend** | `React 18` (`react`, `react-dom`), `Vite 5` (`@vitejs/plugin-react`) |
| **CSS Framework & UI** | **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`), `lucide-react` |
| **Open API** | `Canvas LMS REST API v1` (로컬 개발 서버 Vite Proxy 경유) |
| **Test** | `Node.js` 내장 테스트 러너 (`node:test`, `node:assert/strict`) — 자동화 단위 테스트 17건 |
| **Collaboration & Deploy** | `Git` / `GitHub` (Issues, Feature Branch, PR 상호 코드 리뷰), `Vercel` |

---

## 설치·실행 및 테스트 방법

```bash
git clone https://github.com/OSSTeam2/-original-react-kanban-board.git
cd ./-original-react-kanban-board
npm install
npm run dev
```

브라우저에서 **http://localhost:5173** 을 열고 **⋯ → 예시 과제 불러오기**를 선택하면 예시 과제가 표시됩니다. 공개 Vercel 배포본에서는 상단의 **예시 과제 불러오기** 버튼으로 체험할 수 있으며, 다시 불러와도 과제가 중복되지 않고 옮겨 둔 미제출 카드 위치가 유지됩니다.

로컬에 `.env.local`이 설정된 경우에는 상단의 **LMS 동기화** 버튼으로 실제 Canvas 과제를 가져올 수 있고, 각 카드의 **LMS 열기** 버튼으로 해당 과제 페이지로 이동합니다. 개인 할 일은 **⋯ → 직접 추가**로 등록할 수 있습니다.

### 주요 스크립트

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | Vite 개발 서버 실행 (`http://localhost:5173`) |
| `npm run build` | 프로덕션 번들 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과 로컬 미리보기 |
| `npm test` | F3-1/F3-2 이동 제어·재동기화·48시간 마감 경계값 자동화 단위 테스트 실행 (17건) |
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
| **차원준** | [@chawj1234](https://github.com/chawj1234) | Canvas LMS REST API 연동 클라이언트 및 Vite 개발 프록시 구성(`canvasApi.js`, `vite.config.js`), Tailwind CSS v4·`lucide-react` 도입, 모바일 컬럼 탭 UI 및 헤더/필터바 단순화, PR 코드 리뷰 |
| **신태현** | [@shintaehyeon](https://github.com/shintaehyeon) | 원본 오픈소스 기반 3컬럼 LMS 데이터 모델·재동기화 위치 보존 병합(`data.js`, `lmsSync.js`), F3-2 미제출 완료 이동 제한·제출 완료 잠금·수정 2중 방어(`cardRules.js`, `App.jsx`, `CardModal.jsx`), 자동화 단위 테스트 17건(`tests/lmsKanban.test.mjs`) 및 API 마스킹 스크립트·문서 정리, PR 코드 리뷰 |

---

## 프로젝트 구조

```text
├── docs/
│   └── OPEN_API_TEST.md        # Canvas LMS Open API 선정 및 마스킹 호출 테스트 기록
├── scripts/
│   └── test-canvas-api.mjs     # 민감정보 자동 마스킹 API 호출 테스트 스크립트
├── tests/
│   └── lmsKanban.test.mjs      # F3-1/F3-2·48시간 마감 경계값 자동화 단위 테스트 (17건)
├── src/
│   ├── components/
│   │   ├── Board.jsx           # 데스크톱 3컬럼 보드 및 모바일 컬럼 탭 UI
│   │   ├── Column.jsx          # 드롭 대상 컬럼 (시작 전 / 진행 중 / 제출 완료)
│   │   ├── Card.jsx            # 과목·마감일 D-Day·제출 상태·LMS 열기 과제 카드
│   │   ├── CardModal.jsx       # 과제 등록·수정 모달 (LMS 카드 완료 체크 잠금 포함)
│   │   ├── ConfirmDialog.jsx   # 카드 삭제 및 보드 초기화 확인 모달
│   │   └── FilterBar.jsx       # 과목 필터 및 48시간 내 마감 임박 토글
│   ├── hooks/
│   │   ├── useLocalStorage.js  # 브라우저 LocalStorage 영속화 훅
│   │   └── useDragAndDrop.js   # HTML5 네이티브 드래그 앤 드롭 훅
│   ├── utils/
│   │   ├── cardRules.js        # F3-2 이동 제어·제출 잠금·수정 2중 방어·빠른 이동 규칙
│   │   ├── data.js             # 3컬럼 정의, D-Day·48시간 임박 계산, 예시 LMS 데이터
│   │   └── lmsSync.js          # 재동기화 위치 보존 병합 및 Canvas API 매핑 어댑터
│   ├── canvasApi.js            # Canvas LMS REST API v1 조회 클라이언트
│   ├── App.jsx                 # 메인 보드 상태 관리 및 이동 제한 안내 배너
│   ├── App.css                 # Tailwind CSS v4 진입점 및 보조 스타일
│   └── main.jsx                # React 진입점
├── LICENSE                     # MIT License
├── package.json
└── vite.config.js              # Vite + Tailwind CSS v4 플러그인 및 Canvas 개발 프록시
```

---

## 원본 오픈소스 출처 및 License

- **원본 오픈소스**: [`leriuz/react-kanban-board`](https://github.com/leriuz/react-kanban-board)
- **License**: [MIT License](LICENSE)
