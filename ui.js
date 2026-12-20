'use strict';
/* 單字日課 — 畫面 */

const S = { screen: 'home', prac: null, rev: null, dg: null, test: null, inputMsg: null, parentWeek: null, loginRole: 'child', loginErr: '', confirmSubmit: false, toast: '' };

function speak(w) { try { const u = new SpeechSynthesisUtterance(w); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
function go(screen) { S.screen = screen; S.paperId = null; S.confirmSubmit = false; if (screen === 'review') startReview(); render(); }
function toast(msg) { S.toast = msg; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = ''; render(); }, 3500); }

/* ---------- 共用區塊 ---------- */
function header() {
  const nav = AUTH.role === 'child'
    ? [['home', '今日'], ['input', '輸入新字'], ['practice', '練習'], ['review', '複習'], ['diag', '診斷測驗'], ['exam', '段考設定'], ['test', '每週驗收']]
    : [['parent', '家長週報']];
  const e = examActive();
  const pill = e ? `<button class="pill" data-act="go" data-arg="exam">段考模式：${esc(tagLabel(e.from))}–${esc(tagLabel(e.to))}，剩 ${diffDays(today(), e.date)} 天</button>` : '';
  return `<header><div class="brand">單字日課</div><nav>${nav.map(([k, t]) => `<button class="nav ${S.screen === k ? 'on' : ''}" data-act="go" data-arg="${k}">${t}</button>`).join('')}</nav>
    ${pill}${AUTH.role === 'child' ? syncBadge() : '<span class="sync ok">家長（唯讀）</span>'}<button class="nav" data-act="logout">登出</button></header>`;
}
function maskText(text, o) {
  const base = o.w.toLowerCase(), stem = base.replace(/(e|y)$/, '');
  return esc(text).replace(/[A-Za-z']+/g, t => { const l = t.toLowerCase(); return (o.answers.includes(l) || (stem.length >= 3 && l.startsWith(stem) && l.length <= base.length + 4)) ? '<span class="uline">' + '＿'.repeat(Math.min(6, Math.max(3, Math.round(t.length / 2)))) + '</span>' : t; });
}
/** 拼寫中：右欄變淡、看不到拼法 */
function maskedPanel(wid) {
  const o = getWord(wid);
  return `<div class="wp masked"><div class="wp-head"><div class="wp-word uline-box">＿ ＿ ＿</div><button class="btn ghost icon" data-act="speak" data-arg="${esc(o.w)}" aria-label="播放發音">🔊</button></div>
    <div class="muted">${o.lv ? '第 ' + o.lv + ' 級' : ''}</div>
    <div class="wp-zh"><span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}</div>
    ${o.ex1 ? `<div class="lbl">例句</div><div class="ex">${maskText(o.ex1, o)}<div class="muted">${esc(o.ex1zh)}</div></div>` : ''}
    ${o.ex2 ? `<div class="ex">${maskText(o.ex2, o)}<div class="muted">${esc(o.ex2zh)}</div></div>` : ''}
    <div class="note">拼寫中：例句裡的字已遮住，變化形先收起來。</div></div>`;
}
function blankPanel(msg) { return `<div class="wp masked"><div class="note" style="margin-top:0">${msg}</div></div>`; }
function wordPanel(wid, opts = {}) {
  if (!wid) return '';
  const o = getWord(wid);
  const p = DB.progress[wid];
  return `<div class="wp-head"><div class="wp-word">${esc(o.w)}</div><button class="btn ghost icon" data-act="speak" data-arg="${esc(o.w)}" aria-label="播放發音">🔊</button></div>
    <div class="muted">${o.ipa ? esc(o.ipa) + ' · ' : ''}${o.lv ? '第 ' + o.lv + ' 級' : (o.custom ? '自訂字（詞彙表外）' : '')}${p && p.tag ? ' · ' + esc(tagLabel(p.tag)) : ''}</div>
    <div class="wp-zh"><span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}</div>
    ${o.note ? `<div class="muted">${esc(o.note)}</div>` : ''}
    ${o.forms ? `<div class="lbl">變化形</div><div>${esc(o.forms)}${o.formsZh ? `<div class="muted">${esc(o.formsZh)}</div>` : ''}</div>` : ''}
    ${o.ex1 ? `<div class="lbl">例句</div><div class="ex">${esc(o.ex1)}<div class="muted">${esc(o.ex1zh)}</div></div>` : ''}
    ${o.ex2 ? `<div class="ex">${esc(o.ex2)}<div class="muted">${esc(o.ex2zh)}</div></div>` : ''}
    ${opts.foot ? `<div class="note">${opts.foot}</div>` : ''}`;
}
function tasksPanel() {
  const tn = todayNew(), d = dayRow(), tgt = newTarget(), q = quizState();
  const practiced = new Set(d.practiced || []);
  const nPr = tn.filter(p => practiced.has(p.wid) || p.status !== 'new').length;
  const due = dueList().length, dl = diagLeftToday();
  const items = [
    { title: '輸入今天的新字', sub: `${tn.length} / ${tgt}${examActive() ? '（段考期間不自動補字）' : ''}`, done: tn.length >= tgt, go: 'input' },
    { title: '背誦練習', sub: `${tn.length} 個字`, done: quizState() === 'done', go: 'practice' },
    { title: '小測驗', sub: q === 'done' ? `答對 ${d.quizScore} / ${d.quizTotal}` : q === 'na' ? '段考期間沒有新字' : '還沒考', done: q === 'done', go: 'practice' },
    { title: '複習到期字', sub: d.reviewDone ? `完成 · 答對 ${d.reviewRight}/${d.reviewTotal}` : `${due} 個${dl ? ' · 含診斷字 ' + dl : ''}`, done: !!d.reviewDone, go: 'review' }
  ];
  const wk = activeCheckWeek();
  if (wk) { const r = weekResult(wk); items.push({ title: '每週驗收', sub: r === 'passed' ? '已過關' : attempts(wk).length ? '待補考' : today() === addDays(wk, 7) ? '今天是驗收日' : today() < addDays(wk, 7) ? '可以提早考' : '還沒考，最晚 ' + md(addDays(wk, 13)), done: r === 'passed', go: 'test' }); }
  return `<div class="lbl pad">今日任務 · ${mdw(today())}</div>
    ${items.map((t, i) => `<button class="task ${S.screen === t.go ? 'on' : ''}" data-act="go" data-arg="${t.go}"><span class="num ${t.done ? 'done' : ''}">${t.done ? '✓' : i + 1}</span><span><b>${t.title}</b><small>${esc(t.sub)}</small></span></button>`).join('')}
    ${['practice', 'review', 'diag'].includes(S.screen) ? '' : `<div class="lbl pad" style="margin-top:12px">今天的 ${tn.length} 個字</div>
    <div class="chips">${tn.map(p => `<span class="chip ${practiced.has(p.wid) || p.status !== 'new' ? 'ok' : ''}">${esc(p.word)}</span>`).join('') || '<span class="muted">還沒輸入</span>'}</div>`}
    ${dayRow().completed ? '<div class="note ok">今天的任務都完成了！</div>' : ''}`;
}

/* ---------- 登入 ---------- */
function loginView() {
  return `<div class="login"><div class="card">
    <h1>單字日課</h1>
    <div class="seg">${[['child', '孩子'], ['parent', '家長']].map(([k, t]) => `<button class="${S.loginRole === k ? 'on' : ''}" data-act="loginRole" data-arg="${k}">${t}</button>`).join('')}</div>
    <form data-submit="login"><label class="lbl" for="pw">密碼</label><input id="pw" name="pw" type="password" autofocus autocomplete="current-password">
    <button class="btn" style="width:100%;margin-top:14px">登入</button></form>
    ${S.loginErr ? `<div class="msg err">${esc(S.loginErr)}</div>` : ''}
    ${DEMO ? '<div class="note">示範模式（還沒接 Google 試算表）：孩子 1234、家長 5678。資料只存在這台電腦的瀏覽器。</div>' : ''}
  </div></div>`;
}

/* ---------- 今日 ---------- */
function homeView() {
  const st = stats(), wk = weekOf(today());
  const days = [...Array(7)].map((_, i) => addDays(wk, i));
  const defDay = addDays(wk, 7);
  const cw = activeCheckWeek();
  const main = `<h2>今天 ${mdw(today())}</h2>
    <div class="kpis">
      <div class="kpi"><b>${st.learning}</b><span>學習中的字</span></div>
      <div class="kpi"><b>${st.known}</b><span>診斷答對</span></div>
      <div class="kpi"><b>${streak()}</b><span>連續完成天數</span></div>
      <div class="kpi"><b>${st.l35} / 3006</b><span>第 3–5 級進度</span></div>
    </div>
    <div class="bar"><i style="width:${(st.l35 / 3006 * 100).toFixed(1)}%"></i></div>
    <div class="muted">目標：${ymLabel(GOAL_DATE)}（高二上）背完第 3–5 級。${st.finish ? `照最近的速度，預計 ${ymLabel(st.finish)} 完成。` : ''}</div>
    <div class="steps">
      <button class="btn" data-act="go" data-arg="input">1. 輸入今天的新字</button>
      <button class="btn" data-act="go" data-arg="practice">2–3. 背誦與小測驗</button>
      <button class="btn" data-act="go" data-arg="review">4. 複習</button>
      ${cw ? `<button class="btn dark" data-act="go" data-arg="test">每週驗收</button>` : ''}
    </div>`;
  const right = `<div class="lbl">本週</div>
    <div class="week">${days.map(d => `<div class="day ${dayRow(d).completed ? 'done' : ''} ${d === today() ? 'today' : ''}"><small>${WD[dow(d)]}</small>${md(d)}</div>`).join('')}</div>
    <div class="lbl">每週驗收</div><div>${cw ? (weekResult(cw) === 'passed' ? '這週已過關 🎉' : (today() >= addDays(cw, 7) ? '今天可以考，去「每週驗收」' : '今天可以提早考，或等到 ' + mdw(addDays(cw, 7)))) : `預設 ${mdw(defDay)}（最早 ${md(addDays(wk, 6))} 可以提早考）`}</div>
    <div class="lbl">段考</div><div>${examActive() ? esc(tagLabel(DB.settings.exam.from)) + ' – ' + esc(tagLabel(DB.settings.exam.to)) + '，' + md(DB.settings.exam.date) + ' 考' : '沒有設定（到「段考設定」設定範圍）'}</div>
    ${newTarget() < DAILY_TARGET ? '<div class="note warn">上週驗收沒過，這週每天新字減半（6 個），先把錯字複習好。</div>' : ''}`;
  return { main, right };
}

/* ---------- 輸入新字 ---------- */
function inputView() {
  const b = String(DB.settings.lastBook || '1'), l = DB.settings.lastLesson || 'L1';
  const lessons = bookLessons(b);
  const lessonList = (TB.books[b] || {})[l];
  const tn = todayNew(), tgt = newTarget(), qd = queued();
  const tag = `B${b}-${l}`;
  const m = S.inputMsg;
  const addedSet = new Set(rows().filter(p => p.status !== 'removed').map(p => p.wid));
  const main = `<div class="row between"><h2>輸入今天學校教的字</h2><div class="muted">${tn.length} / ${tgt}</div></div>
    <div class="row">
      <label class="muted">課本</label>
      <select data-change="setBook">${[1, 2, 3, 4, 5, 6].map(i => `<option value="${i}" ${String(i) === b ? 'selected' : ''}>${BOOK_ZH[i]}</option>`).join('')}</select>
      <select data-change="setLesson">${lessons.map(x => `<option value="${x}" ${x === l ? 'selected' : ''}>${lessonLabel(x)}</option>`).join('')}</select>
      <span class="muted">系統會記住，下次直接用這一課</span>
    </div>
    <form data-submit="addWord" class="row"><input name="w" class="big-input" placeholder="打一個英文字，按 Enter" autocomplete="off" spellcheck="false" autocapitalize="off" autofocus><button class="btn">加入</button></form>
    ${m ? `<div class="msg ${m.kind}">${m.html}</div>` : ''}
    ${m && m.kind === 'custom' ? `<form data-submit="addCustom" class="row"><input type="hidden" name="w" value="${esc(m.word)}"><input name="zh" placeholder="中文意思（必填）" value="${esc(m.look ? m.look.zh : '')}" required><input name="pos" placeholder="詞性，例如 n." value="${esc(m.look ? m.look.pos : '')}" style="width:120px"><button class="btn">${m.look ? '確認加入' : '加成自訂字'}</button></form>
      ${m.look && m.look.ex ? `<div class="muted">例句：${esc(m.look.ex)}<br>${esc(m.look.exZh)}</div>` : ''}` : ''}
    ${tn.length < tgt ? `<div class="row"><button class="btn ghost" data-act="autoFill">${examActive() ? '從待學字補入' : `今天學校沒教那麼多：自動補滿 ${tgt - tn.length} 個（${qd.length ? '先用待學字，再' : ''}依第 4→3→5 級）`}</button></div>` : ''}
    ${qd.length ? `<div class="muted">另有 ${qd.length} 個字排在「待學」，之後幾天會先用它們補。</div>` : ''}
    <div class="lbl">今天的新字</div>
    <table class="tbl"><tbody>${tn.map(p => `<tr><td><b>${esc(p.word)}</b></td><td class="muted">${esc(p.pos)}</td><td>${esc(p.zh)}</td><td class="muted">${p.source === 'auto' ? '自動補' : esc(tagLabel(p.tag))}</td>
      <td>${p.status === 'new' && !(dayRow().practiced || []).includes(p.wid) ? `<button class="link" data-act="removeWord" data-arg="${esc(p.wid)}">移除</button>` : ''}</td></tr>`).join('') || '<tr><td class="muted">還沒有</td></tr>'}</tbody></table>
    ${lessonList ? `<div class="lbl">${BOOK_ZH[b]} ${lessonLabel(l)} 的字表（點一下就加入）</div>
      <div class="chips">${lessonList.map((it, i) => { const id = it.wid || 'c-' + it.w.toLowerCase(); const has = addedSet.has(id); return `<button class="chip ${has ? 'ok' : ''}" ${has ? 'disabled' : ''} data-act="addLesson" data-arg="${i}" title="${esc(it.zh)}">${esc(it.w)}</button>`; }).join('')}</div>` : `<div class="muted">這一冊還沒有匯入課本字表，打字時會改用詞彙表比對。</div>`}`;
  const last = m && m.wid;
  return { main, right: last ? wordPanel(last) : `<div class="muted">加入的字會在這裡顯示中文、例句和發音。</div>` };
}
function lessonTag() { return `B${DB.settings.lastBook || 1}-${DB.settings.lastLesson || 'L1'}`; }
function examBlock(tag) { const e = examActive(); return e && !inRange(tag, e) ? `段考期間只加入範圍內（${tagLabel(e.from)}–${tagLabel(e.to)}）的字。要加別課的字，請先到「段考設定」修改範圍。` : null; }
function resultMsg(r, wid, extra = '') {
  const o = getWord(wid);
  if (r.err) return { kind: 'warn', wid, html: `<b>${esc(o.w)}</b>：${esc(r.err)}` };
  return { kind: 'ok', wid, html: `已加入 <b>${esc(o.w)}</b> ${esc(o.pos)} ${esc(o.zh)}${r.status === 'queued' ? '（今天已滿，排到待學，之後幾天會用到）' : ''}${extra}` };
}
function addLessonItem(it, tag) {
  if (it.wid) return { r: addNewWord(it.wid, 'school', tag), wid: it.wid };
  const wid = 'c-' + it.w.toLowerCase();
  const r = addNewWord(wid, 'custom', tag, { word: it.w, zh: it.zh, pos: it.pos, lv: it.lv || 0, note: it.root ? `字根 ${it.root} 在詞彙表裡` : '詞彙表外的字' });
  if (!r.err && !DEMO && !DB.progress[wid].ex1) {
    // 課本表外字有中文但沒例句：背景補一個例句
    call('lookup', { word: it.w, exampleOnly: true }).then(res => { const e = res.entry || {}; if (e.ex && DB.progress[wid]) { patchP(wid, { ex1: e.ex, ex1zh: e.exZh || '', ipa: e.ipa || '' }); render(); } }).catch(() => {});
  }
  return { r, wid };
}

/* ---------- 背誦練習與小測驗 ---------- */
/** 拼寫區：固定版面，答案只在輸入框下方固定位置淡入 */
function spellStage(o, c) {
  const ph = c.phase;
  const input = ph === 'look' ? `<button class="btn wide" data-act="${c.lookAct}" autofocus>遮起來，我來拼（Enter）</button>`
    : ph === 'type' ? `<form data-submit="${c.form}" class="spellform"><input name="t" class="spell" autocomplete="off" spellcheck="false" autocapitalize="off" autofocus placeholder="打字後按 Enter"></form>`
    : `<input class="spell ${ph === 'right' ? 'is-ok' : 'is-bad'}" value="${esc(c.typed)}" disabled>`;
  let fb = '';
  if (ph === 'type') fb = `<div class="muted">按 Enter 對答案</div>`;
  else if (ph === 'right') fb = `<div class="fb fade ok">✓ 答對了　<b>${esc(o.w)}</b>${c.after ? '<small>' + c.after + '</small>' : ''}</div><div class="row">${c.buttons}</div>`;
  else if (ph === 'wrong') fb = `<div class="fb fade bad">正確答案　<b>${esc(o.w)}</b>${c.after ? '<small>' + c.after + '</small>' : ''}</div><div class="row">${c.buttons}</div>`;
  return `<div class="stage fixed">
    <div class="slot-word">${ph === 'look' ? esc(o.w) : ''}</div>
    <div class="zh2"><span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}</div>
    <div class="slot-hint muted">${ph !== 'look' && c.hint ? esc(c.hint) : ''}</div>
    <div class="slot-input">${input}</div>
    <div class="slot-fb">${fb}</div>
  </div>`;
}
function dots(n, cur, okSet, act) {
  return `<div class="dots">${[...Array(n)].map((_, i) => `<${act ? 'button' : 'span'} class="dot ${okSet.has(i) ? 'ok' : ''} ${i === cur ? 'cur' : ''}" ${act ? `data-act="${act}" data-arg="${i}"` : ''}>${i + 1}</${act ? 'button' : 'span'}>`).join('')}</div>`;
}
function practiceView() {
  const tn = todayNew();
  if (!tn.length) return { main: `<div class="empty"><h2>今天還沒有新字</h2><button class="btn" data-act="go" data-arg="input">先去輸入新字</button></div>` };
  const P = S.prac || (S.prac = { i: 0, phase: 'look', quiz: false });
  if (P.quiz) return quizView(P);
  P.i = Math.min(P.i, tn.length - 1);
  const p = tn[P.i], o = getWord(p.wid);
  const n = tn.length;
  const nav = `<button class="btn ghost" data-act="pracMove" data-arg="-1" ${P.i === 0 ? 'disabled' : ''}>◀ 上一個</button>`;
  const navR = `<button class="btn ghost" data-act="pracMove" data-arg="1" ${P.i === n - 1 ? 'disabled' : ''}>下一個 ▶</button>`;
  const quizBtn = quizState() === 'todo' ? `<button class="btn dark" data-act="startQuiz">有把握了，開始小測驗</button>`
    : `<span class="muted">小測驗已完成（第一次答對 ${dayRow().quizScore}/${dayRow().quizTotal}）</span><button class="btn ghost" data-act="quizAgain">再做一次小測驗</button>`;
  const flipBtn = `<button class="btn ghost" data-act="flip">${P.mode === 'B' ? '↺ 翻回背誦' : '↻ 翻面（卡片模式）'}</button>`;
  let stage, right;
  if (P.mode === 'B') {
    const showEn = P.show === 'en';
    const front = showEn ? `<div class="card-big">${esc(o.w)}</div>` : `<div class="card-zh">${esc(o.zh)}</div><div class="muted">${esc(o.pos)}</div>`;
    const ans = showEn ? `<span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}` : `<b>${esc(o.w)}</b>`;
    stage = `<div class="stage fixed card ${P.flipAnim ? 'flip-in' : ''}">
      <div class="segctl ${P.segAnim ? 'anim' : ''}" role="radiogroup" aria-label="卡片正面" data-v="${P.show || 'zh'}"><span class="thumb"></span>${[['zh', '顯示中文'], ['en', '顯示英文']].map(([k, t]) => `<button role="radio" aria-checked="${(P.show || 'zh') === k}" data-act="cardShow" data-arg="${k}">${t}</button>`).join('')}</div>
      <div class="card-front">${front}</div>
      <div class="reveal"><span class="reveal-hint">滑鼠移上來（平板長按）看答案</span><span class="reveal-ans">${ans}</span></div>
      <div class="row">${nav}${navR}</div></div>`;
    right = blankPanel('卡片模式：答案只在答案區顯示。');
  } else {
    const cover = P.phase !== 'look';
    const ph = P.phase;
    const top = cover
      ? (ph === 'type' ? `<form data-submit="pracCheck" class="spellform"><input name="t" class="spell" autocomplete="off" spellcheck="false" autocapitalize="off" autofocus placeholder="憑記憶打出英文，按 Enter"></form>`
        : `<input class="spell ${ph === 'right' ? 'is-ok' : 'is-bad'}" value="${esc(P.typed)}" disabled>`)
      : `<div class="slot-word xl">${esc(o.w)}</div>`;
    const fb = !cover ? `<div class="muted">← → 方向鍵也可以換字</div>`
      : ph === 'type' ? `<div class="muted">提示：${esc(hintOf(o.w))}</div>`
      : ph === 'right' ? `<div class="fb fade ok">✓ 答對了　<b>${esc(o.w)}</b></div>`
      : `<div class="fb fade bad">正確答案　<b>${esc(o.w)}</b></div>`;
    const mid = ph === 'wrong' ? `<button class="btn ghost" data-act="pracRetry">再拼一次</button>` : '';
    stage = `<div class="stage fixed p2 ${P.flipAnim ? 'flip-in' : ''}">
      <div class="p2-top">${top}</div>
      <div class="p2-zh"><span class="zh2"><span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}</span><button class="btn ghost icon" data-act="speak" data-arg="${esc(o.w)}" aria-label="播放發音">🔊</button></div>
      <div class="p2-nav">${nav}${mid}${(ph === 'right' || ph === 'wrong' ? navR.replace('btn ghost', 'btn').replace('data-act', 'autofocus data-act') : navR)}</div>
      <div class="p2-fb">${fb}</div></div>`;
    right = P.phase === 'look' ? wordPanel(p.wid, { foot: '按「遮起來」之後，這一欄會變淡、遮住拼法。' }) : P.phase === 'type' ? maskedPanel(p.wid) : wordPanel(p.wid);
  }
  P.flipAnim = false; P.segAnim = false;
  const coverBtn = P.mode === 'B' ? '' : P.phase === 'look' ? `<button class="btn" data-act="hide" ${P.phase === 'look' ? 'autofocus' : ''}>遮起來，我來拼</button>` : `<button class="btn ghost" data-act="pracBack">打開，看字</button>`;
  const main = `<div class="row between"><div class="muted">背誦練習 · 第 ${P.i + 1} / ${n} 個字</div><div class="row nowrap">${coverBtn}${flipBtn}</div></div>
    ${dots(n, P.i, new Set(), 'pracGo')}
    ${stage}
    <div class="row between"><div class="muted">${P.mode === 'B' ? '先想答案，再看答案區。' : '看字 → 遮起來 → 憑記憶拼'}</div><div class="row">${quizBtn}</div></div>`;
  return { main, right };
}
function quizView(P) {
  if (P.qi >= P.qlist.length) {
    const wrong = P.qwrong;
    return { main: `<div class="empty"><h2>小測驗完成：答對 ${P.qscore} / ${P.qlist.length}</h2>
      ${wrong.length ? `<div>答錯的字：${wrong.map(w => `<b>${esc(getWord(w).w)}</b>`).join('、')}（明天會排進複習）</div><button class="btn ghost" data-act="quizRetryWrong">再練一次答錯的</button>` : '<div>全對，太棒了！</div>'}
      <div class="row"><button class="btn ghost" data-act="quizAgain">再做一次（不計分）</button><button class="btn" data-act="go" data-arg="review">去複習</button></div></div>` };
  }
  const wid = P.qlist[P.qi], o = getWord(wid);
  const stage = spellStage(o, { phase: P.phase, form: 'quizCheck', typed: P.typed, hint: '（小測驗沒有提示）', buttons: `<button class="btn" data-act="quizNext" autofocus>下一題（Enter）</button>` });
  const okSet = new Set(P.qresults ? P.qresults.map((r, i) => r ? i : -1) : []);
  return { main: `<div class="quizbar"><b>${P.retry ? '小測驗（再做一次，不計分）' : '小測驗 · 看中文和詞性，拼出英文'}</b><span>第 ${P.qi + 1} / ${P.qlist.length} 題 · 答對 ${P.qscore}</span></div>
    ${dots(P.qlist.length, P.qi, okSet, null)}
    ${stage}<div class="row between"><div class="muted">${P.retry ? '這一輪不計分。' : '小測驗答錯的字，明天會再排進複習。'}</div><button class="btn ghost" data-act="endQuiz">回到練習</button></div>`,
    right: P.phase === 'type' ? blankPanel('小測驗中不顯示提示和例句。') : wordPanel(wid) };
}

/* ---------- 複習（含診斷字）與診斷測驗 ---------- */
function startReview() {
  const items = dueList().map(p => ({ type: 'srs', wid: p.wid }));
  const n = diagLeftToday();
  if (n) {
    const pool = diagPool().slice(0, 300);
    const picks = shuffle(pool).slice(0, n).map(o => diagQuestion(o.id));
    picks.forEach((q, k) => items.splice(Math.min(items.length, Math.round((k + 1) * (items.length + 1) / (n + 1))), 0, q));
  }
  S.rev = { items, i: 0, phase: 'ask', right: 0 };
  if (!items.length && !dayRow().reviewDone) { updDay({ reviewDone: true }); recomputeCompleted(); }
}
function itemStage(it, R, prefix) {
  const o = getWord(it.wid);
  if (it.type === 'diag') {
    if (R.phase === 'ask') return `<div class="tag">診斷字 · 選出中文意思</div><div class="big">${esc(o.w)}</div><button class="btn ghost icon" data-act="speak" data-arg="${esc(o.w)}">🔊</button>
      <div class="opts">${it.opts.map((z, i) => `<button class="opt" data-act="${prefix}Diag" data-arg="${i}">${i + 1}. ${esc(z)}</button>`).join('')}<button class="opt muted" data-act="${prefix}Diag" data-arg="-1">不知道</button></div>`;
    return `${R.phase === 'right' ? '<div class="ok-mark">✓</div><div>答對了！改天再複習</div>' : `<div class="warn-t">${R.choice < 0 ? '不知道' : '答錯'}</div><div>這個字明天再練一次</div>`}
      <div class="big">${esc(o.w)}</div><div class="zh">${esc(o.pos)} ${esc(o.zh)}</div><button class="btn" data-act="${prefix}Next" autofocus>下一個（Enter）</button>`;
  }
  return spellStage(o, { phase: R.phase === 'ask' ? 'type' : R.phase, form: prefix + 'Check', typed: R.typed,
    after: R.phase === 'right' ? '改天再複習' : R.phase === 'wrong' ? '這個字明天再練一次' : '',
    buttons: `<button class="btn" data-act="${prefix}Next" autofocus>下一個（Enter）</button>` });
}
function reviewView() {
  if (!S.rev) startReview();
  const R = S.rev;
  if (R.i >= R.items.length) {
    const e = examActive();
    return { main: `<div class="empty"><h2>${R.items.length ? `複習完成：答對 ${R.right} / ${R.items.length}` : '今天沒有到期要複習的字'}</h2>
      <div class="muted">${e ? '段考期間只複習範圍內的字。' : '答對的字會隔久一點再出現；答錯的明天再練。'}</div>
      <button class="btn" data-act="go" data-arg="home">回今日</button>${R.items.length ? '' : '<button class="btn ghost" data-act="go" data-arg="diag">做一回診斷測驗</button>'}</div>` };
  }
  const it = R.items[R.i];
  const nDiag = R.items.filter(x => x.type === 'diag').length;
  return { main: `<div class="row between"><div class="muted">複習 · 第 ${R.i + 1} / ${R.items.length} · 答對 ${R.right}</div><div class="muted">到期字 ${R.items.length - nDiag} · 診斷字 ${nDiag}</div></div>
    ${it.type === 'diag' ? `<div class="stage fixed">${itemStage(it, R, 'rev')}</div>` : itemStage(it, R, 'rev')}`,
    right: R.phase === 'ask' ? blankPanel('答完才會顯示例句與發音。') : wordPanel(it.wid) };
}
function diagView() {
  const D = S.dg;
  if (!D || D.done) {
    const lv = D ? D.levels : [1, 2];
    const counts = [1, 2, 3, 4, 5].map(l => { const all = WLIST.filter(o => o.lv === l).length; const left = diagPool([l]).length; return { l, done: all - left, all }; });
    return { main: `<h2>診斷測驗</h2><div class="muted">看英文選中文。答對的字 14 天後再考一次，之後隔 1、3、6 個月；答錯或不知道的字明天開始練。一回 ${DIAG_SESSION} 題。</div>
      ${D && D.done ? `<div class="msg ok">這一回答對 ${D.right} / ${D.items.length}。</div>` : ''}
      <div class="lbl">要診斷哪些級別</div>
      <div class="row">${counts.map(c => `<label class="check"><input type="checkbox" data-lv="${c.l}" ${lv.includes(c.l) ? 'checked' : ''}> 第 ${c.l} 級 <small class="muted">已處理 ${c.done}/${c.all}</small></label>`).join('')}</div>
      <button class="btn" data-act="startDiag">開始一回</button>` };
  }
  const it = D.items[D.i];
  return { main: `<div class="quizbar"><b>診斷測驗</b><span>第 ${D.i + 1} / ${D.items.length} 題 · 答對 ${D.right}</span></div><div class="stage fixed">${itemStage(it, D, 'dg')}</div>`,
    right: D.phase === 'ask' ? blankPanel('答完才會顯示例句與發音。') : wordPanel(it.wid) };
}

/* ---------- 段考設定 ---------- */
function examView() {
  const e = DB.settings.exam || {}; const act = examActive();
  const sel = (name, val) => {
    const m = /^B(\d)-(\w+)$/.exec(val || '') || [0, '1', 'L1'];
    return `<select name="${name}b">${[1, 2, 3, 4, 5, 6].map(i => `<option value="${i}" ${String(i) === m[1] ? 'selected' : ''}>${BOOK_ZH[i]}</option>`).join('')}</select>
      <select name="${name}l">${LESSON_ORDER.map(x => `<option value="${x}" ${x === m[2] ? 'selected' : ''}>${lessonLabel(x)}</option>`).join('')}</select>`;
  };
  let inRangeHtml = '';
  if (act) {
    const entered = rows().filter(p => p.status !== 'removed' && inRange(p.tag, act));
    const enteredIds = new Set(entered.map(p => p.wid));
    const missing = [];
    Object.keys(TB.books).forEach(b => Object.keys(TB.books[b]).forEach(l => { const tag = `B${b}-${l}`; if (inRange(tag, act)) TB.books[b][l].forEach(it => { const id = it.wid || 'c-' + it.w.toLowerCase(); if (!enteredIds.has(id)) missing.push(it.w); }); }));
    inRangeHtml = `<div class="lbl">範圍內已輸入 ${entered.length} 個字</div><div class="chips">${entered.map(p => `<span class="chip ${p.status === 'learning' ? 'ok' : ''}">${esc(p.word)}</span>`).join('')}</div>
      ${missing.length ? `<div class="lbl">課本字表裡、還沒輸入的 ${missing.length} 個字</div><div class="chips">${uniq(missing).map(w => `<span class="chip">${esc(w)}</span>`).join('')}</div><div class="muted">要背這些字，到「輸入新字」選那一課點一下即可。</div>` : ''}`;
  }
  return { main: `<h2>段考設定</h2>
    <div class="muted">設定段考範圍與日期。到考試那天以前，複習只出範圍內的字、不自動補第 4/3/5 級的字、不混診斷字；過了考試日自動解除。</div>
    <form data-submit="saveExam" class="form">
      <div class="row"><span class="w80">從</span>${sel('from', e.from)}</div>
      <div class="row"><span class="w80">到</span>${sel('to', e.to)}</div>
      <div class="row"><span class="w80">考試日期</span><input type="date" name="date" value="${esc(e.date || '')}" required></div>
      <div class="row"><button class="btn">儲存段考範圍</button>${act ? '<button type="button" class="btn ghost" data-act="clearExam">取消段考模式</button>' : ''}</div>
    </form>
    ${act ? `<div class="msg ok">段考模式進行中：${esc(tagLabel(act.from))} – ${esc(tagLabel(act.to))}，${mdw(act.date)} 考，剩 ${diffDays(today(), act.date)} 天。</div>` : '<div class="msg">目前沒有段考模式。</div>'}
    ${inRangeHtml}` };
}

/* ---------- 每週驗收 ---------- */
function loadDraft() { const d = parseJSON(localStorage.getItem('vocab-paper'), null); return d; }
function saveDraft() { if (S.test && !S.test.result) localStorage.setItem('vocab-paper', JSON.stringify({ wk: S.test.wk, kind: S.test.kind, paper: S.test.paper, ans: S.test.ans, stage: S.test.stage || 'spell' })); }
function testView() {
  const wk = activeCheckWeek();
  if (S.test && S.test.result) return testResultView(S.test);
  if (!S.test && wk) { const d = loadDraft(); if (d && d.wk === wk && d.kind === attempts(wk).length) S.test = Object.assign({ ans: {} }, d); }
  if (S.test && S.test.wk === wk) return paperView(S.test);
  const hist = testHistory();
  if (!wk) {
    const w0 = weekOf(today());
    return { main: `<h2>每週驗收</h2><div class="msg">這週（${md(w0)}–${md(addDays(w0, 6))}）學的新字，預設 ${mdw(addDays(w0, 7))} 驗收；最早 ${mdw(addDays(w0, 6))} 可以提早考，沒空的話最晚到 ${mdw(addDays(w0, 13))}。</div>
      <div class="muted">拼寫 10 題＋題組 20 題（詞彙題 12、詞性變化 4、迷你文意選填一篇 4 空），兩部分各要答對八成才過關。沒過可以隔天補考，最多兩次。</div>${hist}` };
  }
  const c = canTakeTest(wk), a = attempts(wk), scope = weekScope(wk);
  return { main: `<h2>每週驗收 · ${md(wk)}–${md(addDays(wk, 6))} 這週</h2>
    <div class="msg">預設驗收日 ${mdw(addDays(wk, 7))}，最晚 ${mdw(addDays(wk, 13))} 前要考完（補考也算在內）。</div>
    <div class="muted">範圍：這週學的 ${scope.length} 個字${weekResult(addDays(wk, -7)) === 'failed' ? '（含上週驗收的錯字）' : ''}。拼寫 10 題＋題組 20 題，兩部分各要八成才過關。</div>
    ${a.map(x => `<div class="msg ${x.passed ? 'ok' : 'warn'}">${KIND[a.indexOf(x)]}（${md(x.date)}）：拼寫 ${x.spellScore}/${x.spellTotal}、題組 ${x.mcScore}/${x.mcTotal} — ${x.passed ? '過關' : '沒過'}</div>`).join('')}
    ${c.ok ? `<button class="btn dark" data-act="startTest">開始${KIND[c.kind]}${c.kind ? '（新的考卷）' : ''}</button>` : `<div class="msg">${esc(c.why)}</div>`}${hist}` };
}
function testHistory() {
  const weeks = uniq(Object.values(DB.tests).filter(t => t.date).map(t => t.week)).sort().reverse().slice(0, 8);
  if (!weeks.length) return '';
  const label = { passed: '過關', failed: '沒過', pending: '待補考', missed: '未驗收', none: '' };
  return `<div class="lbl">過去紀錄</div><table class="tbl"><thead><tr><th>週</th><th>次數</th><th>最後拼寫</th><th>最後題組</th><th>結果</th></tr></thead><tbody>
    ${weeks.map(w => { const a = attempts(w), l = a[a.length - 1]; return `<tr><td>${md(w)}–${md(addDays(w, 6))}</td><td>${a.length}</td><td>${l.spellScore}/${l.spellTotal}</td><td>${l.mcScore}/${l.mcTotal}</td><td>${label[weekResult(w)]}</td></tr>`; }).join('')}</tbody></table>`;
}
const L = 'ABCDEF';
function paperView(T) {
  const p = T.paper, A = T.ans; let n = 0;
  const total = p.spell.length + paperTotal(p);
  const answered = Object.keys(A).filter(k => String(A[k]).trim() !== '').length;
  const sec1 = p.spell.map((wid, i) => { const o = getWord(wid); return `<div class="qi"><span class="qn">${++n}.</span><span class="muted">${esc(o.pos)}</span> ${esc(o.zh)}
    <input class="ans-in" data-ans="s${i}" value="${esc(A['s' + i] || '')}" autocomplete="off" spellcheck="false" autocapitalize="off"></div>`; }).join('');
  const sec2 = p.vocab.map((q, i) => `<div class="qi block"><div><span class="qn">${++n}.</span>${esc(q.q)}</div><div class="mc">${q.opts.map((op, k) => `<label><input type="radio" name="v${i}" data-ans="v${i}" value="${k}" ${String(A['v' + i]) === String(k) ? 'checked' : ''}> (${L[k]}) ${esc(op)}</label>`).join('')}</div></div>`).join('');
  const sec3 = p.pos.map((q, i) => `<div class="qi block"><div><span class="qn">${++n}.</span>${esc(q.q)}</div><input class="ans-in" data-ans="p${i}" value="${esc(A['p' + i] || '')}" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="填入正確的字形"></div>`).join('');
  let sec4 = '';
  if (p.cloze) {
    const start = n;
    const text = esc(p.cloze.text).replace(/__(\d)__/g, (_, d) => `<b class="blank">(${start + +d})</b>`);
    sec4 = `<div class="lbl">四、迷你文意選填（${start + 1}–${start + 4}）</div><div class="article">${text}</div>
      <div class="muted">${p.cloze.opts.map((o, k) => `(${L[k]}) ${esc(o)}`).join('　')}</div>
      <div class="row">${[0, 1, 2, 3].map(i => `<label>${start + i + 1}. <select data-ans="c${i}"><option value="">—</option>${p.cloze.opts.map((o, k) => `<option value="${k}" ${String(A['c' + i]) === String(k) ? 'selected' : ''}>(${L[k]})</option>`).join('')}</select></label>`).join('')}</div>`;
    n += 4;
  }
  if (T.stage !== 'mc') {
    const nS = p.spell.filter((_, i) => String(A['s' + i] || '').trim()).length;
    return { left: `<div class="lbl pad">驗收中</div><div class="note">先寫拼寫，送出後才會看到題組（題組的選項裡可能有拼寫的答案，所以拼寫送出後就不能再改）。</div>`,
      main: `<div class="quizbar"><b>每週驗收 · ${KIND[T.kind]} · 第一部分</b><span>拼寫 ${nS} / ${p.spell.length}</span></div>
      <div class="paper"><div class="lbl">一、拼寫（看中文和詞性，寫出英文）</div>${sec1}
      <div class="row">${S.confirmSubmit ? `<span class="warn-t">還有 ${p.spell.length - nS} 題沒寫，確定送出拼寫？</span><button class="btn dark" data-act="toMC">確定送出</button><button class="btn ghost" data-act="cancelSubmit">再檢查</button>` : `<button class="btn dark" data-act="toMC">送出拼寫，進入題組</button>`}</div></div>` };
  }
  const main = `<div class="quizbar"><b>每週驗收 · ${KIND[T.kind]} · 第二部分</b><span>已作答 ${answered} / ${total}</span></div>
    <div class="paper">
      <div class="muted">拼寫已送出（${p.spell.length} 題）。</div>
      <div class="lbl">二、詞彙題</div>${sec2}
      ${p.pos.length ? `<div class="lbl">三、詞性變化（依括號內的字，填入正確字形）</div>${sec3}` : ''}
      ${sec4}
      <div class="row">${S.confirmSubmit ? `<span class="warn-t">還有 ${total - answered} 題沒寫，確定交卷？</span><button class="btn dark" data-act="submitTest">確定交卷</button><button class="btn ghost" data-act="cancelSubmit">再檢查</button>` : `<button class="btn dark" data-act="submitTest">交卷</button>`}</div>
    </div>`;
  return { left: `<div class="lbl pad">驗收中</div><div class="note">驗收時不顯示提示與例句。寫到一半離開也沒關係，答案會先存在這台電腦。</div>`, main };
}
function testResultView(T) {
  const p = T.paper, A = T.ans, R = T.result, res = R.res; let n = 0; const rowsHtml = [];
  p.spell.forEach((wid, i) => { n++; if (!res['s' + i]) { const o = getWord(wid); rowsHtml.push(`<tr><td>${n}</td><td>${esc(o.pos)} ${esc(o.zh)}</td><td><s>${esc(A['s' + i] || '')}</s></td><td><b>${esc(o.w)}</b></td></tr>`); } });
  p.vocab.forEach((q, i) => { n++; if (!res['v' + i]) rowsHtml.push(`<tr><td>${n}</td><td>${esc(q.q)}<div class="muted pre">${esc(q.exp || '')}</div></td><td><s>${A['v' + i] !== undefined && A['v' + i] !== '' ? '(' + L[A['v' + i]] + ') ' + esc(q.opts[A['v' + i]]) : '未作答'}</s></td><td><b>(${L[q.ans]}) ${esc(q.opts[q.ans])}</b></td></tr>`); });
  p.pos.forEach((q, i) => { n++; if (!res['p' + i]) rowsHtml.push(`<tr><td>${n}</td><td>${esc(q.q)}<div class="muted pre">${esc(q.exp || '')}</div></td><td><s>${esc(A['p' + i] || '')}</s></td><td><b>${esc(q.ans[0])}</b></td></tr>`); });
  if (p.cloze) p.cloze.ans.forEach((a, i) => { n++; if (!res['c' + i]) rowsHtml.push(`<tr><td>${n}</td><td>文意選填第 ${i + 1} 空</td><td><s>${A['c' + i] !== undefined && A['c' + i] !== '' ? '(' + L[A['c' + i]] + ')' : '未作答'}</s></td><td><b>(${L[a]}) ${esc(p.cloze.opts[a])}</b></td></tr>`); });
  const left = 3 - attempts(T.wk).length;
  return { main: `<h2>${KIND[T.kind]}結果：${R.passed ? '過關 🎉' : '這次沒過'}</h2>
    <div class="kpis"><div class="kpi ${R.spellScore >= Math.ceil(R.spellTotal * .8) ? 'good' : 'bad'}"><b>${R.spellScore} / ${R.spellTotal}</b><span>拼寫（要 ${Math.ceil(R.spellTotal * .8)}）</span></div>
      <div class="kpi ${R.mcScore >= Math.ceil(R.mcTotal * .8) ? 'good' : 'bad'}"><b>${R.mcScore} / ${R.mcTotal}</b><span>題組（要 ${Math.ceil(R.mcTotal * .8)}）</span></div></div>
    ${R.passed ? '' : left > 0 ? `<div class="msg warn">明天可以考補考（新的考卷），還有 ${left} 次機會。錯的字明天會先排進複習。</div>` : '<div class="msg warn">兩次補考都用完了。錯字會排進下週的驗收範圍，下週每天新字減半。</div>'}
    ${rowsHtml.length ? `<div class="lbl">答錯的題目</div><table class="tbl"><thead><tr><th>#</th><th>題目</th><th>你的答案</th><th>正確答案</th></tr></thead><tbody>${rowsHtml.join('')}</tbody></table>` : ''}
    <button class="btn" data-act="closeResult">回到驗收頁</button>` };
}

/* ---------- 家長週報 ---------- */
function parentView() {
  if (S.paperId && DB.tests[S.paperId]) return parentPaperView(DB.tests[S.paperId]);
  const firstDay = Object.keys(DB.daily).sort()[0] || today();
  const weeks = []; for (let w = weekOf(today()); w >= weekOf(firstDay); w = addDays(w, -7)) weeks.push(w);
  // 預設顯示「最近一個該驗收的週」：本週還沒到驗收時間（週最後一天前），就先顯示上一週
  const defWk = (today() < addDays(weeks[0], 6) && weeks[1]) ? weeks[1] : weeks[0];
  const wk = S.parentWeek && weeks.includes(S.parentWeek) ? S.parentWeek : defWk;
  const days = [...Array(7)].map((_, i) => addDays(wk, i));
  const done = days.filter(d => dayRow(d).completed).length;
  const a = attempts(wk), r = weekResult(wk), st = stats();
  const wrong = a.length ? (a[a.length - 1].wrongWords || []) : [];
  const cf = consecutiveFails();
  const e = DB.settings.exam;
  const lbl = { passed: '過關', failed: '沒過', pending: '待補考', missed: '未驗收', none: '尚未驗收' }[r];
  const onTrack = st.finish ? st.finish <= GOAL_DATE : null;
  const main = `<div class="row between"><h2>家長週報</h2><div class="row"><select data-change="parentWeek">${weeks.map(w => `<option value="${w}" ${w === wk ? 'selected' : ''}>${md(w)}–${md(addDays(w, 6))}</option>`).join('')}</select><button class="btn ghost" data-act="reload">重新整理</button></div></div>
    ${cf ? `<div class="msg err">連續兩週驗收沒過（${md(cf[0])} 那週、${md(cf[1])} 那週）。建議和孩子一起看看錯字。</div>` : ''}
    <div class="kpis">
      <div class="kpi"><b>${done} / 7</b><span>完成天數</span></div>
      <div class="kpi"><b>${a[0] ? a[0].spellScore + ' / ' + a[0].spellTotal : '—'}</b><span>拼寫（正式）</span></div>
      <div class="kpi"><b>${a[0] ? a[0].mcScore + ' / ' + a[0].mcTotal : '—'}</b><span>題組（正式）</span></div>
      <div class="kpi ${r === 'passed' ? 'good' : (r === 'failed' || r === 'missed') ? 'bad' : ''}"><b>${lbl}</b><span>每週驗收</span></div>
    </div>
    <div class="lbl">每日紀錄</div>
    <table class="tbl"><thead><tr><th>日期</th><th>新字</th><th>小測驗</th><th>複習</th><th>診斷字</th><th>完成</th></tr></thead><tbody>
    ${days.map(d => { const x = dayRow(d); const nw = todayNew(d).length; return `<tr><td>${mdw(d)}</td><td>${nw || '—'}</td><td>${x.quizTotal ? x.quizScore + '/' + x.quizTotal : '—'}</td><td>${x.reviewTotal ? x.reviewRight + '/' + x.reviewTotal : (x.reviewDone ? '無到期' : '—')}</td><td>${x.diagTotal ? x.diagRight + '/' + x.diagTotal : '—'}</td><td>${x.completed ? '✓' : ''}</td></tr>`; }).join('')}</tbody></table>
    <div class="lbl">驗收與補考</div>
    ${a.length ? `<table class="tbl"><thead><tr><th>次別</th><th>日期</th><th>拼寫</th><th>題組</th><th>結果</th><th></th></tr></thead><tbody>${a.map((x, i) => `<tr><td>${KIND[i]}</td><td>${mdw(x.date)}</td><td>${x.spellScore}/${x.spellTotal}</td><td>${x.mcScore}/${x.mcTotal}</td><td>${x.passed ? '過關' : '沒過'}</td><td>${x.paper && x.paper.spell ? `<button class="btn ghost" data-act="viewPaper" data-arg="${esc(x.id)}">看考卷</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="muted">這週還沒有驗收紀錄。</div>'}
    ${autoWordsHtml()}
    <div class="lbl">這週錯字（最後一次驗收）${r === 'failed' ? '· 已排入下週' : ''}</div><div class="chips">${wrong.map(w => `<span class="chip" title="${esc(getWord(w).zh)}">${esc(getWord(w).w)} <small>${esc(getWord(w).zh)}</small></span>`).join('') || '<span class="muted">沒有</span>'}</div>`;
  const right = `<div class="lbl">整體進度</div>
    <div>學習中 <b>${st.learning}</b> 字 · 診斷答對 <b>${st.known}</b> 字</div>
    <div class="lbl">第 3–5 級（目標 ${ymLabel(GOAL_DATE)}）</div>
    <div class="bar"><i style="width:${(st.l35 / 3006 * 100).toFixed(1)}%"></i></div><div>${st.l35} / 3006</div>
    <div class="lbl">預計完成月份</div>
    <div class="${onTrack === false ? 'warn-t' : ''}">${st.finish ? ymLabel(st.finish) + (onTrack ? '（趕得上）' : '（比目標晚）') : '資料還不夠（需要幾天的紀錄）'}</div>
    <div class="muted">依最近 ${st.span} 天每天約 ${st.rate.toFixed(1)} 個第 3–5 級字的速度估算。</div>
    <div class="lbl">預設驗收日</div>
    <div class="row"><select data-change="setCheckDow">${[0, 1, 2, 3, 4, 5, 6].map(i => `<option value="${i}" ${checkDow() === i ? 'selected' : ''}>每週${WD[i]}</option>`).join('')}</select></div>
    <div class="muted">驗收考的是前 7 天學的字；當天沒空，之後 6 天內都可以補做。改了之後從新的一週開始照新的日子算。</div>
    <div class="lbl">段考範圍</div>
    <div>${e && e.from ? `${esc(tagLabel(e.from))} – ${esc(tagLabel(e.to))}，${mdw(e.date)}${examActive() ? '' : '（已結束）'}` : '沒有設定'}</div>
    <div class="note">家長帳號只能查看。密碼可在 Google 試算表的「帳號」工作表修改。</div>`;
  return { main, right };
}

/* 家長看考卷：整份題目、孩子的答案、正確答案 */
function parentPaperView(x) {
  const p = x.paper, A = x.answers || {}, res = gradePaper(p, A).res;
  const mark = k => res[k] ? '<span class="ok-mark">✓</span>' : '<span class="bad-mark">✗</span>';
  const ansTxt = v => (v === undefined || v === '' || v === null) ? '<span class="muted">未作答</span>' : null;
  let n = 0;
  const spell = p.spell.map((wid, i) => { n++; const o = getWord(wid); const v = A['s' + i];
    return `<tr class="${res['s' + i] ? '' : 'wrong'}"><td>${n}</td><td>${esc(o.pos)} ${esc(o.zh)}</td><td>${ansTxt(v) || esc(v)}</td><td><b>${esc(o.w)}</b></td><td>${mark('s' + i)}</td></tr>`; }).join('');
  const vocab = p.vocab.map((q, i) => { n++; const v = A['v' + i];
    return `<tr class="${res['v' + i] ? '' : 'wrong'}"><td>${n}</td><td>${esc(q.q)}<div class="muted">${q.opts.map((o, k) => `(${L[k]}) ${esc(o)}`).join('　')}</div></td><td>${ansTxt(v) || '(' + L[v] + ') ' + esc(q.opts[v] || '')}</td><td><b>(${L[q.ans]}) ${esc(q.opts[q.ans])}</b></td><td>${mark('v' + i)}</td></tr>`; }).join('');
  const pos = p.pos.map((q, i) => { n++; const v = A['p' + i];
    return `<tr class="${res['p' + i] ? '' : 'wrong'}"><td>${n}</td><td>${esc(q.q)}</td><td>${ansTxt(v) || esc(v)}</td><td><b>${esc(q.ans[0])}</b></td><td>${mark('p' + i)}</td></tr>`; }).join('');
  let cloze = '';
  if (p.cloze) {
    const start = n;
    const text = esc(p.cloze.text).replace(/__(\d)__/g, (_, d) => `<b class="blank">(${start + +d + 1})</b>`);
    cloze = `<div class="lbl">四、迷你文意選填</div><div class="article">${text}</div><div class="muted">${p.cloze.opts.map((o, k) => `(${L[k]}) ${esc(o)}`).join('　')}</div>
      <table class="tbl paper-tbl"><thead><tr><th>#</th><th></th><th>孩子的答案</th><th>正確答案</th><th></th></tr></thead><tbody>${p.cloze.ans.map((a, i) => { n++; const v = A['c' + i];
        return `<tr class="${res['c' + i] ? '' : 'wrong'}"><td>${n}</td><td>第 ${i + 1} 空</td><td>${ansTxt(v) || '(' + L[v] + ') ' + esc(p.cloze.opts[v] || '')}</td><td><b>(${L[a]}) ${esc(p.cloze.opts[a])}</b></td><td>${mark('c' + i)}</td></tr>`; }).join('')}</tbody></table>`;
  }
  const head = '<thead><tr><th>#</th><th>題目</th><th>孩子的答案</th><th>正確答案</th><th></th></tr></thead>';
  const main = `<div class="row between"><h2>考卷：${md(x.week)}–${md(addDays(x.week, 6))} ${esc(x.kind || '')}（${mdw(x.date)}）</h2><button class="btn ghost" data-act="closePaper">回到週報</button></div>
    <div class="kpis"><div class="kpi ${x.spellScore >= Math.ceil(x.spellTotal * .8) ? 'good' : 'bad'}"><b>${x.spellScore} / ${x.spellTotal}</b><span>拼寫</span></div>
      <div class="kpi ${x.mcScore >= Math.ceil(x.mcTotal * .8) ? 'good' : 'bad'}"><b>${x.mcScore} / ${x.mcTotal}</b><span>題組</span></div>
      <div class="kpi ${x.passed ? 'good' : 'bad'}"><b>${x.passed ? '過關' : '沒過'}</b><span>結果</span></div></div>
    <div class="lbl">一、拼寫</div><table class="tbl paper-tbl">${head.replace('題目', '中文')}<tbody>${spell}</tbody></table>
    <div class="lbl">二、詞彙題</div><table class="tbl paper-tbl">${head}<tbody>${vocab}</tbody></table>
    ${pos ? `<div class="lbl">三、詞性變化</div><table class="tbl paper-tbl">${head}<tbody>${pos}</tbody></table>` : ''}
    ${cloze}
    <div class="row"><button class="btn ghost" data-act="closePaper">回到週報</button></div>`;
  return { main, right: `<div class="lbl">說明</div><div class="note">紅底是答錯或沒寫的題目。拼寫只要拼對主字或並列寫法就算對。</div>` };
}

function autoWordsHtml() {
  const list = rows().filter(p => /^自動查詢/.test(p.note || '') && p.status !== 'removed').sort((a, b) => (a.note > b.note ? -1 : 1));
  if (!list.length) return '';
  return `<div class="lbl">自動查詢的字（網路查的中文，請確認；改好按儲存）</div>
    <table class="tbl"><tbody>${list.map(p => `<tr><td><b>${esc(p.word)}</b><div class="muted">${esc(p.pos)}</div></td>
      <td><form data-submit="fixZh" class="row nowrap"><input type="hidden" name="wid" value="${esc(p.wid)}"><input name="zh" value="${esc(p.zh)}" style="width:180px"><button class="btn ghost">${p.note === '自動查詢（家長已確認）' ? '已確認 ✓' : '儲存'}</button></form></td>
      <td class="muted">${esc(p.ex1 || '')}${p.ex1zh ? '<br>' + esc(p.ex1zh) : ''}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- 主畫面 ---------- */
const VIEWS = { home: homeView, input: inputView, practice: practiceView, review: reviewView, diag: diagView, exam: examView, test: testView, parent: parentView };
function render() {
  const app = $('#app');
  if (!AUTH.role) { app.innerHTML = loginView(); focusAuto(); return; }
  if (!READY) { app.innerHTML = `<div class="login"><div class="card"><h1>單字日課</h1><div class="muted">載入中…</div></div></div>`; return; }
  const v = (VIEWS[S.screen] || homeView)();
  const left = v.left !== undefined ? v.left : (AUTH.role === 'child' ? tasksPanel() : '');
  const drill = ['practice', 'review', 'diag'].includes(S.screen) || (S.screen === 'diag' && S.dg && !S.dg.done);
  app.innerHTML = header() + `<div class="cols ${drill ? 'drill' : ''}">${left ? `<aside class="col-l">${left}</aside>` : ''}<main class="col-m">${v.main}</main><aside class="col-r">${v.right || ''}</aside></div>${S.toast ? `<div class="toast">${esc(S.toast)}</div>` : ''}`;
  focusAuto();
}
function focusAuto() { const el = $('#app [autofocus]'); if (el) el.focus({ preventScroll: true }); }

/* ---------- 動作 ---------- */
const ACT = {
  go: a => go(a),
  speak: a => speak(a),
  loginRole: a => { S.loginRole = a; S.loginErr = ''; render(); },
  async login(fd) {
    AUTH = { role: S.loginRole, pass: fd.get('pw') };
    try { await call('login'); localStorage.setItem('vocab-auth', JSON.stringify(AUTH)); S.loginErr = ''; await loadData(); }
    catch (e) { AUTH = {}; S.loginErr = e.message; render(); }
  },
  logout() { if (anyDirty()) flush(); AUTH = {}; localStorage.removeItem('vocab-auth'); READY = false; render(); },
  async reload() { Object.keys(DB).forEach(k => DB[k] = {}); await loadData(); toast('已更新'); },
  setBook(v) { setSetting('lastBook', v); const ls = bookLessons(v); if (!ls.includes(DB.settings.lastLesson)) setSetting('lastLesson', ls[0]); S.inputMsg = null; render(); },
  setLesson(v) { setSetting('lastLesson', v); S.inputMsg = null; render(); },
  async addWord(fd) {
    const t = String(fd.get('w') || '').trim(); if (!t) return;
    const tag = lessonTag(); const block = examBlock(tag); if (block) { S.inputMsg = { kind: 'warn', html: esc(block) }; return render(); }
    const b = String(DB.settings.lastBook || '1'), l = DB.settings.lastLesson || 'L1';
    const lessonList = (TB.books[b] || {})[l];
    const it = lessonList && lessonList.find(x => x.w.toLowerCase() === t.toLowerCase());
    if (it) { const { r, wid } = addLessonItem(it, tag); S.inputMsg = resultMsg(r, wid); return render(); }
    const wid = lookup(t);
    if (wid) {
      const r = addNewWord(wid, 'school', tag);
      const o = W[wid];
      const note = (o.w.toLowerCase() !== t.toLowerCase() ? `（你打的 ${esc(t)} 對到詞彙表的 ${esc(o.raw)}）` : '') + (lessonList ? '<br><small>這個字不在本課字表裡，請確認課別。</small>' : '');
      S.inputMsg = resultMsg(r, wid, note);
    } else if (DEMO) S.inputMsg = { kind: 'custom', word: t, html: `詞彙表裡找不到「<b>${esc(t)}</b>」。如果確定是課本的字，可以填中文加成自訂字；若是打錯字，請重打。` };
    else {
      S.inputMsg = { kind: 'warn', html: `詞彙表和課本字表都找不到「<b>${esc(t)}</b>」，正在上網查…` }; render();
      try {
        const r = await call('lookup', { word: t });
        const e = r.entry || {};
        S.inputMsg = { kind: 'custom', word: t, look: e, html: e.zh ? `「<b>${esc(t)}</b>」不在詞彙表裡，網路查到：<b>${esc(e.pos)} ${esc(e.zh)}</b>。中文可以先改再加入（打錯字的話請重打）。` : `查不到「<b>${esc(t)}</b>」，可能打錯字了。確定是課本的字的話，請自己填中文。` };
      } catch (err) { S.inputMsg = { kind: 'custom', word: t, html: `網路查詢失敗（${esc(err.message)}），請自己填中文。` }; }
    }
    render();
  },
  addCustom(fd) {
    const w = String(fd.get('w')).trim(), zh = String(fd.get('zh')).trim(); if (!w || !zh) return;
    const wid = 'c-' + w.toLowerCase();
    const look = S.inputMsg && S.inputMsg.look;
    const r = addNewWord(wid, 'custom', lessonTag(), { word: w, zh, pos: String(fd.get('pos') || '').trim(), note: look && look.zh ? '自動查詢（待家長確認）' : '自訂字（詞彙表外）' });
    if (!r.err && look) patchP(wid, { ex1: look.ex || '', ex1zh: look.exZh || '', ipa: look.ipa || '' });
    S.inputMsg = resultMsg(r, wid); render();
  },
  addLesson(i) {
    const b = String(DB.settings.lastBook || '1'), l = DB.settings.lastLesson || 'L1';
    const tag = lessonTag(); const block = examBlock(tag); if (block) { S.inputMsg = { kind: 'warn', html: esc(block) }; return render(); }
    const { r, wid } = addLessonItem(TB.books[b][l][+i], tag); S.inputMsg = resultMsg(r, wid); render();
  },
  removeWord(wid) { patchP(wid, { status: 'removed', added: '' }); S.inputMsg = null; render(); },
  autoFill() { const n = autoFill(); S.inputMsg = { kind: n ? 'ok' : 'warn', html: n ? `已補入 ${n} 個字。` : '沒有可以補的字。' }; updDay({ newTarget: newTarget(), newWords: todayNew().length }); render(); },
  hide() { S.prac.phase = 'type'; render(); },
  pracGo(i) { S.prac.i = +i; S.prac.phase = 'look'; render(); },
  pracMove(d) { const n = todayNew().length; S.prac.i = Math.max(0, Math.min(n - 1, S.prac.i + +d)); S.prac.phase = S.prac.phase === 'look' || S.prac.mode === 'B' ? 'look' : 'type'; render(); },
  pracBack() { S.prac.phase = 'look'; render(); },
  flip() { const P = S.prac; P.mode = P.mode === 'B' ? 'A' : 'B'; P.phase = 'look'; P.show = P.show || 'zh'; P.flipAnim = true; render(); },
  cardShow(k) { if (S.prac.show !== k) S.prac.segAnim = true; S.prac.show = k; render(); },
  quizAgain() { const P = S.prac; Object.assign(P, { quiz: true, qlist: shuffle(todayNew().map(p => p.wid)), qi: 0, qscore: 0, qwrong: [], qresults: [], phase: 'type', retry: true }); render(); },
  pracCheck(fd) {
    const t = String(fd.get('t') || '').trim(); if (!t) return;
    const p = todayNew()[S.prac.i]; const ok = checkSpelling(p.wid, t);
    S.prac.phase = ok ? 'right' : 'wrong'; S.prac.typed = t;
    if (ok) { const d = dayRow(); updDay({ practiced: uniq([...(d.practiced || []), p.wid]) }); }
    render();
  },
  pracRetry() { S.prac.phase = 'type'; render(); },
  pracNext() {
    const tn = todayNew(); const pr = new Set(dayRow().practiced || []);
    let j = -1; for (let k = 1; k <= tn.length; k++) { const x = (S.prac.i + k) % tn.length; if (!pr.has(tn[x].wid)) { j = x; break; } }
    S.prac.i = j >= 0 ? j : (S.prac.i + 1) % tn.length; S.prac.phase = 'look'; render();
  },
  startQuiz() {
    const list = shuffle(todayNew().filter(p => p.status === 'new').map(p => p.wid));
    Object.assign(S.prac, { quiz: true, qlist: list, qi: 0, qscore: 0, qwrong: [], qresults: [], phase: 'type', retry: false }); render();
  },
  quizCheck(fd) {
    const t = String(fd.get('t') || '').trim(); if (!t) return;
    const P = S.prac, wid = P.qlist[P.qi], ok = checkSpelling(wid, t);
    P.typed = t; P.phase = ok ? 'right' : 'wrong';
    if (ok) P.qscore++; else P.qwrong.push(wid);
    (P.qresults = P.qresults || [])[P.qi] = ok;
    if (!P.retry) {
      const p = DB.progress[wid];
      patchP(wid, { status: 'learning', box: ok ? 1 : 0, due: addDays(today(), 1), right: num(p.right) + (ok ? 1 : 0), wrong: num(p.wrong) + (ok ? 0 : 1), lastSeen: today() });
      const d = dayRow(); updDay({ quizScore: num(d.quizScore) + (ok ? 1 : 0), quizTotal: num(d.quizTotal) + 1, newWords: todayNew().length, newTarget: newTarget() });
      if (P.qi === P.qlist.length - 1) { updDay({ practiceDone: true }); recomputeCompleted(); }
    }
    render();
  },
  quizNext() { S.prac.qi++; S.prac.phase = 'type'; render(); },
  quizRetryWrong() { const P = S.prac; Object.assign(P, { qlist: shuffle(P.qwrong), qi: 0, qscore: 0, qwrong: [], qresults: [], phase: 'type', retry: true }); render(); },
  endQuiz() { S.prac.quiz = false; S.prac.phase = 'look'; render(); },
  revCheck(fd) {
    const t = String(fd.get('t') || '').trim(); if (!t) return;
    const R = S.rev, it = R.items[R.i], ok = checkSpelling(it.wid, t);
    R.typed = t; R.phase = ok ? 'right' : 'wrong'; if (ok) R.right++;
    srsResult(it.wid, ok);
    const d = dayRow(); updDay({ reviewRight: num(d.reviewRight) + (ok ? 1 : 0), reviewTotal: num(d.reviewTotal) + 1 });
    render();
  },
  revDiag(i) {
    const R = S.rev, it = R.items[R.i], ok = +i === it.ans;
    R.choice = +i; R.phase = ok ? 'right' : 'wrong'; if (ok) R.right++;
    diagResult(it.wid, ok);
    const d = dayRow(); updDay({ diagRight: num(d.diagRight) + (ok ? 1 : 0), diagTotal: num(d.diagTotal) + 1 });
    render();
  },
  revNext() {
    const R = S.rev; R.i++; R.phase = 'ask';
    if (R.i >= R.items.length) { updDay({ reviewDone: true }); recomputeCompleted(); }
    render();
  },
  startDiag() {
    const levels = [...document.querySelectorAll('[data-lv]')].filter(x => x.checked).map(x => +x.dataset.lv);
    if (!levels.length) return toast('請至少選一個級別');
    const pool = diagPool(levels).slice(0, 300);
    if (!pool.length) return toast('這些級別都診斷完了');
    S.dg = { levels, items: shuffle(pool).slice(0, DIAG_SESSION).map(o => diagQuestion(o.id)), i: 0, phase: 'ask', right: 0 }; render();
  },
  dgDiag(i) { const D = S.dg, it = D.items[D.i], ok = +i === it.ans; D.choice = +i; D.phase = ok ? 'right' : 'wrong'; if (ok) D.right++; diagResult(it.wid, ok); render(); },
  dgNext() { const D = S.dg; D.i++; D.phase = 'ask'; if (D.i >= D.items.length) D.done = true; render(); },
  saveExam(fd) {
    const from = `B${fd.get('fromb')}-${fd.get('froml')}`, to = `B${fd.get('tob')}-${fd.get('tol')}`, date = fd.get('date');
    if (tagNum(from) > tagNum(to)) return toast('「從」要在「到」之前');
    if (date < today()) return toast('考試日期已經過了');
    setSetting('exam', { from, to, date, setOn: today() }); S.rev = null;
    // 段考開始：範圍內的字不論間隔，全部拉出來複習一次
    rows().filter(p => (p.status === 'learning' || p.status === 'known') && inRange(p.tag, { from, to }) && p.due > today()).forEach(p => patchP(p.wid, { due: today() })); toast('段考範圍已儲存'); render();
  },
  clearExam() { setSetting('exam', ''); S.rev = null; render(); },
  async startTest() {
    const wk = activeCheckWeek(); const c = canTakeTest(wk); if (!c.ok) return toast(c.why);
    let qb = QB;
    if (!DEMO) {
      toast('出題中…');
      try {
        const r = await call('bank', { wids: uniq([...weekScope(wk), ...learnedIds()]) });
        qb = { vocab: QB.vocab.concat(r.bank.vocab), pos: QB.pos.concat(r.bank.pos), cloze: QB.cloze.concat(r.bank.cloze) };
      } catch (e) { toast('題庫讀取失敗，改用自動出題：' + e.message); }
    }
    S.test = { wk, kind: c.kind, paper: makePaper(wk, qb), ans: {} }; saveDraft(); S.toast = ''; render(); $('.col-m').scrollTop = 0;
  },
  submitTest() {
    const T = S.test; const total = T.paper.spell.length + paperTotal(T.paper);
    const answered = Object.keys(T.ans).filter(k => String(T.ans[k]).trim() !== '').length;
    if (answered < total && !S.confirmSubmit) { S.confirmSubmit = true; return render(); }
    S.confirmSubmit = false;
    const R = gradePaper(T.paper, T.ans);
    const id = T.wk + '#' + (attempts(T.wk).length + 1);
    DB.tests[id] = { id, week: T.wk, kind: KIND[T.kind], date: today(), spellScore: R.spellScore, spellTotal: R.spellTotal, mcScore: R.mcScore, mcTotal: R.mcTotal, passed: R.passed, wrongWords: R.wrongWords, paper: T.paper, answers: T.ans };
    dirty.tests.add(id); scheduleSave(300);
    R.wrongWords.forEach(wid => { const p = DB.progress[wid]; if (p && p.status === 'learning') patchP(wid, { box: 1, due: addDays(today(), 1) }); });
    T.result = R; localStorage.removeItem('vocab-paper'); checkAlerts(); render(); $('.col-m').scrollTop = 0;
  },
  toMC() {
    const T = S.test, nS = T.paper.spell.filter((_, i) => String(T.ans['s' + i] || '').trim()).length;
    if (nS < T.paper.spell.length && !S.confirmSubmit) { S.confirmSubmit = true; return render(); }
    S.confirmSubmit = false; T.stage = 'mc'; saveDraft(); render(); $('.col-m').scrollTop = 0;
  },
  cancelSubmit() { S.confirmSubmit = false; render(); },
  closeResult() { S.test = null; render(); },
  parentWeek(v) { S.parentWeek = v; S.paperId = null; render(); },
  viewPaper(id) { S.paperId = id; render(); try { window.scrollTo(0, 0); } catch (e) {} },
  closePaper() { S.paperId = null; render(); },
  async fixZh(fd) {
    const wid = fd.get('wid'), zh = String(fd.get('zh')).trim(); if (!zh) return;
    try { await call('save', { data: { progress: [{ wid, zh, note: '自動查詢（家長已確認）' }] } }); Object.assign(DB.progress[wid], { zh, note: '自動查詢（家長已確認）' }); toast('已儲存'); render(); }
    catch (e) { toast('儲存失敗：' + e.message); }
  },
  async setCheckDow(v) {
    try { await call('save', { data: { settings: { checkDow: String(v) } } }); DB.settings.checkDow = String(v); toast('預設驗收日已改成每週' + WD[+v]); }
    catch (e) { toast('儲存失敗：' + e.message); }
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  e.preventDefault(); const f = ACT[b.dataset.act]; if (f) f(b.dataset.arg, b);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-submit]'); if (!f) return;
  e.preventDefault(); ACT[f.dataset.submit](new FormData(f), f);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.change) return ACT[el.dataset.change](el.value);
  if (el.dataset.ans && S.test) { S.test.ans[el.dataset.ans] = el.value; saveDraft(); const bar = $('.quizbar span'); if (bar && S.test.stage === 'mc') { const T = S.test; bar.textContent = `已作答 ${Object.keys(T.ans).filter(k => String(T.ans[k]).trim() !== '').length} / ${T.paper.spell.length + paperTotal(T.paper)}`; } }
});
document.addEventListener('input', e => { const el = e.target; if (el.dataset.ans && S.test && el.tagName === 'INPUT' && el.type !== 'radio') { S.test.ans[el.dataset.ans] = el.value; saveDraft(); } });
['pointerdown', 'pointerup', 'pointercancel', 'pointerleave'].forEach(ev => document.addEventListener(ev, e => {
  const r = e.target.closest && e.target.closest('.reveal'); if (!r) return;
  if (ev === 'pointerdown' && e.pointerType !== 'mouse') r.classList.add('show');
  else if (ev !== 'pointerdown') r.classList.remove('show');
}, true));
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.reveal')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const tg = e.target.tagName;
  if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA') return;
  if (S.screen === 'practice' && S.prac && !S.prac.quiz && (S.prac.phase === 'look' || S.prac.mode === 'B') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); return ACT.pracMove(e.key === 'ArrowLeft' ? -1 : 1); }
  const rev = S.screen === 'review' ? S.rev : S.screen === 'diag' ? S.dg : null;
  if (rev && rev.phase === 'ask' && rev.items && rev.items[rev.i] && rev.items[rev.i].type === 'diag' && /^[1-4]$/.test(e.key)) { e.preventDefault(); ACT[(S.screen === 'review' ? 'rev' : 'dg') + 'Diag'](+e.key - 1); }
});

async function loadData() {
  render();
  const j = await call('load'); ingest(j.data); READY = true;
  S.screen = AUTH.role === 'parent' ? 'parent' : 'home'; S.rev = null; S.prac = null;
  checkAlerts(); render();
}
async function boot() {
  render();
  try {
    const [w, q, t] = await Promise.all(['data/words.json', 'data/questions.json', 'data/textbook.json'].map(u => fetch(u).then(r => r.json())));
    buildWords(w); QB = q; TB = t;
  } catch (e) { $('#app').innerHTML = `<div class="login"><div class="card"><h1>單字日課</h1><div class="msg err">字表載入失敗：${esc(e.message)}</div></div></div>`; return; }
  if (AUTH.role) { try { await loadData(); } catch (e) { AUTH = {}; localStorage.removeItem('vocab-auth'); S.loginErr = e.message; READY = false; render(); } }
  else render();
}
boot();
