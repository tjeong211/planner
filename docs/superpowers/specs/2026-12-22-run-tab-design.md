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
