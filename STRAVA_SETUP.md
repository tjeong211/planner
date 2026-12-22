# Run 탭: Strava 연결 안내 (처음 한 번만, 15분 정도)

Strava 기록은 GitHub이 3시간마다 가져와서 플래너에 넣어 줍니다.
Apple Watch 운동은 아이폰 Strava 앱에서 **설정 → 앱·서비스·기기 → Health(건강)** 연동을 켜 두면 Strava로 자동으로 넘어옵니다.

> 비밀값(Client Secret, 서비스 계정 키)은 **GitHub Secrets에만** 넣고, 파일로 올리거나 채팅에 붙여 넣지 마세요.

## 1. Strava API 앱 만들기
1. 컴퓨터에서 https://www.strava.com/settings/api 에 들어갑니다.
2. 이렇게 채우고 만듭니다.
   - Application Name: `My Planner`
   - Category: `Visualizer`
   - Website: `https://tjeong211.github.io/planner/`
   - Authorization Callback Domain: `localhost`
3. 화면에 나오는 **Client ID**(숫자)와 **Client Secret**을 다음 단계에서 씁니다.

## 2. Firebase 서비스 계정 키 만들기
1. https://console.firebase.google.com → 플래너 프로젝트 → 왼쪽 위 톱니바퀴 **프로젝트 설정** → **서비스 계정** 탭.
2. **새 비공개 키 생성**을 누르면 `.json` 파일이 내려받아집니다.
3. 이 파일을 메모장으로 열어 둡니다. (3단계가 끝나면 파일은 지우세요.)

## 3. GitHub Secrets에 넣기
1. https://github.com/tjeong211/planner → **Settings** → 왼쪽 **Secrets and variables → Actions**.
2. **New repository secret**으로 3개를 만듭니다. (이름은 그대로 복사)
   - `STRAVA_CLIENT_ID`: 1단계의 Client ID
   - `STRAVA_CLIENT_SECRET`: 1단계의 Client Secret
   - `FIREBASE_SERVICE_ACCOUNT`: 2단계 `.json` 파일 내용 전체
3. 내려받은 `.json` 파일을 지웁니다.

## 4. Strava 허락하고 연결하기 (이어서 바로)
1. 아래 주소의 `여기에_CLIENT_ID`를 내 Client ID로 바꿔 브라우저에서 엽니다.
   ```
   https://www.strava.com/oauth/authorize?client_id=여기에_CLIENT_ID&response_type=code&redirect_uri=http://localhost&approval_prompt=force&scope=activity:read_all
   ```
2. **Authorize(허용)**를 누르면 "사이트에 연결할 수 없음" 화면이 나옵니다. 정상이에요.
3. 주소창의 `code=` 뒤부터 `&` 앞까지 값을 복사합니다.
4. GitHub 저장소 → **Actions** → 왼쪽 **Strava sync** → **Run workflow** → 칸에 code를 붙여 넣고 **Run workflow**.
   - code는 금방 만료되니 복사하자마자 하세요. 실패하면 1번부터 다시 하면 됩니다.
5. 1~2분 뒤 초록색 체크가 뜨면 끝. 지난 기록이 많으면 최고 기록(5K·10K·하프)은 몇 번에 나눠서 채워집니다.

## 5. Firestore 규칙 업데이트
Firebase 콘솔 → Firestore → **규칙**에 이 저장소의 `firestore.rules`를 다시 붙여 넣고, 이메일 두 개를 실제 이메일로 바꾼 뒤 **게시**.
(앱에서는 기록을 읽기만 하고, Strava 연결 토큰은 앱에서 못 보게 막는 규칙이에요.)

## 참고
- 연결이 끝나면 `.github/workflows/strava-sync.yml`의 schedule 두 줄 앞 `#`을 지워야 3시간마다 자동으로 들어와요 (Claude에게 부탁해도 돼요). 바로 받고 싶으면 4-4처럼 code 없이 **Run workflow**.
- 저장소에 60일 동안 변경이 없으면 GitHub이 예약 실행을 멈출 수 있어요. 그땐 Actions 화면의 **Enable workflow**를 누르면 됩니다.
- Strava에서 기록을 지우거나 이름을 바꿔도 플래너에는 바로 반영되지 않아요.
- 실행 기록(로그)은 공개 저장소라 누구나 볼 수 있지만, 개수만 찍히고 기록 내용·위치는 나오지 않아요.
