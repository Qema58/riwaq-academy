/* ============================================================
   أكاديمية رواق — Riwaq Academy
   الواجهة الأمامية (تعمل على GitHub Pages) — تتكلم مع الباك اند (Apps Script)
   ============================================================ */

const API_URL = 'https://script.google.com/macros/s/AKfycby20HxJREwz7-q60y1wkkVNlTGLN8K888L77u-5UDKuonRjbV61nHwVwcgQVOeu72aYdQ/exec';

/* ── كسر الكاش: لو الموقع منزّل نسخة قديمة من app.js، نعيد التحميل بالنسخة الجديدة ── */
const APP_BUILD = '20261203q';
(function checkBuild(){
  try{
    if(sessionStorage.getItem('riwaq_reload') === APP_BUILD) return;
    fetch('index.html?t=' + Date.now(), {cache:'no-store'})
      .then(function(r){ return r.text(); })
      .then(function(h){
        var m = h.match(/app\.js\?v=([A-Za-z0-9._-]+)/);
        if(m && m[1] && m[1] !== APP_BUILD){
          sessionStorage.setItem('riwaq_reload', APP_BUILD);
          location.replace('index.html?b=' + encodeURIComponent(APP_BUILD));
        }
      }).catch(function(){});
  }catch(e){}
})();

const S = {
  token: localStorage.getItem('riwaq_token') || '',
  user: JSON.parse(localStorage.getItem('riwaq_user') || 'null'),
  academy: { name: 'أكاديمية رواق', nameEn: 'Riwaq Academy', tagline: 'امتحاناتك أونلاين، ودرجاتك في ثواني' },
  exams: [],
  teacherTab: 'overview',
  activeGroup: '',
  codesCache: {}
};

/* ---------------------------------------------------------- api client */
const API_CACHE = {};
const CACHEABLE = { exams: 1, groups: 1 };
const READONLY = { exams: 1, groups: 1, exam: 1, results: 1, codes: 1, stats: 1, init: 1, me: 1, myExams: 1, teachers: 1 };
function clearApiCache() { for (const k in API_CACHE) delete API_CACHE[k]; }

async function api(action, payload) {
  const cacheKey = action + '|' + JSON.stringify(payload || {});
  if (CACHEABLE[action] && API_CACHE[cacheKey] && (Date.now() - API_CACHE[cacheKey].t) < 90000) {
    return API_CACHE[cacheKey].v;
  }
  const out = await apiRaw(action, payload);
  if (CACHEABLE[action]) API_CACHE[cacheKey] = { t: Date.now(), v: out };
  if (!READONLY[action]) clearApiCache();
  return out;
}

async function apiRaw(action, payload) {
  const body = JSON.stringify({ action: action, payload: payload || {}, token: S.token });
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      redirect: 'follow'
    });
    const txt = await res.text();
    return JSON.parse(txt);
  } catch (e) {
    return await jsonp(action, payload);
  }
}

function jsonp(action, payload) {
  return new Promise(function (resolve, reject) {
    const cb = 'riwaq_cb_' + Math.random().toString(36).slice(2);
    const url = API_URL + '?callback=' + cb + '&payload=' +
      encodeURIComponent(JSON.stringify({ action: action, payload: payload || {}, token: S.token }));
    const sc = document.createElement('script');
    let done = false;
    window[cb] = function (data) { done = true; resolve(data); cleanup(); };
    function cleanup() { try { delete window[cb]; sc.remove(); } catch (e) {} }
    sc.src = url;
    sc.onerror = function () { if (!done) { reject(new Error('network')); cleanup(); } };
    document.body.appendChild(sc);
    setTimeout(function () { if (!done) { reject(new Error('timeout')); cleanup(); } }, 20000);
  });
}

/* ---------------------------------------------------------- helpers */
const $ = (sel) => document.querySelector(sel);
const view = () => document.getElementById('view');

function toast(msg, isErr) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => { t.className = ''; }, 3200);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' — ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function scoreClass(p) { return p >= 75 ? 'good' : (p >= 50 ? 'mid' : 'bad'); }

function logo(size) {
  const s = size || 34;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
    '<path d="M6 44V22a18 18 0 0 1 36 0v22" stroke="#C99A3E" stroke-width="3.2" stroke-linecap="round"/>' +
    '<path d="M15 44V23a9 9 0 0 1 18 0v21" stroke="#E8EFEC" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>' +
    '<path d="M24 30.5c2.2-3 6-3 8-1.2v9.4c-2-1.8-5.8-1.8-8 1.2-2.2-3-6-3-8-1.2v-9.4c2-1.8 5.8-1.8 8 1.2Z" fill="#C99A3E"/>' +
    '</svg>';
}

function topbar() {
  const el = document.getElementById('topbar');
  const u = S.user;
  let right = '';
  if (u) {
    right = '<span class="who">' + esc(u.name) +
      ' <span class="pill">' + (u.role === 'student' ? 'طالب' : 'معلم') + '</span></span>' +
      '<button class="btn-outline-light" onclick="logout()">خروج</button>';
  }
  el.innerHTML = '<div class="wrap">' +
    '<a class="brand" href="#/">' + logo(34) +
      '<span><span class="bn">' + esc(S.academy.name) + '</span><br><span class="be">' + esc(S.academy.nameEn) + '</span></span>' +
    '</a><span class="spacer"></span>' + right + '</div>';
}

function logout() {
  S.token = ''; S.user = null;
  localStorage.removeItem('riwaq_token');
  localStorage.removeItem('riwaq_user');
  location.hash = '#/';
  topbar();
  render();
  prefetch();
}

/* تحميل مسبق في الخلفية: أول ما يفتح المعلم أي تبويب يلاقيه جاهز */
function prefetch() {
  if (!S.user || S.user.role !== 'teacher') return;
  api('groups').then(function (r) { if (r && r.groups) S.groupsCache = r.groups; }).catch(function () {});
  api('students').then(function (r) { if (r && r.students) S.studentsCache = r.students; }).catch(function () {});
  api('results').then(function (r) { if (r && r.results) S.resultsCache = r.results; }).catch(function () {});
  api('exams').then(function (r) { if (r && r.exams) S.exams = r.exams; }).catch(function () {});
}

/* ---------------------------------------------------------- router */
function render() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  if (!S.user) return renderLogin();
  if (parts[0] === 'exam' && parts[1]) return renderExam(parts[1]);
  if (parts[0] === 'dashboard') {
    if (S.user.role === 'student') { location.hash = '#/'; return; }
    return renderDashboard();
  }
  if (S.user.role === 'student') return renderStudentHome();
  return renderDashboard();
}

window.addEventListener('hashchange', render);

/* ---------------------------------------------------------- login */
function renderLogin() {
  view().innerHTML =
    '<section class="hero">' +
      '<svg class="arch-bg" viewBox="0 0 1200 400" preserveAspectRatio="none">' +
        '<g fill="none" stroke="#fff" stroke-width="1.5">' +
          '<path d="M60 400V170a60 60 0 0 1 120 0v230"/>' +
          '<path d="M260 400V150a70 70 0 0 1 140 0v250"/>' +
          '<path d="M480 400V190a55 55 0 0 1 110 0v210"/>' +
          '<path d="M700 400V150a70 70 0 0 1 140 0v250"/>' +
          '<path d="M920 400V170a60 60 0 0 1 120 0v230"/>' +
        '</g></svg>' +
      '<div class="wrap hero-grid">' +
        '<div>' +
          '<h1>أكاديمية <span>رواق</span></h1>' +
          '<p class="lead">منصة امتحانات كاملة: الطالب يدخل بيه وباسوورد، يمتحن، وتظهر درجته في ثواني — والمعلم يضيف الامتحانات ويشوف النتائج من لوحة تحكم واحدة.</p>' +
          '<div class="tags">' +
            '<span class="tag">تصحيح فوري</span>' +
            '<span class="tag">لوحة معلم</span>' +
            '<span class="tag">نتائج محفوظة</span>' +
            '<span class="tag">مؤقت للامتحان</span>' +
            '<span class="tag">يشتغل على الموبايل</span>' +
          '</div>' +
        '</div>' +
        '<div class="card login-card">' +
          '<h3>تسجيل الدخول</h3>' +
          '<div class="sub">ادخل ببيانات حسابك من الأكاديمية</div>' +
          '<div class="field"><label>اسم المستخدم</label>' +
            '<input class="input" id="lg-user" autocomplete="username" placeholder="مثال: sara.khaled" dir="ltr"></div>' +
          '<div class="field"><label>كلمة السر</label>' +
            '<input class="input" id="lg-pass" type="password" autocomplete="current-password" placeholder="••••••••" dir="ltr"></div>' +
          '<button class="btn btn-primary btn-block" id="lg-btn" onclick="doLogin()">دخول</button>' +
          '<div class="demo-box">' +
            '<b>حسابات للتجربة</b><br>' +
            'معلم: <code>ustaz.ahmed</code> / <code>Riwaq@2026</code><br>' +
            'طالب: <code>sara.khaled</code> / <code>Student@2026</code>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>' +
    '<section class="section"><div class="wrap">' +
      '<div class="grid g3">' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">١. الطالب يمتحن</h3><p class="hint">يدخل بيه وباسوورد، يختار الامتحان، ويجاوب على الأسئلة بالمؤقت.</p></div>' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">٢. التصحيح على السيرفر</h3><p class="hint">الإجابات بتتصح على الباك اند مش في المتصفح، والنتيجة بتتحفظ في قاعدة البيانات.</p></div>' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">٣. المعلم يشوف النتائج</h3><p class="hint">لوحة تحكم فيها كل الامتحانات والطلاب والدرجات، مع إمكانية إضافة أو حذف امتحان.</p></div>' +
      '</div>' +
      '<p class="foot">' + esc(S.academy.name) + ' — ' + esc(S.academy.tagline) + '</p>' +
    '</div></section>';
  const pass = document.getElementById('lg-pass');
  if (pass) pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
}

async function doLogin() {
  const u = document.getElementById('lg-user').value.trim();
  const p = document.getElementById('lg-pass').value;
  const btn = document.getElementById('lg-btn');
  if (!u || !p) { toast('اكتب اسم المستخدم وكلمة السر', true); return; }
  btn.innerHTML = '<span class="spinner"></span>';
  const res = await api('login', { username: u, password: p });
  btn.textContent = 'دخول';
  if (!res || !res.ok) { toast((res && res.error) || 'مش عارف أدخل، جرّب تاني', true); return; }
  S.token = res.token; S.user = res.user;
  localStorage.setItem('riwaq_token', S.token);
  localStorage.setItem('riwaq_user', JSON.stringify(S.user));
  toast('أهلاً ' + S.user.name);
  topbar();
  location.hash = S.user.role === 'student' ? '#/' : '#/dashboard';
  render();
}

/* ---------------------------------------------------------- student home */
async function renderStudentHome() {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل…</p></div></section>';
  const [examsRes, resRes] = await Promise.all([api('myExams'), api('myResults')]);
  const exams = (examsRes && examsRes.exams) || [];
  const results = (resRes && resRes.results) || [];
  let cards = '';
  if (!exams.length) {
    cards = '<div class="empty">مفيش امتحانات متاحة دلوقتي. استنى المعلم يفتح امتحان.</div>';
  } else {
    cards = exams.map(function (e) {
      return '<div class="card exam-card">' +
        '<div class="row-flex"><h3>' + esc(e.title) + '</h3>' +
          (e.level ? '<span class="chip brass">' + esc(e.level) + '</span>' : '') + '</div>' +
        '<div class="desc">' + esc(e.description || '') + '</div>' +
        '<div class="meta">' +
          '<span class="chip">' + e.questions + ' سؤال</span>' +
          '<span class="chip">' + e.durationMin + ' دقيقة</span>' +
          (e.best !== null && e.best !== undefined ? '<span class="chip green">أفضل نتيجة: ' + e.best + '%</span>' : '') +
        '</div>' +
        (e.code
          ? '<div class="row-flex" style="margin-top:10px;align-items:center">' +
              '<span class="chip brass">كودك: <b class="mono">' + esc(e.code) + '</b></span>' +
              '<button class="btn btn-primary" onclick="startExam(\'' + e.id + '\')">ابدأ الامتحان</button>' +
            '</div>'
          : '<div class="row-flex" style="margin-top:10px;align-items:center">' +
              '<input class="input mono" id="code-' + e.id + '" placeholder="كود الدخول من المعلم" style="max-width:200px">' +
              '<button class="btn btn-primary" onclick="redeemAndStart(\'' + e.id + '\')">دخول بالكود</button>' +
            '</div>') +
      '</div>';
    }).join('');
  }
  let resRows = results.length ? results.map(function (r) {
    return '<tr><td>' + esc(r.examTitle) + '</td><td class="score ' + scoreClass(r.percent) + '">' +
      r.score + ' / ' + r.total + '</td><td>' + r.percent + '%</td><td>' + fmtDate(r.submittedAt) + '</td></tr>';
  }).join('') : '<tr><td colspan="4" class="hint">لسه مفيش نتائج.</td></tr>';

  view().innerHTML =
    '<section class="section"><div class="wrap">' +
      '<div class="section-head"><div><h2>أهلاً ' + esc(S.user.name) + '</h2>' +
        '<p>اختار امتحان وابدأ — النتيجة تظهرلك فوراً وتتحفظ عند المعلم.</p></div></div>' +
      '<div class="grid g3">' + cards + '</div>' +
      '<h3 class="sec-title">نتائجي</h3>' +
      '<div class="table-wrap"><table><thead><tr><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th></tr></thead>' +
      '<tbody>' + resRows + '</tbody></table></div>' +
    '</div></section>';
}

/* ---------------------------------------------------------- route guard */
function renderExam(id) {
  if (R.exam && R.exam.id === id) { renderExamView(); return; }
  startExam(id);
}
/* ---------------------------------------------------------- exam runner */
const R = { exam: null, i: 0, answers: [], startedAt: '', timer: null, left: 0, events: [] };

async function redeemAndStart(examId) {
  const el = document.getElementById('code-' + examId);
  const code = ((el && el.value) || '').trim().toUpperCase();
  if (!code) { toast('اكتب الكود اللي خدته من المعلم', true); return; }
  const res = await api('redeem', { code: code });
  if (!res || !res.ok) { toast((res && res.error) || 'الكود غلط', true); return; }
  startExam(examId);
}

async function startExam(id) {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل الامتحان…</p></div></section>';
  const res = await api('exam', { id: id });
  if (!res || !res.ok) { toast((res && res.error) || 'مش قادر أفتح الامتحان', true); render(); return; }
  R.exam = res.exam;
  R.i = 0;
  R.answers = new Array(R.exam.questions.length).fill(null);
  try {
    const saved = JSON.parse(sessionStorage.getItem('riwaq_answers_' + id) || 'null');
    if (saved && saved.length === R.answers.length) R.answers = saved;
  } catch (e) {}
  R.events = [];
  R.startedAt = new Date().toISOString();
  R.left = (R.exam.durationMin || 20) * 60;
  location.hash = '#/exam/' + id;
  renderExamView();
  startTimer();
}

function startTimer() {
  clearInterval(R.timer);
  R.timer = setInterval(function () {
    R.left--;
    const t = document.getElementById('timer');
    if (t) {
      t.textContent = '⏱ ' + Math.floor(R.left / 60) + ':' + String(R.left % 60).padStart(2, '0');
      if (R.left <= 60) t.classList.add('warn');
    }
    if (R.left <= 0) { clearInterval(R.timer); toast('خلص الوقت — بيتم التسليم', true); submitExam(true); }
  }, 1000);
}

function logEvent(type) {
  R.events.push({ type: type, at: new Date().toISOString() });
  if (R.events.length <= 6) toast('تم تسجيل: ' + type);
}

let AWAY_AT = 0;

function inExam() { return !!(R.exam && document.getElementById('timer')); }

document.addEventListener('visibilitychange', function () {
  if (!inExam()) return;
  if (document.hidden) {
    AWAY_AT = Date.now();
    logEvent('leave-page');
  } else if (AWAY_AT) {
    const away = Math.round((Date.now() - AWAY_AT) / 1000);
    AWAY_AT = 0;
    if (away >= 300) {
      toast('خروج ' + Math.round(away / 60) + ' دقيقة — بيتسلم تلقائي', true);
      submitExam(true);
    } else {
      toast('تم تسجيل خروجك ' + away + ' ثانية — إجاباتك زي ما هي');
    }
  }
});
document.addEventListener('copy', function () {
  if (inExam()) { logEvent('copy'); toast('النسخ ممنوع — تم تسجيل المحاولة', true); }
});
document.addEventListener('cut', function () {
  if (inExam()) { logEvent('cut'); }
});
document.addEventListener('contextmenu', function (e) {
  if (inExam()) { e.preventDefault(); logEvent('right-click'); toast('الكليك اليمين ممنوع — تم تسجيل المحاولة', true); }
});
document.addEventListener('selectstart', function (e) {
  if (inExam()) { e.preventDefault(); logEvent('select'); }
});
document.addEventListener('keydown', function (e) {
  if (!inExam()) return;
  const k = (e.key || '').toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'c' || k === 'x' || k === 'p' || k === 's')) {
    e.preventDefault(); logEvent('shortcut-' + k); toast('الاختصار ده ممنوع — تم تسجيل المحاولة', true);
  }
  if (k === 'printscreen') { logEvent('printscreen'); toast('محاولة تصوير الشاشة اتسجلت', true); }
});

function renderExamView() {
  const q = R.exam.questions[R.i];
  const total = R.exam.questions.length;
  const pct = Math.round(((R.i) / total) * 100);
  const dots = R.exam.questions.map(function (_, k) {
    const cls = k === R.i ? 'qdot now' : (R.answers[k] !== null ? 'qdot done' : 'qdot');
    return '<button class="' + cls + '" onclick="gotoQ(' + k + ')">' + (k + 1) + '</button>';
  }).join('');
  const choices = q.choices.map(function (c, k) {
    const sel = R.answers[R.i] === k + 1 ? ' sel' : '';
    return '<button class="choice' + sel + '" onclick="pick(' + (k + 1) + ')">' +
      '<span class="k">' + ['أ', 'ب', 'ج', 'د'][k] + '</span><span>' + esc(c) + '</span></button>';
  }).join('');
  view().innerHTML =
    '<section class="exam-shell"><div class="wrap">' +
      '<div class="exam-head">' +
        '<div><h2 style="font-size:21px">' + esc(R.exam.title) + '</h2>' +
        '<div class="hint">' + esc(R.exam.level || '') + ' — سؤال ' + (R.i + 1) + ' من ' + total + '</div></div>' +
        '<div class="timer" id="timer">⏱ ' + Math.floor(R.left / 60) + ':' + String(R.left % 60).padStart(2, '0') + '</div>' +
      '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<div class="card qcard">' +
        '<div class="qnum">السؤال ' + (R.i + 1) + '</div>' +
        '<div class="qtext">' + esc(q.text) + '</div>' +
        choices +
        '<div class="qdots">' + dots + '</div>' +
        '<div class="exam-nav">' +
          '<button class="btn btn-ghost" onclick="gotoQ(' + (R.i - 1) + ')" ' + (R.i === 0 ? 'disabled' : '') + '>السابق</button>' +
          (R.i < total - 1
            ? '<button class="btn btn-primary" onclick="gotoQ(' + (R.i + 1) + ')">التالي</button>'
            : '<button class="btn btn-brass" onclick="submitExam(false)">تسليم الامتحان</button>') +
          '<span class="spacer" style="flex:1"></span>' +
          '<span class="hint">' + R.answers.filter(function (a) { return a !== null; }).length + ' / ' + total + ' تمت الإجابة</span>' +
        '</div>' +
      '</div>' +
      '<p class="hint" style="margin-top:14px">الخروج من الصفحة أو محاولة النسخ أو الكليك اليمين كلها بتتسجل مع نتيجة الامتحان، ولو خرجت أكتر من ٥ دقايق الامتحان بيتسلم تلقائي، والرجوع في أقل من ٥ دقايق بيحفظ إجاباتك.</p>' +
    '</div></section>';
}

function gotoQ(k) {
  if (k < 0 || k >= R.exam.questions.length) return;
  R.i = k;
  renderExamView();
}

function pick(v) {
  R.answers[R.i] = v;
  try { sessionStorage.setItem('riwaq_answers_' + (R.exam && R.exam.id), JSON.stringify(R.answers)); } catch (e) {}
  renderExamView();
  if (R.i < R.exam.questions.length - 1) {
    setTimeout(function () { gotoQ(R.i + 1); }, 220);
  }
}

async function submitExam(auto) {
  const unanswered = R.answers.filter(function (a) { return a === null; }).length;
  if (!auto && unanswered > 0) {
    if (!confirm('لسه فاضل ' + unanswered + ' سؤال مش متجاوب. تسلّم برضه؟')) return;
  }
  clearInterval(R.timer);
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتصحح…</p></div></section>';
  const res = await api('submit', {
    examId: R.exam.id, answers: R.answers, startedAt: R.startedAt, events: R.events
  });
  if (!res || !res.ok) {
    toast((res && res.error) || 'التسليم فشل — جرّب تاني', true);
    renderExamView();
    return;
  }
  try { sessionStorage.removeItem('riwaq_answers_' + R.exam.id); } catch (e) {}
  renderResult(res.result);
}

let LAST_RESULT = null;
function renderResult(r) {
  LAST_RESULT = r;
  const review = r.review.map(function (q) {
    const given = q.given ? q.choices[q.given - 1] : '— مش متجاوب —';
    return '<div class="review-item">' +
      '<div class="rt">' + q.idx + '. ' + esc(q.text) + '</div>' +
      '<div class="ans">إجابتك: <b class="' + (q.right ? 'ok' : 'no') + '">' + esc(given) + '</b>' +
      (q.right ? '' : '<br>الإجابة الصحيحة: <b class="ok">' + esc(q.choices[q.correct - 1]) + '</b>') +
      '</div></div>';
  }).join('');
  view().innerHTML =
    '<section class="section"><div class="wrap" style="max-width:820px">' +
      '<div class="result-hero">' +
        '<div class="hint" style="color:#B9C7C1">' + esc(r.examTitle) + '</div>' +
        '<div class="big">' + r.percent + '%</div>' +
        '<div style="font-size:15px;color:#DCE7E3">' + r.score + ' من ' + r.total + '</div>' +
        '<div class="grade">' + esc(r.grade) + '</div>' +
      '</div>' +
      '<div class="row-flex" style="margin:18px 0">' +
        '<button class="btn btn-primary" onclick="location.hash=\'#/\';render()">رجوع للامتحانات</button>' +
        '<button class="btn btn-ghost" onclick="downloadResultPDF()">تحميل النتيجة PDF</button>' +
        (r.pdf ? '<a class="btn btn-ghost" href="' + esc(r.pdf) + '" target="_blank" rel="noopener">نسخة على Drive</a>' : '') +
        '<span class="hint">تم التسليم: ' + fmtDate(r.submittedAt) + '</span>' +
      '</div>' +
      '<h3 class="sec-title">مراجعة الإجابات</h3>' + review +
    '</div></section>';
  R.exam = null;
}

/* ---------------------------------------------------------- teacher dashboard */
async function renderDashboard() {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل…</p></div></section>';
  const res = await api('exams');
  S.exams = (res && res.exams) || [];
  const tabs = [['overview', 'نظرة عامة'], ['exams', 'الامتحانات'], ['results', 'النتائج'], ['groups', 'المجموعات']];
  const tabHtml = tabs.map(function (t) {
    return '<button class="tab' + (S.teacherTab === t[0] ? ' active' : '') + '" onclick="switchTab(\'' + t[0] + '\')">' + t[1] + '</button>';
  }).join('');
  view().innerHTML =
    '<section class="section"><div class="wrap">' +
      '<div class="section-head"><div><h2>لوحة المعلم</h2>' +
        '<p>مرحباً ' + esc(S.user.name) + ' — إدارة الامتحانات والنتائج.</p></div></div>' +
      '<div class="tabs">' + tabHtml + '</div>' +
      '<div id="tab-body"><p class="hint">…</p></div>' +
    '</div></section>';
  if (S.teacherTab === 'overview') return tabOverview();
  if (S.teacherTab === 'exams') { if (!S.groupsCache) api('groups').then(function (r) { if (r && r.groups) { S.groupsCache = r.groups; tabExams(); } }); return tabExams(); }
  if (S.teacherTab === 'results') return tabResults();
  if (S.teacherTab === 'groups') return tabGroups();
}

function switchTab(t) {
  S.teacherTab = t;
  renderDashboard();
}

async function tabOverview() {
  const body = document.getElementById('tab-body');
  const res = await api('stats');
  const st = (res && res.stats) || { exams: 0, students: 0, submissions: 0, average: 0 };
  const rres = await api('results');
  const results = (rres && rres.results) || [];
  const rows = results.slice(0, 8).map(function (r) {
    return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش تسليمات لسه.</td></tr>';
  body.innerHTML =
    '<div class="grid g4">' +
      '<div class="stat"><div class="k">الامتحانات</div><div class="v">' + st.exams + '</div></div>' +
      '<div class="stat"><div class="k">الطلاب</div><div class="v">' + st.students + '</div></div>' +
      '<div class="stat"><div class="k">التسليمات</div><div class="v">' + st.submissions + '</div></div>' +
      '<div class="stat"><div class="k">متوسط الدرجات</div><div class="v">' + st.average + '<small>%</small></div></div>' +
    '</div>' +
    '<h3 class="sec-title">آخر التسليمات</h3>' +
    '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الامتحان</th><th>النسبة</th><th>التاريخ</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>';
}

function visibilityChip(e) {
  const ids = String(e.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  if (!ids.length) return '<span class="chip green">يظهر لكل الطلاب</span>';
  const names = (S.groupsCache || []).filter(function (g) { return ids.indexOf(String(g.id)) > -1; }).map(function (g) { return g.name; });
  const label = names.length ? names.join('، ') : ids.length + ' مجموعة';
  return '<span class="chip brass">' + esc(label) + '</span>';
}

function tabExams() {
  const body = document.getElementById('tab-body');
  const rows = S.exams.map(function (e) {
    return '<tr>' +
      '<td><b>' + esc(e.title) + '</b><div class="hint">' + esc(e.description || '') + '</div></td>' +
      '<td>' + esc(e.level || '—') + '</td>' +
      '<td>' + e.questions + '</td>' +
      '<td>' + e.durationMin + ' د</td>' +
      '<td>' + visibilityChip(e) + '</td>' +
      '<td><div class="row-flex">' +
        '<button class="btn btn-primary btn-sm" onclick="openExamAccess(\'' + e.id + '\')">التحكم</button>' +
        '<button class="btn btn-ghost btn-sm" onclick="editExam(\'' + e.id + '\')">تعديل</button>' +
        '<button class="btn btn-danger btn-sm" onclick="delExam(\'' + e.id + '\',\'' + esc(e.title).replace(/'/g, '') + '\')">حذف</button>' +
      '</div></td></tr>';
  }).join('') || '<tr><td colspan="6" class="hint">مفيش امتحانات — اضغط "امتحان جديد".</td></tr>';
  body.innerHTML =
    '<div class="row-flex" style="margin-bottom:14px">' +
      '<button class="btn btn-primary" onclick="editExam(null)">+ امتحان جديد</button>' +
      '<span class="hint">من «التحكم» تختار مين يشوف الامتحان وتصدر الأكواد.</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الامتحان</th><th>المستوى</th><th>أسئلة</th><th>المدة</th><th>يظهر لـ</th><th></th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>';
}

async function togglePublish(id, pub) {
  const e = S.exams.find(function (x) { return x.id === id; });
  if (!e) return;
  const full = await api('exam', { id: id });
  if (!full || !full.ok) { toast('مش قادر أقرا الامتحان', true); return; }
  const exam = full.exam;
  const res = await api('saveExam', {
    exam: {
      id: id, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: pub,
      questions: exam.questions.map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل التعديل', true); return; }
  toast(pub ? 'الامتحان اتفتح للطلاب' : 'الامتحان اتخفي');
  renderDashboard();
}

async function delExam(id, title) {
  if (!confirm('تحذف امتحان "' + title + '"؟ النتائج القديمة بتفضل محفوظة.')) return;
  const res = await api('deleteExam', { id: id });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل الحذف', true); return; }
  toast('الامتحان اتحذف');
  renderDashboard();
}


/* ------------------------------------------------- exam access + codes */
function codesRowsHtml(codes, students, groupId) {
  const kids = (students || []).filter(function (st) { return String(st.groupId || '') === String(groupId || ''); });
  let withCode = 0;
  const rows = kids.map(function (st) {
    const c = (codes || []).filter(function (x) { return String(x.userId) === String(st.id); })[0];
    if (c) withCode++;
    return '<tr><td>' + esc(st.name) + '</td>' +
      '<td class="mono">' + (c ? '<b>' + esc(c.code) + '</b>' : '<span class="hint">لسه بدون كود</span>') + '</td>' +
      '<td>' + (c ? (c.status === 'used' ? '<span class="chip green">اتستخدم</span>' : '<span class="chip brass">متاح</span>') : '<span class="hint">—</span>') + '</td>' +
      '<td>' + (c && c.status === 'used' ? (c.percent + '%') : '—') + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش طلاب في المجموعة دي.</td></tr>';
  return { html: rows, count: kids.length, withCode: withCode };
}

function filterCodesByGroup(groupId) {
  const acc = window.__riwaqAccess;
  if (!acc) return;
  const out = codesRowsHtml(acc.codes || [], acc.students || [], groupId);
  const body = document.getElementById('codes-body');
  if (body) body.innerHTML = out.html;
  const cnt = document.getElementById('codes-count');
  if (cnt) cnt.textContent = out.count + ' طالب · ' + out.withCode + ' عندهم كود';
}

async function openExamAccess(examId) {
  const [full, gres, cres, stres] = await Promise.all([api('exam', { id: examId }), api('groups'), api('codes', { examId: examId }), api('students')]);
  if (!full || !full.ok) { toast('مش قادر أفتح الامتحان', true); return; }
  const exam = full.exam;
  const groups = (gres && gres.groups) || [];
  const codes = (cres && cres.codes) || [];
  const students = (stres && stres.students) || S.studentsCache || [];
  if (stres && stres.students) S.studentsCache = stres.students;
  window.__riwaqAccess = { examId: examId, exam: exam, groups: groups, codes: codes, students: students };
  const chosen = String(exam.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  const gboxes = groups.map(function (g) {
    return '<label class="opt"><input type="checkbox" id="eg-' + g.id + '" ' +
      (chosen.indexOf(g.id) > -1 ? 'checked' : '') + '> ' + esc(g.name) +
      ' <span class="hint">(' + g.students + ' طالب)</span></label>';
  }).join('');
  const opts = groups.map(function (g) { return '<option value="' + g.id + '">' + esc(g.name) + '</option>'; }).join('');
  const rows = codes.map(function (c) {
    return '<tr><td class="mono"><b>' + esc(c.code) + '</b></td><td>' + esc(c.userName) + '</td>' +
      '<td>' + (c.status === 'used'
        ? '<span class="chip green">اتستخدم</span>'
        : '<span class="chip brass">متاح</span>') + '</td>' +
      '<td>' + (c.status === 'used' ? (c.percent + '%') : '—') + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش أكواد لسه — اضغط "إصدار أكواد".</td></tr>';
  const firstGroup = groups.length ? String(groups[0].id) : '';
  window.__riwaqAccess.codes = codes;
  document.body.insertAdjacentHTML('beforeend',
    '<div class="modal-bg" id="access-modal"><div class="modal" style="max-width:720px">' +
      '<h3>التحكم — ' + esc(exam.title) + '</h3>' +
      '<div class="row-flex" style="margin:8px 0 12px;align-items:center">' +
        '<label class="row-flex" style="gap:8px;align-items:center;cursor:pointer">' +
          '<input type="checkbox" id="pub-toggle" ' + (exam.published ? 'checked' : '') +
          ' onchange="togglePublishFromModal(\'' + examId + '\', this.checked)">' +
          '<span>مفتوح للطلاب</span>' +
        '</label>' +
        '<span id="pub-chip">' + (exam.published ? '<span class="chip green">الامتحان مفتوح</span>' : '<span class="chip coral">الامتحان مخفي</span>') + '</span>' +
      '</div>' +
      '<div class="hint" style="margin-bottom:8px">اختار المجموعات اللي الامتحان يظهرلها. لو مفيش ولا مجموعة محددة، بيظهر للكل.</div>' +
      '<div class="choices-grid" id="eg-list">' + (gboxes || '<span class="hint">مفيش مجموعات.</span>') + '</div>' +
      '<div class="row-flex" style="margin:14px 0">' +
        '<button class="btn btn-primary btn-sm" onclick="saveExamGroups(\'' + examId + '\')">حفظ الظهور</button>' +
        '<span class="hint">التغيير بيأثر على الطلاب فوراً.</span>' +
      '</div>' +
      '<hr style="border:none;border-top:1px solid #E4E9E6;margin:16px 0">' +
      '<div class="row-flex" style="align-items:center">' +
        '<select class="input" id="issue-group" style="max-width:260px" onchange="filterCodesByGroup(this.value)">' + opts + '</select>' +
        '<button class="btn btn-primary btn-sm" onclick="issueCodes(\'' + examId + '\')">إصدار أكواد</button>' +
        '<button class="btn btn-ghost btn-sm" onclick="exportCodesXlsx()">تحميل Excel للمجموعة</button>' +
        '<span class="hint">كل طالب بياخد كود خاص بيه، مرة واحدة.</span>' +
      '</div>' +
      '<div class="row-flex" style="margin-top:12px;align-items:center"><b style="font-size:14px">أكواد المجموعة المختارة</b><span class="chip" id="codes-count"></span></div>' +
      '<div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>الطالب</th><th>الكود</th><th>الحالة</th><th>النتيجة</th></tr></thead>' +
      '<tbody id="codes-body">' + rows + '</tbody></table></div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" onclick="document.getElementById(\'access-modal\').remove()">إغلاق</button></div>' +
    '</div></div>');
  filterCodesByGroup(firstGroup);
}

async function saveExamGroups(examId) {
  const full = await api('exam', { id: examId });
  if (!full || !full.ok) { toast('مش قادر أقرا الامتحان', true); return; }
  const exam = full.exam;
  const chosen = [];
  document.querySelectorAll('#eg-list input[type=checkbox]').forEach(function (cb) {
    if (cb.checked) chosen.push(cb.id.replace('eg-', ''));
  });
  const res = await api('saveExam', {
    exam: {
      id: examId, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: exam.published, groups: chosen,
      questions: exam.questions.map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل الحفظ', true); return; }
  toast(chosen.length ? 'الامتحان بقى لمجموعات محددة' : 'الامتحان ظاهر لكل المجموعات');
  document.getElementById('access-modal').remove();
  renderDashboard();
}

async function issueCodes(examId) {
  const sel = document.getElementById('issue-group');
  const groupId = sel ? sel.value : '';
  const res = await api('issueCodes', { examId: examId, groupId: groupId });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل إصدار الأكواد', true); return; }
  toast('اتعمل ' + res.issued + ' كود');
  document.getElementById('access-modal').remove();
  openExamAccess(examId);
}

/* ---------------------------------------------------------- exam editor */
let ED = null;

async function editExam(id) {
  if (id) {
    const res = await api('exam', { id: id });
    if (!res || !res.ok) { toast('مش قادر أفتح الامتحان', true); return; }
    ED = res.exam;
  } else {
    ED = { id: '', title: '', level: '', description: '', durationMin: 20, published: false,
      questions: [{ text: '', choices: ['', '', '', ''], correct: 1 }] };
  }
  drawEditor();
}

function drawEditor() {
  const qs = ED.questions.map(function (q, i) {
    const opts = q.choices.map(function (c, k) {
      return '<label class="opt"><input type="radio" name="c' + i + '" ' + (q.correct === k + 1 ? 'checked' : '') +
        ' onchange="setCorrect(' + i + ',' + (k + 1) + ')">' +
        '<input type="text" value="' + esc(c) + '" placeholder="اختيار ' + (k + 1) + '" oninput="setChoice(' + i + ',' + k + ',this.value)"></label>';
    }).join('');
    return '<div class="qblock">' +
      '<div class="qhead"><span class="chip">سؤال ' + (i + 1) + '</span>' +
        '<button class="btn btn-danger btn-sm" onclick="removeQ(' + i + ')">حذف</button></div>' +
      '<input class="input" style="margin-bottom:8px" value="' + esc(q.text) + '" placeholder="نص السؤال" oninput="setQText(' + i + ',this.value)">' +
      '<div class="choices-grid">' + opts + '</div>' +
      '<div class="hint" style="margin-top:6px">اختار دايرة الاختيار الصح.</div>' +
    '</div>';
  }).join('');
  document.body.insertAdjacentHTML('beforeend',
    '<div class="modal-bg" id="ed-modal"><div class="modal">' +
      '<h3>' + (ED.id ? 'تعديل الامتحان' : 'امتحان جديد') + '</h3>' +
      '<div class="form-grid">' +
        '<div class="full field"><label>عنوان الامتحان</label><input class="input" id="ed-title" value="' + esc(ED.title) + '"></div>' +
        '<div class="field"><label>المستوى</label><input class="input" id="ed-level" value="' + esc(ED.level) + '" placeholder="A1 / A2 / B1"></div>' +
        '<div class="field"><label>المدة (دقائق)</label><input class="input" id="ed-dur" type="number" min="1" value="' + (ED.durationMin || 20) + '"></div>' +
        '<div class="full field"><label>وصف قصير</label><input class="input" id="ed-desc" value="' + esc(ED.description) + '"></div>' +
        '<div class="full field"><label><input type="checkbox" id="ed-pub" ' + (ED.published ? 'checked' : '') + '> متاح للطلاب (مفتوح)</label></div>' +
      '</div>' +
      '<h4 class="sec-title">الأسئلة (' + ED.questions.length + ')</h4>' +
      '<div id="ed-qs">' + qs + '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-ghost" onclick="addQ()">+ سؤال</button>' +
        '<button class="btn btn-primary" onclick="saveExam()">حفظ</button>' +
        '<button class="btn btn-ghost" onclick="closeEditor()">إلغاء</button>' +
      '</div>' +
    '</div></div>');
}

function closeEditor() {
  const m = document.getElementById('ed-modal');
  if (m) m.remove();
  ED = null;
}

function setQText(i, v) { ED.questions[i].text = v; }
function setChoice(i, k, v) { ED.questions[i].choices[k] = v; }
function setCorrect(i, k) { ED.questions[i].correct = k; }
function addQ() { collectEditor(); ED.questions.push({ text: '', choices: ['', '', '', ''], correct: 1 }); redrawEditor(); }
function removeQ(i) { collectEditor(); ED.questions.splice(i, 1); if (!ED.questions.length) ED.questions.push({ text: '', choices: ['', '', '', ''], correct: 1 }); redrawEditor(); }

function collectEditor() {
  const t = document.getElementById('ed-title');
  if (!t) return;
  ED.title = t.value; ED.level = document.getElementById('ed-level').value;
  ED.durationMin = Number(document.getElementById('ed-dur').value) || 20;
  ED.description = document.getElementById('ed-desc').value;
  ED.published = document.getElementById('ed-pub').checked;
}

function redrawEditor() {
  collectEditor();
  closeEditorKeep();
  drawEditor();
}

function closeEditorKeep() {
  const m = document.getElementById('ed-modal');
  if (m) m.remove();
}

async function saveExam() {
  collectEditor();
  if (!ED.title.trim()) { toast('اكتب عنوان الامتحان', true); return; }
  for (let i = 0; i < ED.questions.length; i++) {
    const q = ED.questions[i];
    if (!q.text.trim()) { toast('السؤال ' + (i + 1) + ' فاضي', true); return; }
    if (q.choices.filter(function (c) { return String(c).trim(); }).length < 2) {
      toast('السؤال ' + (i + 1) + ' محتاج اختيارين على الأقل', true); return;
    }
  }
  const payload = {
    id: ED.id,
    title: ED.title, level: ED.level, description: ED.description,
    durationMin: ED.durationMin, published: ED.published,
    questions: ED.questions.map(function (q) {
      return { text: q.text, choices: q.choices.map(function (c) { return String(c); }), correct: q.correct, points: 1 };
    })
  };
  const res = await api('saveExam', { exam: payload });
  if (!res || !res.ok) { toast((res && res.error) || 'الحفظ فشل', true); return; }
  toast('الامتحان اتحفظ');
  closeEditor();
  renderDashboard();
}

/* ---------------------------------------------------------- results & students */
async function tabResults() {
  const body = document.getElementById('tab-body');
  const res = await api('results');
  const gres = await api('groups');
  const results = (res && res.results) || [];
  S.groupsCache = (gres && gres.groups) || S.groupsCache || [];
  const opts = '<option value="">كل الامتحانات</option>' + S.exams.map(function (e) {
    return '<option value="' + e.id + '">' + esc(e.title) + '</option>';
  }).join('');
  const gopts = '<option value="">كل المجموعات</option>' + S.groupsCache.map(function (g) {
    return '<option value="' + g.id + '">' + esc(g.name) + '</option>';
  }).join('');
  const rows = results.map(function (r) {
    let ev = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) ev = '<span class="chip coral">' + a.length + ' تنبيه</span>'; } catch (e) {}
    return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.score + ' / ' + r.total + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td><td>' + ev + '</td></tr>';
  }).join('') || '<tr><td colspan="7" class="hint">مفيش نتايج لسه.</td></tr>';
  body.innerHTML =
    '<div class="row-flex" style="margin-bottom:14px">' +
      '<select class="input" id="res-exam" style="max-width:260px" onchange="filterResults()">' + opts + '</select>' +
      '<select class="input" id="res-group" style="max-width:220px" onchange="filterResults()">' + gopts + '</select>' +
      '<button class="btn btn-primary btn-sm" onclick="downloadAllResultsPDF()">تحميل كل النتائج PDF</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="exportResultsXlsx()">تحميل Excel</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="exportCsv()">تنزيل CSV</button>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>المجموعة</th><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th><th>تنبيهات</th></tr></thead>' +
    '<tbody id="res-body">' + rows + '</tbody></table></div>';
  S.resultsCache = results;
}

function filterResults(examId) {
  const eSel = document.getElementById('res-exam');
  const gSel = document.getElementById('res-group');
  const eId = examId !== undefined ? examId : (eSel ? eSel.value : '');
  const gId = gSel ? gSel.value : '';
  const rows = (S.resultsCache || []).filter(function (r) {
    return (!eId || r.examId === eId) && (!gId || String(r.groupId) === String(gId));
  })
    .map(function (r) {
      let ev = '';
      try { const a = JSON.parse(r.events || '[]'); if (a.length) ev = '<span class="chip coral">' + a.length + ' تنبيه</span>'; } catch (e) {}
      return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
        '<td class="score ' + scoreClass(r.percent) + '">' + r.score + ' / ' + r.total + '</td>' +
        '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
        '<td>' + fmtDate(r.submittedAt) + '</td><td>' + ev + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="hint">مفيش نتايج.</td></tr>';
  document.getElementById('res-body').innerHTML = rows;
}

function exportCsv() {
  const rows = [['الطالب', 'الامتحان', 'الدرجة', 'النسبة', 'التاريخ']];
  (S.resultsCache || []).forEach(function (r) {
    rows.push([r.userName, r.examTitle, r.score + '/' + r.total, r.percent + '%', fmtDate(r.submittedAt)]);
  });
  const csv = '\ufeff' + rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\n');
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  a.download = 'riwaq-results.csv';
  a.click();
}

function groupCard(g, students) {
  const kids = students.filter(function (s) { return String(s.groupId) === String(g.id); });
  const rows = kids.map(function (s) {
    return '<tr id="st-' + esc(s.id) + '"><td>' + esc(s.name) + '</td>' +
      '<td class="mono">' + esc(s.username) + '</td>' +
      '<td class="mono">' + esc(s.password || '') + '</td>' +
      '<td><button class="btn btn-danger btn-sm" onclick="delStudent(\'' + s.id + '\',\'' + esc(s.name).replace(/'/g, '') + '\')">حذف</button></td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش طلاب في المجموعة دي لسه.</td></tr>';
  return '<div class="card" style="padding:18px;margin-bottom:16px" id="grp-card-' + esc(g.id) + '">' +
    '<div class="row-flex" style="justify-content:space-between">' +
      '<h3 style="font-size:18px">' + esc(g.name) + ' <span class="chip" id="cnt-' + esc(g.id) + '">' + kids.length + ' طالب</span></h3>' +
      '<button class="btn btn-danger btn-sm" onclick="delGroup(\'' + g.id + '\',\'' + esc(g.name).replace(/'/g, '') + '\')">حذف المجموعة</button>' +
    '</div>' +
    '<div class="row-flex" style="margin:12px 0">' +
      '<input class="input" id="add-name-' + g.id + '" placeholder="اسم الطالب الجديد" style="max-width:300px">' +
      '<button class="btn btn-primary btn-sm" onclick="addStudentToGroup(\'' + g.id + '\')">إضافة طالب</button>' +
      '<span class="hint">اسم المستخدم وكلمة السر بيتولّدوا تلقائي.</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>كلمة السر</th><th></th></tr></thead>' +
    '<tbody id="kids-' + esc(g.id) + '">' + rows + '</tbody></table></div>' +
    groupExamsBlock(g) +
  '</div>';
}

function renderGroups(body, groups, students) {
  const newCard = '<div class="card" style="padding:18px;margin-bottom:18px">' +
      '<h3 style="font-size:17px;margin-bottom:10px">مجموعة جديدة</h3>' +
      '<div class="row-flex">' +
        '<input class="input" id="grp-name" placeholder="اسم المجموعة (مثال: مجموعة السبت A1)" style="max-width:320px">' +
        '<button class="btn btn-primary btn-sm" onclick="addGroup()">إنشاء مجموعة</button>' +
      '</div>' +
    '</div>';

  if (!groups.length) {
    body.innerHTML = newCard + '<div class="empty">مفيش مجموعات — اعمل مجموعة جديدة من فوق.</div>';
    return;
  }
  const exists = groups.some(function (g) { return String(g.id) === String(S.activeGroup); });
  if (!exists && S.activeGroup !== '__all') S.activeGroup = String(groups[0].id);

  const opts = groups.map(function (g) {
    const n = students.filter(function (s) { return String(s.groupId) === String(g.id); }).length;
    return '<option value="' + esc(g.id) + '"' + (String(g.id) === String(S.activeGroup) ? ' selected' : '') + '>' +
      esc(g.name) + ' (' + n + ')</option>';
  }).join('') + '<option value="__all"' + (S.activeGroup === '__all' ? ' selected' : '') + '>كل المجموعات</option>';

  const picker = '<div class="card" style="padding:16px 18px;margin-bottom:16px">' +
      '<div class="row-flex" style="align-items:center">' +
        '<label style="font-weight:600">المجموعة:</label>' +
        '<select class="input" id="grp-picker" style="max-width:340px" onchange="pickGroup(this.value)">' + opts + '</select>' +
      '</div></div>';

  const shown = S.activeGroup === '__all' ? groups : groups.filter(function (g) { return String(g.id) === String(S.activeGroup); });
  body.innerHTML = newCard + picker + shown.map(function (g) { return groupCard(g, students); }).join('');
}

function examGroupIds(e) {
  return String(e.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

function groupExamsBlock(g) {
  if (!S.exams || !S.exams.length) return '';
  const rows = S.exams.map(function (e) {
    const ids = examGroupIds(e);
    const all = ids.length === 0;
    const on = all || ids.indexOf(String(g.id)) > -1;
    return '<label class="row-flex" style="gap:8px;padding:5px 0;align-items:center">' +
      '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="toggleExamForGroup(\'' + e.id + '\',\'' + g.id + '\',this.checked)">' +
      '<span>' + esc(e.title) + '</span>' +
      (all ? ' <span class="chip green">لكل الطلاب</span>' : '') +
      '</label>';
  }).join('');
  return '<div style="border-top:1px solid #e6e2d8;margin-top:14px;padding-top:12px">' +
    '<div style="font-weight:600;margin-bottom:6px">الامتحانات الظاهرة للمجموعة دي</div>' +
    '<div class="hint" style="margin-bottom:6px">نفس بيانات لوحة «التحكم» بتاعة كل امتحان — أي تغيير هنا بيظهر هناك والعكس.</div>' +
    rows + '</div>';
}

async function toggleExamForGroup(examId, groupId, on) {
  const list = S.exams || [];
  const idx = list.map(function (e) { return String(e.id); }).indexOf(String(examId));
  if (idx < 0) return;
  const before = String(list[idx].groups || '');
  const allIds = (S.groupsCache || []).map(function (g) { return String(g.id); }).filter(function (x) { return x !== '__none'; });
  let ids = examGroupIds(list[idx]);
  if (on) {
    ids = ids.filter(function (x) { return x !== '__none'; });
    if (ids.indexOf(String(groupId)) < 0) ids.push(String(groupId));
    if (allIds.length && allIds.every(function (x) { return ids.indexOf(x) > -1; })) ids = [];
  } else {
    if (!ids.length) ids = allIds.slice();
    ids = ids.filter(function (x) { return x !== String(groupId); });
    if (!ids.length) ids = ['__none'];
  }
  list[idx].groups = ids.join(',');
  const body = document.getElementById('tab-body');
  if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
  clearApiCache();
  const full = await api('exam', { id: examId });
  if (!full || !full.ok) {
    list[idx].groups = before;
    if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
    toast('مش قادر أقرا الامتحان', true);
    return;
  }
  const exam = full.exam;
  const res = await api('saveExam', {
    exam: {
      id: examId, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: exam.published, groups: ids,
      questions: (exam.questions || []).map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) {
    list[idx].groups = before;
    if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
    toast((res && res.error) || 'فشل حفظ الظهور', true);
    return;
  }
  toast('اتحفظ — الظهور اتظبط للمجموعة');
}

function pickGroup(id) {
  S.activeGroup = id;
  const body = document.getElementById('tab-body');
  if (body && S.groupsCache && S.studentsCache) renderGroups(body, S.groupsCache, S.studentsCache);
}

function addGroup() {
  const el = document.getElementById('grp-name');
  const name = el ? el.value.trim() : '';
  if (!name) { toast('اكتب اسم المجموعة', true); return; }
  const tmpId = 'g-tmp-' + Date.now();
  if (!S.groupsCache) S.groupsCache = [];
  S.groupsCache.push({ id: tmpId, name: name });
  S.activeGroup = tmpId;
  const body = document.getElementById('tab-body');
  if (body) renderGroups(body, S.groupsCache, S.studentsCache || []);
  if (el) el.value = '';
  clearApiCache();
  api('saveGroup', { name: name }).then(function (res) {
    if (!res || !res.ok) {
      S.groupsCache = (S.groupsCache || []).filter(function (g) { return g.id !== tmpId; });
      if (S.activeGroup === tmpId) S.activeGroup = (S.groupsCache[0] || {}).id || '';
      const b2 = document.getElementById('tab-body');
      if (b2) renderGroups(b2, S.groupsCache, S.studentsCache || []);
      toast((res && res.error) || 'فشل إنشاء المجموعة', true);
      return;
    }
    const realId = res.id || (res.group && res.group.id);
    S.groupsCache = (S.groupsCache || []).map(function (g) {
      return g.id === tmpId ? { id: realId, name: name } : g;
    });
    if (S.activeGroup === tmpId) S.activeGroup = String(realId);
    const b3 = document.getElementById('tab-body');
    if (b3) renderGroups(b3, S.groupsCache, S.studentsCache || []);
    toast('اتعملت المجموعة');
  }).catch(function () {
    S.groupsCache = (S.groupsCache || []).filter(function (g) { return g.id !== tmpId; });
    const b4 = document.getElementById('tab-body');
    if (b4) renderGroups(b4, S.groupsCache, S.studentsCache || []);
    toast('فشل إنشاء المجموعة', true);
  });
}

function delGroup(id, name) {
  const others = (S.groupsCache || []).filter(function (g) { return String(g.id) !== String(id); });
  const kids = (S.studentsCache || []).filter(function (s) { return String(s.groupId) === String(id); });
  const moveOpts = others.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>'; }).join('');
  const html = '<div class="modal-bg" id="delgrp-modal"><div class="modal" style="max-width:560px">' +
    '<h3>حذف مجموعة «' + esc(name) + '»</h3>' +
    '<p class="hint">فيها ' + kids.length + ' طالب. اختار هيحصل إيه فيهم — مش هنمسح نتائج حد من غير ما تقرر.</p>' +
    (others.length
      ? '<div class="field"><label>انقل الطلاب لمجموعة</label>' +
        '<select class="input" id="delgrp-move">' + moveOpts + '</select></div>' +
        '<div class="modal-actions" style="justify-content:flex-start">' +
        '<button class="btn btn-primary" onclick="confirmDelGroup(\'' + id + '\',\'move\')">انقل الطلاب واحذف المجموعة</button>' +
        '</div>'
      : '<p class="hint">مفيش مجموعة تانية تنقلها.</p>') +
    '<hr style="border:none;border-top:1px solid #e6e2d8;margin:14px 0">' +
    '<p class="hint">أو امسح المجموعة ومعاها حسابات طلابها. درجاتهم المحفوظة في صفحة النتائج هتفضل زي ما هي، بس حسابات الدخول بتاعتهم هتتشال.</p>' +
    '<div class="modal-actions" style="justify-content:flex-start">' +
      '<button class="btn btn-danger" onclick="confirmDelGroup(\'' + id + '\',\'delete\')">احذف المجموعة وطلابها</button>' +
      '<button class="btn btn-ghost" onclick="document.getElementById(\'delgrp-modal\').remove()">إلغاء</button>' +
    '</div></div></div>';
  document.body.insertAdjacentHTML('beforeend', html);
}

async function confirmDelGroup(id, mode) {
  const sel = document.getElementById('delgrp-move');
  const moveTo = sel ? sel.value : '';
  const m = document.getElementById('delgrp-modal');
  if (m) m.remove();
  const body = document.getElementById('tab-body');
  const gcache = (S.groupsCache || []).filter(function (g) { return String(g.id) !== String(id); });
  const scache = mode === 'delete'
    ? (S.studentsCache || []).filter(function (s) { return String(s.groupId) !== String(id); })
    : (S.studentsCache || []).map(function (s) { return String(s.groupId) === String(id) ? Object.assign({}, s, { groupId: moveTo }) : s; });
  const prevGroups = S.groupsCache, prevStudents = S.studentsCache, prevActive = S.activeGroup;
  S.groupsCache = gcache; S.studentsCache = scache;
  if (String(S.activeGroup) === String(id)) S.activeGroup = gcache.length ? String(gcache[0].id) : '';
  if (body) renderGroups(body, gcache, scache);
  clearApiCache();
  const res = await api('deleteGroup', { id: id, mode: mode, moveTo: moveTo });
  if (!res || !res.ok) {
    S.groupsCache = prevGroups; S.studentsCache = prevStudents; S.activeGroup = prevActive;
    if (body) renderGroups(body, prevGroups, prevStudents);
    toast((res && res.error) || 'فشل حذف المجموعة', true);
    return;
  }
  toast(mode === 'delete' ? 'اتحذفت المجموعة وطلابها' : 'اتحذفت المجموعة والطلاب اتنقلوا');
}

async function tabGroups() {
  const body = document.getElementById('tab-body');
  const haveCache = S.groupsCache && S.studentsCache && S.exams && S.exams.length;
  if (haveCache) renderGroups(body, S.groupsCache, S.studentsCache);
  else body.innerHTML = '<div class="card" style="padding:18px"><span class="hint">بيتحمّل…</span></div>';
  const [gres, sres, eres] = await Promise.all([api('groups'), api('students'), S.exams && S.exams.length ? Promise.resolve(null) : api('exams')]);
  const groups = (gres && gres.groups) || [];
  const students = (sres && sres.students) || [];
  if (eres && eres.exams) S.exams = eres.exams;
  S.groupsCache = groups; S.studentsCache = students;
  renderGroups(body, groups, students);
}

async function addStudentToGroup(groupId) {
  const el = document.getElementById('add-name-' + groupId);
  const name = el.value.trim();
  if (!name) { toast('اكتب اسم الطالب', true); return; }
  el.value = '';
  const tbody = document.getElementById('kids-' + groupId);
  const tmpId = 'tmp-' + Date.now();
  if (tbody) {
    const emptyRow = tbody.querySelector('td[colspan]');
    if (emptyRow) emptyRow.parentElement.remove();
    tbody.insertAdjacentHTML('beforeend',
      '<tr id="st-' + tmpId + '" style="opacity:.6"><td>' + esc(name) + '</td>' +
      '<td class="mono">…</td><td class="mono">…</td>' +
      '<td><span class="chip">بيتسجل…</span></td></tr>');
    const cnt = document.getElementById('cnt-' + groupId);
    if (cnt) cnt.textContent = ((parseInt(cnt.textContent, 10) || 0) + 1) + ' طالب';
  }
  const res = await api('addUser', { name: name, groupId: groupId, role: 'student' });
  const row = document.getElementById('st-' + tmpId);
  if (!res || !res.ok) {
    if (row) row.remove();
    const cnt = document.getElementById('cnt-' + groupId);
    if (cnt) cnt.textContent = Math.max(0, (parseInt(cnt.textContent, 10) || 1) - 1) + ' طالب';
    toast((res && res.error) || 'فشلت الإضافة', true);
    return;
  }
  const u = res.user;
  if (row) {
    row.id = 'st-' + u.id;
    row.style.opacity = '1';
    row.innerHTML = '<td>' + esc(u.name) + '</td><td class="mono">' + esc(u.username) + '</td>' +
      '<td class="mono">' + esc(u.password || '') + '</td>' +
      '<td><button class="btn btn-danger btn-sm" onclick="delStudent(\'' + u.id + '\',\'' + esc(u.name).replace(/'/g, '') + '\')">حذف</button></td>';
  }
  if (S.studentsCache) S.studentsCache.push({ id: u.id, name: u.name, username: u.username, password: u.password, groupId: u.groupId });
  showCreds(u);
}

function showCreds(u) {
  const html = '<div class="modal-bg" id="creds-modal"><div class="modal" style="max-width:520px">' +
    '<h3>بيانات دخول ' + esc(u.name) + '</h3>' +
    '<p class="hint">دي البيانات اللي الطالب هيدخل بيها — انسخها وابعتها له.</p>' +
    '<div class="field"><label>اسم المستخدم</label>' +
      '<div class="row-flex"><input class="input mono" id="cr-user" value="' + esc(u.username) + '" readonly>' +
      '<button class="btn btn-ghost btn-sm" onclick="copyVal(\'cr-user\',this)">نسخ</button></div></div>' +
    '<div class="field"><label>كلمة السر</label>' +
      '<div class="row-flex"><input class="input mono" id="cr-pass" value="' + esc(u.password) + '" readonly>' +
      '<button class="btn btn-ghost btn-sm" onclick="copyVal(\'cr-pass\',this)">نسخ</button></div></div>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-primary" onclick="document.getElementById(\'creds-modal\').remove()">تمام</button>' +
      '<button class="btn btn-ghost" onclick="copyVal(\'cr-user\',this);copyVal(\'cr-pass\',this)">نسخ الاتنين</button>' +
    '</div>' +
  '</div></div>';
  document.body.insertAdjacentHTML('beforeend', html);
}

function copyVal(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.removeAttribute('readonly');
  el.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch (e) {}
  el.setAttribute('readonly', 'readonly');
  if (!done && navigator.clipboard) { navigator.clipboard.writeText(el.value); done = true; }
  if (btn) { const t = btn.textContent; btn.textContent = 'اتنسخ ✓'; setTimeout(function () { btn.textContent = t; }, 1500); }
}

async function delStudent(id, name) {
  if (!confirm('تحذف الطالب "' + name + '"؟')) return;
  const row = document.getElementById('st-' + id);
  const parent = row ? row.parentElement : null;
  const nextSib = row ? row.nextElementSibling : null;
  if (row) row.remove();
  if (S.studentsCache) S.studentsCache = S.studentsCache.filter(function (s) { return String(s.id) !== String(id); });
  const res = await api('deleteUser', { id: id });
  if (!res || !res.ok) {
    if (parent) {
      const tr = document.createElement('tr');
      tr.id = 'st-' + id;
      tr.innerHTML = '<td>' + esc(name) + '</td><td colspan="3" class="hint">فشل الحذف — الطالب موجود</td>';
      if (nextSib) parent.insertBefore(tr, nextSib); else parent.appendChild(tr);
    }
    toast('فشل الحذف', true);
    return;
  }
  toast('اتحذف');
}

/* ---------------------------------------------------------- boot */
async function boot() {
  const res = await api('init');
  if (res && res.academy) S.academy = Object.assign(S.academy, res.academy);
  if (S.user) {
    const me = await api('me');
    if (!me || !me.ok) { S.token = ''; S.user = null; localStorage.removeItem('riwaq_token'); localStorage.removeItem('riwaq_user'); }
    else S.user = me.user;
  }
  topbar();
  render();
}

boot();

/* ---------------------------------------------------- نتيجة PDF (من المتصفح) */
function downloadResultPDF() {
  const r = LAST_RESULT;
  if (!r) { toast('مفيش نتيجة محفوظة', true); return; }
  const rows = (r.review || []).map(function (q) {
    const given = q.given ? q.choices[q.given - 1] : '— مش متجاوب —';
    return '<tr><td class="n">' + q.idx + '</td>' +
      '<td class="q">' + esc(q.text) + '</td>' +
      '<td class="' + (q.right ? 'ok' : 'no') + '">' + esc(given) + '</td>' +
      '<td class="ok">' + esc(q.choices[q.correct - 1]) + '</td></tr>';
  }).join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<title>نتيجة — ' + esc(r.examTitle) + '</title><style>' +
    '@page{size:A4;margin:16mm}' +
    'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#12211D;margin:0}' +
    '.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #12211D;padding-bottom:10px}' +
    '.brand{font-size:20px;font-weight:800}.brand span{color:#C99A3E}' +
    '.meta{font-size:12px;color:#5A6B64;line-height:1.7;text-align:left}' +
    '.hero{margin:18px 0;padding:16px 18px;border-radius:12px;background:#F3F6F4;border:1px solid #DDE6E1}' +
    '.hero .big{font-size:40px;font-weight:800;color:#12211D;line-height:1}' +
    '.hero .sub{font-size:14px;color:#40544C;margin-top:6px}' +
    '.grade{display:inline-block;margin-top:8px;padding:4px 12px;border-radius:999px;background:#12211D;color:#fff;font-size:13px;font-weight:700}' +
    'table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}' +
    'th{background:#12211D;color:#fff;padding:8px;text-align:right;font-weight:700}' +
    'td{border-bottom:1px solid #E4E9E6;padding:7px 8px;vertical-align:top}' +
    'td.n{width:28px;color:#5A6B64}.q{width:auto}.ok{color:#1E7A46;font-weight:700}.no{color:#B3261E;font-weight:700}' +
    '.ft{margin-top:18px;font-size:11px;color:#7A8B84;border-top:1px solid #E4E9E6;padding-top:8px}' +
    '</style></head><body>' +
    '<div class="hd"><div class="brand">أكاديمية <span>رواق</span></div>' +
    '<div class="meta">' + esc(r.examTitle) + '<br>تاريخ التسليم: ' + fmtDate(r.submittedAt) + '</div></div>' +
    '<div class="hero"><div class="big">' + r.percent + '%</div>' +
    '<div class="sub">' + r.score + ' من ' + r.total + '</div>' +
    '<div class="grade">' + esc(r.grade) + '</div></div>' +
    '<table><thead><tr><th>#</th><th>السؤال</th><th>إجابتك</th><th>الإجابة الصحيحة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="ft">أكاديمية رواق — نسخة النتيجة. لو المتصفح سأل عن الطباعة اختار «حفظ كـ PDF».</div>' +
    '</body></html>';
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة', true); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(function () { try { w.print(); } catch (e) {} }, 500);
}

/* -------------------------------------------------- تصدير أكواد المجموعة Excel */
function _crc32(u8) {
  let c, crc = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) {
    c = (crc ^ u8[i]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function _zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  files.forEach(function (f) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = _crc32(data);
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    chunks.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true); cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  });
  let cdSize = 0;
  central.forEach(function (c) { cdSize += c.length; });
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true); ev.setUint16(10, central.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const all = chunks.concat(central, [end]);
  let total = 0;
  all.forEach(function (c) { total += c.length; });
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach(function (c) { out.set(c, pos); pos += c.length; });
  return out;
}

function _xesc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildXlsx(sheetName, header, rows) {
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const cols = 'ABCDEFGH';
  function cell(ref, val, style) {
    return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + _xesc(val) + '</t></is></c>';
  }
  let sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="' + NS + '" xmlns:r="' + R + '">' +
    '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="18"/>' +
    '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/>' +
    '<col min="3" max="3" width="14" customWidth="1"/><col min="4" max="4" width="14" customWidth="1"/></cols>' +
    '<sheetData>';
  sheet += '<row r="1" ht="26" customHeight="1">' + header.map(function (h, i) {
    return cell(cols[i] + '1', h, 1);
  }).join('') + '</row>';
  rows.forEach(function (row, ri) {
    const rn = ri + 2;
    sheet += '<row r="' + rn + '">' + row.map(function (c, ci) {
      return cell(cols[ci] + rn, c.v, c.s == null ? 0 : c.s);
    }).join('') + '</row>';
  });
  sheet += '</sheetData></worksheet>';

  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="' + NS + '">' +
    '<fonts count="4">' +
    '<font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1E7A46"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFB3261E"/><name val="Calibri"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF12211D"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE3F4E9"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFCE4E2"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFBF3DF"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD9E2DD"/></left><right style="thin"><color rgb="FFD9E2DD"/></right>' +
    '<top style="thin"><color rgb="FFD9E2DD"/></top><bottom style="thin"><color rgb="FFD9E2DD"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="' + NS + '" xmlns:r="' + R + '"><sheets>' +
      '<sheet name="' + _xesc(sheetName).substring(0, 30) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>' },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet }
  ];
  return _zipStore(files);
}

function exportCodesXlsx() {
  const acc = window.__riwaqAccess;
  if (!acc) { toast('افتح لوحة الأكواد الأول', true); return; }
  const sel = document.getElementById('issue-group');
  const gid = sel ? sel.value : '';
  const g = (acc.groups || []).filter(function (x) { return String(x.id) === String(gid); })[0];
  const gname = g ? g.name : 'كل المجموعات';
  const list = (acc.codes || []).filter(function (c) {
    return !gid || String(c.groupId) === String(gid);
  });
  if (!list.length) { toast('مفيش أكواد للمجموعة دي لسه', true); return; }
  const header = ['الطالب', 'اسم المستخدم', 'الكود', 'الحالة'];
  const rows = list.map(function (c) {
    const used = c.status === 'used';
    return [
      { v: c.userName || '', s: 0 },
      { v: c.userName || '', s: 0 },
      { v: c.code, s: 4 },
      { v: used ? 'اتستخدم' : 'متاح', s: used ? 3 : 2 }
    ];
  });
  const data = buildXlsx('أكواد ' + gname, header, rows);
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'أكواد-' + String(gname).replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('اتحمّل ملف الأكواد');
}

/* -------------------------------------------- إغلاق كل النوافذ (X / Esc / بره) */
function wireModalClose(bg) {
  const box = bg.querySelector('.modal');
  if (!box || box.querySelector('.modal-x')) return;
  const b = document.createElement('button');
  b.className = 'modal-x';
  b.type = 'button';
  b.setAttribute('aria-label', 'إغلاق');
  b.innerHTML = '&times;';
  b.onclick = function () { bg.remove(); };
  box.appendChild(b);
}
function wireAllModals() {
  document.querySelectorAll('.modal-bg').forEach(wireModalClose);
}
document.addEventListener('click', function (e) {
  const t = e.target;
  if (t && t.classList && t.classList.contains('modal-bg')) t.remove();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' || e.keyCode === 27) {
    document.querySelectorAll('.modal-bg').forEach(function (m) { m.remove(); });
  }
});
try {
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        if (n.classList && n.classList.contains('modal-bg')) wireModalClose(n);
        else if (n.querySelector) n.querySelectorAll('.modal-bg').forEach(wireModalClose);
      });
    });
  }).observe(document.body, { childList: true });
} catch (e) {}

/* ------------------------------- كل النتائج: PDF واحد + Excel ملون */
function _currentExamFilter() {
  const sel = document.querySelector('#tab-body select');
  return sel ? sel.value : '';
}
function _resultsList() {
  const eSel = document.getElementById('res-exam');
  const gSel = document.getElementById('res-group');
  const examId = eSel ? eSel.value : '';
  const groupId = gSel ? gSel.value : '';
  return (S.resultsCache || []).filter(function (r) {
    return (!examId || r.examId === examId) && (!groupId || String(r.groupId) === String(groupId));
  });
}
function downloadAllResultsPDF() {
  const list = _resultsList();
  if (!list.length) { toast('مفيش نتايج للتحميل', true); return; }
  const examName = list[0].examTitle || 'كل الامتحانات';
  const sum = list.reduce(function (a, r) { return a + Number(r.percent || 0); }, 0);
  const avg = Math.round(sum / list.length);
  const rows = list.map(function (r, i) {
    let alerts = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) alerts = a.length + ' تنبيه'; } catch (e) {}
    const cls = r.percent >= 80 ? 'ok' : (r.percent >= 50 ? 'mid' : 'no');
    return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(r.userName) + '</td>' +
      '<td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="' + cls + '">' + r.score + ' / ' + r.total + '</td>' +
      '<td class="' + cls + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td>' +
      '<td class="no">' + alerts + '</td></tr>';
  }).join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<title>النتائج — ' + esc(examName) + '</title><style>' +
    '@page{size:A4 landscape;margin:12mm}' +
    'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#12211D;margin:0}' +
    '.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #12211D;padding-bottom:8px}' +
    '.brand{font-size:19px;font-weight:800}.brand span{color:#C99A3E}' +
    '.meta{font-size:11px;color:#5A6B64;text-align:left;line-height:1.7}' +
    '.sum{margin:12px 0;font-size:12px;color:#40544C}' +
    '.sum b{font-size:15px;color:#12211D}' +
    'table{width:100%;border-collapse:collapse;font-size:11px}' +
    'th{background:#12211D;color:#fff;padding:7px;text-align:right;font-weight:700}' +
    'td{border-bottom:1px solid #E4E9E6;padding:6px 7px}' +
    'td.n{width:24px;color:#5A6B64}.ok{color:#1E7A46;font-weight:700}.mid{color:#9A6B10;font-weight:700}.no{color:#B3261E;font-weight:700}' +
    '.ft{margin-top:12px;font-size:10px;color:#7A8B84;border-top:1px solid #E4E9E6;padding-top:6px}' +
    '</style></head><body>' +
    '<div class="hd"><div class="brand">أكاديمية <span>رواق</span></div>' +
    '<div class="meta">كشف نتائج — ' + esc(examName) + '<br>' + fmtDate(new Date().toISOString()) + '</div></div>' +
    '<div class="sum">عدد النتائج: <b>' + list.length + '</b> &nbsp;·&nbsp; المتوسط: <b>' + avg + '%</b></div>' +
    '<table><thead><tr><th>#</th><th>الطالب</th><th>المجموعة</th><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th><th>تنبيهات</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    '<div class="ft">أكاديمية رواق — عند الطباعة اختار «حفظ كـ PDF».</div></body></html>';
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة', true); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(function () { try { w.print(); } catch (e) {} }, 500);
}

function exportResultsXlsx() {
  const list = _resultsList();
  if (!list.length) { toast('مفيش نتايج للتحميل', true); return; }
  const examName = list[0].examTitle || 'كل الامتحانات';
  const header = ['الطالب', 'المجموعة', 'الامتحان', 'الدرجة', 'النسبة', 'التاريخ', 'تنبيهات'];
  const rows = list.map(function (r) {
    let alerts = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) alerts = a.length; } catch (e) {}
    const p = Number(r.percent || 0);
    const st = p >= 80 ? 2 : (p >= 50 ? 4 : 3);
    return [
      { v: r.userName, s: 0 },
      { v: r.groupName || '', s: 0 },
      { v: r.examTitle, s: 0 },
      { v: r.score + ' / ' + r.total, s: st },
      { v: r.percent + '%', s: st },
      { v: fmtDate(r.submittedAt), s: 0 },
      { v: alerts, s: 0 }
    ];
  });
  const data = buildXlsx('نتائج ' + examName, header, rows);
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'نتائج-' + String(examName).replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('اتحمّل ملف النتائج');
         }

function togglePublishFromModal(examId, next) {
  const chip = document.getElementById('pub-chip');
  if (chip) chip.innerHTML = next ? '<span class="chip green">الامتحان مفتوح</span>' : '<span class="chip coral">الامتحان مخفي</span>';
  const m = document.getElementById('access-modal');
  if (m) m.remove();
  togglePublish(examId, next);
}
/* ============================================================
   أكاديمية رواق — Riwaq Academy
   الواجهة الأمامية (تعمل على GitHub Pages) — تتكلم مع الباك اند (Apps Script)
   ============================================================ */

const API_URL = 'https://script.google.com/macros/s/AKfycby20HxJREwz7-q60y1wkkVNlTGLN8K888L77u-5UDKuonRjbV61nHwVwcgQVOeu72aYdQ/exec';

/* ── كسر الكاش: لو الموقع منزّل نسخة قديمة من app.js، نعيد التحميل بالنسخة الجديدة ── */
const APP_BUILD = '20261203q';
(function checkBuild(){
  try{
    if(sessionStorage.getItem('riwaq_reload') === APP_BUILD) return;
    fetch('index.html?t=' + Date.now(), {cache:'no-store'})
      .then(function(r){ return r.text(); })
      .then(function(h){
        var m = h.match(/app\.js\?v=([A-Za-z0-9._-]+)/);
        if(m && m[1] && m[1] !== APP_BUILD){
          sessionStorage.setItem('riwaq_reload', APP_BUILD);
          location.replace('index.html?b=' + encodeURIComponent(APP_BUILD));
        }
      }).catch(function(){});
  }catch(e){}
})();

const S = {
  token: localStorage.getItem('riwaq_token') || '',
  user: JSON.parse(localStorage.getItem('riwaq_user') || 'null'),
  academy: { name: 'أكاديمية رواق', nameEn: 'Riwaq Academy', tagline: 'امتحاناتك أونلاين، ودرجاتك في ثواني' },
  exams: [],
  teacherTab: 'overview',
  activeGroup: '',
  codesCache: {}
};

/* ---------------------------------------------------------- api client */
const API_CACHE = {};
const CACHEABLE = { exams: 1, groups: 1 };
const READONLY = { exams: 1, groups: 1, exam: 1, results: 1, codes: 1, stats: 1, init: 1, me: 1, myExams: 1, teachers: 1 };
function clearApiCache() { for (const k in API_CACHE) delete API_CACHE[k]; }

async function api(action, payload) {
  const cacheKey = action + '|' + JSON.stringify(payload || {});
  if (CACHEABLE[action] && API_CACHE[cacheKey] && (Date.now() - API_CACHE[cacheKey].t) < 90000) {
    return API_CACHE[cacheKey].v;
  }
  const out = await apiRaw(action, payload);
  if (CACHEABLE[action]) API_CACHE[cacheKey] = { t: Date.now(), v: out };
  if (!READONLY[action]) clearApiCache();
  return out;
}

async function apiRaw(action, payload) {
  const body = JSON.stringify({ action: action, payload: payload || {}, token: S.token });
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      redirect: 'follow'
    });
    const txt = await res.text();
    return JSON.parse(txt);
  } catch (e) {
    return await jsonp(action, payload);
  }
}

function jsonp(action, payload) {
  return new Promise(function (resolve, reject) {
    const cb = 'riwaq_cb_' + Math.random().toString(36).slice(2);
    const url = API_URL + '?callback=' + cb + '&payload=' +
      encodeURIComponent(JSON.stringify({ action: action, payload: payload || {}, token: S.token }));
    const sc = document.createElement('script');
    let done = false;
    window[cb] = function (data) { done = true; resolve(data); cleanup(); };
    function cleanup() { try { delete window[cb]; sc.remove(); } catch (e) {} }
    sc.src = url;
    sc.onerror = function () { if (!done) { reject(new Error('network')); cleanup(); } };
    document.body.appendChild(sc);
    setTimeout(function () { if (!done) { reject(new Error('timeout')); cleanup(); } }, 20000);
  });
}

/* ---------------------------------------------------------- helpers */
const $ = (sel) => document.querySelector(sel);
const view = () => document.getElementById('view');

function toast(msg, isErr) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => { t.className = ''; }, 3200);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' — ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function scoreClass(p) { return p >= 75 ? 'good' : (p >= 50 ? 'mid' : 'bad'); }

function logo(size) {
  const s = size || 34;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
    '<path d="M6 44V22a18 18 0 0 1 36 0v22" stroke="#C99A3E" stroke-width="3.2" stroke-linecap="round"/>' +
    '<path d="M15 44V23a9 9 0 0 1 18 0v21" stroke="#E8EFEC" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>' +
    '<path d="M24 30.5c2.2-3 6-3 8-1.2v9.4c-2-1.8-5.8-1.8-8 1.2-2.2-3-6-3-8-1.2v-9.4c2-1.8 5.8-1.8 8 1.2Z" fill="#C99A3E"/>' +
    '</svg>';
}

function topbar() {
  const el = document.getElementById('topbar');
  const u = S.user;
  let right = '';
  if (u) {
    right = '<span class="who">' + esc(u.name) +
      ' <span class="pill">' + (u.role === 'student' ? 'طالب' : 'معلم') + '</span></span>' +
      '<button class="btn-outline-light" onclick="logout()">خروج</button>';
  }
  el.innerHTML = '<div class="wrap">' +
    '<a class="brand" href="#/">' + logo(34) +
      '<span><span class="bn">' + esc(S.academy.name) + '</span><br><span class="be">' + esc(S.academy.nameEn) + '</span></span>' +
    '</a><span class="spacer"></span>' + right + '</div>';
}

function logout() {
  S.token = ''; S.user = null;
  localStorage.removeItem('riwaq_token');
  localStorage.removeItem('riwaq_user');
  location.hash = '#/';
  topbar();
  render();
  prefetch();
}

/* تحميل مسبق في الخلفية: أول ما يفتح المعلم أي تبويب يلاقيه جاهز */
function prefetch() {
  if (!S.user || S.user.role !== 'teacher') return;
  api('groups').then(function (r) { if (r && r.groups) S.groupsCache = r.groups; }).catch(function () {});
  api('students').then(function (r) { if (r && r.students) S.studentsCache = r.students; }).catch(function () {});
  api('results').then(function (r) { if (r && r.results) S.resultsCache = r.results; }).catch(function () {});
  api('exams').then(function (r) { if (r && r.exams) S.exams = r.exams; }).catch(function () {});
}

/* ---------------------------------------------------------- router */
function render() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  if (!S.user) return renderLogin();
  if (parts[0] === 'exam' && parts[1]) return renderExam(parts[1]);
  if (parts[0] === 'dashboard') {
    if (S.user.role === 'student') { location.hash = '#/'; return; }
    return renderDashboard();
  }
  if (S.user.role === 'student') return renderStudentHome();
  return renderDashboard();
}

window.addEventListener('hashchange', render);

/* ---------------------------------------------------------- login */
function renderLogin() {
  view().innerHTML =
    '<section class="hero">' +
      '<svg class="arch-bg" viewBox="0 0 1200 400" preserveAspectRatio="none">' +
        '<g fill="none" stroke="#fff" stroke-width="1.5">' +
          '<path d="M60 400V170a60 60 0 0 1 120 0v230"/>' +
          '<path d="M260 400V150a70 70 0 0 1 140 0v250"/>' +
          '<path d="M480 400V190a55 55 0 0 1 110 0v210"/>' +
          '<path d="M700 400V150a70 70 0 0 1 140 0v250"/>' +
          '<path d="M920 400V170a60 60 0 0 1 120 0v230"/>' +
        '</g></svg>' +
      '<div class="wrap hero-grid">' +
        '<div>' +
          '<h1>أكاديمية <span>رواق</span></h1>' +
          '<p class="lead">منصة امتحانات كاملة: الطالب يدخل بيه وباسوورد، يمتحن، وتظهر درجته في ثواني — والمعلم يضيف الامتحانات ويشوف النتائج من لوحة تحكم واحدة.</p>' +
          '<div class="tags">' +
            '<span class="tag">تصحيح فوري</span>' +
            '<span class="tag">لوحة معلم</span>' +
            '<span class="tag">نتائج محفوظة</span>' +
            '<span class="tag">مؤقت للامتحان</span>' +
            '<span class="tag">يشتغل على الموبايل</span>' +
          '</div>' +
        '</div>' +
        '<div class="card login-card">' +
          '<h3>تسجيل الدخول</h3>' +
          '<div class="sub">ادخل ببيانات حسابك من الأكاديمية</div>' +
          '<div class="field"><label>اسم المستخدم</label>' +
            '<input class="input" id="lg-user" autocomplete="username" placeholder="مثال: sara.khaled" dir="ltr"></div>' +
          '<div class="field"><label>كلمة السر</label>' +
            '<input class="input" id="lg-pass" type="password" autocomplete="current-password" placeholder="••••••••" dir="ltr"></div>' +
          '<button class="btn btn-primary btn-block" id="lg-btn" onclick="doLogin()">دخول</button>' +
          '<div class="demo-box">' +
            '<b>حسابات للتجربة</b><br>' +
            'معلم: <code>ustaz.ahmed</code> / <code>Riwaq@2026</code><br>' +
            'طالب: <code>sara.khaled</code> / <code>Student@2026</code>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>' +
    '<section class="section"><div class="wrap">' +
      '<div class="grid g3">' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">١. الطالب يمتحن</h3><p class="hint">يدخل بيه وباسوورد، يختار الامتحان، ويجاوب على الأسئلة بالمؤقت.</p></div>' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">٢. التصحيح على السيرفر</h3><p class="hint">الإجابات بتتصح على الباك اند مش في المتصفح، والنتيجة بتتحفظ في قاعدة البيانات.</p></div>' +
        '<div class="card" style="padding:20px"><h3 style="font-size:17px">٣. المعلم يشوف النتائج</h3><p class="hint">لوحة تحكم فيها كل الامتحانات والطلاب والدرجات، مع إمكانية إضافة أو حذف امتحان.</p></div>' +
      '</div>' +
      '<p class="foot">' + esc(S.academy.name) + ' — ' + esc(S.academy.tagline) + '</p>' +
    '</div></section>';
  const pass = document.getElementById('lg-pass');
  if (pass) pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
}

async function doLogin() {
  const u = document.getElementById('lg-user').value.trim();
  const p = document.getElementById('lg-pass').value;
  const btn = document.getElementById('lg-btn');
  if (!u || !p) { toast('اكتب اسم المستخدم وكلمة السر', true); return; }
  btn.innerHTML = '<span class="spinner"></span>';
  const res = await api('login', { username: u, password: p });
  btn.textContent = 'دخول';
  if (!res || !res.ok) { toast((res && res.error) || 'مش عارف أدخل، جرّب تاني', true); return; }
  S.token = res.token; S.user = res.user;
  localStorage.setItem('riwaq_token', S.token);
  localStorage.setItem('riwaq_user', JSON.stringify(S.user));
  toast('أهلاً ' + S.user.name);
  topbar();
  location.hash = S.user.role === 'student' ? '#/' : '#/dashboard';
  render();
}

/* ---------------------------------------------------------- student home */
async function renderStudentHome() {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل…</p></div></section>';
  const [examsRes, resRes] = await Promise.all([api('myExams'), api('myResults')]);
  const exams = (examsRes && examsRes.exams) || [];
  const results = (resRes && resRes.results) || [];
  let cards = '';
  if (!exams.length) {
    cards = '<div class="empty">مفيش امتحانات متاحة دلوقتي. استنى المعلم يفتح امتحان.</div>';
  } else {
    cards = exams.map(function (e) {
      return '<div class="card exam-card">' +
        '<div class="row-flex"><h3>' + esc(e.title) + '</h3>' +
          (e.level ? '<span class="chip brass">' + esc(e.level) + '</span>' : '') + '</div>' +
        '<div class="desc">' + esc(e.description || '') + '</div>' +
        '<div class="meta">' +
          '<span class="chip">' + e.questions + ' سؤال</span>' +
          '<span class="chip">' + e.durationMin + ' دقيقة</span>' +
          (e.best !== null && e.best !== undefined ? '<span class="chip green">أفضل نتيجة: ' + e.best + '%</span>' : '') +
        '</div>' +
        (e.code
          ? '<div class="row-flex" style="margin-top:10px;align-items:center">' +
              '<span class="chip brass">كودك: <b class="mono">' + esc(e.code) + '</b></span>' +
              '<button class="btn btn-primary" onclick="startExam(\'' + e.id + '\')">ابدأ الامتحان</button>' +
            '</div>'
          : '<div class="row-flex" style="margin-top:10px;align-items:center">' +
              '<input class="input mono" id="code-' + e.id + '" placeholder="كود الدخول من المعلم" style="max-width:200px">' +
              '<button class="btn btn-primary" onclick="redeemAndStart(\'' + e.id + '\')">دخول بالكود</button>' +
            '</div>') +
      '</div>';
    }).join('');
  }
  let resRows = results.length ? results.map(function (r) {
    return '<tr><td>' + esc(r.examTitle) + '</td><td class="score ' + scoreClass(r.percent) + '">' +
      r.score + ' / ' + r.total + '</td><td>' + r.percent + '%</td><td>' + fmtDate(r.submittedAt) + '</td></tr>';
  }).join('') : '<tr><td colspan="4" class="hint">لسه مفيش نتائج.</td></tr>';

  view().innerHTML =
    '<section class="section"><div class="wrap">' +
      '<div class="section-head"><div><h2>أهلاً ' + esc(S.user.name) + '</h2>' +
        '<p>اختار امتحان وابدأ — النتيجة تظهرلك فوراً وتتحفظ عند المعلم.</p></div></div>' +
      '<div class="grid g3">' + cards + '</div>' +
      '<h3 class="sec-title">نتائجي</h3>' +
      '<div class="table-wrap"><table><thead><tr><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th></tr></thead>' +
      '<tbody>' + resRows + '</tbody></table></div>' +
    '</div></section>';
}

/* ---------------------------------------------------------- route guard */
function renderExam(id) {
  if (R.exam && R.exam.id === id) { renderExamView(); return; }
  startExam(id);
}
/* ---------------------------------------------------------- exam runner */
const R = { exam: null, i: 0, answers: [], startedAt: '', timer: null, left: 0, events: [] };

async function redeemAndStart(examId) {
  const el = document.getElementById('code-' + examId);
  const code = ((el && el.value) || '').trim().toUpperCase();
  if (!code) { toast('اكتب الكود اللي خدته من المعلم', true); return; }
  const res = await api('redeem', { code: code });
  if (!res || !res.ok) { toast((res && res.error) || 'الكود غلط', true); return; }
  startExam(examId);
}

async function startExam(id) {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل الامتحان…</p></div></section>';
  const res = await api('exam', { id: id });
  if (!res || !res.ok) { toast((res && res.error) || 'مش قادر أفتح الامتحان', true); render(); return; }
  R.exam = res.exam;
  R.i = 0;
  R.answers = new Array(R.exam.questions.length).fill(null);
  try {
    const saved = JSON.parse(sessionStorage.getItem('riwaq_answers_' + id) || 'null');
    if (saved && saved.length === R.answers.length) R.answers = saved;
  } catch (e) {}
  R.events = [];
  R.startedAt = new Date().toISOString();
  R.left = (R.exam.durationMin || 20) * 60;
  location.hash = '#/exam/' + id;
  renderExamView();
  startTimer();
}

function startTimer() {
  clearInterval(R.timer);
  R.timer = setInterval(function () {
    R.left--;
    const t = document.getElementById('timer');
    if (t) {
      t.textContent = '⏱ ' + Math.floor(R.left / 60) + ':' + String(R.left % 60).padStart(2, '0');
      if (R.left <= 60) t.classList.add('warn');
    }
    if (R.left <= 0) { clearInterval(R.timer); toast('خلص الوقت — بيتم التسليم', true); submitExam(true); }
  }, 1000);
}

function logEvent(type) {
  R.events.push({ type: type, at: new Date().toISOString() });
  if (R.events.length <= 6) toast('تم تسجيل: ' + type);
}

let AWAY_AT = 0;

function inExam() { return !!(R.exam && document.getElementById('timer')); }

document.addEventListener('visibilitychange', function () {
  if (!inExam()) return;
  if (document.hidden) {
    AWAY_AT = Date.now();
    logEvent('leave-page');
  } else if (AWAY_AT) {
    const away = Math.round((Date.now() - AWAY_AT) / 1000);
    AWAY_AT = 0;
    if (away >= 300) {
      toast('خروج ' + Math.round(away / 60) + ' دقيقة — بيتسلم تلقائي', true);
      submitExam(true);
    } else {
      toast('تم تسجيل خروجك ' + away + ' ثانية — إجاباتك زي ما هي');
    }
  }
});
document.addEventListener('copy', function () {
  if (inExam()) { logEvent('copy'); toast('النسخ ممنوع — تم تسجيل المحاولة', true); }
});
document.addEventListener('cut', function () {
  if (inExam()) { logEvent('cut'); }
});
document.addEventListener('contextmenu', function (e) {
  if (inExam()) { e.preventDefault(); logEvent('right-click'); toast('الكليك اليمين ممنوع — تم تسجيل المحاولة', true); }
});
document.addEventListener('selectstart', function (e) {
  if (inExam()) { e.preventDefault(); logEvent('select'); }
});
document.addEventListener('keydown', function (e) {
  if (!inExam()) return;
  const k = (e.key || '').toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'c' || k === 'x' || k === 'p' || k === 's')) {
    e.preventDefault(); logEvent('shortcut-' + k); toast('الاختصار ده ممنوع — تم تسجيل المحاولة', true);
  }
  if (k === 'printscreen') { logEvent('printscreen'); toast('محاولة تصوير الشاشة اتسجلت', true); }
});

function renderExamView() {
  const q = R.exam.questions[R.i];
  const total = R.exam.questions.length;
  const pct = Math.round(((R.i) / total) * 100);
  const dots = R.exam.questions.map(function (_, k) {
    const cls = k === R.i ? 'qdot now' : (R.answers[k] !== null ? 'qdot done' : 'qdot');
    return '<button class="' + cls + '" onclick="gotoQ(' + k + ')">' + (k + 1) + '</button>';
  }).join('');
  const choices = q.choices.map(function (c, k) {
    const sel = R.answers[R.i] === k + 1 ? ' sel' : '';
    return '<button class="choice' + sel + '" onclick="pick(' + (k + 1) + ')">' +
      '<span class="k">' + ['أ', 'ب', 'ج', 'د'][k] + '</span><span>' + esc(c) + '</span></button>';
  }).join('');
  view().innerHTML =
    '<section class="exam-shell"><div class="wrap">' +
      '<div class="exam-head">' +
        '<div><h2 style="font-size:21px">' + esc(R.exam.title) + '</h2>' +
        '<div class="hint">' + esc(R.exam.level || '') + ' — سؤال ' + (R.i + 1) + ' من ' + total + '</div></div>' +
        '<div class="timer" id="timer">⏱ ' + Math.floor(R.left / 60) + ':' + String(R.left % 60).padStart(2, '0') + '</div>' +
      '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<div class="card qcard">' +
        '<div class="qnum">السؤال ' + (R.i + 1) + '</div>' +
        '<div class="qtext">' + esc(q.text) + '</div>' +
        choices +
        '<div class="qdots">' + dots + '</div>' +
        '<div class="exam-nav">' +
          '<button class="btn btn-ghost" onclick="gotoQ(' + (R.i - 1) + ')" ' + (R.i === 0 ? 'disabled' : '') + '>السابق</button>' +
          (R.i < total - 1
            ? '<button class="btn btn-primary" onclick="gotoQ(' + (R.i + 1) + ')">التالي</button>'
            : '<button class="btn btn-brass" onclick="submitExam(false)">تسليم الامتحان</button>') +
          '<span class="spacer" style="flex:1"></span>' +
          '<span class="hint">' + R.answers.filter(function (a) { return a !== null; }).length + ' / ' + total + ' تمت الإجابة</span>' +
        '</div>' +
      '</div>' +
      '<p class="hint" style="margin-top:14px">الخروج من الصفحة أو محاولة النسخ أو الكليك اليمين كلها بتتسجل مع نتيجة الامتحان، ولو خرجت أكتر من ٥ دقايق الامتحان بيتسلم تلقائي، والرجوع في أقل من ٥ دقايق بيحفظ إجاباتك.</p>' +
    '</div></section>';
}

function gotoQ(k) {
  if (k < 0 || k >= R.exam.questions.length) return;
  R.i = k;
  renderExamView();
}

function pick(v) {
  R.answers[R.i] = v;
  try { sessionStorage.setItem('riwaq_answers_' + (R.exam && R.exam.id), JSON.stringify(R.answers)); } catch (e) {}
  renderExamView();
  if (R.i < R.exam.questions.length - 1) {
    setTimeout(function () { gotoQ(R.i + 1); }, 220);
  }
}

async function submitExam(auto) {
  const unanswered = R.answers.filter(function (a) { return a === null; }).length;
  if (!auto && unanswered > 0) {
    if (!confirm('لسه فاضل ' + unanswered + ' سؤال مش متجاوب. تسلّم برضه؟')) return;
  }
  clearInterval(R.timer);
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتصحح…</p></div></section>';
  const res = await api('submit', {
    examId: R.exam.id, answers: R.answers, startedAt: R.startedAt, events: R.events
  });
  if (!res || !res.ok) {
    toast((res && res.error) || 'التسليم فشل — جرّب تاني', true);
    renderExamView();
    return;
  }
  try { sessionStorage.removeItem('riwaq_answers_' + R.exam.id); } catch (e) {}
  renderResult(res.result);
}

let LAST_RESULT = null;
function renderResult(r) {
  LAST_RESULT = r;
  const review = r.review.map(function (q) {
    const given = q.given ? q.choices[q.given - 1] : '— مش متجاوب —';
    return '<div class="review-item">' +
      '<div class="rt">' + q.idx + '. ' + esc(q.text) + '</div>' +
      '<div class="ans">إجابتك: <b class="' + (q.right ? 'ok' : 'no') + '">' + esc(given) + '</b>' +
      (q.right ? '' : '<br>الإجابة الصحيحة: <b class="ok">' + esc(q.choices[q.correct - 1]) + '</b>') +
      '</div></div>';
  }).join('');
  view().innerHTML =
    '<section class="section"><div class="wrap" style="max-width:820px">' +
      '<div class="result-hero">' +
        '<div class="hint" style="color:#B9C7C1">' + esc(r.examTitle) + '</div>' +
        '<div class="big">' + r.percent + '%</div>' +
        '<div style="font-size:15px;color:#DCE7E3">' + r.score + ' من ' + r.total + '</div>' +
        '<div class="grade">' + esc(r.grade) + '</div>' +
      '</div>' +
      '<div class="row-flex" style="margin:18px 0">' +
        '<button class="btn btn-primary" onclick="location.hash=\'#/\';render()">رجوع للامتحانات</button>' +
        '<button class="btn btn-ghost" onclick="downloadResultPDF()">تحميل النتيجة PDF</button>' +
        (r.pdf ? '<a class="btn btn-ghost" href="' + esc(r.pdf) + '" target="_blank" rel="noopener">نسخة على Drive</a>' : '') +
        '<span class="hint">تم التسليم: ' + fmtDate(r.submittedAt) + '</span>' +
      '</div>' +
      '<h3 class="sec-title">مراجعة الإجابات</h3>' + review +
    '</div></section>';
  R.exam = null;
}

/* ---------------------------------------------------------- teacher dashboard */
async function renderDashboard() {
  view().innerHTML = '<section class="section"><div class="wrap"><p class="hint">بيتحمّل…</p></div></section>';
  const res = await api('exams');
  S.exams = (res && res.exams) || [];
  const tabs = [['overview', 'نظرة عامة'], ['exams', 'الامتحانات'], ['results', 'النتائج'], ['groups', 'المجموعات']];
  const tabHtml = tabs.map(function (t) {
    return '<button class="tab' + (S.teacherTab === t[0] ? ' active' : '') + '" onclick="switchTab(\'' + t[0] + '\')">' + t[1] + '</button>';
  }).join('');
  view().innerHTML =
    '<section class="section"><div class="wrap">' +
      '<div class="section-head"><div><h2>لوحة المعلم</h2>' +
        '<p>مرحباً ' + esc(S.user.name) + ' — إدارة الامتحانات والنتائج.</p></div></div>' +
      '<div class="tabs">' + tabHtml + '</div>' +
      '<div id="tab-body"><p class="hint">…</p></div>' +
    '</div></section>';
  if (S.teacherTab === 'overview') return tabOverview();
  if (S.teacherTab === 'exams') { if (!S.groupsCache) api('groups').then(function (r) { if (r && r.groups) { S.groupsCache = r.groups; tabExams(); } }); return tabExams(); }
  if (S.teacherTab === 'results') return tabResults();
  if (S.teacherTab === 'groups') return tabGroups();
}

function switchTab(t) {
  S.teacherTab = t;
  renderDashboard();
}

async function tabOverview() {
  const body = document.getElementById('tab-body');
  const res = await api('stats');
  const st = (res && res.stats) || { exams: 0, students: 0, submissions: 0, average: 0 };
  const rres = await api('results');
  const results = (rres && rres.results) || [];
  const rows = results.slice(0, 8).map(function (r) {
    return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش تسليمات لسه.</td></tr>';
  body.innerHTML =
    '<div class="grid g4">' +
      '<div class="stat"><div class="k">الامتحانات</div><div class="v">' + st.exams + '</div></div>' +
      '<div class="stat"><div class="k">الطلاب</div><div class="v">' + st.students + '</div></div>' +
      '<div class="stat"><div class="k">التسليمات</div><div class="v">' + st.submissions + '</div></div>' +
      '<div class="stat"><div class="k">متوسط الدرجات</div><div class="v">' + st.average + '<small>%</small></div></div>' +
    '</div>' +
    '<h3 class="sec-title">آخر التسليمات</h3>' +
    '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الامتحان</th><th>النسبة</th><th>التاريخ</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>';
}

function visibilityChip(e) {
  const ids = String(e.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  if (!ids.length) return '<span class="chip green">يظهر لكل الطلاب</span>';
  const names = (S.groupsCache || []).filter(function (g) { return ids.indexOf(String(g.id)) > -1; }).map(function (g) { return g.name; });
  const label = names.length ? names.join('، ') : ids.length + ' مجموعة';
  return '<span class="chip brass">' + esc(label) + '</span>';
}

function tabExams() {
  const body = document.getElementById('tab-body');
  const rows = S.exams.map(function (e) {
    return '<tr>' +
      '<td><b>' + esc(e.title) + '</b><div class="hint">' + esc(e.description || '') + '</div></td>' +
      '<td>' + esc(e.level || '—') + '</td>' +
      '<td>' + e.questions + '</td>' +
      '<td>' + e.durationMin + ' د</td>' +
      '<td>' + visibilityChip(e) + '</td>' +
      '<td><div class="row-flex">' +
        '<button class="btn btn-primary btn-sm" onclick="openExamAccess(\'' + e.id + '\')">التحكم</button>' +
        '<button class="btn btn-ghost btn-sm" onclick="editExam(\'' + e.id + '\')">تعديل</button>' +
        '<button class="btn btn-danger btn-sm" onclick="delExam(\'' + e.id + '\',\'' + esc(e.title).replace(/'/g, '') + '\')">حذف</button>' +
      '</div></td></tr>';
  }).join('') || '<tr><td colspan="6" class="hint">مفيش امتحانات — اضغط "امتحان جديد".</td></tr>';
  body.innerHTML =
    '<div class="row-flex" style="margin-bottom:14px">' +
      '<button class="btn btn-primary" onclick="editExam(null)">+ امتحان جديد</button>' +
      '<span class="hint">من «التحكم» تختار مين يشوف الامتحان وتصدر الأكواد.</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الامتحان</th><th>المستوى</th><th>أسئلة</th><th>المدة</th><th>يظهر لـ</th><th></th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>';
}

async function togglePublish(id, pub) {
  const e = S.exams.find(function (x) { return x.id === id; });
  if (!e) return;
  const full = await api('exam', { id: id });
  if (!full || !full.ok) { toast('مش قادر أقرا الامتحان', true); return; }
  const exam = full.exam;
  const res = await api('saveExam', {
    exam: {
      id: id, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: pub,
      questions: exam.questions.map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل التعديل', true); return; }
  toast(pub ? 'الامتحان اتفتح للطلاب' : 'الامتحان اتخفي');
  renderDashboard();
}

async function delExam(id, title) {
  if (!confirm('تحذف امتحان "' + title + '"؟ النتائج القديمة بتفضل محفوظة.')) return;
  const res = await api('deleteExam', { id: id });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل الحذف', true); return; }
  toast('الامتحان اتحذف');
  renderDashboard();
}


/* ------------------------------------------------- exam access + codes */
function codesRowsHtml(codes, students, groupId) {
  const kids = (students || []).filter(function (st) { return String(st.groupId || '') === String(groupId || ''); });
  let withCode = 0;
  const rows = kids.map(function (st) {
    const c = (codes || []).filter(function (x) { return String(x.userId) === String(st.id); })[0];
    if (c) withCode++;
    return '<tr><td>' + esc(st.name) + '</td>' +
      '<td class="mono">' + (c ? '<b>' + esc(c.code) + '</b>' : '<span class="hint">لسه بدون كود</span>') + '</td>' +
      '<td>' + (c ? (c.status === 'used' ? '<span class="chip green">اتستخدم</span>' : '<span class="chip brass">متاح</span>') : '<span class="hint">—</span>') + '</td>' +
      '<td>' + (c && c.status === 'used' ? (c.percent + '%') : '—') + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش طلاب في المجموعة دي.</td></tr>';
  return { html: rows, count: kids.length, withCode: withCode };
}

function filterCodesByGroup(groupId) {
  const acc = window.__riwaqAccess;
  if (!acc) return;
  const out = codesRowsHtml(acc.codes || [], acc.students || [], groupId);
  const body = document.getElementById('codes-body');
  if (body) body.innerHTML = out.html;
  const cnt = document.getElementById('codes-count');
  if (cnt) cnt.textContent = out.count + ' طالب · ' + out.withCode + ' عندهم كود';
}

async function openExamAccess(examId) {
  const [full, gres, cres, stres] = await Promise.all([api('exam', { id: examId }), api('groups'), api('codes', { examId: examId }), api('students')]);
  if (!full || !full.ok) { toast('مش قادر أفتح الامتحان', true); return; }
  const exam = full.exam;
  const groups = (gres && gres.groups) || [];
  const codes = (cres && cres.codes) || [];
  const students = (stres && stres.students) || S.studentsCache || [];
  if (stres && stres.students) S.studentsCache = stres.students;
  window.__riwaqAccess = { examId: examId, exam: exam, groups: groups, codes: codes, students: students };
  const chosen = String(exam.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  const gboxes = groups.map(function (g) {
    return '<label class="opt"><input type="checkbox" id="eg-' + g.id + '" ' +
      (chosen.indexOf(g.id) > -1 ? 'checked' : '') + '> ' + esc(g.name) +
      ' <span class="hint">(' + g.students + ' طالب)</span></label>';
  }).join('');
  const opts = groups.map(function (g) { return '<option value="' + g.id + '">' + esc(g.name) + '</option>'; }).join('');
  const rows = codes.map(function (c) {
    return '<tr><td class="mono"><b>' + esc(c.code) + '</b></td><td>' + esc(c.userName) + '</td>' +
      '<td>' + (c.status === 'used'
        ? '<span class="chip green">اتستخدم</span>'
        : '<span class="chip brass">متاح</span>') + '</td>' +
      '<td>' + (c.status === 'used' ? (c.percent + '%') : '—') + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش أكواد لسه — اضغط "إصدار أكواد".</td></tr>';
  const firstGroup = groups.length ? String(groups[0].id) : '';
  window.__riwaqAccess.codes = codes;
  document.body.insertAdjacentHTML('beforeend',
    '<div class="modal-bg" id="access-modal"><div class="modal" style="max-width:720px">' +
      '<h3>التحكم — ' + esc(exam.title) + '</h3>' +
      '<div class="row-flex" style="margin:8px 0 12px;align-items:center">' +
        '<label class="row-flex" style="gap:8px;align-items:center;cursor:pointer">' +
          '<input type="checkbox" id="pub-toggle" ' + (exam.published ? 'checked' : '') +
          ' onchange="togglePublishFromModal(\'' + examId + '\', this.checked)">' +
          '<span>مفتوح للطلاب</span>' +
        '</label>' +
        '<span id="pub-chip">' + (exam.published ? '<span class="chip green">الامتحان مفتوح</span>' : '<span class="chip coral">الامتحان مخفي</span>') + '</span>' +
      '</div>' +
      '<div class="hint" style="margin-bottom:8px">اختار المجموعات اللي الامتحان يظهرلها. لو مفيش ولا مجموعة محددة، بيظهر للكل.</div>' +
      '<div class="choices-grid" id="eg-list">' + (gboxes || '<span class="hint">مفيش مجموعات.</span>') + '</div>' +
      '<div class="row-flex" style="margin:14px 0">' +
        '<button class="btn btn-primary btn-sm" onclick="saveExamGroups(\'' + examId + '\')">حفظ الظهور</button>' +
        '<span class="hint">التغيير بيأثر على الطلاب فوراً.</span>' +
      '</div>' +
      '<hr style="border:none;border-top:1px solid #E4E9E6;margin:16px 0">' +
      '<div class="row-flex" style="align-items:center">' +
        '<select class="input" id="issue-group" style="max-width:260px" onchange="filterCodesByGroup(this.value)">' + opts + '</select>' +
        '<button class="btn btn-primary btn-sm" onclick="issueCodes(\'' + examId + '\')">إصدار أكواد</button>' +
        '<button class="btn btn-ghost btn-sm" onclick="exportCodesXlsx()">تحميل Excel للمجموعة</button>' +
        '<span class="hint">كل طالب بياخد كود خاص بيه، مرة واحدة.</span>' +
      '</div>' +
      '<div class="row-flex" style="margin-top:12px;align-items:center"><b style="font-size:14px">أكواد المجموعة المختارة</b><span class="chip" id="codes-count"></span></div>' +
      '<div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>الطالب</th><th>الكود</th><th>الحالة</th><th>النتيجة</th></tr></thead>' +
      '<tbody id="codes-body">' + rows + '</tbody></table></div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" onclick="document.getElementById(\'access-modal\').remove()">إغلاق</button></div>' +
    '</div></div>');
  filterCodesByGroup(firstGroup);
}

async function saveExamGroups(examId) {
  const full = await api('exam', { id: examId });
  if (!full || !full.ok) { toast('مش قادر أقرا الامتحان', true); return; }
  const exam = full.exam;
  const chosen = [];
  document.querySelectorAll('#eg-list input[type=checkbox]').forEach(function (cb) {
    if (cb.checked) chosen.push(cb.id.replace('eg-', ''));
  });
  const res = await api('saveExam', {
    exam: {
      id: examId, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: exam.published, groups: chosen,
      questions: exam.questions.map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل الحفظ', true); return; }
  toast(chosen.length ? 'الامتحان بقى لمجموعات محددة' : 'الامتحان ظاهر لكل المجموعات');
  document.getElementById('access-modal').remove();
  renderDashboard();
}

async function issueCodes(examId) {
  const sel = document.getElementById('issue-group');
  const groupId = sel ? sel.value : '';
  const res = await api('issueCodes', { examId: examId, groupId: groupId });
  if (!res || !res.ok) { toast((res && res.error) || 'فشل إصدار الأكواد', true); return; }
  toast('اتعمل ' + res.issued + ' كود');
  document.getElementById('access-modal').remove();
  openExamAccess(examId);
}

/* ---------------------------------------------------------- exam editor */
let ED = null;

async function editExam(id) {
  if (id) {
    const res = await api('exam', { id: id });
    if (!res || !res.ok) { toast('مش قادر أفتح الامتحان', true); return; }
    ED = res.exam;
  } else {
    ED = { id: '', title: '', level: '', description: '', durationMin: 20, published: false,
      questions: [{ text: '', choices: ['', '', '', ''], correct: 1 }] };
  }
  drawEditor();
}

function drawEditor() {
  const qs = ED.questions.map(function (q, i) {
    const opts = q.choices.map(function (c, k) {
      return '<label class="opt"><input type="radio" name="c' + i + '" ' + (q.correct === k + 1 ? 'checked' : '') +
        ' onchange="setCorrect(' + i + ',' + (k + 1) + ')">' +
        '<input type="text" value="' + esc(c) + '" placeholder="اختيار ' + (k + 1) + '" oninput="setChoice(' + i + ',' + k + ',this.value)"></label>';
    }).join('');
    return '<div class="qblock">' +
      '<div class="qhead"><span class="chip">سؤال ' + (i + 1) + '</span>' +
        '<button class="btn btn-danger btn-sm" onclick="removeQ(' + i + ')">حذف</button></div>' +
      '<input class="input" style="margin-bottom:8px" value="' + esc(q.text) + '" placeholder="نص السؤال" oninput="setQText(' + i + ',this.value)">' +
      '<div class="choices-grid">' + opts + '</div>' +
      '<div class="hint" style="margin-top:6px">اختار دايرة الاختيار الصح.</div>' +
    '</div>';
  }).join('');
  document.body.insertAdjacentHTML('beforeend',
    '<div class="modal-bg" id="ed-modal"><div class="modal">' +
      '<h3>' + (ED.id ? 'تعديل الامتحان' : 'امتحان جديد') + '</h3>' +
      '<div class="form-grid">' +
        '<div class="full field"><label>عنوان الامتحان</label><input class="input" id="ed-title" value="' + esc(ED.title) + '"></div>' +
        '<div class="field"><label>المستوى</label><input class="input" id="ed-level" value="' + esc(ED.level) + '" placeholder="A1 / A2 / B1"></div>' +
        '<div class="field"><label>المدة (دقائق)</label><input class="input" id="ed-dur" type="number" min="1" value="' + (ED.durationMin || 20) + '"></div>' +
        '<div class="full field"><label>وصف قصير</label><input class="input" id="ed-desc" value="' + esc(ED.description) + '"></div>' +
        '<div class="full field"><label><input type="checkbox" id="ed-pub" ' + (ED.published ? 'checked' : '') + '> متاح للطلاب (مفتوح)</label></div>' +
      '</div>' +
      '<h4 class="sec-title">الأسئلة (' + ED.questions.length + ')</h4>' +
      '<div id="ed-qs">' + qs + '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-ghost" onclick="addQ()">+ سؤال</button>' +
        '<button class="btn btn-primary" onclick="saveExam()">حفظ</button>' +
        '<button class="btn btn-ghost" onclick="closeEditor()">إلغاء</button>' +
      '</div>' +
    '</div></div>');
}

function closeEditor() {
  const m = document.getElementById('ed-modal');
  if (m) m.remove();
  ED = null;
}

function setQText(i, v) { ED.questions[i].text = v; }
function setChoice(i, k, v) { ED.questions[i].choices[k] = v; }
function setCorrect(i, k) { ED.questions[i].correct = k; }
function addQ() { collectEditor(); ED.questions.push({ text: '', choices: ['', '', '', ''], correct: 1 }); redrawEditor(); }
function removeQ(i) { collectEditor(); ED.questions.splice(i, 1); if (!ED.questions.length) ED.questions.push({ text: '', choices: ['', '', '', ''], correct: 1 }); redrawEditor(); }

function collectEditor() {
  const t = document.getElementById('ed-title');
  if (!t) return;
  ED.title = t.value; ED.level = document.getElementById('ed-level').value;
  ED.durationMin = Number(document.getElementById('ed-dur').value) || 20;
  ED.description = document.getElementById('ed-desc').value;
  ED.published = document.getElementById('ed-pub').checked;
}

function redrawEditor() {
  collectEditor();
  closeEditorKeep();
  drawEditor();
}

function closeEditorKeep() {
  const m = document.getElementById('ed-modal');
  if (m) m.remove();
}

async function saveExam() {
  collectEditor();
  if (!ED.title.trim()) { toast('اكتب عنوان الامتحان', true); return; }
  for (let i = 0; i < ED.questions.length; i++) {
    const q = ED.questions[i];
    if (!q.text.trim()) { toast('السؤال ' + (i + 1) + ' فاضي', true); return; }
    if (q.choices.filter(function (c) { return String(c).trim(); }).length < 2) {
      toast('السؤال ' + (i + 1) + ' محتاج اختيارين على الأقل', true); return;
    }
  }
  const payload = {
    id: ED.id,
    title: ED.title, level: ED.level, description: ED.description,
    durationMin: ED.durationMin, published: ED.published,
    questions: ED.questions.map(function (q) {
      return { text: q.text, choices: q.choices.map(function (c) { return String(c); }), correct: q.correct, points: 1 };
    })
  };
  const res = await api('saveExam', { exam: payload });
  if (!res || !res.ok) { toast((res && res.error) || 'الحفظ فشل', true); return; }
  toast('الامتحان اتحفظ');
  closeEditor();
  renderDashboard();
}

/* ---------------------------------------------------------- results & students */
async function tabResults() {
  const body = document.getElementById('tab-body');
  const res = await api('results');
  const gres = await api('groups');
  const results = (res && res.results) || [];
  S.groupsCache = (gres && gres.groups) || S.groupsCache || [];
  const opts = '<option value="">كل الامتحانات</option>' + S.exams.map(function (e) {
    return '<option value="' + e.id + '">' + esc(e.title) + '</option>';
  }).join('');
  const gopts = '<option value="">كل المجموعات</option>' + S.groupsCache.map(function (g) {
    return '<option value="' + g.id + '">' + esc(g.name) + '</option>';
  }).join('');
  const rows = results.map(function (r) {
    let ev = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) ev = '<span class="chip coral">' + a.length + ' تنبيه</span>'; } catch (e) {}
    return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.score + ' / ' + r.total + '</td>' +
      '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td><td>' + ev + '</td></tr>';
  }).join('') || '<tr><td colspan="7" class="hint">مفيش نتايج لسه.</td></tr>';
  body.innerHTML =
    '<div class="row-flex" style="margin-bottom:14px">' +
      '<select class="input" id="res-exam" style="max-width:260px" onchange="filterResults()">' + opts + '</select>' +
      '<select class="input" id="res-group" style="max-width:220px" onchange="filterResults()">' + gopts + '</select>' +
      '<button class="btn btn-primary btn-sm" onclick="downloadAllResultsPDF()">تحميل كل النتائج PDF</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="exportResultsXlsx()">تحميل Excel</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="exportCsv()">تنزيل CSV</button>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>المجموعة</th><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th><th>تنبيهات</th></tr></thead>' +
    '<tbody id="res-body">' + rows + '</tbody></table></div>';
  S.resultsCache = results;
}

function filterResults(examId) {
  const eSel = document.getElementById('res-exam');
  const gSel = document.getElementById('res-group');
  const eId = examId !== undefined ? examId : (eSel ? eSel.value : '');
  const gId = gSel ? gSel.value : '';
  const rows = (S.resultsCache || []).filter(function (r) {
    return (!eId || r.examId === eId) && (!gId || String(r.groupId) === String(gId));
  })
    .map(function (r) {
      let ev = '';
      try { const a = JSON.parse(r.events || '[]'); if (a.length) ev = '<span class="chip coral">' + a.length + ' تنبيه</span>'; } catch (e) {}
      return '<tr><td>' + esc(r.userName) + '</td><td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
        '<td class="score ' + scoreClass(r.percent) + '">' + r.score + ' / ' + r.total + '</td>' +
        '<td class="score ' + scoreClass(r.percent) + '">' + r.percent + '%</td>' +
        '<td>' + fmtDate(r.submittedAt) + '</td><td>' + ev + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="hint">مفيش نتايج.</td></tr>';
  document.getElementById('res-body').innerHTML = rows;
}

function exportCsv() {
  const rows = [['الطالب', 'الامتحان', 'الدرجة', 'النسبة', 'التاريخ']];
  (S.resultsCache || []).forEach(function (r) {
    rows.push([r.userName, r.examTitle, r.score + '/' + r.total, r.percent + '%', fmtDate(r.submittedAt)]);
  });
  const csv = '\ufeff' + rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\n');
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  a.download = 'riwaq-results.csv';
  a.click();
}

function groupCard(g, students) {
  const kids = students.filter(function (s) { return String(s.groupId) === String(g.id); });
  const rows = kids.map(function (s) {
    return '<tr id="st-' + esc(s.id) + '"><td>' + esc(s.name) + '</td>' +
      '<td class="mono">' + esc(s.username) + '</td>' +
      '<td class="mono">' + esc(s.password || '') + '</td>' +
      '<td><button class="btn btn-danger btn-sm" onclick="delStudent(\'' + s.id + '\',\'' + esc(s.name).replace(/'/g, '') + '\')">حذف</button></td></tr>';
  }).join('') || '<tr><td colspan="4" class="hint">مفيش طلاب في المجموعة دي لسه.</td></tr>';
  return '<div class="card" style="padding:18px;margin-bottom:16px" id="grp-card-' + esc(g.id) + '">' +
    '<div class="row-flex" style="justify-content:space-between">' +
      '<h3 style="font-size:18px">' + esc(g.name) + ' <span class="chip" id="cnt-' + esc(g.id) + '">' + kids.length + ' طالب</span></h3>' +
      '<button class="btn btn-danger btn-sm" onclick="delGroup(\'' + g.id + '\',\'' + esc(g.name).replace(/'/g, '') + '\')">حذف المجموعة</button>' +
    '</div>' +
    '<div class="row-flex" style="margin:12px 0">' +
      '<input class="input" id="add-name-' + g.id + '" placeholder="اسم الطالب الجديد" style="max-width:300px">' +
      '<button class="btn btn-primary btn-sm" onclick="addStudentToGroup(\'' + g.id + '\')">إضافة طالب</button>' +
      '<span class="hint">اسم المستخدم وكلمة السر بيتولّدوا تلقائي.</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>كلمة السر</th><th></th></tr></thead>' +
    '<tbody id="kids-' + esc(g.id) + '">' + rows + '</tbody></table></div>' +
    groupExamsBlock(g) +
  '</div>';
}

function renderGroups(body, groups, students) {
  const newCard = '<div class="card" style="padding:18px;margin-bottom:18px">' +
      '<h3 style="font-size:17px;margin-bottom:10px">مجموعة جديدة</h3>' +
      '<div class="row-flex">' +
        '<input class="input" id="grp-name" placeholder="اسم المجموعة (مثال: مجموعة السبت A1)" style="max-width:320px">' +
        '<button class="btn btn-primary btn-sm" onclick="addGroup()">إنشاء مجموعة</button>' +
      '</div>' +
    '</div>';

  if (!groups.length) {
    body.innerHTML = newCard + '<div class="empty">مفيش مجموعات — اعمل مجموعة جديدة من فوق.</div>';
    return;
  }
  const exists = groups.some(function (g) { return String(g.id) === String(S.activeGroup); });
  if (!exists && S.activeGroup !== '__all') S.activeGroup = String(groups[0].id);

  const opts = groups.map(function (g) {
    const n = students.filter(function (s) { return String(s.groupId) === String(g.id); }).length;
    return '<option value="' + esc(g.id) + '"' + (String(g.id) === String(S.activeGroup) ? ' selected' : '') + '>' +
      esc(g.name) + ' (' + n + ')</option>';
  }).join('') + '<option value="__all"' + (S.activeGroup === '__all' ? ' selected' : '') + '>كل المجموعات</option>';

  const picker = '<div class="card" style="padding:16px 18px;margin-bottom:16px">' +
      '<div class="row-flex" style="align-items:center">' +
        '<label style="font-weight:600">المجموعة:</label>' +
        '<select class="input" id="grp-picker" style="max-width:340px" onchange="pickGroup(this.value)">' + opts + '</select>' +
      '</div></div>';

  const shown = S.activeGroup === '__all' ? groups : groups.filter(function (g) { return String(g.id) === String(S.activeGroup); });
  body.innerHTML = newCard + picker + shown.map(function (g) { return groupCard(g, students); }).join('');
}

function examGroupIds(e) {
  return String(e.groups || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

function groupExamsBlock(g) {
  if (!S.exams || !S.exams.length) return '';
  const rows = S.exams.map(function (e) {
    const ids = examGroupIds(e);
    const all = ids.length === 0;
    const on = all || ids.indexOf(String(g.id)) > -1;
    return '<label class="row-flex" style="gap:8px;padding:5px 0;align-items:center">' +
      '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="toggleExamForGroup(\'' + e.id + '\',\'' + g.id + '\',this.checked)">' +
      '<span>' + esc(e.title) + '</span>' +
      (all ? ' <span class="chip green">لكل الطلاب</span>' : '') +
      '</label>';
  }).join('');
  return '<div style="border-top:1px solid #e6e2d8;margin-top:14px;padding-top:12px">' +
    '<div style="font-weight:600;margin-bottom:6px">الامتحانات الظاهرة للمجموعة دي</div>' +
    '<div class="hint" style="margin-bottom:6px">نفس بيانات لوحة «التحكم» بتاعة كل امتحان — أي تغيير هنا بيظهر هناك والعكس.</div>' +
    rows + '</div>';
}

async function toggleExamForGroup(examId, groupId, on) {
  const list = S.exams || [];
  const idx = list.map(function (e) { return String(e.id); }).indexOf(String(examId));
  if (idx < 0) return;
  const before = String(list[idx].groups || '');
  const allIds = (S.groupsCache || []).map(function (g) { return String(g.id); }).filter(function (x) { return x !== '__none'; });
  let ids = examGroupIds(list[idx]);
  if (on) {
    ids = ids.filter(function (x) { return x !== '__none'; });
    if (ids.indexOf(String(groupId)) < 0) ids.push(String(groupId));
    if (allIds.length && allIds.every(function (x) { return ids.indexOf(x) > -1; })) ids = [];
  } else {
    if (!ids.length) ids = allIds.slice();
    ids = ids.filter(function (x) { return x !== String(groupId); });
    if (!ids.length) ids = ['__none'];
  }
  list[idx].groups = ids.join(',');
  const body = document.getElementById('tab-body');
  if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
  clearApiCache();
  const full = await api('exam', { id: examId });
  if (!full || !full.ok) {
    list[idx].groups = before;
    if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
    toast('مش قادر أقرا الامتحان', true);
    return;
  }
  const exam = full.exam;
  const res = await api('saveExam', {
    exam: {
      id: examId, title: exam.title, level: exam.level, description: exam.description,
      durationMin: exam.durationMin, published: exam.published, groups: ids,
      questions: (exam.questions || []).map(function (q) {
        return { text: q.text, choices: q.choices, correct: q.correct, points: q.points };
      })
    }
  });
  if (!res || !res.ok) {
    list[idx].groups = before;
    if (body) renderGroups(body, S.groupsCache || [], S.studentsCache || []);
    toast((res && res.error) || 'فشل حفظ الظهور', true);
    return;
  }
  toast('اتحفظ — الظهور اتظبط للمجموعة');
}

function pickGroup(id) {
  S.activeGroup = id;
  const body = document.getElementById('tab-body');
  if (body && S.groupsCache && S.studentsCache) renderGroups(body, S.groupsCache, S.studentsCache);
}

function addGroup() {
  const el = document.getElementById('grp-name');
  const name = el ? el.value.trim() : '';
  if (!name) { toast('اكتب اسم المجموعة', true); return; }
  const tmpId = 'g-tmp-' + Date.now();
  if (!S.groupsCache) S.groupsCache = [];
  S.groupsCache.push({ id: tmpId, name: name });
  S.activeGroup = tmpId;
  const body = document.getElementById('tab-body');
  if (body) renderGroups(body, S.groupsCache, S.studentsCache || []);
  if (el) el.value = '';
  clearApiCache();
  api('saveGroup', { name: name }).then(function (res) {
    if (!res || !res.ok) {
      S.groupsCache = (S.groupsCache || []).filter(function (g) { return g.id !== tmpId; });
      if (S.activeGroup === tmpId) S.activeGroup = (S.groupsCache[0] || {}).id || '';
      const b2 = document.getElementById('tab-body');
      if (b2) renderGroups(b2, S.groupsCache, S.studentsCache || []);
      toast((res && res.error) || 'فشل إنشاء المجموعة', true);
      return;
    }
    const realId = res.id || (res.group && res.group.id);
    S.groupsCache = (S.groupsCache || []).map(function (g) {
      return g.id === tmpId ? { id: realId, name: name } : g;
    });
    if (S.activeGroup === tmpId) S.activeGroup = String(realId);
    const b3 = document.getElementById('tab-body');
    if (b3) renderGroups(b3, S.groupsCache, S.studentsCache || []);
    toast('اتعملت المجموعة');
  }).catch(function () {
    S.groupsCache = (S.groupsCache || []).filter(function (g) { return g.id !== tmpId; });
    const b4 = document.getElementById('tab-body');
    if (b4) renderGroups(b4, S.groupsCache, S.studentsCache || []);
    toast('فشل إنشاء المجموعة', true);
  });
}

function delGroup(id, name) {
  const others = (S.groupsCache || []).filter(function (g) { return String(g.id) !== String(id); });
  const kids = (S.studentsCache || []).filter(function (s) { return String(s.groupId) === String(id); });
  const moveOpts = others.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>'; }).join('');
  const html = '<div class="modal-bg" id="delgrp-modal"><div class="modal" style="max-width:560px">' +
    '<h3>حذف مجموعة «' + esc(name) + '»</h3>' +
    '<p class="hint">فيها ' + kids.length + ' طالب. اختار هيحصل إيه فيهم — مش هنمسح نتائج حد من غير ما تقرر.</p>' +
    (others.length
      ? '<div class="field"><label>انقل الطلاب لمجموعة</label>' +
        '<select class="input" id="delgrp-move">' + moveOpts + '</select></div>' +
        '<div class="modal-actions" style="justify-content:flex-start">' +
        '<button class="btn btn-primary" onclick="confirmDelGroup(\'' + id + '\',\'move\')">انقل الطلاب واحذف المجموعة</button>' +
        '</div>'
      : '<p class="hint">مفيش مجموعة تانية تنقلها.</p>') +
    '<hr style="border:none;border-top:1px solid #e6e2d8;margin:14px 0">' +
    '<p class="hint">أو امسح المجموعة ومعاها حسابات طلابها. درجاتهم المحفوظة في صفحة النتائج هتفضل زي ما هي، بس حسابات الدخول بتاعتهم هتتشال.</p>' +
    '<div class="modal-actions" style="justify-content:flex-start">' +
      '<button class="btn btn-danger" onclick="confirmDelGroup(\'' + id + '\',\'delete\')">احذف المجموعة وطلابها</button>' +
      '<button class="btn btn-ghost" onclick="document.getElementById(\'delgrp-modal\').remove()">إلغاء</button>' +
    '</div></div></div>';
  document.body.insertAdjacentHTML('beforeend', html);
}

async function confirmDelGroup(id, mode) {
  const sel = document.getElementById('delgrp-move');
  const moveTo = sel ? sel.value : '';
  const m = document.getElementById('delgrp-modal');
  if (m) m.remove();
  const body = document.getElementById('tab-body');
  const gcache = (S.groupsCache || []).filter(function (g) { return String(g.id) !== String(id); });
  const scache = mode === 'delete'
    ? (S.studentsCache || []).filter(function (s) { return String(s.groupId) !== String(id); })
    : (S.studentsCache || []).map(function (s) { return String(s.groupId) === String(id) ? Object.assign({}, s, { groupId: moveTo }) : s; });
  const prevGroups = S.groupsCache, prevStudents = S.studentsCache, prevActive = S.activeGroup;
  S.groupsCache = gcache; S.studentsCache = scache;
  if (String(S.activeGroup) === String(id)) S.activeGroup = gcache.length ? String(gcache[0].id) : '';
  if (body) renderGroups(body, gcache, scache);
  clearApiCache();
  const res = await api('deleteGroup', { id: id, mode: mode, moveTo: moveTo });
  if (!res || !res.ok) {
    S.groupsCache = prevGroups; S.studentsCache = prevStudents; S.activeGroup = prevActive;
    if (body) renderGroups(body, prevGroups, prevStudents);
    toast((res && res.error) || 'فشل حذف المجموعة', true);
    return;
  }
  toast(mode === 'delete' ? 'اتحذفت المجموعة وطلابها' : 'اتحذفت المجموعة والطلاب اتنقلوا');
}

async function tabGroups() {
  const body = document.getElementById('tab-body');
  const haveCache = S.groupsCache && S.studentsCache && S.exams && S.exams.length;
  if (haveCache) renderGroups(body, S.groupsCache, S.studentsCache);
  else body.innerHTML = '<div class="card" style="padding:18px"><span class="hint">بيتحمّل…</span></div>';
  const [gres, sres, eres] = await Promise.all([api('groups'), api('students'), S.exams && S.exams.length ? Promise.resolve(null) : api('exams')]);
  const groups = (gres && gres.groups) || [];
  const students = (sres && sres.students) || [];
  if (eres && eres.exams) S.exams = eres.exams;
  S.groupsCache = groups; S.studentsCache = students;
  renderGroups(body, groups, students);
}

async function addStudentToGroup(groupId) {
  const el = document.getElementById('add-name-' + groupId);
  const name = el.value.trim();
  if (!name) { toast('اكتب اسم الطالب', true); return; }
  el.value = '';
  const tbody = document.getElementById('kids-' + groupId);
  const tmpId = 'tmp-' + Date.now();
  if (tbody) {
    const emptyRow = tbody.querySelector('td[colspan]');
    if (emptyRow) emptyRow.parentElement.remove();
    tbody.insertAdjacentHTML('beforeend',
      '<tr id="st-' + tmpId + '" style="opacity:.6"><td>' + esc(name) + '</td>' +
      '<td class="mono">…</td><td class="mono">…</td>' +
      '<td><span class="chip">بيتسجل…</span></td></tr>');
    const cnt = document.getElementById('cnt-' + groupId);
    if (cnt) cnt.textContent = ((parseInt(cnt.textContent, 10) || 0) + 1) + ' طالب';
  }
  const res = await api('addUser', { name: name, groupId: groupId, role: 'student' });
  const row = document.getElementById('st-' + tmpId);
  if (!res || !res.ok) {
    if (row) row.remove();
    const cnt = document.getElementById('cnt-' + groupId);
    if (cnt) cnt.textContent = Math.max(0, (parseInt(cnt.textContent, 10) || 1) - 1) + ' طالب';
    toast((res && res.error) || 'فشلت الإضافة', true);
    return;
  }
  const u = res.user;
  if (row) {
    row.id = 'st-' + u.id;
    row.style.opacity = '1';
    row.innerHTML = '<td>' + esc(u.name) + '</td><td class="mono">' + esc(u.username) + '</td>' +
      '<td class="mono">' + esc(u.password || '') + '</td>' +
      '<td><button class="btn btn-danger btn-sm" onclick="delStudent(\'' + u.id + '\',\'' + esc(u.name).replace(/'/g, '') + '\')">حذف</button></td>';
  }
  if (S.studentsCache) S.studentsCache.push({ id: u.id, name: u.name, username: u.username, password: u.password, groupId: u.groupId });
  showCreds(u);
}

function showCreds(u) {
  const html = '<div class="modal-bg" id="creds-modal"><div class="modal" style="max-width:520px">' +
    '<h3>بيانات دخول ' + esc(u.name) + '</h3>' +
    '<p class="hint">دي البيانات اللي الطالب هيدخل بيها — انسخها وابعتها له.</p>' +
    '<div class="field"><label>اسم المستخدم</label>' +
      '<div class="row-flex"><input class="input mono" id="cr-user" value="' + esc(u.username) + '" readonly>' +
      '<button class="btn btn-ghost btn-sm" onclick="copyVal(\'cr-user\',this)">نسخ</button></div></div>' +
    '<div class="field"><label>كلمة السر</label>' +
      '<div class="row-flex"><input class="input mono" id="cr-pass" value="' + esc(u.password) + '" readonly>' +
      '<button class="btn btn-ghost btn-sm" onclick="copyVal(\'cr-pass\',this)">نسخ</button></div></div>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-primary" onclick="document.getElementById(\'creds-modal\').remove()">تمام</button>' +
      '<button class="btn btn-ghost" onclick="copyVal(\'cr-user\',this);copyVal(\'cr-pass\',this)">نسخ الاتنين</button>' +
    '</div>' +
  '</div></div>';
  document.body.insertAdjacentHTML('beforeend', html);
}

function copyVal(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.removeAttribute('readonly');
  el.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch (e) {}
  el.setAttribute('readonly', 'readonly');
  if (!done && navigator.clipboard) { navigator.clipboard.writeText(el.value); done = true; }
  if (btn) { const t = btn.textContent; btn.textContent = 'اتنسخ ✓'; setTimeout(function () { btn.textContent = t; }, 1500); }
}

async function delStudent(id, name) {
  if (!confirm('تحذف الطالب "' + name + '"؟')) return;
  const row = document.getElementById('st-' + id);
  const parent = row ? row.parentElement : null;
  const nextSib = row ? row.nextElementSibling : null;
  if (row) row.remove();
  if (S.studentsCache) S.studentsCache = S.studentsCache.filter(function (s) { return String(s.id) !== String(id); });
  const res = await api('deleteUser', { id: id });
  if (!res || !res.ok) {
    if (parent) {
      const tr = document.createElement('tr');
      tr.id = 'st-' + id;
      tr.innerHTML = '<td>' + esc(name) + '</td><td colspan="3" class="hint">فشل الحذف — الطالب موجود</td>';
      if (nextSib) parent.insertBefore(tr, nextSib); else parent.appendChild(tr);
    }
    toast('فشل الحذف', true);
    return;
  }
  toast('اتحذف');
}

/* ---------------------------------------------------------- boot */
async function boot() {
  const res = await api('init');
  if (res && res.academy) S.academy = Object.assign(S.academy, res.academy);
  if (S.user) {
    const me = await api('me');
    if (!me || !me.ok) { S.token = ''; S.user = null; localStorage.removeItem('riwaq_token'); localStorage.removeItem('riwaq_user'); }
    else S.user = me.user;
  }
  topbar();
  render();
}

boot();

/* ---------------------------------------------------- نتيجة PDF (من المتصفح) */
function downloadResultPDF() {
  const r = LAST_RESULT;
  if (!r) { toast('مفيش نتيجة محفوظة', true); return; }
  const rows = (r.review || []).map(function (q) {
    const given = q.given ? q.choices[q.given - 1] : '— مش متجاوب —';
    return '<tr><td class="n">' + q.idx + '</td>' +
      '<td class="q">' + esc(q.text) + '</td>' +
      '<td class="' + (q.right ? 'ok' : 'no') + '">' + esc(given) + '</td>' +
      '<td class="ok">' + esc(q.choices[q.correct - 1]) + '</td></tr>';
  }).join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<title>نتيجة — ' + esc(r.examTitle) + '</title><style>' +
    '@page{size:A4;margin:16mm}' +
    'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#12211D;margin:0}' +
    '.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #12211D;padding-bottom:10px}' +
    '.brand{font-size:20px;font-weight:800}.brand span{color:#C99A3E}' +
    '.meta{font-size:12px;color:#5A6B64;line-height:1.7;text-align:left}' +
    '.hero{margin:18px 0;padding:16px 18px;border-radius:12px;background:#F3F6F4;border:1px solid #DDE6E1}' +
    '.hero .big{font-size:40px;font-weight:800;color:#12211D;line-height:1}' +
    '.hero .sub{font-size:14px;color:#40544C;margin-top:6px}' +
    '.grade{display:inline-block;margin-top:8px;padding:4px 12px;border-radius:999px;background:#12211D;color:#fff;font-size:13px;font-weight:700}' +
    'table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}' +
    'th{background:#12211D;color:#fff;padding:8px;text-align:right;font-weight:700}' +
    'td{border-bottom:1px solid #E4E9E6;padding:7px 8px;vertical-align:top}' +
    'td.n{width:28px;color:#5A6B64}.q{width:auto}.ok{color:#1E7A46;font-weight:700}.no{color:#B3261E;font-weight:700}' +
    '.ft{margin-top:18px;font-size:11px;color:#7A8B84;border-top:1px solid #E4E9E6;padding-top:8px}' +
    '</style></head><body>' +
    '<div class="hd"><div class="brand">أكاديمية <span>رواق</span></div>' +
    '<div class="meta">' + esc(r.examTitle) + '<br>تاريخ التسليم: ' + fmtDate(r.submittedAt) + '</div></div>' +
    '<div class="hero"><div class="big">' + r.percent + '%</div>' +
    '<div class="sub">' + r.score + ' من ' + r.total + '</div>' +
    '<div class="grade">' + esc(r.grade) + '</div></div>' +
    '<table><thead><tr><th>#</th><th>السؤال</th><th>إجابتك</th><th>الإجابة الصحيحة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="ft">أكاديمية رواق — نسخة النتيجة. لو المتصفح سأل عن الطباعة اختار «حفظ كـ PDF».</div>' +
    '</body></html>';
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة', true); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(function () { try { w.print(); } catch (e) {} }, 500);
}

/* -------------------------------------------------- تصدير أكواد المجموعة Excel */
function _crc32(u8) {
  let c, crc = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) {
    c = (crc ^ u8[i]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function _zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  files.forEach(function (f) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = _crc32(data);
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    chunks.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true); cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  });
  let cdSize = 0;
  central.forEach(function (c) { cdSize += c.length; });
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true); ev.setUint16(10, central.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const all = chunks.concat(central, [end]);
  let total = 0;
  all.forEach(function (c) { total += c.length; });
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach(function (c) { out.set(c, pos); pos += c.length; });
  return out;
}

function _xesc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildXlsx(sheetName, header, rows) {
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const cols = 'ABCDEFGH';
  function cell(ref, val, style) {
    return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + _xesc(val) + '</t></is></c>';
  }
  let sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="' + NS + '" xmlns:r="' + R + '">' +
    '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="18"/>' +
    '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/>' +
    '<col min="3" max="3" width="14" customWidth="1"/><col min="4" max="4" width="14" customWidth="1"/></cols>' +
    '<sheetData>';
  sheet += '<row r="1" ht="26" customHeight="1">' + header.map(function (h, i) {
    return cell(cols[i] + '1', h, 1);
  }).join('') + '</row>';
  rows.forEach(function (row, ri) {
    const rn = ri + 2;
    sheet += '<row r="' + rn + '">' + row.map(function (c, ci) {
      return cell(cols[ci] + rn, c.v, c.s == null ? 0 : c.s);
    }).join('') + '</row>';
  });
  sheet += '</sheetData></worksheet>';

  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="' + NS + '">' +
    '<fonts count="4">' +
    '<font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1E7A46"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFB3261E"/><name val="Calibri"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF12211D"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE3F4E9"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFCE4E2"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFBF3DF"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD9E2DD"/></left><right style="thin"><color rgb="FFD9E2DD"/></right>' +
    '<top style="thin"><color rgb="FFD9E2DD"/></top><bottom style="thin"><color rgb="FFD9E2DD"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="' + NS + '" xmlns:r="' + R + '"><sheets>' +
      '<sheet name="' + _xesc(sheetName).substring(0, 30) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>' },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet }
  ];
  return _zipStore(files);
}

function exportCodesXlsx() {
  const acc = window.__riwaqAccess;
  if (!acc) { toast('افتح لوحة الأكواد الأول', true); return; }
  const sel = document.getElementById('issue-group');
  const gid = sel ? sel.value : '';
  const g = (acc.groups || []).filter(function (x) { return String(x.id) === String(gid); })[0];
  const gname = g ? g.name : 'كل المجموعات';
  const list = (acc.codes || []).filter(function (c) {
    return !gid || String(c.groupId) === String(gid);
  });
  if (!list.length) { toast('مفيش أكواد للمجموعة دي لسه', true); return; }
  const header = ['الطالب', 'اسم المستخدم', 'الكود', 'الحالة'];
  const rows = list.map(function (c) {
    const used = c.status === 'used';
    return [
      { v: c.userName || '', s: 0 },
      { v: c.userName || '', s: 0 },
      { v: c.code, s: 4 },
      { v: used ? 'اتستخدم' : 'متاح', s: used ? 3 : 2 }
    ];
  });
  const data = buildXlsx('أكواد ' + gname, header, rows);
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'أكواد-' + String(gname).replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('اتحمّل ملف الأكواد');
}

/* -------------------------------------------- إغلاق كل النوافذ (X / Esc / بره) */
function wireModalClose(bg) {
  const box = bg.querySelector('.modal');
  if (!box || box.querySelector('.modal-x')) return;
  const b = document.createElement('button');
  b.className = 'modal-x';
  b.type = 'button';
  b.setAttribute('aria-label', 'إغلاق');
  b.innerHTML = '&times;';
  b.onclick = function () { bg.remove(); };
  box.appendChild(b);
}
function wireAllModals() {
  document.querySelectorAll('.modal-bg').forEach(wireModalClose);
}
document.addEventListener('click', function (e) {
  const t = e.target;
  if (t && t.classList && t.classList.contains('modal-bg')) t.remove();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' || e.keyCode === 27) {
    document.querySelectorAll('.modal-bg').forEach(function (m) { m.remove(); });
  }
});
try {
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        if (n.classList && n.classList.contains('modal-bg')) wireModalClose(n);
        else if (n.querySelector) n.querySelectorAll('.modal-bg').forEach(wireModalClose);
      });
    });
  }).observe(document.body, { childList: true });
} catch (e) {}

/* ------------------------------- كل النتائج: PDF واحد + Excel ملون */
function _currentExamFilter() {
  const sel = document.querySelector('#tab-body select');
  return sel ? sel.value : '';
}
function _resultsList() {
  const eSel = document.getElementById('res-exam');
  const gSel = document.getElementById('res-group');
  const examId = eSel ? eSel.value : '';
  const groupId = gSel ? gSel.value : '';
  return (S.resultsCache || []).filter(function (r) {
    return (!examId || r.examId === examId) && (!groupId || String(r.groupId) === String(groupId));
  });
}
function downloadAllResultsPDF() {
  const list = _resultsList();
  if (!list.length) { toast('مفيش نتايج للتحميل', true); return; }
  const examName = list[0].examTitle || 'كل الامتحانات';
  const sum = list.reduce(function (a, r) { return a + Number(r.percent || 0); }, 0);
  const avg = Math.round(sum / list.length);
  const rows = list.map(function (r, i) {
    let alerts = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) alerts = a.length + ' تنبيه'; } catch (e) {}
    const cls = r.percent >= 80 ? 'ok' : (r.percent >= 50 ? 'mid' : 'no');
    return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(r.userName) + '</td>' +
      '<td>' + esc(r.groupName || '—') + '</td><td>' + esc(r.examTitle) + '</td>' +
      '<td class="' + cls + '">' + r.score + ' / ' + r.total + '</td>' +
      '<td class="' + cls + '">' + r.percent + '%</td>' +
      '<td>' + fmtDate(r.submittedAt) + '</td>' +
      '<td class="no">' + alerts + '</td></tr>';
  }).join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<title>النتائج — ' + esc(examName) + '</title><style>' +
    '@page{size:A4 landscape;margin:12mm}' +
    'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#12211D;margin:0}' +
    '.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #12211D;padding-bottom:8px}' +
    '.brand{font-size:19px;font-weight:800}.brand span{color:#C99A3E}' +
    '.meta{font-size:11px;color:#5A6B64;text-align:left;line-height:1.7}' +
    '.sum{margin:12px 0;font-size:12px;color:#40544C}' +
    '.sum b{font-size:15px;color:#12211D}' +
    'table{width:100%;border-collapse:collapse;font-size:11px}' +
    'th{background:#12211D;color:#fff;padding:7px;text-align:right;font-weight:700}' +
    'td{border-bottom:1px solid #E4E9E6;padding:6px 7px}' +
    'td.n{width:24px;color:#5A6B64}.ok{color:#1E7A46;font-weight:700}.mid{color:#9A6B10;font-weight:700}.no{color:#B3261E;font-weight:700}' +
    '.ft{margin-top:12px;font-size:10px;color:#7A8B84;border-top:1px solid #E4E9E6;padding-top:6px}' +
    '</style></head><body>' +
    '<div class="hd"><div class="brand">أكاديمية <span>رواق</span></div>' +
    '<div class="meta">كشف نتائج — ' + esc(examName) + '<br>' + fmtDate(new Date().toISOString()) + '</div></div>' +
    '<div class="sum">عدد النتائج: <b>' + list.length + '</b> &nbsp;·&nbsp; المتوسط: <b>' + avg + '%</b></div>' +
    '<table><thead><tr><th>#</th><th>الطالب</th><th>المجموعة</th><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th><th>تنبيهات</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    '<div class="ft">أكاديمية رواق — عند الطباعة اختار «حفظ كـ PDF».</div></body></html>';
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة', true); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(function () { try { w.print(); } catch (e) {} }, 500);
}

function exportResultsXlsx() {
  const list = _resultsList();
  if (!list.length) { toast('مفيش نتايج للتحميل', true); return; }
  const examName = list[0].examTitle || 'كل الامتحانات';
  const header = ['الطالب', 'المجموعة', 'الامتحان', 'الدرجة', 'النسبة', 'التاريخ', 'تنبيهات'];
  const rows = list.map(function (r) {
    let alerts = '';
    try { const a = JSON.parse(r.events || '[]'); if (a.length) alerts = a.length; } catch (e) {}
    const p = Number(r.percent || 0);
    const st = p >= 80 ? 2 : (p >= 50 ? 4 : 3);
    return [
      { v: r.userName, s: 0 },
      { v: r.groupName || '', s: 0 },
      { v: r.examTitle, s: 0 },
      { v: r.score + ' / ' + r.total, s: st },
      { v: r.percent + '%', s: st },
      { v: fmtDate(r.submittedAt), s: 0 },
      { v: alerts, s: 0 }
    ];
  });
  const data = buildXlsx('نتائج ' + examName, header, rows);
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'نتائج-' + String(examName).replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('اتحمّل ملف النتائج');
         }

function togglePublishFromModal(examId, next) {
  const chip = document.getElementById('pub-chip');
  if (chip) chip.innerHTML = next ? '<span class="chip green">الامتحان مفتوح</span>' : '<span class="chip coral">الامتحان مخفي</span>';
  const m = document.getElementById('access-modal');
  if (m) m.remove();
  togglePublish(examId, next);
}
