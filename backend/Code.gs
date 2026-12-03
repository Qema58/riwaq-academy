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

var MASTER_SCHEMA = {
  Teachers:     ['id', 'username', 'password', 'name', 'sheetId', 'createdAt'],
  StudentIndex: ['username', 'teacherId', 'userId']
};

var SCHEMA = {
  Users:       ['id', 'username', 'password', 'name', 'role', 'level', 'createdAt', 'groupId'],
  Exams:       ['id', 'title', 'level', 'description', 'durationMin', 'published', 'createdAt', 'groups'],
  Questions:   ['examId', 'idx', 'text', 'c1', 'c2', 'c3', 'c4', 'correct', 'points'],
  Submissions: ['id', 'examId', 'examTitle', 'userId', 'userName', 'score', 'total', 'percent',
                'startedAt', 'submittedAt', 'events', 'answers', 'pdf'],
  Settings:    ['key', 'value'],
  Groups:      ['id', 'name', 'teacherId', 'createdAt'],
  Codes:       ['id', 'code', 'examId', 'examTitle', 'userId', 'userName', 'groupId',
                'status', 'createdAt', 'usedAt', 'percent']
};

/* ---------------------------------------------------------------- entry points */

function doGet(e) {
  try { DriveApp.getRootFolder().getName(); } catch (err) { /* asks for the Drive scope once */ }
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
    case 'me':          return asUser(token, function (u) { return apiMe(u); });

    /* ---- student + shared ---- */
    case 'exams':       return asUser(token, function (u) { return apiExams(u); });
    case 'exam':        return asUser(token, function (u) { return apiExam(p, u); });
    case 'submit':      return asUser(token, function (u) { return apiSubmit(p, u); });
    case 'myResults':   return asUser(token, function (u) { return apiMyResults(u); });
    case 'myExams':     return asUser(token, function (u) { return apiMyExams(u); });
    case 'redeem':      return asUser(token, function (u) { return apiRedeem(p, u); });

    /* ---- teacher only (scoped to their own sheet) ---- */
    case 'saveExam':    return asTeacher(token, function () { return apiSaveExam(p); });
    case 'deleteExam':  return asTeacher(token, function () { return apiDeleteExam(p); });
    case 'results':     return asTeacher(token, function () { return apiResults(p); });
    case 'students':    return asTeacher(token, function () { return apiStudents(p); });
    case 'groups':      return asTeacher(token, function () { return apiGroups(); });
    case 'saveGroup':   return asTeacher(token, function () { return apiSaveGroup(p); });
    case 'deleteGroup': return asTeacher(token, function () { return apiDeleteGroup(p); });
    case 'addUser':     return asTeacher(token, function () { return apiAddUser(p); });
    case 'deleteUser':  return asTeacher(token, function () { return apiDeleteUser(p); });
    case 'stats':       return asTeacher(token, function () { return apiStats(); });
    case 'codes':       return asTeacher(token, function (u) { return apiCodes(p); });
    case 'issueCodes':  return asTeacher(token, function (u) { return apiIssueCodes(p, u); });
    case 'deleteCode':  return asTeacher(token, function () { return apiDeleteCode(p); });
    case 'teachers':    return asTeacher(token, function () { return apiTeachers(); });
    case 'addTeacher':  return asTeacher(token, function () { return apiAddTeacher(p); });
    case 'driveCheck':  return asTeacher(token, function () { return apiDriveCheck(); });
    default:            return { ok: false, error: 'أكشن غير معروف: ' + action };
  }
}

/* ---------------------------------------------------------------------- auth */

function tokenFor(teacherId, user) {
  var raw = String(teacherId) + '|' + String(user.id) + '|' + String(user.username);
  var sig = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw + '|' + SECRET)
  ).replace(/[^A-Za-z0-9]/g, '').substring(0, 24);
  return hexOf(raw) + '.' + sig;
}

function hexOf(s) {
  var h = '';
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i).toString(16);
    h += ('00' + c).slice(-2);
  }
  return h;
}

function unhex(h) {
  var s = '';
  for (var i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16));
  return s;
}

function userFromToken(token) {
  if (!token || token.indexOf('.') < 0) return null;
  var head = token.split('.')[0];
  var raw;
  try { raw = unhex(head); } catch (e) { return null; }
  var bits = raw.split('|');
  if (bits.length < 3) return null;
  var teacherId = bits[0];
  var t = teacherById(teacherId);
  if (!t) return null;
  // the teacher themself (they live in the master Teachers tab, not in Users)
  if (String(bits[1]) === String(t.id) && String(bits[2]) === String(t.username)) {
    if (tokenFor(t.id, { id: t.id, username: t.username }) !== token) return null;
    return {
      id: t.id, username: t.username, name: t.name, role: 'teacher', level: '',
      teacherId: t.id, teacherName: t.name, sheetId: t.sheetId
    };
  }
  var ss = openTeacherSheet(t);
  if (!ss) return null;
  var users = readRowsIn(ss, 'Users');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) === String(bits[1]) && tokenFor(teacherId, users[i]) === token) {
      var u = users[i];
      u.teacherId = teacherId;
      u.teacherName = t.name;
      u.sheetId = t.sheetId;
      return u;
    }
  }
  return null;
}

function asUser(token, fn) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت، سجّل الدخول تاني' };
  CUR_SS = SpreadsheetApp.openById(u.sheetId);
  CUR_TEACHER = u.teacherId;
  return fn(u);
}

function asTeacher(token, fn) {
  var u = userFromToken(token);
  if (!u) return { ok: false, error: 'الجلسة انتهت، سجّل الدخول تاني' };
  if (u.role !== 'teacher' && u.role !== 'admin') return { ok: false, error: 'الصفحة دي للمعلمين بس' };
  CUR_SS = SpreadsheetApp.openById(u.sheetId);
  CUR_TEACHER = u.teacherId;
  return fn(u);
}

/* ----------------------------------------------------------------- API parts */

function apiInit() {
  var teachers = ensureTeachers();
  var first = teacherById(teachers[0].id);
  CUR_SS = SpreadsheetApp.openById(first.sheetId);
  var users = readRows('Users');
  if (users.length === 0) seed(true);
  try { formatSheet(CUR_SS); } catch (e) {}
  var s = settings();
  return { ok: true, academy: s, seeded: users.length === 0, teachers: teachers.length };
}

/* ------------------------------------------------ teachers + their sheets */

function teacherById(id) {
  var list = masterRows('Teachers');
  for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
  return null;
}

function teacherByUsername(username) {
  var u = String(username || '').trim().toLowerCase();
  var list = masterRows('Teachers');
  for (var i = 0; i < list.length; i++) if (String(list[i].username).toLowerCase() === u) return list[i];
  return null;
}

/* Creates the teacher's own spreadsheet the first time it is needed. */
function openTeacherSheet(t) {
  if (t.sheetId) {
    try { return SpreadsheetApp.openById(t.sheetId); } catch (e) { /* recreate */ }
  }
  var ss = SpreadsheetApp.create('Riwaq — ' + (t.name || t.username));
  var first = ss.getSheets()[0];
  first.setName('Users');
  first.getRange(1, 1, 1, SCHEMA.Users.length).setValues([SCHEMA.Users]);
  var rows = masterRows('Teachers');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(t.id)) {
      masterSheet('Teachers').getRange(rows[i].__row, 5).setValue(ss.getId());
    }
  }
  t.sheetId = ss.getId();
  var prev = CUR_SS;
  CUR_SS = ss;
  seed(false);
  CUR_SS = prev;
  return ss;
}

function ensureTeachers() {
  var list = masterRows('Teachers');
  if (list.length) return list;
  var now = new Date().toISOString();
  var master = masterDb();
  masterAppend('Teachers', {
    id: 't-1', username: 'ustaz.ahmed', password: 'Riwaq@2026',
    name: 'أ. أحمد سامي', sheetId: master.getId(), createdAt: now
  });
  masterAppend('Teachers', {
    id: 't-2', username: 'ustaza.mona', password: 'Riwaq@2026',
    name: 'أ. منى عبد الله', sheetId: '', createdAt: now
  });
  return masterRows('Teachers');
}

function apiTeachers() {
  ensureTeachers();
  var list = masterRows('Teachers');
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var students = 0, groups = 0;
    try {
      var ss = SpreadsheetApp.openById(list[i].sheetId || masterDb().getId());
      students = readRowsIn(ss, 'Users').filter(function (u) { return u.role === 'student'; }).length;
      groups = readRowsIn(ss, 'Groups').length;
    } catch (e) {}
    out.push({ id: list[i].id, name: list[i].name, username: list[i].username, students: students, groups: groups });
  }
  return { ok: true, teachers: out };
}

function apiAddTeacher(p) {
  ensureTeachers();
  var name = String(p.name || '').trim();
  if (!name) return { ok: false, error: 'اكتب اسم المعلم' };
  var username = String(p.username || '').trim().toLowerCase();
  if (!username) username = uniqueUsername(slugify(name));
  if (teacherByUsername(username)) return { ok: false, error: 'اسم المستخدم ده موجود بالفعل' };
  var password = String(p.password || '').trim() || genPassword();
  var id = 't-' + new Date().getTime();
  masterAppend('Teachers', {
    id: id, username: username, password: password, name: name,
    sheetId: '', createdAt: new Date().toISOString()
  });
  var t = teacherById(id);
  var ss = openTeacherSheet(t);       // creates their own sheet now
  var prev = CUR_SS;
  CUR_SS = ss;
  ensureDefaults();
  CUR_SS = prev;
  return {
    ok: true,
    teacher: { id: id, name: name, username: username, password: password },
    sheetUrl: ss.getUrl()
  };
}

function apiLogin(p) {
  var username = String(p.username || '').trim().toLowerCase();
  var password = String(p.password || '');
  if (!username || !password) return { ok: false, error: 'اكتب اسم المستخدم وكلمة السر' };

  // 1) teacher — from the master registry
  var teachers = ensureTeachers();
  for (var i = 0; i < teachers.length; i++) {
    var t = teachers[i];
    if (String(t.username).toLowerCase() === username && String(t.password) === password) {
      var ss = openTeacherSheet(t);
      var row = { id: t.id, username: t.username, name: t.name, role: 'teacher', level: '' };
      return {
        ok: true,
        token: tokenFor(t.id, row),
        user: { id: t.id, username: t.username, name: t.name, role: 'teacher', level: '', teacherName: t.name }
      };
    }
  }

  // 2) student — look them up in the index, then in each teacher's sheet
  var idx = masterRows('StudentIndex');
  var order = [];
  for (var k = 0; k < idx.length; k++) {
    if (String(idx[k].username).toLowerCase() === username) order.push(idx[k].teacherId);
  }
  for (var m = 0; m < teachers.length; m++) {
    if (order.indexOf(teachers[m].id) < 0) order.push(teachers[m].id);
  }
  for (var n = 0; n < order.length; n++) {
    var tt = teacherById(order[n]);
    if (!tt) continue;
    var sh = null;
    try { sh = SpreadsheetApp.openById(tt.sheetId); } catch (e) { continue; }
    var users = readRowsIn(sh, 'Users');
    for (var q = 0; q < users.length; q++) {
      var u = users[q];
      if (u.role === 'teacher' || u.role === 'admin') continue;
      if (String(u.username).toLowerCase() === username && String(u.password) === password) {
        indexStudent(u.username, tt.id, u.id);
        return {
          ok: true,
          token: tokenFor(tt.id, u),
          user: { id: u.id, username: u.username, name: u.name, role: 'student', level: u.level }
        };
      }
    }
  }
  return { ok: false, error: 'اسم المستخدم أو كلمة السر غلط' };
}

function indexStudent(username, teacherId, userId) {
  var idx = masterRows('StudentIndex');
  for (var i = 0; i < idx.length; i++) {
    if (String(idx[i].username).toLowerCase() === String(username).toLowerCase()) {
      masterSheet('StudentIndex').getRange(idx[i].__row, 2, 1, 2).setValues([[teacherId, userId]]);
      return;
    }
  }
  masterAppend('StudentIndex', { username: username, teacherId: teacherId, userId: userId });
}

function apiMe(u) {
  return { ok: true, user: { id: u.id, username: u.username, name: u.name, role: u.role, level: u.level } };
}

function apiExams(u) {
  var isTeacher = (u.role === 'teacher' || u.role === 'admin');
  var exams = readRows('Exams');
  var questions = readRows('Questions');
  var subs = readRows('Submissions');
  var out = [];
  for (var i = 0; i < exams.length; i++) {
    var e = exams[i];
    var pub = String(e.published).toLowerCase() === 'true';
    if (!isTeacher) {
      if (!pub) continue;
      if (!examVisibleTo(e, u)) continue;
      if (alreadyAttempted(e.id, u.id)) continue;
    }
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
      groups: String(e.groups || ''), questions: qcount, attempts: attempts, best: best
    });
  }
  return { ok: true, exams: out };
}

function apiExam(p, u) {
  var isTeacher = (u.role === 'teacher' || u.role === 'admin');
  var exams = readRows('Exams');
  var exam = null;
  for (var i = 0; i < exams.length; i++) if (String(exams[i].id) === String(p.id)) exam = exams[i];
  if (!exam) return { ok: false, error: 'الامتحان مش موجود' };
  if (!isTeacher) {
    if (String(exam.published).toLowerCase() !== 'true') return { ok: false, error: 'الامتحان مش متاح دلوقتي' };
    if (!examVisibleTo(exam, u)) return { ok: false, error: 'الامتحان مش متاح لمجموعتك' };
    if (alreadyAttempted(exam.id, u.id)) return { ok: false, error: 'انت خلّصت الامتحان ده' };
    if (codesForExam(exam.id).length && !codeFor(exam.id, u.id)) {
      return { ok: false, error: 'محتاج كود الدخول من المعلم' };
    }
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

function apiSubmit(p, u) {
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

  // burn the access code for this exam
  var codes = readRows('Codes');
  for (var ci = 0; ci < codes.length; ci++) {
    if (String(codes[ci].examId) === examId && String(codes[ci].userId) === String(u.id) &&
        String(codes[ci].status) === 'issued') {
      updateRow('Codes', 'id', codes[ci].id, {
        status: 'used', usedAt: now.toISOString(), percent: percent
      });
    }
  }
  // save a PDF of the result into Drive
  var pdfUrl = '', pdfErr = '';
  try { pdfUrl = makeResultPdf(u, exam, sub, review); } catch (e) { pdfErr = String((e && e.message) || e); }
  if (pdfUrl) updateRow('Submissions', 'id', sub.id, { pdf: pdfUrl });

  return {
    ok: true,
    result: {
      id: sub.id, examTitle: exam.title, score: score, total: total, percent: percent,
      grade: gradeOf(percent), submittedAt: sub.submittedAt, review: review,
      events: p.events || [], pdf: pdfUrl, pdfError: pdfErr
    }
  };
}

function apiMyResults(u) {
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
      published: exam.published ? 'TRUE' : 'FALSE', createdAt: now,
      groups: (exam.groups || []).join(',')
    });
  } else {
    updateRow('Exams', 'id', id, {
      title: exam.title, level: exam.level, description: exam.description,
      durationMin: Number(exam.durationMin) || 20,
      published: exam.published ? 'TRUE' : 'FALSE',
      groups: (exam.groups || []).join(',')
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
  var users = readRows('Users');
  var groups = readRows('Groups');
  var gOf = {}, gName = {};
  for (var u = 0; u < users.length; u++) gOf[String(users[u].id)] = String(users[u].groupId || '');
  for (var g = 0; g < groups.length; g++) gName[String(groups[g].id)] = groups[g].name;
  var out = [];
  for (var i = 0; i < subs.length; i++) {
    if (p.examId && String(subs[i].examId) !== String(p.examId)) continue;
    var gid = gOf[String(subs[i].userId)] || '';
    out.push({
      id: subs[i].id, examId: subs[i].examId, examTitle: subs[i].examTitle,
      userName: subs[i].userName, userId: subs[i].userId,
      groupId: gid, groupName: gName[gid] || 'بدون مجموعة',
      score: Number(subs[i].score), total: Number(subs[i].total),
      percent: Number(subs[i].percent), submittedAt: subs[i].submittedAt,
      events: subs[i].events
    });
  }
  out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return { ok: true, results: out };
}

function apiStudents(p) {
  ensureDefaults();
  var users = readRows('Users');
  var groups = readRows('Groups');
  var names = {};
  for (var g = 0; g < groups.length; g++) names[groups[g].id] = groups[g].name;
  var out = [];
  for (var i = 0; i < users.length; i++) {
    if (users[i].role !== 'student') continue;
    if (p && p.groupId && String(users[i].groupId) !== String(p.groupId)) continue;
    out.push({
      id: users[i].id, username: users[i].username, password: users[i].password,
      name: users[i].name, level: users[i].level,
      groupId: users[i].groupId || '', groupName: names[users[i].groupId] || ''
    });
  }
  return { ok: true, students: out };
}

function apiAddUser(p) {
  ensureDefaults();
  var name = String(p.name || '').trim();
  var username = String(p.username || '').trim().toLowerCase();
  var password = String(p.password || '').trim();
  var groupId = String(p.groupId || '').trim();
  if (!groupId) {
    var gs = readRows('Groups');
    groupId = gs.length ? String(gs[0].id) : 'g-default';
  }
  if (!name && !username) return { ok: false, error: 'اكتب اسم الطالب' };
  if (!username) username = uniqueUsername(slugify(name));
  if (usernameExists(username)) return { ok: false, error: 'اسم المستخدم ده موجود بالفعل' };
  if (!password) password = genPassword();
  var user = {
    id: 'u-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100),
    username: username, password: password, name: name || username,
    role: p.role || 'student', level: p.level || '', createdAt: new Date().toISOString(),
    groupId: groupId
  };
  appendRow('Users', user);
  try { indexStudent(username, (user.teacherId || currentTeacherId()), user.id); } catch (e) {}
  return { ok: true, user: { id: user.id, name: user.name, username: username, password: password, groupId: groupId } };
}

/* ------------------------------------------------------------ groups */

function ensureDefaults() {
  var groups = readRows('Groups');
  if (groups.length) return groups;
  var now = new Date().toISOString();
  appendRow('Groups', { id: 'g-default', name: 'المجموعة الافتراضية', teacherId: '', createdAt: now });
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) {
    if (users[i].role === 'student' && !users[i].groupId) {
      updateRow('Users', 'id', users[i].id, { groupId: 'g-default' });
    }
  }
  return readRows('Groups');
}

function apiGroups() {
  ensureDefaults();
  var groups = readRows('Groups');
  var users = readRows('Users');
  var out = [];
  for (var i = 0; i < groups.length; i++) {
    var count = 0;
    for (var j = 0; j < users.length; j++) {
      if (users[j].role === 'student' && String(users[j].groupId) === String(groups[i].id)) count++;
    }
    out.push({ id: groups[i].id, name: groups[i].name, students: count });
  }
  return { ok: true, groups: out };
}

function apiSaveGroup(p) {
  var name = String(p.name || '').trim();
  if (!name) return { ok: false, error: 'اكتب اسم المجموعة' };
  var id = String(p.id || '');
  if (id) {
    updateRow('Groups', 'id', id, { name: name });
    return { ok: true, id: id };
  }
  id = 'g-' + new Date().getTime();
  appendRow('Groups', { id: id, name: name, teacherId: '', createdAt: new Date().toISOString() });
  return { ok: true, id: id };
}

function apiDeleteGroup(p) {
  ensureDefaults();
  var id = String(p.id || '');
  var mode = String(p.mode || 'move');
  var moveTo = String(p.moveTo || '');
  var groups = readRows('Groups');
  var others = [];
  for (var g = 0; g < groups.length; g++) if (String(groups[g].id) !== id) others.push(groups[g]);
  var users = readRows('Users');
  var i;
  if (mode === 'delete') {
    for (i = 0; i < users.length; i++) {
      if (users[i].role === 'student' && String(users[i].groupId) === id) {
        deleteRowsWhere('Users', 'id', users[i].id);
        try { deleteRowsWhere('StudentIndex', 'userId', users[i].id); } catch (e) {}
      }
    }
  } else {
    if (!moveTo) moveTo = others.length ? String(others[0].id) : '';
    if (!moveTo) return { ok: false, error: 'مفيش مجموعة تانية تنقلها' };
    if (moveTo === id) return { ok: false, error: 'اختار مجموعة تانية للنقل' };
    for (i = 0; i < users.length; i++) {
      if (users[i].role === 'student' && String(users[i].groupId) === id) {
        updateRow('Users', 'id', users[i].id, { groupId: moveTo });
      }
    }
  }
  deleteRowsWhere('Groups', 'id', id);
  return { ok: true, movedTo: moveTo, mode: mode };
}



/* ------------------------------------------------- visibility + codes */

function examGroups(exam) {
  var raw = String((exam && exam.groups) || '').trim();
  if (!raw) return [];              // no groups = visible to every group
  return raw.split(',').map(function (x) { return String(x).trim(); }).filter(Boolean);
}

function examVisibleTo(exam, u) {
  var gs = examGroups(exam);
  if (!gs.length) return true;
  return gs.indexOf(String(u.groupId || '')) > -1;
}

function alreadyAttempted(examId, userId) {
  var subs = readRows('Submissions');
  for (var i = 0; i < subs.length; i++) {
    if (String(subs[i].examId) === String(examId) && String(subs[i].userId) === String(userId)) return true;
  }
  return false;
}

function codesForExam(examId) {
  var codes = readRows('Codes');
  var out = [];
  for (var i = 0; i < codes.length; i++) {
    if (String(codes[i].examId) === String(examId)) out.push(codes[i]);
  }
  return out;
}

function codeFor(examId, userId) {
  var codes = readRows('Codes');
  for (var i = 0; i < codes.length; i++) {
    if (String(codes[i].examId) === String(examId) &&
        String(codes[i].userId) === String(userId) &&
        String(codes[i].status) === 'issued') return codes[i];
  }
  return null;
}

function genCode() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var out = '';
  for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

function apiMyExams(u) {
  var exams = readRows('Exams');
  var questions = readRows('Questions');
  var out = [];
  for (var i = 0; i < exams.length; i++) {
    var e = exams[i];
    if (String(e.published).toLowerCase() !== 'true') continue;
    if (!examVisibleTo(e, u)) continue;
    if (alreadyAttempted(e.id, u.id)) continue;       // one attempt: it disappears
    var qc = 0;
    for (var j = 0; j < questions.length; j++) if (String(questions[j].examId) === String(e.id)) qc++;
    var c = codeFor(e.id, u.id);
    out.push({
      id: e.id, title: e.title, level: e.level, description: e.description,
      durationMin: Number(e.durationMin) || 20, questions: qc, code: c ? c.code : ''
    });
  }
  return { ok: true, exams: out };
}

function apiRedeem(p, u) {
  var code = String(p.code || '').trim().toUpperCase();
  if (!code) return { ok: false, error: 'اكتب الكود' };
  var codes = readRows('Codes');
  var hit = null;
  for (var i = 0; i < codes.length; i++) {
    if (String(codes[i].code).toUpperCase() === code) hit = codes[i];
  }
  if (!hit) return { ok: false, error: 'الكود مش موجود' };
  if (String(hit.userId) !== String(u.id)) return { ok: false, error: 'الكود ده مش ليك' };
  if (String(hit.status) === 'used') return { ok: false, error: 'الكود ده اتستخدم قبل كده' };
  var exam = apiExam({ id: hit.examId }, u);
  if (!exam.ok) return exam;
  return { ok: true, exam: exam.exam, code: hit.code };
}

function apiCodes(p) {
  var codes = readRows('Codes');
  var out = [];
  for (var i = 0; i < codes.length; i++) {
    if (p && p.examId && String(codes[i].examId) !== String(p.examId)) continue;
    out.push({
      id: codes[i].id, code: codes[i].code, examId: codes[i].examId, examTitle: codes[i].examTitle,
      userName: codes[i].userName, groupId: codes[i].groupId,
      status: codes[i].status, createdAt: codes[i].createdAt, usedAt: codes[i].usedAt,
      percent: codes[i].percent
    });
  }
  out.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
  return { ok: true, codes: out };
}

function apiIssueCodes(p, u) {
  ensureDefaults();
  var examId = String(p.examId || '');
  var groupId = String(p.groupId || '');
  var exams = readRows('Exams');
  var exam = null;
  for (var i = 0; i < exams.length; i++) if (String(exams[i].id) === examId) exam = exams[i];
  if (!exam) return { ok: false, error: 'الامتحان مش موجود' };
  var users = readRows('Users');
  var made = [];
  for (var j = 0; j < users.length; j++) {
    var st = users[j];
    if (st.role !== 'student') continue;
    if (groupId && String(st.groupId) !== String(groupId)) continue;
    if (alreadyAttempted(examId, st.id)) continue;
    if (codeFor(examId, st.id)) continue;
    var c = {
      id: 'c-' + new Date().getTime() + '-' + j,
      code: genCode(), examId: examId, examTitle: exam.title,
      userId: st.id, userName: st.name, groupId: st.groupId || '',
      status: 'issued', createdAt: new Date().toISOString(), usedAt: '', percent: ''
    };
    appendRow('Codes', c);
    made.push({ code: c.code, userName: st.name });
  }
  formatSheet(db());
  return { ok: true, issued: made.length, codes: made };
}

function apiDeleteCode(p) {
  deleteRowsWhere('Codes', 'id', String(p.id || ''));
  return { ok: true };
}

/* ------------------------------------------------------ result PDF */

function folderIn(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function resultsFolder(teacherName, groupName, examTitle) {
  var ROOT = '1SPJxHyW5AzZ1FzA18ijLzicanv6MZKay';   // «أكاديمية رواق»
  var root;
  try { root = DriveApp.getFolderById(ROOT); }
  catch (e) { root = DriveApp.createFolder('أكاديمية رواق'); }
  var res = folderIn(root, 'نتائج الامتحانات');
  var t = folderIn(res, teacherName || 'بدون معلم');
  var g = folderIn(t, groupName || 'بدون مجموعة');
  if (!examTitle) return g;
  return folderIn(g, examTitle);
}

function groupNameOf(user) {
  try {
    var groups = readRows('Groups');
    for (var i = 0; i < groups.length; i++) {
      if (String(groups[i].id) === String(user.groupId)) return groups[i].name;
    }
  } catch (e) {}
  return '';
}

function makeResultPdf(u, exam, sub, review) {
  var rows = '';
  for (var i = 0; i < review.length; i++) {
    var r = review[i];
    rows += '<tr><td>' + (i + 1) + '</td><td>' + r.text + '</td>' +
      '<td>' + (r.given === null ? '—' : r.choices[r.given - 1]) + '</td>' +
      '<td>' + r.choices[r.correct - 1] + '</td>' +
      '<td>' + (r.right ? '✓' : '✗') + '</td></tr>';
  }
  var html = '<html dir="rtl"><body style="font-family:Arial,sans-serif;padding:28px;color:#1c2b26">' +
    '<div style="border-bottom:3px solid #C99A3E;padding-bottom:12px;margin-bottom:20px">' +
    '<h1 style="margin:0;color:#1F4D3F">أكاديمية رواق</h1>' +
    '<div style="color:#777">Riwaq Academy — نتيجة امتحان</div></div>' +
    '<table style="font-size:14px;margin-bottom:18px">' +
    '<tr><td style="padding:3px 12px;color:#777">الطالب</td><td>' + u.name + '</td></tr>' +
    '<tr><td style="padding:3px 12px;color:#777">الامتحان</td><td>' + exam.title + '</td></tr>' +
    '<tr><td style="padding:3px 12px;color:#777">الدرجة</td><td><b>' + sub.score + ' / ' + sub.total + '</b> — ' + sub.percent + '%</td></tr>' +
    '<tr><td style="padding:3px 12px;color:#777">التاريخ</td><td>' + sub.submittedAt + '</td></tr>' +
    '</table>' +
    '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-size:12px;width:100%">' +
    '<tr style="background:#1F4D3F;color:#fff"><th>#</th><th>السؤال</th><th>إجابته</th><th>الصح</th><th></th></tr>' +
    rows + '</table></body></html>';
  var blob = Utilities.newBlob(html, 'text/html', 'result.html').getAs('application/pdf');
  blob.setName('نتيجة-' + u.name + '-' + exam.title + '.pdf');
  var file = resultsFolder(u.teacherName || '', groupNameOf(u), exam.title).createFile(blob);
  return file.getUrl();
}

/* -------------------------------------------------- sheet formatting */

function formatSheet(ss) {
  if (!ss) return;
  var props = PropertiesService.getScriptProperties();
  var key = 'fmt_' + ss.getId();
  var last = Number(props.getProperty(key) || 0);
  if (last && (Date.now() - last) < 6 * 3600 * 1000) return;   // مرة كل 6 ساعات بدل كل فتحة
  var names = ['Users', 'Groups', 'Exams', 'Questions', 'Submissions', 'Codes'];
  for (var n = 0; n < names.length; n++) {
    var sh = ss.getSheetByName(names[n]);
    if (!sh) continue;
    var cols = SCHEMA[names[n]].length;
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols).setBackground('#1F4D3F').setFontColor('#FFFFFF')
      .setFontWeight('bold').setVerticalAlignment('middle').setHorizontalAlignment('center');
    sh.setRowHeight(1, 34);
    var lastRow = sh.getLastRow();
    if (lastRow > 1) {
      var body = sh.getRange(2, 1, lastRow - 1, cols);
      body.setVerticalAlignment('middle').setFontFamily('Arial');
      var band = [];
      for (var r = 2; r <= lastRow; r++) {
        var color = (r % 2) === 0 ? '#F4F7F5' : '#FFFFFF';
        var row = [];
        for (var c = 0; c < cols; c++) row.push(color);
        band.push(row);
      }
      body.setBackgrounds(band);          // نداء واحد بدل نداء لكل صف
    }
    for (var c2 = 1; c2 <= cols; c2++) sh.autoResizeColumn(c2);
  }
  var cs = ss.getSheetByName('Codes');
  if (cs && cs.getLastRow() > 1) {
    var sc = SCHEMA.Codes.indexOf('status') + 1;
    var vals = cs.getRange(2, sc, cs.getLastRow() - 1, 1).getValues();
    var bgs = [], fgs = [];
    for (var i = 0; i < vals.length; i++) {
      var used = String(vals[i][0]) === 'used';
      bgs.push([used ? '#D8F0DC' : '#FFF3D6']);
      fgs.push([used ? '#1E6B33' : '#8A6100']);
    }
    cs.getRange(2, sc, vals.length, 1).setBackgrounds(bgs).setFontColors(fgs);
  }
  props.setProperty(key, String(Date.now()));
}

/* ------------------------------------------------------------ names */

var AR2LAT = {
  'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j',
  'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh',
  'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q',
  'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'o', 'ي': 'y', 'ى': 'a',
  'ة': 'a', 'ء': '', 'ئ': 'e', 'ؤ': 'o', 'ﻻ': 'la', ' ': ' '
};

function slugify(name) {
  var parts = String(name || '').trim().split(/\s+/);
  var words = [];
  for (var p = 0; p < parts.length; p++) {
    var w = parts[p], s = '';
    for (var i = 0; i < w.length; i++) {
      var ch = w.charAt(i);
      if (AR2LAT[ch] !== undefined) { s += AR2LAT[ch]; continue; }
      var low = ch.toLowerCase();
      if (/[a-z0-9]/.test(low)) s += low;
    }
    s = s.replace(/[^a-z0-9]/g, '');
    if (s) words.push(s);
  }
  if (!words.length) return 'student';
  return words.join('.');
}

function uniqueUsername(base) {
  var taken = {};
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) taken[String(users[i].username).toLowerCase()] = true;
  var idx = masterRows('StudentIndex');
  for (var k = 0; k < idx.length; k++) taken[String(idx[k].username).toLowerCase()] = true;
  if (!taken[base]) return base;
  var n = 2;
  while (taken[base + n]) n++;
  return base + n;
}

function usernameExists(u) {
  var users = readRows('Users');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].username).toLowerCase() === String(u).toLowerCase()) return true;
  }
  var idx = masterRows('StudentIndex');
  for (var j = 0; j < idx.length; j++) {
    if (String(idx[j].username).toLowerCase() === String(u).toLowerCase()) return true;
  }
  if (teacherByUsername(u)) return true;
  return false;
}

function genPassword() {
  var digits = '';
  for (var i = 0; i < 4; i++) digits += Math.floor(Math.random() * 10);
  return 'Riwaq@' + digits;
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

var CUR_SS = null;
var CUR_TEACHER = '';

/* The master sheet holds the teacher registry + the global student index.
   Each teacher's own sheet holds their groups, students, exams and results. */
function masterDb() {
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

function db() { return CUR_SS || masterDb(); }

function currentTeacherId() { return CUR_TEACHER; }

function masterSheet(name) {
  var ss = masterDb();
  var sh = ss.getSheetByName(name);
  var headers = MASTER_SCHEMA[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    return sh;
  }
  var lastCol = sh.getLastColumn();
  var current = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var missing = [];
  for (var i = 0; i < headers.length; i++) if (current.indexOf(headers[i]) < 0) missing.push(headers[i]);
  if (missing.length) sh.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
  return sh;
}

function masterRows(name) {
  var sh = masterSheet(name);
  var headers = MASTER_SCHEMA[name];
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

function masterAppend(name, obj) {
  var sh = masterSheet(name);
  var headers = MASTER_SCHEMA[name];
  var row = [];
  for (var i = 0; i < headers.length; i++) {
    var v = obj[headers[i]];
    row.push(v === undefined || v === null ? '' : v);
  }
  sh.appendRow(row);
}

function readRowsIn(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) return [];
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

function sheet(name) {
  var ss = db();
  var sh = ss.getSheetByName(name);
  var headers = SCHEMA[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    return sh;
  }
  // add any new columns to an existing tab (keeps old data intact)
  var lastCol = sh.getLastColumn();
  var current = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var missing = [];
  for (var i = 0; i < headers.length; i++) {
    if (current.indexOf(headers[i]) < 0) missing.push(headers[i]);
  }
  if (missing.length) {
    sh.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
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

function seed(withStudents) {
  var now = new Date().toISOString();
  var all = [
    { id: 'u-1', username: 'ustaz.ahmed', password: 'Riwaq@2026', name: 'أ. أحمد سامي', role: 'teacher', level: '', createdAt: now },
    { id: 'u-2', username: 'ustaza.mona', password: 'Riwaq@2026', name: 'أ. منى عبد الله', role: 'teacher', level: '', createdAt: now },
    { id: 'u-3', username: 'sara.khaled', password: 'Student@2026', name: 'سارة خالد', role: 'student', level: 'A2', createdAt: now },
    { id: 'u-4', username: 'omar.hassan', password: 'Student@2026', name: 'عمر حسن', role: 'student', level: 'B1', createdAt: now },
    { id: 'u-5', username: 'nour.adel', password: 'Student@2026', name: 'نور عادل', role: 'student', level: 'A1', createdAt: now },
    { id: 'u-6', username: 'youssef.tarek', password: 'Student@2026', name: 'يوسف طارق', role: 'student', level: 'B1', createdAt: now },
    { id: 'u-7', username: 'mariam.samy', password: 'Student@2026', name: 'مريم سامي', role: 'student', level: 'A2', createdAt: now }
  ];
  for (var i = 0; i < all.length; i++) {
    var isStudent = all[i].role === 'student';
    if (!withStudents && isStudent) continue;
    appendRow('Users', all[i]);
  }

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

function apiDriveCheck() {
  try {
    var root = DriveApp.getRootFolder().getName();
    var f = DriveApp.createFolder('اختبار أذونات رواق ' + new Date().toISOString().slice(0, 19));
    var url = f.getUrl();
    f.setTrashed(true);
    return { ok: true, root: root, created: url, trashed: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}
