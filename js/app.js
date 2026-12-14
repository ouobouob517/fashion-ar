// 奔向帥潮之路：網站主程式（單頁，用 # 切換畫面）
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const view = $('#view');
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('fa_' + k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { localStorage.setItem('fa_' + k, JSON.stringify(v)); },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, ms = 1800) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), ms);
}

// ---------- 共用狀態 ----------
const avatar = Object.assign({ body: 'H', skin: SKINS[1], hairStyle: 'short', hairColor: HAIR_COLORS[0] }, store.get('avatar', {}));
avatar.extras = Object.assign({ hat: 'none', glasses: 'none', bag: 'none', shoes: 'sneaker' }, avatar.extras || {});
const outfit = Object.assign({ top: { id: 't1', color: null, pattern: 'solid' }, bottom: { id: 'p1', color: null, pattern: 'solid' }, outer: null, belt: null, scarf: null }, store.get('outfit', {}));
const saveLook = () => { store.set('avatar', avatar); store.set('outfit', outfit); };
const outfitWear = () => Object.values(outfit).filter(Boolean).map((o) => ({ id: o.id, color: o.color || ITEMS[o.id].color, pattern: o.pattern }));
const doll = (body, wear, extra = {}) => renderDoll(Object.assign({}, avatar, { body, wear }, extra));
const cardImg = (code) => `img/cards/${code}.jpg`;
const scoreClass = (n) => (n > 0 ? 'pos' : n === 0 ? 'zero' : n <= -3 ? 'neg3' : 'neg');
const badge = (n) => `<span class="score ${scoreClass(n)}">${fmtScore(n)}</span>`;

let cleanup = null;
function route() {
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  Scanner.stop();
  const [r, arg] = location.hash.replace(/^#\/?/, '').split('/');
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));
  ({ tryon: tryonView, scan: scanView, game: gameView, cards: cardsView, c: () => cardView(arg), print: printView }[r] || homeView)();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ---------- 首頁 ----------
function homeView() {
  view.innerHTML = `
  <section class="hero">
    <div class="hero-doll">${doll('X', [{ id: 't1' }, { id: 'p2' }, { id: 'c2' }])}</div>
    <div class="hero-text">
      <p class="kicker">AR × 教育桌遊｜生活教育課</p>
      <h1>奔向帥潮之路</h1>
      <p class="lead">不穿破衣服，走上帥潮之路。<br>肩腰臀還在，人就有點酷。<br>直筒別擠成沙漏，蘋果不用哭。</p>
      <p>比的是搭配，不比哪一種身形比較好。用手機掃卡牌上的 QR Code，馬上看到衣服穿在身上的輪廓，也能對答案、算分數。</p>
      <div class="btns">
        <a class="btn primary" href="#/scan">📷 掃卡試穿</a>
        <a class="btn" href="#/tryon">👗 自由試衣間</a>
        <a class="btn" href="#/game">🏆 計分模式</a>
      </div>
    </div>
  </section>
  <section class="steps">
    <h2>桌遊加上手機，怎麼玩</h2>
    <ol class="flow">
      <li><b>抽身形卡</b><span>每人 1 張，正面朝上。</span></li>
      <li><b>發 4 張、選 2 張</b><span>同時翻開，其餘 2 張蓋著棄掉。</span></li>
      <li><b>先說分數</b><span>每人說出兩張牌對自己身形各幾分。</span></li>
      <li><b>掃卡對答案</b><span>用「計分模式」或「掃卡 AR」掃 QR Code，看上身效果、揭曉分數。</span></li>
      <li><b>三局加總</b><span>分數高的人贏；同分比 -3、-2、-1 張數。</span></li>
    </ol>
  </section>
  <section class="steps">
    <h2>網站功能</h2>
    <div class="feature-grid">
      <a href="#/tryon" class="feature"><b>自由試衣間</b><span>換身形、膚色、髮型，挑上衣、褲子、外套、配飾，改顏色和花紋，打開輪廓尺看肩腰臀。可開 AR 鏡頭合照。</span></a>
      <a href="#/scan" class="feature"><b>掃卡 AR</b><span>相機畫面上疊一個娃娃。掃身形卡換身形，掃衣服卡就穿上。按「對答案」看分數與理由。</span></a>
      <a href="#/game" class="feature"><b>計分模式</b><span>2–4 人、三局。輸入或掃描每個人的牌，一起揭曉，自動排名與同分判定。</span></a>
      <a href="#/cards" class="feature"><b>卡牌圖鑑</b><span>20 種卡牌的輪廓說明。每張卡的 QR Code 都會連到這裡。</span></a>
    </div>
  </section>`;
}

// ---------- 試衣間 ----------
const SLOT_TABS = [
  { k: 'look', name: '外觀' },
  { k: 'top', name: '上衣', ids: ['t1', 't2', 't3', 'x1', 'x3'] },
  { k: 'bottom', name: '下身', ids: ['p1', 'p2', 'p3', 'x2'] },
  { k: 'outer', name: '外套', ids: ['j1', 'j2', 'c1', 'c2'] },
  { k: 'acc', name: '配飾', ids: ['a1', 'a2'] },
  { k: 'extra', name: '小物' },
];

function stageHTML(withReticle) {
  return `<div class="stage" id="stage">
      <video id="arVideo" playsinline muted></video>
      ${withReticle ? '<div class="reticle small"></div>' : ''}
      <div class="doll-holder" id="dollHolder"></div>
      <div class="ar-hint" id="arHint"></div>
    </div>`;
}

// 讓娃娃可以拖曳、雙指/滾輪縮放（AR 模式用）
function makeDraggable(holder) {
  const st = { x: 0, y: 0, s: 1 };
  const pts = new Map();
  let start = null;
  const apply = () => (holder.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.s})`);
  holder.addEventListener('pointerdown', (e) => {
    holder.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    start = { ...st, pts: new Map(pts) };
  });
  holder.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const ids = [...pts.keys()];
    if (ids.length === 1) {
      const p0 = start.pts.get(ids[0]); if (!p0) return;
      st.x = start.x + e.clientX - p0[0]; st.y = start.y + e.clientY - p0[1];
    } else if (ids.length >= 2) {
      const a = pts.get(ids[0]), b = pts.get(ids[1]), a0 = start.pts.get(ids[0]), b0 = start.pts.get(ids[1]);
      if (a0 && b0) st.s = Math.max(0.3, Math.min(3, start.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(a0[0] - b0[0], a0[1] - b0[1])));
    }
    apply();
  });
  const up = (e) => { pts.delete(e.pointerId); start = { ...st, pts: new Map(pts) }; };
  holder.addEventListener('pointerup', up);
  holder.addEventListener('pointercancel', up);
  holder.addEventListener('wheel', (e) => { e.preventDefault(); st.s = Math.max(0.3, Math.min(3, st.s * (e.deltaY < 0 ? 1.08 : 0.92))); apply(); }, { passive: false });
  return { reset() { st.x = 0; st.y = 0; st.s = 1; apply(); } };
}

// 拍照：相機畫面 + 娃娃合成 PNG
async function snapshot(stage) {
  const rect = stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = rect.width * dpr; cv.height = rect.height * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const video = $('#arVideo', stage);
  if (video && video.srcObject && video.videoWidth) {
    const vr = video.videoWidth / video.videoHeight, sr = rect.width / rect.height;
    let sw = video.videoWidth, sh = video.videoHeight, sx = 0, sy = 0;
    if (vr > sr) { sw = sh * sr; sx = (video.videoWidth - sw) / 2; } else { sh = sw / sr; sy = (video.videoHeight - sh) / 2; }
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, rect.width, rect.height);
  } else {
    ctx.fillStyle = '#fdf8f1'; ctx.fillRect(0, 0, rect.width, rect.height);
  }
  const svg = $('svg.doll', stage);
  const sr2 = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true);
  clone.setAttribute('width', sr2.width); clone.setAttribute('height', sr2.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  const img = new Image();
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
  ctx.drawImage(img, sr2.left - rect.left, sr2.top - rect.top, sr2.width, sr2.height);
  URL.revokeObjectURL(url);
  ctx.fillStyle = 'rgba(216,106,88,.9)'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText('奔向帥潮之路 #OOTD', 12, rect.height - 14);
  const a = document.createElement('a');
  a.download = 'ootd.png'; a.href = cv.toDataURL('image/png'); a.click();
}

async function toggleCamera(stage, btn) {
  const video = $('#arVideo', stage);
  if (video.srcObject) {
    Scanner.stop(); video.srcObject = null; stage.classList.remove('ar'); btn.classList.remove('on');
    return false;
  }
  try {
    await Scanner.startCamera(video);
    stage.classList.add('ar'); btn.classList.add('on');
    return true;
  } catch (e) { toast(cameraError(e), 3500); return false; }
}
function cameraError(e) {
  if (e && e.name === 'NotAllowedError') return '相機權限被拒絕。請在瀏覽器設定允許相機。';
  if (location.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return '手機要用 https 網址才能開相機（例如 GitHub Pages）。';
  return (e && e.message) || '無法開啟相機';
}

function tryonView() {
  let tab = store.get('tab', 'look');
  let guides = store.get('guides', true);
  let showScore = store.get('showScore', true);
  view.innerHTML = `
  <section class="split">
    <div class="stage-col">
      ${stageHTML(false)}
      <div class="tools">
        <button class="chip" id="bCam">📷 AR 鏡頭</button>
        <button class="chip ${guides ? 'on' : ''}" id="bGuide">📏 輪廓尺</button>
        <button class="chip" id="bShot">💾 拍照</button>
        <button class="chip" id="bBest">✨ 幫我搭</button>
        <button class="chip" id="bRand">🎲 隨機</button>
        <button class="chip" id="bClear">🧺 脫掉</button>
      </div>
    </div>
    <div class="panel">
      <div class="tabs">${SLOT_TABS.map((t) => `<button data-t="${t.k}">${t.name}</button>`).join('')}</div>
      <div id="tabBody" class="tab-body"></div>
      <div class="scorebox">
        <div class="row between"><b>這套對 <span id="bodyName"></span> 的分數</b>
          <label class="muted small"><input type="checkbox" id="cScore" ${showScore ? 'checked' : ''}> 顯示分數</label></div>
        <div id="scoreList"></div>
      </div>
    </div>
  </section>`;
  const stage = $('#stage'), holder = $('#dollHolder');
  const drag = makeDraggable(holder);

  const redraw = () => {
    holder.innerHTML = doll(avatar.body, outfitWear(), { guides });
    const sil = renderDoll.lastSil;
    const b = BODIES[avatar.body];
    $('#bodyName').textContent = `${b.en} ${b.name}`;
    const worn = Object.values(outfit).filter(Boolean);
    let total = 0;
    const rows = worn.map((o) => {
      const n = scoreOf(o.id, avatar.body); total += n;
      return `<li>${showScore ? badge(n) : '<span class="score hidden">?</span>'}<div><b>${ITEMS[o.id].name}</b>${ITEMS[o.id].trap ? ' <span class="tag trap">陷阱</span>' : ''}
        <div class="muted small">${showScore ? esc(reasonOf(o.id, avatar.body)) : esc(ITEMS[o.id].line)}</div></div></li>`;
    }).join('');
    $('#scoreList').innerHTML = `
      <p class="goal"><b>${b.name}：</b>${b.desc}<br><b>目標：</b>${b.goal}</p>
      <ul class="score-list">${rows || '<li class="muted">還沒穿任何卡牌上的衣服</li>'}</ul>
      ${worn.length ? `<div class="total">合計 ${showScore ? badge(total) : '<span class="score hidden">?</span>'}<span class="muted small">（桌遊每局只亮 2 張，這裡是整套參考）</span></div>` : ''}
      <div class="sil">輪廓尺　肩 <b>${sil.shoulder * 2}</b>　腰 <b>${sil.waist * 2}</b>　臀 <b>${sil.hip * 2}</b>
        <span class="muted small">（腰／肩 = ${(sil.waist / sil.shoulder).toFixed(2)}，腰／臀 = ${(sil.waist / sil.hip).toFixed(2)}）</span></div>`;
    saveLook();
  };

  const swatches = (list, cur, attr) => `<div class="swatches">${list.map((c) => `<button class="sw ${c === cur ? 'on' : ''}" style="background:${c}" data-${attr}="${c}" aria-label="${c}"></button>`).join('')}
    <label class="sw custom" title="自訂顏色"><input type="color" value="${cur || '#cccccc'}" data-${attr}-custom></label></div>`;

  const itemTile = (id, on, slotKey) => `<button class="tile ${on ? 'on' : ''}" data-item="${id}" data-slot="${slotKey}">
      <img src="${cardImg(id)}" alt="" loading="lazy"><span>${ITEMS[id].name}</span>${ITEMS[id].trap ? '<i class="tag trap">陷阱</i>' : ''}</button>`;

  const styleEditor = (slotKey) => {
    const o = outfit[slotKey]; if (!o) return '';
    const col = o.color || ITEMS[o.id].color;
    return `<div class="editor" data-slot="${slotKey}">
      <div class="label">${ITEMS[o.id].name}：顏色</div>${swatches(PALETTE, col, 'color')}
      <div class="label">花紋</div><div class="seg">${Object.entries(PATTERNS).map(([k, v]) => `<button data-pattern="${k}" class="${(o.pattern || 'solid') === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      <p class="muted small">輪廓：${ITEMS[o.id].line}</p></div>`;
  };

  const renderTab = () => {
    $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const tb = $('#tabBody');
    if (tab === 'look') {
      tb.innerHTML = `
        <div class="label">身形</div>
        <div class="seg body-seg">${BODY_ORDER.map((k) => `<button data-body="${k}" class="${avatar.body === k ? 'on' : ''}"><b>${k}</b>${BODIES[k].name}</button>`).join('')}</div>
        <div class="label">膚色</div>${swatches(SKINS, avatar.skin, 'skin')}
        <div class="label">髮型</div><div class="seg">${Object.entries(HAIR_STYLES).map(([k, v]) => `<button data-hair="${k}" class="${avatar.hairStyle === k ? 'on' : ''}">${v}</button>`).join('')}</div>
        <div class="label">髮色</div>${swatches(HAIR_COLORS, avatar.hairColor, 'haircolor')}`;
    } else if (tab === 'extra') {
      tb.innerHTML = Object.entries(EXTRAS).map(([k, opts]) => `<div class="label">${{ hat: '帽子', glasses: '眼鏡', bag: '包包', shoes: '鞋子' }[k]}</div>
        <div class="seg">${Object.entries(opts).map(([v, n]) => `<button data-extra="${k}" data-v="${v}" class="${avatar.extras[k] === v ? 'on' : ''}">${n}</button>`).join('')}</div>`).join('')
        + '<p class="muted small">小物只是造型，不在卡牌裡，不計分。</p>';
    } else if (tab === 'acc') {
      tb.innerHTML = `<div class="tiles">${itemTile('a1', !!outfit.belt, 'belt')}${itemTile('a2', !!outfit.scarf, 'scarf')}</div>
        <p class="muted small">再點一次可以拿掉。</p>${styleEditor('belt')}${styleEditor('scarf')}`;
    } else {
      const t = SLOT_TABS.find((x) => x.k === tab);
      tb.innerHTML = `<div class="tiles"><button class="tile none ${!outfit[tab] ? 'on' : ''}" data-item="" data-slot="${tab}"><span>不穿</span></button>
        ${t.ids.map((id) => itemTile(id, outfit[tab] && outfit[tab].id === id, tab)).join('')}</div>${styleEditor(tab)}`;
    }
  };

  $('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; store.set('tab', tab); renderTab(); });
  $('#tabBody').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const ed = b.closest('.editor');
    if (b.dataset.body) avatar.body = b.dataset.body;
    else if (b.dataset.skin) avatar.skin = b.dataset.skin;
    else if (b.dataset.hair) avatar.hairStyle = b.dataset.hair;
    else if (b.dataset.haircolor) avatar.hairColor = b.dataset.haircolor;
    else if (b.dataset.extra) avatar.extras[b.dataset.extra] = b.dataset.v;
    else if (b.dataset.slot !== undefined && b.classList.contains('tile')) {
      const slot = b.dataset.slot, id = b.dataset.item;
      if (!id || (outfit[slot] && outfit[slot].id === id && (slot === 'belt' || slot === 'scarf'))) outfit[slot] = null;
      else outfit[slot] = { id, color: null, pattern: 'solid' };
    } else if (ed && b.dataset.color) outfit[ed.dataset.slot].color = b.dataset.color;
    else if (ed && b.dataset.pattern) outfit[ed.dataset.slot].pattern = b.dataset.pattern;
    else return;
    renderTab(); redraw();
  });
  $('#tabBody').addEventListener('input', (e) => {
    const t = e.target; if (t.type !== 'color') return;
    const ed = t.closest('.editor');
    if (t.hasAttribute('data-skin-custom')) avatar.skin = t.value;
    else if (t.hasAttribute('data-haircolor-custom')) avatar.hairColor = t.value;
    else if (ed) outfit[ed.dataset.slot].color = t.value;
    redraw();
  });
  $('#cScore').addEventListener('change', (e) => { showScore = e.target.checked; store.set('showScore', showScore); redraw(); });
  $('#bGuide').onclick = (e) => { guides = !guides; store.set('guides', guides); e.currentTarget.classList.toggle('on', guides); redraw(); };
  $('#bCam').onclick = async (e) => { const on = await toggleCamera(stage, e.currentTarget); $('#arHint').textContent = on ? '拖曳移動娃娃，雙指或滾輪縮放' : ''; if (!on) drag.reset(); };
  $('#bShot').onclick = () => snapshot(stage).catch(() => toast('拍照失敗'));
  $('#bBest').onclick = () => {
    const pick = (ids) => ids.filter((id) => !ITEMS[id].trap).sort((a, b) => scoreOf(b, avatar.body) - scoreOf(a, avatar.body))[0];
    const best = (ids) => { const id = pick(ids); return scoreOf(id, avatar.body) >= 0 ? { id, color: null, pattern: 'solid' } : null; };
    outfit.top = best(['t1', 't2', 't3']); outfit.bottom = best(['p1', 'p2', 'p3']); outfit.outer = best(['j1', 'j2', 'c1', 'c2']);
    outfit.belt = scoreOf('a1', avatar.body) > 0 && !(outfit.outer && outfit.outer.id === 'c2') ? { id: 'a1', color: null, pattern: 'solid' } : null;
    outfit.scarf = scoreOf('a2', avatar.body) > 0 ? { id: 'a2', color: null, pattern: 'solid' } : null;
    toast(`已替 ${BODIES[avatar.body].name} 挑每個部位分數最高的單品`);
    renderTab(); redraw();
  };
  $('#bRand').onclick = () => {
    const r = (a) => a[Math.floor(Math.random() * a.length)];
    const col = () => r(PALETTE), pat = () => r(['solid', 'solid', 'stripe', 'check', 'dot']);
    outfit.top = { id: r(['t1', 't2', 't3', 'x1', 'x3']), color: col(), pattern: pat() };
    outfit.bottom = { id: r(['p1', 'p2', 'p3', 'x2']), color: col(), pattern: 'solid' };
    outfit.outer = Math.random() < 0.5 ? { id: r(['j1', 'j2', 'c1', 'c2']), color: col(), pattern: 'solid' } : null;
    outfit.belt = Math.random() < 0.3 ? { id: 'a1', color: null, pattern: 'solid' } : null;
    outfit.scarf = Math.random() < 0.3 ? { id: 'a2', color: col(), pattern: pat() } : null;
    renderTab(); redraw();
  };
  $('#bClear').onclick = () => { ['top', 'bottom', 'outer', 'belt', 'scarf'].forEach((k) => (outfit[k] = null)); renderTab(); redraw(); };
  renderTab(); redraw();
}

// ---------- 掃卡 AR ----------
function scanView() {
  const st = store.get('scan', { body: avatar.body, items: [] });
  view.innerHTML = `
  <section class="split">
    <div class="stage-col">
      ${stageHTML(true)}
      <div class="tools">
        <button class="chip primary" id="bCam">📷 開啟相機掃卡</button>
        <button class="chip" id="bShot">💾 拍照</button>
        <button class="chip" id="bReset">↺ 重來</button>
      </div>
    </div>
    <div class="panel">
      <h2 class="h">掃卡試穿・對答案</h2>
      <p class="muted small">先掃身形卡，再掃亮出的衣服卡。相機畫面上的娃娃會換成你的身形並穿上衣服。</p>
      <div class="label">身形</div>
      <div class="seg body-seg" id="bodySeg">${BODY_ORDER.map((k) => `<button data-body="${k}"><b>${k}</b>${BODIES[k].name}</button>`).join('')}</div>
      <div class="label">亮出的牌 <span class="muted small">（點一下移除）</span></div>
      <div class="chips" id="chips"></div>
      <div class="row">
        <select id="manual"><option value="">＋ 沒有相機？手動加牌</option>${ITEM_ORDER.map((id) => `<option value="${id}">${ITEMS[id].type}｜${ITEMS[id].name}</option>`).join('')}</select>
      </div>
      <button class="btn primary wide" id="bReveal">翻開答案</button>
      <div id="result"></div>
    </div>
  </section>`;
  const stage = $('#stage'), holder = $('#dollHolder');
  makeDraggable(holder);
  let revealed = false;
  const draw = (popId) => {
    holder.innerHTML = doll(st.body, st.items.map((id) => ({ id })), { guides: true });
    if (popId) { holder.classList.remove('pop'); void holder.offsetWidth; holder.classList.add('pop'); }
    $$('#bodySeg button').forEach((b) => b.classList.toggle('on', b.dataset.body === st.body));
    $('#chips').innerHTML = st.items.map((id, i) => `<button class="cardchip" data-i="${i}"><img src="${cardImg(id)}" alt=""><span>${ITEMS[id].name}</span></button>`).join('')
      || '<span class="muted small">還沒掃到衣服卡</span>';
    if (st.items.length > 2) $('#chips').insertAdjacentHTML('beforeend', '<p class="warn small">桌遊每局只亮 2 張；這裡仍會全部計算。</p>');
    $('#result').innerHTML = revealed ? resultHTML(st.body, st.items) : '';
    store.set('scan', st);
  };
  const onCode = (text) => {
    const c = parseCardCode(text);
    if (!c) { toast('這不是本遊戲的卡牌 QR Code'); return; }
    revealed = false;
    if (c.kind === 'body') { st.body = c.id; toast(`身形：${BODIES[c.id].name}`); }
    else { st.items.push(c.id); toast(`穿上：${ITEMS[c.id].name}`); }
    draw(true);
  };
  $('#bCam').onclick = async (e) => {
    const btn = e.currentTarget, video = $('#arVideo');
    if (video.srcObject) { Scanner.stop(); video.srcObject = null; stage.classList.remove('ar'); btn.textContent = '📷 開啟相機掃卡'; return; }
    try {
      await Scanner.start(video, onCode);
      stage.classList.add('ar'); btn.textContent = '⏹ 關閉相機';
      $('#arHint').textContent = '對準卡牌上的 QR Code';
    } catch (err) { toast(cameraError(err), 3500); }
  };
  $('#bodySeg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.body = b.dataset.body; revealed = false; draw(true); };
  $('#chips').onclick = (e) => { const b = e.target.closest('.cardchip'); if (!b) return; st.items.splice(+b.dataset.i, 1); revealed = false; draw(); };
  $('#manual').onchange = (e) => { if (e.target.value) { st.items.push(e.target.value); revealed = false; draw(true); } e.target.value = ''; };
  $('#bReveal').onclick = () => { if (!st.items.length) return toast('先掃或加入至少一張牌'); revealed = true; draw(); $('#result').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  $('#bReset').onclick = () => { st.items = []; revealed = false; draw(); };
  $('#bShot').onclick = () => snapshot(stage).catch(() => toast('拍照失敗'));
  draw();
}

function resultHTML(body, items) {
  let total = 0;
  const rows = items.map((id) => {
    const n = scoreOf(id, body); total += n;
    return `<li>${badge(n)}<div><b>${ITEMS[id].name}</b>${ITEMS[id].trap ? ' <span class="tag trap">陷阱</span>' : ''}
      <div class="small">${esc(reasonOf(id, body))}</div><div class="muted small">${SCORE_MEANING[n]}</div></div></li>`;
  }).join('');
  return `<div class="result"><ul class="score-list">${rows}</ul><div class="total">${BODIES[body].name}合計 ${badge(total)}</div></div>`;
}

// ---------- 卡牌頁（QR Code 落地頁） ----------
function cardView(code) {
  const c = parseCardCode(code);
  if (!c) { view.innerHTML = '<section class="center pad"><h2>找不到這張卡</h2><a class="btn" href="#/cards">看所有卡牌</a></section>'; return; }
  if (c.kind === 'body') {
    const b = BODIES[c.id];
    view.innerHTML = `<section class="split card-page">
      <div class="stage-col"><div class="stage">${doll(c.id, [], { guides: true })}</div></div>
      <div class="panel">
        <p class="kicker">身形卡 ${c.id}</p><h1>${b.name}</h1>
        <img class="card-img" src="${cardImg(c.id)}" alt="${b.name}卡牌">
        <p>${b.desc}</p><p><b>搭配目標：</b>${b.goal}</p>
        <div class="btns"><button class="btn primary" id="bUse">用這個身形試穿</button><a class="btn" href="#/scan">去掃衣服卡</a></div>
      </div></section>`;
    $('#bUse').onclick = () => { avatar.body = c.id; saveLook(); location.hash = '#/tryon'; };
    const st = store.get('scan', { body: 'H', items: [] }); st.body = c.id; store.set('scan', st);
    return;
  }
  const it = ITEMS[c.id];
  let body = store.get('scan', {}).body || avatar.body;
  let show = false;
  view.innerHTML = `<section class="split card-page">
    <div class="stage-col"><div class="stage" id="cstage"></div>
      <div class="seg body-seg" id="bodySeg">${BODY_ORDER.map((k) => `<button data-body="${k}"><b>${k}</b>${BODIES[k].name}</button>`).join('')}</div></div>
    <div class="panel">
      <p class="kicker">${it.type}卡</p><h1>${it.name}${it.trap ? ' <span class="tag trap">陷阱</span>' : ''}</h1>
      <img class="card-img" src="${cardImg(c.id)}" alt="${it.name}卡牌">
      <p><b>輪廓：</b>${it.line}</p>
      <div id="ans"></div>
      <div class="btns"><button class="btn primary" id="bShow">對答案（顯示分數）</button>
        <button class="btn" id="bAdd">加到掃卡試穿</button><button class="btn" id="bWear">穿去試衣間</button></div>
      <p class="muted small">遊戲中請大家都說完分數再按「對答案」。</p>
    </div></section>`;
  const draw = () => {
    $('#cstage').innerHTML = doll(body, [{ id: c.id }], { guides: true });
    $$('#bodySeg button').forEach((b) => b.classList.toggle('on', b.dataset.body === body));
    $('#ans').innerHTML = show ? `<div class="result"><ul class="score-list"><li>${badge(scoreOf(c.id, body))}<div><b>對${BODIES[body].name}</b><div class="small">${esc(reasonOf(c.id, body))}</div></div></li></ul>
      <table class="mini"><tr>${BODY_ORDER.map((k) => `<th>${k}</th>`).join('')}</tr><tr>${BODY_ORDER.map((k) => `<td>${badge(scoreOf(c.id, k))}</td>`).join('')}</tr></table></div>` : '';
  };
  $('#bodySeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { body = b.dataset.body; draw(); } };
  $('#bShow').onclick = () => { show = !show; $('#bShow').textContent = show ? '隱藏分數' : '對答案（顯示分數）'; draw(); };
  $('#bAdd').onclick = () => { const st = store.get('scan', { body, items: [] }); st.items.push(c.id); store.set('scan', st); location.hash = '#/scan'; };
  $('#bWear').onclick = () => { const slot = it.slot; outfit[slot] = { id: c.id, color: null, pattern: 'solid' }; avatar.body = body; saveLook(); location.hash = '#/tryon'; };
  draw();
}

// ---------- 卡牌圖鑑 ----------
function cardsView() {
  const group = (title, ids) => `<h2 class="h">${title}</h2><div class="gallery">${ids.map((id) => {
    const name = BODIES[id] ? BODIES[id].name : ITEMS[id].name;
    return `<a href="#/c/${id}" class="gcard"><img src="${cardImg(id)}" alt="${name}" loading="lazy"><span>${name}</span></a>`;
  }).join('')}</div>`;
  view.innerHTML = `<section class="pad">
    <p class="muted">每張實體卡上的 QR Code 都會開到這裡對應的卡牌頁。<a href="#/print">列印 QR Code 貼紙 →</a></p>
    ${group('身形卡（5 張）', BODY_ORDER)}
    ${group('衣服（16 張）', ['t1', 't2', 't3', 'p1', 'p2', 'p3', 'j1', 'j2'])}
    ${group('外套（4 張）', ['c1', 'c2'])}
    ${group('配飾（4 張）', ['a1', 'a2'])}
    ${group('陷阱（3 張）', ['x1', 'x2', 'x3'])}
    <h2 class="h">完整計分表</h2>
    <details><summary>老師／關主用：展開計分表（遊戲中別給玩家看）</summary>
    <table class="table"><tr><th>牌</th>${BODY_ORDER.map((k) => `<th>${k} ${BODIES[k].name}</th>`).join('')}</tr>
      ${ITEM_ORDER.map((id) => `<tr><td>${ITEMS[id].name}</td>${BODY_ORDER.map((k) => `<td>${badge(scoreOf(id, k))}</td>`).join('')}</tr>`).join('')}</table></details>
  </section>`;
}

// ---------- 計分模式 ----------
function newGame(names) {
  return { players: names.map((n) => ({ name: n })), round: 0, phase: 'play', rounds: [blankRound(names.length)] };
}
function blankRound(n) { return Array.from({ length: n }, () => ({ body: '', cards: ['', ''], guess: ['', ''] })); }
function entryStats(e) {
  const s = e.cards.map((id) => scoreOf(id, e.body));
  return { total: s[0] + s[1], scores: s, c3: s.filter((x) => x === -3).length, c2: s.filter((x) => x === -2).length, c1: s.filter((x) => x === -1).length };
}
function rank(rows) {
  // rows: [{ idx, total, c3, c2, c1 }] → 依規則排序並給名次（完全相同為並列）
  const key = (r) => [-r.total, r.c3, r.c2, r.c1];
  const sorted = rows.slice().sort((a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < 4; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; });
  let place = 0;
  sorted.forEach((r, i) => { if (i === 0 || key(r).join() !== key(sorted[i - 1]).join()) place = i + 1; r.place = place; });
  return sorted;
}

function gameView() {
  let g = store.get('game', null);
  const save = () => store.set('game', g);
  const render = () => {
    if (!g) return setupHTML();
    if (g.phase === 'final') return finalHTML();
    return roundHTML();
  };

  const setupHTML = () => {
    const names = store.get('names', ['玩家 1', '玩家 2', '玩家 3', '玩家 4']);
    view.innerHTML = `<section class="pad narrow">
      <h1>計分模式</h1><p class="muted">2–4 人，一場 3 局。每局抽身形、選 2 張亮出、先說分數，再一起翻答案。</p>
      <div class="label">人數</div><div class="seg" id="nSeg">${[2, 3, 4].map((n) => `<button data-n="${n}">${n} 人</button>`).join('')}</div>
      <div id="nameBox"></div>
      <button class="btn primary wide" id="bStart">開始第 1 局</button></section>`;
    let n = store.get('nplayers', 3);
    const drawNames = () => {
      $$('#nSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
      $('#nameBox').innerHTML = Array.from({ length: n }, (_, i) => `<input class="input" data-i="${i}" value="${esc(names[i] || '玩家 ' + (i + 1))}" maxlength="10">`).join('');
    };
    $('#nSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { n = +b.dataset.n; store.set('nplayers', n); drawNames(); } };
    $('#bStart').onclick = () => {
      const ns = $$('#nameBox input').map((x, i) => x.value.trim() || '玩家 ' + (i + 1));
      store.set('names', ns.concat(names.slice(ns.length)));
      g = newGame(ns); save(); render();
    };
    drawNames();
  };

  const cardOptions = (cur) => `<option value="">選牌…</option>${['衣服', '外套', '配飾', '陷阱'].map((t) => `<optgroup label="${t}">${ITEM_ORDER.filter((id) => ITEMS[id].type === t).map((id) => `<option value="${id}" ${cur === id ? 'selected' : ''}>${ITEMS[id].name}</option>`).join('')}</optgroup>`).join('')}`;
  const guessOptions = (cur) => `<option value="">猜幾分</option>${[1, 0, -1, -2, -3].map((v) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${fmtScore(v)}</option>`).join('')}`;

  const roundHTML = () => {
    const R = g.rounds[g.round];
    const revealed = g.phase === 'reveal';
    const ready = R.every((e) => e.body && e.cards[0] && e.cards[1]);
    const usedBodies = R.map((e) => e.body).filter(Boolean);
    const dupBody = usedBodies.length !== new Set(usedBodies).size;
    let ranking = '';
    if (revealed) {
      const rows = rank(R.map((e, idx) => Object.assign({ idx }, entryStats(e))));
      ranking = `<div class="podium"><h2>第 ${g.round + 1} 局結果</h2><ol>${rows.map((r) => `<li class="${r.place === 1 ? 'win' : ''}"><b>${r.place === 1 ? '👑 ' : ''}第 ${r.place} 名</b> ${esc(g.players[r.idx].name)}　${badge(r.total)}
        <span class="muted small">（-3×${r.c3}、-2×${r.c2}、-1×${r.c1}）</span></li>`).join('')}</ol>
        <button class="btn primary wide" id="bNext">${g.round < 2 ? `下一局（第 ${g.round + 2} 局）` : '看整場結果'}</button></div>`;
    }
    view.innerHTML = `<section class="pad">
      <div class="row between"><h1>第 ${g.round + 1} / 3 局</h1><button class="btn small" id="bQuit">重新開始</button></div>
      <p class="muted small">${revealed ? '說錯的那張，就以這裡的分數為準。' : '每人選好身形和亮出的 2 張牌（可以用 📷 掃卡）。大家都說完分數再按「翻開答案」。猜分欄可不填。'}</p>
      ${dupBody ? '<p class="warn">同一局每種身形卡只有 1 張，請檢查是否有人選重複。</p>' : ''}
      <div class="players">${R.map((e, i) => {
        const p = g.players[i];
        if (revealed) {
          const s = entryStats(e);
          return `<div class="pcard"><div class="row between"><b>${esc(p.name)}</b><span>${BODIES[e.body].en} ${BODIES[e.body].name}</span></div>
            <div class="pdoll">${doll(e.body, e.cards.map((id) => ({ id })), { guides: true })}</div>
            <ul class="score-list">${e.cards.map((id, k) => {
              const n = s.scores[k], gs = e.guess[k];
              const gm = gs === '' ? '' : (+gs === n ? '<span class="ok">猜對</span>' : `<span class="ng">猜 ${fmtScore(+gs)}</span>`);
              return `<li>${badge(n)}<div><b>${ITEMS[id].name}</b> ${gm}<div class="small muted">${esc(reasonOf(id, e.body))}</div></div></li>`;
            }).join('')}</ul><div class="total">本局 ${badge(s.total)}</div></div>`;
        }
        return `<div class="pcard"><div class="row between"><b>${esc(p.name)}</b><button class="chip" data-scan="${i}">📷 掃卡</button></div>
          <div class="label">身形</div>
          <div class="seg body-seg sm">${BODY_ORDER.map((k) => `<button data-p="${i}" data-body="${k}" class="${e.body === k ? 'on' : ''}">${k}</button>`).join('')}</div>
          ${[0, 1].map((k) => `<div class="row"><select data-p="${i}" data-card="${k}">${cardOptions(e.cards[k])}</select><select data-p="${i}" data-guess="${k}" class="guess">${guessOptions(e.guess[k])}</select></div>`).join('')}
        </div>`;
      }).join('')}</div>
      ${revealed ? ranking : `<button class="btn primary wide" id="bReveal" ${ready ? '' : 'disabled'}>大家都說完了，翻開答案</button>`}
      ${scoreTable()}</section>`;

    $('#bQuit').onclick = () => { if (confirm('確定要放棄這一場、重新設定玩家？')) { g = null; store.set('game', null); render(); } };
    if (revealed) {
      $('#bNext').onclick = () => {
        if (g.round < 2) { g.round++; g.rounds.push(blankRound(g.players.length)); g.phase = 'play'; } else g.phase = 'final';
        save(); render();
      };
      return;
    }
    view.querySelector('.players').addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.body) { R[+b.dataset.p].body = b.dataset.body; save(); render(); }
      if (b.dataset.scan) openScan(+b.dataset.scan);
    });
    view.querySelector('.players').addEventListener('change', (ev) => {
      const s = ev.target; const e = R[+s.dataset.p];
      if (s.dataset.card !== undefined) e.cards[+s.dataset.card] = s.value;
      if (s.dataset.guess !== undefined) e.guess[+s.dataset.guess] = s.value;
      save(); render();
    });
    $('#bReveal').onclick = () => { g.phase = 'reveal'; save(); render(); };
  };

  const openScan = (pi) => {
    const R = g.rounds[g.round];
    openScanModal(`${g.players[pi].name}：掃身形卡和 2 張牌`, (c) => {
      const e = R[pi];
      if (c.kind === 'body') { e.body = c.id; save(); return `身形：${BODIES[c.id].name}`; }
      const k = e.cards[0] ? (e.cards[1] ? -1 : 1) : 0;
      if (k < 0) return '已經有 2 張牌了。要換牌請用下拉選單。';
      e.cards[k] = c.id; save();
      return `第 ${k + 1} 張：${ITEMS[c.id].name}`;
    }, render);
  };

  const scoreTable = () => {
    const cnt = g.phase === 'play' ? g.round : g.round + 1;
    if (!cnt) return '';
    return `<h2 class="h">累計</h2><table class="table"><tr><th>玩家</th>${Array.from({ length: cnt }, (_, r) => `<th>第 ${r + 1} 局</th>`).join('')}<th>總分</th></tr>
      ${g.players.map((p, i) => { let t = 0; return `<tr><td>${esc(p.name)}</td>${Array.from({ length: cnt }, (_, r) => { const s = entryStats(g.rounds[r][i]); t += s.total; return `<td>${BODIES[g.rounds[r][i].body].en} ${badge(s.total)}</td>`; }).join('')}<td>${badge(t)}</td></tr>`; }).join('')}</table>`;
  };

  const finalHTML = () => {
    const rows = rank(g.players.map((p, i) => {
      const agg = { idx: i, total: 0, c3: 0, c2: 0, c1: 0, right: 0, guessed: 0 };
      g.rounds.forEach((R) => {
        const s = entryStats(R[i]); agg.total += s.total; agg.c3 += s.c3; agg.c2 += s.c2; agg.c1 += s.c1;
        R[i].guess.forEach((gs, k) => { if (gs !== '') { agg.guessed++; if (+gs === s.scores[k]) agg.right++; } });
      });
      return agg;
    }));
    const champs = rows.filter((r) => r.place === 1);
    view.innerHTML = `<section class="pad narrow">
      <div class="podium big"><p class="kicker">整場結果</p>
        <h1>${champs.length > 1 ? '並列冠軍' : '冠軍'}：${champs.map((r) => esc(g.players[r.idx].name)).join('、')} 👑</h1>
        <ol>${rows.map((r) => `<li class="${r.place === 1 ? 'win' : ''}"><b>第 ${r.place} 名</b> ${esc(g.players[r.idx].name)}　${badge(r.total)}
          <span class="muted small">（-3×${r.c3}、-2×${r.c2}、-1×${r.c1}${r.guessed ? `；猜分命中 ${r.right}/${r.guessed}` : ''}）</span></li>`).join('')}</ol></div>
      ${scoreTable()}
      <div class="btns"><button class="btn primary" id="bAgain">同一批人再玩一場</button><button class="btn" id="bNew">換人重設</button></div></section>`;
    $('#bAgain').onclick = () => { g = newGame(g.players.map((p) => p.name)); save(); render(); };
    $('#bNew').onclick = () => { g = null; store.set('game', null); render(); };
  };
  render();
}

// 掃描視窗：handler(card) 回傳要顯示的訊息
function openScanModal(title, handler, onClose) {
  const m = $('#scanModal');
  $('#scanTitle').textContent = title;
  $('#scanMsg').textContent = '把卡牌上的 QR Code 放進框內';
  m.hidden = false;
  const close = () => { Scanner.stop(); m.hidden = true; $('#scanVideo').srcObject = null; onClose && onClose(); };
  $('#scanClose').onclick = close;
  Scanner.start($('#scanVideo'), (text) => {
    const c = parseCardCode(text);
    $('#scanMsg').textContent = c ? handler(c) : '這不是本遊戲的卡牌 QR Code';
  }).catch((e) => { $('#scanMsg').textContent = cameraError(e); });
  cleanup = close;
}

// ---------- QR Code 貼紙列印 ----------
function printView() {
  const base = store.get('qrbase', location.href.split('#')[0]);
  view.innerHTML = `<section class="pad">
    <div class="no-print">
      <h1>列印 QR Code 貼紙</h1>
      <p class="muted">網站上線後（例如 GitHub Pages），在那個網址打開這一頁再列印，QR Code 就會指向正式網址。每張貼紙貼在對應卡牌正面右上角。</p>
      <div class="label">網站網址</div><input class="input" id="qBase" value="${esc(base)}">
      <div class="label">貼紙大小</div><div class="seg" id="qSize">${[14, 18, 24].map((s) => `<button data-s="${s}">${s} mm</button>`).join('')}</div>
      <label class="small"><input type="checkbox" id="qDup" checked> 依實際張數重複（共 32 張）</label>
      <div class="btns"><button class="btn primary" id="qPrint">列印</button></div>
    </div>
    <div id="sheet" class="sheet"></div></section>`;
  let size = store.get('qrsize', 18);
  const draw = async () => {
    $$('#qSize button').forEach((b) => b.classList.toggle('on', +b.dataset.s === size));
    if (!window.qrcode) {
      $('#sheet').innerHTML = '<p class="muted">載入 QR Code 產生器…</p>';
      await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; s.onload = ok; s.onerror = fail; document.head.appendChild(s); })
        .catch(() => { $('#sheet').innerHTML = '<p class="warn">QR 產生器載入失敗，請確認網路。</p>'; });
      if (!window.qrcode) return;
    }
    const b = $('#qBase').value.trim();
    store.set('qrbase', b);
    const list = [];
    BODY_ORDER.forEach((k) => list.push([k, '身形 ' + k + ' ' + BODIES[k].name]));
    ITEM_ORDER.forEach((id) => { for (let i = 0; i < ($('#qDup').checked ? ITEMS[id].count : 1); i++) list.push([id, ITEMS[id].name]); });
    $('#sheet').innerHTML = list.map(([code, name]) => {
      const q = qrcode(0, 'M'); q.addData(b + '#/c/' + code); q.make();
      return `<div class="sticker" style="width:${size}mm"><div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div><span>${esc(name)}</span></div>`;
    }).join('');
  };
  $('#qSize').onclick = (e) => { const bt = e.target.closest('button'); if (bt) { size = +bt.dataset.s; store.set('qrsize', size); draw(); } };
  $('#qBase').onchange = draw; $('#qDup').onchange = draw;
  $('#qPrint').onclick = () => window.print();
  draw();
}

route();
