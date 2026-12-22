// GitHub Actions에서 실행: Strava 새 활동 → Firestore runs/{id}
// 비밀값은 환경 변수(GitHub Secrets)로만 받음. 로그에는 개수만 출력 (공개 저장소라 로그가 공개됨).
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { toRun, cellKey, placeName, isRun } from './strava-lib.mjs';

const env = k => { const v = process.env[k]; if (!v) throw new Error(`missing secret ${k}`); return v; };
initializeApp({ credential: cert(JSON.parse(env('FIREBASE_SERVICE_ACCOUNT'))) });
const db = getFirestore();
const stRef = db.doc('_private/strava'), plRef = db.doc('_private/places');
const MAX_DETAIL = 40;

async function token(st) {
  // 처음 연결 코드: 실행 입력값을 이벤트 파일에서 읽음 (환경 변수로 넘기면 공개 로그에 찍힘)
  let code = '';
  try { code = (JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).inputs?.code || '').trim(); } catch {}
  const body = new URLSearchParams({ client_id: env('STRAVA_CLIENT_ID'), client_secret: env('STRAVA_CLIENT_SECRET') });
  if (code) { body.set('grant_type', 'authorization_code'); body.set('code', code); }
  else if (st.refresh) { body.set('grant_type', 'refresh_token'); body.set('refresh_token', st.refresh); }
  else throw new Error('Strava 연결 전이에요: STRAVA_SETUP.md의 인증 단계를 먼저 해 주세요.');
  const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', body });
  if (!r.ok) throw new Error(`Strava token ${r.status}`);
  const j = await r.json();
  // 새 refresh token은 활동을 받기 전에 먼저 저장 (중간에 실패해도 연결이 끊기지 않게)
  await stRef.set({ refresh: j.refresh_token }, { merge: true });
  return j.access_token;
}

let limited = false;
async function api(path, tok) {
  const r = await fetch('https://www.strava.com/api/v3' + path, { headers: { Authorization: 'Bearer ' + tok } });
  if (r.status === 429) { limited = true; return null; }
  if (!r.ok) throw new Error(`Strava ${r.status}`);
  return r.json();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function place(ll, cache) {
  const k = cellKey(ll);
  if (!k) return '실내 · 알 수 없음';
  if (k in cache) return cache[k];
  await sleep(1100); // Nominatim: 초당 1회
  const [lat, lon] = k.split('_');
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=en&lat=${lat}&lon=${lon}`,
      { headers: { 'User-Agent': 'personal-planner-run-sync/1.0' } });
    cache[k] = r.ok ? placeName(await r.json()) : '';
  } catch { cache[k] = ''; }
  return cache[k];
}

const st = (await stRef.get()).data() || {};
const tok = await token(st);
const cache = (await plRef.get()).data() || {};
// 늦게 올라온 기록도 잡도록 3일 겹쳐서 다시 확인 (이미 있는 기록은 최고 기록 유지)
const after = Math.max(0, (st.last || 0) - 3 * 86400);
let page = 1, acts = [];
while (!limited) {
  const list = await api(`/athlete/activities?after=${after}&per_page=100&page=${page}`, tok);
  if (!list?.length) break;
  acts.push(...list);
  if (list.length < 100) break;
  page++;
}
// 상세(최고 기록)가 아직 없는 러닝: 이전 실행에서 남은 것 + 새 것
const pending = new Set(st.pending || []);
let saved = 0, detailed = 0, last = st.last || 0;
for (const a of acts) {
  const doc = toRun(a, null, await place(a.start_latlng, cache));
  const ref = db.doc('runs/' + doc.id);
  if ((await ref.get()).exists) { delete doc.best; await ref.set(doc, { merge: true }); }
  else { await ref.set(doc); saved++; if (isRun(a)) pending.add(doc.id); }
  last = Math.max(last, Math.floor(Date.parse(a.start_date) / 1000));
}
for (const id of [...pending]) {
  if (detailed >= MAX_DETAIL || limited) break;
  const d = await api('/activities/' + id, tok);
  if (!d) break;
  const ref = db.doc('runs/' + id), cur = (await ref.get()).data();
  if (cur) await ref.set({ best: toRun(d, d, cur.place).best }, { merge: true });
  pending.delete(id); detailed++;
}
await plRef.set(cache);
await stRef.set({ last, pending: [...pending], syncedAt: new Date().toISOString() }, { merge: true });
console.log(`saved ${saved}, details ${detailed}, waiting ${pending.size}${limited ? ' (rate limit: next run continues)' : ''}`);
