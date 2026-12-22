/* Run 탭: 직접 넣은 기록(runlog) + Strava 자동 기록(runs, GitHub Action이 저장, 지금은 안 씀) + 목표(runcfg/goals)
   runlog/{id}: runs와 같은 모양 + { owner(뛴 사람: justin/heeju), memo, by, at }.
   목표는 사람마다 runcfg/goals-justin, runcfg/goals-heeju (예전 runcfg/goals = Justin). Strava 기록(runs)은 Justin 것. 5K·10K·하프 최고 기록은 거리가 그 근처인 기록으로 화면에서 계산
   runs/{id}: { name, sport, date, start, dist(m), moving(s), elapsed(s), elev, hr, maxhr, cad, place, best{5K,10K,Half}, url }
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Run = (() => {
  const cols = ['runs', 'runcfg', 'runlog'];
  const RUN = ['Run', 'TrailRun', 'VirtualRun'];
  const SPORT = { Run: '러닝', TrailRun: '트레일 러닝', VirtualRun: '트레드밀', Walk: '걷기', Hike: '하이킹', Ride: '자전거', Swim: '수영', WeightTraining: '근력', Workout: '운동', Yoga: '요가' };
  const PER = [['week', '이번 주'], ['month', '이번 달'], ['year', '올해']];
  let P, root, bound = false, filter = 'run', editing = false, who = '';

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

  // 직접 넣은 기록: 거리가 5K/10K/하프 근처(0~4% 더 김)면 그 페이스로 환산한 시간을 최고 기록 후보로
  const NEAR = [['5K', 5000], ['10K', 10000], ['Half', 21097.5]];
  function derive(r) {
    if (r.best && Object.keys(r.best).length) return r;
    const best = {};
    if (isRun(r) && r.dist && r.moving) for (const [k, d] of NEAR) if (r.dist >= d && r.dist <= d * 1.04) best[k] = Math.round(r.moving * d / r.dist);
    return { ...r, best };
  }
  const okUrl = u => (/^https:\/\/[^\s"<>]+$/.test(u || '') ? u : '');
  const esc = s => P.esc(String(s ?? ''));
  const goalsOf = p => { const c = P.S.runcfg || []; return c.find(x => x.id === 'goals-' + p) || (p === 'justin' && c.find(x => x.id === 'goals')) || {}; };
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
      <div class="rmore">${extra.length ? `<p>${extra.map(esc).join(' · ')}</p>` : ''}${r.memo ? `<p class="rmemo">${esc(r.memo)}</p>` : ''}
        <div class="rgact">${okUrl(r.url) ? `<a href="${esc(okUrl(r.url))}" target="_blank" rel="noopener">Strava에서 보기 ↗</a>` : ''}${r.manual ? `<button type="button" class="ghost" data-redit="${esc(r.id)}">수정</button>` : ''}</div></div></details>`;
  }

  function render(p) {
    P = p; root = document.getElementById('r-root'); if (!root) return;
    if (!who) who = P.me() === 'heeju' ? 'heeju' : 'justin';
    const runs = [...(P.S.runs || []).map(x => ({ ...x, owner: 'justin' })), ...(P.S.runlog || []).map(x => ({ ...x, owner: x.owner || x.by || 'justin', manual: true }))]
      .filter(x => x.owner === who).map(derive)
      .sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));
    const goals = goalsOf(who);
    const today = P.ymd(new Date());
    const g = goalStats(runs, goals, today);
    let h = `<div class="head"><div><h2>Run</h2><p>뛰고 나서 기록을 넣으면 목표·페이스가 정리돼요</p></div>

      ${editing ? '' : '<button class="ghost" data-rgedit>목표 수정</button>'}<button class="btn" data-radd>+ 기록 추가</button></div>
      <div class="filters rperson" role="group" aria-label="누구 기록">${['justin', 'heeju'].map(p => `<button type="button" data-rwho="${p}" aria-pressed="${who === p}">${esc(P.NAMES[p] || p)}</button>`).join('')}</div>`;
    h += editing ? goalForm(goals) : '';
    h += `<div class="rgoals">${PER.map(x => goalCard(x, g[x[0]])).join('')}</div>`;
    if (!runs.length) {
      root.innerHTML = h + '<p class="empty">아직 기록이 없어요. 오른쪽 위 "+ 기록 추가"로 첫 기록을 넣어 보세요.</p>';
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
      const f = t.closest('[data-rfilter]'); if (f) { filter = f.dataset.rfilter; P.render(); return; }
      const w = t.closest('[data-rwho]'); if (w) { who = w.dataset.rwho; editing = false; P.render(); return; }
      if (t.closest('[data-radd]')) { openForm(null); return; }
      const ed = t.closest('[data-redit]'); if (ed) openForm((P.S.runlog || []).find(x => x.id === ed.dataset.redit));
    });
    bindForm();
    root.addEventListener('submit', ev => {
      const f = ev.target.closest('[data-rgform]'); if (!f) return;
      ev.preventDefault();
      const v = k => { const n = parseFloat(f.elements[k].value); return n > 0 ? Math.round(n * 10) / 10 : 0; };
      P.save('runcfg', { id: 'goals-' + who, week: v('week'), month: v('month'), year: v('year'), at: Date.now() });
      editing = false; P.render();
    });
  }

  /* ---- 기록 추가/수정 팝업 (index.html 의 #run-dlg) ---- */
  let editId = '';
  const $ = id => document.getElementById(id);
  function parseKm(v) { const n = parseFloat(String(v || '').replace(',', '.')); return n > 0 && n < 1000 ? n : 0; }
  function formSecs(f) { const n = k => Math.max(0, parseInt(f.elements[k].value, 10) || 0); return n('h') * 3600 + Math.min(59, n('m')) * 60 + Math.min(59, n('s')); }
  function showPace() {
    const f = $('run-form'), kmv = parseKm(f.elements.km.value), sec = formSecs(f), sp = f.elements.sport.value;
    $('rf-pace').textContent = kmv && sec ? (RUN.includes(sp) || sp === 'Walk' || sp === 'Hike' ? `페이스 ${pace(sec / kmv)}` : `평균 ${f1(kmv / (sec / 3600))}km/h`) : '';
  }
  function openForm(x) {
    const f = $('run-form'); if (!f) return;
    f.reset(); editId = x?.id || ''; $('rf-err').textContent = '';
    $('rf-title').textContent = x ? '기록 수정' : '기록 추가';
    $('rf-del').hidden = !x;
    const E = f.elements;
    E.owner.value = x?.owner || x?.by || who || 'justin';
    E.date.value = x?.date || P.ymd(new Date());
    E.start.value = x?.start || ''; E.sport.value = x?.sport || 'Run';
    E.km.value = x?.dist ? String(Math.round(x.dist / 10) / 100) : '';
    const t = x?.moving || 0; E.h.value = t ? Math.floor(t / 3600) || '' : ''; E.m.value = t ? Math.floor(t % 3600 / 60) : ''; E.s.value = t ? t % 60 : '';
    E.name.value = x?.name || ''; E.place.value = x?.place || ''; E.hr.value = x?.hr || ''; E.elev.value = x?.elev ?? ''; E.url.value = x?.url || ''; E.memo.value = x?.memo || '';
    const all = [...(P.S.runlog || []), ...(P.S.runs || [])].map(r => r.place).filter(Boolean);
    $('rf-places').innerHTML = [...new Set(all)].slice(0, 30).map(p => `<option value="${esc(p)}">`).join('');
    showPace();
    $('run-dlg').showModal();
    if (!x) E.km.focus();
  }
  let formBound = false;
  function bindForm() {
    const f = $('run-form'); if (!f || formBound) return; formBound = true;
    f.addEventListener('input', showPace);
    $('rf-cancel').onclick = () => $('run-dlg').close();
    $('rf-del').onclick = () => {
      if (!editId || !confirm('이 기록을 지울까요?')) return;
      P.remove('runlog', editId); $('run-dlg').close(); P.render();
    };
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const E = f.elements, kmv = parseKm(E.km.value), sec = formSecs(f), err = $('rf-err');
      if (!E.date.value) { err.textContent = '날짜를 골라 주세요.'; return; }
      if (!kmv) { err.textContent = '거리를 km로 넣어 주세요. 예: 5.02'; E.km.focus(); return; }
      if (!sec) { err.textContent = '운동한 시간을 넣어 주세요.'; E.m.focus(); return; }
      const url = E.url.value.trim();
      if (url && !okUrl(url)) { err.textContent = 'Strava 링크는 https:// 로 시작하는 주소만 넣을 수 있어요.'; E.url.focus(); return; }
      const old = (P.S.runlog || []).find(x => x.id === editId);
      const num = v => { const n = parseInt(v, 10); return n > 0 ? n : null; };
      const sp = E.sport.value;
      const doc = { id: editId || 'm-' + P.uid(), owner: E.owner.value === 'heeju' ? 'heeju' : 'justin', name: E.name.value.trim() || (SPORT[sp] || '운동'), sport: sp, date: E.date.value, start: E.start.value || '',
        dist: Math.round(kmv * 1000), moving: sec, elapsed: sec, elev: E.elev.value === '' ? null : Math.max(0, parseInt(E.elev.value, 10) || 0),
        hr: num(E.hr.value), maxhr: old?.maxhr ?? null, cad: old?.cad ?? null, place: E.place.value.trim(), best: {}, url, memo: E.memo.value.trim(),
        by: old?.by || P.me() || '', at: old?.at || Date.now() };
      P.save('runlog', doc);
      who = doc.owner; $('run-dlg').close(); P.render();
    });
  }

  return { cols, render, goalStats, openForm };
})();
