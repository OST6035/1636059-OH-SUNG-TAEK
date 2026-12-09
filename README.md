# 화성특례시 AI 불법 옥외광고물 스마트 단속·관리 시스템 (Smart Ad-Guard AI)

> **한성대학교 공공행정트랙 「AI기반 공공행정프로젝트 캡스톤디자인」 — 1636059 오성택**
> AI가 채증 사진을 읽어 과태료 사전통지서 **초안**을 만들고, **최종 처분은 담당 공무원이 결재**하는(Human-in-the-loop) 공공행정 웹 서비스 시제품입니다.

| 구분 | 주소 |
|---|---|
| 웹사이트 (Vercel, 실제 AI 연결) | `https://(배포 후 Vercel 주소를 여기에 적기).vercel.app` |
| 웹사이트 (GitHub Pages, 서버 없는 시연 모드) | https://ost6035.github.io/1636059-OH-SUNG-TAEK/ |
| 소스 코드 | https://github.com/OST6035/1636059-OH-SUNG-TAEK |

> 시제품입니다. 모든 사건·광고주·전화번호(010-0000-xxxx)·주소(000-0)는 가상 값이며 실제 개인정보를 넣지 마세요.

## 1. 왜 만들었나 (기획 배경)

화성특례시는 동탄·향남·병점 등 신도시 상업지구가 빠르게 늘면서 **야간·주말 단속 취약 시간대**에 불법 현수막·에어라이트·입간판이 집중됩니다. 단속 인력은 한정돼 있고, 사진을 보고 광고주·연락처를 옮겨 적고 법 조항과 금액을 찾아 사전통지서를 쓰는 일이 반복됩니다. 이 서비스는 그 반복 작업을 AI가 돕되, **처분 결정은 사람이 하도록** 설계했습니다.

## 2. 무엇을 하나

| 화면(탭) | 하는 일 | AI·서버가 하는 부분 |
|---|---|---|
| 1. 실시간 탐지·단속 동선 | 권역별 불법 광고물 지도, 탐지 목록, 단속반 이동 순서 | 서버가 **최근접 이웃 + 2-opt** 알고리즘으로 동선 계산(신뢰도·과태료 큰 건 우선) |
| 2. AI 분석·공무원 최종결재 | 채증 사진 업로드 → 사전통지서 초안 → 공무원 수정·결재 또는 오탐지 반려, 감사 로그 | AI(비전)가 사진에서 **사실만** 추출(유형·문구·연락처·설치 위치) → **법령 근거·금액은 서버 규칙표**가 결정 |
| 3. 지능형 오토콜 관제 | 상습 광고주별 경고 발신 계획(실제 발신 없음) | 서버가 게시 시각 기록으로 **집중 시간대** 분석, 누적 횟수로 발신 주기 결정, AI가 **경고 안내문** 작성 |
| 4. 소상공인 챗봇·시민신고 | 인허가 질문 답변, 시민 신고 → 지도·결재열 자동 반영 | **RAG 챗봇**: 근거 조문을 찾아 AI에 주고, AI가 인용한 조문 번호만 통과(없는 근거는 서버가 버림) |

### 하지 않는 것 (안전장치)

- AI가 **처분을 확정하지 않습니다.** 결재 버튼은 공무원만 누릅니다.
- AI가 **법 조항·금액을 지어내지 않습니다.** 근거는 [`api/_data/regulations.json`](api/_data/regulations.json)의 확인된 조문에서만, 금액은 [`api/_lib/rules.js`](api/_lib/rules.js) 규칙표에서만 나옵니다.
- 정당·선거·공공기관 현수막으로 보이면 과태료를 **0원으로 보류**하고 「적용배제(법 제8조) 확인」을 띄웁니다.
- 외부 AI로 보내기 전에 전화번호·주민번호·이메일을 **가립니다**([`api/_lib/mask.js`](api/_lib/mask.js)). 업로드 사진은 서버에 **저장하지 않습니다.**
- 실제 전화를 걸지 않고, CCTV·드론 영상도 수집하지 않습니다(모의).

## 3. 시스템 설계도

### 3-1. 전체 구조

```mermaid
flowchart TB
  subgraph 사용자["사용자 (브라우저)"]
    U1[담당 공무원]
    U2[소상공인·시민]
  end
  subgraph FE["화면 — public/ (Vercel 정적 배포)"]
    T1[1 탐지 지도·동선]
    T2[2 AI 분석·결재]
    T3[3 오토콜 관제]
    T4[4 챗봇·시민신고]
    LS[(브라우저 저장소<br/>결재·감사 로그)]
  end
  subgraph BE["서버 — api/ (Vercel Functions, 키는 서버에만)"]
    A1["/api/analyze"]
    A2["/api/chat"]
    A3["/api/autocall"]
    A4["/api/route"]
    A5["/api/law · /api/status"]
    R[(규칙표 rules.js<br/>근거 조문 regulations.json)]
    M[개인정보 가림 mask.js]
  end
  subgraph EXT["외부 서비스"]
    G[Gemini]
    Q[Groq]
    C[Claude]
    L[국가법령정보 API]
  end
  U1 --> T1 & T2 & T3
  U2 --> T4
  T2 --> A1
  T4 --> A2
  T3 --> A3
  T1 --> A4
  FE --- LS
  A1 & A2 & A3 --> M --> G
  G -. 실패 시 .-> Q -. 실패 시 .-> C
  A1 & A2 --> R
  A5 --> L
```

### 3-2. 채증 사진 한 건의 처리 흐름 (Human-in-the-loop)

```mermaid
sequenceDiagram
  autonumber
  actor 공무원 as 담당 공무원
  participant 화면 as 화면(탭 2)
  participant 서버 as /api/analyze
  participant AI as AI(Gemini→Groq→Claude)
  participant 규칙 as 규칙표·근거 조문
  공무원->>화면: 현장 사진 업로드
  화면->>화면: 1024px로 축소(서버 저장 없음)
  화면->>서버: 사진 + 권역 + 누적 적발 횟수
  서버->>AI: 사실만 뽑아 JSON으로 (유형·문구·연락처·설치 위치·신뢰도)
  AI-->>서버: JSON (실패하면 다음 AI → 모두 실패 시 시연 값)
  서버->>규칙: 유형·문구·누적 횟수
  규칙-->>서버: 적용 조문 + 과태료 초안 + 주의 표시(정당·검인·저신뢰)
  서버-->>화면: 초안 + 판단 근거 + 응답한 엔진 이름
  화면-->>공무원: 사전통지서 초안 · 근거 조문 · 산정 과정
  alt 내용이 맞음
    공무원->>화면: 수정 후 최종 결재 → 직인 · 감사 로그
  else 오탐지
    공무원->>화면: 반려 사유 선택 → 재학습 큐 · 감사 로그
  end
```

## 4. 폴더 구조

```
├─ public/                  화면 (Vercel이 그대로 배포)
│  ├─ index.html
│  └─ assets/
│     ├─ css/ style.css(디자인) · ai.css(AI 결과 표시)
│     └─ js/  common.js(공통·API 호출) · data.js(가상 데이터) · store.js(브라우저 저장)
│             dashboard.js(탭1) · inspection.js(탭2) · autocall.js(탭3) · citizen.js(탭4) · main.js(시작)
├─ api/                     서버 (Vercel Functions)
│  ├─ analyze.js  chat.js  autocall.js  route.js  law.js  status.js
│  ├─ _lib/  ai.js(AI 3사 순차 호출) · kb.js(근거 검색) · rules.js(규칙표) · route.js(동선) · mask.js · http.js
│  └─ _data/regulations.json  (확인된 근거 조문 12개)
├─ tests/                   자동 시험 15개 (npm test)
├─ docs/                    배포 가이드 · 근거 법령 문서
├─ server.js                로컬 실행용 (Vercel과 같은 구조)
├─ vercel.json  package.json  .env.example
└─ index.html               GitHub Pages용 안내(→ public/)
```

## 5. API

| 주소 | 요청 | 응답 |
|---|---|---|
| `POST /api/analyze` | `{ image?, sample?, repeatCount? }` | 초안(유형·문구·연락처·금액·조문), 판단 이유, 주의 표시, 근거 조문, 응답 엔진 |
| `POST /api/chat` | `{ q }` | 답변, 인용 조문(출처 링크), 응답 엔진 |
| `POST /api/autocall` | `{ advertiser, phone, violationCount, times[] }` | 위험 단계·발신 주기, 집중 시간대, 안내문(실제 발신 없음) |
| `POST /api/route` | `{ start, points[] }` | 방문 순서, 경로 좌표, 총 거리 |
| `GET /api/law` | — | 국가법령정보 API로 현행 시행일 조회(키 없으면 근거 목록) |
| `GET /api/status` | — | 어떤 AI 키가 설정됐는지(키 값은 내보내지 않음) |

**AI 호출 순서**: `GEMINI_API_KEY` → `GROQ_API_KEY` → `CLAUDE_API_KEY` (`AI_ORDER`로 변경). 앞이 실패하면(키 없음·오류·시간 초과 20초) 다음으로 넘어가고, 모두 실패하면 **시연 모드**로 자동 전환되어 화면은 멈추지 않습니다. 모델 이름은 코드에 고정하지 않고 키로 모델 목록을 조회해 고릅니다.

## 6. 실행·배포

- **배포(Vercel)**: [docs/배포가이드.md](docs/배포가이드.md) — 명령어 없이 웹 화면만으로 할 수 있게 적었습니다.
- **로컬 실행**(Node 22 이상): `.env.example`을 `.env`로 복사해 키를 넣고 `npm run dev` → http://localhost:3000
- **시험**: `npm test` (AI는 가짜 응답으로 시험하므로 키 없이 돌아갑니다), `npm run check` (문법 검사). GitHub Actions가 올릴 때마다 자동 실행합니다.

## 7. 근거 법령

챗봇과 분석이 인용하는 조문 12개와 출처: [docs/근거자료/옥외광고물_법령근거.md](docs/근거자료/옥외광고물_법령근거.md)
(옥외광고물법 제3조·제4조·제10조·제10조의2·제20조, 시행령 제3조·제4조, 경기도 조례 제12조, 화성시 조례 제3조 등)

## 8. 한계

- 과태료 **금액 기준은 시연용 산정표**입니다(법정 상한 500만원만 실제 조문). 도입 전 시행령 별표 부과기준·화성시 기준으로 바꿔야 합니다.
- 결재·감사 로그는 **브라우저에만** 저장됩니다(서버 DB·로그인 없음). 실제 도입에는 행정 전자결재 연계, 권한 관리, 개인정보 영향평가가 필요합니다.
- 지도는 실제 지도가 아닌 모의 좌표입니다. CCTV·드론 수집과 전화 발신은 모의입니다.
