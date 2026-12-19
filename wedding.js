/* 결혼 탭: 준비 항목 · 체크리스트 · 후보 비교 · 예산 · 하객 · 자료
   index.html 의 공용 도구(window.P)를 사용한다. */
window.Wedding = (() => {
  const cols = ['wdecisions', 'wtimeline', 'wcontacts', 'witems', 'wtasks', 'wbudget', 'wvendors', 'wguests', 'wnotes'];
  const SUBS = [['items', '준비 항목'], ['timeline', '당일 타임라인'], ['vendors', '후보 비교'], ['budget', '예산'], ['guests', '하객'], ['notes', '자료']];
  const PARTS = [['ceremony', '결혼식', '본식에 필요한 것'], ['reception', '피로연', '파티 · 식사 · 진행'], ['shoot', '스냅 · 웨딩촬영', '사진 · 비디오'], ['prep', '기타 준비', '예산 · 하객 · 서류 · 연락']];
  const IST = { todo: '미정', look: '알아보는 중', done: '결정' };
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
  let sub = 'items', P, root, bound = false, decOpen = '', decF = 'all', showHidden = false, iview = 'part';

  /* ---- 결정 항목 (모든 웨딩 정보를 묶는 기준) ----
     wdecisions/{id}: { name, status, statusManual, owner, due, memo, order, hidden }
       status는 직접 정했을 때(statusManual)만 의미가 있고, 아니면 연결된 준비 항목으로 화면에서 계산 (decStatus)
     witems/{id}: { part, text, q, note, status, owner, order, dec?, period?, due?, dueManual?, doneAt?, prevStatus? }
       period(시점)가 있으면 결혼식 날짜 기준으로 마감일 자동. 직접 고친 마감일(dueManual)은 그대로
     wtasks(예전 체크리스트)는 witems로 옮기고 원본엔 migrated 표시만 (지우지 않음)
     예산·후보·자료·준비 항목은 선택 필드 dec(결정 항목 id)로 연결. 비어 있으면 미분류 */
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
  // 결정 카드 상태: 직접 정한 것이 아니면 연결된 준비 항목으로 계산 (화면 표시만, 저장 안 함)
  // 예전 카드는 statusManual이 없음: 미정이 아니면 직접 정한 것으로 봄
  const isManual = d => d.statusManual ?? ((d.status || 'todo') !== 'todo');
  const linkedItems = id => P.S.witems.filter(x => decOf(x, 'witems') === id);
  function decStatus(d) {
    if (isManual(d)) return d.status || 'todo';
    const I = linkedItems(d.id); if (!I.length) return d.status || 'todo';
    if (I.every(x => x.status === 'done')) return 'done';
    if (P.S.wvendors.some(v => decOf(v, 'wvendors') === d.id && vst(v) !== 'out')) return 'compare';
    if (I.some(x => x.status === 'look' || x.status === 'done')) return 'look';
    return 'todo';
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
    const l = decs().filter(d => !d.hidden), hid = decs().filter(d => d.hidden), done = l.filter(d => decStatus(d) === 'done').length;
    const show = showHidden ? decs() : l;
    return `<div class="dboard"><div class="dhead"><h3>결정 현황 <small>확정 ${done} / 전체 ${l.length}</small></h3></div>
      <div class="dgrid">${show.map(d => { const st = decStatus(d), late = d.due && st !== 'done' && d.due < P.ymd(new Date());
        const I = linkedItems(d.id), dn = I.filter(x => x.status === 'done').length, left = I.length - dn;
        return `<button class="dcard ds-${P.esc(st)}${d.hidden ? ' hid' : ''}" data-dopen="${P.esc(d.id)}">
          <span class="dtop"><b>${P.esc(d.name)}</b>${window.Social ? Social.badge('wdecisions/' + d.id) : ''}</span>
          <span class="dst">${I.length && !(st === 'done' && left) ? `${dn}/${I.length} 결정 · ` : ''}${DST[st]}${st === 'done' && left ? ` <small class="dleft">· 항목 ${left}개 남음</small>` : ''}</span>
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
    const V = pick('wvendors'), B = pick('wbudget'), N = pick('wnotes'), I = pick('witems'), st = decStatus(d), man = isManual(d);
    const dn = I.filter(x => x.status === 'done').length;
    return `<div class="ddetail"><button class="ghost back" data-dclose>← 결정 현황</button>
      <div class="card dform ds-${P.esc(st)}">
        <input class="dname" data-dset="${P.esc(id)}:name" value="${P.esc(d.name)}" aria-label="결정 항목 이름">
        <div class="seg dseg">${Object.entries(DST).map(([k, n]) => `<button type="button" class="ds-${k}" data-dstat="${P.esc(id)}:${k}" aria-pressed="${st === k}">${n}</button>`).join('')}</div>
        <p class="dauto">${man ? `직접 정한 상태예요${I.length ? ` · 준비 항목 ${dn}/${I.length} 결정` : ''}. <button type="button" class="linkb" data-dauto="${P.esc(id)}">자동으로 되돌리기</button>`
          : I.length ? `준비 항목 ${dn}/${I.length} 결정 기준으로 자동으로 바뀌어요. 위에서 직접 고르면 그 상태로 고정돼요.` : '연결된 준비 항목이 없어요. 상태를 직접 골라 주세요.'}</p>
        <div class="drow"><label>담당<select data-dset="${P.esc(id)}:owner">${Object.entries(P.NAMES).map(([k, n]) => `<option value="${k}" ${(d.owner || 'both') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>결정 기한 (선택)<input type="date" data-dset="${P.esc(id)}:due" value="${P.esc(d.due || '')}"></label></div>
        <label>확정 내용<input data-dset="${P.esc(id)}:memo" value="${P.esc(d.memo || '')}" placeholder="예: 5/15 오후 4시 상담"></label>
        <div class="dtools"><button class="ghost" data-dmove="${P.esc(id)}:-1" ${i <= 0 ? 'disabled' : ''}>↑ 앞으로</button><button class="ghost" data-dmove="${P.esc(id)}:1" ${i >= l.length - 1 ? 'disabled' : ''}>↓ 뒤로</button>
          <button class="ghost" data-dhide="${P.esc(id)}">${d.hidden ? '다시 보이기' : '숨기기'}</button></div>
      </div>
      ${sec('후보', V.length, V.map(x => `<div class="row"><span class="grow"><b>${P.esc(x.name)}</b> <small class="empty">${x.price ? sym() + money(x.price) : ''}</small></span><span class="vstag vs-${vst(x)}">${VST[vst(x)]}</span>${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크</a>` : ''}</div>`).join(''), 'vendors')}
      ${sec('예산', B.length, B.map(x => `<div class="row"><span class="grow">${P.esc(x.item)}</span><small class="empty">계획 ${usd(planC(x))} · 견적 ${usd(quoteC(x))} · 실제 ${usd(actualC(x))}</small></div>`).join('') + (d.alloc ? `<p class="empty">배분 ${usd(allocC(d))} · 쓴 돈(실제/견적/계획) ${usd(sum(B, effC))}</p>` : ''), 'budget')}
      ${sec('준비 항목', `${dn}/${I.length} 결정`, I.map(x => `<div class="row"><span class="grow">${P.esc(x.text)}${x.note ? ` <small class="empty">· ${P.esc(x.note)}</small>` : ''}${x.due ? ` <small class="empty${late(x) ? ' late' : ''}">· ${P.esc(P.label(x.due))}${late(x) ? ' 지남' : ''}</small>` : ''}</span><small class="ist st-${P.esc(x.status || 'todo')}">${IST[x.status || 'todo']}</small></div>`).join(''), 'items')}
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
    // 시점이 있는 준비 항목만: 직접 고친 마감일은 그대로 둠
    P.S.witems.forEach(x => { if (!x.period || manual(x)) return; const d = autoDue(x.period, wd);
      if ((x.due || '') !== d || x.dueManual !== false) P.save('witems', { ...x, due: d, dueManual: false }); });
  }
  const late = x => x.due && x.status !== 'done' && x.due < P.ymd(new Date());
  // 예전 체크리스트(wtasks) → 준비 항목. id를 고정해서 두 기기에서 동시에 해도 하나만 생김. 원본은 migrated 표시만
  let migrating = false;
  function migrate() {
    // 저장하면 바로 다시 그려지므로(같은 기기 즉시 반영) 도중에 또 들어오지 않게 막음
    if (migrating) return; const todo = P.S.wtasks.filter(x => !x.migrated); if (!todo.length) return;
    migrating = true;
    try { todo.forEach(x => {
      const id = 'mt-' + x.id;
      if (!P.S.witems.some(y => y.id === id)) P.save('witems', { id, part: 'prep', text: x.text || '', q: '', note: '', status: x.done ? 'done' : 'todo', owner: x.owner || 'both', order: 99,
        period: x.period || '', due: x.due || '', dueManual: x.dueManual ?? !!x.due, ...(x.dec != null ? { dec: x.dec } : {}), ...(x.done && x.doneAt ? { doneAt: x.doneAt } : {}),
        by: x.by || P.me(), at: x.at || Date.now(), from: 'wtasks/' + x.id });
      P.save('wtasks', { ...x, migrated: true, migratedTo: 'witems/' + id });
    }); } finally { migrating = false; }
  }

  // 통화 표시: 설정에서 USD $ / KRW ₩ 선택 (표시 형식만, 환율 변환 없음)
  const krw = () => P.SET.currency === 'KRW';
  const sym = () => krw() ? '₩' : '$';
  const money = n => (Number(n) || 0).toLocaleString(krw() ? 'ko-KR' : 'en-US', { maximumFractionDigits: krw() ? 0 : 2 });
  const safeLink = u => /^https:\/\//i.test(u || '') ? u : '';
  const ownerSel = (name, v) => `<select name="${name}" aria-label="담당">${Object.entries(P.NAMES).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;

  function head() {
    // 진행률은 준비 항목 하나로 (숨긴 결정 항목에 속한 것도 포함)
    const t = P.S.witems, done = t.filter(x => x.status === 'done').length, pct = t.length ? Math.round(done / t.length * 100) : 0;
    const wd = P.SET.weddingDate;
    let dd = '날짜 미정';
    if (wd) { const diff = Math.round((P.parse(wd) - P.parse(P.ymd(new Date()))) / 864e5); dd = diff > 0 ? 'D-' + diff : diff === 0 ? 'D-day' : 'D+' + (-diff); }
    return `<div class="head"><div><h2>Wedding</h2><p>스몰웨딩, 하나부터 열까지 같이 찾아보고 정하기</p></div>
      <label class="wdate">결혼식 날짜<input type="date" id="w-date" value="${P.esc(wd || '')}"></label></div>
      <div class="wsum">
        <div><b>${dd}</b><small>${wd ? P.esc(P.label(wd)) : '날짜를 정하면 D-day가 떠요'}</small></div>
        <div class="grow"><b>${pct}%</b><small>준비 ${done} / 전체 ${t.length} 결정</small><span class="bar"><i style="width:${pct}%"></i></span></div>
      </div>
      ${decOpen ? '' : board()}
      ${decOpen ? '' : `<div class="filters wsub" role="tablist">${SUBS.map(([k, n]) => `<button role="tab" data-wsub="${k}" aria-pressed="${sub === k}">${n}</button>`).join('')}</div>`}`;
  }

  // 준비 항목 한 줄: 상태 · 이름 · 결정 항목 · 삭제 / 질문 / 시점·마감일 / 메모
  const irow = x => { const id = P.esc(x.id), lt = late(x);
    return `<div class="witem st-${P.esc(x.status || 'todo')}"><div class="wline">
        <select class="wst" data-wist="${id}" aria-label="상태">${Object.entries(IST).map(([v, t]) => `<option value="${v}" ${(x.status || 'todo') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span class="grow wtx">${P.esc(x.text)}</span>
        <button class="x" data-wdel="witems:${id}" aria-label="삭제">×</button></div>
      ${x.q ? `<p class="wqq">? ${P.esc(x.q)}</p>` : ''}
      <div class="wdl"><select class="wper" data-wiper="${id}" aria-label="${P.esc(x.text)} 시점"><option value="">시점 없음</option>${PERIODS.map(p => `<option ${x.period === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <span class="wdue${lt ? ' late' : ''}">${x.due && !manual(x) ? '<small>자동</small>' : ''}<input type="date" data-widue="${id}" value="${P.esc(x.due || '')}" aria-label="${P.esc(x.text)} 마감일"></span>${lt ? '<small class="latet">지남</small>' : ''}${decPick('witems', x)}</div>
      <input class="wmemo" data-wimemo="${id}" value="${P.esc(x.note || '')}" placeholder="메모 · 결정한 내용" aria-label="${P.esc(x.text)} 메모"></div>`; };

  function items() {
    const l = P.S.witems.filter(x => passF(x, 'witems')), ord = (a, b) => (a.order ?? 99) - (b.order ?? 99) || (a.at || 0) - (b.at || 0);
    const c = k => l.filter(x => (x.status || 'todo') === k).length, qs = l.filter(x => x.q && x.status !== 'done');
    const tools = `<div class="wivw"><div class="mode" role="group" aria-label="보기">${[['part', '분야별'], ['due', '마감순']].map(([k, n]) => `<button type="button" data-iview="${k}" aria-pressed="${iview === k}">${n}</button>`).join('')}</div>
      <button type="button" class="ghost" data-wtemplate>예시 체크리스트 불러오기</button></div>
      <p class="empty wihint">${P.SET.weddingDate ? '시점을 고르면 결혼식 날짜 기준으로 마감일이 자동으로 정해져요("자동"). 직접 고친 날짜는 그대로예요. 지우면 다시 자동으로 돌아가요.' : '결혼식 날짜를 정하면 시점별 마감일이 자동으로 채워져요.'} 마감일이 있는 항목은 Calendar와 Home에 💍로 보여요.</p>`;
    let body;
    if (iview === 'due') {
      const d = l.filter(x => x.due).sort((a, b) => a.due.localeCompare(b.due));
      const groups = PERIODS.map(p => [p, d.filter(x => x.period === p)]).concat([['날짜만 정한 항목', d.filter(x => !PERIODS.includes(x.period))]]).filter(([, g]) => g.length);
      body = groups.map(([p, g]) => `<div class="card wgroup"><h3>${P.esc(p)} <small class="empty">${g.filter(x => x.status === 'done').length}/${g.length} 결정</small></h3>${g.map(irow).join('')}</div>`).join('')
        || '<div class="card"><p class="empty">마감일이 있는 항목이 없어요. 항목마다 시점이나 날짜를 정하면 여기 날짜순으로 모여요.</p></div>';
    } else {
      body = `<div class="wparts">${PARTS.map(([k, n, ds]) => { const g = l.filter(x => (x.part || 'prep') === k).sort(ord), dn = g.filter(x => x.status === 'done').length;
        if (k === 'prep' && !g.length && !P.S.witems.some(x => x.part === 'prep')) return '';
        return `<div class="card wgroup"><h3>${n} <small class="empty">${ds} · ${dn}/${g.length} 결정</small></h3>
        ${g.map(irow).join('') || '<p class="empty">아직 항목이 없어요</p>'}
        <form class="add" data-wform="witems"><input type="hidden" name="part" value="${k}"><input type="text" name="text" placeholder="${n} 항목 추가" aria-label="${n} 항목" required>
          <input type="text" name="q" placeholder="고민 중인 질문 (선택)" aria-label="질문"><select name="period" aria-label="시점"><option value="">시점 없음</option>${PERIODS.map(p => `<option>${p}</option>`).join('')}</select>${decField()}<button class="btn">추가</button></form></div>`; }).join('')}</div>`;
    }
    return `<div class="wnums"><div><small>전체 항목</small><b>${l.length}개</b></div><div><small>결정</small><b>${c('done')}개</b></div>
      <div><small>알아보는 중</small><b>${c('look')}개</b></div><div><small>미정</small><b>${c('todo')}개</b></div></div>`
      + (qs.length ? `<div class="card wq"><h3>같이 정해야 할 것 <small class="empty">${qs.length}</small></h3>
        ${qs.map(x => `<div class="row"><span class="wpart">${P.esc((PARTS.find(p => p[0] === (x.part || 'prep')) || [, ''])[1])}</span><span class="grow"><b>${P.esc(x.text)}</b> · ${P.esc(x.q)}</span></div>`).join('')}</div>` : '')
      + tools + body;
  }

  /* ---- 예산 ----
     금액은 모두 센트 단위 정수로 저장·계산 (소수점 오차 없음)
     wbudget/{id}: { item, dec, planC, quoteC, actualC, pays:[{id,kind,amtC,date,paid,payer}],
                     contact:{name,phone,email}, contractDate, refund, contractUrl, vendor }
     예전 항목: est → 계획, actual → 실제, quote → 견적, 계약금/잔금(depDate·depAmt·balDate·balAmt) → 지급 2건 (읽을 때만 바꿔 보여줌, 옛 값은 그대로 둠)
     총예산: settings.wTotalC / 결정 항목별 배분: wdecisions.alloc = { mode:'amt'|'pct', c, pct } */
  const toC = v => { const n = parseFloat(String(v ?? '').replace(/[,$₩\s]/g, '')); return isNaN(n) ? 0 : Math.round(n * 100); };
  const usd = c => (c < 0 ? '-' : '') + sym() + (krw() ? Math.round(Math.abs(c) / 100).toLocaleString('ko-KR') : (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }));
  const inC = c => c ? (c / 100).toFixed(c % 100 ? 2 : 0) : '';
  const PKIND = { dep: '계약금', mid: '중도금', bal: '잔금', etc: '기타' };
  const PAYER = { justin: 'Justin', heeju: 'Heeju', family: '양가', etc: '기타' };
  const planC = x => x.planC ?? toC(x.est), quoteC = x => x.quoteC ?? toC(x.quote), actualC = x => x.actualC ?? toC(x.actual);
  const effC = x => actualC(x) || quoteC(x) || planC(x);
  const pays = x => x.pays || [['dep', x.depDate, x.depAmt], ['bal', x.balDate, x.balAmt]].filter(([, d, a]) => d || +a).map(([kind, date, a]) => ({ id: kind, kind, amtC: toC(a), date: date || '', paid: false, payer: '' }));
  const totalC = () => P.SET.wTotalC || 0;
  const allocC = d => { const a = d.alloc; if (!a) return 0; return a.mode === 'pct' ? Math.round(totalC() * (+a.pct || 0) / 100) : (a.c || 0); };
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
  let bOpen = new Set();

  function budgetSummary() {
    const l = P.S.wbudget, T = totalC(), used = sum(l, actualC), eff = sum(l, effC), plan = eff - used, left = T - eff;
    const w = v => T ? Math.max(0, Math.min(100, v / T * 100)) : 0;
    return `<div class="card bsum"><div class="btot"><label>총예산 <span class="money">${sym()}<input type="text" inputmode="decimal" data-btotal value="${inC(T)}" placeholder="예: 20000" aria-label="총예산"></span></label>
        <small class="empty">남은 예산 = 총예산 − (실제, 없으면 견적, 없으면 계획)</small></div>
      <div class="bbar" role="img" aria-label="사용 ${usd(used)}, 예정 ${usd(plan)}, 남음 ${usd(left)}"><i class="u" style="width:${w(used)}%"></i><i class="p" style="width:${w(Math.max(0, Math.min(plan, T - used)))}%"></i></div>
      <div class="blegend"><span><i class="u"></i>사용 <b>${usd(used)}</b></span><span><i class="p"></i>예정 <b>${usd(plan)}</b></span><span><i class="l"></i>남음 <b class="${left < 0 ? 'over' : ''}">${usd(left)}</b></span></div></div>`;
  }

  function allocTable() {
    const ds = decs().filter(d => !d.hidden), T = totalC();
    const rowFor = (name, items, d) => { const a = d ? allocC(d) : 0, e = sum(items, effC);
      return `<tr><th scope="row">${P.esc(name)}</th>
        <td>${d ? `<span class="alloc"><select data-bamode="${P.esc(d.id)}" aria-label="배분 방식"><option value="amt" ${d.alloc?.mode !== 'pct' ? 'selected' : ''}>${sym()}</option><option value="pct" ${d.alloc?.mode === 'pct' ? 'selected' : ''}>%</option></select><input type="text" inputmode="decimal" data-baval="${P.esc(d.id)}" value="${d.alloc?.mode === 'pct' ? (d.alloc.pct ?? '') : inC(d.alloc?.c || 0)}" aria-label="${P.esc(name)} 배분"></span>${d.alloc?.mode === 'pct' && T ? `<small class="empty">${usd(a)}</small>` : ''}` : '-'}</td>
        <td>${usd(sum(items, planC))}</td><td>${usd(sum(items, quoteC))}</td><td>${usd(sum(items, actualC))}</td>
        <td class="${a && e > a ? 'over' : ''}">${a ? usd(a - e) : '-'}</td></tr>`; };
    const un = P.S.wbudget.filter(x => !decName(decOf(x, 'wbudget')));
    const aSum = sum(ds, allocC);
    return `<details class="card balloc" ${T && innerWidth > 600 ? 'open' : ''}><summary><h3>결정 항목별 배분 <small class="empty">배분 합계 ${usd(aSum)}${T ? ' / 총예산 ' + usd(T) : ''}</small></h3></summary>
      <div class="vtwrap"><table class="btable"><thead><tr><th>결정 항목</th><th>배분</th><th>계획</th><th>견적</th><th>실제</th><th>배분 대비 남음</th></tr></thead><tbody>
      ${ds.map(d => rowFor(d.name, P.S.wbudget.filter(x => decOf(x, 'wbudget') === d.id), d)).join('')}
      ${un.length ? rowFor('미분류', un, null) : ''}</tbody></table></div>
      ${aSum > T && T ? '<p class="over">배분 합계가 총예산보다 많아요.</p>' : ''}</details>`;
  }

  function bcard(x) {
    const p = planC(x), q = quoteC(x), a = actualC(x), e = effC(x), over = p && e > p, ps = pays(x), open = bOpen.has(x.id), c = x.contact || {};
    const paidC = sum(ps.filter(y => y.paid), y => y.amtC || 0);
    return `<div class="card bcard${over ? ' isover' : ''}">
      <div class="bhead"><input class="bname" data-bset="${P.esc(x.id)}:item" value="${P.esc(x.item || '')}" aria-label="항목 이름">${decPick('wbudget', x)}
        ${window.Social ? `<button type="button" class="cbtn" data-thread="wbudget/${P.esc(x.id)}" aria-label="댓글·반응">${Social.badge('wbudget/' + x.id) || '<span class="cbadge none">💬</span>'}</button>` : ''}
        <button class="x" data-wdel="wbudget:${P.esc(x.id)}" aria-label="삭제">×</button></div>
      <div class="bamts">${[['planC', '계획', p], ['quoteC', '견적', q], ['actualC', '실제 지출', a]].map(([k, n, v]) => `<label><small>${n}</small><span class="money${k !== 'planC' && over && v === e ? ' over' : ''}">${sym()}<input type="text" inputmode="decimal" data-bamt="${P.esc(x.id)}:${k}" value="${inC(v)}" placeholder="0" aria-label="${n}"></span></label>`).join('')}</div>
      ${over ? `<p class="over">계획보다 ${usd(e - p)} 많아요</p>` : ''}
      <div class="bpays"><small class="empty">지급 ${ps.length}건 · 완료 ${usd(paidC)} / ${usd(sum(ps, y => y.amtC || 0))}</small>
        ${ps.map(y => `<div class="bpay${y.paid ? ' paid' : ''}">
          <input type="checkbox" data-bpay="${P.esc(x.id)}:${P.esc(y.id)}:paid" ${y.paid ? 'checked' : ''} aria-label="지급 완료">
          <select data-bpay="${P.esc(x.id)}:${P.esc(y.id)}:kind" aria-label="구분">${Object.entries(PKIND).map(([k, n]) => `<option value="${k}" ${y.kind === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <span class="money">${sym()}<input type="text" inputmode="decimal" data-bpay="${P.esc(x.id)}:${P.esc(y.id)}:amtC" value="${inC(y.amtC)}" aria-label="금액"></span>
          <input type="date" data-bpay="${P.esc(x.id)}:${P.esc(y.id)}:date" value="${P.esc(y.date || '')}" aria-label="예정일">
          <select data-bpay="${P.esc(x.id)}:${P.esc(y.id)}:payer" aria-label="누가 냄"><option value="">누가?</option>${Object.entries(PAYER).map(([k, n]) => `<option value="${k}" ${y.payer === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button class="x" data-bpdel="${P.esc(x.id)}:${P.esc(y.id)}" aria-label="지급 삭제">×</button></div>`).join('')}
        <button class="ghost sm" data-bpadd="${P.esc(x.id)}">+ 지급 추가</button></div>
      <details class="bmore" ${open ? 'open' : ''} data-bmore="${P.esc(x.id)}"><summary>업체 · 계약 정보${c.name || c.phone || x.contractDate ? ' ✓' : ''}</summary>
        <div class="bgrid">
          <label><small>담당자</small><input data-bc="${P.esc(x.id)}:name" value="${P.esc(c.name || '')}"></label>
          <label><small>전화</small><input type="tel" data-bc="${P.esc(x.id)}:phone" value="${P.esc(c.phone || '')}"></label>
          <label><small>이메일</small><input type="email" data-bc="${P.esc(x.id)}:email" value="${P.esc(c.email || '')}"></label>
          <label><small>계약일</small><input type="date" data-bset="${P.esc(x.id)}:contractDate" value="${P.esc(x.contractDate || '')}"></label>
          <label class="wide"><small>계약서 링크 (Google Drive 등)</small><input type="url" data-bset="${P.esc(x.id)}:contractUrl" value="${P.esc(x.contractUrl || '')}" placeholder="https://"></label>
          <label class="wide"><small>취소·환불 규정</small><textarea rows="2" data-bset="${P.esc(x.id)}:refund">${P.esc(x.refund || '')}</textarea></label>
        </div>${safeLink(x.contractUrl) ? `<a href="${P.esc(safeLink(x.contractUrl))}" target="_blank" rel="noopener">계약서 열기</a>` : ''}</details>
    </div>`;
  }

  function budget() {
    const l = P.S.wbudget.filter(x => passF(x, 'wbudget'));
    return budgetSummary() + allocTable()
      + `<div class="card" style="margin-bottom:12px"><h3>예산 항목 추가</h3><form class="add" data-wform="wbudget"><input type="text" name="item" placeholder="항목 (예: 장소 대관)" aria-label="항목" required>${decField()}
        <input type="text" inputmode="decimal" name="plan" placeholder="계획 금액 $" aria-label="계획 금액"><button class="btn">추가</button></form></div>`
      + (l.map(bcard).join('') || '<p class="empty">항목을 추가해 보세요 (예: 장소, 사진, 음식)</p>')
      + `<p class="empty">지급 예정일은 Calendar와 Home에 💸로 보여요.</p>`;
  }
  // 캘린더용: 지급 예정
  const payDues = () => (P ? P.S.wbudget : []).flatMap(x => pays(x).filter(y => y.date).map(y => ({ id: x.id + ':' + y.id, date: y.date, paid: !!y.paid,
    title: `💸 ${x.item} ${PKIND[y.kind] || ''}${y.amtC ? ' ' + usd(y.amtC) : ''}${y.paid ? ' ✓' : ''}` })));
  const updPays = (x, fn) => P.save('wbudget', { ...x, pays: fn(pays(x).map(y => ({ ...y }))) });

  /* ---- 후보 비교 ----
     wvendors/{id}: { name, link, photo, price(견적), vals{기준id:값}, pros, cons, note, rates{justin,heeju}, vstatus, meetDate, dec }
     예전 후보: rating(별점 1개) → 올린 사람 별점으로, chosen:true → 확정, field → 결정 항목 짐작 */
  const VST = { look: '알아보는 중', contacted: '연락함', meet: '방문·상담 예정', out: '탈락', chosen: '확정' };
  const CRIT_DEF = {
    venue: [['수용 인원', 'high', 1], ['위치/거리'], ['가능한 날짜'], ['포함 사항'], ['주차'], ['실내/야외']],
    photo: [['촬영 시간(시간)', 'high', 1], ['보정 장수', 'high', 1], ['전달 기간(주)', 'low', 1], ['스타일']],
    food: [['1인당 가격', 'low', 1], ['최소 인원', 'low', 1], ['메뉴'], ['시식 가능']],
    flowers: [['포함 범위'], ['스타일'], ['설치·철거']],
    attire: [['사이즈'], ['배송 기간(일)', 'low', 1], ['반품·수선'], ['스타일']],
    ring: [['소재'], ['제작 기간(주)', 'low', 1], ['사이즈 조절']],
    music: [['구성(인원/악기)'], ['연주 시간(시간)', 'high', 1]],
    invite: [['종류(모바일/종이)'], ['수량', 'high', 1], ['제작 기간(일)', 'low', 1]],
    hair: [['포함(신랑/혼주)'], ['리허설'], ['출장 가능']]
  };
  const critsOf = d => d ? (d.criteria || (CRIT_DEF[(d.id || '').replace(/^d-/, '')] || []).map(([name, better = '', num = 0], i) => ({ id: 'c' + i, name, better, num: !!num }))) : [];
  const vst = x => x.vstatus || (x.chosen ? 'chosen' : 'look');
  const rates = x => x.rates || (x.rating ? { [x.by === 'heeju' ? 'heeju' : 'justin']: +x.rating } : {});
  const avg = x => { const v = Object.values(rates(x)).filter(n => n > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const num = v => { const m = String(v ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
  const safeImg = u => /^https:\/\//i.test(u || '') ? u : '';
  let showOut = false, vview = 'table', critEdit = false;

  const stars = (x, who) => {
    const n = rates(x)[who] || 0, mine = who === P.me();
    return `<span class="vrate ${who}"><small>${P.NAMES[who]}</small>${[1, 2, 3, 4, 5].map(i => mine
      ? `<button type="button" class="st${i <= n ? ' on' : ''}" data-vrate="${P.esc(x.id)}:${i}" aria-label="${i}점">★</button>`
      : `<i class="st${i <= n ? ' on' : ''}">★</i>`).join('')}</span>`;
  };

  function vcard(x, d) {
    const st = vst(x), img = safeImg(x.photo), cr = critsOf(d), a = avg(x);
    return `<div class="wcard vcard vs-${st}">
      ${img ? `<img class="vimg" src="${P.esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      <div class="wtop"><b>${P.esc(x.name)}</b>${window.Social ? `<button type="button" class="cbtn" data-thread="wvendors/${P.esc(x.id)}" aria-label="댓글·반응">${Social.badge('wvendors/' + x.id) || '<span class="cbadge none">💬</span>'}</button>` : ''}</div>
      <div class="vline"><select class="vst" data-vset="${P.esc(x.id)}:vstatus" aria-label="상태">${Object.entries(VST).filter(([k]) => k !== 'chosen' || st === 'chosen').map(([k, n]) => `<option value="${k}" ${st === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <label class="vprice">${sym()}<input type="number" min="0" step="0.01" data-vset="${P.esc(x.id)}:price" value="${P.esc(x.price || '')}" placeholder="견적" aria-label="견적 금액"></label></div>
      ${st === 'meet' || x.meetDate ? `<label class="vmeet">🗓️ 상담일<input type="date" data-vset="${P.esc(x.id)}:meetDate" value="${P.esc(x.meetDate || '')}"></label>` : ''}
      <div class="vrates">${stars(x, 'justin')}${stars(x, 'heeju')}<small class="vavg">${a ? '평균 ★' + a.toFixed(1) : '별점 없음'}</small></div>
      ${cr.length ? `<div class="vcrit">${cr.map(c => `<label><small>${P.esc(c.name)}</small><input data-vval="${P.esc(x.id)}:${P.esc(c.id)}" value="${P.esc((x.vals || {})[c.id] || '')}" ${c.num ? 'inputmode="decimal"' : ''}></label>`).join('')}</div>` : ''}
      <label class="vpc"><small>장점</small><input data-vset="${P.esc(x.id)}:pros" value="${P.esc(x.pros || '')}" placeholder="좋은 점"></label>
      <label class="vpc"><small>단점</small><input data-vset="${P.esc(x.id)}:cons" value="${P.esc(x.cons || '')}" placeholder="아쉬운 점"></label>
      ${x.note ? `<p>${P.esc(x.note)}</p>` : ''}
      <details class="vmore"><summary>링크 · 사진 · 결정 항목</summary>
        <label><small>링크</small><input type="url" data-vset="${P.esc(x.id)}:link" value="${P.esc(x.link || '')}" placeholder="https://"></label>
        <label><small>사진 URL</small><input type="url" data-vset="${P.esc(x.id)}:photo" value="${P.esc(x.photo || '')}" placeholder="https://...jpg"></label>
        ${decPick('wvendors', x)}</details>
      ${safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">링크 열기</a>` : ''}
      <div class="acts">${st === 'chosen' ? `<button class="ghost" data-vunchoose="${P.esc(x.id)}">확정 취소</button>` : `<button class="btn" data-vchoose="${P.esc(x.id)}">이걸로 확정</button>`}
        <button class="x" data-wdel="wvendors:${P.esc(x.id)}" aria-label="삭제">×</button></div></div>`;
  }

  // 같은 결정 항목 후보들을 나란히: 기준별 가장 좋은 값 강조
  function vtable(l, d) {
    const cr = critsOf(d), live = l.filter(x => vst(x) !== 'out');
    const bestOf = (get, better) => { if (!better) return null; const v = live.map(get).filter(n => !isNaN(n)); if (v.length < 2) return null; return better === 'low' ? Math.min(...v) : Math.max(...v); };
    const row = (label, cell, get, better) => { const b = bestOf(get || (() => NaN), better);
      return `<tr><th scope="row">${label}${better ? `<small>${better === 'low' ? '↓ 낮을수록' : '↑ 높을수록'}</small>` : ''}</th>${l.map(x => { const v = get ? get(x) : NaN;
        return `<td class="${b != null && v === b && vst(x) !== 'out' ? 'best' : ''}">${cell(x)}</td>`; }).join('')}</tr>`; };
    return `<div class="vtwrap"><table class="vtable"><thead><tr><th></th>${l.map(x => `<th class="vs-${vst(x)}">${safeImg(x.photo) ? `<img src="${P.esc(safeImg(x.photo))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<b>${P.esc(x.name)}</b></th>`).join('')}</tr></thead><tbody>
      ${row('상태', x => `<span class="vstag vs-${vst(x)}">${VST[vst(x)]}</span>`)}
      ${row('견적', x => x.price ? sym() + money(x.price) : '<span class="empty">-</span>', x => num(x.price), 'low')}
      ${row('평균 별점', x => avg(x) ? '★ ' + avg(x).toFixed(1) : '-', x => avg(x) || NaN, 'high')}
      ${row('Justin', x => '★'.repeat(rates(x).justin || 0) || '-')}
      ${row('Heeju', x => '★'.repeat(rates(x).heeju || 0) || '-')}
      ${cr.map(c => row(P.esc(c.name), x => P.esc((x.vals || {})[c.id] || '') || '<span class="empty">-</span>', c.num || c.better ? x => num((x.vals || {})[c.id]) : null, c.better)).join('')}
      ${row('장점', x => P.esc(x.pros || '') || '-')}
      ${row('단점', x => P.esc(x.cons || '') || '-')}
      ${row('상담일', x => x.meetDate ? P.esc(P.label(x.meetDate)) : '-')}
      ${row('링크', x => safeLink(x.link) ? `<a href="${P.esc(safeLink(x.link))}" target="_blank" rel="noopener">열기</a>` : '-')}
      ${row('', x => vst(x) === 'chosen' ? '<span class="vstag vs-chosen">확정</span>' : `<button class="btn sm" data-vchoose="${P.esc(x.id)}">확정</button>`)}
    </tbody></table></div><p class="empty">초록색 칸이 그 기준에서 가장 좋은 값이에요(탈락 후보 제외). 값은 카드 보기에서 고칠 수 있어요.</p>`;
  }

  function critEditor(d) {
    const cr = critsOf(d);
    return `<div class="card critbox"><h3>비교 기준 · ${P.esc(d.name)}</h3>
      ${cr.map(c => `<div class="srow"><input data-cset="${P.esc(d.id)}:${P.esc(c.id)}:name" value="${P.esc(c.name)}" aria-label="기준 이름">
        <select data-cset="${P.esc(d.id)}:${P.esc(c.id)}:better" aria-label="좋은 쪽"><option value="" ${!c.better ? 'selected' : ''}>비교 안 함</option><option value="low" ${c.better === 'low' ? 'selected' : ''}>낮을수록 좋음</option><option value="high" ${c.better === 'high' ? 'selected' : ''}>높을수록 좋음</option></select>
        <button class="x" data-cdelc="${P.esc(d.id)}:${P.esc(c.id)}" aria-label="기준 삭제">×</button></div>`).join('') || '<p class="empty">기준이 없어요</p>'}
      <form class="add" data-cadd="${P.esc(d.id)}"><input name="name" placeholder="기준 추가 (예: 주차)" required><button class="btn">추가</button></form></div>`;
  }
  const saveCrit = (d, cr) => P.save('wdecisions', { ...d, criteria: cr });

  function vendors() {
    const all = P.S.wvendors.filter(x => passF(x, 'wvendors')), d = P.S.wdecisions.find(x => x.id === decF);
    const l = all.filter(x => showOut || vst(x) !== 'out').sort((a, b) => (vst(b) === 'chosen') - (vst(a) === 'chosen') || avg(b) - avg(a));
    const outN = all.length - all.filter(x => vst(x) !== 'out').length;
    const tools = `<div class="vtools">${d ? `<div class="seg mini"><button type="button" data-vview="table" aria-pressed="${vview === 'table'}">표로 비교</button><button type="button" data-vview="cards" aria-pressed="${vview === 'cards'}">카드</button></div>
        <button class="ghost" data-critedit aria-pressed="${critEdit}">비교 기준 편집</button>` : '<small class="empty">위에서 결정 항목을 고르면 후보를 표로 나란히 비교할 수 있어요.</small>'}
      ${outN ? `<label class="ck"><input type="checkbox" data-vshowout ${showOut ? 'checked' : ''}> 탈락 ${outN}개 보기</label>` : ''}</div>`;
    const add = `<div class="card" style="margin-bottom:14px"><h3>후보 추가</h3><form class="add" data-wform="wvendors">
      <input type="text" name="name" placeholder="업체·장소 이름" aria-label="이름" required>
      <input type="number" name="price" placeholder="견적 금액 ${sym()}" aria-label="견적 금액" min="0" step="0.01">
      <input type="url" name="link" placeholder="링크 https://" aria-label="링크">
      <input type="url" name="photo" placeholder="사진 URL (선택)" aria-label="사진 URL">${decField()}<button class="btn">추가</button></form></div>`;
    let body;
    if (d) body = (critEdit ? critEditor(d) : '') + (l.length ? (vview === 'table' ? vtable(l, d) : `<div class="wcards">${l.map(x => vcard(x, d)).join('')}</div>`) : '<p class="empty">이 결정 항목의 후보가 아직 없어요.</p>');
    else {
      const groups = [...decs().map(dd => [dd, l.filter(x => decOf(x, 'wvendors') === dd.id)]), [null, l.filter(x => !decName(decOf(x, 'wvendors')))]].filter(([, g]) => g.length);
      body = groups.map(([dd, g]) => `<h3 class="wfield">${dd ? P.esc(dd.name) : '미분류'} <small class="empty">후보 ${g.length}곳</small>${dd ? `<button class="linkb" data-vcompare="${P.esc(dd.id)}">나란히 비교 →</button>` : ''}</h3>
        <div class="wcards">${g.map(x => vcard(x, dd)).join('')}</div>`).join('') || '<p class="empty">장소, 사진 작가 등 알아본 곳을 추가하면 결정 항목별로 나란히 비교할 수 있어요.</p>';
    }
    return add + tools + body;
  }

  // 확정: 결정 항목 확정 → 다른 후보 탈락할지 묻기 → 예산 항목 만들기(견적 금액)
  function choose(x) {
    const did = decOf(x, 'wvendors'), d = P.S.wdecisions.find(y => y.id === did);
    P.save('wvendors', { ...x, vstatus: 'chosen', chosen: true });
    if (d) P.save('wdecisions', { ...d, status: 'done', statusManual: true, memo: d.memo || x.name });
    const others = P.S.wvendors.filter(y => y.id !== x.id && did && decOf(y, 'wvendors') === did && !['out', 'chosen'].includes(vst(y)));
    if (others.length && confirm(`같은 결정 항목의 다른 후보 ${others.length}개(${others.map(y => y.name).join(', ')})를 탈락으로 바꿀까요?`))
      others.forEach(y => P.save('wvendors', { ...y, vstatus: 'out', chosen: false }));
    const bid = 'vb-' + x.id;
    if (!P.S.wbudget.some(y => y.id === bid))
      P.save('wbudget', { id: bid, item: (d ? d.name + ' · ' : '') + x.name, dec: did || '', vendor: x.id, quoteC: toC(x.price), planC: 0, actualC: 0, pays: [], by: P.me(), at: Date.now() });
    P.status?.(`"${x.name}" 확정! 예산 탭에 항목을 만들었어요.`);
  }
  // 캘린더용: 상담 예정일 (탈락 제외)
  const meets = () => (P ? P.S.wvendors : []).filter(x => x.meetDate && vst(x) !== 'out');

  /* ---- 당일 타임라인 ----
     wtimeline/{id}: { start:'HH:MM', dur(분), title, place, who(justin|heeju|both|vendor|other), whoName, vendor(예산 항목 id), note, bring }
     종료 시간은 저장하지 않고 시작 + 소요 시간으로 계산. wcontacts/{id}: { name, role, phone }
     "지금"은 기기 시간대와 상관없이 America/Los_Angeles 시계로 계산 */
  const TZ = 'America/Los_Angeles';
  const laNow = () => { const o = {}; new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).forEach(x => o[x.type] = x.value); return { date: `${o.year}-${o.month}-${o.day}`, min: (+o.hour % 24) * 60 + +o.minute }; };
  const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const fromMin = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const t12 = t => { const m = toMin(t), h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
  const WHO = { justin: 'Justin', heeju: 'Heeju', both: '우리', vendor: '업체', other: '가족·친구' };
  const TL_DEF = [['09:00', 120, '헤어·메이크업', 'heeju', '', '', '드레스, 액세서리, 베일'], ['10:00', 60, '신랑 준비', 'justin', '', '', '턱시도, 반지'],
    ['11:00', 30, '퍼스트룩 촬영', 'both'], ['11:30', 30, '가족 사진', 'other', '양가 가족'], ['12:00', 30, '하객 도착 · 안내', 'other', '안내 도와줄 친구', '', '방명록, 펜'],
    ['12:30', 30, '본식', 'both', '', '', '반지, 서약서'], ['13:00', 20, '단체 사진', 'vendor'], ['13:20', 60, '식사', 'both'], ['14:20', 20, '축사 · 축가', 'other', '사회자'],
    ['14:40', 30, '케이크 · 게임', 'other', '사회자'], ['15:10', 20, '마무리 인사 · 답례품', 'both', '', '', '답례품'], ['15:30', 60, '정리 · 철수', 'other', '가족·친구']];
  let tlF = 'all', tlEdit = '';
  const tlSorted = () => [...P.S.wtimeline].sort((a, b) => toMin(a.start) - toMin(b.start) || (a.order || 0) - (b.order || 0));
  const tlPass = x => tlF === 'all' || (tlF === 'mine' ? x.who === P.me() || x.who === 'both' : x.who === tlF);
  const whoLabel = x => x.who === 'other' || x.who === 'vendor' ? (x.whoName || WHO[x.who]) : WHO[x.who] || '';
  const vendorOf = x => x.vendor ? P.S.wbudget.find(b => b.id === x.vendor) : null;
  const telHref = ph => 'tel:' + String(ph || '').replace(/[^\d+]/g, '');
  const contacts = () => [...P.S.wbudget.filter(b => b.contact && (b.contact.phone || b.contact.name || b.contact.email))
      .map(b => ({ name: b.contact.name || b.item, role: b.item, phone: b.contact.phone || '', email: b.contact.email || '', budget: b.id })),
    ...P.S.wcontacts.map(c => ({ ...c, own: true }))];
  const vline = v => v && v.contact ? `<span class="tlv">🏷️ ${P.esc(v.item)}${v.contact.name ? ' · ' + P.esc(v.contact.name) : ''}${v.contact.phone ? ` · <a href="${P.esc(telHref(v.contact.phone))}">${P.esc(v.contact.phone)}</a>` : ''}</span>` : v ? `<span class="tlv">🏷️ ${P.esc(v.item)}</span>` : '';

  function tlRow(x, now) {
    const st = toMin(x.start), en = st + (+x.dur || 0), cls = now ? (now.min >= st && now.min < en ? ' now' : en <= now.min ? ' past' : '') : '';
    const ed = tlEdit === x.id, id = P.esc(x.id);
    return `<div class="tl w-${P.esc(x.who || 'both')}${cls}" id="tl-${id}">
      <div class="tlt"><b>${t12(x.start)}</b><small>~${t12(fromMin(en))}</small><small>${+x.dur || 0}분</small></div>
      <div class="tlb"><div class="tlh"><b>${P.esc(x.title || '')}</b>${cls === ' now' ? '<span class="tlnow">지금</span>' : ''}
          ${window.Social ? `<button type="button" class="cbtn" data-thread="wtimeline/${id}" aria-label="댓글·반응">${Social.badge('wtimeline/' + x.id) || '<span class="cbadge none">💬</span>'}</button>` : ''}
          <button type="button" class="linkb" data-tledit="${id}" aria-expanded="${ed}">${ed ? '닫기' : '수정'}</button></div>
        <div class="tlm"><span class="tag ${P.esc(['justin', 'heeju', 'both'].includes(x.who) ? x.who : 'tw')}">${P.esc(whoLabel(x))}</span>${x.place ? `<span>📍 ${P.esc(x.place)}</span>` : ''}${vline(vendorOf(x))}</div>
        ${x.bring ? `<p class="tlbring">🎒 ${P.esc(x.bring)}</p>` : ''}${x.note ? `<p class="tlnote">${P.esc(x.note)}</p>` : ''}
        ${ed ? `<div class="tlform">
          <label><small>시작</small><input type="time" data-tl="${id}:start" value="${P.esc(x.start || '')}"></label>
          <label><small>소요(분)</small><input type="number" min="0" step="5" data-tl="${id}:dur" value="${+x.dur || 0}"></label>
          <label class="wide"><small>제목</small><input data-tl="${id}:title" value="${P.esc(x.title || '')}"></label>
          <label><small>장소</small><input data-tl="${id}:place" value="${P.esc(x.place || '')}"></label>
          <label><small>담당</small><select data-tl="${id}:who">${Object.entries(WHO).map(([k, n]) => `<option value="${k}" ${x.who === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          ${x.who === 'other' || x.who === 'vendor' ? `<label><small>${x.who === 'vendor' ? '업체 이름' : '이름'}</small><input data-tl="${id}:whoName" value="${P.esc(x.whoName || '')}" placeholder="${x.who === 'vendor' ? '예: 사진 작가' : '예: 이모, 민수'}"></label>` : ''}
          <label><small>연결된 업체 (예산 항목)</small><select data-tl="${id}:vendor"><option value="">없음</option>${P.S.wbudget.map(b => `<option value="${P.esc(b.id)}" ${x.vendor === b.id ? 'selected' : ''}>${P.esc(b.item)}${b.contact?.phone ? ' ☎' : ''}</option>`).join('')}</select></label>
          <label class="wide"><small>준비물</small><input data-tl="${id}:bring" value="${P.esc(x.bring || '')}" placeholder="쉼표로 구분"></label>
          <label class="wide"><small>메모</small><textarea rows="2" data-tl="${id}:note">${P.esc(x.note || '')}</textarea></label>
          <div class="wide tlfa"><button class="ghost del" data-tldel="${id}">이 항목 삭제</button><button class="btn" data-tledit="${id}">완료</button></div></div>` : ''}
      </div></div>`;
  }

  function tlPrint(l) {
    const wd = P.SET.weddingDate, cs = contacts();
    return `<div id="tl-print" aria-hidden="true"><h1>결혼식 당일 타임라인</h1><p>${wd ? P.esc(P.label(wd)) : ''}${tlF !== 'all' ? ' · ' + P.esc(tlF === 'mine' ? P.NAMES[P.me()] + ' + 우리' : WHO[tlF]) + ' 담당만' : ''}</p>
      <table><thead><tr><th>시간</th><th>일정</th><th>장소</th><th>담당</th><th>준비물 · 메모</th></tr></thead><tbody>
      ${l.map(x => `<tr><td>${t12(x.start)}–${t12(fromMin(toMin(x.start) + (+x.dur || 0)))}</td><td><b>${P.esc(x.title || '')}</b></td><td>${P.esc(x.place || '')}</td><td>${P.esc(whoLabel(x))}${vendorOf(x) ? '<br>' + P.esc(vendorOf(x).item) : ''}</td><td>${[x.bring && '준비물: ' + P.esc(x.bring), x.note && P.esc(x.note)].filter(Boolean).join('<br>')}</td></tr>`).join('')}
      </tbody></table>
      ${cs.length ? `<h2>당일 연락처</h2><table><tbody>${cs.map(c => `<tr><td><b>${P.esc(c.name)}</b></td><td>${P.esc(c.role || '')}</td><td>${P.esc(c.phone || '')}</td><td>${P.esc(c.email || '')}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }

  function timeline() {
    const all = tlSorted(), l = all.filter(tlPass), wd = P.SET.weddingDate, la = laNow(), today = wd && la.date === wd ? la : null;
    const cur = today && all.find(x => today.min >= toMin(x.start) && today.min < toMin(x.start) + (+x.dur || 0)), nxt = today && all.find(x => toMin(x.start) > today.min);
    const cs = contacts();
    const fbtn = (k, n) => `<button data-tlf="${k}" aria-pressed="${tlF === k}">${n}</button>`;
    return `${today ? `<div class="card tltoday"><small>오늘은 결혼식 날 · LA 시간 ${t12(fromMin(today.min))}</small>
        ${cur ? `<div><span class="tlnow">지금</span> <b>${P.esc(cur.title)}</b> <small>~${t12(fromMin(toMin(cur.start) + (+cur.dur || 0)))}</small></div>` : ''}
        ${nxt ? `<div>다음 · <b>${t12(nxt.start)} ${P.esc(nxt.title)}</b> <small>(${toMin(nxt.start) - today.min}분 뒤${nxt.place ? ' · 📍 ' + P.esc(nxt.place) : ''})</small></div>` : '<div>남은 일정이 없어요. 수고했어요!</div>'}</div>` : ''}
      <details class="card tlcon" ${cs.length ? 'open' : ''}><summary><h3>당일 연락처 <small class="empty">${cs.length}명</small></h3></summary>
        <div class="tlcl">${cs.map(c => `<div class="tlc"><div><b>${P.esc(c.name)}</b><small>${P.esc(c.role || '')}${c.budget ? ' · 예산 항목' : ''}</small></div>
          ${c.phone ? `<a class="btn sm tel" href="${P.esc(telHref(c.phone))}">📞 ${P.esc(c.phone)}</a>` : ''}${c.own ? `<button class="x" data-wdel="wcontacts:${P.esc(c.id)}" aria-label="연락처 삭제">×</button>` : ''}</div>`).join('') || '<p class="empty">예산 탭의 업체 연락처가 여기 자동으로 모여요. 도와줄 사람은 아래에서 직접 추가하세요.</p>'}</div>
        <form class="add" data-wform="wcontacts"><input name="name" placeholder="이름" aria-label="이름" required><input name="role" placeholder="역할 (예: 사회자)" aria-label="역할"><input type="tel" name="phone" placeholder="전화번호" aria-label="전화번호"><button class="btn">추가</button></form></details>
      <div class="tltools"><div class="filters">${fbtn('all', '전체')}${fbtn('mine', '내 할 일')}${fbtn('justin', 'Justin')}${fbtn('heeju', 'Heeju')}${fbtn('vendor', '업체')}${fbtn('other', '가족·친구')}</div>
        ${all.length ? '<button class="ghost" data-tlprint>🖨️ 인쇄용 보기</button>' : ''}</div>
      ${all.length ? `<div class="tllist">${l.map(x => tlRow(x, today)).join('') || '<p class="empty">이 담당자의 항목이 없어요</p>'}</div>`
        : `<div class="card"><p class="empty">아직 타임라인이 비어 있어요. 스몰웨딩 예시(준비 → 사진 → 하객 도착 → 본식 → 식사 → 축사 → 마무리)를 불러와서 고쳐 쓸 수 있어요.</p><button class="btn" data-tltemplate>스몰웨딩 예시 불러오기</button></div>`}
      <form class="card add tladd" data-wform="wtimeline"><input type="time" name="start" aria-label="시작 시간" required value="${all.length ? fromMin(toMin(all[all.length - 1].start) + (+all[all.length - 1].dur || 0)) : '12:00'}">
        <input type="number" name="dur" min="0" step="5" value="30" aria-label="소요 시간(분)"><input name="title" placeholder="일정 추가 (예: 입장 리허설)" aria-label="제목" required>
        <select name="who" aria-label="담당">${Object.entries(WHO).map(([k, n]) => `<option value="${k}" ${k === 'both' ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn">추가</button></form>
      ${tlPrint(l)}`;
  }

  // 시작/소요 시간이 바뀌면 뒤 항목을 같이 밀지 묻기
  function tlChange(x, k, v) {
    const before = tlSorted(), i = before.findIndex(y => y.id === x.id);
    const patch = { [k]: k === 'dur' ? Math.max(0, +v || 0) : v };
    let delta = 0;
    if (k === 'dur') delta = patch.dur - (+x.dur || 0);
    if (k === 'start' && v) delta = toMin(v) - toMin(x.start);
    P.save('wtimeline', { ...x, ...patch });
    const later = before.slice(i + 1);
    if (delta && later.length && confirm(`뒤에 있는 ${later.length}개 항목도 ${Math.abs(delta)}분 ${delta > 0 ? '뒤로' : '앞으로'} 밀까요?`))
      later.forEach(y => P.save('wtimeline', { ...y, start: fromMin(toMin(y.start) + delta) }));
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
    if (P.ready?.() && !P.SET.decSeed) seedDecs();
    if (P.ready?.()) migrate();
    const body = decOpen ? decDetail(decOpen) : '';
    root.innerHTML = head() + (body ? body : (sub === 'guests' || sub === 'timeline' ? '' : decFilter()) + ({ items, timeline, budget, vendors, guests, notes }[sub] || items)());
    if (decOpen && window.Social && document.querySelector('section[data-view=wedding].on')) Social.markSeen('wdecisions/' + decOpen);
    if (!bound) bind();
  }

  function bind() {
    bound = true;
    root.addEventListener('click', ev => {
      const tb = ev.target.closest('[data-tlf],[data-tledit],[data-tldel],[data-tltemplate],[data-tlprint]');
      if (tb) {
        if (tb.dataset.tlf) { tlF = tb.dataset.tlf; return render(P); }
        if (tb.dataset.tledit) { tlEdit = tlEdit === tb.dataset.tledit ? '' : tb.dataset.tledit; return render(P); }
        if (tb.dataset.tldel) { if (confirm('이 타임라인 항목을 삭제할까요?')) { P.remove('wtimeline', tb.dataset.tldel); tlEdit = ''; } return; }
        if (tb.hasAttribute('data-tltemplate')) { if (!P.S.wtimeline.length) TL_DEF.forEach(([start, dur, title, who, whoName = '', place = '', bring = ''], i) => P.save('wtimeline', { id: P.uid(), start, dur, title, who, whoName, place, bring, note: '', vendor: '', order: i, by: P.me(), at: Date.now() })); return; }
        if (tb.hasAttribute('data-tlprint')) {
          // 인쇄용 한 장을 body 바로 아래에 복사해 두고 그것만 인쇄 (빈 페이지 방지)
          let sh = document.getElementById('print-sheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'print-sheet'; document.body.appendChild(sh); }
          sh.innerHTML = document.getElementById('tl-print').innerHTML;
          document.body.classList.add('print-tl'); setTimeout(() => window.print(), 50); return; }
      }
      const t = ev.target, b = k => t.closest('[' + k + ']');
      if (b('data-wsub')) { sub = b('data-wsub').dataset.wsub; decOpen = ''; return render(P); }
      if (b('data-dopen')) { decOpen = b('data-dopen').dataset.dopen; render(P); return root.scrollIntoView({ block: 'start' }); }
      if (b('data-dclose')) { decOpen = ''; return render(P); }
      if (b('data-dgo')) { const id = decOpen; sub = b('data-dgo').dataset.dgo; decF = id; decOpen = ''; return render(P); }
      if (b('data-dhid')) { showHidden = !showHidden; return render(P); }
      if (b('data-decf-clear')) { decF = 'all'; return render(P); }
      if (b('data-dstat')) { const [id, k] = b('data-dstat').dataset.dstat.split(':'), d = P.S.wdecisions.find(x => x.id === id); if (d) P.save('wdecisions', { ...d, status: k, statusManual: true }); return; }
      if (b('data-dauto')) { const d = P.S.wdecisions.find(x => x.id === b('data-dauto').dataset.dauto); if (d) P.save('wdecisions', { ...d, statusManual: false }); return; }
      if (b('data-iview')) { iview = b('data-iview').dataset.iview; return render(P); }
      if (b('data-dhide')) { const d = P.S.wdecisions.find(x => x.id === b('data-dhide').dataset.dhide); if (d) P.save('wdecisions', { ...d, hidden: !d.hidden }); return; }
      if (b('data-dmove')) {
        const [id, dir] = b('data-dmove').dataset.dmove.split(':'), l = decs(), i = l.findIndex(x => x.id === id), j = i + +dir;
        if (i < 0 || j < 0 || j >= l.length) return;
        [l[i], l[j]] = [l[j], l[i]];
        l.forEach((d, k) => { if (d.order !== k) P.save('wdecisions', { ...d, order: k }); });
        return;
      }
      if (b('data-wtemplate')) {
        // 같은 이름의 준비 항목이 있으면 건너뛰고 없는 것만 시점과 함께 추가 (id 고정: 두 번 눌러도 중복 안 생김)
        const norm = v => String(v || '').replace(/\s/g, '').toLowerCase(), have = new Set(P.S.witems.map(x => norm(x.text)));
        let n = 0;
        Object.entries(TEMPLATE).forEach(([period, l], pi) => l.forEach((text, i) => { if (have.has(norm(text))) return; n++;
          P.save('witems', { id: `tpl-${pi}-${i}`, part: 'prep', text, q: '', note: '', status: 'todo', owner: 'both', order: pi * 10 + i, period, due: autoDue(period, P.SET.weddingDate), dueManual: false, by: P.me(), at: Date.now() }); }));
        P.status(n ? `예시 항목 ${n}개를 '기타 준비'에 추가했어요.` : '예시 항목이 이미 모두 있어요.');
        return;
      }
      if (b('data-wdel')) { const [col, id] = b('data-wdel').dataset.wdel.split(':'); return P.remove(col, id); }
      if (b('data-bpadd')) { const x = P.S.wbudget.find(y => y.id === b('data-bpadd').dataset.bpadd); if (x) updPays(x, l => [...l, { id: 'p' + Date.now().toString(36), kind: l.length ? 'bal' : 'dep', amtC: 0, date: '', paid: false, payer: '' }]); return; }
      if (b('data-bpdel')) { const [id, pid] = b('data-bpdel').dataset.bpdel.split(':'), x = P.S.wbudget.find(y => y.id === id); if (x) updPays(x, l => l.filter(y => y.id !== pid)); return; }
      if (b('data-vchoose')) { const x = P.S.wvendors.find(y => y.id === b('data-vchoose').dataset.vchoose); if (x) choose(x); return; }
      if (b('data-vunchoose')) { const x = P.S.wvendors.find(y => y.id === b('data-vunchoose').dataset.vunchoose); if (!x) return;
        P.save('wvendors', { ...x, vstatus: 'look', chosen: false }); const d = P.S.wdecisions.find(y => y.id === decOf(x, 'wvendors'));
        if (d && decStatus(d) === 'done') P.save('wdecisions', { ...d, status: 'compare', statusManual: false }); return; }
      if (b('data-vrate')) { const [id, n] = b('data-vrate').dataset.vrate.split(':'), x = P.S.wvendors.find(y => y.id === id); if (!x) return;
        const rs = { ...rates(x) }; rs[P.me()] = rs[P.me()] === +n ? 0 : +n; return P.save('wvendors', { ...x, rates: rs }); }
      if (b('data-vview')) { vview = b('data-vview').dataset.vview; return render(P); }
      if (b('data-critedit')) { critEdit = !critEdit; return render(P); }
      if (b('data-vcompare')) { decF = b('data-vcompare').dataset.vcompare; vview = 'table'; return render(P); }
      if (b('data-cdelc')) { const [did, cid] = b('data-cdelc').dataset.cdelc.split(':'), d = P.S.wdecisions.find(y => y.id === did); if (d) saveCrit(d, critsOf(d).filter(c => c.id !== cid)); return; }
    });
    root.addEventListener('change', ev => {
      const t = ev.target;
      if (t.dataset.tl) { const [id, k] = t.dataset.tl.split(':'), x = P.S.wtimeline.find(y => y.id === id); if (!x) return;
        if (k === 'start' || k === 'dur') return tlChange(x, k, t.value);
        return P.save('wtimeline', { ...x, [k]: k === 'title' ? (t.value.trim() || x.title) : t.value.trim() }); }
      if (t.matches('[data-decf]')) { decF = t.value; return render(P); }
      if (t.matches('[data-btotal]')) return P.saveSettings({ wTotalC: toC(t.value) });
      if (t.dataset.bamode || t.dataset.baval) { const id = t.dataset.bamode || t.dataset.baval, d = P.S.wdecisions.find(y => y.id === id); if (!d) return;
        const a = { mode: 'amt', c: 0, pct: '', ...(d.alloc || {}) };
        if (t.dataset.bamode) { a.mode = t.value; } else if (a.mode === 'pct') a.pct = String(parseFloat(t.value) || ''); else a.c = toC(t.value);
        return P.save('wdecisions', { ...d, alloc: a }); }
      if (t.dataset.bamt) { const [id, k] = t.dataset.bamt.split(':'), x = P.S.wbudget.find(y => y.id === id); if (!x) return;
        // 처음 고칠 때 옛 값(est/actual/quote)을 새 필드로 함께 옮겨 둠
        return P.save('wbudget', { ...x, planC: planC(x), quoteC: quoteC(x), actualC: actualC(x), [k]: toC(t.value) }); }
      if (t.dataset.bset) { const [id, k] = t.dataset.bset.split(':'), x = P.S.wbudget.find(y => y.id === id); if (x) P.save('wbudget', { ...x, [k]: k === 'item' ? (t.value.trim() || x.item) : t.value.trim() }); return; }
      if (t.dataset.bc) { const [id, k] = t.dataset.bc.split(':'), x = P.S.wbudget.find(y => y.id === id); if (x) P.save('wbudget', { ...x, contact: { ...(x.contact || {}), [k]: t.value.trim() } }); return; }
      if (t.dataset.bpay) { const [id, pid, k] = t.dataset.bpay.split(':'), x = P.S.wbudget.find(y => y.id === id); if (!x) return;
        return updPays(x, l => l.map(y => y.id === pid ? { ...y, [k]: k === 'paid' ? t.checked : k === 'amtC' ? toC(t.value) : t.value } : y)); }
      if (t.matches('[data-vshowout]')) { showOut = t.checked; return render(P); }
      if (t.dataset.vset) { const [id, k] = t.dataset.vset.split(':'), x = P.S.wvendors.find(y => y.id === id); if (!x) return;
        const v = t.value.trim(), patch = { [k]: v };
        if (k === 'vstatus') patch.chosen = v === 'chosen';
        return P.save('wvendors', { ...x, ...patch }); }
      if (t.dataset.vval) { const [id, cid] = t.dataset.vval.split(':'), x = P.S.wvendors.find(y => y.id === id); if (x) P.save('wvendors', { ...x, vals: { ...(x.vals || {}), [cid]: t.value.trim() } }); return; }
      if (t.dataset.cset) { const [did, cid, k] = t.dataset.cset.split(':'), d = P.S.wdecisions.find(y => y.id === did); if (!d) return;
        saveCrit(d, critsOf(d).map(c => c.id === cid ? { ...c, [k]: k === 'name' ? (t.value.trim() || c.name) : t.value, ...(k === 'better' && t.value ? { num: true } : {}) } : c)); return; }
      if (t.dataset.wdec) { const [col, id] = t.dataset.wdec.split(':'), x = P.S[col].find(y => y.id === id); if (x) P.save(col, { ...x, dec: t.value }); return; }
      if (t.dataset.dset) { const [id, k] = t.dataset.dset.split(':'), d = P.S.wdecisions.find(x => x.id === id); if (d) P.save('wdecisions', { ...d, [k]: k === 'name' ? (t.value.trim() || d.name) : t.value.trim() }); return; }
      if (t.id === 'w-date') { P.saveSettings({ weddingDate: t.value }); return recalc(t.value); }
      if (t.dataset.widue) { const x = P.S.witems.find(y => y.id === t.dataset.widue); if (!x) return;
        return P.save('witems', t.value ? { ...x, due: t.value, dueManual: true } : { ...x, due: autoDue(x.period, P.SET.weddingDate), dueManual: false }); }
      if (t.dataset.wiper) { const x = P.S.witems.find(y => y.id === t.dataset.wiper); if (!x) return;
        const period = t.value, keep = manual(x) && x.due;
        return P.save('witems', { ...x, period, ...(keep ? {} : { due: autoDue(period, P.SET.weddingDate), dueManual: false }) }); }
      if (t.dataset.wpay) { const [id, k] = t.dataset.wpay.split(':'), x = P.S.wbudget.find(y => y.id === id); if (x) P.save('wbudget', { ...x, [k]: t.value.trim() }); return; }
      if (t.dataset.wist) { const x = P.S.witems.find(y => y.id === t.dataset.wist); if (x) P.save('witems', { ...x, status: t.value, doneAt: t.value === 'done' ? (x.doneAt || Date.now()) : null }); }
      if (t.dataset.wimemo) { const x = P.S.witems.find(y => y.id === t.dataset.wimemo); if (x) P.save('witems', { ...x, note: t.value.trim() }); }
      if (t.dataset.wstatus) { const x = P.S.wguests.find(y => y.id === t.dataset.wstatus); if (x) P.save('wguests', { ...x, status: t.value }); }
    });
    root.addEventListener('toggle', ev => { const d = ev.target; if (d.dataset?.bmore) d.open ? bOpen.add(d.dataset.bmore) : bOpen.delete(d.dataset.bmore); }, true);
    root.addEventListener('submit', ev => {
      const ca = ev.target.closest('[data-cadd]');
      if (ca) { ev.preventDefault(); const d = P.S.wdecisions.find(y => y.id === ca.dataset.cadd), name = ca.name.value.trim(); if (d && name) saveCrit(d, [...critsOf(d), { id: 'c' + Date.now().toString(36), name, better: '', num: false }]); return; }
      const f = ev.target.closest('[data-wform]'); if (!f) return;
      ev.preventDefault();
      const item = { id: P.uid(), by: P.me(), at: Date.now() };
      new FormData(f).forEach((v, k) => item[k] = String(v).trim());
      if (f.dataset.wform === 'witems') { item.status = 'todo'; item.owner = 'both'; if (item.period) { item.due = autoDue(item.period, P.SET.weddingDate); item.dueManual = false; } else delete item.period; }
      if (f.dataset.wform === 'wtimeline') Object.assign(item, { dur: Math.max(0, +item.dur || 0), place: '', whoName: '', vendor: '', note: '', bring: '', order: P.S.wtimeline.length });
      if (f.dataset.wform === 'wbudget') { item.planC = toC(item.plan); delete item.plan; Object.assign(item, { quoteC: 0, actualC: 0, pays: [] }); }
      if (f.dataset.wform === 'wvendors') Object.assign(item, { vstatus: 'look', rates: {}, vals: {} });
      if (f.dataset.wform === 'wdecisions') Object.assign(item, { status: 'todo', owner: 'both', due: '', memo: '', hidden: false, order: P.S.wdecisions.length });
      P.save(f.dataset.wform, item);
    });
  }

  const go = k => { if (k.startsWith('dec:')) { decOpen = k.slice(4); return; } decOpen = ''; if (k === 'check') k = 'items'; if (SUBS.some(s => s[0] === k)) sub = k; };
  // 캘린더용: 결정 기한 (확정·숨김 제외)
  const decDues = () => (P ? P.S.wdecisions : []).filter(d => d.due && decStatus(d) !== 'done' && !d.hidden);
  addEventListener('afterprint', () => document.body.classList.remove('print-tl'));
  // 결혼식 당일: 타임라인을 보고 있으면 1분마다 "지금" 갱신
  setInterval(() => { if (P && sub === 'timeline' && !decOpen && document.querySelector('section[data-view=wedding].on') && P.SET.weddingDate === laNow().date && !root.contains(document.activeElement)) render(P); }, 60000);
  return { cols, render, go, decDues, meets, payDues };
})();
