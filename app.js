(function () {
'use strict';
const BOOKS = PLAN.books, OT = 39, TOTAL = PLAN.books.reduce((n, b, i) => n + (i === 18 ? 0 : b.c), 0), NDAYS = PLAN.weeks.reduce((n, w) => n + w.days.length, 0), NWEEKS = PLAN.weeks.length;
const KEY = 'gongdong.bible.v1';
const WK = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------- 저장 ---------- */
let state = { start: PLAN.start, size: 1, read: {} };
const PS = 18;                                   // 시편 책 번호
const validKey = k => {
  let m = /^P\.(\d+)$/.exec(k); if (m) return +m[1] < NDAYS;          // 시편은 날짜별 체크 (P.일차)
  m = /^(\d+)\.(\d+)$/.exec(k); if (!m) return false;
  const b = +m[1], c = +m[2];
  return b >= 0 && b < 66 && b !== PS && c >= 1 && c <= BOOKS[b].c;
};
const wt = k => k[0] === 'P' ? 0 : 1;               // 시편 체크는 장 수에 넣지 않음(따로 집계)
const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s));
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const s = JSON.parse(raw);
    if (s && typeof s === 'object') {
      if (validDate(s.start)) state.start = s.start;
      if ([1, 2, 3].includes(s.size)) state.size = s.size;
      if (s.read && typeof s.read === 'object')
        for (const k in s.read) {
          if (validKey(k) && validDate(s.read[k])) state.read[k] = s.read[k];
        }
    }
  }
  localStorage.setItem(KEY + '.t', '1'); localStorage.removeItem(KEY + '.t');
} catch (e) { document.getElementById('warn').hidden = false; }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { document.getElementById('warn').hidden = false; }
}

/* ---------- 날짜 ---------- */
const pad = n => (n < 10 ? '0' : '') + n;
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
const todayISO = () => iso(new Date());
const md = s => { const d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + WK[d.getDay()] + ')'; };

/* ---------- 읽기표 ---------- */
const DAYS = [];
PLAN.weeks.forEach((wk, w) => wk.days.forEach((dy, d) => {
  const segs = dy.s, keys = [], i = DAYS.length;
  segs.forEach(([b, s, e]) => { for (let c = s; c <= e; c++) keys.push(b + '.' + c); });
  const cw = keys.length; keys.push('P.' + i);
  DAYS.push({ i, w, d, segs, keys, cw, p: dy.p, t: dy.t, pt: dy.pt, pk: 'P.' + i });
}));
const psLabel = day => day.p.length === 1 ? '시편 ' + day.p[0] + '편' : '시편 ' + day.p[0] + ':' + day.p[1] + '-' + day.p[2];
const segLabel = day => day.segs.map(([b, s, e]) => BOOKS[b].a + ' ' + (s === e ? s : s + '-' + e)).join(', ');
const psRead = () => DAYS.filter(d => isRead(d.pk)).length;
const isRead = k => !!state.read[k];
const dayCount = day => day.keys.filter(isRead).length;
const dayDone = day => dayCount(day) === day.keys.length;
const totalRead = () => Object.keys(state.read).reduce((n, k) => n + wt(k), 0);
const WEEKS = PLAN.weeks.map((_, w) => DAYS.filter(d => d.w === w));
const weekDays = w => WEEKS[w];
const dayW = day => day.keys.reduce((n, k) => n + (isRead(k) ? wt(k) : 0), 0);
const weekFrac = w => { const ds = weekDays(w); let r = 0, t = 0; ds.forEach(d => { r += dayW(d); t += d.cw; }); return [r, t]; };
const todayIdx = () => diffDays(todayISO(), state.start);
const clampIdx = n => Math.max(0, Math.min(NDAYS - 1, n));
function streak() {
  const set = new Set(Object.values(state.read));
  let d = todayISO(); if (!set.has(d)) d = addDays(d, -1);
  let n = 0; while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function backlog() {
  const ti = Math.min(todayIdx(), NDAYS);
  const late = [];
  for (let i = 0; i < ti; i++) if (!dayDone(DAYS[i])) late.push(DAYS[i]);
  return late;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- 동작 ---------- */
let tab = 'today', selWeek = null, openBook = null, viewDay = null;   // viewDay: 오늘 화면에서 넘겨 보는 일차(null이면 오늘)
function toggleChapter(k) { if (state.read[k]) delete state.read[k]; else state.read[k] = todayISO(); save(); render(); }
function toggleDay(i) {
  const day = DAYS[i], t = todayISO();
  if (dayDone(day)) day.keys.forEach(k => delete state.read[k]);
  else day.keys.forEach(k => { if (!state.read[k]) state.read[k] = t; });
  save(); render();
}
function toast(msg) {
  const el = document.getElementById('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2200);
}

/* ---------- 화면 조각 ---------- */
function chips(day) {
  const on = isRead(day.pk);
  return chipsMain(day) + '<div class="bk"><span class="bkn">시편</span><span class="chs"><button class="ch wide' + (on ? ' on' : '') + '" data-k="' + day.pk + '" aria-pressed="' + on + '" aria-label="' + esc(psLabel(day)) + '">' + esc(psLabel(day)) + (on ? '<i>✓</i>' : '') + '</button></span></div>';
}
function chipsMain(day) {
  return day.segs.map(([b, s, e, p]) => {
    let h = '<div class="bk"><span class="bkn">' + esc(BOOKS[b].n) + '</span><span class="chs">';
    for (let c = s; c <= e; c++) {
      const k = b + '.' + c + (p || ''), r = isRead(k), lab = p ? c + ' ' + PART[p] : String(c);
      h += '<button class="ch' + (p ? ' wide' : '') + (r ? ' on' : '') + '" data-k="' + k + '" aria-pressed="' + r +
        '" aria-label="' + esc(BOOKS[b].n) + ' ' + lab + (p ? '' : '장') + '">' + lab + (r ? '<i>✓</i>' : '') + '</button>';
    }
    return h + '</span></div>';
  }).join('');
}
const dayBtn = day => '<button class="dbtn' + (dayDone(day) ? ' on' : '') + '" data-day="' + day.i + '">' +
  (dayDone(day) ? '✓ 완료' : '하루 전체') + '</button>';

function viewToday() {
  const ti = todayIdx(), tIdx = clampIdx(ti), cur = viewDay === null ? tIdx : viewDay, day = DAYS[cur], wk = PLAN.weeks[day.w];
  let h = '';
  if (cur !== tIdx) h += '<div class="note away"><span>' + (cur > tIdx ? '미리 보는 중: 오늘보다 ' + (cur - tIdx) + '일 뒤 분량' : '지난 분량 보는 중: 오늘보다 ' + (tIdx - cur) + '일 앞') + '</span><button class="btn ghost small" data-act="today">오늘로</button></div>';
  if (ti < 0) h += '<div class="note">읽기표 시작(' + state.start + ')까지 ' + (-ti) + '일 남았습니다. 아래는 첫날 분량입니다.</div>';
  if (ti > NDAYS - 1) h += '<div class="note">읽기표 일정이 끝났습니다. 마지막 날 분량을 보여 드립니다.</div>';
  h += '<div class="greet"><b>' + esc(CONFIG.church) + '</b><div>' + esc(CONFIG.greeting) + '</div>' + (CONFIG.notice ? '<div class="notice">📢 ' + esc(CONFIG.notice) + '</div>' : '') + '</div>';
  const done = dayDone(day);
  h += '<div class="card"><div class="row"><div><div class="big">' + (day.i + 1) + '일차 · ' + (day.w + 1) + '주</div>' +
    '<div class="sub">' + md(addDays(state.start, day.i)) + ' · ' + esc(wk.title) + '</div></div>' +
    (done ? '<span class="tag ok">완료</span>' : '') + '</div>' +
    '<div class="big" style="margin-top:.6rem">' + esc(segLabel(day)) + '</div><div class="desc">' + esc(day.t) + '</div>' + chips(day) + '<div class="desc ps">' + esc(day.pt) + '</div>' +
    '<button class="btn' + (done ? ' done' : '') + '" data-day="' + day.i + '">' + (done ? '✓ ' + (cur === tIdx ? '오늘' : '이 날') + ' 분량 완료 (누르면 해제)' : (cur === tIdx ? '오늘' : '이 날') + ' 분량 모두 읽음') + '</button></div>';

  const late = backlog();
  if (late.length) {
    const ch = late.reduce((n, d) => n + d.cw - dayW(d), 0);
    h += '<div class="card"><div class="row"><div><b>밀린 분량 ' + late.length + '일 (' + fmt(ch) + '장)</b>' +
      '<div class="sub">가장 먼저 밀린 날: ' + (late[0].i + 1) + '일차 ' + esc(segLabel(late[0])) + '</div></div>' +
      '<button class="btn small" data-week="' + late[0].w + '">보기</button></div></div>';
  } else if (ti > 0) h += '<div class="card"><b>밀린 분량 없음</b><div class="sub">지금까지 계획대로 읽고 계십니다.</div></div>';

  const [wr, wtt] = weekFrac(day.w);
  h += '<div class="card"><div class="stats"><div class="stat"><b>' + streak() + '일</b><span class="sub">연속 읽은 날</span></div>' +
    '<div class="stat"><b>' + fmt(wr) + ' / ' + fmt(wtt) + '장</b><span class="sub">' + (day.w === DAYS[tIdx].w ? '이번 주' : '이 주') + ' 읽은 장</span></div></div></div>';
  const pv = cur > 0 ? DAYS[cur - 1] : null, nx = cur < NDAYS - 1 ? DAYS[cur + 1] : null;
  h += '<div class="card wnav daynav"><button class="nav" data-daynav="-1" ' + (pv ? '' : 'disabled') + ' aria-label="이전 날">◀</button><div class="mid">' +
    (nx ? '<div class="sub">다음 날 (' + md(addDays(state.start, nx.i)) + ')</div><div><b>' + esc(segLabel(nx)) + '</b> · ' + esc(psLabel(nx)) + '</div>' : '<div class="sub">마지막 날입니다</div>') +
    '</div><button class="nav" data-daynav="1" ' + (nx ? '' : 'disabled') + ' aria-label="다음 날">▶</button></div>';
  return h;
}

function viewWeek() {
  const ti = todayIdx();
  if (selWeek === null) selWeek = DAYS[clampIdx(ti)].w;
  const w = selWeek, wk = PLAN.weeks[w], [r, t] = weekFrac(w);
  let h = '<div class="wnav"><button class="nav" data-wk="-1" ' + (w === 0 ? 'disabled' : '') + ' aria-label="이전 주">◀</button>' +
    '<div class="mid"><div class="big">' + (w + 1) + '주</div><div class="sub">' + md(addDays(state.start, WEEKS[w][0].i)) + ' ~ ' + md(addDays(state.start, WEEKS[w][WEEKS[w].length - 1].i)) + (WEEKS[w].length < 7 ? ' · ' + WEEKS[w].length + '일' : '') + '</div></div>' +
    '<button class="nav" data-wk="1" ' + (w === NWEEKS - 1 ? 'disabled' : '') + ' aria-label="다음 주">▶</button></div>';
  h += '<div class="card"><b>' + esc(wk.title) + '</b><div class="sub">' + esc(wk.range) + '</div>' +
    '<div class="row" style="margin-top:.5rem"><span class="bar" style="flex:1"><b style="width:' + Math.round(r / t * 100) + '%"></b></span><span class="sub">' + fmt(r) + '/' + fmt(t) + '장</span></div>' +
    (w !== DAYS[clampIdx(ti)].w ? '<button class="btn ghost small" style="margin-top:.6rem" data-week="' + DAYS[clampIdx(ti)].w + '">이번 주로</button>' : '') + '</div>';
  weekDays(w).forEach(day => {
    const full = dayDone(day), isToday = day.i === ti, isLate = day.i < ti && !full;
    h += '<div class="card daycard' + (full ? ' full' : isLate ? ' late' : isToday ? ' today' : '') + '">' +
      '<div class="row"><div><b>' + (day.i + 1) + '일차 · ' + md(addDays(state.start, day.i)) + '</b>' +
      (isToday ? '<span class="tag">오늘</span>' : '') + (isLate ? '<span class="tag late">밀림</span>' : '') + '</div>' + dayBtn(day) + '</div>' +
      '<div class="sub" style="margin-top:.15rem"><b>' + esc(segLabel(day)) + '</b> · ' + esc(psLabel(day)) + '</div><div class="desc">' + esc(day.t) + '</div>' + chips(day) + '<div class="desc ps">' + esc(day.pt) + '</div></div>';
  });
  return h;
}

function bookRead(b) {
  let n = 0;
  for (let c = 1; c <= BOOKS[b].c; c++) {
    if (isRead(b + '.' + c)) n++;
  }
  return n;
}
function viewProg() {
  const r = totalRead(), pct = r / TOTAL * 100;
  let otR = 0, otT = 0, ntR = 0, ntT = 0;
  BOOKS.forEach((bk, b) => { if (b === PS) return; const n = bookRead(b); if (b < OT) { otR += n; otT += bk.c; } else { ntR += n; ntT += bk.c; } });
  const ti = todayIdx(); let exp = 0;
  if (ti >= 0) for (let i = 0; i <= Math.min(ti, NDAYS - 1); i++) exp += DAYS[i].cw;
  const diff = Math.round((r - exp) * 2) / 2, dd = Math.max(1, Math.round(Math.abs(diff) / (TOTAL / NDAYS)));
  const plan = ti < 0 ? '아직 시작 전입니다.' : diff === 0 ? '계획과 같은 속도입니다.' :
    diff > 0 ? '계획보다 ' + fmt(diff) + '장(약 ' + dd + '일) 앞서 있습니다.' : '계획보다 ' + fmt(-diff) + '장(약 ' + dd + '일) 뒤처져 있습니다.';
  let h = '<div class="card"><div class="row"><div><div class="pct">' + (pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%</div>' +
    '<div class="sub">' + fmt(r) + ' / ' + TOTAL + '장 읽음 (시편 제외)</div></div><div style="text-align:right"><b>' + streak() + '일</b><div class="sub">연속</div></div></div>' +
    '<span class="bar" style="margin-top:.7rem"><b style="width:' + pct + '%"></b></span>' +
    '<div class="sub" style="margin-top:.5rem">' + plan + '</div></div>';
  h += '<div class="card"><h2>구약 · 신약</h2>' +
    '<div class="row"><span>구약</span><span class="sub">' + fmt(otR) + ' / ' + otT + '장</span></div><span class="bar ot"><b style="width:' + otR / otT * 100 + '%"></b></span>' +
    '<div class="row" style="margin-top:.6rem"><span>신약</span><span class="sub">' + fmt(ntR) + ' / ' + ntT + '장</span></div><span class="bar nt"><b style="width:' + ntR / ntT * 100 + '%"></b></span></div>';
  h += '<div class="card"><div class="row"><span>시편</span><span class="sub">매일 1편 · ' + psRead() + ' / ' + NDAYS + '일 읽음</span></div><span class="bar ot"><b style="width:' + psRead() / NDAYS * 100 + '%"></b></span></div>';
  const cur = ti >= 0 && ti < NDAYS ? DAYS[ti].w : -1;
  h += '<div class="card"><h2>주별 진도 (눌러서 이동)</h2><div class="grid52">';
  for (let w = 0; w < NWEEKS; w++) {
    const [a, t] = weekFrac(w), f = a / t, lv = a === 0 ? 0 : f < .34 ? 1 : f < .67 ? 2 : f < 1 ? 3 : 4;
    h += '<button class="wc l' + lv + (w === cur ? ' cur' : '') + '" data-week="' + w + '" aria-label="' + (w + 1) + '주 ' + Math.round(f * 100) + '%">' + (w + 1) + '</button>';
  }
  h += '</div><div class="legend"><span><i class="l0"></i>안 읽음</span><span><i class="l1"></i>조금</span><span><i class="l2"></i>절반</span><span><i class="l3"></i>대부분</span><span><i class="l4"></i>완료</span></div></div>';
  h += '<div class="card"><h2>권별 진도 (눌러서 장별 보기)</h2>';
  BOOKS.forEach((bk, b) => {
    if (b === PS) return;
    if (b === 0 || b === OT) h += '<div class="sub" style="margin:.6rem 0 .1rem;font-weight:700">' + (b === 0 ? '구약' : '신약') + '</div>';
    const n = bookRead(b);
    h += '<button class="bkrow" data-book="' + b + '"><span class="n">' + esc(bk.n) + '</span><span class="bar ' + (b < OT ? 'ot' : 'nt') + '"><b style="width:' + n / bk.c * 100 + '%"></b></span><span class="c">' + fmt(n) + '/' + bk.c + '</span></button>';
    if (openBook === b) {
      h += '<div class="bgrid">';
      for (let c = 1; c <= bk.c; c++) {
        const ks = [[b + '.' + c, String(c)]];
        ks.forEach(([k, lab]) => { const on = isRead(k); h += '<button class="ch' + (lab.length > 3 ? ' wide' : '') + (on ? ' on' : '') + '" data-k="' + k + '" aria-pressed="' + on + '">' + lab + '</button>'; });
      }
      h += '</div>';
    }
  });
  return h + '</div>';
}

function viewSet() {
  const sz = state.size;
  return '<div class="card"><h2>읽기표 시작일</h2><div class="field"><input type="date" id="startDate" value="' + state.start + '"></div>' +
    '<div class="sub">기본은 2027-01-01(금)입니다. 날짜를 바꾸면 모든 일정이 그날부터 다시 계산되고, 체크한 기록은 그대로 유지됩니다. (주간 구분은 2027년 기준이라 날짜를 바꾸면 주 경계가 달라질 수 있습니다.)</div>' +
    '</div>' +
    '<div class="card"><h2>글자 크기</h2><div class="seg" id="sizeSeg">' +
    [[1, '보통'], [2, '크게'], [3, '아주 크게']].map(([v, l]) => '<button data-size="' + v + '" class="' + (sz === v ? 'on' : '') + '">' + l + '</button>').join('') + '</div></div>' +
    '<div class="card"><h2>백업과 복원</h2><div class="sub">체크 기록은 이 폰 안에만 저장됩니다. 폰을 바꾸거나 앱을 지우기 전에 꼭 백업하세요.</div>' +
    '<button class="btn" data-act="export">백업 파일 저장</button>' +
    '<button class="btn ghost" data-act="copy">백업 내용 복사</button>' +
    '<button class="btn ghost" data-act="import">백업 파일 불러오기</button>' +
    '<input type="file" id="fileIn" accept=".json,application/json" hidden></div>' +
    '<div class="card"><h2>초기화</h2><div class="sub">모든 체크 기록을 지웁니다.</div><button class="btn danger" data-act="reset">모든 체크 지우기</button></div>' +
    '<div class="card"><button class="btn ghost" style="margin:0" data-act="intro">사용 안내 다시 보기</button></div><div class="card sub">'+CONFIG.church+' · '+CONFIG.appName+' · 본문 1,039장 + 시편 매일 · 365일</div>';
}

/* ---------- 렌더 ---------- */
function render() {
  document.documentElement.className = state.size > 1 ? 's' + state.size : '';
  document.getElementById('view').innerHTML = { today: viewToday, week: viewWeek, prog: viewProg, set: viewSet }[tab]();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  document.getElementById('topTitle').textContent = CONFIG.appName;
  const r = totalRead();
  document.getElementById('topSub').textContent = '진도 ' + (r / TOTAL * 100).toFixed(1) + '% · ' + fmt(r) + ' / ' + TOTAL + '장';
}
function go(t) { tab = t; if (t === 'today') viewDay = null; window.scrollTo(0, 0); render(); }

/* ---------- 이벤트 ---------- */
document.getElementById('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
document.getElementById('view').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.k) return toggleChapter(t.dataset.k);
  if (t.dataset.day) return toggleDay(+t.dataset.day);
  if (t.dataset.week !== undefined) { selWeek = +t.dataset.week; return go('week'); }
  if (t.dataset.daynav) { const cur0 = viewDay === null ? clampIdx(todayIdx()) : viewDay; viewDay = Math.max(0, Math.min(NDAYS - 1, cur0 + +t.dataset.daynav)); window.scrollTo(0, 0); return render(); }
  if (t.dataset.wk) { selWeek = Math.max(0, Math.min(NWEEKS - 1, selWeek + +t.dataset.wk)); window.scrollTo(0, 0); return render(); }
  if (t.dataset.book !== undefined) { const b = +t.dataset.book; openBook = openBook === b ? null : b; return render(); }
  if (t.dataset.size) { state.size = +t.dataset.size; save(); return render(); }
  if (t.dataset.act) return act(t.dataset.act);
});
document.getElementById('view').addEventListener('change', e => {
  if (e.target.id === 'startDate') {
    if (validDate(e.target.value)) { state.start = e.target.value; save(); toast('시작일을 바꿨습니다'); render(); }
  } else if (e.target.id === 'fileIn') {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = () => importText(String(rd.result)); rd.readAsText(f);
  }
});
function backupText() { return JSON.stringify({ app: 'gongdong-bible', version: 1, start: state.start, read: state.read }); }
function act(a) {
  if (a === 'intro') return showIntro();
  if (a === 'today') { viewDay = null; window.scrollTo(0, 0); return render(); }
  if (a === 'export') {
    const blob = new Blob([backupText()], { type: 'application/json' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
    link.download = '성경읽기표_백업_' + todayISO() + '.json'; document.body.appendChild(link); link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 500); toast('백업 파일을 저장했습니다');
  } else if (a === 'copy') {
    const done = () => toast('백업 내용을 복사했습니다. 메모나 카톡 "나에게 보내기"에 붙여 두세요');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(backupText()).then(done, () => toast('복사하지 못했습니다. 파일 저장을 이용하세요'));
    else toast('복사하지 못했습니다. 파일 저장을 이용하세요');
  } else if (a === 'import') {
    document.getElementById('fileIn').click();
  } else if (a === 'reset') {
    if (confirm('모든 체크 기록을 지웁니다. 계속할까요?')) { state.read = {}; save(); toast('모두 지웠습니다'); render(); }
  }
}
function importText(txt) {
  try {
    const o = JSON.parse(txt);
    if (!o || o.app !== 'gongdong-bible' || typeof o.read !== 'object') throw 0;
    const read = {}; let n = 0;
    for (const k in o.read) {
      if (!validDate(o.read[k])) continue;
      if (validKey(k)) { read[k] = o.read[k]; n++; }
    }
    if (!confirm('백업의 ' + n + '장 기록으로 바꿉니다. 지금 기록은 사라집니다. 계속할까요?')) return;
    state.read = read; if (validDate(o.start)) state.start = o.start; save(); toast(n + '장 기록을 불러왔습니다'); render();
  } catch (e) { toast('올바른 백업 파일이 아닙니다'); }
}
/* ---------- 처음 열 때 사용 안내 ---------- */
const INTRO_KEY = 'gongdong.intro.v1';
function showIntro() {
  const el = document.getElementById('intro');
  el.innerHTML = '<div class="introbox"><h2>' + esc(CONFIG.appName) + '<br><small>' + esc(CONFIG.church) + '</small></h2><ol>' +
    CONFIG.intro.map(t => '<li>' + esc(t) + '</li>').join('') + '</ol><button class="btn" id="introOk">시작하기</button></div>';
  el.hidden = false;
  document.getElementById('introOk').onclick = () => { el.hidden = true; try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) {} };
}
try { if (!localStorage.getItem(INTRO_KEY)) showIntro(); } catch (e) { showIntro(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
