'use strict';
{
/* 폰에 남는 것은 이 폰의 등록 표시(DEV) 하나뿐이에요. 학생 정보, 사진, 비밀번호는 저장하지 않아요. */
const DEV = 'nyt_dev', AWAY_MS = 3 * 60000;
const store = { get() { try { return localStorage.getItem(DEV) || ''; } catch (e) { return store.m || ''; } }, set(v) { store.m = v; try { v ? localStorage.setItem(DEV, v) : localStorage.removeItem(DEV); } catch (e) {} } };
let sess = '', D = null, gate = 'pin', gerr = '', pin = '', regPin = '', busy = 0, sheet = null, pick = [], pop = null, undo = null, toastT = null;
let hwTab = 'todo', cls = '', photo = null, zoom = false, shown = 'home', away = 0, loadErr = '', sending = false;
let pics = new Map(), thumbs = new Map(), asked = new Set(), queue = [], running = 0;

const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const I = p => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {home:'<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',hw:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',res:'<path d="M5 20V11M12 20V4M19 20v-6"/>',voc:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M8 8h7M8 12h5"/>',lock:'<path d="M6 11h12v9H6z"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',back:'<path d="M15 5l-7 7 7 7"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>'};

/* ── 서버 ── */
async function api(b, quiet) {
  if (!window.API_URL) throw new Error('아직 서버에 연결하지 않은 앱이에요.');
  if (!quiet) { busy++; bar(); }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b), signal: ctl.signal, credentials: 'omit' });
    if (!r.ok) throw new TypeError('http');
    const o = await r.json();
    if (!o.ok) { const e = new Error(o.error || '처리하지 못했어요.'); e.code = o.code; e.told = true; throw e; }
    return o;
  } catch (e) {
    if (e.told) throw e;
    const x = new Error(e.name === 'AbortError' ? '응답이 너무 늦어요. 새로고침해서 확인해 주세요.' : '연결이 잘 안 돼요. 인터넷을 확인하고 다시 해 주세요.'); x.net = true; throw x;
  } finally { clearTimeout(t); if (!quiet) { busy--; bar(); } }
}
const call = (action, o, quiet) => api(Object.assign({ action, s: sess }, o), quiet);
function bar() { let b = $('.busy'); if (busy && !b) { b = document.createElement('div'); b.className = 'busy on'; b.setAttribute('role', 'status'); b.setAttribute('aria-label', '불러오는 중'); document.body.append(b); } if (!busy && b) b.remove(); }
function trouble(e) {
  if (e.code === 'locked') { lockNow(e.message); return; }
  if (e.code === 'register') { store.set(''); lockNow(e.message); return; }
  say(e.message); draw();
  if (e.code === 'stale' || e.net) refresh(true);
}
async function refresh(quiet) {
  const s = sess;
  try { const d = await call('data', {}, quiet); if (s !== sess) return; D = d; loadErr = ''; if (!D.classes.includes(cls)) cls = (D.tests[0] || {}).c || D.classes[0] || ''; }
  catch (e) { if (s !== sess) return; if (e.code) return trouble(e); if (!D) loadErr = e.message; else if (!quiet) say(e.message); }
  draw();
}

/* ── 잠금 ── */
function lockNow(msg) {
  sess = ''; D = null; pin = ''; regPin = ''; sheet = null; photo = null; pop = null; undo = null; clearTimeout(toastT);
  pics = new Map(); thumbs = new Map(); asked = new Set(); queue = [];
  gate = store.get() ? 'pin' : 'register'; gerr = msg || ''; draw();
}
async function enter(p) {
  try { await p; } catch (e) {
    if (e.code === 'register') { store.set(''); gate = 'register'; }
    if (e.code === 'setup') gate = 'code';
    gerr = e.message; pin = ''; draw(); return false;
  }
  return true;
}
const opened = o => { if (o.dev) store.set(o.dev); sess = o.s; gerr = ''; pin = ''; regPin = ''; open_(location.hash.slice(1) || 'home'); refresh(); };
async function pressPin(k) {
  if (sending) return;
  pin = k === 'x' ? pin.slice(0, -1) : (pin + k).slice(0, 6); gerr = ''; draw();
  if (pin.length < 6) return;
  sending = true;
  await enter(api({ action: 'unlock', dev: store.get(), pin }).then(opened)); sending = false;
}
const padHtml = () => `<div class="dots" role="status" aria-label="${pin.length}자리 누름">${[0,1,2,3,4,5].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div><div class="pad">${[1,2,3,4,5,6,7,8,9].map(n => `<button data-pin="${n}">${n}</button>`).join('')}<span></span><button data-pin="0">0</button><button class="txt" data-pin="x">지우기</button></div>`;
const pinField = '<label for="p1">앱을 열 때 누를 숫자 6자리<input id="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><label for="p2">한 번 더<input id="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>';
function gateHtml() {
  const head = '<h1>박나윤 국어<br>선생님용</h1>', err = `<p class="err" role="alert">${esc(gerr)}</p>`;
  if (gate === 'pin') return `<div class="lock">${head}<p>숫자 6자리를 눌러 주세요.</p>${err}${padHtml()}<button class="lk" data-gate="register">숫자를 잊었어요</button></div>`;
  if (gate === 'code') return `<div class="lock">${head}<form class="form" id="fcode"><p>처음이거나 비밀번호를 잊었을 때 써요. 선생님 지메일로 확인 코드를 보내 드려요.</p><button class="btn line" type="button" data-mail>확인 코드 메일로 받기</button><label for="code">확인 코드 8자리<input id="code" inputmode="numeric" maxlength="8" autocomplete="one-time-code"></label><label for="pw">새 비밀번호 (10자 이상)<input id="pw" type="password" maxlength="100" autocomplete="new-password"></label><label for="pw2">새 비밀번호 한 번 더<input id="pw2" type="password" maxlength="100" autocomplete="new-password"></label>${pinField}<p class="note">새로 정하면 전에 등록한 폰은 모두 끊겨요.</p>${err}<button class="btn navy">정하고 들어가기</button></form><button class="lk" data-gate="register">비밀번호로 들어가기</button></div>`;
  return `<div class="lock">${head}<form class="form" id="freg"><p>이 폰을 한 번 등록하면 다음부터는 숫자 6자리로 열어요.</p><label for="pw">비밀번호<input id="pw" type="password" maxlength="100" autocomplete="current-password"></label>${pinField}<label class="chk" for="only"><input id="only" type="checkbox">다른 폰은 모두 끊기</label>${err}<button class="btn navy">이 폰 등록하기</button></form><button class="lk" data-gate="code">처음이거나 비밀번호를 잊었어요</button></div>`;
}
app.addEventListener('submit', async e => {
  e.preventDefault(); if (sending) return;
  const v = id => ($('#' + id) || {}).value || '', no = t => { const p = $('.form .err'); gerr = t; if (p) p.textContent = t; };
  if (v('p1') !== v('p2')) return no('숫자 6자리 두 개가 서로 달라요.');
  if (!/^\d{6}$/.test(v('p1'))) return no('숫자 6자리를 정해 주세요.');
  let b;
  if (e.target.id === 'fcode') { if (v('pw') !== v('pw2')) return no('비밀번호 두 개가 서로 달라요.'); b = { action: 'setup', code: v('code'), pw: v('pw'), pin: v('p1') }; }
  else b = { action: 'register', pw: v('pw'), pin: v('p1'), only: $('#only').checked };
  sending = true; no('확인하고 있어요.');
  try { opened(await api(b)); } catch (x) { if (x.code === 'setup') { gate = 'code'; gerr = x.message; draw(); } else no(x.message); }
  sending = false;
});

/* ── 보여 주기 도우미 ── */
const kst = t => new Date(t + 9 * 36e5).toISOString();
function when(s) {
  if (!s) return '';
  const d = s.slice(0, 10), n = Date.now(), day = d === kst(n).slice(0, 10) ? '오늘' : d === kst(n - 864e5).slice(0, 10) ? '어제' : Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
  const m = s.slice(11).match(/^(\d{1,2}):(\d{2})/); if (!m) return day;
  const h = Number(m[1]); return `${day} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m[2]}`;
}
const md = d => d ? Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8, 10)) + '일' : '';
function sendDay() { const t = kst(Date.now()).slice(11, 16); return t < '11:59' ? '오늘' : '내일'; }
const HW = () => D.hw, todo = () => D.hw.filter(h => h.todo), byId = id => D.hw.find(h => h.id === id), T = id => D.tests.find(t => t.id === id);
const short = h => { const p = h.why.replace(/^⚠\s*/, '').split(/[.:]\s|\n| → /).map(x => x.trim().replace(/\.$/, '')).filter(Boolean), w = (p[0] || '').length < 12 && p[1] ? p[0] + ', ' + p[1] : p[0] || ''; return w.length > 40 ? w.slice(0, 39) + '…' : w; };
const wkName = w => { const x = D.weekList.find(k => k.w === w); return x && x.name ? x.name : w + '주차'; };
const wk = a => a.length ? a.map(wkName).join(', ') : '열린 시험 없음';
const okN = t => t.rows.filter(r => r.ok), noN = t => t.rows.filter(r => !r.ok);

const pill = h => h.judge ? `<span class="pill ${h.judge === '통과' ? 'ok' : 'no'}">${esc(h.judge)}</span>` : h.wait ? '<span class="pill">검사 전</span>' : `<span class="pill ${h.r === '통과' ? 'ok' : h.r === '미흡' ? 'no' : 'chk'}">${h.r === '미흡' ? '미흡해 보임' : esc(h.r)}</span>`;
const stateTxt = h => h.done === 'sent' ? '재제출 카톡 나감' : h.done === 'skip' ? '재제출 카톡에서 뺀 과제' : h.later ? '그 뒤에 다시 냈어요' : h.judge === '미흡' ? (h.reach ? sendDay() + ' 낮 12시에 카톡' : '카톡이 자동으로 안 나가요') : h.done === 'applied' ? '엑셀에 들어감' : h.judge === '통과' ? '엑셀에 들어갈 차례' : h.wait ? when(h.when) + ' 제출' : short(h);
const thumb = h => `<span class="thumb" data-th="${esc(h.id)}">${thumbs.get(h.id) ? `<img alt="" src="${thumbs.get(h.id)}">` : I(IC.hw)}</span>`;
const hwRow = h => `<button class="row" data-go="hw-${esc(h.id)}">${thumb(h)}<span class="t"><b>${esc(h.n)}</b><small>${esc(h.c)} · ${esc(h.name || h.task)}</small><small>${esc(stateTxt(h))}</small></span>${pill(h)}</button>`;
const sbar = t => { const all = t.rows.length + t.miss.length + (t.ing || []).length || 1, a = okN(t).length, b = noN(t).length; return `<svg class="sb" viewBox="0 0 100 4" preserveAspectRatio="none" width="100%" height="14" aria-hidden="true"><rect width="100" height="4" fill="#D5D9E0"/><rect width="${a / all * 100}" height="4" fill="#1E3A6E"/><rect x="${a / all * 100}" width="${b / all * 100}" height="4" fill="#D3564B"/></svg>`; };
const head = (t, p, back) => `<header class="top"><div class="bar">${back ? `<button class="icon" data-go="${back}" aria-label="뒤로">${I(IC.back)}</button>` : `<small>박나윤 국어 · 선생님용</small><button class="icon" data-lock aria-label="앱 잠그기">${I(IC.lock)}</button>`}</div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</header>`;
const stamp = () => `<p class="stamp">${when(D.at)} 기준 <button data-refresh>새로고침</button></p>`;
function nav(on) {
  const n = todo().length;
  return `<nav aria-label="메뉴"><div>${[['home','홈','home'],['homework','과제','hw'],['results','시험 결과','res'],['vocab','어휘','voc']].map(x => `<button data-go="${x[0]}" class="${on === x[0] ? 'on' : ''}"${on === x[0] ? ' aria-current="page"' : ''}>${I(IC[x[2]])}${x[1]}${x[0] === 'homework' && n ? `<i aria-label="정할 과제 ${n}건">${n}</i>` : ''}</button>`).join('')}</div></nav>`;
}

/* ── 화면 ── */
function home() {
  const t = todo(), from = kst(Date.now() - 7 * 864e5).slice(0, 10), late = D.tests.filter(x => x.pass && x.date >= from && (x.miss.length || noN(x).length)).slice(0, 5);
  return head(t.length ? `정할 과제가 ${t.length}건 있어요` : '지금 정할 과제가 없어요', t.length ? `미흡으로 정하면 ${sendDay()} 낮 12시에 카톡이 나가요.` : '새 과제가 검사되면 여기에 먼저 보여요.') + stamp() +
  `<main>${t.length ? `<section class="card"><div class="rows">${t.slice(0, 5).map(hwRow).join('')}</div><button class="btn navy" data-go="hw-${esc(t[0].id)}">차례대로 정하기</button></section>` : ''}
  ${late.length ? `<section class="card"><h2>안 봤거나 미통과 <button class="more" data-go="results">전체 보기</button></h2><div class="rows">${late.map(x => `<button class="row" data-go="test-${esc(x.id)}"><span class="t"><b>${esc(x.name)}</b><small>${esc(x.c)} · ${md(x.date)}</small></span><span class="pill">안 봄 ${x.miss.length}</span><span class="pill no">미통과 ${noN(x).length}</span></button>`).join('')}</div></section>` : ''}
  <section class="card"><h2>열린 어휘 시험 <button class="more" data-go="vocab">바꾸기</button></h2><div class="rows">${D.weeks.map(w => `<button class="row" data-week="${esc(w.c)}"><span class="t"><b>${esc(w.c)}</b>${w.open.some(k => wkName(k).length > 8) ? `<small>${esc(wk(w.open))}</small>` : ''}</span><span class="pill ${w.open.length ? 'ok' : ''}">${w.open.length ? (w.open.some(k => wkName(k).length > 8) ? w.open.length + '개 열림' : esc(wk(w.open))) : '열린 시험 없음'}</span></button>`).join('')}</div></section>
  <button class="more" data-phones>등록된 폰 관리</button></main>` + nav('home');
}
function homework() {
  const L = { todo: todo(), done: HW().filter(h => h.judge), auto: HW().filter(h => !h.judge && h.r === '통과') }, l = L[hwTab], wait = HW().filter(h => h.wait);
  const msg = { todo: '', done: '미흡은 카톡이 나가기 전까지, 통과는 엑셀에 들어가기 전까지 되돌릴 수 있어요.', auto: '먼저 검사해서 통과로 본 과제예요. 다르게 보이면 눌러서 바꾸세요.' }[hwTab];
  return head('과제', '최근 8일 동안 낸 과제예요.') + stamp() + `<main><div class="seg">${[['todo','정할 것'],['done','정한 것'],['auto','통과로 본 것']].map(x => `<button data-tab="${x[0]}" class="${hwTab === x[0] ? 'on' : ''}" aria-pressed="${hwTab === x[0]}">${x[1]} ${L[x[0]].length}</button>`).join('')}</div>
  <section class="card">${msg ? `<p class="note">${msg}</p>` : ''}${l.length ? `<div class="rows">${l.map(hwRow).join('')}</div>` : `<div class="empty"><b>${hwTab === 'todo' ? '다 정했어요' : '아직 없어요'}</b></div>`}</section>
  ${hwTab === 'todo' && wait.length ? `<section class="card"><h2>아직 검사 전 <span class="meta">${wait.length}건</span></h2><div class="rows">${wait.map(hwRow).join('')}</div></section>` : ''}</main>` + nav('homework');
}
function detail(id) {
  const h = byId(id); if (!h) return homework();
  const pos = todo().findIndex(x => x.id === id), j = h.judge;
  const why = h.done === 'sent' ? '재제출 카톡이 이미 나가서 되돌릴 수 없어요.' : h.done === 'skip' ? '재제출 카톡에서 뺀 과제라 앱에서는 바꿀 수 없어요.' : j && h.done === 'applied' ? '이미 과제 엑셀에 들어가서 되돌릴 수 없어요.' : h.later ? '그 뒤에 다시 낸 과제가 있어요. 새로 낸 것을 확인해 주세요.' : '';
  const foot = why ? `<p class="note">${why}</p>` : j ? `<button class="btn line" data-undo="${esc(id)}">${esc(j)} 되돌리기</button>` : `<div class="two"><button class="btn redl" data-bad="${esc(id)}">미흡</button><button class="btn navy" data-ok="${esc(id)}">통과</button></div>`;
  return head(esc(h.n), `${esc(h.c)} · ${esc(h.name || h.task)}`, 'homework') + `<main>
  <div class="h2"><span>사진 ${h.cnt}장</span><span class="meta">${when(h.when)}${h.late ? ' · ' + esc(h.late) : ''}</span></div>
  <div class="photos">${Array.from({ length: h.cnt }, (_, i) => `<button class="ph" data-photo="${i}" data-pi="${i}" aria-label="${i + 1}번째 사진 크게 보기">${ph(h.id, i)}</button>`).join('')}</div>
  <section class="card"><h2>${h.wait ? '아직 검사 전이에요' : esc(short(h))} ${pill(h)}</h2>${h.why ? `<p class="why">${esc(h.why)}</p>` : ''}${j === '미흡' && !why ? `<p class="alert">${h.reach ? `${sendDay()} 낮 12시에 다시 내라는 카톡이 나가요.` : '이 학생은 지금 과제 명단에 없어서 카톡이 자동으로 나가지 않아요.'}</p>` : ''}</section>
  ${pos >= 0 ? `<p class="note ctr">정할 과제 ${todo().length}건 중 ${pos + 1}번째</p>` : ''}</main><div class="act"><div>${foot}</div></div>`;
}
function results() {
  const l = D.tests.filter(t => t.c === cls);
  return head('시험 결과', '') + stamp() + `<main><div class="chips">${D.classes.map(c => `<button data-cls="${esc(c)}" class="${c === cls ? 'on' : ''}" aria-pressed="${c === cls}">${esc(c)}</button>`).join('')}</div>
  ${l.map(t => `<button class="card" data-go="test-${esc(t.id)}"><span class="h2"><span>${esc(t.name)}</span><span class="pill">${esc(t.kind)}</span></span>${t.pass ? sbar(t) + `<span class="meta">${md(t.date)} · 통과 ${okN(t).length} · 미통과 ${noN(t).length} · 안 봄 ${t.miss.length}</span>` : `<span class="meta">${md(t.date)} · ${t.rows.length ? `평균 ${avg(t)}${t.unit} · 본 학생 ${t.rows.length}명 · ` : ''}안 봄 ${t.miss.length}</span>`}</button>`).join('') || '<section class="card"><div class="empty"><b>아직 시험이 없어요</b></div></section>'}</main>` + nav('results');
}
const avg = t => Math.round(t.rows.reduce((s, x) => s + x.s, 0) / t.rows.length * 10) / 10;
function test(id) {
  const t = T(id); if (!t) return results();
  const sc = t.rows.map((r, i) => ({ r, i })).sort((a, b) => b.r.s - a.r.s || a.r.n.localeCompare(b.r.n, 'ko'));
  const row = x => `<button class="row" data-stu="${x.i}"><span class="t"><b>${esc(x.r.n)}</b>${x.r.re ? `<small>재시험 ${esc(x.r.re)}</small>` : ''}</span><span class="score">${x.r.s}<small> / ${t.full}</small></span></button>`;
  const box = (n, l, f) => l.length ? `<section class="card"><h2>${n} <span class="meta">${l.length}명</span></h2><div class="rows">${l.map(f).join('')}</div></section>` : '';
  const nm = p => n => `<div class="row"><span class="t"><b>${esc(n)}</b></span><span class="pill">${p}</span></div>`;
  return head(esc(t.name), `${esc(t.c)} · ${md(t.date)}${t.pass ? ` · ${t.full}${t.unit} 중 ${t.pass}${t.unit}부터 통과` : ''}`, 'results') + `<main>
  <section class="card"><div class="nums">${t.pass ? `<div><small>통과</small><b>${okN(t).length}</b></div><div><small>미통과</small><b class="r">${noN(t).length}</b></div>` : `<div><small>평균</small><b>${t.rows.length ? avg(t) : '-'}</b></div><div><small>최고</small><b>${t.rows.length ? sc[0].r.s : '-'}</b></div>`}<div><small>안 봄</small><b>${t.miss.length}</b></div></div>${t.pass ? sbar(t) : '<p class="note">통과 기준이 정해지지 않은 시험이라 점수만 보여요.</p>'}
  ${t.miss.length + (t.pass ? noN(t).length : 0) ? `<button class="btn line" data-copy>${t.pass ? '안 본 학생과 미통과 이름 복사' : '안 본 학생 이름 복사'}</button>` : ''}</section>
  ${box('안 본 학생', t.miss, nm('안 봄'))}${box('시작만 하고 안 낸 학생', t.ing || [], nm('안 냄'))}${t.pass ? box('미통과', sc.filter(x => !x.r.ok).reverse(), row) + box('통과', sc.filter(x => x.r.ok), row) : box('점수순', sc, row)}</main>` + nav('results');
}
function vocab() {
  return head('어휘 테스트', '반마다 학생에게 열린 주차예요.') + stamp() + `<main>${D.weeks.map(w => { const t = D.tests.find(x => x.c === w.c && x.week && x.week === w.open[0]);
    return `<section class="card"><h2>${esc(w.c)}</h2><p class="big${w.open.length ? '' : ' off'}">${esc(wk(w.open))}</p><p class="note">${t && t.rows.length ? `${esc(wkName(t.week))}를 본 학생 ${t.rows.length}명, 안 본 학생 ${t.miss.length}명` : w.open.length ? '아직 본 학생이 없어요.' : '학생이 눌러도 시험이 열리지 않아요.'}</p><div class="two">${t && t.rows.length ? `<button class="btn line" data-go="test-${esc(t.id)}">결과 보기</button>` : ''}<button class="btn navy" data-week="${esc(w.c)}">${w.open.length ? '주차 바꾸기' : '시험 열기'}</button></div></section>`; }).join('')}</main>` + nav('vocab');
}
// 매주 자동 열기(예약 작업)가 지금 고른 주차로 무엇을 할지
function autoText(w) {
  if (!w.auto) return '';
  const b = pick.filter(x => x <= 16), n = Math.max(0, ...b);
  if (!n) return `매주 ${w.auto} 자동 열기는 1~16주차가 열려 있을 때만 돌아가서, 이렇게 두면 자동으로 열리지 않아요.`;
  if (n >= 16) return '';
  return `다음 ${w.auto} 자동 열기 때는 ${n}주차를 본 학생이 있으면 ${n + 1}주차와 ${n}주차가 열려요.`;
}
function sheetHtml() {
  if (!sheet) return '';
  let b = '';
  if (sheet.k === 'bad') { const h = byId(sheet.id); if (!h) return ''; b = `<h2>${esc(h.n)} 학생 과제를<br>미흡으로 정할까요?</h2><p class="alert">${h.reach ? `${sendDay()} 낮 12시에 다시 내라는 카톡이 나가요. 그 전에는 되돌릴 수 있어요.` : '이 학생은 지금 과제 명단에 없어서 재제출 카톡이 자동으로 나가지 않아요. 필요하면 직접 보내 주세요.'}</p>${D.nameEdit && h.reach ? `<label for="redo">카톡에 적힐 과제 이름<input id="redo" maxlength="60" value="${esc(sheet.name)}" autocomplete="off"></label><p class="note">일부만 다시 받을 때 고치세요. 학생이 과제를 내는 화면의 이름은 그대로예요.</p>` : ''}<div class="two"><button class="btn line" data-close>취소</button><button class="btn red" data-badok="${esc(h.id)}">미흡으로 정하기</button></div>`; }
  if (sheet.k === 'week') { const w = D.weeks.find(x => x.c === sheet.c), grp = [['', D.weekList.filter(x => x.w <= 100)], ['내신 어휘', D.weekList.filter(x => x.w > 100 && x.w <= 200)], ['신규생 교재', D.weekList.filter(x => x.w > 200)]], a = autoText(w);
    const lab = x => x.w > 200 ? (x.w - 200) + '주차' : x.w > 100 ? esc(x.name || x.w) : x.w + '주차';
    b = `<h2>${esc(sheet.c)}에 열 주차</h2><p class="note">두 개까지 고를 수 있어요. 두 개면 학생이 둘 중 하나를 골라서 봐요.</p>${grp.map(g => g[1].length ? `${g[0] ? `<h3>${g[0]}</h3>` : ''}<div class="wk${g[0] === '내신 어휘' ? ' wide' : ''}">${g[1].map(x => `<button data-w="${x.w}" class="${pick.includes(x.w) ? 'on' : ''}" aria-pressed="${pick.includes(x.w)}">${lab(x)}</button>`).join('')}</div>` : '').join('')}<p class="info">${pick.length ? `저장하면 ${esc(sheet.c)} 학생에게 바로 ${esc(wk(pick))} 시험이 보여요.` : `저장하면 ${esc(sheet.c)} 학생에게 어휘 시험이 닫혀요. 낸 점수는 그대로 있어요.`}${a ? `<br>${a}` : ''}</p><div class="two sticky"><button class="btn line" data-close>취소</button><button class="btn navy" data-wsave>${pick.length ? '저장' : '시험 닫기'}</button></div>`; }
  if (sheet.k === 'stu') { const t = T(sheet.t), r = t && t.rows[sheet.i]; if (!r) return ''; b = `<h2>${esc(r.n)}</h2><p class="note">${esc(t.c)} · ${esc(t.name)}</p><p class="big">${r.s}${t.unit} <span class="meta">${t.full}${t.unit} 중</span></p><p><b>${t.week ? '틀린 단어' : '틀린 문항'}</b><br>${esc(r.w || '없음')}</p>${r.re ? `<p><b>재시험</b><br>${esc(r.re)}</p>` : ''}<button class="btn line" data-close>닫기</button>`; }
  if (sheet.k === 'phones') b = `<h2>등록된 폰 ${D.phones}대</h2><p class="note">폰을 바꾸거나 잃어버렸을 때 써요. 끊긴 폰은 비밀번호로 다시 등록해야 열려요.</p>${D.phones > 1 ? '<button class="btn line" data-others>이 폰만 남기고 모두 끊기</button>' : ''}<button class="btn redl" data-forget>이 폰 등록 끊기</button><button class="btn line" data-close>닫기</button>`;
  return `<div class="dim" data-close></div><div class="sheet" role="dialog" aria-modal="true"><div>${b}</div></div>`;
}
function photoHtml() {
  const h = photo != null && shown.startsWith('hw-') && byId(shown.slice(3)); if (!h) return '';
  const p = pics.get(h.id + '/' + photo);
  return `<div class="view" role="dialog" aria-modal="true" aria-label="사진 크게 보기"><div class="bar"><span>${esc(h.n)} · ${photo + 1} / ${h.cnt}</span><button class="icon" data-photo="x" aria-label="닫기">${I(IC.x)}</button></div><div class="pg">${p && p.img ? `<button class="${zoom ? 'big' : ''}" data-zoom aria-label="${zoom ? '원래 크기로' : '더 크게'}"><img alt="과제 사진 ${photo + 1}" src="${p.img}"></button>` : `<p>${p && p.err ? esc(p.err) : '사진을 불러오는 중이에요.'}</p>`}</div><div class="two"><button class="btn" data-photo="${photo - 1}"${photo ? '' : ' disabled'}>이전</button><button class="btn" data-photo="${photo + 1}"${photo < h.cnt - 1 ? '' : ' disabled'}>다음</button></div></div>`;
}

/* ── 사진: 화면에 보이는 것부터 두 장씩 받고, 메모리에만 둠 ── */
const ph = (id, i) => { const p = pics.get(id + '/' + i); return p && p.img ? `<img alt="" src="${p.img}">` : p && p.err ? esc(p.err) : '불러오는 중'; };
function want(id, i, first) {
  const h = byId(id), k = id + '/' + i; if (!h || i < 0 || i >= h.cnt || pics.has(k)) return;
  queue = queue.filter(x => x.k !== k); queue[first ? 'unshift' : 'push']({ k, id, i }); pump();
}
async function pump() {
  if (running >= 2 || !queue.length || !sess) return;
  const q = queue.shift(), s = sess; if (pics.has(q.k)) return pump();
  running++; pics.set(q.k, {}); pump();
  let r; try { r = { img: (await call('photo', { id: q.id, i: q.i }, true)).img }; if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(r.img)) r = { err: '사진을 열지 못했어요.' }; }
  catch (e) { if (e.code === 'locked' && s === sess) { running--; return trouble(e); } r = { err: e.message }; if (e.net) r.again = 1; }
  running--;
  if (s === sess) {
    pics.set(q.k, r); if (pics.size > 60) pics.delete(pics.keys().next().value);
    const el = shown === 'hw-' + q.id && $(`[data-pi="${q.i}"]`); if (el) el.innerHTML = ph(q.id, q.i);
    if (photo === q.i && shown === 'hw-' + q.id) draw();
    if (r.again) setTimeout(() => pics.delete(q.k), 4000);
  }
  pump();
}
let seen = null;
function watchPics() {
  if (seen) seen.disconnect();
  const id = shown.startsWith('hw-') ? shown.slice(3) : ''; if (!id || !D) return;
  const L = document.querySelectorAll('[data-pi]');
  if (!('IntersectionObserver' in window)) { L.forEach((e, i) => i < 3 && want(id, i)); return; }
  seen = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) want(id, Number(x.target.dataset.pi)); }), { rootMargin: '0px 200px' });
  L.forEach(e => seen.observe(e));
}
async function askThumbs() {
  const ids = Array.from(document.querySelectorAll('[data-th]')).map(e => e.dataset.th).filter(id => !asked.has(id)).slice(0, 12); if (!ids.length || !sess) return;
  ids.forEach(id => asked.add(id)); const s = sess;
  try { const r = await call('thumbs', { ids }, true); if (s !== sess) return; Object.keys(r.thumbs).forEach(id => { if (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(r.thumbs[id])) thumbs.set(id, r.thumbs[id]); });
    document.querySelectorAll('[data-th]').forEach(e => { const t = thumbs.get(e.dataset.th); if (t && !e.querySelector('img')) e.innerHTML = `<img alt="" src="${t}">`; }); askThumbs(); } catch (e) {}
}

/* ── 그리기와 이동 ── */
function draw() {
  const sc = $('.photos') && $('.photos').scrollLeft, keep = $('.sheet>div') && $('.sheet>div').scrollTop;
  if (!sess) { app.innerHTML = gateHtml(); return; }
  if (!D) { app.innerHTML = head('불러오는 중이에요', '') + `<p class="load">${loadErr ? esc(loadErr) + '<br><button class="more" data-refresh>다시 하기</button>' : '시트를 읽고 있어요. 몇 초 걸려요.'}</p>`; return; }
  const v = shown;
  app.innerHTML = (v === 'homework' ? homework() : v.startsWith('hw-') ? detail(v.slice(3)) : v === 'results' ? results() : v.startsWith('test-') ? test(v.slice(5)) : v === 'vocab' ? vocab() : home()) + sheetHtml() + photoHtml() + (pop ? `<div class="toast" role="status"><div><span>${esc(pop)}</span>${undo ? '<button data-back>되돌리기</button>' : ''}</div></div>` : '');
  if (sc && $('.photos')) $('.photos').scrollLeft = sc;
  if (keep && $('.sheet>div')) $('.sheet>div').scrollTop = keep;
  watchPics(); askThumbs();
}
function go(v) { v = String(v); if (dec(location.hash) !== v) { try { location.hash = v; } catch (e) {} } open_(v); }
const dec = h => { try { return decodeURIComponent(h.slice(1)); } catch (e) { return ''; } };
function open_(v) { if (shown !== v) { shown = v; sheet = null; photo = null; zoom = false; queue = []; } if (shown.startsWith('test-') && D && T(shown.slice(5))) cls = T(shown.slice(5)).c; draw(); try { window.scrollTo(0, 0); } catch (e) {} }
function hush() { pop = null; undo = null; clearTimeout(toastT); }
function say(t, u) { pop = t; undo = u || null; clearTimeout(toastT); toastT = setTimeout(() => { hush(); if (sess && !sheet) draw(); }, u ? 8000 : 5000); }
async function act(f) { if (sending) return; sending = true; try { await f(); } catch (e) { sheet = null; trouble(e); } finally { sending = false; } }

const decide = (id, v, name) => act(async () => {
  const h = byId(id), n = h.n, r = await call('judge', { id, v, was: h.judge, name });
  D.hw = r.hw; sheet = null;
  const now = byId(id); say(`${n}: ${v}${v === '통과' ? '로' : '으로'} 정했어요${v === '미흡' && now && now.reach ? `. ${r.send} 낮 12시에 카톡이 나가요` : ''}`, () => back(id));
  const next = todo()[0]; if (shown === 'hw-' + id) go(next ? 'hw-' + next.id : 'home'); else draw();
});
const back = id => act(async () => { const h = byId(id); if (!h) return; const r = await call('undo', { id, was: h.judge }); D.hw = r.hw; say(`${h.n}: 되돌렸어요`); draw(); });
const saveWeek = (c, w, isBack) => act(async () => {
  const x = D.weeks.find(k => k.c === c), was = x.open.slice(), r = await call('week', { c, w, was });
  x.open = r.open; sheet = null;
  say(r.near ? `${c}: 저장했어요. 자동으로 여는 시각과 겹쳐서, 10분 뒤 한 번 더 확인해 주세요` : `${c}: ${isBack ? '되돌렸어요' : r.open.length ? wk(r.open) + ' 열었어요' : '시험을 닫았어요'}`, isBack ? null : () => saveWeek(c, was, true));
  draw(); refresh(true);
});

app.addEventListener('click', e => {
  const b = e.target.closest('button,[data-close]'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.pin) return void pressPin(d.pin);
  if (d.gate) { gate = d.gate; gerr = ''; pin = ''; return draw(); }
  if ('mail' in d) { const p = $('.form .err'); b.disabled = true; p.textContent = '메일을 보내는 중이에요.'; api({ action: 'mailcode' }).then(() => { p.textContent = '지메일로 보냈어요. 15분 안에 넣어 주세요.'; }, x => { p.textContent = x.message; }).then(() => { b.disabled = false; }); return; }
  if (!sess) return;
  if ('refresh' in d) { loadErr = ''; return void refresh(); }
  if ('lock' in d) return lockNow();
  if (!D) return;
  if (d.go) { hush(); return go(d.go); }
  if (d.tab) { hwTab = d.tab; return draw(); }
  if (d.cls) { cls = d.cls; return draw(); }
  if (d.ok) return void decide(d.ok, '통과');
  if (d.bad) { hush(); const h = byId(d.bad); sheet = { k: 'bad', id: d.bad, name: h.name || h.task }; return draw(); }
  if (d.badok) return void decide(d.badok, '미흡', $('#redo') ? $('#redo').value : '');
  if (d.undo) return void back(d.undo);
  if ('back' in d) { const u = undo; hush(); return void u(); }
  if (d.week) { hush(); pick = D.weeks.find(x => x.c === d.week).open.slice(); sheet = { k: 'week', c: d.week }; return draw(); }
  if (d.w) { const n = Number(d.w); pick = pick.includes(n) ? pick.filter(x => x !== n) : pick.concat(n).slice(-2); pick.sort((x, y) => y - x); return draw(); }
  if ('wsave' in d) return void saveWeek(sheet.c, pick.slice());
  if (d.stu) { hush(); sheet = { k: 'stu', t: shown.slice(5), i: Number(d.stu) }; return draw(); }
  if (d.photo) { zoom = false; photo = d.photo === 'x' ? null : Number(d.photo); draw(); if (photo != null) { const id = shown.slice(3); want(id, photo + 1, true); want(id, photo, true); } return; }
  if ('zoom' in d) { zoom = !zoom; return draw(); }
  if ('phones' in d) { hush(); sheet = { k: 'phones' }; return draw(); }
  if ('others' in d) return void act(async () => { D.phones = (await call('others')).phones; sheet = null; say('다른 폰은 모두 끊었어요'); draw(); });
  if ('forget' in d) return void act(async () => { await call('forget'); store.set(''); lockNow('이 폰의 등록을 끊었어요.'); });
  if ('copy' in d) { const t = T(shown.slice(5)); const s = [`${t.c} ${t.name}`, t.miss.length ? '안 본 학생: ' + t.miss.join(', ') : '', t.pass && noN(t).length ? '미통과: ' + noN(t).map(x => `${x.n} ${x.s}/${t.full}`).join(', ') : ''].filter(Boolean).join('\n');
    const f = m => { say(m); draw(); }; try { navigator.clipboard.writeText(s).then(() => f('이름을 복사했어요'), () => f('복사하지 못했어요')); } catch (x) { f('복사하지 못했어요'); } return; }
  if ('close' in d) { sheet = null; return draw(); }
});
app.addEventListener('input', e => { if (e.target.id === 'redo' && sheet) sheet.name = e.target.value; });
addEventListener('keydown', e => { if (e.key === 'Escape' && (sheet || photo != null)) { sheet = null; photo = null; draw(); } });
addEventListener('hashchange', () => { const v = dec(location.hash) || 'home'; if (sess && v !== shown) { hush(); open_(v); } });
// 다른 앱으로 갔다가 3분 넘게 지나 돌아오면 잠그고, 그보다 짧으면 새로 읽음
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { away = Date.now(); return; }
  if (!sess || !away) return;
  if (Date.now() - away > AWAY_MS) lockNow(); else if (Date.now() - away > 30000 && !sheet && photo == null) refresh(true);
});
gate = store.get() ? 'pin' : 'register'; draw();
if (gate === 'register' && window.API_URL) api({ action: 'hello' }, true).then(r => { if (!r.ready && !sess) { gate = 'code'; draw(); } }, () => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
