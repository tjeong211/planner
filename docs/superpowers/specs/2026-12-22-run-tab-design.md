# Run 탭 (Strava 연동) — 설계

## 의도
Justin 혼자 쓰는 러닝 기록 탭. Strava에 올라간 기록을 자동으로 가져와
주·월·연 목표 대비 진행, 페이스, 장소를 한눈에 본다. (Apple Watch는 Strava 앱이 이미 동기화하므로 별도 연동 없음.)

## 목표 / 비목표 / 안티골
- 목표: 주·월·연 거리 목표(km) + 남은 거리·하루 필요량, 기록 목록, 페이스 추세·최고 기록(5K/10K/하프), 자주 뛴 장소.
- 비목표: Apple Health 직접 연동, 지도 경로, Heeju용 화면, 실시간 동기화.
- 안티골: 비밀값(Strava secret, 서비스 계정 키, refresh token)이 저장소·공개 로그·브라우저에 노출되는 것. 위치 데이터가 공개되는 것.

## 접근 방식
1. **GitHub Actions 예약 작업 → Firestore (선택)**: 3시간마다 Strava API로 새 기록을 받아 Firestore `runs`에 저장. 비밀값은 GitHub Secrets. 무료, 서버 불필요.
2. Firebase Cloud Functions: 유료(Blaze) 요금제 필요. 탈락.
3. 브라우저에서 직접 Strava 호출: client secret이 브라우저에 노출됨. 탈락.
4. 파일 업로드(수동 내보내기): 자동이 아님. 탈락.

## 구성
- `scripts/strava-sync.mjs` + `.github/workflows/strava-sync.yml` (매 3시간 + 수동 실행).
  - 수동 실행 입력 `code`가 있으면 최초 인증 코드 교환. refresh token은 Firestore `_private/strava`에 저장/회전(클라이언트 접근 불가).
  - 새 활동만 가져옴(마지막 시각 이후). 러닝(Run/TrailRun/VirtualRun)은 상세 조회로 best efforts 저장, 한 번에 최대 40건 상세(요청 한도 보호).
  - 장소: 시작 좌표를 OpenStreetMap Nominatim으로 동네 이름 변환(좌표 0.01° 칸 단위 캐시). 좌표·경로는 저장 안 함.
  - 로그에는 개수만 출력(공개 저장소라 로그가 공개됨).
- Firestore
  - `runs/{stravaId}`: name, sport, date(YYYY-MM-DD, 현지), start(HH:MM), dist(m), moving(s), elapsed(s), elev(m), hr, maxhr, cad, place, best{5K,10K,Half: s}, url.
  - `runcfg/goals`: week/month/year (km).
  - 규칙: runs 읽기는 justin 계정만, 쓰기 금지(서버만). runcfg 읽기/쓰기 justin만. _private 전부 금지.
- 화면 `run.js` (`window.Run`), 탭 "Run" — justin 계정에만 보임. justin일 때만 runs/runcfg 구독(Heeju 계정에서 권한 오류 방지).
  - 목표 카드 3개(이번 주=월요일 시작/이번 달/올해, LA 기준): 진행 막대, 남은 km, 남은 날 하루 평균.
  - 페이스: 최근 4주 주별 평균 페이스, 5K/10K/하프 최고 기록.
  - 장소: 횟수·거리 순 상위.
  - 기록 목록: 러닝/전체 필터, 월별 묶음, 누르면 상세 + Strava 링크.
- 단위 km, 분/km. 날짜 계산 America/Los_Angeles.

## 사용자가 한 번 할 일
Strava API 앱 생성 → Firebase 서비스 계정 키 생성 → GitHub Secrets 4개 등록 → 인증 링크 열어 code 복사 → Actions에서 수동 실행(code 입력) → Firestore 규칙 붙여넣기. `STRAVA_SETUP.md`에 안내.

## 빌더 재량
화면 세부 배치, 차트 표현(막대/텍스트), 에러 문구.

## 변경 (2026-12-22): 직접 입력 + 두 사람
Strava API가 2026-06부터 유료 구독을 요구해서(사용자가 구독 안 함), 기본 입력은 **직접 입력**으로 바꿈.
- "+ 기록 추가" 팝업(#run-dlg): 누가/날짜/시작 시간/종류/거리/시간/이름/장소/심박/오르막/Strava 링크(https만)/메모. 수정·삭제 가능.
- 저장: `runlog/{id}` (owner justin|heeju). 기존 규칙의 일반 쓰기 규칙으로 저장되므로 콘솔 규칙 변경 불필요.
- 탭은 두 사람 모두에게 보이고, Justin/Heeju 버튼으로 사람별 보기. 목표는 `runcfg/goals-<사람>` (예전 `goals` = Justin).
- 최고 기록: 거리가 5K/10K/하프의 0~4% 이내로 긴 기록을 그 페이스로 환산.
- Strava 자동 연동 코드(scripts/, workflow)는 남겨 둠: 구독하면 STRAVA_SETUP.md대로 켜면 됨 (예약 실행은 Secrets가 없으면 실패하므로 지금은 수동 실행만 의미 있음).

## 변경 (2026-12-22): 대시보드 형식
가계부 대시보드의 형식만 가져옴 (데이터·저장소는 건드리지 않음): 기간 1M/6M/12M(미끄러지는 표시) + 비교 토글,
요약 카드 4개(이번 주 목표·이번 달 vs 지난달 같은 날·기간 거리·평균 페이스, 미니 막대), 거리 추이(막대 + 비교 점선, 첫 기록 이전은 안 그림),
페이스 추이(기록 점 + 최근 5회 평균선, 위=빠름), 장소별 막대, 요일별 막대, 최고 기록, 최근 기록 표(줄 누르면 수정). 그래프마다 툴팁과 "표로 보기".
