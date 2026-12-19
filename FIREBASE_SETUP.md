# Firebase 연결 안내 (처음 한 번만)

플래너를 Justin과 Heeju가 같이 쓰려면 Firebase(Google의 무료 서비스)를 연결해야 합니다. 10~15분 정도 걸립니다.

## 1. Firebase 프로젝트 만들기
1. https://console.firebase.google.com 에 Google 계정으로 들어갑니다.
2. **프로젝트 만들기**를 누르고, 이름은 `our-planner`처럼 정합니다.
3. Google 애널리틱스는 **사용 안 함**으로 해도 됩니다. **프로젝트 만들기**를 누릅니다.

## 2. 웹 앱 등록하고 설정값 복사하기
1. 프로젝트 첫 화면에서 **`</>` (웹)** 아이콘을 누릅니다.
2. 앱 닉네임은 `planner`로 하고, Firebase 호스팅은 체크하지 않은 채 **앱 등록**을 누릅니다.
3. 화면에 나오는 `firebaseConfig = { ... }` 안의 값(apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId)을 복사합니다.
4. 이 저장소의 `firebase-config.js` 파일에서 `PASTE_...`로 된 값을 복사한 값으로 바꿉니다. (Claude에게 값을 보내 주면 대신 바꿔 줄 수 있습니다. 이 값들은 공개되어도 괜찮은 값입니다.)

## 3. Google 로그인 켜기
1. 왼쪽 메뉴 **빌드 > Authentication > 시작하기**를 누릅니다.
2. **Sign-in method** 탭에서 **Google**을 선택하고 **사용 설정**을 켠 뒤, 지원 이메일을 고르고 **저장**합니다.
3. **Settings > 승인된 도메인**에 `tjeong211.github.io`를 추가합니다. (GitHub Pages 주소입니다.)

## 4. 데이터베이스(Firestore) 만들기
1. 왼쪽 메뉴 **빌드 > Firestore Database > 데이터베이스 만들기**를 누릅니다.
2. 위치는 `us-west2 (Los Angeles)`처럼 가까운 곳을 고릅니다.
3. **프로덕션 모드에서 시작**을 고르고 만듭니다.
4. **규칙** 탭에 이 저장소의 `firestore.rules` 내용을 붙여 넣습니다.
5. `JUSTIN_EMAIL@gmail.com`, `HEEJU_EMAIL@gmail.com`을 두 사람의 실제 Google 이메일로 바꾸고 **게시**를 누릅니다.
   - 실제 이메일은 Firebase 콘솔에만 넣고, GitHub 파일에는 적지 마세요.

## 5. 사이트 열기 (GitHub Pages)
1. GitHub 저장소의 **Settings > Pages**로 갑니다.
2. Source를 **Deploy from a branch**, 브랜치를 `main`, 폴더를 `/ (root)`로 정하고 저장합니다.
3. 몇 분 뒤 `https://tjeong211.github.io/planner/` 에서 열립니다.
4. 이 주소를 Heeju에게 보내고, 각자 자기 Google 계정으로 로그인하면 끝입니다.

## 잘 안 될 때
- "이 계정은 들어올 수 없어요"가 뜨면: 4-5단계에서 넣은 이메일이 로그인한 계정과 같은지 확인하세요.
- 로그인 창이 바로 닫히면: 3-3단계의 승인된 도메인을 확인하세요.
