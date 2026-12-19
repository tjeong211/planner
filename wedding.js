/* 결혼 탭: 준비 항목 · 체크리스트 · 후보 비교 · 예산 · 하객 · 자료
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Wedding = (() => {
  const cols = ['wdecisions', 'witems', 'wtasks', 'wbudget', 'wvendors', 'wguests', 'wnotes'];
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
  let sub = 'items', P, root, bound = false, decOpen = '', decF = 'all', showHidden = false;

  /* ---- 결정 항목 (모든 웨딩 정보를 묶는 기준) ----
     wdecisions/{id}: { name, status, owner, due, memo, order, hidden }
     체크리스트·예산·후보·자료·준비 항목은 선택 필드 dec(결정 항목 id)로 연결. 비어 있으면 미분류 */
  const DST = { todo: '미정', look: '알아보는 중', compare: '비교 중', done: '확정' };
  const DEC_DEF = [['date', '날짜'], ['venue', '장소'], ['photo', '사진/영상'], ['food', '식사'], ['flowers', '꽃·장식'], ['attire', '의상(드레스/정장)'],
    ['ring', '반지'], ['music', '음악'], ['invite', '청첩장'], ['hair', '헤어·메이크업']];
  // 예전 후보·준비 항목은 dec가 없음: 분야/이름으로 짐작해서 보여줌 (데이터는 안 바꿈)
  const FIELD2DEC = { '장소': 'venue', '사진·영상': 'photo', '드레스': 'attire', '베일': 'attire', '드레스·정장': 'attire', '꽃·데코': 'flowers', '음식·케이크': 'food', '헤어·메이크업': 'hair', '반지': 'ring', '청첩장': 'invite', '음악': 'music' };
  const KW = [['venue', /장소/], ['photo', /촬영|스냅|사진/], ['food', /식사|음식|음료|케이크/], ['flowers', /꽃|부케|아치|테이블|장식|데코/], ['attire', /드레스|턱시도|의상|베일/],
    ['ring', /반지|링/], ['music', /축가|음악/], ['invite', /청첩장|RSVP/], ['hair', /헤어|메이크업/]];
  const decId = k => 'd-' + k;
  function decOf(x, col) {
    if (x.dec != null) return x.dec;
    if (col === 'wvendors') { const k = FIELD2DEC[x.field]; return k ? decId(k) : ''; }
    if (col === 'witems') { const m = KW.find(([, re]) => re.test(x.text || '')); return m ? decId(m[0]) : ''; }
    return '';
  }
  const decs = () => [...P.S.wdecisions].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const decName = id => P.S.wdecisions.find(d => d.id === id)?.name || '';
  const passF = (x, col) => decF === 'all' || (decF === 'none' ? !decName(decOf(x, col)) : decOf(x, col) === decF);
  function seedDecs() {
    P.saveSettings({ decSeed: 1 });
    const has = new Set(P.S.wdecisions.map(d => d.id));
    DEC_DEF.forEach(([k, name], i) => { if (!has.has(decId(k))) P.save('wdecisions', { id: decId(k), name, status: 'todo', owner: 'both', due: '', memo: '', order: i, hidden: false, at: Date.now() }); });
  }
  const decOpts = (cur, extra) => (extra ? `<option value="all" ${cur === 'all' ? 'selected' : ''}>전체</option>` : '')
    + `<option value="${extra ? 'none' : ''}" ${cur === (extra ? 'none' : '') ? 'selected' : ''}>미분류</option>`
    + decs().map(d => `<option value="${P.esc(d.id)}" ${cur === d.id ? 'selected' : ''}>${P.esc(d.name)}${d.hidden ? ' (숨김)' : ''}</option>`).join('');
  // 각 하위 탭 위 필터
  const decFilter = () => `<div class="decf"><label>결정 항목<select data-decf aria-label="결정 항목으로 보기">${decOpts(decF, true)}</select></label>${decF !== 'all' ? '<button class="ghost" data-decf-clear>필터 해제</button>' : ''}</div>`;
  // 항목마다 결정 항목 고르기
  const decPick = (col, x) => `<select class="decpick${decName(decOf(x, col)) ? '' : ' none'}" data-wdec="${col}:${P.esc(x.id)}" aria-label="결정 항목">${decOpts(decOf(x, col), false)}</select>`;
  // 추가 폼의 결정 항목 (필터가 걸려 있으면 그걸로 기본 선택)
  const decField = () => `<select name="dec" aria-label="결정 항목">${decOpts(decF === 'all' || decF === 'none' ? '' : decF, false)}</select>`;

  function board() {
    const l = decs().filter(d => !d.hidden), hid = decs().filter(d => d.hidden), done = l.filter(d => d.status === 'done').length;
    const pct = l.length ? Math.round(done / l.length * 100) : 0, show = showHidden ? decs() : l;
    return `<div class="dboard"><div class="dhead"><h3>결정 현황 <small>확정 ${done} / 전체 ${l.length}</small></h3><span class="bar dbar"><i style="width:${pct}%"></i></span></div>
      <div class="dgrid">${show.map(d => { const late = d.due && d.status !== 'done' && d.due < P.ymd(new Date());
        return `<button class="dcard ds-${P.esc(d.status || 'todo')}${d.hidden ? ' hid' : ''}" data-dopen="${P.esc(d.id)}">
          <span class="dtop"><b>${P.esc(d.name)}</b>${window.Social ? Social.badge('wdecisions/' + d.id) : ''}</span>
          <span class="dst">${DST[d.status || 'todo']}</span>
          ${d.memo ? `<small class="dmemo">${P.esc(d.memo)}</small>` : ''}
          <small class="dmeta"><span class="tag ${P.esc(d.owner || 'both')}">${P.NAMES[d.owner || 'both']}</span>${d.due ? ` <span class="${late ? 'late' : ''}">🔖 ${P.esc(P.label(d.due))}</span>` : ''}</small></button>`; }).join('')}
        <form class="dcard dnew" data-wform="wdecisions"><input type="text" name="name" placeholder="+ 결정 항목 추가" aria-label="결정 항목 이름" required><button class="btn">추가</button></form></div>
      ${hid.length ? `<button class="linkb" data-dhid>${showHidden ? '숨긴 항목 감추기' : `숨긴 항목 ${hid.length}개 보기`}</button>` : ''}</div>`;
  }

  // 결정 항목 상세: 연결된 후보·예산·체크리스트·자료·준비 항목을 한 화면에
  function decDetail(id) {
    const d = P.S.wdecisions.find(x => x.id === id);
    if (!d) { decOpen = ''; return ''; }
    const l = decs(), i = l.findIndex(x => x.id === id);
    const pick = col => P.S[col].filter(x => decOf(x, col) === id);
    const sec = (title, n, body, go) => `<div class="card dsec"><h3>${title} <small class="empty">${n}</small>${go ? `<button class="linkb" data-dgo="${go}">탭에서 보기 →</button>` : ''}</h3>${body || '<p class="empty">연결된 항목이 없어요. 각 탭에서 결정 항목을 "' + P.esc(d.name) + '"(으)로 고르면 여기 모여요.</p>'}</div>`;
    const V = pick('wvendors'), B = pick('wbudget'), T = pick('wtasks'), N = pick('wnotes'), I = pick('witems');
    return `<div class="ddetail"><button class="ghost back" data-dclose>← 결정 현황</button>
      <div class="card dform ds-${P.esc(d.status || 'todo')}">
        <input class="dname" data-dset="${P.esc(id)}:name" value="${P.esc(d.name)}" aria-label="결정 항목 이름">
        <div class="seg dseg">${Object.entries(DST).map(([k, n]) => `<button type="button" class="ds-${k}" data-dstat="${P.esc(id)}:${k}" aria-pressed="${(d.status || 'todo') === k}">${n}</button>`).join('')}</div>
        <div class="drow"><label>담당<select data-dset="${P.esc(id)}:owner">${Object.entries(P.NAMES).map(([k, n]) => `<option value="${k}" ${(d.owner || 'both') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>결정 기한 (선택)<input type="date" data-dset="${P.esc(id)}:due" value="${P.esc(d.due || '')}"></label></div>
        <label>확정 내용<input data-dset="${P.esc(id)}:memo" value="${P.esc(d.memo || '')}" placeholder="예: 장소, 5/15 오후 4시"></label>
        <div class="dtools"><button class="ghost" data-dmove="${P.esc(id)}:-1" ${i <= 0 ? 'disabled' : ''}>↑ 앞으로</button><button class="ghost" data-dmove="${P.esc(id)}:1" ${i >= l.length - 1 ? 'disabled' : ''}>↓ 뒤로</button>
          <button class="ghost" data-dhide="${P.esc(id)}">${d.hidden ? '다시 보이기' : '숨기기'}</button></div>
      </div>
      ${sec('후보', V.length, V.map(x => `<div class="row"><span class="grow"><b>${P.esc(x.name)}</b> <small class="empty">${x.price ? '$' + money(x.price) : ''}</small></span>${x.chosen || x.vstatus === 'chosen' ? '<span class="tag both">확정</span>' : ''}${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크</a>` : ''}</div>`).join(''), 'vendors')}
      ${sec('예산', B.length, B.map(x => `<div class="row"><span class="grow">${P.esc(x.item)}</span><small class="empty">예상 $${money(x.est)} · 실제 $${money(x.actual)}</small></div>`).join(''), 'budget')}
      ${sec('체크리스트', T.length, T.map(x => `<div class="row${x.done ? ' done' : ''}"><input type="checkbox" data-wtoggle="${P.esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="완료"><span class="grow">${P.esc(x.text)}</span>${x.due ? `<small class="empty">${P.esc(P.label(x.due))}</small>` : ''}</div>`).join(''), 'check')}
      ${sec('준비 항목', I.length, I.map(x => `<div class="row"><span class="grow">${P.esc(x.text)}${x.note ? ` <small class="empty">· ${P.esc(x.note)}</small>` : ''}</span><small class="empty">${IST[x.status || 'todo']}</small></div>`).join(''), 'items')}
      ${sec('자료', N.length, N.map(x => `<div class="row"><span class="grow">${P.esc(x.title)}</span>${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크</a>` : ''}</div>`).join(''), 'notes')}
      ${window.Social ? `<div class="card"><h3>반응 · 댓글</h3>${Social.thread('wdecisions/' + id)}</div>` : ''}
    </div>`;
  }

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
      ${decOpen ? '' : board()}
      ${decOpen ? '' : `<div class="filters wsub" role="tablist">${SUBS.map(([k, n]) => `<button role="tab" data-wsub="${k}" aria-pressed="${sub === k}">${n}</button>`).join('')}</div>`}`;
  }

  function items() {
    const l = P.S.witems.filter(x => passF(x, 'witems')), ord = (a, b) => (a.order ?? 99) - (b.order ?? 99) || (a.at || 0) - (b.at || 0);
    const c = k => l.filter(x => (x.status || 'todo') === k).length, qs = l.filter(x => x.q && x.status !== 'done');
    return `<div class="wnums"><div><small>전체 항목</small><b>${l.length}개</b></div><div><small>결정</small><b>${c('done')}개</b></div>
      <div><small>알아보는 중</small><b>${c('look')}개</b></div><div><small>미정</small><b>${c('todo')}개</b></div></div>`
      + (qs.length ? `<div class="card wq"><h3>같이 정해야 할 것 <small class="empty">${qs.length}</small></h3>
        ${qs.map(x => `<div class="row"><span class="wpart">${P.esc((PARTS.find(p => p[0] === x.part) || [, ''])[1])}</span><span class="grow"><b>${P.esc(x.text)}</b> · ${P.esc(x.q)}</span></div>`).join('')}</div>` : '')
      + `<div class="wparts">${PARTS.map(([k, n, d]) => { const g = l.filter(x => x.part === k).sort(ord), dn = g.filter(x => x.status === 'done').length;
        return `<div class="card wgroup"><h3>${n} <small class="empty">${d} · ${dn}/${g.length} 결정</small></h3>
        ${g.map(x => `<div class="witem st-${P.esc(x.status || 'todo')}"><div class="wline">
            <select class="wst" data-wist="${P.esc(x.id)}" aria-label="상태">${Object.entries(IST).map(([v, t]) => `<option value="${v}" ${(x.status || 'todo') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <span class="grow wtx">${P.esc(x.text)}</span>${decPick('witems', x)}
            <button class="x" data-wdel="witems:${P.esc(x.id)}" aria-label="삭제">×</button></div>
          ${x.q ? `<p class="wqq">? ${P.esc(x.q)}</p>` : ''}
          <input class="wmemo" data-wimemo="${P.esc(x.id)}" value="${P.esc(x.note || '')}" placeholder="메모 · 결정한 내용" aria-label="${P.esc(x.text)} 메모"></div>`).join('') || '<p class="empty">아직 항목이 없어요</p>'}
        <form class="add" data-wform="witems"><input type="hidden" name="part" value="${k}"><input type="text" name="text" placeholder="${n} 항목 추가" aria-label="${n} 항목" required>
          <input type="text" name="q" placeholder="고민 중인 질문 (선택)" aria-label="질문">${decField()}<button class="btn">추가</button></form></div>`; }).join('')}</div>`;
  }

  function check() {
    const t = P.S.wtasks.filter(x => passF(x, 'wtasks'));
    if (!P.S.wtasks.length) return `<div class="card"><p class="empty">아직 체크리스트가 비어 있어요. 스몰웨딩 준비에 흔히 필요한 단계를 예시로 불러올 수 있어요.</p>
      <button class="btn" data-wtemplate>예시 체크리스트 불러오기</button>${addTask()}</div>`;
    const groups = PERIODS.map(p => [p, t.filter(x => (x.period || '기타') === p)]).concat([['기타', t.filter(x => !PERIODS.includes(x.period))]]).filter(([, l]) => l.length);
    return groups.map(([p, l]) => `<div class="card wgroup"><h3>${P.esc(p)} <small class="empty">${l.filter(x => x.done).length}/${l.length}</small></h3>
      ${l.map(x => `<div class="row${x.done ? ' done' : ''}"><input type="checkbox" data-wtoggle="${P.esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="완료">
        <span class="grow">${P.esc(x.text)}</span>
        <span class="wdue${x.due && !x.done && x.due < P.ymd(new Date()) ? ' late' : ''}">${x.due && !manual(x) ? '<small>자동</small>' : ''}<input type="date" data-wdue="${P.esc(x.id)}" value="${P.esc(x.due || '')}" aria-label="${P.esc(x.text)} 마감일"></span>
        ${decPick('wtasks', x)}<span class="tag ${P.esc(x.owner)}">${P.NAMES[x.owner] || ''}</span>
        <button class="x" data-wdel="wtasks:${P.esc(x.id)}" aria-label="삭제">×</button></div>`).join('')}</div>`).join('')
      + `<div class="card">${addTask()}<p class="empty">${P.SET.weddingDate ? '마감일은 결혼식 날짜 기준으로 자동으로 정해져요("자동"). 직접 고친 날짜는 결혼식 날짜를 바꿔도 그대로예요. 지우면 다시 자동으로 돌아가요.' : '결혼식 날짜를 정하면 시점별 마감일이 자동으로 채워져요.'} 마감일이 있는 항목은 캘린더와 오늘 탭에 💍로 보여요.</p></div>`;
  }
  const addTask = () => `<form class="add" data-wform="wtasks">
    <input type="text" name="text" placeholder="할 일 추가" aria-label="할 일" required>
    <select name="period" aria-label="시기">${PERIODS.map(p => `<option>${p}</option>`).join('')}</select>
    ${ownerSel('owner', 'both')}${decField()}<input type="date" name="due" aria-label="마감일"><button class="btn">추가</button></form>`;

  function budget() {
    const l = P.S.wbudget.filter(x => passF(x, 'wbudget')), est = l.reduce((s, x) => s + (+x.est || 0), 0), act = l.reduce((s, x) => s + (+x.actual || 0), 0);
    return `<div class="wnums"><div><small>예상 합계</small><b>$${money(est)}</b></div><div><small>실제 합계</small><b>$${money(act)}</b></div>
      <div><small>차이</small><b class="${act > est ? 'over' : ''}">${act > est ? '+' : ''}$${money(act - est)}</b></div></div>
      <div class="card"><table class="wtable stack"><thead><tr><th>항목</th><th>예상</th><th>실제</th><th>지급일 (선택)</th><th></th></tr></thead><tbody>
      ${l.map(x => `<tr><td data-l="항목">${P.esc(x.item)}<br>${decPick('wbudget', x)}</td><td data-l="예상">$${money(x.est)}</td><td data-l="실제">$${money(x.actual)}</td>
        <td data-l="지급일"><div class="pays">${[['dep', '계약금'], ['bal', '잔금']].map(([k, n]) => `<span class="pay"><small>${n}</small>
          <input type="date" data-wpay="${P.esc(x.id)}:${k}Date" value="${P.esc(x[k + 'Date'] || '')}" aria-label="${P.esc(x.item)} ${n} 날짜">
          <input type="number" min="0" placeholder="$" data-wpay="${P.esc(x.id)}:${k}Amt" value="${P.esc(x[k + 'Amt'] || '')}" aria-label="${P.esc(x.item)} ${n} 금액"></span>`).join('')}</div></td>
        <td><button class="x" data-wdel="wbudget:${P.esc(x.id)}" aria-label="삭제">×</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">항목을 추가해 보세요 (예: 장소, 사진, 음식)</td></tr>'}
      </tbody></table>
      <form class="add" data-wform="wbudget"><input type="text" name="item" placeholder="항목" aria-label="항목" required>${decField()}
      <input type="number" name="est" placeholder="예상 금액" aria-label="예상 금액" min="0"><input type="number" name="actual" placeholder="실제 금액" aria-label="실제 금액" min="0"><button class="btn">추가</button></form>
      <p class="empty">계약금·잔금 날짜를 넣으면 캘린더와 오늘 탭에 💸로 보여요. 통화는 달러($)예요.</p></div>`;
  }

  function vendors() {
    const l = P.S.wvendors.filter(x => passF(x, 'wvendors'));
    const groups = FIELDS.map(f => [f, l.filter(x => x.field === f)]).filter(([, g]) => g.length);
    return `<div class="card" style="margin-bottom:14px"><h3>후보 추가</h3><form class="add" data-wform="wvendors">
      <select name="field" aria-label="분야">${FIELDS.map(f => `<option>${f}</option>`).join('')}</select>
      <input type="text" name="name" placeholder="업체·장소 이름" aria-label="이름" required>
      <input type="number" name="price" placeholder="가격" aria-label="가격" min="0">
      <select name="rating" aria-label="별점"><option value="">별점</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select>
      <input type="url" name="link" placeholder="링크 https://" aria-label="링크">
      <input type="text" name="note" placeholder="장점·단점 메모" aria-label="메모">${decField()}<button class="btn">추가</button></form></div>`
      + (groups.map(([f, g]) => `<h3 class="wfield">${P.esc(f)} <small class="empty">후보 ${g.length}곳</small></h3><div class="wcards">
        ${g.map(x => `<div class="wcard${x.chosen ? ' chosen' : ''}"><div class="wtop"><b>${P.esc(x.name)}</b>${x.chosen ? '<span class="tag both">선택</span>' : ''}</div>
          <div>${x.price ? '$' + money(x.price) : '가격 미정'} · <span class="stars">${'★'.repeat(+x.rating || 0)}<span>${'★'.repeat(5 - (+x.rating || 0))}</span></span></div>
          ${x.note ? `<p>${P.esc(x.note)}</p>` : ''}${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크 열기</a>` : ''}
          ${decPick('wvendors', x)}<div class="acts"><button class="ghost" data-wchosen="${P.esc(x.id)}">${x.chosen ? '선택 취소' : '이걸로 선택'}</button><button class="x" data-wdel="wvendors:${P.esc(x.id)}" aria-label="삭제">×</button></div></div>`).join('')}</div>`).join('')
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
    const l = P.S.wnotes.filter(x => passF(x, 'wnotes')).sort((a, b) => (b.at || 0) - (a.at || 0));
    return `<div class="card" style="margin-bottom:14px"><h3>자료 추가</h3><form class="add" data-wform="wnotes">
      <input type="text" name="title" placeholder="제목 (예: 야외 스몰웨딩 후기)" aria-label="제목" required>
      <input type="url" name="link" placeholder="링크 https://" aria-label="링크"><input type="text" name="note" placeholder="메모" aria-label="메모">${decField()}<button class="btn">추가</button></form></div>
      <div class="wcards">${l.map(x => `<div class="wcard"><b>${P.esc(x.title)}</b>${x.note ? `<p>${P.esc(x.note)}</p>` : ''}
        ${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크 열기</a>` : ''}
        ${decPick('wnotes', x)}<div class="acts"><small class="empty">${P.NAMES[x.by] || ''}</small><button class="x" data-wdel="wnotes:${P.esc(x.id)}" aria-label="삭제">×</button></div></div>`).join('') || '<p class="empty">찾아본 글, 영상, 아이디어 링크를 모아 두세요.</p>'}</div>`;
  }

  function render(p) {
    P = p; root = document.getElementById('w-root'); if (!root) return;
    if (P.ready?.() && !P.SET.wSeed) seed();
    if (P.ready?.() && !P.SET.decSeed) seedDecs();
    const body = decOpen ? decDetail(decOpen) : '';
    root.innerHTML = head() + (body ? body : (sub === 'guests' ? '' : decFilter()) + ({ items, check, budget, vendors, guests, notes }[sub])());
    if (decOpen && window.Social && document.querySelector('section[data-view=wedding].on')) Social.markSeen('wdecisions/' + decOpen);
    if (!bound) bind();
  }

  function bind() {
    bound = true;
    root.addEventListener('click', ev => {
      const t = ev.target, b = k => t.closest('[' + k + ']');
      if (b('data-wsub')) { sub = b('data-wsub').dataset.wsub; decOpen = ''; return render(P); }
      if (b('data-dopen')) { decOpen = b('data-dopen').dataset.dopen; render(P); return root.scrollIntoView({ block: 'start' }); }
      if (b('data-dclose')) { decOpen = ''; return render(P); }
      if (b('data-dgo')) { const id = decOpen; sub = b('data-dgo').dataset.dgo; decF = id; decOpen = ''; return render(P); }
      if (b('data-dhid')) { showHidden = !showHidden; return render(P); }
      if (b('data-decf-clear')) { decF = 'all'; return render(P); }
      if (b('data-dstat')) { const [id, k] = b('data-dstat').dataset.dstat.split(':'), d = P.S.wdecisions.find(x => x.id === id); if (d) P.save('wdecisions', { ...d, status: k }); return; }
      if (b('data-dhide')) { const d = P.S.wdecisions.find(x => x.id === b('data-dhide').dataset.dhide); if (d) P.save('wdecisions', { ...d, hidden: !d.hidden }); return; }
      if (b('data-dmove')) {
        const [id, dir] = b('data-dmove').dataset.dmove.split(':'), l = decs(), i = l.findIndex(x => x.id === id), j = i + +dir;
        if (i < 0 || j < 0 || j >= l.length) return;
        [l[i], l[j]] = [l[j], l[i]];
        l.forEach((d, k) => { if (d.order !== k) P.save('wdecisions', { ...d, order: k }); });
        return;
      }
      if (b('data-wtemplate')) {
        Object.entries(TEMPLATE).forEach(([period, items]) => items.forEach(text => P.save('wtasks', { id: P.uid(), text, period, owner: 'both', due: autoDue(period, P.SET.weddingDate), dueManual: false, done: false })));
        return;
      }
      if (b('data-wdel')) { const [col, id] = b('data-wdel').dataset.wdel.split(':'); return P.remove(col, id); }
      if (b('data-wchosen')) { const x = P.S.wvendors.find(y => y.id === b('data-wchosen').dataset.wchosen); if (x) P.save('wvendors', { ...x, chosen: !x.chosen }); }
    });
    root.addEventListener('change', ev => {
      const t = ev.target;
      if (t.matches('[data-decf]')) { decF = t.value; return render(P); }
      if (t.dataset.wdec) { const [col, id] = t.dataset.wdec.split(':'), x = P.S[col].find(y => y.id === id); if (x) P.save(col, { ...x, dec: t.value }); return; }
      if (t.dataset.dset) { const [id, k] = t.dataset.dset.split(':'), d = P.S.wdecisions.find(x => x.id === id); if (d) P.save('wdecisions', { ...d, [k]: k === 'name' ? (t.value.trim() || d.name) : t.value.trim() }); return; }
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
      if (f.dataset.wform === 'wdecisions') Object.assign(item, { status: 'todo', owner: 'both', due: '', memo: '', hidden: false, order: P.S.wdecisions.length });
      P.save(f.dataset.wform, item);
    });
  }

  const go = k => { if (k.startsWith('dec:')) { decOpen = k.slice(4); return; } decOpen = ''; if (SUBS.some(s => s[0] === k)) sub = k; };
  // 캘린더용: 결정 기한 (확정·숨김 제외)
  const decDues = () => (P ? P.S.wdecisions : []).filter(d => d.due && d.status !== 'done' && !d.hidden);
  return { cols, render, go, decDues };
})();
