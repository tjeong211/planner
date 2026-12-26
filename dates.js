/* Dates Map: 데이트 장소 지도 + 방문별 사진 저장소 (두 사람 공용)
   저장 위치 (Firestore, 두 사람만 읽기·쓰기):
   - dplaces/{id} : { name, addr, city, lat, lng, cat, wish, memo, by, at }            ← 실시간 구독
   - dvisits/{id} : { place, date, rating(1-5), memo, photos:[{id,w,h}], cover, coverOf, by, at } ← 실시간 구독
   - dthumbs/{id} : { visit, data }   작은 사진(긴 쪽 400px)   ← 필요할 때만 읽음
   - dphotos/{id} : { visit, data, w, h } 큰 사진(긴 쪽 1600px, 900KB 이하) ← 사진을 크게 볼 때만 읽음
   사진은 올릴 때 이 기기에서 줄여서 저장 (원본은 폰에 그대로). 공개 저장소(코드)에는 아무것도 안 남음.
   지도: Leaflet + OpenFreeMap 벡터 지도(Apple 지도 느낌으로 다시 칠함, 안 되면 OpenStreetMap) (탭을 처음 열 때 불러옴). 장소 검색: OpenStreetMap Nominatim (검색 버튼 누를 때만). */
window.Dates = (() => {
  const cols = ['dplaces', 'dvisits'];
  const CATS = [['food', '식당', '🍽️'], ['cafe', '카페', '☕'], ['trip', '여행', '✈️'], ['park', '공원', '🌳'], ['culture', '문화', '🎭'], ['etc', '기타', '📍']];
  const catOf = id => CATS.find(c => c[0] === id) || CATS[5];
  // Apple 지도 느낌 핀: 종류별 색 동그라미 + 흰 아이콘 + 작은 꼬리
  const PINC = { food: '#ff9500', cafe: '#a2845e', trip: '#007aff', park: '#34c759', culture: '#af52de', etc: '#ff2d55', wish: '#ffcc00', pick: '#ff3b30' };
  const GLYPH = {
    food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2-3 6s1 4 3 4v8"/>',
    cafe: '<path d="M4 9h12v4a6 6 0 0 1-6 6 6 6 0 0 1-6-6V9ZM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M12 3.5v2.5"/>',
    trip: '<path class="f" d="M21 15.5 13.5 11V5a1.5 1.5 0 0 0-3 0v6L3 15.5V17l7.5-2.5V19L8 20.5V22l4-1 4 1v-1.5L13.5 19v-4.5L21 17z"/>',
    park: '<path class="f" d="M12 2.5 6.5 10.5h3l-4 6h13l-4-6h3z"/><path d="M12 16.5V22"/>',
    culture: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7ZM14 7v10" stroke-dasharray="2 2"/>',
    etc: '<path class="f" d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    wish: '<path class="f" d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    pick: '<circle class="f" cx="12" cy="12" r="4"/>'
  };
  const pinHtml = k => `<div class="dm-pin" style="--c:${PINC[k] || PINC.etc}"><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k] || GLYPH.etc}</svg></div>`;
  const PIN = { iconSize: [36, 46], iconAnchor: [18, 46], popupAnchor: [0, -44] }, PHOTO = { iconSize: [50, 60], iconAnchor: [25, 60], popupAnchor: [0, -58] };
  const LA = [34.05, -118.24];
  const NOM = 'https://nominatim.openstreetmap.org/';
  let P, root, bound = false, view = 'map', show = 'all', cat = 'all';
  let L = null, leafP = null, map = null, tiles = null, tileDark = null, cluster = null, fitKey = '', mapFail = false;
  let F = null; // 열려 있는 추가·수정 폼 상태
  let openPid = null; // 열려 있는 장소 상세
  const thumbs = new Map(), fulls = new Map();
  const $ = id => document.getElementById(id);
  const esc = s => P.esc(s == null ? '' : String(s));
  const hearts = n => n ? '❤️'.repeat(n) + '<span class="dm-h0">' + '♡'.repeat(5 - n) + '</span>' : '';
  const places = () => P.S.dplaces || [];
  const visits = () => P.S.dvisits || [];
  const visitsOf = pid => visits().filter(v => v.place === pid).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const placeOf = id => places().find(p => p.id === id);
  const been = p => visits().some(v => v.place === p.id);
  const coverOf = pid => visitsOf(pid).find(v => v.cover)?.cover || '';
  const okImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';
  const label = d => d ? P.label(d) : '';
  const addDays = (ymd, n) => { const d = P.parse(ymd); d.setDate(d.getDate() + n); return P.ymd(d); };

  /* ---------- 사진 줄이기 · 사진 정보(EXIF) ---------- */
  async function decode(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch {
      return await new Promise((ok, no) => {
        const u = URL.createObjectURL(file), i = new Image();
        i.onload = () => ok(i); i.onerror = () => no(new Error('decode')); i.src = u;
      });
    }
  }
  const dims = s => [s.naturalWidth || s.width, s.naturalHeight || s.height];
  // 긴 쪽 max px JPEG, 글자 수 maxChars 이하가 될 때까지 품질·크기를 낮춤
  function jpeg(src, max, maxChars, q0 = 0.82) {
    let [w, h] = dims(src);
    for (let m = max; m >= 200; m = Math.round(m * 0.8)) {
      const k = Math.min(1, m / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); x.drawImage(src, 0, 0, cw, ch);
      for (const q of [q0, 0.72, 0.62, 0.5]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= maxChars) return { data: d, w: cw, h: ch }; }
    }
    throw new Error('too big');
  }
  async function shrink(file) {
    const src = await decode(file);
    const full = jpeg(src, 1600, 900000), thumb = jpeg(src, 400, 60000, 0.75), cover = jpeg(src, 240, 24000, 0.7);
    src.close?.();
    return { full, thumb: thumb.data, cover: cover.data };
  }
  function fromData(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }

  // JPEG의 촬영 날짜·위치 (없으면 null). 아이폰은 웹에 올릴 때 위치를 빼는 경우가 많음
  async function exif(file) {
    try {
      const b = new DataView(await file.slice(0, 196608).arrayBuffer());
      if (b.getUint16(0) !== 0xFFD8) return null;
      let o = 2;
      while (o + 4 < b.byteLength) {
        const mk = b.getUint16(o), len = b.getUint16(o + 2);
        if (mk === 0xFFE1 && b.getUint32(o + 4) === 0x45786966) return tiff(b, o + 10);
        if ((mk & 0xFF00) !== 0xFF00) break;
        o += 2 + len;
      }
    } catch {}
    return null;
  }
  function tiff(b, t) {
    const le = b.getUint16(t) === 0x4949, u16 = o => b.getUint16(o, le), u32 = o => b.getUint32(o, le);
    const ifd = off => { const out = {}, n = u16(t + off); for (let i = 0; i < n; i++) { const e = t + off + 2 + i * 12; out[u16(e)] = { type: u16(e + 2), cnt: u32(e + 4), val: e + 8 }; } return out; };
    const ptr = e => (e.type === 2 && e.cnt <= 4) || (e.type === 3 && e.cnt <= 2) ? e.val : t + u32(e.val);
    const str = e => { let s = '', p = ptr(e); for (let i = 0; i < e.cnt - 1; i++) s += String.fromCharCode(b.getUint8(p + i)); return s; };
    const rat3 = e => { const p = t + u32(e.val), r = i => u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
    const out = {}, i0 = ifd(u32(t + 4));
    if (i0[0x8769]) { const ex = ifd(u32(i0[0x8769].val)), d = ex[0x9003] || ex[0x9004]; if (d) { const m = /^(\d{4}):(\d\d):(\d\d)/.exec(str(d)); if (m) out.date = `${m[1]}-${m[2]}-${m[3]}`; } }
    if (i0[0x8825]) {
      const g = ifd(u32(i0[0x8825].val));
      if (g[2] && g[4]) {
        let lat = rat3(g[2]), lng = rat3(g[4]);
        if (g[1] && String.fromCharCode(b.getUint8(g[1].val)) === 'S') lat = -lat;
        if (g[3] && String.fromCharCode(b.getUint8(g[3].val)) === 'W') lng = -lng;
        if (isFinite(lat) && isFinite(lng) && (lat || lng)) { out.lat = lat; out.lng = lng; }
      }
    }
    return out.date || out.lat != null ? out : null;
  }

  /* ---------- 사진 불러오기 (필요할 때만, 한 번 읽으면 기억) ---------- */
  function getThumb(id) {
    if (!thumbs.has(id)) thumbs.set(id, P.get('dthumbs/' + id).then(d => okImg(d?.data)).catch(() => ''));
    return thumbs.get(id);
  }
  function getFull(id) {
    if (!fulls.has(id)) fulls.set(id, P.get('dphotos/' + id).then(d => okImg(d?.data)).catch(() => ''));
    return fulls.get(id);
  }
  function fillThumbs(box) {
    box?.querySelectorAll('img[data-thumb]:not([src])').forEach(img => getThumb(img.dataset.thumb).then(s => { if (s) img.src = s; else img.classList.add('gone'); }));
  }

  /* ---------- 지도 ---------- */
  function loadLeaflet() {
    if (window.L?.markerClusterGroup) return Promise.resolve(window.L);
    if (leafP) return leafP;
    const B = 'https://cdn.jsdelivr.net/npm/';
    const css = (h, i) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; l.integrity = i; l.crossOrigin = ''; document.head.append(l); };
    const js = (s, i) => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.integrity = i; e.crossOrigin = ''; e.onload = ok; e.onerror = no; document.head.append(e); });
    css(B + 'leaflet@1.9.4/dist/leaflet.css', 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=');
    css(B + 'leaflet.markercluster@1.5.3/dist/MarkerCluster.css', 'sha256-YU3qCpj/P06tdPBJGPax0bm6Q1wltfwjsho5TR4+TYc=');
    leafP = js(B + 'leaflet@1.9.4/dist/leaflet.js', 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=')
      .then(() => js(B + 'leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js', 'sha256-Hk4dIpcqOSb0hZjgyvFOP+cEmDXUKKNE/tT542ZbNQg='))
      // 깔끔한 벡터 지도 (WebGL). 못 불러오면 아래 OpenStreetMap 그림 지도로 대신함
      .then(() => { css(B + 'maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk=');
        return js(B + 'maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE=')
          .then(() => js(B + '@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js', 'sha256-WezY0rMnedJPG9Jrh8iJDyfkpueFjZk70X5Nh45tJnc=')).catch(() => {}); })
      .then(() => window.L)
      .catch(e => { leafP = null; throw e; });
    return leafP;
  }
  // Apple 지도 느낌: OpenFreeMap(무료, 키 없음) 벡터 지도에서 선을 줄이고 색을 부드럽게
  const PAL = {
    light: { land: '#f4f1ea', water: '#a9d3f3', park: '#cfe6bf', wood: '#d5e9c6', sand: '#f3ecd5', road: '#ffffff', hwy: '#fde6a6', hwyCase: '#f2cf86', roadCase: '#e6e1d8', bld: '#e9e5dd', label: '#6b6b6b', halo: '#ffffff' },
    dark: { land: '#1d2230', water: '#24405e', park: '#24362b', wood: '#26392d', sand: '#2b2b26', road: '#353c4d', hwy: '#5c5037', hwyCase: '#4a412e', roadCase: '#2a3040', bld: '#262c3a', label: '#b9c0cf', halo: '#141826' }
  };
  let baseStyle = null;
  function appleize(src, C) {
    const s = structuredClone(src);
    const hide = /rail|hatching|one_way|tunnel_|aeroway|boundary|poi_(?!r)|landuse_(pitch|track|school|hospital|cemetery|residential)|road_area|park_outline|building-3d|highway-shield|highway-name-path|_ferry|waterway_(other|tunnel)|housenumber/;
    s.layers = s.layers.filter(l => !hide.test(l.id));
    for (const l of s.layers) {
      const p = l.paint = l.paint || {}, id = l.id, mz = v => { l.minzoom = Math.max(l.minzoom || 0, v); };
      if (id === 'background') p['background-color'] = C.land;
      if (l.type === 'fill' && /water/.test(id)) p['fill-color'] = C.water;
      if (l.type === 'line' && /waterway/.test(id)) p['line-color'] = C.water;
      if (/^park$|landcover_grass/.test(id)) { p['fill-color'] = C.park; delete p['fill-outline-color']; p['fill-opacity'] = 1; }
      if (/landcover_wood/.test(id)) p['fill-color'] = C.wood;
      if (/sand/.test(id)) p['fill-color'] = C.sand;
      if (/landcover_ice|landcover_wetland/.test(id)) p['fill-color'] = C.land;
      if (/^building/.test(id) && l.type === 'fill') { p['fill-color'] = C.bld; p['fill-outline-color'] = C.bld; }
      if (l.type === 'line' && /^(road|bridge)_/.test(id)) {
        const hw = /motorway(?!_link)/.test(id), prim = /trunk|primary/.test(id), sec = /secondary|tertiary|link/.test(id), z = hw ? 0 : prim ? 11 : sec ? 13 : 15;
        mz(z);
        if (/casing/.test(id)) { p['line-color'] = hw ? C.hwyCase : C.roadCase; if (!hw) mz(z + 1); }
        else { p['line-color'] = hw ? C.hwy : C.road; if (/path|pedestrian|service|track/.test(id)) mz(16); }
        delete p['line-dasharray'];
      }
      if (l.type === 'symbol') {
        p['text-color'] = C.label; p['text-halo-color'] = C.halo; p['text-halo-width'] = 1.4;
        if (/road|street|highway/.test(id)) mz(13);
        if (/label_village|label_other|label_state/.test(id)) mz(11);
      }
    }
    return s;
  }
  function styleFor(dark) {
    if (!baseStyle) baseStyle = fetch('https://tiles.openfreemap.org/styles/liberty').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { baseStyle = null; throw e; });
    return baseStyle.then(b => appleize(b, dark ? PAL.dark : PAL.light));
  }
  const ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  // 바탕 지도 레이어. 벡터 지도가 안 되면(WebGL 없음·차단) OpenStreetMap 그림 지도
  async function tileFor(dark) {
    if (L.maplibreGL && window.maplibregl?.supported?.() !== false) {
      try { return L.maplibreGL({ style: await styleFor(dark), attribution: ATTR, interactive: false }); } catch {}
    }
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: dark ? 'dm-tdark' : 'dm-twarm', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  }
  function initMap() {
    const el = $('d-map'); if (!el || map) return;
    loadLeaflet().then(l => {
      L = l; if (map || !$('d-map')) return;
      mapFail = false; $('d-mapmsg').hidden = true;
      map = L.map('d-map', { zoomControl: true, worldCopyJump: true, maxZoom: 19, minZoom: 2 }).setView(LA, 10);
      tileDark = !!P.SET.theme?.dark; tileFor(tileDark).then(t => { tiles = t.addTo(map); });
      cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 44, iconCreateFunction: c => L.divIcon({ html: `<div class="dm-clu">${c.getChildCount()}</div>`, className: '', iconSize: [40, 40] }) });
      map.addLayer(cluster);
      new ResizeObserver(() => { if (!map) return; map.invalidateSize(); if (!fitKey) drawPins(); }).observe($('d-map'));
      drawPins();
    }).catch(e => { console.warn('map', e); mapFail = true; const m = $('d-mapmsg'); if (m) { m.hidden = false; m.textContent = '지도를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요. 앨범은 그대로 볼 수 있어요.'; } });
  }
  function shown(p) {
    const b = been(p);
    return (show === 'all' || (show === 'been') === b) && (cat === 'all' || p.cat === cat);
  }
  function drawPins() {
    if (!map || !cluster) return;
    if (tiles && !!P.SET.theme?.dark !== tileDark) { const old = tiles; tiles = null; tileDark = !tileDark; tileFor(tileDark).then(t => { map.removeLayer(old); tiles = t.addTo(map); }); }
    cluster.clearLayers();
    const list = places().filter(p => isFinite(p.lat) && isFinite(p.lng) && p.lat != null && shown(p));
    for (const p of list) {
      const b = been(p), cv = b && okImg(coverOf(p.id));
      const html = !b ? pinHtml('wish') : cv ? `<div class="dm-photo" style="--c:${PINC[p.cat] || PINC.etc}"><img src="${cv}" alt=""></div>` : pinHtml(p.cat);
      const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ html, className: '', ...(b && cv ? PHOTO : PIN) }), title: p.name, alt: p.name, keyboard: true });
      const vs = visitsOf(p.id);
      m.bindPopup(`<div class="dm-pop"><b>${esc(p.name)}</b><small>${catOf(p.cat)[2]} ${catOf(p.cat)[1]}${b ? ` · ${vs.length}번 · 최근 ${esc(label(vs[0].date))}` : ' · 가고 싶은 곳'}</small><button type="button" class="btn sm" data-dmopen="${esc(p.id)}">열기</button></div>`);
      cluster.addLayer(m);
    }
    // 처음, 또는 필터가 바뀌었을 때만 화면을 핀에 맞춤 (데이터가 바뀔 때마다 움직이면 불편)
    const el = $('d-map'), key = show + '|' + cat + '|' + list.length;
    if (el.offsetWidth && key !== fitKey) {
      fitKey = key;
      if (list.length === 1) map.setView([list[0].lat, list[0].lng], 14);
      else if (list.length) map.fitBounds(L.latLngBounds(list.map(p => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 15 });
    }
  }

  /* ---------- 화면 ---------- */
  function stats() {
    const bp = places().filter(been), vs = visits();
    const cities = new Set(bp.map(p => (p.city || '').trim()).filter(Boolean));
    const ph = vs.reduce((a, v) => a + (v.photos?.length || 0), 0);
    return [[bp.length, '다녀온 곳'], [vs.length, '데이트'], [cities.size, '도시'], [ph, '사진'], [places().length - bp.length, '가고 싶은 곳']];
  }
  function skeleton() {
    root.innerHTML = `<div class="head"><div><h2>Dates Map</h2><p>우리가 다녀온 곳, 가고 싶은 곳</p></div><button class="btn" data-dmadd>+ 데이트 추가</button></div>
      <div class="dm-stats" id="d-stats"></div>
      <div class="dm-ctrl">
        <div class="seg dm-view" role="group" aria-label="보기"><button type="button" data-dmview="map">🗺 지도</button><button type="button" data-dmview="album">📷 앨범</button></div>
        <div class="filters dm-sm" role="group" aria-label="장소 고르기" id="d-show"></div>
      </div>
      <div class="filters dm-sm dm-cats" role="group" aria-label="종류" id="d-cats"></div>
      <div class="dm-mapbox" id="d-mapbox"><div class="dm-map" id="d-map" aria-label="데이트 지도"></div><p class="dm-mapmsg" id="d-mapmsg">지도를 불러오는 중…</p></div>
      <div id="d-album"></div>`;
    root.__built = true;
  }
  function render(p) {
    P = p; root = $('d-root'); if (!root) return;
    if (!bound) bind();
    if (!root.__built) skeleton();
    $('d-stats').innerHTML = stats().map(([n, t]) => `<div><b>${n}</b><small>${t}</small></div>`).join('');
    root.querySelectorAll('[data-dmview]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dmview === view)));
    $('d-show').innerHTML = [['all', '전체'], ['been', '다녀온 곳'], ['wish', '가고 싶은 곳']].map(([k, t]) => `<button type="button" data-dmshow="${k}" aria-pressed="${show === k}">${t}</button>`).join('');
    $('d-cats').innerHTML = [['all', '모든 종류', ''], ...CATS].map(([k, t, e]) => `<button type="button" data-dmcat="${k}" aria-pressed="${cat === k}">${e ? e + ' ' : ''}${t}</button>`).join('');
    $('d-mapbox').hidden = view !== 'map';
    $('d-album').hidden = view !== 'album';
    if (view === 'map') { if (!map && !mapFail) initMap(); drawPins(); if (!places().length) $('d-mapmsg').hidden = false, $('d-mapmsg').textContent = map ? '"+ 데이트 추가"로 첫 장소를 넣어 보세요.' : $('d-mapmsg').textContent; else if (map) $('d-mapmsg').hidden = true; }
    else album();
    if (openPid) drawPlace();
  }
  function album() {
    const vs = visits().filter(v => { const p = placeOf(v.place); return p && (cat === 'all' || p.cat === cat); })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
    const wish = places().filter(p => !been(p) && (cat === 'all' || p.cat === cat)).sort((a, b) => (b.at || 0) - (a.at || 0));
    let h = '';
    if (show !== 'wish') {
      h += vs.length ? `<div class="dm-gridv">${vs.map(v => { const p = placeOf(v.place), cv = okImg(v.cover);
        return `<button type="button" class="dm-card" data-dmopen="${esc(p.id)}" data-dmvis="${esc(v.id)}">
          <span class="dm-img">${cv ? `<img src="${cv}" alt="" loading="lazy">` : `<i>${catOf(p.cat)[2]}</i>`}${v.photos?.length ? `<em>📷 ${v.photos.length}</em>` : ''}</span>
          <b>${esc(p.name)}</b><small>${esc(label(v.date))}</small><span class="dm-hearts" aria-label="${v.rating ? '하트 ' + v.rating + '개' : ''}">${hearts(v.rating)}</span></button>`; }).join('')}</div>`
        : '<p class="empty">아직 데이트 기록이 없어요. "+ 데이트 추가"로 첫 데이트를 넣어 보세요.</p>';
    }
    if (show !== 'been') {
      h += `<h3 class="dm-wh">★ 가고 싶은 곳 <small>${wish.length}</small></h3>`;
      h += wish.length ? `<div class="dm-wish">${wish.map(p => `<div class="dm-wrow"><button type="button" class="dm-wmain" data-dmopen="${esc(p.id)}"><span>${catOf(p.cat)[2]}</span><b>${esc(p.name)}</b>${p.memo ? `<small>${esc(p.memo)}</small>` : p.city ? `<small>${esc(p.city)}</small>` : ''}</button><button type="button" class="ghost sm" data-dmwent="${esc(p.id)}">다녀왔어요</button></div>`).join('')}</div>`
        : '<p class="empty">가고 싶은 곳을 넣어 두면 지도에 별 핀으로 보여요.</p>';
    }
    $('d-album').innerHTML = h;
  }

  /* ---------- 장소 상세 ---------- */
  function openPlace(pid, vid) {
    if (!placeOf(pid)) return;
    openPid = pid; drawPlace();
    const d = $('dt-place-dlg'); if (!d.open) d.showModal();
    if (vid) requestAnimationFrame(() => d.querySelector(`[data-vblock="${CSS.escape(vid)}"]`)?.scrollIntoView({ block: 'start' }));
    window.Social?.markSeen?.('dplaces/' + pid);
  }
  function drawPlace() {
    const p = placeOf(openPid), box = $('dt-place');
    if (!p) { openPid = null; if ($('dt-place-dlg').open) $('dt-place-dlg').close(); return; }
    const vs = visitsOf(p.id), c = catOf(p.cat);
    const gmap = p.lat != null ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' ' + (p.addr || ''))}`;
    const keep = box.querySelector('.social textarea');
    let h = `<h3>${esc(p.name)}</h3><p class="dm-sub">${c[2]} ${c[1]}${p.addr ? ' · ' + esc(p.addr) : ''}</p>
      <div class="dm-acts"><button type="button" class="btn sm" data-dmvadd="${esc(p.id)}">+ ${vs.length ? '방문 추가' : '다녀왔어요'}</button><button type="button" class="ghost sm" data-dmpedit="${esc(p.id)}">장소 수정</button><a class="ghost sm" href="${esc(gmap)}" target="_blank" rel="noopener">Google 지도</a></div>`;
    if (p.memo) h += `<p class="dm-memo">${esc(p.memo)}</p>`;
    if (!vs.length) h += '<p class="empty">아직 안 가 본 곳이에요. 다녀오면 "다녀왔어요"로 사진을 올려 보세요.</p>';
    for (const v of vs) {
      h += `<div class="dm-vis" data-vblock="${esc(v.id)}"><div class="dm-vh"><b>${esc(label(v.date))}</b><span class="dm-hearts">${hearts(v.rating)}</span><small>${esc(P.NAMES[v.by] || '')}</small><button type="button" class="ghost sm" data-dmvedit="${esc(v.id)}">수정</button></div>
        ${v.memo ? `<p class="dm-memo">${esc(v.memo)}</p>` : ''}
        ${v.photos?.length ? `<div class="dm-phgrid">${v.photos.map((ph, i) => `<button type="button" class="dm-ph" data-dmview-ph="${esc(v.id)}" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기"><img data-thumb="${esc(ph.id)}" alt=""></button>`).join('')}</div>` : ''}</div>`;
    }
    h += window.Social ? window.Social.thread('dplaces/' + p.id) : '';
    h += `<button type="button" class="ghost danger sm dm-pdel" data-dmpdel="${esc(p.id)}">장소 삭제</button>`;
    const val = keep?.value;
    box.innerHTML = h;
    if (val) { const t = box.querySelector('.social textarea'); if (t) t.value = val; }
    fillThumbs(box);
  }

  /* ---------- 사진 크게 보기 ---------- */
  let VW = null;
  function openViewer(vid, i) {
    const v = visits().find(x => x.id === vid); if (!v?.photos?.length) return;
    VW = { v, i: Math.max(0, Math.min(i, v.photos.length - 1)) };
    $('dt-view').showModal(); drawViewer();
  }
  function drawViewer() {
    if (!VW) return;
    const { v, i } = VW, ph = v.photos[i], p = placeOf(v.place), img = $('dtv-img'), n = v.photos.length;
    $('dtv-cap').textContent = `${p?.name || ''} · ${label(v.date)} · ${i + 1} / ${n}`;
    $('dtv-prev').hidden = $('dtv-next').hidden = n < 2;
    img.removeAttribute('src'); img.classList.add('loading');
    getThumb(ph.id).then(s => { if (VW?.v.photos[VW.i] === ph && s && img.classList.contains('loading')) img.src = s; });
    getFull(ph.id).then(s => { if (VW?.v.photos[VW.i] === ph && s) { img.src = s; img.classList.remove('loading'); } });
    // 옆 사진 미리 받아 두기
    [i + 1, i - 1].forEach(k => { const x = v.photos[(k + n) % n]; if (x) getFull(x.id); });
  }
  function step(d) { if (!VW) return; const n = VW.v.photos.length; VW.i = (VW.i + d + n) % n; drawViewer(); }

  /* ---------- 추가 · 수정 폼 ---------- */
  // mode: 'new'(새 데이트/가고 싶은 곳) | 'visit'(이 장소에 방문 추가·수정) | 'place'(장소 정보 수정)
  function openForm(mode, o = {}) {
    const v = o.visitId ? visits().find(x => x.id === o.visitId) : null;
    const p = placeOf(o.placeId || v?.place);
    F = { mode, kind: o.kind || 'been', placeId: p?.id || null, visitId: v?.id || null,
      loc: p ? { name: p.name, addr: p.addr || '', city: p.city || '', lat: p.lat ?? null, lng: p.lng ?? null } : { name: '', addr: '', city: '', lat: null, lng: null },
      cat: p?.cat || 'food', date: v?.date || P.ymd(new Date()), dateTouched: !!v, rating: v?.rating || 0,
      photos: (v?.photos || []).map(x => ({ ...x, old: true })), removed: [], busy: 0, note: '', results: [], picking: false };
    const f = $('dt-form');
    const title = mode === 'place' ? '장소 수정' : mode === 'visit' ? (v ? '방문 수정' : `${p?.name || ''} 방문 추가`) : '데이트 추가';
    f.innerHTML = `<h3>${esc(title)}</h3>
      <div class="seg dm-kind" role="group" aria-label="종류" data-sec="kind"><button type="button" data-dmkind="been">다녀온 곳</button><button type="button" data-dmkind="wish">가고 싶은 곳</button></div>
      <div class="dm-fsec" data-sec="pick"><label>저장된 장소에서 고르기<select name="pick"><option value="">새 장소</option>${places().slice().sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label></div>
      <div class="dm-fsec" data-sec="loc">
        <div class="dm-search"><input name="q" placeholder="장소 이름으로 찾기 (예: Griffith Observatory)" autocomplete="off" aria-label="장소 찾기"><button type="button" class="ghost" data-dmsearch>찾기</button></div>
        <div class="dm-results" id="dt-results"></div>
        <button type="button" class="ghost sm" data-dmpickmap>📍 지도에서 찍기</button>
        <div class="dm-pickmap" id="dt-pickmap" hidden></div>
        <p class="dm-locnow" id="dt-locnow"></p>
        <label>이름<input name="name" required autocomplete="off" placeholder="예: 우리 첫 데이트 카페"></label>
        <div class="rffield"><span class="tlab">종류</span><div class="rfchips" id="dt-cats">${CATS.map(([k, t, e]) => `<button type="button" data-dmfcat="${k}">${e} ${t}</button>`).join('')}</div></div>
      </div>
      <div class="dm-fsec" data-sec="visit">
        <div class="rffield"><span class="tlab">날짜 <b class="rfsel" id="dt-datel"></b></span>
          <div class="rfchips"><button type="button" data-dmfd="0">오늘</button><button type="button" data-dmfd="1">어제</button><button type="button" data-dmfd="pick">📅 다른 날</button></div>
          <input type="date" name="date" class="rfpick" aria-label="날짜 고르기"></div>
        <div class="rffield"><span class="tlab">얼마나 좋았나요? <small class="opt">(선택)</small></span><div class="dm-stars" id="dt-hearts">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-dmfh="${n}" aria-label="하트 ${n}개">♡</button>`).join('')}</div></div>
        <div class="rffield"><span class="tlab">사진 <small class="opt">(여러 장 한 번에 고를 수 있어요)</small></span>
          <div class="dm-photos" id="dt-photos"></div>
          <label class="ghost dm-phadd">📷 사진 추가<input type="file" accept="image/*" multiple hidden name="files"></label>
          <p class="rfhint" id="dt-note"></p></div>
      </div>
      <label data-sec="memo"><span>메모 <small class="opt">(선택)</small></span><textarea name="memo" rows="3" placeholder="예: 노을이 정말 예뻤음"></textarea></label>
      <p class="rferr" id="dt-err" role="alert"></p>
      <div class="row"><button type="button" class="ghost" data-dmfcancel>취소</button><button class="btn" id="dt-save">저장</button></div>`;
    const E = f.elements;
    E.name.value = F.loc.name; E.memo.value = mode === 'visit' ? (v?.memo || '') : mode === 'place' ? (p?.memo || '') : '';
    E.date.value = F.date;
    syncForm(); drawPhotos();
    $('dt-form-dlg').showModal();
    if (mode === 'new') E.q.focus();
  }
  function syncForm() {
    const f = $('dt-form'), E = f.elements, m = F.mode, newPlace = !F.placeId;
    const sec = { kind: m === 'new', pick: m === 'new' && F.kind === 'been' && places().length > 0, loc: m === 'place' || (m === 'new' && newPlace), visit: m === 'visit' || (m === 'new' && F.kind === 'been'), memo: true };
    f.querySelectorAll('[data-sec]').forEach(s => { s.hidden = !sec[s.dataset.sec]; });
    E.name.required = sec.loc;
    f.querySelectorAll('[data-dmkind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dmkind === F.kind)));
    f.querySelectorAll('[data-dmfcat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dmfcat === F.cat)));
    if (E.pick) E.pick.value = m === 'new' && F.placeId ? F.placeId : '';
    const off = [0, 1].find(n => addDays(P.ymd(new Date()), -n) === E.date.value);
    f.querySelectorAll('[data-dmfd]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dmfd === 'pick' ? off == null : +b.dataset.dmfd === off)));
    $('dt-datel').textContent = E.date.value ? label(E.date.value) : '';
    E.date.hidden = off != null && !F.datePick;
    f.querySelectorAll('[data-dmfh]').forEach(b => { const on = +b.dataset.dmfh <= F.rating; b.textContent = on ? '❤️' : '♡'; b.setAttribute('aria-pressed', String(+b.dataset.dmfh === F.rating)); });
    $('dt-locnow').textContent = F.loc.lat != null ? `📍 위치: ${F.loc.addr || `${F.loc.lat.toFixed(5)}, ${F.loc.lng.toFixed(5)}`}` : '위치를 아직 안 정했어요 (찾기 또는 지도에서 찍기). 위치가 없으면 지도에는 안 보여요.';
    f.querySelector('[data-sec="memo"] span').innerHTML = (m === 'place' || (m === 'new' && F.kind === 'wish') ? '장소 메모' : '메모') + ' <small class="opt">(선택)</small>';
    $('dt-note').textContent = F.note;
    $('dt-save').disabled = F.busy > 0;
    $('dt-save').textContent = F.busy ? '사진 줄이는 중…' : '저장';
  }
  function drawPhotos() {
    const box = $('dt-photos'); if (!box) return;
    box.innerHTML = F.photos.map((x, i) => `<div class="dm-php${x.err ? ' err' : ''}">${x.thumb ? `<img src="${x.thumb}" alt="">` : x.old ? `<img data-thumb="${esc(x.id)}" alt="">` : `<span>${x.err ? '못 여는 사진' : '줄이는 중…'}</span>`}<button type="button" data-dmphdel="${i}" aria-label="사진 빼기">×</button>${i === 0 && !x.err ? '<em>대표</em>' : ''}</div>`).join('');
    fillThumbs(box);
  }
  async function addFiles(files) {
    for (const file of files) {
      const item = { id: 'ph-' + P.uid(), file }; F.photos.push(item); F.busy++; drawPhotos(); syncForm();
      const meta = await exif(file);
      if (meta && F) {
        if (meta.date && !F.dateTouched && F.mode !== 'place') { $('dt-form').elements.date.value = meta.date; F.dateTouched = true; F.note = `📷 사진 찍은 날(${label(meta.date)})로 날짜를 맞췄어요.`; }
        if (meta.lat != null && F.loc.lat == null && !F.placeId) { setLoc({ lat: meta.lat, lng: meta.lng }); F.note += (F.note ? ' ' : '') + '📍 사진 위치로 장소를 잡았어요.'; reverse(meta.lat, meta.lng); }
      }
      try { const r = await shrink(file); Object.assign(item, { full: r.full.data, w: r.full.w, h: r.full.h, thumb: r.thumb, cover: r.cover }); }
      catch { item.err = true; }
      delete item.file;
      if (!F) return;
      F.busy--; drawPhotos(); syncForm();
    }
    if (F && F.photos.some(x => x.err)) { F.note = (F.note ? F.note + ' ' : '') + '열 수 없는 사진은 빼고 저장돼요 (HEIC면 사진 앱에서 공유 → "가장 호환성 높음"으로 바꿔 보세요).'; syncForm(); }
  }
  function setLoc(o) { Object.assign(F.loc, o); syncForm(); if (pickMap && o.lat != null) pickPin(o.lat, o.lng); }
  async function search() {
    const E = $('dt-form').elements, q = E.q.value.trim(), box = $('dt-results'); if (!q) return;
    box.innerHTML = '<p class="rfhint">찾는 중…</p>';
    try {
      const r = await fetch(`${NOM}search?format=jsonv2&addressdetails=1&limit=6&accept-language=ko,en&q=${encodeURIComponent(q)}`).then(x => x.json());
      F.results = r;
      box.innerHTML = r.length ? r.map((x, i) => `<button type="button" class="dm-res" data-dmres="${i}"><b>${esc(x.name || x.display_name.split(',')[0])}</b><small>${esc(x.display_name)}</small></button>`).join('') : '<p class="rfhint">못 찾았어요. 다른 이름으로 찾거나 "지도에서 찍기"를 써 보세요.</p>';
    } catch { box.innerHTML = '<p class="rfhint">검색하지 못했어요. 잠시 뒤 다시 해 보세요.</p>'; }
  }
  const cityOf = a => a ? (a.city || a.town || a.village || a.suburb || a.county || '') : '';
  const short = x => { const a = x.address || {}; return [a.road && (a.house_number ? a.house_number + ' ' : '') + a.road, cityOf(a), a.state].filter(Boolean).join(', ') || x.display_name; };
  async function reverse(lat, lng) {
    try {
      const x = await fetch(`${NOM}reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=ko,en&lat=${lat}&lon=${lng}`).then(r => r.json());
      if (!F || F.loc.lat !== lat) return;
      F.loc.addr = short(x); F.loc.city = cityOf(x.address);
      const E = $('dt-form').elements; if (!E.name.value.trim() && x.name) E.name.value = x.name;
      syncForm();
    } catch {}
  }
  let pickMap = null, pickMk = null;
  function pickPin(lat, lng) { if (pickMk) pickMk.setLatLng([lat, lng]); else pickMk = L.marker([lat, lng], { icon: L.divIcon({ html: pinHtml('pick'), className: '', ...PIN }) }).addTo(pickMap); }
  function openPickMap() {
    const el = $('dt-pickmap'); el.hidden = false;
    loadLeaflet().then(l => {
      L = l; if (pickMap) { pickMap.remove(); pickMap = null; pickMk = null; }
      const c = F.loc.lat != null ? [F.loc.lat, F.loc.lng] : map ? map.getCenter() : LA;
      pickMap = L.map(el, { maxZoom: 19 }).setView(c, F.loc.lat != null ? 15 : 11);
      const pm = pickMap; tileFor(!!P.SET.theme?.dark).then(t => { if (pickMap === pm) t.addTo(pm); });
      if (F.loc.lat != null) pickPin(F.loc.lat, F.loc.lng);
      pickMap.on('click', e => { setLoc({ lat: e.latlng.lat, lng: e.latlng.lng, addr: '', city: '' }); reverse(e.latlng.lat, e.latlng.lng); });
      setTimeout(() => pickMap?.invalidateSize(), 50);
      $('dt-locnow').insertAdjacentHTML('afterend', '');
    }).catch(() => { el.innerHTML = '<p class="rfhint">지도를 불러오지 못했어요. 이름으로 찾아 주세요.</p>'; });
  }
  function closePickMap() { if (pickMap) { pickMap.remove(); pickMap = null; pickMk = null; } }

  async function submit() {
    const f = $('dt-form'), E = f.elements, err = $('dt-err'); err.textContent = '';
    if (F.busy) return;
    const m = F.mode, me = P.me(), now = Date.now();
    const needLoc = m === 'place' || (m === 'new' && !F.placeId);
    const name = E.name.value.trim();
    if (needLoc && !name) { err.textContent = '장소 이름을 넣어 주세요.'; E.name.focus(); return; }
    const isVisit = m === 'visit' || (m === 'new' && F.kind === 'been');
    if (isVisit && !E.date.value) { err.textContent = '날짜를 골라 주세요.'; return; }
    const btn = $('dt-save'); btn.disabled = true;
    try {
      let pid = F.placeId;
      if (needLoc) {
        const old = pid ? placeOf(pid) : null;
        pid = pid || 'p-' + P.uid();
        await P.save('dplaces', { ...(old || {}), id: pid, name, addr: F.loc.addr || '', city: F.loc.city || '', lat: F.loc.lat, lng: F.loc.lng, cat: F.cat,
          wish: m === 'new' ? F.kind === 'wish' : !!old?.wish, memo: m === 'place' || F.kind === 'wish' ? E.memo.value.trim() : (old?.memo || ''), by: old?.by || me, at: old?.at || now });
      }
      if (isVisit) {
        const old = F.visitId ? visits().find(x => x.id === F.visitId) : null, vid = old?.id || 'v-' + P.uid();
        const keep = F.photos.filter(x => !x.err);
        const fresh = keep.filter(x => !x.old);
        for (let i = 0; i < fresh.length; i++) {
          btn.textContent = `사진 올리는 중 ${i + 1}/${fresh.length}`;
          const x = fresh[i];
          await P.save('dthumbs', { id: x.id, visit: vid, data: x.thumb, by: me, at: now });
          await P.save('dphotos', { id: x.id, visit: vid, data: x.full, w: x.w, h: x.h, by: me, at: now });
          thumbs.set(x.id, Promise.resolve(x.thumb)); fulls.set(x.id, Promise.resolve(x.full));
        }
        // 대표 사진(첫 장)이 바뀌었으면 작은 표지 다시 만들기
        let cover = old?.cover || '', coverOf = old?.coverOf || '';
        const first = keep[0];
        if (!first) { cover = ''; coverOf = ''; }
        else if (first.id !== coverOf || !cover) {
          if (first.cover) cover = first.cover;
          else { const t = await getThumb(first.id); cover = t ? jpeg(await fromData(t), 240, 24000, 0.7).data : ''; }
          coverOf = first.id;
        }
        await P.save('dvisits', { ...(old || {}), id: vid, place: pid, date: E.date.value, rating: F.rating || null, memo: E.memo.value.trim(),
          photos: keep.map(x => ({ id: x.id, w: x.w || null, h: x.h || null })), cover, coverOf, by: old?.by || me, at: old?.at || now });
        for (const id of F.removed) { P.remove('dthumbs', id); P.remove('dphotos', id); thumbs.delete(id); fulls.delete(id); }
        // 가고 싶은 곳이었으면 이제 다녀온 곳
        const pl = placeOf(pid); if (pl?.wish) P.save('dplaces', { ...pl, wish: false });
      }
      const go = m === 'new' && F.kind === 'been' ? pid : null;
      $('dt-form-dlg').close();
      if (go && !$('dt-place-dlg').open) setTimeout(() => openPlace(go), 60);
    } catch { err.textContent = '저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.'; btn.disabled = false; btn.textContent = '저장'; }
  }
  function delVisitDocs(v) { (v.photos || []).forEach(x => { P.remove('dthumbs', x.id); P.remove('dphotos', x.id); }); P.remove('dvisits', v.id); }

  /* ---------- Home: N년 전 오늘 ---------- */
  function home(p) {
    P = p; const t = P.ymd(new Date()), md = t.slice(5), y = +t.slice(0, 4);
    const vs = visits().filter(v => v.date && v.date.slice(5) === md && +v.date.slice(0, 4) < y && placeOf(v.place)).sort((a, b) => b.date.localeCompare(a.date));
    if (!vs.length) return '';
    return `<div class="card dm-mem"><h3><span>📸 그날의 데이트</span> <a href="#dates" class="more-l">Dates Map</a></h3>${vs.map(v => { const pl = placeOf(v.place), cv = okImg(v.cover);
      return `<button type="button" class="dm-memrow" data-dmopen="${esc(pl.id)}" data-dmvis="${esc(v.id)}">${cv ? `<img src="${cv}" alt="">` : `<i>${catOf(pl.cat)[2]}</i>`}<span><small>${y - +v.date.slice(0, 4)}년 전 오늘</small><b>${esc(pl.name)}</b><span class="dm-hearts">${hearts(v.rating)}</span></span></button>`; }).join('')}</div>`;
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    bound = true;
    document.addEventListener('click', ev => {
      const t = ev.target, c = s => t.closest(s);
      let b;
      if ((b = c('[data-dmopen]'))) { ev.preventDefault(); map?.closePopup(); openPlace(b.dataset.dmopen, b.dataset.dmvis); return; }
      if (c('[data-dmadd]')) return openForm('new', { kind: show === 'wish' ? 'wish' : 'been' });
      if ((b = c('[data-dmview]'))) { view = b.dataset.dmview; return P.render(); }
      if ((b = c('[data-dmshow]'))) { show = b.dataset.dmshow; return P.render(); }
      if ((b = c('[data-dmcat]'))) { cat = b.dataset.dmcat; return P.render(); }
      if ((b = c('[data-dmwent]'))) return openForm('visit', { placeId: b.dataset.dmwent });
      if ((b = c('[data-dmvadd]'))) return openForm('visit', { placeId: b.dataset.dmvadd });
      if ((b = c('[data-dmvedit]'))) return openForm('visit', { visitId: b.dataset.dmvedit });
      if ((b = c('[data-dmpedit]'))) return openForm('place', { placeId: b.dataset.dmpedit });
      if ((b = c('[data-dmview-ph]'))) return openViewer(b.dataset.dmviewPh, +b.dataset.i);
      if ((b = c('[data-dmpdel]'))) {
        const p = placeOf(b.dataset.dmpdel); if (!p) return;
        const vs = visitsOf(p.id), n = vs.reduce((a, v) => a + (v.photos?.length || 0), 0);
        if (!confirm(`"${p.name}"을(를) 지울까요?${vs.length ? `\n방문 ${vs.length}번과 사진 ${n}장도 함께 지워져요.` : ''}`)) return;
        vs.forEach(delVisitDocs); P.remove('dplaces', p.id); $('dt-place-dlg').close(); return;
      }
      if (c('#dtv-prev')) return step(-1);
      if (c('#dtv-next')) return step(1);
      // 폼 안
      if (!F || !c('#dt-form')) return;
      if ((b = c('[data-dmkind]'))) { F.kind = b.dataset.dmkind; if (F.kind === 'wish') F.placeId = null; return syncForm(); }
      if ((b = c('[data-dmfcat]'))) { F.cat = b.dataset.dmfcat; return syncForm(); }
      if ((b = c('[data-dmfh]'))) { const n = +b.dataset.dmfh; F.rating = F.rating === n ? 0 : n; return syncForm(); }
      if ((b = c('[data-dmfd]'))) { const E = $('dt-form').elements; F.dateTouched = true; if (b.dataset.dmfd === 'pick') { F.datePick = true; syncForm(); E.date.focus(); E.date.showPicker?.(); } else { F.datePick = false; E.date.value = addDays(P.ymd(new Date()), -b.dataset.dmfd); syncForm(); } return; }
      if (c('[data-dmsearch]')) return search();
      if ((b = c('[data-dmres]'))) { const x = F.results[+b.dataset.dmres]; if (!x) return; const E = $('dt-form').elements; E.name.value = x.name || x.display_name.split(',')[0]; setLoc({ lat: +x.lat, lng: +x.lon, addr: short(x), city: cityOf(x.address) }); $('dt-results').innerHTML = ''; return; }
      if (c('[data-dmpickmap]')) return openPickMap();
      if ((b = c('[data-dmphdel]'))) { const [x] = F.photos.splice(+b.dataset.dmphdel, 1); if (x?.old) F.removed.push(x.id); return drawPhotos(); }
      if (c('[data-dmfcancel]')) return $('dt-form-dlg').close();
    });
    document.addEventListener('change', ev => {
      if (!F || !ev.target.closest('#dt-form')) return;
      const t = ev.target;
      if (t.name === 'files') { addFiles([...t.files]); t.value = ''; }
      if (t.name === 'pick') { const p = placeOf(t.value); F.placeId = p?.id || null; if (p) { F.cat = p.cat; F.loc = { name: p.name, addr: p.addr || '', city: p.city || '', lat: p.lat ?? null, lng: p.lng ?? null }; } else F.loc = { name: '', addr: '', city: '', lat: null, lng: null }; $('dt-form').elements.name.value = F.loc.name; syncForm(); }
      if (t.name === 'date') { F.dateTouched = true; syncForm(); }
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && ev.target.name === 'q' && ev.target.closest('#dt-form')) { ev.preventDefault(); search(); }
      if ($('dt-view')?.open && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); step(ev.key === 'ArrowLeft' ? -1 : 1); }
    });
    $('dt-form').addEventListener('submit', ev => { ev.preventDefault(); submit(); });
    $('dt-form-dlg').addEventListener('close', () => { closePickMap(); F = null; });
    $('dt-place-dlg').addEventListener('close', () => { openPid = null; });
    $('dt-view').addEventListener('close', () => { VW = null; });
    // 사진 보기: 옆으로 밀어서 넘기기
    let sx = null;
    $('dt-view').addEventListener('pointerdown', e => { sx = e.clientX; });
    $('dt-view').addEventListener('pointerup', e => { if (sx == null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); });
  }

  return { cols, render, home, _exif: exif, _shrink: shrink };
})();
