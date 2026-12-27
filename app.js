/* مين أذكى؟ كأس العرب */
(function () {
  'use strict';

  var API = window.CUP_API === undefined ? 'https://arab-cup.mokhles-numboard.workers.dev' : window.CUP_API;
  var QPER = 5, QTIME = 8, QTIME_VOICE = 12, PTS_OK = 100, PTS_MAX_SPEED = 60;

  var COUNTRIES = [
    { c: 'eg', n: 'مصر' }, { c: 'sa', n: 'السعودية' }, { c: 'ma', n: 'المغرب' },
    { c: 'dz', n: 'الجزائر' }, { c: 'tn', n: 'تونس' }, { c: 'ly', n: 'ليبيا' },
    { c: 'sd', n: 'السودان' }, { c: 'jo', n: 'الأردن' }, { c: 'ps', n: 'فلسطين' },
    { c: 'sy', n: 'سوريا' }, { c: 'lb', n: 'لبنان' }, { c: 'iq', n: 'العراق' },
    { c: 'kw', n: 'الكويت' }, { c: 'ae', n: 'الإمارات' }, { c: 'qa', n: 'قطر' },
    { c: 'bh', n: 'البحرين' }, { c: 'om', n: 'عمان' }, { c: 'ye', n: 'اليمن' },
    { c: 'mr', n: 'موريتانيا' }, { c: 'so', n: 'الصومال' }, { c: 'dj', n: 'جيبوتي' },
    { c: 'km', n: 'جزر القمر' }
  ];
  var CMAP = {}; COUNTRIES.forEach(function (x) { CMAP[x.c] = x; });

  /* ---------- helpers ---------- */
  function ar(n) { return String(n); }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('cup_' + k) || 'null'); localStorage.setItem('cup_' + k, JSON.stringify(v)); } catch (e) { return null; } }
  var toastT;
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2300); }
  function haptic(p) { try { if (navigator.vibrate) navigator.vibrate(p || 12); } catch (e) { } }
  function flagImg(cc) { return '<img class="flagimg" src="flags/' + (CMAP[cc] ? cc : 'eg') + '.svg" alt="">'; }
  function nameOf(cc) { return (CMAP[cc] || { n: 'العالم' }).n; }
  function api(path, body) {
    var opt = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch(API + path, opt).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }

  /* ---------- state ---------- */
  var S = {
    me: store('me') || null,
    best: store('best') || 0,
    played: store('played') || 0,
    streak: store('streak') || 0,
    lastDay: store('lastDay') || '',
    lbCache: store('lbCache') || {}
  };
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function save() { store('me', S.me); store('best', S.best); store('played', S.played); store('streak', S.streak); store('lastDay', S.lastDay); }

  var view = 'v-onboard';
  function show(id) {
    ['v-onboard', 'v-home', 'v-play', 'v-result', 'v-leader'].forEach(function (v) { $(v).classList.toggle('on', v === id); });
    view = id; window.scrollTo(0, 0);
  }

  /* ---------- onboarding ---------- */
  var pickCc = (S.me && S.me.cc) || 'eg';
  function renderCountries() {
    var g = $('ctry-grid'); g.innerHTML = '';
    COUNTRIES.forEach(function (x) {
      var b = el('button', 'ctry' + (x.c === pickCc ? ' on' : ''));
      b.type = 'button';
      b.innerHTML = flagImg(x.c) + '<span>' + x.n + '</span>';
      b.onclick = function () { pickCc = x.c; renderCountries(); checkOnboard(); };
      g.appendChild(b);
    });
  }
  function checkOnboard() {
    var v = $('nm').value.trim();
    $('btn-start').disabled = !(v.length >= 2 && pickCc);
  }
  function initOnboard() {
    if (S.me) $('nm').value = S.me.n;
    renderCountries(); checkOnboard();
    $('nm').addEventListener('input', checkOnboard);
    $('nm').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !$('btn-start').disabled) $('btn-start').click(); });
    $('btn-start').onclick = function () {
      var n = $('nm').value.trim().slice(0, 16);
      if (n.length < 2) return;
      S.me = { n: n, cc: pickCc };
      save(); track('start');
      goHome();
    };
  }

  /* ---------- home ---------- */
  function goHome() {
    show('v-home');
    $('me-flag').innerHTML = flagImg(S.me.cc);
    $('me-name').textContent = S.me.n;
    $('home-streak').innerHTML = '<svg width="13" height="13" style="color:#FF8A4C;vertical-align:-2px"><use href="#i-fire"/></svg> ' + ar(S.streak);
    $('home-best').textContent = S.best ? 'أحسن نتيجة ليك: ' + ar(S.best) + ' نقطة · ' + ar(S.played) + ' جولة' : '';
    startClock(); buildTicker(); startQpeek(); paintVoice();
    renderHomeRank();
    if (!S.lbCache.all || (Date.now() - (S.lbAt || 0)) > 45000) loadBoard();
    setTimeout(function () { if (view === 'v-home') showIntro(false); }, 320);
  }
  function renderHomeRank() {
    var box = $('home-rank'); box.innerHTML = '';
    var data = S.lbCache.all;
    var tot = (data && data.total) ? (' · ' + ar(data.total.runs) + ' جولة · ' + ar(data.total.pts) + ' نقطة') : '';
    var h = el('h3'); h.innerHTML = '<span>ترتيب البلدان</span>';
    var more = el('b', '', 'الكل ←'); more.onclick = function () { goLeader('all'); };
    h.appendChild(more); box.appendChild(h);
    if (!data || !data.rows || !data.rows.length) {
      box.appendChild(el('div', 'empty', 'لسه مفيش نتايج. العب إنت وابدأ ترتيب بلدك.'));
      return;
    }
    if (tot) box.appendChild(el('div', 'rk-tot', tot.replace(/^ · /, '')));
    data.rows.slice(0, 4).forEach(function (r, i) {
      var d = el('div', 'rk' + (S.me && r.cc === S.me.cc ? ' mine' : ''));
      d.innerHTML = '<span class="n">' + ar(i + 1) + '</span>' + flagImg(r.cc) +
        '<span class="c">' + nameOf(r.cc) + '</span><span class="v">' + ar(r.pts) + '</span>';
      box.appendChild(d);
      countUp(d.querySelector('.v'), r.pts, 650);
    });
  }

  /* ---------- leaderboard ---------- */
  var lbW = 'day';
  function goLeader(w) {
    show('v-leader');
    lbW = w || lbW;
    Array.prototype.forEach.call($('lb-tabs').children, function (b) { b.classList.toggle('on', b.dataset.w === lbW); });
    renderLeader();
    api('/cup/board?w=' + lbW).then(function (d) {
      if (!d || !d.rows) return;
      S.lbCache[lbW] = d; store('lbCache', S.lbCache);
      if (view === 'v-leader') renderLeader();
      if (view === 'v-home') renderHomeRank();
    }).catch(function (e) { console.log('board fail', e && e.message); });
  }
  function renderLeader() {
    var box = $('lb-list'); box.innerHTML = '';
    var d = S.lbCache[lbW];
    var lab = lbW === 'day' ? 'النهاردة' : lbW === 'week' ? 'آخر 7 أيام' : 'من أول يوم';
    if (!d) { box.appendChild(el('div', 'lbr', 'بنحسب… استنى ثانية')); $('lb-note').textContent = ''; return; }
    if (!d.rows.length) {
      box.appendChild(el('div', 'empty', 'مفيش نتايج ' + lab + ' لحد دلوقتي.<br>العب جولة وبلدك هيظهر هنا.'));
      $('lb-note').textContent = 'النقط مجموع نتايج كل اللاعبين من البلد · ' + lab;
      return;
    }
    d.rows.forEach(function (r, i) {
      var row = el('div', 'lbr' + (S.me && r.cc === S.me.cc ? ' mine' : ''));
      row.innerHTML = '<span class="n">' + ar(i + 1) + '</span>' + flagImg(r.cc) +
        '<div class="c"><div class="cn">' + nameOf(r.cc) + '</div><div class="s">' + ar(r.players) + ' لاعب · متوسط ' + ar(Math.round(r.avg)) + '</div></div>' +
        '<span class="p">' + ar(r.pts) + '</span>';
      box.appendChild(row);
    });
    $('lb-note').textContent = 'النقط مجموع نتايج كل اللاعبين من البلد · ' + lab + ' · ' + ar(d.total.runs) + ' جولة';
  }

  /* ---------- analytics (مجهول، من غير كوكيز) ---------- */
  var tracked = {};
  function track(kind) {
    if (tracked[kind]) return;
    tracked[kind] = 1;
    try {
      var d = /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
      var s = document.referrer ? (new URL(document.referrer)).hostname.replace(/^www\./, '').slice(0, 30) : 'direct';
      api('/cup/e', { k: kind, cc: (S.me && S.me.cc) || '', d: d, s: s }).catch(function () { });
    } catch (e) { }
  }


  /* ---------- الصوت (speechSynthesis) ---------- */
  var SP = (typeof window !== 'undefined' && window.speechSynthesis) ? window.speechSynthesis : null;
  var V = { on: !!store('voice'), voice: null, ok: false, checked: false };
  var speechGuard = null;
  function pickVoice() {
    if (!SP) return null;
    var vs = [];
    try { vs = SP.getVoices() || []; } catch (e) { vs = []; }
    var ar = vs.filter(function (v) { return v && /^ar/i.test(v.lang || ''); });
    if (!ar.length) return null;
    var eg = ar.filter(function (v) { return /^ar[-_]?eg/i.test(v.lang || ''); });
    return eg[0] || ar[0];
  }
  function voiceCheck() {
    V.voice = pickVoice();
    V.ok = !!V.voice;
    V.checked = true;
    paintVoice();
  }
  if (SP) {
    voiceCheck();
    try { SP.addEventListener('voiceschanged', voiceCheck); } catch (e) { }
    setTimeout(voiceCheck, 700);
    setTimeout(voiceCheck, 2000);
  }
  function stopSpeech() {
    clearTimeout(speechGuard); speechGuard = null;
    try { if (SP) SP.cancel(); } catch (e) { }
  }
  function speakSeq(lines, done) {
    if (!SP || !V.ok || !lines || !lines.length) { if (done) done(); return; }
    try { SP.cancel(); } catch (e) { }
    var i = 0, finished = false;
    function end() { if (finished) return; finished = true; if (done) done(); }
    function next() {
      if (i >= lines.length) { end(); return; }
      var u;
      try { u = new SpeechSynthesisUtterance(lines[i++]); } catch (e) { end(); return; }
      u.lang = V.voice.lang; u.voice = V.voice; u.rate = 1; u.pitch = 1; u.volume = 1;
      u.onend = next;
      u.onerror = next;
      try { SP.speak(u); } catch (e) { end(); }
    }
    next();
  }
  function paintVoice() {
    var c = $('btn-voice'), l = $('voice-lbl'), b2 = $('btn-voice2');
    if (!c) return;
    c.classList.toggle('na', !V.ok);
    c.classList.toggle('on', V.ok && V.on);
    l.textContent = !V.ok ? 'الصوت مش متاح' : (V.on ? 'الصوت شغال' : 'الصوت مقفول');
    if (b2) {
      b2.classList.toggle('off', !(V.ok && V.on));
      var u = b2.querySelector('use');
      if (u) u.setAttribute('href', (V.ok && V.on) ? '#i-speaker' : '#i-mute');
    }
  }
  function toggleVoice() {
    if (!V.ok) {
      toast('جهازك مفيش فيه صوت عربي، اللعبة شغالة عادي من غير صوت');
      return;
    }
    V.on = !V.on;
    store('voice', V.on ? 1 : 0);
    paintVoice();
    if (V.on) { speakSeq(['الصوت شغال']); toast('الصوت شغال'); }
    else { stopSpeech(); toast('الصوت اتقفل'); }
  }

  /* ---------- question picking ---------- */
  function pickQuestions() {
    var seen = store('seen') || [];
    var out = [], plan = [1, 1, 2, 2, 3];
    plan.forEach(function (d) {
      var b = QUESTIONS.filter(function (q) { return q.d === d && seen.indexOf(q.id) < 0; });
      if (!b.length) b = QUESTIONS.filter(function (q) { return q.d === d; });
      if (!b.length) b = QUESTIONS.slice();
      out.push(b[rnd(b.length)]);
    });
    for (var i = 0; i < out.length; i++) for (var j = i + 1; j < out.length; j++) {
      if (out[i].id === out[j].id) {
        var b2 = QUESTIONS.filter(function (q) { return q.d === out[j].d && q.id !== out[i].id; });
        if (b2.length) out[j] = b2[rnd(b2.length)];
      }
    }
    seen = out.map(function (q) { return q.id; }).concat(seen).slice(0, 60);
    store('seen', seen);
    return out;
  }

  /* ---------- round ---------- */
  var R = null, tick = null;
  function startRound() {
    R = { qs: pickQuestions(), i: 0, score: 0, ok: 0, t0: Date.now(), answers: [], locked: false };
    $('cardprev').style.display = 'none'; $('cardprev').innerHTML = '';
    show('v-play'); track('play');
    renderDots(); renderQ();
  }
  function renderDots() {
    var d = $('dots'); d.innerHTML = '';
    R.qs.forEach(function (_, i) {
      var c = 'dot';
      if (i < R.answers.length) c += R.answers[i].ok ? ' ok' : ' bad';
      else if (i === R.i) c += ' on';
      d.appendChild(el('span', c));
    });
  }
  function renderQ() {
    var q = R.qs[R.i];
    $('qmeta').textContent = (q.k || 'عام') + ' · سؤال ' + ar(R.i + 1) + ' من ' + ar(QPER);
    $('qtext').textContent = q.q;
    $('verdict').textContent = '';
    var opts = q.o.map(function (t, i) { return { t: t, i: i }; });
    shuffle(opts);
    R.correctPos = -1;
    for (var i = 0; i < opts.length; i++) if (opts[i].i === q.c) R.correctPos = i;
    var box = $('opts'); box.innerHTML = '';
    opts.forEach(function (o, pos) {
      var b = el('button', 'opt');
      b.type = 'button';
      b.appendChild(el('span', 'k', ['أ', 'ب', 'ج', 'د'][pos]));
      b.appendChild(el('span', 'tx', o.t));
      b.onclick = function () { answer(pos); };
      box.appendChild(b);
    });
    var speak = V.on && V.ok;
    R.voice = speak;
    var started = false;
    function beginTimer() {
      if (started) return;
      started = true;
      startTimer(speak ? QTIME_VOICE : QTIME);
    }
    if (!speak) { beginTimer(); return; }
    // وضع الصوت: بنقرا السؤال والاختيارات، وبعدها نبدأ العد
    var L = ['أ', 'ب', 'ج', 'د'];
    var lines = ['السؤال: ' + q.q];
    opts.forEach(function (o, pos) { lines.push(L[pos] + ': ' + o.t); });
    lines.push('اختار إجابة');
    $('tbar-fill').style.width = '100%';
    $('timer-n').innerHTML = '<span class="wave"><i></i><i></i><i></i></span>';
    $('timer-n').parentNode.classList.add('speaking');
    speechGuard = setTimeout(beginTimer, 1500 + lines.join(' ').length * 78);
    speakSeq(lines, beginTimer);
  }
  function startTimer(win) {
    R.win = win || QTIME;
    var end = Date.now() + R.win * 1000;
    R.locked = false;
    clearInterval(tick);
    $('timer-n').parentNode.classList.remove('speaking');
    function paint() {
      var left = Math.max(0, end - Date.now());
      $('tbar-fill').style.width = ((left / (R.win * 1000)) * 100).toFixed(1) + '%';
      var s = Math.ceil(left / 1000);
      $('timer-n').textContent = ar(s);
      $('timer-n').parentNode.classList.toggle('low', s <= 3);
      if (left <= 0) { clearInterval(tick); answer(-1); }
    }
    paint();
    tick = setInterval(paint, 100);
  }
  function answer(pos) {
    if (R.locked) return;
    R.locked = true;
    stopSpeech();
    clearInterval(tick);
    var q = R.qs[R.i], ok = pos === R.correctPos;
    Array.prototype.forEach.call($('opts').children, function (b, i) {
      if (i === R.correctPos) b.classList.add('good');
      else if (i === pos) b.classList.add('bad');
      else b.classList.add('dim');
    });
    if (ok) {
      var frac = Math.max(0, (parseFloat($('tbar-fill').style.width) || 0) / 100);
      var gain = PTS_OK + Math.round(PTS_MAX_SPEED * frac);
      R.score += gain; R.ok++;
      $('verdict').textContent = '+' + ar(gain) + ' نقطة';
      haptic(15);
    } else {
      $('verdict').textContent = pos < 0 ? 'الوقت خلص' : 'غلط';
      haptic([12, 40, 12]);
    }
    R.answers.push({ ok: ok, qid: q.id });
    renderDots();
    setTimeout(function () {
      R.i++;
      if (R.i >= QPER) finish(); else renderQ();
    }, ok ? 700 : 1100);
  }

  /* ---------- finish + submit ---------- */
  var BOTS = [
    { n: 'أحمد', cc: 'eg' }, { n: 'فهد', cc: 'sa' }, { n: 'ياسين', cc: 'ma' }, { n: 'محمود', cc: 'eg' },
    { n: 'عبدالله', cc: 'sa' }, { n: 'سلمى', cc: 'tn' }, { n: 'كريم', cc: 'eg' }, { n: 'نورة', cc: 'ae' },
    { n: 'زياد', cc: 'jo' }, { n: 'هبة', cc: 'eg' }, { n: 'ريان', cc: 'sa' }, { n: 'أمينة', cc: 'dz' }
  ];
  function botOpponent() {
    var b = BOTS[rnd(BOTS.length)], sc = 210 + rnd(330);
    return { n: b.n, cc: b.cc, sc: sc, ok: Math.min(5, Math.max(1, Math.round(sc / 130))), bot: true };
  }
  function finish() {
    stopSpeech();
    var dur = Math.round((Date.now() - R.t0) / 1000);
    var sc = R.score, okc = R.ok, tk = todayKey();
    if (S.lastDay !== tk) { S.streak = S.lastDay ? S.streak + 1 : 1; S.lastDay = tk; }
    S.played++; if (sc > S.best) S.best = sc; save();
    track('done');

    show('v-result');
    $('res-badge').className = 'res-badge tie'; $('res-badge').textContent = 'بنحسب…';
    $('res-sub').textContent = 'بندور على خصم ليك…';
    $('vs-me').innerHTML = flagImg(S.me.cc) + '<div class="nm">' + esc(S.me.n) + '</div><div class="sc">' + ar(sc) + '</div>';
    $('vs-them').innerHTML = '<div class="nm">…</div><div class="sc">—</div>';
    $('res-line').textContent = ''; $('res-stats').innerHTML = '';
    $('btn-share').disabled = true;

    api('/cup/run', { n: S.me.n, cc: S.me.cc, sc: sc, ok: okc, ms: dur * 1000, qs: R.qs.map(function (q) { return q.id; }) })
      .catch(function () { return null; })
      .then(function (d) { renderResult(sc, okc, dur, (d && d.opp) ? d.opp : botOpponent()); });
  }
  function taunt(win, opp, diff) {
    var n = esc(opp.n), c = nameOf(opp.cc);
    if (win) {
      var w = [
        n + ' من ' + c + ' خد ' + ar(diff) + ' نقطة أقل منك. لو كان شاف السؤال صح كان زمانه كسب.',
        'كسبت ' + n + ' بفارق ' + ar(diff) + ' نقطة. ' + n + ' بيقول إن النت كان وحش.',
        n + ' من ' + c + ' اتهزّم. الكارت ده يتبعتله.'
      ];
      return w[rnd(w.length)];
    }
    if (diff === 0) return 'تعادل مع ' + n + ' من ' + c + '. تعادل يعني محدش كسب، وده أسوأ من الخسارة.';
    var l = [
      n + ' كسبك بفارق ' + ar(diff) + ' نقطة. حرفيًا ' + ar(diff) + ' نقطة.',
      'خسرت من ' + n + ' من ' + c + '. الجولة الجاية هتكون أحسن إن شاء الله.',
      n + ' عدّى منك. اللي بعده لازم تاخده.'
    ];
    return l[rnd(l.length)];
  }
  function renderResult(sc, okc, dur, opp) {
    LAST = { sc: sc, ok: okc, dur: dur, opp: opp };
    var win = sc > opp.sc, tie = sc === opp.sc, diff = Math.abs(sc - opp.sc);
    var b = $('res-badge');
    b.className = 'res-badge ' + (tie ? 'tie' : win ? 'win' : 'lose');
    b.textContent = tie ? 'تعادل' : win ? 'كسبت' : 'خسرت';
    $('res-sub').textContent = 'ضد ' + opp.n + ' من ' + nameOf(opp.cc) + (opp.bot ? ' · خصم تجريبي' : ' · لاعب حقيقي');
    $('vs-me').innerHTML = flagImg(S.me.cc) + '<div class="nm">' + esc(S.me.n) + '</div><div class="sc">' + ar(sc) + '</div>';
    $('vs-them').innerHTML = flagImg(opp.cc) + '<div class="nm">' + esc(opp.n) + '</div><div class="sc">' + ar(opp.sc) + '</div>';
    $('res-line').textContent = taunt(win, opp, diff);
    var st = $('res-stats'); st.innerHTML = '';
    [[ar(okc) + '/' + ar(QPER), 'إجابات صح'], [ar(dur) + ' ثانية', 'وقت الجولة'], ['+' + ar(sc), 'لـ' + nameOf(S.me.cc)]].forEach(function (x) {
      var d = el('div', 'st'); d.appendChild(el('div', 'n', x[0])); d.appendChild(el('div', 'l', x[1])); st.appendChild(d);
    });
    $('btn-share').disabled = false;
    makeCard().then(function (cv) {
      if (!cv) return;
      LAST.canvas = cv;
      var box = $('cardprev'); box.innerHTML = ''; box.style.display = 'flex';
      cv.style.maxHeight = '150px'; cv.style.width = 'auto'; cv.style.borderRadius = '10px';
      box.appendChild(cv);
    });
  }

  /* ---------- share card ---------- */
  var LAST = null, FLAGCACHE = {};
  function loadImg(src) {
    return new Promise(function (res) {
      var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src;
    });
  }
  function getFlag(cc) {
    if (!FLAGCACHE[cc]) FLAGCACHE[cc] = loadImg('flags/' + (CMAP[cc] ? cc : 'eg') + '.svg');
    return FLAGCACHE[cc];
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n) + '…' : s; }
  function wrapText(g, text, x, y, maxW, lh, maxLines) {
    var words = text.split(' '), line = '', lines = [];
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = words[i]; } else line = t;
    }
    if (line) lines.push(line);
    lines.slice(0, maxLines).forEach(function (l, i) { g.fillText(l, x, y + i * lh); });
  }
  function drawFlag(g, im, x, y, w, h) {
    g.save(); rr(g, x, y, w, h, 8); g.clip();
    if (im) g.drawImage(im, x, y, w, h);
    else { g.fillStyle = '#123B34'; g.fillRect(x, y, w, h); }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3; rr(g, x, y, w, h, 8); g.stroke();
  }
  function makeCard() {
    var W = 1080, H = 1350;
    return Promise.all([getFlag(S.me.cc), getFlag(LAST.opp.cc)]).then(function (imgs) {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var g = c.getContext('2d');
      var bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0C3A33'); bg.addColorStop(1, '#061D1A');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      var rg = g.createRadialGradient(W / 2, 140, 40, W / 2, 140, 820);
      rg.addColorStop(0, 'rgba(18,118,107,.55)'); rg.addColorStop(1, 'rgba(18,118,107,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);

      var F = '"Cairo","Segoe UI",Arial,sans-serif';
      g.textAlign = 'center'; g.direction = 'rtl';
      g.fillStyle = '#F2B33D'; g.font = '700 38px ' + F;
      g.fillText('مين أذكى؟ · كأس العرب', W / 2, 118);

      var win = LAST.sc > LAST.opp.sc, tie = LAST.sc === LAST.opp.sc;
      g.font = '900 92px ' + F;
      g.fillStyle = tie ? '#F2B33D' : win ? '#7BE3AC' : '#FFB3B3';
      g.fillText(tie ? 'تعادل' : win ? 'كسبت' : 'خسرت', W / 2, 268);

      g.fillStyle = '#FBF4E8'; g.font = '900 168px ' + F;
      g.fillText(ar(LAST.sc), W / 2, 452);
      g.font = '700 32px ' + F; g.fillStyle = '#9DB5AE';
      g.fillText('من 800 نقطة', W / 2, 502);

      // vs block
      g.fillStyle = 'rgba(255,255,255,.055)'; rr(g, 60, 552, W - 120, 300, 36); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2; rr(g, 60, 552, W - 120, 300, 36); g.stroke();
      drawFlag(g, imgs[0], W / 2 + 190, 588, 96, 72);
      drawFlag(g, imgs[1], W / 2 - 286, 588, 96, 72);
      g.fillStyle = '#FBF4E8'; g.font = '800 34px ' + F;
      g.fillText(trunc(S.me.n, 10), W / 2 + 238, 706);
      g.fillText(trunc(LAST.opp.n, 10), W / 2 - 238, 706);
      g.font = '900 64px ' + F;
      g.fillStyle = '#F2B33D'; g.fillText(ar(LAST.sc), W / 2 + 238, 788);
      g.fillStyle = '#DDE9E5'; g.fillText(ar(LAST.opp.sc), W / 2 - 238, 788);
      g.fillStyle = '#7E958F'; g.font = '800 24px ' + F;
      g.fillText('أنت', W / 2 + 238, 566 + 16);
      g.fillText('الخصم', W / 2 - 238, 566 + 16);
      g.fillStyle = '#7E958F'; g.font = '900 26px ' + F;
      g.fillText('ضد', W / 2, 640);

      g.fillStyle = '#DDE9E5'; g.font = '700 36px ' + F;
      wrapText(g, taunt(win, LAST.opp, Math.abs(LAST.sc - LAST.opp.sc)), W / 2, 950, W - 220, 54, 3);

      g.fillStyle = '#F2B33D'; g.font = '800 38px ' + F;
      g.fillText('+' + ar(LAST.sc) + ' نقطة لـ' + nameOf(S.me.cc), W / 2, 1150);

      g.fillStyle = 'rgba(255,255,255,.09)'; rr(g, 90, 1200, W - 180, 92, 24); g.fill();
      g.fillStyle = '#FBF4E8'; g.font = '800 30px ' + F;
      g.fillText('العب إنت كمان · مين أذكى؟', W / 2, 1258);
      return c;
    });
  }
  function shareCard() {
    if (!LAST || !LAST.canvas) { toast('استنى ثانية…'); return; }
    $('btn-share').disabled = true;
    var done = function () { $('btn-share').disabled = false; };
    LAST.canvas.toBlob(function (blob) {
      if (!blob) { done(); return; }
      var file;
      try { file = new File([blob], 'kas-al-arab.png', { type: 'image/png' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: 'مين أذكى؟ كأس العرب' }).then(done).catch(done);
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'kas-al-arab.png';
        document.body.appendChild(a); a.click(); a.remove();
        toast('الكارت اتحمّل · ابعته على واتساب');
        setTimeout(done, 800);
      }
    }, 'image/png');
  }


  /* ---------- حيوية الرئيسية ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var clockT = null;
  function startClock() {
    function paint() {
      var c = $('clock'); if (!c) return;
      var d = new Date();
      c.querySelector('b').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }
    paint(); clearInterval(clockT); clockT = setInterval(paint, 20000);
  }
  function buildTicker() {
    var box = $('ticker'); if (!box || box.dataset.done) return;
    var mine = S.me ? S.me.cc : 'eg';
    var list = COUNTRIES.slice().sort(function (a, b) { return (a.c === mine ? -1 : 0) - (b.c === mine ? -1 : 0); });
    var html = '';
    list.forEach(function (x) {
      html += '<span class="tk">' + flagImg(x.c) + (x.c === mine ? '<b>' + x.n + '</b>' : x.n) + '</span>';
    });
    box.innerHTML = html + html;
    box.dataset.done = '1';
  }
  var qpT = null;
  function startQpeek() {
    if (qpT) return;
    function pick() {
      if (view !== 'v-home') return;
      var t = $('qpeek-t'), k = $('qpeek-k');
      if (!t || !k) return;
      var q = QUESTIONS[rnd(QUESTIONS.length)];
      t.classList.add('out');
      setTimeout(function () { k.textContent = q.k; t.textContent = q.q; t.classList.remove('out'); }, 280);
    }
    setTimeout(pick, 1400);
    qpT = setInterval(pick, 3800);
  }
  function countUp(node, to, ms) {
    if (!node) return;
    var t0 = Date.now();
    function step() {
      var p = Math.min(1, (Date.now() - t0) / (ms || 600));
      node.textContent = ar(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    }
    step();
  }
  function introHTML() {
    return '<div class="stage">' +
      '<div class="iph iph1">' +
      '<div class="qt">عاصمة المغرب؟</div>' +
      '<div class="iop"><span class="kk">أ</span>الدار البيضاء</div>' +
      '<div class="iop hit"><span class="kk">ب</span>الرباط</div>' +
      '<div class="iop"><span class="kk">ج</span>مراكش</div>' +
      '<svg class="tap" width="26" height="26" style="color:#FBF4E8"><use href="#i-tap"/></svg>' +
      '</div>' +
      '<div class="iph iph2">' +
      '<div class="tring">8</div>' +
      '<div class="tbar2"><i></i></div>' +
      '<div class="cap">8 ثواني للسؤال</div>' +
      '</div>' +
      '<div class="iph iph3">' +
      '<div class="idots"><span></span><span></span><span></span><span></span><span></span></div>' +
      '<div class="cap">5 أسئلة · نتيجتك <b>لبلدك</b></div>' +
      '</div>' +
      '</div><div class="skip">دوس في أي مكان تبدأ</div>';
  }
  var introOpen = false;
  function showIntro(force) {
    if (introOpen) return;
    if (!force && store('intro')) return;
    introOpen = true;
    var o = document.createElement('div');
    o.className = 'intro'; o.innerHTML = introHTML();
    document.body.appendChild(o);
    var closed = false;
    function close() {
      if (closed) return;
      closed = true; store('intro', 1);
      o.classList.add('out');
      setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); introOpen = false; }, 320);
    }
    o.addEventListener('click', close);
    setTimeout(close, 3500);
  }

  function loadBoard() {
    S.lbAt = Date.now();
    api('/cup/board?w=all').then(function (d) {
      if (!d || !d.rows) return;
      S.lbCache.all = d; store('lbCache', S.lbCache);
      if (view === 'v-home') renderHomeRank();
    }).catch(function () { });
  }

  /* ---------- wiring ---------- */
  function init() {
    initOnboard();
    $('btn-play').onclick = startRound;
    $('btn-replay').onclick = function () { showIntro(true); };
    $('btn-voice').onclick = toggleVoice;
    $('btn-voice2').onclick = toggleVoice;
    $('btn-again').onclick = startRound;
    $('btn-share').onclick = shareCard;
    $('btn-leader').onclick = function () { goLeader('all'); };
    $('btn-leader2').onclick = function () { goLeader('all'); };
    $('btn-back').onclick = goHome;
    $('btn-quit').onclick = function () {
      clearInterval(tick); stopSpeech();
      if (confirm('تسيب الجولة؟ النتيجة مش هتتحسب.')) goHome(); else if (R && !R.locked) startTimer(R.win);
    };
    Array.prototype.forEach.call($('lb-tabs').children, function (b) { b.onclick = function () { goLeader(b.dataset.w); }; });
    if (S.me) {
      goHome(); track('view');
      loadBoard();
    } else { show('v-onboard'); track('view'); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
