/* Run 탭: Strava 기록(runs, GitHub Action이 저장) + 목표(runcfg/goals)
   runs/{id}: { name, sport, date, start, dist(m), moving(s), elapsed(s), elev, hr, maxhr, cad, place, best{5K,10K,Half}, url }
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Run = (() => {
  const cols = ['runs', 'runcfg'];
  const RUN = ['Run', 'TrailRun', 'VirtualRun'];
  const SPORT = { Run: '러닝', TrailRun: '트레일 러닝', VirtualRun: '트레드밀', Walk: '걷기', Hike: '하이킹', Ride: '자전거', Swim: '수영', WeightTraining: '근력', Workout: '운동', Yoga: '요가' };
  const PER = [['week', '이번 주'], ['month', '이번 달'], ['year', '올해']];
  let P, root, bound = false, filter = 'run', editing = false;

  const isRun = r => RUN.includes(r.sport);
  const km = m => (m || 0) / 1000;
  const f1 = n => (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const two = n => String(n).padStart(2, '0');
  const dur = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${two(m)}:${two(x)}` : `${m}:${two(x)}`; };
  const paceOf = (sec, m) => (m > 0 ? sec / (m / 1000) : 0);
  const pace = p => { if (!p) return '—'; const x = Math.round(p); return `${Math.floor(x / 60)}:${two(x % 60)}/km`; };
  const ymdOf = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  const dayN = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  function range(per, today) {
    const d = new Date(today + 'T12:00');
    if (per === 'week') { const s = new Date(d); s.setDate(d.getDate() - (d.getDay() + 6) % 7); const e = new Date(s); e.setDate(s.getDate() + 6); return [ymdOf(s), ymdOf(e)]; }
    if (per === 'month') return [today.slice(0, 8) + '01', ymdOf(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))];
    return [today.slice(0, 4) + '-01-01', today.slice(0, 4) + '-12-31'];
  }

  // 기간별 진행: 러닝만 계산. 목표 0/없음이면 goal 0
  function goalStats(runs, goals, today) {
    const out = {};
    for (const [per] of PER) {
      const [s, e] = range(per, today);
      const rs = runs.filter(r => isRun(r) && r.date >= s && r.date <= today);
      const m = rs.reduce((a, r) => a + (r.dist || 0), 0), sec = rs.reduce((a, r) => a + (r.moving || 0), 0);
      const goal = +(goals?.[per]) || 0, kmv = km(m), left = Math.max(0, goal - kmv), daysLeft = dayN(today, e) + 1;
      out[per] = { km: kmv, goal, left, done: goal > 0 && kmv >= goal, daysLeft, perDay: goal > 0 && left > 0 ? left / daysLeft : 0, n: rs.length, pace: paceOf(sec, m), start: s, end: e };
    }
    return out;
  }

  function weekly(runs, today, n = 4) {
    const out = [];
    let [s] = range('week', today);
    for (let i = 0; i < n; i++) {
      const e = ymdOf(new Date(new Date(s + 'T12:00').getTime() + 6 * 864e5));
      const rs = runs.filter(r => isRun(r) && r.date >= s && r.date <= e);
      const m = rs.reduce((a, r) => a + (r.dist || 0), 0), sec = rs.reduce((a, r) => a + (r.moving || 0), 0);
      out.push({ start: s, km: km(m), pace: paceOf(sec, m), n: rs.length });
      s = ymdOf(new Date(new Date(s + 'T12:00').getTime() - 7 * 864e5));
    }
    return out;
  }

  function bests(runs) {
    const b = {};
    for (const r of runs) for (const [k, v] of Object.entries(r.best || {})) if (v && (!b[k] || v < b[k].t)) b[k] = { t: v, date: r.date };
    const long = runs.filter(isRun).reduce((a, r) => (!a || r.dist > a.dist ? r : a), null);
    return { b, long };
  }

  function places(runs) {
    const m = {};
    for (const r of runs.filter(isRun)) { const k = r.place || '알 수 없음'; (m[k] ||= { name: k, n: 0, d: 0 }).n++; m[k].d += r.dist || 0; }
    return Object.values(m).sort((a, b) => b.n - a.n || b.d - a.d).slice(0, 6);
  }

  const esc = s => P.esc(String(s ?? ''));
  const dlabel = s => (P.label ? P.label(s) : s);

  function goalCard([per, name], g) {
    const pct = g.goal ? Math.min(100, Math.round(g.km / g.goal * 100)) : 0;
    const sub = !g.goal ? '<button class="ghost rgset" data-rgedit>목표 정하기</button>'
      : g.done ? '<b class="rdone">목표 달성 🎉</b>'
        : `<b>${f1(g.left)}km 남음</b><small>남은 ${g.daysLeft}일 · 하루 ${f1(g.perDay)}km</small>`;
    return `<div class="card rgoal"><h3>${name}</h3>
      <p class="rbig"><b>${f1(g.km)}</b>${g.goal ? ` / ${f1(g.goal)}` : ''} km</p>
      ${g.goal ? `<div class="bar" role="progressbar" aria-label="${name} 목표 진행" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>` : ''}
      <p class="rsub">${sub}</p>
      <p class="rmeta">${g.n}회 · 평균 ${pace(g.pace)}</p></div>`;
  }

  function goalForm(goals) {
    const v = k => (goals?.[k] ? +goals[k] : '');
    return `<form class="card rgform" data-rgform><h3>목표 거리 (km)</h3>
      <div class="rgrid">${PER.map(([k, n]) => `<label>${n}<input type="number" inputmode="decimal" min="0" step="0.1" name="${k}" value="${v(k)}" placeholder="예: ${k === 'week' ? 20 : k === 'month' ? 80 : 1000}"></label>`).join('')}</div>
      <div class="rgact"><button class="btn">저장</button><button type="button" class="ghost" data-rgcancel>취소</button></div></form>`;
  }

  function runRow(r) {
    const p = paceOf(r.moving, r.dist), sp = SPORT[r.sport] || r.sport || '운동';
    const extra = [r.elev != null && `오르막 ${r.elev}m`, r.hr && `평균 심박 ${r.hr}`, r.maxhr && `최고 ${r.maxhr}`, r.cad && `케이던스 ${r.cad}spm`,
      r.elapsed && r.elapsed !== r.moving && `전체 시간 ${dur(r.elapsed)}`, ...Object.entries(r.best || {}).map(([k, v]) => `${k === 'Half' ? '하프' : k} ${dur(v)}`)].filter(Boolean);
    return `<details class="rrow"><summary>
      <span class="rdate">${esc(dlabel(r.date))}${r.start ? ` <small>${esc(r.start)}</small>` : ''}</span>
      <span class="rname">${esc(r.name || sp)}${isRun(r) ? '' : ` <small class="wpart">${esc(sp)}</small>`}</span>
      <span class="rnum"><b>${f1(km(r.dist))}km</b> · ${dur(r.moving)} · ${isRun(r) || !r.moving ? pace(p) : f1(km(r.dist) / (r.moving / 3600)) + 'km/h'}</span>
      <span class="rplace">${esc(r.place || '')}</span></summary>
      <div class="rmore">${extra.length ? `<p>${extra.map(esc).join(' · ')}</p>` : ''}${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Strava에서 보기 ↗</a>` : ''}</div></details>`;
  }

  function render(p) {
    P = p; root = document.getElementById('r-root'); if (!root) return;
    const runs = [...(P.S.runs || [])].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
    const goals = (P.S.runcfg || []).find(x => x.id === 'goals') || {};
    const today = P.ymd(new Date());
    const g = goalStats(runs, goals, today);
    let h = `<div class="head"><div><h2>Run</h2><p>Strava 기록 · 몇 시간마다 자동으로 들어와요</p></div>
      ${editing ? '' : '<button class="ghost" data-rgedit>목표 수정</button>'}</div>`;
    h += editing ? goalForm(goals) : '';
    h += `<div class="rgoals">${PER.map(x => goalCard(x, g[x[0]])).join('')}</div>`;
    if (!runs.length) {
      root.innerHTML = h + '<p class="empty">아직 기록이 없어요. Strava 연결(처음 한 번)이 끝나면 몇 시간 안에 여기에 나타나요.</p>';
      if (!bound) bind();
      return;
    }
    const wk = weekly(runs, today), { b, long } = bests(runs), pl = places(runs);
    const maxKm = Math.max(1, ...wk.map(w => w.km));
    h += `<div class="rcols">
      <div class="card"><h3>최근 4주</h3>${wk.map(w => `<div class="rwk"><span>${+w.start.slice(5, 7)}/${+w.start.slice(8)}~</span>
        <div class="rwbar"><i style="width:${Math.round(w.km / maxKm * 100)}%"></i></div><b>${f1(w.km)}km</b><small>${w.n ? pace(w.pace) : '—'}</small></div>`).join('')}</div>
      <div class="card"><h3>최고 기록</h3><div class="rbest">
        ${[['5K', '5K'], ['10K', '10K'], ['Half', '하프']].map(([k, n]) => `<div><small>${n}</small><b>${b[k] ? dur(b[k].t) : '—'}</b>${b[k] ? `<small>${esc(dlabel(b[k].date))}</small>` : ''}</div>`).join('')}
        <div><small>최장 거리</small><b>${long ? f1(km(long.dist)) + 'km' : '—'}</b>${long ? `<small>${esc(dlabel(long.date))}</small>` : ''}</div></div></div>
      <div class="card"><h3>자주 뛴 곳</h3>${pl.map(x => `<div class="rpl"><span>${esc(x.name)}</span><small>${x.n}회 · ${f1(km(x.d))}km</small></div>`).join('')}</div></div>`;
    const list = filter === 'run' ? runs.filter(isRun) : runs;
    const byMonth = {};
    list.forEach(r => (byMonth[r.date.slice(0, 7)] ||= []).push(r));
    h += `<div class="rlisthead"><h3>기록</h3><div class="filters"><button data-rfilter="run" aria-pressed="${filter === 'run'}">러닝</button><button data-rfilter="all" aria-pressed="${filter === 'all'}">전체 운동</button></div></div>`;
    h += Object.entries(byMonth).map(([m, rs]) => {
      const rk = rs.filter(isRun).reduce((a, r) => a + r.dist, 0);
      return `<div class="card rmonth"><h3>${+m.slice(0, 4)}년 ${+m.slice(5)}월<small>${rs.length}회${rk ? ` · 러닝 ${f1(km(rk))}km` : ''}</small></h3>${rs.map(runRow).join('')}</div>`;
    }).join('') || '<p class="empty">기록이 없어요</p>';
    root.innerHTML = h;
    if (!bound) bind();
  }

  function bind() {
    bound = true;
    root.addEventListener('click', ev => {
      const t = ev.target;
      if (t.closest('[data-rgedit]')) { editing = true; P.render(); root.querySelector('[data-rgform] input')?.focus(); return; }
      if (t.closest('[data-rgcancel]')) { editing = false; P.render(); return; }
      const f = t.closest('[data-rfilter]'); if (f) { filter = f.dataset.rfilter; P.render(); }
    });
    root.addEventListener('submit', ev => {
      const f = ev.target.closest('[data-rgform]'); if (!f) return;
      ev.preventDefault();
      const v = k => { const n = parseFloat(f.elements[k].value); return n > 0 ? Math.round(n * 10) / 10 : 0; };
      P.save('runcfg', { id: 'goals', week: v('week'), month: v('month'), year: v('year'), at: Date.now() });
      editing = false; P.render();
    });
  }

  return { cols, render, goalStats };
})();
