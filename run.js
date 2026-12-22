/* Run 탭: 직접 넣은 기록(runlog) + Strava 자동 기록(runs, GitHub Action이 저장, 지금은 안 씀) + 목표(runcfg/goals)
   runlog/{id}: runs와 같은 모양 + { owner(뛴 사람: justin/heeju), memo, by, at }.
   목표는 사람마다 runcfg/goals-justin, runcfg/goals-heeju (예전 runcfg/goals = Justin). Strava 기록(runs)은 Justin 것. 5K·10K·하프 최고 기록은 거리가 그 근처인 기록으로 화면에서 계산
   runs/{id}: { name, sport, date, start, dist(m), moving(s), elapsed(s), elev, hr, maxhr, cad, place, best{5K,10K,Half}, url }
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Run = (() => {
  const cols = ['runs', 'runcfg', 'runlog'];
  const RUN = ['Run', 'TrailRun', 'TrackRun', 'VirtualRun'];
  // 기록 추가 목록: 스트릿/트레일/랩 러닝, 축구, 산책, Gym (나머지는 예전·Strava 기록 표시용)
  const PACED = [...RUN, 'Walk', 'Hike'];
  const SPORT = { Run: '스트릿 러닝', TrackRun: '랩 러닝', Soccer: '축구', TrailRun: '트레일 러닝', VirtualRun: '트레드밀', Walk: '산책', Hike: '하이킹', Ride: '자전거', Swim: '수영', WeightTraining: 'Gym', Workout: '운동', Yoga: '요가' };
  const PER = [['week', '이번 주'], ['month', '이번 달'], ['year', '올해']];
  // 느낌 1(너무 힘듦) ~ 5(최고)
  const FEEL = { 1: ['😫', '너무 힘듦'], 2: ['😣', '힘듦'], 3: ['😐', '보통'], 4: ['🙂', '좋음'], 5: ['😄', '최고'] };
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

  function bests(runs) {
    const b = {};
    for (const r of runs) for (const [k, v] of Object.entries(r.best || {})) if (v && (!b[k] || v < b[k].t)) b[k] = { t: v, date: r.date };
    const long = runs.filter(isRun).reduce((a, r) => (!a || r.dist > a.dist ? r : a), null);
    return { b, long };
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

  function goalForm(goals) {
    const v = k => (goals?.[k] ? +goals[k] : '');
    return `<form class="card rgform" data-rgform><h3>목표 거리 (km)</h3>
      <div class="rgrid">${PER.map(([k, n]) => `<label>${n}<input type="number" inputmode="decimal" min="0" step="0.1" name="${k}" value="${v(k)}" placeholder="예: ${k === 'week' ? 20 : k === 'month' ? 80 : 1000}"></label>`).join('')}</div>
      <div class="rgact"><button class="btn">저장</button><button type="button" class="ghost" data-rgcancel>취소</button></div></form>`;
  }

  /* ---- 대시보드 (가계부 대시보드 형식): 기간 1M/6M/12M · 비교 · 요약 카드 · 그래프 ---- */
  let period = 6, compare = true, showAll = false, indPrev = null, cur = null, ro = null;
  const addDays = (s, n) => ymdOf(new Date(new Date(s + 'T12:00').getTime() + n * 864e5));
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1, 12); return d.getFullYear() + '-' + two(d.getMonth() + 1); };
  const monthEnd = ym => { const [y, m] = ym.split('-').map(Number); return ym + '-' + two(new Date(y, m, 0, 12).getDate()); };
  const sumR = (runs, s, e) => { let m = 0, sec = 0, n = 0; for (const r of runs) if (isRun(r) && r.date >= s && r.date <= e) { m += r.dist || 0; sec += r.moving || 0; n++; } return { km: km(m), pace: paceOf(sec, m), n }; };

  // 1M = 최근 30일(하루 단위, 비교 = 그 전 30일). 6M/12M = 달 단위(비교 = 1년 전 같은 달, 이번 달은 같은 날까지)
  function buckets(per, today) {
    const out = [];
    if (per === 1) for (let i = 29; i >= 0; i--) { const d = addDays(today, -i); out.push({ s: d, e: d, lab: `${+d.slice(5, 7)}/${+d.slice(8)}`, full: dlabel(d), cs: addDays(d, -30), ce: addDays(d, -30) }); }
    else {
      const ym0 = today.slice(0, 7);
      for (let i = per - 1; i >= 0; i--) {
        const ym = ymAdd(ym0, -i), py = ymAdd(ym, -12), last = i === 0;
        out.push({ s: ym + '-01', e: last ? today : monthEnd(ym), lab: `${+ym.slice(5)}월`, full: `${ym.slice(0, 4)}년 ${+ym.slice(5)}월${last ? ' (오늘까지)' : ''}`,
          cs: py + '-01', ce: last ? (py + today.slice(7) > monthEnd(py) ? monthEnd(py) : py + today.slice(7)) : monthEnd(py) });
      }
    }
    return out;
  }

  function stats(runs, today) {
    const first = runs.reduce((a, r) => (isRun(r) && (!a || r.date < a) ? r.date : a), '');
    const bs = buckets(period, today).map(b => ({ ...b, ...sumR(runs, b.s, b.e), c: sumR(runs, b.cs, b.ce), cok: !!first && b.ce >= first }));
    const pr = runs.filter(r => isRun(r) && r.date >= bs[0].s && r.date <= today);
    const tot = sumR(runs, bs[0].s, today), ctot = { km: bs.reduce((a, b) => a + b.c.km, 0), n: bs.reduce((a, b) => a + b.c.n, 0) };
    const cm = runs.filter(r => isRun(r) && bs.some(b => r.date >= b.cs && r.date <= b.ce));
    const cpace = paceOf(cm.reduce((a, r) => a + r.moving, 0), cm.reduce((a, r) => a + r.dist, 0));
    // 이번 달(오늘까지) vs 지난달 같은 날까지
    const ym = today.slice(0, 7), lm = ymAdd(ym, -1), lmEnd = lm + today.slice(7) > monthEnd(lm) ? monthEnd(lm) : lm + today.slice(7);
    const mon = sumR(runs, ym + '-01', today), lmon = sumR(runs, lm + '-01', lmEnd);
    const months = []; for (let i = 11; i >= 0; i--) { const x = ymAdd(ym, -i); months.push({ lab: `${+x.slice(5)}월`, ...sumR(runs, x + '-01', i ? monthEnd(x) : today) }); }
    const dow = [0, 1, 2, 3, 4, 5, 6].map(i => ({ lab: '월화수목금토일'[i], km: 0, n: 0 }));
    for (const r of pr) { const d = (new Date(r.date + 'T12:00').getDay() + 6) % 7; dow[d].km += km(r.dist); dow[d].n++; }
    const pl = {}; for (const r of pr) { const k = r.place || '장소 없음'; (pl[k] ||= { name: k, km: 0, n: 0 }).km += km(r.dist); pl[k].n++; }
    let places = Object.values(pl).sort((a, b) => b.km - a.km);
    if (places.length > 6) { const rest = places.slice(5); places = [...places.slice(0, 5), { name: '기타', km: rest.reduce((a, x) => a + x.km, 0), n: rest.reduce((a, x) => a + x.n, 0) }]; }
    const pts = pr.slice().sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))).map(r => ({ date: r.date, name: r.name, feel: r.feel, p: paceOf(r.moving, r.dist), km: km(r.dist) })).filter(x => x.p);
    pts.forEach((x, i) => { const w = pts.slice(Math.max(0, i - 4), i + 1); x.avg = w.reduce((a, y) => a + y.p, 0) / w.length; });
    return { bs, tot, ctot, cpace, mon, lmon, months, dow, places, pts, start: bs[0].s };
  }

  const PNAME = { 1: '최근 30일', 6: '최근 6개월', 12: '최근 12개월' };
  // vs: '지난달 같은 날' 처럼 비교 대상 이름
  function delta(v, good, unit, vs) {
    if (v == null || !isFinite(v)) return `${vs} 기록이 없어 비교할 수 없어요`;
    if (Math.abs(v) < 0.05) return `<span class="rdelta">변화 없음</span> ${vs} 대비`;
    const up = v > 0, ok = up === good;
    return `<span class="rdelta ${ok ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${unit(Math.abs(v))}</span> ${vs} 대비`;
  }
  function spark(vals, curIdx) {
    const w = 120, h = 28, n = vals.length, mx = Math.max(...vals, 0.0001), bw = Math.min(8, w / n - 2);
    return `<svg class="rspark" viewBox="0 0 ${w} ${h}" aria-hidden="true">${vals.map((v, i) => { const bh = v ? Math.max(2, v / mx * (h - 2)) : 0, x = i * (w / n) + (w / n - bw) / 2;
      return bh ? `<path class="${i === curIdx ? 'sc' : 'so'}" d="${barPath(x, h - bh, bw, bh, 2)}"/>` : ''; }).join('')}</svg>`;
  }
  function barPath(x, y, w, h, r) { r = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; }

  function kpis(g, st) {
    const wk = g.week, yr = g.year, pct = wk.goal ? Math.min(100, Math.round(wk.km / wk.goal * 100)) : 0;
    const monDelta = st.lmon.n || st.mon.n ? st.mon.km - st.lmon.km : null;
    const perDelta = compare && st.bs.every(b => b.cok) && st.ctot.n ? st.tot.km - st.ctot.km : null;
    const paceDelta = compare && st.bs.every(b => b.cok) && st.cpace && st.tot.pace ? st.tot.pace - st.cpace : null;
    const avgTxt = period === 1 ? `주 평균 ${f1(st.tot.km / 30 * 7)}km` : `월 평균 ${f1(st.tot.km / period)}km`;
    const mg = g.month.goal ? `<div class="bar"><i style="width:${Math.min(100, Math.round(g.month.km / g.month.goal * 100))}%"></i></div><div class="rksub">목표 ${f1(g.month.goal)}km · ${g.month.done ? '달성 🎉' : f1(g.month.left) + 'km 남음'}</div>` : '';
    return `<div class="rkpis">
      <div class="card rk"><div class="rklab">이번 주 목표</div>
        <div class="rkval">${f1(wk.km)}<small>${wk.goal ? ' / ' + f1(wk.goal) : ''} km</small></div>
        ${wk.goal ? `<div class="bar" role="progressbar" aria-label="이번 주 목표 진행" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
          <div class="rksub">${wk.done ? '<b class="rdone">목표 달성 🎉</b>' : `<b>${f1(wk.left)}km 남음</b> · 하루 ${f1(wk.perDay)}km`}</div>` : '<button class="ghost rgset" data-rgedit>목표 정하기</button>'}
        <div class="rksub">올해 ${f1(yr.km)}${yr.goal ? ' / ' + f1(yr.goal) : ''}km</div></div>
      <div class="card rk"><div class="rklab">이번 달 거리</div>
        <div class="rkval">${f1(st.mon.km)}<small> km</small></div>
        <div class="rksub">${delta(monDelta, true, v => f1(v) + 'km', '지난달 같은 날')}</div>${mg}
        ${spark(st.months.map(m => m.km), 11)}</div>
      <div class="card rk"><div class="rklab">거리 · ${PNAME[period]}</div>
        <div class="rkval">${f1(st.tot.km)}<small> km</small></div>
        <div class="rksub">${st.tot.n}회 · ${avgTxt}</div>
        <div class="rksub">${compare ? delta(perDelta, true, v => f1(v) + 'km', period === 1 ? '그 전 30일' : '1년 전 같은 기간') : ''}</div>
        ${spark(st.bs.map(b => b.km), st.bs.length - 1)}</div>
      <div class="card rk"><div class="rklab">평균 페이스 · ${PNAME[period]}</div>
        <div class="rkval">${st.tot.pace ? pace(st.tot.pace).replace('/km', '') : '—'}<small>${st.tot.pace ? ' /km' : ''}</small></div>
        <div class="rksub">${compare ? delta(paceDelta, false, v => Math.round(v) + '초', period === 1 ? '그 전 30일' : '1년 전') : '빠를수록 좋아요'}</div>
        ${spark(st.bs.map(b => (b.pace ? 1 / b.pace : 0)), st.bs.length - 1)}</div></div>`;
  }

  const tbl = (head, rows) => `<details class="rtv"><summary>표로 보기</summary><div class="rtw"><table class="wtable"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

  function dashboard(runs, g, today) {
    const st = cur = stats(runs, today);
    const has = st.pts.length > 0;
    const maxPl = Math.max(0.0001, ...st.places.map(x => x.km));
    const recent = (filter === 'run' ? runs.filter(isRun) : runs).slice(0, showAll ? undefined : 8);
    const nAll = (filter === 'run' ? runs.filter(isRun) : runs).length;
    const { b: best, long } = bests(runs);
    return `<div class="rctrl"><div class="rseg" role="group" aria-label="기간"><span class="rind" aria-hidden="true"></span>${[1, 6, 12].map(p => `<button type="button" data-rper="${p}" aria-pressed="${period === p}">${p}M</button>`).join('')}</div>
      <button type="button" class="rtog" data-rcmp aria-pressed="${compare}"><i></i>비교</button></div>
      ${kpis(g, st)}
      <div class="rdash"><div class="rcol">
        <section class="card rcard"><h3>거리 추이<span class="rleg"><span><i class="lb"></i>${period === 1 ? '하루' : '한 달'} 거리</span>${compare ? `<span><i class="lc"></i>${period === 1 ? '그 전 30일' : '1년 전'}</span>` : ''}</span></h3>
          <div class="rchart" data-chart="dist"></div>
          ${tbl(['기간', '거리', '횟수', ...(compare ? ['비교'] : [])], st.bs.map(b => [b.full, f1(b.km) + 'km', b.n + '회', ...(compare ? [f1(b.c.km) + 'km'] : [])]))}</section>
        <section class="card rcard"><h3>페이스 추이<span class="rleg"><span><i class="ld"></i>기록</span><span><i class="la"></i>최근 5회 평균</span></span></h3>
          <p class="rnote">위로 갈수록 빨라요 · 그래프를 누르면 숫자가 보여요</p>
          ${has ? '<div class="rchart" data-chart="pace"></div>' : '<p class="empty">이 기간에 러닝 기록이 없어요</p>'}
          ${has ? tbl(['날짜', '기록', '거리', '페이스', '최근 5회 평균'], st.pts.map(x => [dlabel(x.date), x.name || '', f1(x.km) + 'km', pace(x.p), pace(x.avg)])) : ''}</section>
        <section class="card rcard"><h3>최근 기록<span class="filters rsm"><button data-rfilter="run" aria-pressed="${filter === 'run'}">러닝</button><button data-rfilter="all" aria-pressed="${filter === 'all'}">전체</button></span></h3>
          ${recent.length ? `<div class="rtw"><table class="rtbl"><thead><tr><th>날짜</th><th>기록</th><th class="num">거리</th><th class="num hide-s">시간</th><th class="num">페이스</th><th class="hide-s">장소</th></tr></thead><tbody>
          ${recent.map(r => { const sp = SPORT[r.sport] || r.sport || '운동', act = r.manual ? 'data-redit' : okUrl(r.url) ? 'data-rurl' : '';
            return `<tr ${act ? `${act}="${esc(act === 'data-rurl' ? okUrl(r.url) : r.id)}" tabindex="0"` : ''}><td>${esc(+r.date.slice(5, 7) + '/' + +r.date.slice(8))}</td><td><b>${esc(r.name || sp)}</b>${FEEL[r.feel] ? `<span class="rfeel" title="${FEEL[r.feel][1]}" aria-label="느낌: ${FEEL[r.feel][1]}">${FEEL[r.feel][0]}</span>` : ''}${isRun(r) || (r.name || sp) === sp ? '' : ` <small class="wpart">${esc(sp)}</small>`}${r.memo ? `<small class="rmemo2">${esc(r.memo)}</small>` : ''}</td>
              <td class="num">${r.dist ? f1(km(r.dist)) + 'km' : '—'}</td><td class="num hide-s">${dur(r.moving)}</td><td class="num">${!r.dist || !r.moving ? '—' : PACED.includes(r.sport) ? pace(paceOf(r.moving, r.dist)).replace('/km', '') : f1(km(r.dist) / (r.moving / 3600)) + 'km/h'}</td><td class="hide-s">${esc(r.place || '')}</td></tr>`; }).join('')}
          </tbody></table></div>${nAll > 8 ? `<button class="ghost rmorebtn" data-rall>${showAll ? '접기' : `전체 보기 (${nAll})`}</button>` : ''}<p class="rnote">줄을 누르면 수정할 수 있어요</p>` : '<p class="empty">기록이 없어요</p>'}</section>
      </div><div class="rcol">
        <section class="card rcard"><h3>장소별 · ${PNAME[period]}</h3>
          ${st.places.length ? st.places.map(x => `<div class="rplr" title="${esc(x.name)}: ${f1(x.km)}km · ${x.n}회 · ${Math.round(x.km / (st.tot.km || 1) * 100)}%"><span class="rpln">${esc(x.name)}</span><span class="rplt"><i style="width:${Math.max(2, x.km / maxPl * 100)}%"></i></span><b>${f1(x.km)}km</b></div>`).join('')
            + tbl(['장소', '거리', '횟수', '비율'], st.places.map(x => [x.name, f1(x.km) + 'km', x.n + '회', Math.round(x.km / (st.tot.km || 1) * 100) + '%'])) : '<p class="empty">이 기간에 러닝 기록이 없어요</p>'}</section>
        <section class="card rcard"><h3>요일별 · ${PNAME[period]}</h3>
          ${has ? '<div class="rchart short" data-chart="dow"></div>' + tbl(['요일', '거리', '횟수'], st.dow.map(d => [d.lab, f1(d.km) + 'km', d.n + '회'])) : '<p class="empty">이 기간에 러닝 기록이 없어요</p>'}</section>
        <section class="card rcard"><h3>최고 기록 · 전체</h3><div class="rbest">
          ${[['5K', '5K'], ['10K', '10K'], ['Half', '하프']].map(([k, n]) => `<div><small>${n}</small><b>${best[k] ? dur(best[k].t) : '—'}</b>${best[k] ? `<small>${esc(dlabel(best[k].date))}</small>` : ''}</div>`).join('')}
          <div><small>최장 거리</small><b>${long ? f1(km(long.dist)) + 'km' : '—'}</b>${long ? `<small>${esc(dlabel(long.date))}</small>` : ''}</div></div></section>
      </div></div><div class="rtip" role="status" hidden></div>`;
  }

  /* ---- 그래프 그리기: 실제 너비로 SVG를 만들고, 누르거나 가리키면 툴팁 ---- */
  const NS = 'http://www.w3.org/2000/svg';
  function niceMax(v) { if (v <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; }
  const tickTxt = v => (Math.round(v * 10) / 10).toLocaleString('en-US');
  function drawCharts() {
    if (!root || !cur) return;
    root.querySelectorAll('[data-chart]').forEach(el => {
      const w = el.clientWidth; if (!w) return;
      const kind = el.dataset.chart, narrow = w < 420;
      const H = kind === 'dow' ? 170 : narrow ? 190 : 230;
      el.innerHTML = { dist: distSvg, pace: paceSvg, dow: dowSvg }[kind](w, H, narrow);
      el.__hits = el.querySelectorAll('[data-i]');
    });
  }
  function axisY(w, H, M, max, fmt) {
    let s = ''; for (let i = 0; i <= 4; i++) { const v = max * i / 4, y = H - M.b - (H - M.t - M.b) * i / 4;
      s += `<line class="cg" x1="${M.l}" x2="${w - M.r}" y1="${y}" y2="${y}"/><text class="ct" x="${M.l - 6}" y="${y + 4}" text-anchor="end">${fmt(v)}</text>`; }
    return s;
  }
  function distSvg(w, H, narrow) {
    const bs = cur.bs, n = bs.length, M = { l: 34, r: 8, t: 14, b: 22 };
    const max = niceMax(Math.max(...bs.map(b => b.km), ...(compare ? bs.map(b => b.c.km) : []), 1));
    const band = (w - M.l - M.r) / n, bw = Math.max(3, Math.min(24, band - 2)), Y = v => H - M.b - (H - M.t - M.b) * v / max;
    const every = Math.ceil(n / Math.max(1, Math.floor((w - M.l) / (narrow ? 34 : 44))));
    let s = `<svg width="${w}" height="${H}" role="img" aria-label="거리 추이 그래프">` + axisY(w, H, M, max, tickTxt);
    let top = bs.reduce((a, b, i) => (b.km > bs[a].km ? i : a), 0);
    bs.forEach((b, i) => { const x = M.l + i * band + (band - bw) / 2; if (b.km > 0) s += `<path class="cb" d="${barPath(x, Y(b.km), bw, H - M.b - Y(b.km), 4)}"/>`;
      if (i % every === (n - 1) % every) s += `<text class="ct" x="${M.l + i * band + band / 2}" y="${H - 6}" text-anchor="middle">${b.lab}</text>`; });
    if (bs[top].km > 0) s += `<text class="cv" x="${M.l + top * band + band / 2}" y="${Y(bs[top].km) - 4}" text-anchor="middle">${f1(bs[top].km)}</text>`;
    // 비교선: 첫 기록 이전 구간은 그리지 않음 (0km로 오해하지 않게)
    if (compare) { const segs = [[]]; bs.forEach((b, i) => { if (b.cok) segs[segs.length - 1].push(`${M.l + i * band + band / 2},${Y(b.c.km)}`); else if (segs[segs.length - 1].length) segs.push([]); });
      for (const sg of segs) if (sg.length > 1) s += `<polyline class="cc" points="${sg.join(' ')}"/>`; else if (sg.length === 1) { const [x, y] = sg[0].split(','); s += `<line class="cc" x1="${+x - 6}" x2="${+x + 6}" y1="${y}" y2="${y}"/>`; } }
    s += `<line class="cx" x1="0" x2="0" y1="${M.t}" y2="${H - M.b}"/>`;
    bs.forEach((b, i) => { s += `<rect class="ch" data-i="${i}" x="${M.l + i * band}" y="${M.t}" width="${band}" height="${H - M.t - M.b}"/>`; });
    return s + '</svg>';
  }
  function paceSvg(w, H, narrow) {
    const pts = cur.pts, M = { l: 40, r: 10, t: 12, b: 22 };
    const ps = pts.flatMap(x => [x.p, x.avg]), lo = Math.floor((Math.min(...ps) - 10) / 15) * 15, hi = Math.ceil((Math.max(...ps) + 10) / 15) * 15;
    const d0 = cur.start, span = Math.max(1, dayN(d0, P.ymd(new Date())));
    const X = d => M.l + (w - M.l - M.r) * dayN(d0, d) / span, Y = p => M.t + (H - M.t - M.b) * (p - lo) / (hi - lo); // 빠를수록(작을수록) 위
    let s = `<svg width="${w}" height="${H}" role="img" aria-label="페이스 추이 그래프">`;
    for (let i = 0; i <= 4; i++) { const p = lo + (hi - lo) * i / 4, y = Y(p); s += `<line class="cg" x1="${M.l}" x2="${w - M.r}" y1="${y}" y2="${y}"/><text class="ct" x="${M.l - 6}" y="${y + 4}" text-anchor="end">${pace(p).replace('/km', '')}</text>`; }
    const nl = narrow ? 3 : 5; for (let i = 0; i <= nl; i++) { const d = addDays(d0, Math.round(span * i / nl)); s += `<text class="ct" x="${X(d)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === nl ? 'end' : 'middle'}">${+d.slice(5, 7)}/${+d.slice(8)}</text>`; }
    if (pts.length > 1) s += `<polyline class="ca" points="${pts.map(x => `${X(x.date)},${Y(x.avg)}`).join(' ')}"/>`;
    pts.forEach((x, i) => { s += `<circle class="cd" cx="${X(x.date)}" cy="${Y(x.p)}" r="4.5"/><circle class="ch" data-i="${i}" cx="${X(x.date)}" cy="${Y(x.p)}" r="14"/>`; });
    return s + '</svg>';
  }
  function dowSvg(w, H) {
    const d = cur.dow, M = { l: 30, r: 6, t: 16, b: 22 }, max = niceMax(Math.max(...d.map(x => x.km), 1));
    const band = (w - M.l - M.r) / 7, bw = Math.min(24, band - 2), Y = v => H - M.b - (H - M.t - M.b) * v / max;
    const top = d.reduce((a, x, i) => (x.km > d[a].km ? i : a), 0);
    let s = `<svg width="${w}" height="${H}" role="img" aria-label="요일별 거리 그래프">` + axisY(w, H, M, max, tickTxt);
    d.forEach((x, i) => { const bx = M.l + i * band + (band - bw) / 2; if (x.km > 0) s += `<path class="cb" d="${barPath(bx, Y(x.km), bw, H - M.b - Y(x.km), 4)}"/>`;
      s += `<text class="ct" x="${M.l + i * band + band / 2}" y="${H - 6}" text-anchor="middle">${x.lab}</text><rect class="ch" data-i="${i}" x="${M.l + i * band}" y="${M.t}" width="${band}" height="${H - M.t - M.b}"/>`; });
    if (d[top].km > 0) s += `<text class="cv" x="${M.l + top * band + band / 2}" y="${Y(d[top].km) - 4}" text-anchor="middle">${f1(d[top].km)}</text>`;
    return s + '</svg>';
  }
  // 툴팁: 값이 먼저, 이름은 뒤 (textContent로만 넣음)
  function tipRows(kind, i) {
    if (kind === 'dist') { const b = cur.bs[i]; return [b.full, [f1(b.km) + 'km', `${b.n}회`, 'lb'], ...(compare ? [[b.cok ? f1(b.c.km) + 'km' : '기록 없음', period === 1 ? '그 전 30일' : '1년 전', 'lc']] : [])]; }
    if (kind === 'pace') { const x = cur.pts[i]; return [dlabel(x.date) + (x.name ? ' · ' + x.name : '') + (FEEL[x.feel] ? ' ' + FEEL[x.feel][0] : ''), [pace(x.p), f1(x.km) + 'km', 'ld'], [pace(x.avg), '최근 5회 평균', 'la']]; }
    const d = cur.dow[i]; return [d.lab + '요일', [f1(d.km) + 'km', `${d.n}회`, 'lb']];
  }
  function showTip(el, hit, ev) {
    const tip = root.querySelector('.rtip'); if (!tip) return;
    const kind = el.dataset.chart, i = +hit.dataset.i, [title, ...rows] = tipRows(kind, i);
    tip.textContent = '';
    const t = document.createElement('div'); t.className = 'rtt'; t.textContent = title; tip.append(t);
    for (const [v, lab, key] of rows) { const r = document.createElement('div'); r.className = 'rtr'; const k = document.createElement('i'); k.className = key; const b = document.createElement('b'); b.textContent = v; const sm = document.createElement('span'); sm.textContent = lab; r.append(k, b, sm); tip.append(r); }
    tip.hidden = false;
    const rb = root.getBoundingClientRect(), hb = hit.getBoundingClientRect(), tw = tip.offsetWidth;
    let x = hb.left + hb.width / 2 - rb.left - tw / 2; x = Math.max(4, Math.min(x, rb.width - tw - 4));
    tip.style.left = x + 'px'; tip.style.top = (hb.top - rb.top - tip.offsetHeight - 8 + (kind === 'pace' ? 0 : 0)) + 'px';
    const cx = el.querySelector('.cx'); if (cx && kind === 'dist') { const mx = +hit.getAttribute('x') + +hit.getAttribute('width') / 2; cx.setAttribute('x1', mx); cx.setAttribute('x2', mx); cx.classList.add('show'); }
    el.querySelectorAll('.on').forEach(n => n.classList.remove('on')); hit.classList.add('on');
  }
  function hideTip() { const tip = root?.querySelector('.rtip'); if (tip) tip.hidden = true; root?.querySelectorAll('.cx').forEach(c => c.classList.remove('show')); }

  function placeInd(anim) {
    const seg = root.querySelector('.rseg'), ind = seg?.querySelector('.rind'), on = seg?.querySelector('[aria-pressed=true]');
    if (!on) return;
    const to = { x: on.offsetLeft, w: on.offsetWidth };
    ind.classList.remove('anim');
    if (anim && indPrev) { ind.style.transform = `translateX(${indPrev.x}px)`; ind.style.width = indPrev.w + 'px'; void ind.offsetWidth; ind.classList.add('anim'); }
    ind.style.transform = `translateX(${to.x}px)`; ind.style.width = to.w + 'px';
    indPrev = to;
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
    if (!runs.length) h += '<p class="empty">아직 기록이 없어요. 오른쪽 위 "+ 기록 추가"로 첫 기록을 넣어 보세요.</p>';
    h += dashboard(runs, g, today);
    const animInd = root.__per != null && root.__per !== period;
    root.innerHTML = h;
    placeInd(animInd); root.__per = period;
    drawCharts();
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
      const pr = t.closest('[data-rper]'); if (pr) { period = +pr.dataset.rper; P.render(); return; }
      if (t.closest('[data-rcmp]')) { compare = !compare; P.render(); return; }
      if (t.closest('[data-rall]')) { showAll = !showAll; P.render(); return; }
      if (t.closest('[data-radd]')) { openForm(null); return; }
      const u = t.closest('[data-rurl]'); if (u) { window.open(u.dataset.rurl, '_blank', 'noopener'); return; }
      const ed = t.closest('[data-redit]'); if (ed) { openForm((P.S.runlog || []).find(x => x.id === ed.dataset.redit)); return; }
      if (!t.closest('[data-chart]')) hideTip();
    });
    root.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr[tabindex]')) ev.target.click(); });
    const onPoint = ev => { const el = ev.target.closest?.('[data-chart]'); if (!el) return; const hit = ev.target.closest('[data-i]'); if (hit) showTip(el, hit, ev); };
    root.addEventListener('pointermove', onPoint);
    root.addEventListener('pointerdown', onPoint);
    root.addEventListener('pointerleave', ev => { if (ev.target === root) hideTip(); });
    root.addEventListener('pointerout', ev => { const el = ev.target.closest?.('[data-chart]'); if (el && ev.pointerType === 'mouse' && !el.contains(ev.relatedTarget)) hideTip(); });
    // 숨겨져 있다가 보이거나 화면 크기가 바뀌면 그래프를 다시 그림
    let lastW = 0;
    ro = new ResizeObserver(() => { const w = root.clientWidth; if (w && w !== lastW) { lastW = w; drawCharts(); placeInd(false); } });
    ro.observe(root);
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
  // 시간: 숫자만 받아 오른쪽부터 초·분·시 (2640 → 26:40, 10210 → 1:02:10). 초·분이 60 이상이면 -1
  const durDigits = v => String(v || '').replace(/\D/g, '').replace(/^0+(?=\d{3})/, '').slice(0, 6);
  function fmtDur(v) { const d = durDigits(v); if (d.length <= 2) return d; if (d.length <= 4) return d.slice(0, -2) + ':' + d.slice(-2); return d.slice(0, -4) + ':' + d.slice(-4, -2) + ':' + d.slice(-2); }
  function formSecs(f) {
    const d = durDigits(f.elements.dur.value); if (!d) return 0;
    const sec = +d.slice(-2), min = d.length > 2 ? +d.slice(-4, -2) : 0, hr = d.length > 4 ? +d.slice(0, -4) : 0;
    if (sec > 59 || (hr && min > 59)) return -1;
    return hr * 3600 + min * 60 + sec;
  }
  const secToDigits = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return h ? `${h}${two(m)}${two(x)}` : `${m}${two(x)}`; };
  // 날짜·시작 버튼 표시 맞추기
  // 러닝만 거리 필수, 축구·산책·Gym은 선택
  function syncKm() {
    const E = $('run-form').elements, need = RUN.includes(E.sport.value);
    E.km.required = need; $('rf-kml').innerHTML = need ? '거리 (km)' : '거리 (km) <small class="opt">(선택)</small>';
  }
  function syncChips() {
    const f = $('run-form'), E = f.elements;
    $('rf-feel').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rff === E.feel.value)));
    const today = P.ymd(new Date()), dv = E.date.value;
    const off = [0, 1, 2].find(n => addDays(today, -n) === dv);
    $('rf-dates').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rfd === 'pick' ? off == null && !!dv : +b.dataset.rfd === off)));
    $('rf-datel').textContent = dv ? dlabel(dv) : '';
    E.date.hidden = !(off == null && dv) && !E.date.__open;
    const sv = E.start.value, preset = ['07:00', '12:00', '18:00'].includes(sv) && !E.start.__open;
    $('rf-starts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rfs === 'pick' ? !!sv && !preset || !!E.start.__open : preset && b.dataset.rfs === sv)));
    E.start.hidden = !(E.start.__open || (sv && !preset));
  }
  function showPace() {
    const f = $('run-form'), kmv = parseKm(f.elements.km.value), sec = formSecs(f), sp = f.elements.sport.value;
    if (sec < 0) { $('rf-pace').textContent = '분·초는 59까지 넣을 수 있어요'; return; }
    syncKm();
    $('rf-pace').textContent = kmv && sec ? (PACED.includes(sp) ? `페이스 ${pace(sec / kmv)}` : `평균 ${f1(kmv / (sec / 3600))}km/h`) : '';
  }
  function openForm(x) {
    const f = $('run-form'); if (!f) return;
    f.reset(); editId = x?.id || ''; $('rf-err').textContent = '';
    $('rf-title').textContent = x ? '기록 수정' : '기록 추가';
    $('rf-del').hidden = !x;
    const E = f.elements;
    E.owner.value = x?.owner || x?.by || who || 'justin';
    E.date.value = x?.date || P.ymd(new Date()); E.date.__open = false; E.start.__open = false;
    E.start.value = x?.start || ''; const spv = x?.sport || 'Run';
    E.sport.querySelectorAll('option[data-old]').forEach(o => o.remove());
    // 예전 종류(트레드밀 등)로 저장된 기록을 고칠 때는 그 종류를 잠깐 목록에 넣어 둠
    if (![...E.sport.options].some(o => o.value === spv)) { const o = new Option(SPORT[spv] || spv, spv); o.dataset.old = '1'; E.sport.add(o); }
    E.sport.value = spv;
    E.km.value = x?.dist ? String(Math.round(x.dist / 10) / 100) : '';
    E.dur.value = x?.moving ? fmtDur(secToDigits(x.moving)) : '';
    E.feel.value = FEEL[x?.feel] ? String(x.feel) : '';
    E.name.value = x?.name || ''; E.place.value = x?.place || ''; E.hr.value = x?.hr || ''; E.elev.value = x?.elev ?? ''; E.url.value = x?.url || ''; E.memo.value = x?.memo || '';
    const all = [...(P.S.runlog || []), ...(P.S.runs || [])].map(r => r.place).filter(Boolean);
    $('rf-places').innerHTML = [...new Set(all)].slice(0, 30).map(p => `<option value="${esc(p)}">`).join('');
    syncChips(); showPace();
    $('run-dlg').showModal();
    if (!x) E.km.focus();
  }
  let formBound = false;
  function bindForm() {
    const f = $('run-form'); if (!f || formBound) return; formBound = true;
    f.addEventListener('input', ev => {
      if (ev.target.name === 'dur') { const el = ev.target, v = fmtDur(el.value); if (el.value !== v) el.value = v; }
      if (ev.target.name === 'date' || ev.target.name === 'start') syncChips();
      showPace();
    });
    f.addEventListener('click', ev => {
      const E = f.elements, d = ev.target.closest('[data-rfd]'), st = ev.target.closest('[data-rfs]'), fe = ev.target.closest('[data-rff]');
      if (fe) { E.feel.value = E.feel.value === fe.dataset.rff ? '' : fe.dataset.rff; syncChips(); }
      if (d) {
        if (d.dataset.rfd === 'pick') { E.date.__open = true; syncChips(); E.date.hidden = false; E.date.focus(); E.date.showPicker?.(); }
        else { E.date.__open = false; E.date.value = addDays(P.ymd(new Date()), -d.dataset.rfd); syncChips(); }
      }
      if (st) {
        if (st.dataset.rfs === 'pick') { E.start.__open = true; if (['07:00', '12:00', '18:00'].includes(E.start.value)) E.start.value = ''; syncChips(); E.start.focus(); E.start.showPicker?.(); }
        else { const same = E.start.value === st.dataset.rfs && !E.start.__open; E.start.__open = false; E.start.value = same ? '' : st.dataset.rfs; syncChips(); }
      }
    });
    $('rf-cancel').onclick = () => $('run-dlg').close();
    $('rf-del').onclick = () => {
      if (!editId || !confirm('이 기록을 지울까요?')) return;
      P.remove('runlog', editId); $('run-dlg').close(); P.render();
    };
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const E = f.elements, kmv = parseKm(E.km.value), sec = formSecs(f), err = $('rf-err');
      if (!E.date.value) { err.textContent = '날짜를 골라 주세요.'; return; }
      if (!kmv && RUN.includes(E.sport.value)) { err.textContent = '거리를 km로 넣어 주세요. 예: 5.02'; E.km.focus(); return; }
      if (!sec) { err.textContent = '운동한 시간을 넣어 주세요. 예: 2640 → 26:40'; E.dur.focus(); return; }
      if (sec < 0) { err.textContent = '분·초는 59까지 넣을 수 있어요. 예: 1:05:30'; E.dur.focus(); return; }
      const url = E.url.value.trim();
      if (url && !okUrl(url)) { err.textContent = 'Strava 링크는 https:// 로 시작하는 주소만 넣을 수 있어요.'; E.url.focus(); return; }
      const old = (P.S.runlog || []).find(x => x.id === editId);
      const num = v => { const n = parseInt(v, 10); return n > 0 ? n : null; };
      const sp = E.sport.value;
      const doc = { id: editId || 'm-' + P.uid(), owner: E.owner.value === 'heeju' ? 'heeju' : 'justin', name: E.name.value.trim() || (SPORT[sp] || '운동'), sport: sp, date: E.date.value, start: E.start.value || '',
        dist: Math.round((kmv || 0) * 1000), moving: sec, elapsed: sec, elev: E.elev.value === '' ? null : Math.max(0, parseInt(E.elev.value, 10) || 0),
        hr: num(E.hr.value), maxhr: old?.maxhr ?? null, cad: old?.cad ?? null, place: E.place.value.trim(), best: {}, url, memo: E.memo.value.trim(), feel: FEEL[E.feel.value] ? +E.feel.value : null,
        by: old?.by || P.me() || '', at: old?.at || Date.now() };
      P.save('runlog', doc);
      who = doc.owner; $('run-dlg').close(); P.render();
    });
  }

  return { cols, render, goalStats, openForm };
})();
