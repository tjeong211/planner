/* 결혼 탭: 준비 항목 · 체크리스트 · 후보 비교 · 예산 · 하객 · 자료
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Wedding = (() => {
  const cols = ['witems', 'wtasks', 'wbudget', 'wvendors', 'wguests', 'wnotes'];
  const SUBS = [['items', '준비 항목'], ['check', '체크리스트'], ['vendors', '후보 비교'], ['budget', '예산'], ['guests', '하객'], ['notes', '자료']];
  const PARTS = [['ceremony', '결혼식', '본식에 필요한 것'], ['reception', '피로연', '파티 · 식사 · 진행'], ['shoot', '스냅 · 웨딩촬영', '사진 · 비디오']];
  const IST = { todo: '미정', look: '알아보는 중', done: '결정' };
  const SEED_ITEMS = {};
  const SEED_VENDORS = [];
  function seed() {
    P.saveSettings({ wSeed: 1 });
    const has = new Set([...P.S.witems, ...P.S.wvendors].map(x => x.id));
    Object.entries(SEED_ITEMS).forEach(([part, l]) => l.forEach(([text, q = '', note = ''], i) => {
      const id = `hj-${part}-${i}`; if (!has.has(id)) P.save('witems', { id, part, text, q, note, status: 'todo', owner: 'both', order: i, by: 'heeju', at: Date.now() });
    }));
    SEED_VENDORS.forEach(([field, name, price, note, link], i) => {
      const id = 'hj-v' + i; if (!has.has(id)) P.save('wvendors', { id, field, name, price: String(price), note, link, rating: '', by: 'heeju', at: Date.now() });
    });
  }
  const PERIODS = ['12개월 전', '9개월 전', '6개월 전', '3개월 전', '1개월 전', '1주 전', '당일 · 이후'];
  const FIELDS = ['장소', '사진·영상', '드레스', '베일', '드레스·정장', '꽃·데코', '음식·케이크', '헤어·메이크업', '반지', '청첩장', '음악', '기타'];
  const STATUS = { wait: '미정', yes: '참석', no: '불참' };
  // 스몰웨딩 예시 체크리스트 (지역/절차가 정해지면 고칠 예정)
  const TEMPLATE = {
    '12개월 전': ['전체 예산 정하기', '하객 규모 정하기', '결혼식 날짜 후보 정하기', '지역과 분위기(실내·야외 등) 정하기'],
    '9개월 전': ['장소 후보 찾기', '장소 답사하기', '장소 예약하기', '사진·영상 작가 알아보기', '주례/진행자 정하기'],
    '6개월 전': ['드레스·정장 알아보기', '꽃·데코 알아보기', '음식·케이크 알아보기', '청첩장 디자인 정하기', '신혼여행 알아보기'],
    '3개월 전': ['청첩장 보내기', '반지 고르기', '헤어·메이크업 예약', '식순과 음악 정하기'],
    '1개월 전': ['혼인 신고/허가 서류 알아보기', '하객 참석 최종 확인', '드레스·정장 피팅', '당일 진행표 만들기'],
    '1주 전': ['업체별 최종 확인 연락', '당일 준비물 챙기기'],
    '당일 · 이후': ['감사 인사 보내기', '사진 받기']
  };
  let sub = 'items', P, root, bound = false;

  // 시점 그룹별 기본 마감일 (결혼식 날짜 기준)
  const OFF = { '12개월 전': [-12, 0], '9개월 전': [-9, 0], '6개월 전': [-6, 0], '3개월 전': [-3, 0], '1개월 전': [-1, 0], '1주 전': [0, -7], '당일 · 이후': [0, 0] };
  function autoDue(period, wd) {
    const o = OFF[period]; if (!wd || !o) return '';
    const d = P.parse(wd), day = d.getDate(), x = new Date(d.getFullYear(), d.getMonth() + o[0], 1);
    x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()) + o[1]);
    return P.ymd(x);
  }
  // 예전 항목은 dueManual이 없음: 마감일이 있으면 직접 넣은 것으로 봄
  const manual = x => x.dueManual ?? !!x.due;
  function recalc(wd) {
    P.S.wtasks.forEach(x => { if (manual(x)) return; const d = autoDue(x.period, wd);
      if ((x.due || '') !== d || x.dueManual !== false) P.save('wtasks', { ...x, due: d, dueManual: false }); });
  }

  const money = n => (Number(n) || 0).toLocaleString('ko-KR');
  const safeLink = u => /^https:\/\//i.test(u || '') ? u : '';
  const ownerSel = (name, v) => `<select name="${name}" aria-label="담당">${Object.entries(P.NAMES).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;

  function head() {
    const t = P.S.wtasks, done = t.filter(x => x.done).length, pct = t.length ? Math.round(done / t.length * 100) : 0;
    const wd = P.SET.weddingDate;
    let dd = '날짜 미정';
    if (wd) { const diff = Math.round((P.parse(wd) - P.parse(P.ymd(new Date()))) / 864e5); dd = diff > 0 ? 'D-' + diff : diff === 0 ? 'D-day' : 'D+' + (-diff); }
    return `<div class="head"><div><h2>결혼 준비</h2><p>스몰웨딩, 하나부터 열까지 같이 찾아보고 정하기</p></div>
      <label class="wdate">결혼식 날짜<input type="date" id="w-date" value="${P.esc(wd || '')}"></label></div>
      <div class="wsum">
        <div><b>${dd}</b><small>${wd ? P.esc(P.label(wd)) : '날짜를 정하면 D-day가 떠요'}</small></div>
        <div class="grow"><b>${pct}%</b><small>체크리스트 ${done} / ${t.length} 완료</small><span class="bar"><i style="width:${pct}%"></i></span></div>
      </div>
      <div class="filters wsub" role="tablist">${SUBS.map(([k, n]) => `<button role="tab" data-wsub="${k}" aria-pressed="${sub === k}">${n}</button>`).join('')}</div>`;
  }

  function items() {
    const l = P.S.witems, ord = (a, b) => (a.order ?? 99) - (b.order ?? 99) || (a.at || 0) - (b.at || 0);
    const c = k => l.filter(x => (x.status || 'todo') === k).length, qs = l.filter(x => x.q && x.status !== 'done');
    return `<div class="wnums"><div><small>전체 항목</small><b>${l.length}개</b></div><div><small>결정</small><b>${c('done')}개</b></div>
      <div><small>알아보는 중</small><b>${c('look')}개</b></div><div><small>미정</small><b>${c('todo')}개</b></div></div>`
      + (qs.length ? `<div class="card wq"><h3>같이 정해야 할 것 <small class="empty">${qs.length}</small></h3>
        ${qs.map(x => `<div class="row"><span class="wpart">${P.esc((PARTS.find(p => p[0] === x.part) || [, ''])[1])}</span><span class="grow"><b>${P.esc(x.text)}</b> · ${P.esc(x.q)}</span></div>`).join('')}</div>` : '')
      + `<div class="wparts">${PARTS.map(([k, n, d]) => { const g = l.filter(x => x.part === k).sort(ord), dn = g.filter(x => x.status === 'done').length;
        return `<div class="card wgroup"><h3>${n} <small class="empty">${d} · ${dn}/${g.length} 결정</small></h3>
        ${g.map(x => `<div class="witem st-${P.esc(x.status || 'todo')}"><div class="wline">
            <select class="wst" data-wist="${P.esc(x.id)}" aria-label="상태">${Object.entries(IST).map(([v, t]) => `<option value="${v}" ${(x.status || 'todo') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <span class="grow wtx">${P.esc(x.text)}</span>
            <button class="x" data-wdel="witems:${P.esc(x.id)}" aria-label="삭제">×</button></div>
          ${x.q ? `<p class="wqq">? ${P.esc(x.q)}</p>` : ''}
          <input class="wmemo" data-wimemo="${P.esc(x.id)}" value="${P.esc(x.note || '')}" placeholder="메모 · 결정한 내용" aria-label="${P.esc(x.text)} 메모"></div>`).join('') || '<p class="empty">아직 항목이 없어요</p>'}
        <form class="add" data-wform="witems"><input type="hidden" name="part" value="${k}"><input type="text" name="text" placeholder="${n} 항목 추가" aria-label="${n} 항목" required>
          <input type="text" name="q" placeholder="고민 중인 질문 (선택)" aria-label="질문"><button class="btn">추가</button></form></div>`; }).join('')}</div>`;
  }

  function check() {
    const t = P.S.wtasks;
    if (!t.length) return `<div class="card"><p class="empty">아직 체크리스트가 비어 있어요. 스몰웨딩 준비에 흔히 필요한 단계를 예시로 불러올 수 있어요.</p>
      <button class="btn" data-wtemplate>예시 체크리스트 불러오기</button>${addTask()}</div>`;
    const groups = PERIODS.map(p => [p, t.filter(x => (x.period || '기타') === p)]).concat([['기타', t.filter(x => !PERIODS.includes(x.period))]]).filter(([, l]) => l.length);
    return groups.map(([p, l]) => `<div class="card wgroup"><h3>${P.esc(p)} <small class="empty">${l.filter(x => x.done).length}/${l.length}</small></h3>
      ${l.map(x => `<div class="row${x.done ? ' done' : ''}"><input type="checkbox" data-wtoggle="${P.esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="완료">
        <span class="grow">${P.esc(x.text)}</span>
        <span class="wdue${x.due && !x.done && x.due < P.ymd(new Date()) ? ' late' : ''}">${x.due && !manual(x) ? '<small>자동</small>' : ''}<input type="date" data-wdue="${P.esc(x.id)}" value="${P.esc(x.due || '')}" aria-label="${P.esc(x.text)} 마감일"></span>
        <span class="tag ${P.esc(x.owner)}">${P.NAMES[x.owner] || ''}</span>
        <button class="x" data-wdel="wtasks:${P.esc(x.id)}" aria-label="삭제">×</button></div>`).join('')}</div>`).join('')
      + `<div class="card">${addTask()}<p class="empty">${P.SET.weddingDate ? '마감일은 결혼식 날짜 기준으로 자동으로 정해져요("자동"). 직접 고친 날짜는 결혼식 날짜를 바꿔도 그대로예요. 지우면 다시 자동으로 돌아가요.' : '결혼식 날짜를 정하면 시점별 마감일이 자동으로 채워져요.'} 마감일이 있는 항목은 캘린더와 오늘 탭에 💍로 보여요.</p></div>`;
  }
  const addTask = () => `<form class="add" data-wform="wtasks">
    <input type="text" name="text" placeholder="할 일 추가" aria-label="할 일" required>
    <select name="period" aria-label="시기">${PERIODS.map(p => `<option>${p}</option>`).join('')}</select>
    ${ownerSel('owner', 'both')}<input type="date" name="due" aria-label="마감일"><button class="btn">추가</button></form>`;

  function budget() {
    const l = P.S.wbudget, est = l.reduce((s, x) => s + (+x.est || 0), 0), act = l.reduce((s, x) => s + (+x.actual || 0), 0);
    return `<div class="wnums"><div><small>예상 합계</small><b>$${money(est)}</b></div><div><small>실제 합계</small><b>$${money(act)}</b></div>
      <div><small>차이</small><b class="${act > est ? 'over' : ''}">${act > est ? '+' : ''}$${money(act - est)}</b></div></div>
      <div class="card"><table class="wtable stack"><thead><tr><th>항목</th><th>예상</th><th>실제</th><th>지급일 (선택)</th><th></th></tr></thead><tbody>
      ${l.map(x => `<tr><td data-l="항목">${P.esc(x.item)}</td><td data-l="예상">$${money(x.est)}</td><td data-l="실제">$${money(x.actual)}</td>
        <td data-l="지급일"><div class="pays">${[['dep', '계약금'], ['bal', '잔금']].map(([k, n]) => `<span class="pay"><small>${n}</small>
          <input type="date" data-wpay="${P.esc(x.id)}:${k}Date" value="${P.esc(x[k + 'Date'] || '')}" aria-label="${P.esc(x.item)} ${n} 날짜">
          <input type="number" min="0" placeholder="$" data-wpay="${P.esc(x.id)}:${k}Amt" value="${P.esc(x[k + 'Amt'] || '')}" aria-label="${P.esc(x.item)} ${n} 금액"></span>`).join('')}</div></td>
        <td><button class="x" data-wdel="wbudget:${P.esc(x.id)}" aria-label="삭제">×</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">항목을 추가해 보세요 (예: 장소, 사진, 음식)</td></tr>'}
      </tbody></table>
      <form class="add" data-wform="wbudget"><input type="text" name="item" placeholder="항목" aria-label="항목" required>
      <input type="number" name="est" placeholder="예상 금액" aria-label="예상 금액" min="0"><input type="number" name="actual" placeholder="실제 금액" aria-label="실제 금액" min="0"><button class="btn">추가</button></form>
      <p class="empty">계약금·잔금 날짜를 넣으면 캘린더와 오늘 탭에 💸로 보여요. 통화는 달러($)예요.</p></div>`;
  }

  function vendors() {
    const l = P.S.wvendors;
    const groups = FIELDS.map(f => [f, l.filter(x => x.field === f)]).filter(([, g]) => g.length);
    return `<div class="card" style="margin-bottom:14px"><h3>후보 추가</h3><form class="add" data-wform="wvendors">
      <select name="field" aria-label="분야">${FIELDS.map(f => `<option>${f}</option>`).join('')}</select>
      <input type="text" name="name" placeholder="업체·장소 이름" aria-label="이름" required>
      <input type="number" name="price" placeholder="가격" aria-label="가격" min="0">
      <select name="rating" aria-label="별점"><option value="">별점</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select>
      <input type="url" name="link" placeholder="링크 https://" aria-label="링크">
      <input type="text" name="note" placeholder="장점·단점 메모" aria-label="메모"><button class="btn">추가</button></form></div>`
      + (groups.map(([f, g]) => `<h3 class="wfield">${P.esc(f)} <small class="empty">후보 ${g.length}곳</small></h3><div class="wcards">
        ${g.map(x => `<div class="wcard${x.chosen ? ' chosen' : ''}"><div class="wtop"><b>${P.esc(x.name)}</b>${x.chosen ? '<span class="tag both">선택</span>' : ''}</div>
          <div>${x.price ? '$' + money(x.price) : '가격 미정'} · <span class="stars">${'★'.repeat(+x.rating || 0)}<span>${'★'.repeat(5 - (+x.rating || 0))}</span></span></div>
          ${x.note ? `<p>${P.esc(x.note)}</p>` : ''}${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크 열기</a>` : ''}
          <div class="acts"><button class="ghost" data-wchosen="${P.esc(x.id)}">${x.chosen ? '선택 취소' : '이걸로 선택'}</button><button class="x" data-wdel="wvendors:${P.esc(x.id)}" aria-label="삭제">×</button></div></div>`).join('')}</div>`).join('')
        || '<p class="empty">장소, 사진 작가 등 알아본 곳을 추가하면 분야별로 나란히 비교할 수 있어요.</p>');
  }

  function guests() {
    const l = P.S.wguests, c = k => l.filter(x => x.status === k).length;
    return `<div class="wnums"><div><small>전체</small><b>${l.length}명</b></div><div><small>참석</small><b>${c('yes')}명</b></div><div><small>미정</small><b>${c('wait')}명</b></div>
      <div><small>Justin 쪽 / Heeju 쪽</small><b>${l.filter(x => x.side === 'justin').length} / ${l.filter(x => x.side === 'heeju').length}</b></div></div>
      <div class="card">${l.map(x => `<div class="row"><span class="grow">${P.esc(x.name)}</span><span class="tag ${P.esc(x.side)}">${P.NAMES[x.side] || ''}</span>
        <select data-wstatus="${P.esc(x.id)}" aria-label="참석 여부">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button class="x" data-wdel="wguests:${P.esc(x.id)}" aria-label="삭제">×</button></div>`).join('') || '<p class="empty">하객을 추가해 보세요</p>'}
      <form class="add" data-wform="wguests"><input type="text" name="name" placeholder="이름" aria-label="이름" required>
      <select name="side" aria-label="어느 쪽"><option value="justin">Justin 쪽</option><option value="heeju">Heeju 쪽</option><option value="both">둘 다</option></select>
      <input type="hidden" name="status" value="wait"><button class="btn">추가</button></form></div>`;
  }

  function notes() {
    const l = [...P.S.wnotes].sort((a, b) => (b.at || 0) - (a.at || 0));
    return `<div class="card" style="margin-bottom:14px"><h3>자료 추가</h3><form class="add" data-wform="wnotes">
      <input type="text" name="title" placeholder="제목 (예: 야외 스몰웨딩 후기)" aria-label="제목" required>
      <input type="url" name="link" placeholder="링크 https://" aria-label="링크"><input type="text" name="note" placeholder="메모" aria-label="메모"><button class="btn">추가</button></form></div>
      <div class="wcards">${l.map(x => `<div class="wcard"><b>${P.esc(x.title)}</b>${x.note ? `<p>${P.esc(x.note)}</p>` : ''}
        ${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크 열기</a>` : ''}
        <div class="acts"><small class="empty">${P.NAMES[x.by] || ''}</small><button class="x" data-wdel="wnotes:${P.esc(x.id)}" aria-label="삭제">×</button></div></div>`).join('') || '<p class="empty">찾아본 글, 영상, 아이디어 링크를 모아 두세요.</p>'}</div>`;
  }

  function render(p) {
    P = p; root = document.getElementById('w-root'); if (!root) return;
    if (P.ready?.() && !P.SET.wSeed) seed();
    root.innerHTML = head() + ({ items, check, budget, vendors, guests, notes }[sub])();
    if (!bound) bind();
  }

  function bind() {
    bound = true;
    root.addEventListener('click', ev => {
      const t = ev.target, b = k => t.closest('[' + k + ']');
      if (b('data-wsub')) { sub = b('data-wsub').dataset.wsub; return render(P); }
      if (b('data-wtemplate')) {
        Object.entries(TEMPLATE).forEach(([period, items]) => items.forEach(text => P.save('wtasks', { id: P.uid(), text, period, owner: 'both', due: autoDue(period, P.SET.weddingDate), dueManual: false, done: false })));
        return;
      }
      if (b('data-wdel')) { const [col, id] = b('data-wdel').dataset.wdel.split(':'); return P.remove(col, id); }
      if (b('data-wchosen')) { const x = P.S.wvendors.find(y => y.id === b('data-wchosen').dataset.wchosen); if (x) P.save('wvendors', { ...x, chosen: !x.chosen }); }
    });
    root.addEventListener('change', ev => {
      const t = ev.target;
      if (t.id === 'w-date') { P.saveSettings({ weddingDate: t.value }); return recalc(t.value); }
      if (t.dataset.wdue) { const x = P.S.wtasks.find(y => y.id === t.dataset.wdue); if (!x) return;
        return P.save('wtasks', t.value ? { ...x, due: t.value, dueManual: true } : { ...x, due: autoDue(x.period, P.SET.weddingDate), dueManual: false }); }
      if (t.dataset.wpay) { const [id, k] = t.dataset.wpay.split(':'), x = P.S.wbudget.find(y => y.id === id); if (x) P.save('wbudget', { ...x, [k]: t.value.trim() }); return; }
      if (t.dataset.wtoggle) { const x = P.S.wtasks.find(y => y.id === t.dataset.wtoggle); if (x) P.save('wtasks', { ...x, done: t.checked, doneAt: t.checked ? Date.now() : null }); }
      if (t.dataset.wist) { const x = P.S.witems.find(y => y.id === t.dataset.wist); if (x) P.save('witems', { ...x, status: t.value }); }
      if (t.dataset.wimemo) { const x = P.S.witems.find(y => y.id === t.dataset.wimemo); if (x) P.save('witems', { ...x, note: t.value.trim() }); }
      if (t.dataset.wstatus) { const x = P.S.wguests.find(y => y.id === t.dataset.wstatus); if (x) P.save('wguests', { ...x, status: t.value }); }
    });
    root.addEventListener('submit', ev => {
      const f = ev.target.closest('[data-wform]'); if (!f) return;
      ev.preventDefault();
      const item = { id: P.uid(), by: P.me(), at: Date.now() };
      new FormData(f).forEach((v, k) => item[k] = String(v).trim());
      if (f.dataset.wform === 'wtasks') { item.done = false; item.dueManual = !!item.due; if (!item.due) item.due = autoDue(item.period, P.SET.weddingDate); }
      if (f.dataset.wform === 'witems') { item.status = 'todo'; item.owner = 'both'; }
      P.save(f.dataset.wform, item);
    });
  }

  const go = k => { if (SUBS.some(s => s[0] === k)) sub = k; };
  return { cols, render, go };
})();
