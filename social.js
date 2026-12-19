/* 댓글 · 이모지 반응 공용 컴포넌트
   아무 항목에나 붙일 수 있음. target = '컬렉션/문서ID' (예: 'events/abc', 'todos/xyz', 'wvendors/v1')
   저장 위치:
   - comments/{id}   : { target, tcol, tid, text, by, email, at, editedAt }
   - reactions/{id}  : { target, tcol, tid, emoji, by, email, at }   (한 사람의 이모지 하나 = 문서 하나 → 동시에 눌러도 안 덮어씀)
   - seen/{사람}      : { m: { [target]: 마지막으로 본 시간 } }
   index.html 의 공용 도구(P)를 사용한다. */
window.Social = (() => {
  const cols = ['comments', 'reactions', 'seen'];
  const EMOJI = ['❤️', '👍', '😂', '😮', '🙏', '✅'];
  let P, bound = false;
  const picking = new Set(), editing = new Set(), pend = {};

  // 보안 규칙에서 원래 항목이 있는지 확인하려고 컬렉션/문서ID를 따로도 저장
  const tparts = t => { const [tcol, tid] = t.split('/'); return { tcol, tid }; };
  const rid = (target, i, who) => target.replace(/\//g, '~') + '~' + i + '~' + who;
  const comments = t => P.S.comments.filter(c => c.target === t).sort((a, b) => (a.at || 0) - (b.at || 0));
  const reacts = t => P.S.reactions.filter(r => r.target === t);
  const seenAt = t => (P.S.seen.find(s => s.id === P.me())?.m || {})[t] || 0;
  const mine = c => P.email() ? c.email === P.email() : c.by === P.me();
  const unread = t => comments(t).some(c => c.by !== P.me() && (c.at || 0) > seenAt(t));

  function ago(ms) {
    const s = (Date.now() - ms) / 1000;
    if (s < 60) return '방금';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 7 * 86400) return Math.floor(s / 86400) + '일 전';
    return P.label(P.ymd(new Date(ms)));
  }

  // 목록용 💬 배지 (댓글 없으면 빈 문자열). 상대 새 댓글을 아직 안 봤으면 점 표시
  function badge(t) {
    const n = comments(t).length; if (!n) return '';
    const u = unread(t);
    return `<span class="cbadge${u ? ' new' : ''}" title="댓글 ${n}개${u ? ' · 새 댓글' : ''}">💬 ${n}</span>`;
  }

  // 반응 줄: 누른 이모지 칩 + 추가 버튼
  function bar(t) {
    const rs = reacts(t), open = picking.has(t);
    const chips = EMOJI.map((e, i) => {
      const who = rs.filter(r => r.emoji === e); if (!who.length) return '';
      const names = who.map(r => P.NAMES[r.by] || r.by).join(', ');
      return `<button type="button" class="rchip${who.some(r => r.by === P.me()) ? ' on' : ''}" data-react="${P.esc(t)}|${i}" data-who="${P.esc(e + ' ' + names)}" title="${P.esc(names)}" aria-label="${e} ${who.length}개: ${P.esc(names)}">${e}<b>${who.length}</b></button>`;
    }).join('');
    const pick = open ? `<span class="rpick">${EMOJI.map((e, i) => `<button type="button" data-react="${P.esc(t)}|${i}" aria-label="${e} 반응">${e}</button>`).join('')}</span>` : '';
    return `<div class="rbar">${chips}<button type="button" class="radd" data-rpick="${P.esc(t)}" aria-expanded="${open}" aria-label="반응 추가">${open ? '×' : '☺︎+'}</button>${pick}</div>`;
  }

  function item(c) {
    const own = mine(c), ed = editing.has(c.id);
    return `<div class="cmt ${P.esc(c.by)}"><div class="chead"><span class="tag ${P.esc(c.by)}">${P.NAMES[c.by] || ''}</span>
        <small title="${P.esc(new Date(c.at || 0).toLocaleString())}">${ago(c.at || 0)}${c.editedAt ? ' (수정됨)' : ''}</small>
        ${own && !ed ? `<span class="cown"><button type="button" class="linkb" data-cedit="${P.esc(c.id)}">수정</button><button type="button" class="linkb del" data-cdel="${P.esc(c.id)}">삭제</button></span>` : ''}</div>
      ${ed ? `<form class="cform" data-cupd="${P.esc(c.id)}"><textarea name="text" rows="2" required aria-label="댓글 수정">${P.esc(c.text)}</textarea>
          <div class="cbtns"><button type="button" class="ghost" data-cedit="${P.esc(c.id)}">취소</button><button class="btn">저장</button></div></form>`
        : `<p class="ctext">${P.esc(c.text).replace(/\n/g, '<br>')}</p>`}
      ${bar('comments/' + c.id)}</div>`;
  }

  // 항목 아래에 붙이는 전체 스레드 (반응 + 댓글 + 입력)
  function thread(t) {
    const l = comments(t);
    return `<div class="social" data-thread-of="${P.esc(t)}">${bar(t)}
      <div class="clist">${l.map(item).join('') || '<p class="empty">아직 댓글이 없어요</p>'}</div>
      <form class="cform" data-cnew="${P.esc(t)}"><textarea name="text" rows="2" placeholder="${P.NAMES[P.me()]}(으)로 댓글 남기기 (Enter 보내기 · Shift+Enter 줄바꿈)" aria-label="댓글" required></textarea>
        <div class="cbtns"><button class="btn">보내기</button></div></form></div>`;
  }

  // 화면에 보이는 스레드는 본 것으로 기록 (상대 새 댓글이 있을 때만 저장 → 무한 저장 방지)
  function markSeen(t) {
    const last = comments(t).filter(c => c.by !== P.me()).reduce((m, c) => Math.max(m, c.at || 0), 0);
    if (!last || last <= Math.max(seenAt(t), pend[t] || 0)) return;
    pend[t] = last;
    const doc = P.S.seen.find(s => s.id === P.me()) || { id: P.me(), m: {} };
    P.save('seen', { ...doc, m: { ...doc.m, [t]: last } });
  }

  // 항목이 지워지면 그 댓글·반응도 정리 (댓글에 달린 반응까지)
  function cleanup(t) {
    reacts(t).forEach(r => P.remove('reactions', r.id));
    comments(t).forEach(delComment);
  }

  // 댓글을 먼저 지운 뒤 그 댓글에 달린 반응을 정리 (상대 반응도 지울 수 있게)
  function delComment(c) {
    const rs = reacts('comments/' + c.id);
    Promise.resolve(P.remove('comments', c.id)).then(() => rs.forEach(r => P.remove('reactions', r.id)));
  }
  function toggle(t, i) {
    const id = rid(t, i, P.me());
    if (P.S.reactions.some(r => r.id === id)) return P.remove('reactions', id);
    P.save('reactions', { id, target: t, ...tparts(t), emoji: EMOJI[i], by: P.me(), email: P.email(), at: Date.now() });
  }

  let tip;
  function showWho(el) {
    if (!el.dataset.who) return;
    tip ??= Object.assign(document.createElement('div'), { className: 'rwho', role: 'status' });
    document.body.appendChild(tip);
    tip.textContent = el.dataset.who;
    const r = el.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - 220, r.left)) + 'px';
    tip.style.top = (r.top + scrollY - 40) + 'px';
    tip.hidden = false; clearTimeout(tip.t); tip.t = setTimeout(() => tip.hidden = true, 2200);
  }

  function bind() {
    bound = true;
    let press, longFired = false;
    // 길게 누르면 누가 눌렀는지 보여줌 (짧게 누르면 반응 토글)
    document.addEventListener('pointerdown', e => {
      const c = e.target.closest('.rchip'); if (!c) return;
      longFired = false; press = setTimeout(() => { longFired = true; showWho(c); }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => document.addEventListener(k, () => clearTimeout(press), true));
    document.addEventListener('contextmenu', e => { if (e.target.closest('.rchip')) e.preventDefault(); });
    document.addEventListener('click', e => {
      const t = e.target;
      const rc = t.closest('[data-react]');
      if (rc) { e.preventDefault(); if (longFired) { longFired = false; return; } const [tg, i] = rc.dataset.react.split('|'); picking.delete(tg); toggle(tg, +i); return P.render(); }
      const rp = t.closest('[data-rpick]'); if (rp) { const tg = rp.dataset.rpick; picking.has(tg) ? picking.delete(tg) : picking.add(tg); return P.render(); }
      const ce = t.closest('[data-cedit]'); if (ce) { const id = ce.dataset.cedit; editing.has(id) ? editing.delete(id) : editing.add(id); return P.render(); }
      const cd = t.closest('[data-cdel]'); if (cd) {
        const c = P.S.comments.find(x => x.id === cd.dataset.cdel);
        if (c && mine(c) && confirm('이 댓글을 삭제할까요?')) delComment(c);
      }
    });
    document.addEventListener('mouseover', e => { const c = e.target.closest('.rchip'); if (c && matchMedia('(hover:hover)').matches) showWho(c); });
    document.addEventListener('submit', e => {
      const f = e.target; const nw = f.dataset.cnew, up = f.dataset.cupd; if (!nw && !up) return;
      e.preventDefault();
      const text = f.text.value.trim(); if (!text) return;
      f.reset(); // 저장하면서 다시 그릴 때 입력이 남지 않게 먼저 비움
      if (nw) P.save('comments', { id: P.uid(), target: nw, ...tparts(nw), text, by: P.me(), email: P.email(), at: Date.now() });
      else { const c = P.S.comments.find(x => x.id === up); if (c && mine(c)) P.save('comments', { ...c, text, editedAt: Date.now() }); editing.delete(up); }
    });
    // Enter = 보내기, Shift+Enter = 줄바꿈 (한글 조합 중 Enter는 무시)
    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || !e.target.matches('.cform textarea')) return;
      e.preventDefault(); e.target.form.requestSubmit();
    });
  }

  function init(p) { P = p; if (!bound) bind(); }
  return { cols, init, thread, bar, badge, markSeen, cleanup, count: t => comments(t).length };
})();
