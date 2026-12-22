// Strava 활동 → Firestore runs 문서 변환 (좌표·경로는 저장하지 않음)
const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];
export const isRun = a => RUN_TYPES.includes(a.sport_type || a.type);
const BEST = { '5k': '5K', '10k': '10K', 'Half-Marathon': 'Half' };
const r0 = v => (v == null ? null : Math.round(v));

export function toRun(a, detail, place) {
  const local = a.start_date_local || '';
  const best = {};
  for (const e of detail?.best_efforts || []) if (BEST[e.name]) best[BEST[e.name]] = e.elapsed_time;
  return {
    id: String(a.id), name: a.name || '', sport: a.sport_type || a.type || '',
    date: local.slice(0, 10), start: local.slice(11, 16),
    dist: r0(a.distance) || 0, moving: a.moving_time || 0, elapsed: a.elapsed_time || 0,
    elev: r0(a.total_elevation_gain), hr: r0(a.average_heartrate), maxhr: r0(a.max_heartrate),
    // Strava 러닝 케이던스는 한쪽 발 기준 → 분당 걸음 수로 2배
    cad: a.average_cadence ? Math.round(a.average_cadence * 2) : null,
    place: place || '', best, url: `https://www.strava.com/activities/${a.id}`
  };
}

export function cellKey(ll) {
  if (!Array.isArray(ll) || ll.length < 2) return null;
  return `${ll[0].toFixed(2)}_${ll[1].toFixed(2)}`;
}

export function placeName(j) {
  const a = j?.address || {};
  const town = a.city || a.town || a.village || '';
  const near = a.neighbourhood || a.suburb || a.quarter || '';
  return [near, town].filter(Boolean).join(', ');
}
