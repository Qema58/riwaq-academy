/**
 * أكاديمية رواق — Riwaq Academy
 * Backend: Google Apps Script Web App + Google Sheets as database.
 *
 * How it works:
 *  - The front end (GitHub Pages) sends JSON to this Web App.
 *  - This script reads/writes a Google Spreadsheet (created automatically on first run).
 *  - Grading happens here, on the server, not in the browser.
 */

var SECRET = 'riwaq-academy-2026-secret-key';
var DB_NAME = 'Riwaq Academy DB';

var SCHEMA = {
  Users:       ['id', 'username', 'password', 'name', 'role', 'level', 'createdAt'],
  Exams:       ['id', 'title', 'level', 'description', 'durationMin', 'published', 'createdAt'],
  Questions:   ['examId', 'idx', 'text', 'c1', 'c2', 'c3', 'c4', 'correct', 'points'],
  Submissions: ['id', 'examId', 'examTitle', 'userId', 'userName', 'score', 'total', 'percent',
                'startedAt', 'submittedAt', 'events', 'answers'],
  Settings:    ['key', 'value']
};

/* ---------------------------------------------------------------- entry points */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var res = route(p.payload || null);
  if (p.callback) {
    return ContentService
      .createTextOutput(p.callback + '(' + JSON.stringify(res) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var raw = (e && e.postData && e.postData.contents) || null;
  var res = route(raw);
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function route(raw) {
  var req;
  try { req = raw ? JSON.parse(raw) : {}; }
  catch (err) { return { ok: false, error: 'طلب غير صالح' }; }
  try {
    return dispatch(req.action, req.payload || {}, req.token || '');
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

/* ------------------------------------------------------------------- dispatch */

function dispatch(action, p, token) {
  switch (action) {
    case 'init':        return apiInit();
    case 'login':       return apiLogin(p);
    case 'me':          return apiMe(token);
    case 'exams':       return apiExams(token);
    case 'exam':        return apiExam(p, token);
    case 'submit':      return apiSubmit(p, token);
    case 'myResults':   return apiMyResults(token);
    case 'saveExam':    return requireTeacher(token, function () { return apiSaveExam(p); });
    case 'deleteExam':  return requireTeacher(token, function () { return apiDeleteExam(p); });
    case 'results':     return requireTeacher(token, function () { return apiResults(p); });
    case 'students':    return requireTeacher(token, function () { return apiStudents(); });
    case 'addUser':     return requireTeacher(token, function () { return apiAddUser(p); });
    case 'deleteUser':  return requireTeacher(token, function () { return apiDeleteUser(p); });
    case 'stats':       return requireTeacher(token, function () { return apiStats(); });
    default:            return { ok: false, error: 'أكشن غير معروف: ' + action };
  }
}

/* ---------------------------------------------------------------------- auth */

function tokenFor(user) {
  var sig = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, user.id + '|' + user.username + '|' + SECRET)
  ).replace(/[^A-Za-z0-9]/g, '').substring(0, 24);
  return user.id + '.' + sig;
}

function userFromToken(token) {
  if (!token || token.indexOf('.') < 0) return null;
  var id = token.split('.')[0];
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) === String(id) && tokenFor(users[i]) === token) return users[i];
  }
  return null;
}

function requireTeacher(token, fn) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت، سجّل الدخول تاني' };
  if (u.role !== 'teacher' && u.role !== 'admin') return { ok: false, error: 'الصفحة دي للمعلمين بس' };
  return fn();
}

/* ----------------------------------------------------------------- API parts */

function apiInit() {
  var users = readRows('Users');
  if (users.length === 0) seed();
  var s = settings();
  return { ok: true, academy: s, seeded: users.length === 0 };
}

function apiLogin(p) {
  var username = String(p.username || '').trim().toLowerCase();
  var password = String(p.password || '');
  if (!username || !password) return { ok: false, error: 'اكتب اسم المستخدم وكلمة السر' };
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (String(u.username).toLowerCase() === username && String(u.password) === password) {
      return {
        ok: true,
        token: tokenFor(u),
        user: { id: u.id, username: u.username, name: u.name, role: u.role, level: u.level }
      };
    }
  }
  return { ok: false, error: 'اسم المستخدم أو كلمة السر غلط' };
}

function apiMe(token) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت' };
  return { ok: true, user: { id: u.id, username: u.username, name: u.name, role: u.role, level: u.level } };
}

function apiExams(token) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت' };
  var isTeacher = (u.role === 'teacher' || u.role === 'admin');
  var exams = readRows('Exams');
  var questions = readRows('Questions');
  var subs = readRows('Submissions');
  var out = [];
  for (var i = 0; i < exams.length; i++) {
    var e = exams[i];
    var pub = String(e.published).toLowerCase() === 'true';
    if (!isTeacher && !pub) continue;
    var qcount = 0;
    for (var j = 0; j < questions.length; j++) if (String(questions[j].examId) === String(e.id)) qcount++;
    var attempts = 0, best = null;
    for (var k = 0; k < subs.length; k++) {
      if (String(subs[k].examId) === String(e.id) && String(subs[k].userId) === String(u.id)) {
        attempts++;
        var pc = Number(subs[k].percent) || 0;
        if (best === null || pc > best) best = pc;
      }
    }
    out.push({
      id: e.id, title: e.title, level: e.level, description: e.description,
      durationMin: Number(e.durationMin) || 20, published: pub,
      questions: qcount, attempts: attempts, best: best
    });
  }
  return { ok: true, exams: out };
}

function apiExam(p, token) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت' };
  var isTeacher = (u.role === 'teacher' || u.role === 'admin');
  var exams = readRows('Exams');
  var exam = null;
  for (var i = 0; i < exams.length; i++) if (String(exams[i].id) === String(p.id)) exam = exams[i];
  if (!exam) return { ok: false, error: 'الامتحان مش موجود' };
  if (!isTeacher && String(exam.published).toLowerCase() !== 'true') {
    return { ok: false, error: 'الامتحان مش متاح دلوقتي' };
  }
  var qs = [];
  var all = readRows('Questions');
  for (var j = 0; j < all.length; j++) {
    if (String(all[j].examId) !== String(exam.id)) continue;
    qs.push({
      idx: Number(all[j].idx),
      text: all[j].text,
      choices: [String(all[j].c1), String(all[j].c2), String(all[j].c3), String(all[j].c4)],
      points: Number(all[j].points) || 1,
      correct: isTeacher ? Number(all[j].correct) : null
    });
  }
  qs.sort(function (a, b) { return a.idx - b.idx; });
  return {
    ok: true,
    exam: {
      id: exam.id, title: exam.title, level: exam.level, description: exam.description,
      durationMin: Number(exam.durationMin) || 20,
      published: String(exam.published).toLowerCase() === 'true',
      questions: qs
    }
  };
}

function apiSubmit(p, token) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت' };
  var examId = String(p.examId || '');
  var exams = readRows('Exams');
  var exam = null;
  for (var i = 0; i < exams.length; i++) if (String(exams[i].id) === examId) exam = exams[i];
  if (!exam) return { ok: false, error: 'الامتحان مش موجود' };

  var all = readRows('Questions');
  var qs = [];
  for (var j = 0; j < all.length; j++) if (String(all[j].examId) === examId) qs.push(all[j]);
  qs.sort(function (a, b) { return Number(a.idx) - Number(b.idx); });
  if (!qs.length) return { ok: false, error: 'الامتحان ملهوش أسئلة' };

  var answers = p.answers || [];
  var score = 0, total = 0, review = [];
  for (var k = 0; k < qs.length; k++) {
    var q = qs[k];
    var pts = Number(q.points) || 1;
    total += pts;
    var given = (answers[k] === 0 || answers[k]) ? Number(answers[k]) : null;
    var correct = Number(q.correct);
    var isRight = given !== null && given === correct;
    if (isRight) score += pts;
    review.push({
      idx: Number(q.idx), text: q.text, given: given, correct: correct,
      choices: [String(q.c1), String(q.c2), String(q.c3), String(q.c4)], right: isRight
    });
  }
  var percent = total ? Math.round((score / total) * 1000) / 10 : 0;
  var now = new Date();
  var sub = {
    id: 'sub-' + now.getTime() + '-' + Math.floor(Math.random() * 1000),
    examId: examId, examTitle: exam.title, userId: u.id, userName: u.name,
    score: score, total: total, percent: percent,
    startedAt: p.startedAt || '', submittedAt: now.toISOString(),
    events: JSON.stringify(p.events || []),
    answers: JSON.stringify(answers)
  };
  appendRow('Submissions', sub);
  return {
    ok: true,
    result: {
      id: sub.id, examTitle: exam.title, score: score, total: total, percent: percent,
      grade: gradeOf(percent), submittedAt: sub.submittedAt, review: review,
      events: p.events || []
    }
  };
}

function apiMyResults(token) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت' };
  var subs = readRows('Submissions');
  var out = [];
  for (var i = 0; i < subs.length; i++) {
    if (String(subs[i].userId) === String(u.id)) {
      out.push({
        id: subs[i].id, examTitle: subs[i].examTitle, score: Number(subs[i].score),
        total: Number(subs[i].total), percent: Number(subs[i].percent),
        submittedAt: subs[i].submittedAt
      });
    }
  }
  out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return { ok: true, results: out };
}

function apiSaveExam(p) {
  var exam = p.exam || {};
  var id = String(exam.id || '');
  var now = new Date().toISOString();
  if (!id) {
    id = 'exam-' + new Date().getTime();
    appendRow('Exams', {
      id: id, title: exam.title || 'امتحان جديد', level: exam.level || '',
      description: exam.description || '', durationMin: Number(exam.durationMin) || 20,
      published: exam.published ? 'TRUE' : 'FALSE', createdAt: now
    });
  } else {
    updateRow('Exams', 'id', id, {
      title: exam.title, level: exam.level, description: exam.description,
      durationMin: Number(exam.durationMin) || 20,
      published: exam.published ? 'TRUE' : 'FALSE'
    });
    deleteRowsWhere('Questions', 'examId', id);
  }
  var qs = exam.questions || [];
  for (var i = 0; i < qs.length; i++) {
    var q = qs[i];
    appendRow('Questions', {
      examId: id, idx: i + 1, text: q.text || '',
      c1: (q.choices && q.choices[0]) || '', c2: (q.choices && q.choices[1]) || '',
      c3: (q.choices && q.choices[2]) || '', c4: (q.choices && q.choices[3]) || '',
      correct: Number(q.correct) || 1, points: Number(q.points) || 1
    });
  }
  return { ok: true, id: id };
}

function apiDeleteExam(p) {
  var id = String(p.id || '');
  deleteRowsWhere('Exams', 'id', id);
  deleteRowsWhere('Questions', 'examId', id);
  return { ok: true };
}

function apiResults(p) {
  var subs = readRows('Submissions');
  var out = [];
  for (var i = 0; i < subs.length; i++) {
    if (p.examId && String(subs[i].examId) !== String(p.examId)) continue;
    out.push({
      id: subs[i].id, examId: subs[i].examId, examTitle: subs[i].examTitle,
      userName: subs[i].userName, userId: subs[i].userId,
      score: Number(subs[i].score), total: Number(subs[i].total),
      percent: Number(subs[i].percent), submittedAt: subs[i].submittedAt,
      events: subs[i].events
    });
  }
  out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return { ok: true, results: out };
}

function apiStudents() {
  var users = readRows('Users');
  var out = [];
  for (var i = 0; i < users.length; i++) {
    if (users[i].role !== 'student') continue;
    out.push({ id: users[i].id, username: users[i].username, name: users[i].name, level: users[i].level });
  }
  return { ok: true, students: out };
}

function apiAddUser(p) {
  var username = String(p.username || '').trim().toLowerCase();
  if (!username) return { ok: false, error: 'اكتب اسم المستخدم' };
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].username).toLowerCase() === username) {
      return { ok: false, error: 'اسم المستخدم ده موجود بالفعل' };
    }
  }
  appendRow('Users', {
    id: 'u-' + new Date().getTime(), username: username,
    password: p.password || 'Riwaq@2026', name: p.name || username,
    role: p.role || 'student', level: p.level || '', createdAt: new Date().toISOString()
  });
  return { ok: true };
}

function apiDeleteUser(p) {
  deleteRowsWhere('Users', 'id', String(p.id || ''));
  return { ok: true };
}

function apiStats() {
  var subs = readRows('Submissions');
  var users = readRows('Users');
  var exams = readRows('Exams');
  var students = 0;
  for (var i = 0; i < users.length; i++) if (users[i].role === 'student') students++;
  var sum = 0;
  for (var j = 0; j < subs.length; j++) sum += Number(subs[j].percent) || 0;
  return {
    ok: true,
    stats: {
      exams: exams.length,
      students: students,
      submissions: subs.length,
      average: subs.length ? Math.round((sum / subs.length) * 10) / 10 : 0
    }
  };
}

function gradeOf(percent) {
  if (percent >= 90) return 'امتياز';
  if (percent >= 80) return 'جيد جداً';
  if (percent >= 70) return 'جيد';
  if (percent >= 60) return 'مقبول';
  return 'ضعيف';
}

/* ------------------------------------------------------------------ storage */

function db() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('DB_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (err) { /* recreate below */ }
  }
  var ss = SpreadsheetApp.create(DB_NAME);
  props.setProperty('DB_ID', ss.getId());
  var first = ss.getSheets()[0];
  first.setName('Users');
  first.getRange(1, 1, 1, SCHEMA.Users.length).setValues([SCHEMA.Users]);
  return ss;
}

function sheet(name) {
  var ss = db();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var headers = SCHEMA[name];
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readRows(name) {
  var sh = sheet(name);
  var headers = SCHEMA[name];
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, headers.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = {}, empty = true;
    for (var j = 0; j < headers.length; j++) {
      var v = values[i][j];
      if (v !== '' && v !== null) empty = false;
      row[headers[j]] = v;
    }
    if (!empty) { row.__row = i + 2; out.push(row); }
  }
  return out;
}

function appendRow(name, obj) {
  var sh = sheet(name);
  var headers = SCHEMA[name];
  var row = [];
  for (var i = 0; i < headers.length; i++) {
    var v = obj[headers[i]];
    row.push(v === undefined || v === null ? '' : v);
  }
  sh.appendRow(row);
}

function updateRow(name, keyCol, keyVal, patch) {
  var sh = sheet(name);
  var headers = SCHEMA[name];
  var rows = readRows(name);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][keyCol]) !== String(keyVal)) continue;
    for (var j = 0; j < headers.length; j++) {
      var h = headers[j];
      if (patch[h] === undefined) continue;
      sh.getRange(rows[i].__row, j + 1).setValue(patch[h]);
    }
    return;
  }
}

function deleteRowsWhere(name, keyCol, keyVal) {
  var sh = sheet(name);
  var rows = readRows(name);
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][keyCol]) === String(keyVal)) sh.deleteRow(rows[i].__row);
  }
}

function settings() {
  var rows = readRows('Settings');
  var s = {
    name: 'أكاديمية رواق', nameEn: 'Riwaq Academy',
    tagline: 'امتحاناتك أونلاين، ودرجاتك في ثواني',
    phone: '', sheetUrl: ''
  };
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].key) s[rows[i].key] = rows[i].value;
  }
  try { s.sheetUrl = db().getUrl(); } catch (err) {}
  return s;
}

/* --------------------------------------------------------------------- seed */

function seed() {
  var now = new Date().toISOString();
  var users = [
    { id: 'u-1', username: 'ustaz.ahmed', password: 'Riwaq@2026', name: 'أ. أحمد سامي', role: 'teacher', level: '', createdAt: now },
    { id: 'u-2', username: 'ustaza.mona', password: 'Riwaq@2026', name: 'أ. منى عبد الله', role: 'teacher', level: '', createdAt: now },
    { id: 'u-3', username: 'sara.khaled', password: 'Student@2026', name: 'سارة خالد', role: 'student', level: 'A2', createdAt: now },
    { id: 'u-4', username: 'omar.hassan', password: 'Student@2026', name: 'عمر حسن', role: 'student', level: 'B1', createdAt: now },
    { id: 'u-5', username: 'nour.adel', password: 'Student@2026', name: 'نور عادل', role: 'student', level: 'A1', createdAt: now },
    { id: 'u-6', username: 'youssef.tarek', password: 'Student@2026', name: 'يوسف طارق', role: 'student', level: 'B1', createdAt: now },
    { id: 'u-7', username: 'mariam.samy', password: 'Student@2026', name: 'مريم سامي', role: 'student', level: 'A2', createdAt: now }
  ];
  for (var i = 0; i < users.length; i++) appendRow('Users', users[i]);

  var settingsRows = [
    ['name', 'أكاديمية رواق'],
    ['nameEn', 'Riwaq Academy'],
    ['tagline', 'امتحاناتك أونلاين، ودرجاتك في ثواني']
  ];
  for (var s = 0; s < settingsRows.length; s++) {
    appendRow('Settings', { key: settingsRows[s][0], value: settingsRows[s][1] });
  }

  seedExams(now);
}

function seedExams(now) {
  var exams = buildSeedExams();
  for (var i = 0; i < exams.length; i++) {
    var e = exams[i];
    var id = 'exam-' + (i + 1);
    appendRow('Exams', {
      id: id, title: e.title, level: e.level, description: e.description,
      durationMin: e.durationMin, published: e.published ? 'TRUE' : 'FALSE', createdAt: now
    });
    for (var j = 0; j < e.questions.length; j++) {
      var q = e.questions[j];
      appendRow('Questions', {
        examId: id, idx: j + 1, text: q.text,
        c1: q.choices[0], c2: q.choices[1], c3: q.choices[2], c4: q.choices[3],
        correct: q.correct, points: 1
      });
    }
  }
}

function buildSeedExams() {
  return [
    {
      title: 'امتحان تحديد المستوى — A1', level: 'A1',
      description: 'امتحان قصير لتحديد مستوى المبتدئين: أساسيات الكلمات والقواعد.',
      durationMin: 15, published: true,
      questions: [
        { text: 'اختر التحية المناسبة في الصباح:', choices: ['Guten Morgen', 'Gute Nacht', 'Guten Abend', 'Tschüss'], correct: 1 },
        { text: 'ما معنى كلمة "Buch"؟', choices: ['باب', 'كتاب', 'كرسي', 'شباك'], correct: 2 },
        { text: 'أكمل: Ich ___ aus Ägypten.', choices: ['komme', 'kommst', 'kommt', 'kommen'], correct: 1 },
        { text: 'الرقم "fünf" يعني:', choices: ['٣', '٤', '٥', '٦'], correct: 3 },
        { text: 'اختر أداة التعريف الصحيحة: ___ Frau', choices: ['Der', 'Die', 'Das', 'Den'], correct: 2 },
        { text: 'ما عكس "groß"؟', choices: ['klein', 'alt', 'neu', 'schnell'], correct: 1 },
        { text: 'أكمل: Wie ___ du?', choices: ['heißt', 'heiße', 'heißen', 'heißt du'], correct: 1 },
        { text: 'يوم الأحد بالألماني:', choices: ['Montag', 'Samstag', 'Sonntag', 'Freitag'], correct: 3 },
        { text: 'اختر الجملة الصحيحة:', choices: ['Ich habe 20 Jahre alt.', 'Ich bin 20 Jahre alt.', 'Ich ist 20 Jahre.', 'Ich bin 20 Jahr.'], correct: 2 },
        { text: 'ما معنى "danke"؟', choices: ['من فضلك', 'شكراً', 'آسف', 'مرحباً'], correct: 2 }
      ]
    },
    {
      title: 'امتحان القواعد — A2', level: 'A2',
      description: 'اختبار في الأزمنة وحالات الإعراب والمفردات اليومية.',
      durationMin: 20, published: true,
      questions: [
        { text: 'أكمل: Gestern ___ ich ins Kino gegangen.', choices: ['habe', 'bin', 'war', 'hatte'], correct: 2 },
        { text: 'اختر حالة الـ Dativ: Ich helfe ___ Mann.', choices: ['der', 'den', 'dem', 'des'], correct: 3 },
        { text: 'صيغة الماضي من "essen":', choices: ['aß', 'isst', 'gegessen', 'esse'], correct: 1 },
        { text: 'أكمل: Wenn ich Zeit ___, komme ich mit.', choices: ['habe', 'hätte', 'hat', 'haben'], correct: 1 },
        { text: 'ما معنى "obwohl"؟', choices: ['لأن', 'رغم أن', 'بينما', 'حتى'], correct: 2 },
        { text: 'اختر حرف الجر الصحيح: Ich fahre ___ dem Bus.', choices: ['mit', 'in', 'auf', 'von'], correct: 1 },
        { text: 'الجمع الصحيح لـ "das Kind":', choices: ['die Kinder', 'die Kinds', 'die Kindes', 'die Kinden'], correct: 1 },
        { text: 'أكمل: Er hat das Buch ___.', choices: ['gelesen', 'las', 'liest', 'lesen'], correct: 1 },
        { text: 'ما معنى "sich freuen auf"؟', choices: ['يحزن على', 'يتطلع إلى', 'يخاف من', 'يغضب من'], correct: 2 },
        { text: 'اختر الصفة في حالة النصب: Ich sehe ___ Hund.', choices: ['der großen', 'den großen', 'dem großen', 'des großen'], correct: 2 },
        { text: 'أكمل: Das ist der Mann, ___ ich gestern getroffen habe.', choices: ['der', 'den', 'dem', 'dessen'], correct: 2 },
        { text: 'المرادف الأقرب لـ "sofort":', choices: ['später', 'gleich', 'selten', 'manchmal'], correct: 2 }
      ]
    },
    {
      title: 'امتحان شامل — B1', level: 'B1',
      description: 'امتحان مستوى متوسط: قراءة، قواعد، ومفردات.',
      durationMin: 25, published: true,
      questions: [
        { text: 'أكمل: Ich ___ mich sehr über deine Nachricht gefreut.', choices: ['habe', 'bin', 'hatte', 'werde'], correct: 1 },
        { text: 'اختر المبني للمجهول: Das Haus ___ 1990 gebaut.', choices: ['hat', 'wurde', 'wird', 'war'], correct: 2 },
        { text: 'ما معنى "die Zusage"؟', choices: ['الرفض', 'الموافقة', 'التأجيل', 'الاستقالة'], correct: 2 },
        { text: 'أكمل: Er tut so, ___ er alles wüsste.', choices: ['als', 'wie', 'dass', 'ob'], correct: 1 },
        { text: 'اختر حرف الجر الصحيح: Sie interessiert sich ___ Kunst.', choices: ['auf', 'an', 'für', 'über'], correct: 3 },
        { text: 'الجملة الصحيحة نحويًا:', choices: ['Ich kann heute nicht kommen, weil ich krank bin.', 'Ich kann heute nicht kommen, weil ich bin krank.', 'Ich kann heute nicht kommen, weil bin ich krank.', 'Ich kann heute nicht kommen, weil krank ich bin.'], correct: 1 },
        { text: 'صيغة الـ Konjunktiv II من "sein":', choices: ['war', 'wäre', 'würde', 'sei'], correct: 2 },
        { text: 'ما معنى "berücksichtigen"؟', choices: ['يتجاهل', 'يراعي', 'يقرر', 'يشرح'], correct: 2 },
        { text: 'أكمل: Bevor er nach Hause ging, ___ er noch einen Kaffee.', choices: ['trinkt', 'trank', 'getrunken', 'trinken'], correct: 2 },
        { text: 'اختر المرادف الأقرب لـ "anschließend":', choices: ['vorher', 'danach', 'plötzlich', 'selten'], correct: 2 },
        { text: 'أكمل: Es ist wichtig, dass man pünktlich ___.', choices: ['ist', 'sei', 'wäre', 'sein'], correct: 1 },
        { text: 'ما معنى "die Absicht"؟', choices: ['النية', 'الخبرة', 'النتيجة', 'الشكوى'], correct: 1 },
        { text: 'أكمل: Wenn ich mehr Zeit ___, würde ich mehr lesen.', choices: ['habe', 'hätte', 'hat', 'haben'], correct: 2 },
        { text: 'اختر الصيغة الصحيحة: Er lässt sich die Haare ___.', choices: ['schneiden', 'schneidet', 'geschnitten', 'schneidend'], correct: 1 },
        { text: 'ما معنى "auf jeden Fall"؟', choices: ['ربما', 'في كل الأحوال', 'أبداً', 'نادراً'], correct: 2 }
      ]
    },
    {
      title: 'امتحان تجريبي — مسودة', level: 'B1',
      description: 'امتحان مخفي للتجربة: بيظهر للمعلمين بس، ويظهر للطلاب لما تفتحه.',
      durationMin: 10, published: false,
      questions: [
        { text: 'سؤال تجريبي: اختر الإجابة الأولى', choices: ['صح', 'غلط', 'مش متأكد', 'كلهم'], correct: 1 },
        { text: 'سؤال تجريبي: ٢ + ٢ =', choices: ['٣', '٤', '٥', '٦'], correct: 2 }
      ]
    }
  ];
}
