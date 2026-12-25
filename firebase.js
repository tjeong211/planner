// Firebase 연결: Google 로그인 + Firestore 실시간 공유 저장소.
// index.html 의 window.plannerConnect(adapter|null) 로 저장소를 넘긴다.
// 설정값이 아직 없으면(null) 이 기기에만 저장하는 초안 모드로 동작한다.
import { firebaseConfig } from './firebase-config.js';

const V = '13.4.0';
const base = `https://www.gstatic.com/firebasejs/${V}/`;
const connect = a => window.plannerConnect?.(a);

if (!firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PASTE')) {
  connect('draft');
} else {
  window.plannerWaiting?.();
  start().catch(err => {
    console.error(err);
    window.plannerStatus?.('Firebase에 연결하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.');
    connect(null);
  });
}

async function start() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  let fs;
  try { fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }); }
  catch { fs = F.getFirestore(app); }

  const gate = document.getElementById('login');
  const acct = document.getElementById('acct');
  // 팝업이 막히는 환경(홈 화면 앱 등)에서는 페이지 이동 방식으로 로그인
  const provider = new A.GoogleAuthProvider();
  A.getRedirectResult(auth).catch(e => { document.getElementById('login-msg').textContent = '로그인하지 못했어요: ' + e.code; });
  document.getElementById('login-btn').onclick = () =>
    A.signInWithPopup(auth, provider).catch(e => {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code))
        return A.signInWithRedirect(auth, provider);
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request')
        document.getElementById('login-msg').textContent = '로그인하지 못했어요: ' + e.code;
    });
  // 로그아웃: 이 기기에 남은 개인 데이터(앱 저장값 + Firestore 오프라인 캐시)를 지운 뒤 새로 시작
  acct.onclick = async () => {
    acct.disabled = true;
    window.plannerWipe?.();
    try { await A.signOut(auth); } catch {}
    try { await F.terminate(fs); await F.clearIndexedDbPersistence(fs); } catch {}
    location.reload();
  };

  let connected = false;
  A.onAuthStateChanged(auth, user => {
    if (!user) { gate.hidden = false; acct.hidden = true; return; }
    gate.hidden = true;
    acct.hidden = false;
    acct.textContent = '로그아웃';
    acct.title = user.email || '';
    if (connected) return;
    connected = true;
    connect({
      email: user.email || '',
      doc: path => {
        const ref = F.doc(fs, path);
        return {
          set: data => F.setDoc(ref, data),
          delete: () => F.deleteDoc(ref),
          get: () => F.getDoc(ref).then(s => ({ exists: s.exists(), data: () => s.data() })),
          onSnapshot: (cb, err) => F.onSnapshot(ref, s => cb({ exists: s.exists(), data: () => s.data() }), err)
        };
      },
      collection: col => ({
        onSnapshot: (cb, err) => F.onSnapshot(F.collection(fs, col),
          s => cb({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) }),
          e => {
            if (e.code === 'permission-denied')
              window.plannerStatus?.(`${user.email} 계정은 이 플래너에 들어올 수 없어요. 허용된 Google 계정으로 다시 로그인해 주세요.`);
            err?.(e);
          })
      })
    });
  });
}
