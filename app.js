'use strict';
/* 單字日課 — 前端（GitHub Pages）。資料存 Google 試算表（經 Apps Script），未設定 API 時為示範模式。 */

const CFG = window.APP_CONFIG || {};
const DEMO = !CFG.API_URL;
const INTERVALS = [1, 1, 3, 7, 14, 30, 90, 180]; // 依 box 的複習間隔（天）：隔天、3 天、1 週、2 週、1 個月、3 個月、6 個月
const DIAG_OK_BOX = 4; // 診斷答對：14 天後再出，之後 1、3、6 個月
const DAILY_TARGET = 20;
const DIAG_PER_DAY = 5;
const DIAG_SESSION = 20;
const PASS_SPELL = 8, PASS_MC = 16;
const GOAL_DATE = '2028-01-31';
const NEW_SOURCES = ['school', 'auto', 'custom'];
const LESSON_ORDER = ['L1', 'L2', 'L3', 'R1', 'L4', 'L5', 'L6', 'R2', 'L7', 'L8', 'L9', 'R3', 'L10', 'L11', 'L12', 'R4'];
const BOOK_ZH = ['', '第一冊', '第二冊', '第三冊', '第四冊', '第五冊', '第六冊'];
const KIND = ['正式', '補考 1', '補考 2'];

/* ---------- 小工具 ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = a => [...new Set(a)];
const num = x => (x === '' || x === null || x === undefined || isNaN(+x)) ? 0 : +x;
const bool = x => x === true || x === 'TRUE' || x === 'true' || x === 1 || x === '1';
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parseYmd(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
function dow(s) { return parseYmd(s).getDay(); }
/** 學習週從「預設驗收日」那天開始算 7 天；驗收考的是剛結束的那一週 */
function checkDow() { const v = (typeof DB !== 'undefined' && DB.settings.checkDow !== undefined && DB.settings.checkDow !== '') ? +DB.settings.checkDow : 0; return isNaN(v) ? 0 : ((v % 7) + 7) % 7; }
function weekOf(s) { return addDays(s, -((dow(s) - checkDow() + 7) % 7)); }
function diffDays(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
const WD = '日一二三四五六';
function md(s) { const d = parseYmd(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
function mdw(s) { return md(s) + '（' + WD[dow(s)] + '）'; }
const TODAY_OVERRIDE = DEMO ? new URLSearchParams(location.search).get('today') : null;
function today() { return TODAY_OVERRIDE || ymd(new Date()); }
function parseJSON(x, d) { if (x && typeof x === 'object') return x; try { return x ? JSON.parse(x) : d; } catch (e) { return d; } }
function lessonLabel(l) { return /^R/.test(l) ? 'Review ' + l.slice(1) : l; }
function tagLabel(tag) { const m = /^B(\d)-(\w+)$/.exec(tag || ''); return m ? BOOK_ZH[m[1]] + ' ' + lessonLabel(m[2]) : (tag || ''); }
function tagNum(tag) { const m = /^B(\d)-(\w+)$/.exec(tag || ''); if (!m) return null; const i = LESSON_ORDER.indexOf(m[2]); return i < 0 ? null : (+m[1]) * 100 + i; }
function plural(w) { if (/(s|x|z|ch|sh)$/.test(w)) return w + 'es'; if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies'; return w + 's'; }
function posKey(p) { const m = /\b(n|v|adj|adv|prep|conj|pron|art|aux|int)\./.exec(p || ''); return m ? m[1] : ''; }
function hintOf(w) { if (w.length <= 2) return w[0] + ' _'; return w[0] + ' ' + '_ '.repeat(w.length - 2) + w[w.length - 1] + '（' + w.length + ' 個字母）'; }

/* ---------- 字表 ---------- */
const W = {};
let WLIST = [];
const IDX = new Map();
let QB = { vocab: [], pos: [], cloze: [] };
let TB = { books: {} };
function splitList(s) { return String(s || '').split(/[\/,，、;；]/).map(x => x.trim()).filter(Boolean); }
function buildWords(j) {
  const f = j.fields;
  j.rows.forEach(r => {
    const o = {}; f.forEach((k, i) => o[k] = r[i]);
    o.id = String(o.id);
    const ans = new Set([o.w]); splitList(o.alt).forEach(x => ans.add(x));
    if (/\(s\)/.test(o.raw)) ans.add(o.w + 's');
    o.answers = [...ans].map(x => x.toLowerCase());
    W[o.id] = o; WLIST.push(o);
  });
  const add = (a, id) => { a = String(a).toLowerCase().trim(); if (a && !IDX.has(a)) IDX.set(a, id); };
  WLIST.forEach(o => o.answers.forEach(a => add(a, o.id)));
  WLIST.forEach(o => splitList(o.forms).forEach(a => add(a, o.id)));
}
function lookup(t) {
  t = t.toLowerCase().trim().replace(/\s+/g, ' ');
  if (IDX.has(t)) return IDX.get(t);
  const tries = [];
  if (t.endsWith('ies')) tries.push(t.slice(0, -3) + 'y');
  if (t.endsWith('es')) tries.push(t.slice(0, -2));
  if (t.endsWith('s')) tries.push(t.slice(0, -1));
  if (t.endsWith('ied')) tries.push(t.slice(0, -3) + 'y');
  if (t.endsWith('ed')) { tries.push(t.slice(0, -2)); tries.push(t.slice(0, -1)); }
  if (t.endsWith('ing')) { tries.push(t.slice(0, -3)); tries.push(t.slice(0, -3) + 'e'); }
  for (const x of tries) if (IDX.has(x)) return IDX.get(x);
  return null;
}
/** 取得字的完整資料（主字表或自訂字） */
function getWord(wid) {
  if (W[wid]) return W[wid];
  const p = DB.progress[wid] || {};
  const w = p.word || String(wid).replace(/^c-/, '');
  return { id: wid, w, zh: p.zh || '', pos: p.pos || '', lv: num(p.lv), ipa: p.ipa || '', forms: '', formsZh: '', ex1: p.ex1 || '', ex1zh: p.ex1zh || '', ex2: '', ex2zh: '', answers: [w.toLowerCase()], custom: true, note: p.note || '' };
}
function bookLessons(b) { const bk = TB.books[b]; return bk ? LESSON_ORDER.filter(l => bk[l]) : LESSON_ORDER.filter(l => /^L/.test(l)); }

/* ---------- 登入與資料 ---------- */
let AUTH = parseJSON(localStorage.getItem('vocab-auth'), {}) || {};
const DB = { progress: {}, daily: {}, tests: {}, settings: {} };
const dirty = { progress: new Set(), daily: new Set(), tests: new Set(), settings: new Set() };
let READY = false;

async function call(action, extra = {}) {
  if (DEMO) return demoCall(action, extra);
  const r = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, role: AUTH.role, pass: AUTH.pass }, extra)) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || '伺服器錯誤');
  return j;
}
function demoCall(action, extra) {
  const pw = { child: '1234', parent: '5678' };
  if (pw[AUTH.role] !== AUTH.pass) return Promise.reject(new Error('帳號或密碼錯誤'));
  const store = parseJSON(localStorage.getItem('vocab-demo-db'), null) || { progress: [], daily: [], tests: [], settings: {} };
  const keys = { progress: 'wid', daily: 'date', tests: 'id' };
  if (action === 'login') return Promise.resolve({ ok: true, role: AUTH.role });
  if (action === 'load') return Promise.resolve({ ok: true, data: JSON.parse(JSON.stringify(store)) });
  if (action === 'notify') { console.log('[通知家長]', extra.subject, extra.body); return Promise.resolve({ ok: true, sent: false }); }
  if (action === 'save') {
    if (AUTH.role !== 'child' && !parentOnlyCheckDow(extra.data)) return Promise.reject(new Error('家長帳號只能查看'));
    const d = extra.data;
    Object.keys(keys).forEach(k => (d[k] || []).forEach(row => {
      const flat = {}; Object.keys(row).forEach(c => flat[c] = (row[c] && typeof row[c] === 'object') ? JSON.stringify(row[c]) : row[c]);
      const i = store[k].findIndex(x => String(x[keys[k]]) === String(row[keys[k]]));
      if (i < 0) store[k].push(flat); else Object.assign(store[k][i], flat);
    }));
    Object.keys(d.settings || {}).forEach(k => { const v = d.settings[k]; store.settings[k] = (v && typeof v === 'object') ? JSON.stringify(v) : v; });
    localStorage.setItem('vocab-demo-db', JSON.stringify(store));
    return Promise.resolve({ ok: true });
  }
  return Promise.reject(new Error('unknown'));
}

function parentOnlyCheckDow(d) { return d && Object.keys(d).every(k => k === 'settings' || k === 'progress') && Object.keys(d.settings || {}).every(k => k === 'checkDow') && (d.progress || []).every(r => /^c-/.test(r.wid) && Object.keys(r).every(k => ['wid', 'zh', 'note'].includes(k))); }
function ingest(data) {
  (data.progress || []).forEach(r => {
    r.wid = String(r.wid); ['lv', 'box', 'right', 'wrong', 'ord'].forEach(k => r[k] = num(r[k]));
    DB.progress[r.wid] = r;
  });
  (data.daily || []).forEach(r => {
    ['newTarget', 'newWords', 'quizScore', 'quizTotal', 'reviewRight', 'reviewTotal', 'diagRight', 'diagTotal'].forEach(k => r[k] = num(r[k]));
    ['practiceDone', 'reviewDone', 'completed', 'quizDone'].forEach(k => r[k] = bool(r[k]));
    r.practiced = parseJSON(r.practiced, []);
    DB.daily[r.date] = r;
  });
  (data.tests || []).forEach(r => {
    ['spellScore', 'spellTotal', 'mcScore', 'mcTotal'].forEach(k => r[k] = num(r[k]));
    r.passed = bool(r.passed);
    r.wrongWords = parseJSON(r.wrongWords, []); r.paper = parseJSON(r.paper, {}); r.answers = parseJSON(r.answers, {});
    DB.tests[r.id] = r;
  });
  const s = data.settings || {};
  Object.keys(s).forEach(k => DB.settings[k] = parseJSON(s[k], s[k]));
}

let saveTimer = null, saving = false, syncState = 'ok';
function setSync(s) { syncState = s; const el = $('#sync'); if (el) el.outerHTML = syncBadge(); }
function syncBadge() {
  const m = { ok: ['已儲存', 'ok'], pending: ['等待儲存…', 'wait'], saving: ['儲存中…', 'wait'], error: ['儲存失敗，稍後重試', 'err'] }[syncState];
  return `<span id="sync" class="sync ${m[1]}">${DEMO ? '示範模式 · ' : ''}${m[0]}</span>`;
}
function scheduleSave(ms = 1200) {
  if (AUTH.role !== 'child') return;
  clearTimeout(saveTimer); saveTimer = setTimeout(flush, ms);
  if (syncState !== 'saving') setSync('pending');
}
function anyDirty() { return Object.values(dirty).some(s => s.size); }
async function flush() {
  if (saving) { scheduleSave(800); return; }
  if (!anyDirty()) { setSync('ok'); return; }
  const data = {}; const snap = {};
  ['progress', 'daily', 'tests'].forEach(k => { if (dirty[k].size) { snap[k] = [...dirty[k]]; data[k] = snap[k].map(id => DB[k][id]); dirty[k].clear(); } });
  if (dirty.settings.size) { snap.settings = [...dirty.settings]; data.settings = {}; snap.settings.forEach(k => data.settings[k] = DB.settings[k]); dirty.settings.clear(); }
  saving = true; setSync('saving');
  try { await call('save', { data }); setSync(anyDirty() ? 'pending' : 'ok'); if (anyDirty()) scheduleSave(300); }
  catch (e) { Object.keys(snap).forEach(k => snap[k].forEach(id => dirty[k].add(id))); setSync('error'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 10000); }
  finally { saving = false; }
}
window.addEventListener('beforeunload', e => { if (anyDirty() || saving) { flush(); e.preventDefault(); e.returnValue = ''; } });

function setP(row) { DB.progress[row.wid] = row; dirty.progress.add(row.wid); scheduleSave(); }
function patchP(wid, patch) { setP(Object.assign({}, DB.progress[wid], patch)); }
function dayRow(d = today()) { return DB.daily[d] || { date: d, practiced: [] }; }
function updDay(patch, d = today()) { DB.daily[d] = Object.assign({ practiced: [] }, dayRow(d), patch, { date: d }); dirty.daily.add(d); scheduleSave(); }
function setSetting(k, v) { DB.settings[k] = v; dirty.settings.add(k); scheduleSave(); }
const rows = () => Object.values(DB.progress);
function untouched(id) { const p = DB.progress[id]; return !p || p.status === 'removed'; }

/* ---------- 學習邏輯 ---------- */
function examActive() { const e = DB.settings.exam; return e && e.date && e.from && e.to && today() <= e.date ? e : null; }
function inRange(tag, e) { const n = tagNum(tag), a = tagNum(e.from), b = tagNum(e.to); return n !== null && n >= Math.min(a, b) && n <= Math.max(a, b); }
function newTarget(d = today()) { const r = weekResult(addDays(weekOf(d), -7)); return (r === 'failed' || r === 'missed') ? DAILY_TARGET / 2 : DAILY_TARGET; }
function todayNew(d = today()) { return rows().filter(p => p.added === d && NEW_SOURCES.includes(p.source) && p.status !== 'removed' && p.status !== 'queued').sort((a, b) => a.ord - b.ord); }
function queued() { return rows().filter(p => p.status === 'queued').sort((a, b) => a.ord - b.ord); }

function addNewWord(wid, source, tag, extra = {}) {
  const p = DB.progress[wid];
  if (p && !['known', 'removed', 'queued'].includes(p.status)) return { err: (p.status === 'new' && p.added === today()) ? '今天已經加過了' : '已經在學習中（不重複加入）' };
  const full = todayNew().length >= newTarget();
  const o = W[wid] || {};
  setP(Object.assign({ wid, word: o.w || extra.word, zh: o.zh || extra.zh || '', pos: o.pos || extra.pos || '', lv: o.lv || extra.lv || 0, source, tag: tag || '',
    status: full ? 'queued' : 'new', box: 0, due: '', added: full ? '' : today(), right: p ? p.right : 0, wrong: p ? p.wrong : 0, lastSeen: '', ord: Date.now() + Math.random(), note: extra.note || '' }));
  return { status: full ? 'queued' : 'new' };
}
function autoFill() {
  let need = newTarget() - todayNew().length; let n = 0;
  if (need <= 0) return 0;
  const e = examActive();
  for (const q of queued()) { if (need <= 0) break; if (e && !inRange(q.tag, e)) continue; patchP(q.wid, { status: 'new', added: today(), ord: Date.now() + n }); need--; n++; }
  if (!e) for (const lv of [4, 3, 5]) {
    for (const o of autoOrder()) { if (need <= 0) break; if (o.lv === lv && untouched(o.id)) { addNewWord(o.id, 'auto', ''); need--; n++; } }
  }
  return n;
}
let AUTO_ORDER = null;
/** 自動補字的固定隨機順序（避免一次背到一串字首相同的字） */
function autoOrder() {
  if (!AUTO_ORDER) { const h = s => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }; AUTO_ORDER = WLIST.slice().sort((a, b) => h('v1' + a.id) - h('v1' + b.id)); }
  return AUTO_ORDER;
}
function srsResult(wid, ok) {
  const p = DB.progress[wid]; if (!p) return;
  const t = today();
  let box = ok ? Math.min(num(p.box) + 1, 7) : 1;
  patchP(wid, { status: ok && p.status === 'known' ? 'known' : 'learning', box, due: addDays(t, ok ? INTERVALS[box] : 1), right: num(p.right) + (ok ? 1 : 0), wrong: num(p.wrong) + (ok ? 0 : 1), lastSeen: t });
}
function checkSpelling(wid, typed) { const t = String(typed || '').trim().toLowerCase().replace(/\s+/g, ' '); return !!t && getWord(wid).answers.includes(t); }
function diagPool(levels = [1, 2, 3, 4, 5]) { return WLIST.filter(o => levels.includes(o.lv) && untouched(o.id)); }
function diagQuestion(wid) {
  const o = W[wid];
  const others = shuffle(WLIST.filter(x => x.lv === o.lv && x.id !== o.id && x.zh && x.zh !== o.zh)).slice(0, 3).map(x => x.zh);
  const opts = shuffle([o.zh, ...others]);
  return { type: 'diag', wid, opts, ans: opts.indexOf(o.zh) };
}
function diagResult(wid, ok) {
  const o = W[wid]; const t = today();
  if (ok) setP({ wid, word: o.w, zh: o.zh, pos: o.pos, lv: o.lv, source: 'diag', tag: '', status: 'known', box: DIAG_OK_BOX, due: addDays(t, INTERVALS[DIAG_OK_BOX]), added: '', right: 1, wrong: 0, lastSeen: t, ord: Date.now(), note: '' });
  else setP({ wid, word: o.w, zh: o.zh, pos: o.pos, lv: o.lv, source: 'diag', tag: '', status: 'learning', box: 1, due: addDays(t, 1), added: t, right: 0, wrong: 1, lastSeen: t, ord: Date.now(), note: '' });
}
function dueList() {
  const t = today(), e = examActive();
  let due = rows().filter(p => (p.status === 'learning' || p.status === 'known') && p.due && p.due <= t && (!e || inRange(p.tag, e)));
  due.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box));
  if (e && due.length < 20) {
    const ids = new Set(due.map(p => p.wid));
    const more = rows().filter(p => (p.status === 'learning' || p.status === 'known') && !ids.has(p.wid) && inRange(p.tag, e) && p.lastSeen !== t).sort((a, b) => (a.lastSeen || '') < (b.lastSeen || '') ? -1 : 1);
    due = due.concat(more.slice(0, 20 - due.length));
  }
  return due;
}
function diagLeftToday() { return examActive() ? 0 : Math.max(0, DIAG_PER_DAY - num(dayRow().diagTotal)); }
function quizState() {
  const tn = todayNew();
  if (!tn.length) return examActive() ? 'na' : 'empty';
  return tn.some(p => p.status === 'new') ? 'todo' : 'done';
}
function recomputeCompleted() {
  const q = quizState(); const d = dayRow();
  const done = (q === 'done' || q === 'na') && !!d.reviewDone;
  if (done !== !!d.completed) updDay({ completed: done });
}

/* ---------- 每週驗收 ----------
 * 週 wk 的範圍 = wk..wk+6 學的新字；最早 wk+6（週最後一天）可考，預設 wk+7（驗收日），最晚 wk+13，過了就算沒過。 */
function attempts(wk) { return Object.values(DB.tests).filter(t => t.week === wk && t.date).sort((a, b) => a.id < b.id ? -1 : 1); }
function weekHasWords(wk) { const end = addDays(wk, 6); return rows().some(p => NEW_SOURCES.includes(p.source) && p.added >= wk && p.added <= end && p.status !== 'removed'); }
function weekResult(wk) {
  const a = attempts(wk);
  if (a.some(x => x.passed)) return 'passed';
  if (a.length >= 3) return 'failed';
  const expired = today() >= addDays(wk, 14);
  if (!a.length) return expired && weekHasWords(wk) ? 'missed' : 'none';
  return expired ? 'failed' : 'pending';
}
function weekScope(wk) {
  const end = addDays(wk, 6);
  let ids = rows().filter(p => NEW_SOURCES.includes(p.source) && p.added >= wk && p.added <= end && p.status !== 'removed').map(p => p.wid);
  const prev = addDays(wk, -7);
  if (weekResult(prev) === 'failed') { const a = attempts(prev); ids = ids.concat(a[a.length - 1].wrongWords || []); }
  return uniq(ids).filter(id => DB.progress[id]);
}
function activeCheckWeek() {
  const t = today(), cur = weekOf(t);
  const prev = addDays(cur, -7), r = weekResult(prev);
  if (r === 'pending' || (r === 'none' && weekHasWords(prev))) return prev;
  if (t === addDays(cur, 6) && weekHasWords(cur)) return cur; // 週最後一天可以提早考
  return null;
}
function canTakeTest(wk) {
  const a = attempts(wk);
  if (a.some(x => x.passed)) return { ok: false, why: '這週已經過關了！' };
  if (a.length >= 3) return { ok: false, why: '這週的正式考與兩次補考都考完了，錯字已排進下週。' };
  if (a.length && a[a.length - 1].date >= today()) return { ok: false, why: '補考要隔一天，明天再來。' };
  if (!weekScope(wk).length && !learnedIds().length) return { ok: false, why: '這週還沒有學新字，沒有東西可以驗收。' };
  return { ok: true, kind: a.length };
}
function learnedIds() { return rows().filter(p => p.status === 'learning').map(p => p.wid); }

function autoVocabQ(wid) {
  const o = W[wid]; if (!o) return null;
  const pk = posKey(o.pos);
  for (const k of shuffle([1, 2])) {
    const ex = o['ex' + k]; if (!ex) continue;
    const toks = ex.match(/[A-Za-z']+/g) || [];
    let form = null, tok = null; const base = o.w.toLowerCase();
    for (const t of toks) { const lt = t.toLowerCase(); if (lt === base) { form = 'base'; tok = t; break; } if (pk === 'n' && lt === plural(base)) { form = 'pl'; tok = t; break; } }
    if (!tok) continue;
    const cands = shuffle(WLIST.filter(x => x.id !== o.id && posKey(x.pos) === pk && Math.abs(x.lv - o.lv) <= 1 && x.lv >= 2 && /^[a-z]+$/.test(x.w) && x.zh !== o.zh)).slice(0, 3);
    if (cands.length < 3) continue;
    const conv = w => form === 'pl' ? plural(w) : w; const correct = tok.toLowerCase();
    const opts = shuffle([correct, ...cands.map(c => conv(c.w))]);
    const q = ex.replace(new RegExp('\\b' + tok + '\\b'), '______');
    return { t: 'auto', id: 'A' + wid + '-' + k, wid, q, opts, ans: opts.indexOf(correct),
      exp: `答案 ${correct}（${o.zh}）。${o['ex' + k + 'zh']}\n其他選項：` + cands.map(c => `${conv(c.w)}（${c.zh}）`).join('；') };
  }
  const cands = shuffle(WLIST.filter(x => x.id !== o.id && posKey(x.pos) === pk && Math.abs(x.lv - o.lv) <= 1 && x.zh !== o.zh)).slice(0, 3);
  const opts = shuffle([o.w, ...cands.map(c => c.w)]);
  return { t: 'mean', id: 'M' + wid, wid, q: `下列哪一個字的意思是「${o.zh}」（${o.pos}）？`, opts, ans: opts.indexOf(o.w), exp: `答案 ${o.w}。其他選項：` + cands.map(c => `${c.w}（${c.zh}）`).join('；') };
}
function makePaper(wk, qb = QB) {
  const a = attempts(wk);
  const usedQ = new Set(a.flatMap(x => [...(x.paper.vocab || []), ...(x.paper.pos || [])].map(q => q.id)).concat(a.map(x => x.paper.cloze && x.paper.cloze.id)));
  const usedSpell = new Set(a.flatMap(x => x.paper.spell || []));
  const scope = weekScope(wk), learned = learnedIds();
  const scopeSet = new Set(scope), learnedSet = new Set(learned);
  // 拼寫 10
  const rank = ids => shuffle(ids).sort((x, y) => (usedSpell.has(x) - usedSpell.has(y)) || (num(DB.progress[y].wrong) - num(DB.progress[x].wrong)));
  let spell = rank(scope).slice(0, 10);
  if (spell.length < 10) spell = spell.concat(rank(learned.filter(id => !spell.includes(id))).slice(0, 10 - spell.length));
  // 詞彙 12
  const vocab = []; const covered = new Set();
  const pushBank = set => { for (const q of shuffle(qb.vocab.filter(q => set.has(String(q.wid)) && !usedQ.has(q.id)))) { if (vocab.length >= 12) return; if (covered.has(String(q.wid))) continue; vocab.push(Object.assign({ t: 'bank' }, q, { wid: String(q.wid) })); covered.add(String(q.wid)); } };
  const pushAuto = ids => { for (const id of shuffle(ids)) { if (vocab.length >= 12) return; if (covered.has(id) || !W[id]) continue; const q = autoVocabQ(id); if (q) { vocab.push(q); covered.add(id); } } };
  pushBank(scopeSet); pushAuto(scope); pushBank(learnedSet); pushAuto(learned);
  // 詞性變化 4
  const pos = [];
  for (const set of [scopeSet, learnedSet]) for (const q of shuffle(qb.pos.filter(q => set.has(String(q.wid)) && !usedQ.has(q.id)))) { if (pos.length < 4 && !pos.some(x => x.id === q.id)) pos.push(Object.assign({}, q, { wid: String(q.wid) })); }
  // 文意選填 1 篇
  const pool = new Set([...scope, ...learned]);
  const arts = qb.cloze.map(c => ({ c, hit: c.wids.filter(w => w && pool.has(String(w))).length, used: usedQ.has(c.id) })).filter(x => x.hit > 0).sort((x, y) => (x.used - y.used) || (y.hit - x.hit));
  const cloze = arts.length ? arts[0].c : null;
  // 不足時以詞彙題補到 20 題
  const extraNeed = (4 - pos.length) + (cloze ? 0 : 4);
  const extra = [];
  if (extraNeed) {
    const pool2 = shuffle([...scope, ...learned]).filter(id => !covered.has(id) && W[id]);
    for (const id of pool2) { if (extra.length >= extraNeed) break; const q = autoVocabQ(id); if (q) { extra.push(q); covered.add(id); } }
  }
  return { spell, vocab: vocab.concat(extra), pos, cloze };
}
function paperTotal(p) { return p.vocab.length + p.pos.length + (p.cloze ? 4 : 0); }
function gradePaper(p, ans) {
  const wrong = []; let spellScore = 0, mcScore = 0; const res = {};
  p.spell.forEach((wid, i) => { const ok = checkSpelling(wid, ans['s' + i]); res['s' + i] = ok; if (ok) spellScore++; else wrong.push(wid); });
  p.vocab.forEach((q, i) => { const ok = String(ans['v' + i]) === String(q.ans); res['v' + i] = ok; if (ok) mcScore++; else if (q.wid) wrong.push(String(q.wid)); });
  p.pos.forEach((q, i) => { const t = String(ans['p' + i] || '').trim().toLowerCase(); const ok = q.ans.map(x => String(x).toLowerCase()).includes(t); res['p' + i] = ok; if (ok) mcScore++; else if (q.wid) wrong.push(String(q.wid)); });
  if (p.cloze) p.cloze.ans.forEach((a, i) => { const ok = String(ans['c' + i]) === String(a); res['c' + i] = ok; if (ok) mcScore++; else { const w = p.cloze.wids[a]; if (w) wrong.push(String(w)); } });
  const mcTotal = paperTotal(p);
  const spellPass = Math.ceil(p.spell.length * 0.8), mcPass = Math.ceil(mcTotal * 0.8);
  return { spellScore, spellTotal: p.spell.length, mcScore, mcTotal, passed: spellScore >= spellPass && mcScore >= mcPass, wrongWords: uniq(wrong).filter(id => DB.progress[id]), res };
}
function checkAlerts() {
  if (AUTH.role !== 'child') return;
  const cur = weekOf(today());
  const w1 = addDays(cur, -7), w2 = addDays(cur, -14);
  const bad = r => r === 'failed' || r === 'missed';
  for (const [a, b] of [[w1, w2], [addDays(w1, 7), w1]]) {
    if (bad(weekResult(a)) && bad(weekResult(b)) && !DB.settings['notified_' + a]) {
      setSetting('notified_' + a, today());
      call('notify', { subject: '單字日課：連續兩週驗收沒過', body: `${md(b)} 那週與 ${md(a)} 那週的每週驗收都沒有通過，請到家長週報查看錯字與分數。` }).catch(() => {});
    }
  }
}
function consecutiveFails() {
  const cur = weekOf(today()); const bad = r => r === 'failed' || r === 'missed';
  for (const a of [cur, addDays(cur, -7)]) { const b = addDays(a, -7); if (bad(weekResult(a)) && bad(weekResult(b))) return [b, a]; }
  return null;
}

/* ---------- 統計 ---------- */
function stats() {
  const r = rows();
  const learning = r.filter(p => p.status === 'learning').length;
  const known = r.filter(p => p.status === 'known').length;
  const l35 = r.filter(p => p.lv >= 3 && p.lv <= 5 && W[p.wid] && (p.status === 'learning' || p.status === 'known')).length;
  const t = today();
  const first = Object.keys(DB.daily).sort()[0] || t;
  const span = Math.max(7, Math.min(28, diffDays(first, t) + 1));
  const from = addDays(t, -span + 1);
  const recent = r.filter(p => p.lv >= 3 && p.lv <= 5 && W[p.wid] && ((p.status === 'learning' && p.added >= from) || (p.status === 'known' && p.lastSeen >= from))).length;
  const remaining = 3006 - l35;
  let finish = null;
  if (recent > 0) finish = addDays(t, Math.ceil(remaining / (recent / span)));
  return { learning, known, l35, remaining, finish, rate: recent / span, span };
}
function streak() { let d = today(), n = 0; if (!dayRow(d).completed) d = addDays(d, -1); while (dayRow(d).completed) { n++; d = addDays(d, -1); } return n; }
function ymLabel(s) { const d = parseYmd(s); return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'; }
