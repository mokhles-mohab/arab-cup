/* مين أذكى؟ كأس العرب */
(function () {
  'use strict';

  var API = window.CUP_API === undefined ? 'https://arab-cup.mokhles-numboard.workers.dev' : window.CUP_API;
  var LIVES = 5, QTIME = 8, QTIME_VOICE = 12, PTS_OK = 100, PTS_MAX_SPEED = 60;
  /* بانر الجايزة في شاشة الترتيب — سيبه فاضي وهو مش بيظهر خالص */
  var PRIZE = '';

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
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1700); }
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
    ['v-onboard', 'v-home', 'v-play', 'v-result', 'v-cup'].forEach(function (v) { $(v).classList.toggle('on', v === id); });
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
    paintVoice();
    paintHomeWheel();
    setTimeout(function () { if (view === 'v-home') showIntro(false); }, 320);
  }

  /* ---------- الترتيب ---------- */
  var CUP = { by: 'players', w: 'week', data: {} };
  function cupKey() { return CUP.by + ':' + CUP.w; }
  function openCup(by) {
    if (by) CUP.by = by;
    show('v-cup');
    paintCup();
    loadCup();
  }
  function paintCup() {
    Array.prototype.forEach.call($('cup-by').children, function (b) { b.classList.toggle('on', b.dataset.by === CUP.by); });
    Array.prototype.forEach.call($('cup-w').children, function (b) { b.classList.toggle('on', b.dataset.w === CUP.w); });
    var p = $('prize');
    if (PRIZE) { p.hidden = false; p.innerHTML = '<svg width="15" height="15" style="vertical-align:-2px;margin-left:6px"><use href="#i-trophy"/></svg>' + esc(PRIZE); }
    else p.hidden = true;
  }
  function loadCup() {
    var k = cupKey();
    if (CUP.data[k]) renderCup(); else $('cup-body').innerHTML = '<div class="cup-load">بنحسب…</div>';
    var q = '/cup/top?w=' + CUP.w + '&by=' + CUP.by + (S.me ? '&n=' + encodeURIComponent(S.me.n) + '&cc=' + S.me.cc : '');
    api(q).then(function (d) {
      if (!d || !d.rows) return;
      CUP.data[k] = d;
      if (view === 'v-cup' && cupKey() === k) renderCup();
    }).catch(function () {
      if (view === 'v-cup' && cupKey() === k) $('cup-body').innerHTML = '<div class="cup-empty">مش عارفين نجيب الترتيب دلوقتي.<br>جرّب تاني بعد شوية.</div>';
    });
  }
  function cupIsMe(r) {
    if (!S.me) return false;
    if (CUP.by === 'countries') return r.cc === S.me.cc;
    return r.n === S.me.n && r.cc === S.me.cc;
  }
  function cupName(r) { return CUP.by === 'countries' ? nameOf(r.cc) : (r.n || 'لاعب'); }
  function cupScore(r) { return ar(CUP.by === 'countries' ? r.pts : r.sc); }
  function cupSub(r) { return CUP.by === 'countries' ? ar(r.players) + ' لاعب' : (r.cc ? nameOf(r.cc) : ''); }
  function cupRow(r, rank, mine) {
    var row = el('div', 'cup-row' + (mine ? ' mine' : ''));
    var av = CUP.by === 'countries'
      ? flagImg(r.cc)
      : '<span class="av">' + esc(String(cupName(r)).slice(0, 1)) + '</span>';
    row.innerHTML = '<span class="n">' + ar(rank) + '</span>' + av +
      '<div class="c"><div class="cn">' + esc(cupName(r)) + '</div><div class="s">' + esc(cupSub(r)) + '</div></div>' +
      '<span class="p">' + cupScore(r) + (r.b ? ' <i class="bx2">×2</i>' : '') + '</span>';
    return row;
  }
  function renderCup() {
    var d = CUP.data[cupKey()]; if (!d) return;
    var box = $('cup-body'); box.innerHTML = '';
    var label = CUP.w === 'day' ? 'النهاردة' : CUP.w === 'week' ? 'الأسبوع ده' : 'من الأول';
    var rows = d.rows || [];
    if (!rows.length) {
      box.appendChild(el('div', 'cup-empty', 'مفيش نتايج ' + label + ' لحد دلوقتي. العب جولة وابقى أول واحد.'));
      return;
    }
    var pod = el('div', 'podium');
    [1, 0, 2].forEach(function (idx) {
      var r = rows[idx]; if (!r) return;
      var rank = idx + 1;
      var p = el('div', 'pod p' + rank);
      var who = el('div', 'pwho');
      who.innerHTML = CUP.by === 'countries' ? flagImg(r.cc)
        : '<span class="av">' + esc(String(cupName(r)).slice(0, 1)) + '</span>';
      p.appendChild(el('div', 'medal', ar(rank)));
      p.appendChild(who);
      p.appendChild(el('div', 'pname', cupName(r)));
      p.appendChild(el('div', 'pscore', cupScore(r)));
      p.appendChild(el('div', 'pbar'));
      pod.appendChild(p);
    });
    box.appendChild(pod);
    var rest = rows.slice(3, 20);
    if (rest.length) {
      var list = el('div', 'cup-list');
      rest.forEach(function (r, i) { list.appendChild(cupRow(r, i + 4, cupIsMe(r))); });
      box.appendChild(list);
    } else {
      box.appendChild(el('div', 'cup-note', 'مفيش حد تاني في الترتيب ' + label + ' لحد دلوقتي.'));
    }
    var mineInList = rows.slice(0, 20).some(cupIsMe);
    if (!mineInList) {
      var pin = el('div', 'cup-pin');
      if (d.me && CUP.by === 'players') { pin.appendChild(cupRow(d.me, d.me.rank || '—', true)); }
      else if (S.me) {
        pin.appendChild(el('div', 'cup-empty', (CUP.by === 'countries' ? 'بلدك' : 'انت') + ' لسه مفيش ليك نتايج ' + label + '.'));
      }
      box.appendChild(pin);
    }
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


  /* ---------- settings ---------- */
  function openSheet() {
    var sh = $('sheet'); if (!sh) return;
    sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false'); paintVoice();
  }
  function closeSheet() {
    var sh = $('sheet'); if (!sh) return;
    sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true'); stopAudio();
  }

  /* ---------- الصوت (ملفات جاهزة في audio/) ---------- */
  var AUD = { on: !!store('voice'), cur: null, files: {}, items: null, ansFiles: {}, ansItems: null, buf: {}, dead: {}, cue: { ok: 'audio/ok.mp3', no: 'audio/no.mp3' } };
  var speechGuard = null;

  function loadOne(url, slot, filesSlot) {
    try {
      fetch(url, { cache: 'force-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) return;
          AUD[slot] = d.items || d;
          AUD[filesSlot] = d.files || {};
        })
        .catch(function () { });
    } catch (e) { }
  }
  function loadManifest() {
    loadOne('audio/manifest.json', 'items', 'files');
    loadOne('audio/answer-manifest.json', 'ansItems', 'ansFiles');
  }
  function itemOf(id, which) {
    var map = which === 'ans' ? AUD.ansItems : AUD.items;
    var files = which === 'ans' ? AUD.ansFiles : AUD.files;
    var it = map && map[id];
    if (!it || !it.f) return null;
    var f = files[it.f] || ('audio/' + (which === 'ans' && !/^ans-/.test(it.f) ? 'ans-' : '') + it.f);
    if (!/\.mp3$/i.test(f)) f += '.mp3';
    return { src: f, s: it.s, e: it.e };
  }
  function srcOf(id) { var it = itemOf(id); return it ? it.src : null; }
  function audioFor(src) {
    if (!AUD.buf[src]) { try { var a = new Audio(); a.preload = 'auto'; a.src = src; AUD.buf[src] = a; } catch (e) { return null; } }
    return AUD.buf[src];
  }
  function preloadClip(id) {
    if (!AUD.on || !id || AUD.dead[id]) return;
    var src = srcOf(id);
    if (src) audioFor(src);
  }
  function stopAudio() {
    clearTimeout(speechGuard); speechGuard = null;
    if (!AUD.cur) return;
    try { AUD.cur.pause(); } catch (e) { }
    AUD.cur = null;
  }
  /* لو الملف أو الـ manifest مش موجود، اللعبة بتكمل في صمت من غير أي رسالة */
  function playClip(id, done, which) {
    if (!AUD.on || !id || AUD.dead[id]) { if (done) done(); return; }
    var it = itemOf(id, which);
    var src = it ? it.src : (AUD.cue[id] || null);
    if (!src) { if (done) done(); return; }
    var a = audioFor(src);
    if (!a) { if (done) done(); return; }
    stopAudio();
    AUD.cur = a;
    var finished = false, wd = null;
    function end() {
      if (finished) return;
      finished = true;
      clearTimeout(wd);
      a.ontimeupdate = null; a.onended = null; a.onerror = null;
      try { a.pause(); } catch (e) { }
      if (AUD.cur === a) AUD.cur = null;
      if (done) done();
    }
    var s0 = it && typeof it.s === 'number' ? it.s : 0;
    var e0 = it && typeof it.e === 'number' ? it.e : 0;
    a.onerror = function () { AUD.dead[id] = 1; end(); };
    a.onended = end;
    if (e0 > s0) {
      a.ontimeupdate = function () { if (a.currentTime >= e0) end(); };
      wd = setTimeout(end, Math.max(6000, (e0 - s0 + 6) * 1000));
    } else {
      wd = setTimeout(end, 45000);
    }
    try {
      if (s0 > 0) a.currentTime = s0;
      var p = a.play();
      if (p && p.catch) p.catch(function () { AUD.dead[id] = 1; end(); });
    } catch (e) { AUD.dead[id] = 1; end(); }
  }

  function paintVoice() {
    var sw = $('btn-voice'), b2 = $('btn-voice2');
    if (sw) { sw.classList.toggle('on', AUD.on); sw.setAttribute('aria-pressed', AUD.on ? 'true' : 'false'); }
    if (b2) {
      b2.classList.toggle('off', !AUD.on);
      var u = b2.querySelector('use');
      if (u) u.setAttribute('href', AUD.on ? '#i-speaker' : '#i-mute');
    }
  }

  function toggleVoice() {
    AUD.on = !AUD.on;
    store('voice', AUD.on ? 1 : 0);
    if (!AUD.on) stopAudio();
    paintVoice();
    toast(AUD.on ? 'الصوت شغال' : 'الصوت اتقفل');
    if (AUD.on && R && R.qs && R.qs[R.i]) playClip(R.qs[R.i].id, null);
  }

  function tryVoice() {
    AUD.on = true; store('voice', 1); paintVoice();
    playClip('ok', null);
  }

  loadManifest();

  /* ---------- عجلة الحظ والكروت ---------- */
  var SPIN_MAX = 5, SPIN_MS = 3600000;
  var G = { spins: 5, last: 0, x2: 0, life: 0, skip: 0, cards: {}, done: {} };
  var WHEEL = ['x2', 'card', 'life', 'skip', 'card', 'x2', 'card', 'life'];
  var WLBL = { x2: '×2', card: 'كارت', life: '+١', skip: 'تخطي' };
  var WCOL = { x2: '#F2B33D', card: '#2E7D6B', life: '#2FBF71', skip: '#7E6BC4' };
  var WPOOL = { x2: 22, card: 36, life: 22, skip: 20 };
  var SETS = [
    { id: 'flags', n: 'أعلام', cards: [
      { id: 'eg', n: 'مصر', flag: 'eg' }, { id: 'sa', n: 'السعودية', flag: 'sa' },
      { id: 'ma', n: 'المغرب', flag: 'ma' }, { id: 'tn', n: 'تونس', flag: 'tn' }] },
    { id: 'cups', n: 'كؤوس', cards: [
      { id: 'gold', n: 'كأس ذهبي', ico: 'i-trophy' }, { id: 'medal', n: 'ميدالية', ico: 'i-medal' },
      { id: 'star', n: 'نجمة', ico: 'i-star' }, { id: 'crown', n: 'تاج', ico: 'i-crown' }] }
  ];

  function loadG() {
    var s = store('game');
    if (s && typeof s === 'object') {
      G.spins = typeof s.spins === 'number' ? s.spins : SPIN_MAX;
      G.last = s.last || 0; G.x2 = s.x2 || 0; G.life = s.life || 0; G.skip = s.skip || 0;
      G.cards = s.cards || {}; G.done = s.done || {};
    }
    regen();
  }
  function saveG() {
    store('game', { spins: G.spins, last: G.last, x2: G.x2, life: G.life, skip: G.skip, cards: G.cards, done: G.done });
  }
  function regen() {
    var now = Date.now();
    if (!G.last) G.last = now;
    if (G.spins >= SPIN_MAX) { G.spins = SPIN_MAX; G.last = now; saveG(); return; }
    var add = Math.floor((now - G.last) / SPIN_MS);
    if (add > 0) {
      G.spins = Math.min(SPIN_MAX, G.spins + add);
      G.last = G.spins >= SPIN_MAX ? now : G.last + add * SPIN_MS;
      saveG();
    }
  }
  function cardKey(s, c) { return s + ':' + c; }
  function totalCards() { var n = 0; SETS.forEach(function (s) { n += s.cards.length; }); return n; }
  function cardCount() { return Object.keys(G.cards).length; }
  function nextSpinText() {
    if (G.spins > 0) return '';
    var left = SPIN_MS - (Date.now() - G.last);
    var m = Math.max(1, Math.ceil(left / 60000));
    return m >= 60 ? 'بعد ' + ar(Math.round(m / 60)) + ' ساعة' : 'بعد ' + ar(m) + ' دقيقة';
  }

  function buildWheel() {
    var box = $('wheelspin'); if (!box || box.dataset.done) return;
    var n = WHEEL.length, R = 98, cx = 100, cy = 100, svg = '';
    for (var i = 0; i < n; i++) {
      var per = 360 / n, a0 = (i * per - 90) * Math.PI / 180, a1 = ((i + 1) * per - 90) * Math.PI / 180;
      var x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
      var x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
      var mid = i * per + per / 2 - 90, mr = mid * Math.PI / 180;
      var mx = cx + 60 * Math.cos(mr), my = cy + 60 * Math.sin(mr);
      svg += '<path d="M' + cx + ' ' + cy + ' L' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
        ' A' + R + ' ' + R + ' 0 0 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Z" fill="' + WCOL[WHEEL[i]] +
        '" opacity="' + (i % 2 ? '.78' : '1') + '"/>';
      svg += '<text x="' + mx.toFixed(1) + '" y="' + my.toFixed(1) + '" fill="#08241F" font-size="12.5" font-weight="900"' +
        ' text-anchor="middle" dominant-baseline="middle" transform="rotate(' + (mid + 90).toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1) + ')">' + WLBL[WHEEL[i]] + '</text>';
    }
    box.innerHTML = '<svg viewBox="0 0 200 200" width="100%" height="100%">' + svg + '</svg>';
    box.dataset.done = '1';
  }

  var spinAngle = 0, spinning = false;
  function pickKind() {
    var tot = 0, k; for (k in WPOOL) tot += WPOOL[k];
    var r = Math.random() * tot;
    for (k in WPOOL) { r -= WPOOL[k]; if (r <= 0) return k; }
    return 'card';
  }
  function spinWheel() {
    if (spinning) return;
    regen();
    if (G.spins <= 0) { toast('خلصت اللفّات · ' + nextSpinText()); return; }
    spinning = true;
    G.spins--; saveG();
    var kind = pickKind();
    var idx = -1;
    for (var i = 0; i < WHEEL.length; i++) { if (WHEEL[i] === kind) { idx = i; if (Math.random() < .5) break; } }
    var per = 360 / WHEEL.length;
    var base = Math.ceil(spinAngle / 360) * 360;
    spinAngle = base + 360 * 3 + (360 - (idx * per + per / 2));
    var el2 = $('wheelspin');
    el2.style.transition = 'transform 3.2s cubic-bezier(.16,.86,.2,1)';
    el2.style.transform = 'rotate(' + spinAngle.toFixed(1) + 'deg)';
    paintWheelUI();
    setTimeout(function () { spinning = false; giveReward(kind); }, 3300);
  }
  function giveCard() {
    var pool = [];
    SETS.forEach(function (s) {
      s.cards.forEach(function (c) { if (!G.cards[cardKey(s.id, c.id)]) pool.push({ s: s, c: c }); });
    });
    if (!pool.length) return null;
    var pick = pool[rnd(pool.length)];
    G.cards[cardKey(pick.s.id, pick.c.id)] = 1;
    var full = pick.s.cards.every(function (c) { return G.cards[cardKey(pick.s.id, c.id)]; });
    if (full && !G.done[pick.s.id]) {
      G.done[pick.s.id] = 1;
      G.spins = Math.min(SPIN_MAX, G.spins + 5);
      return pick.c.n + ' · كملت مجموعة ' + pick.s.n + ' · +' + ar(5) + ' لفّات';
    }
    return pick.c.n;
  }
  function giveReward(kind) {
    var m = '';
    if (kind === 'x2') {
      if (G.x2) { G.spins = Math.min(SPIN_MAX, G.spins + 1); m = 'عندك ×2 أصلاً · خدت لفّة'; }
      else { G.x2 = 1; m = 'الجولة الجاية نقطها ×2'; }
    } else if (kind === 'life') {
      if (G.life >= 2) { G.spins = Math.min(SPIN_MAX, G.spins + 1); m = 'عندك محاولات زيادة · خدت لفّة'; }
      else { G.life++; m = 'محاولة زيادة في الجولة الجاية'; }
    } else if (kind === 'skip') {
      if (G.skip >= 1) { G.spins = Math.min(SPIN_MAX, G.spins + 1); m = 'عندك تخطي · خدت لفّة'; }
      else { G.skip = 1; m = 'تخطي سؤال في الجولة الجاية'; }
    } else {
      var got = giveCard();
      if (got) m = 'كارت: ' + got;
      else { G.spins = Math.min(SPIN_MAX, G.spins + 2); m = 'الكروت كاملة · خدت لفّتين'; }
    }
    saveG(); paintWheelUI(); paintHomeWheel();
    var sr = $('spin-res'); if (sr) sr.textContent = m;
  }
  function paintWheelUI() {
    var n = $('spin-n'); if (n) n.textContent = ar(G.spins);
    var b = $('btn-spin'); if (b) { b.disabled = G.spins <= 0 || spinning; b.textContent = G.spins > 0 ? 'لف العجلة' : 'مفيش لفّات'; }
    var cn = $('cards-n'); if (cn) cn.textContent = ar(cardCount()) + '/' + ar(totalCards());
    var sr = $('spin-res');
    if (sr && !spinning && G.spins <= 0) sr.textContent = 'لفّة جديدة ' + nextSpinText();
  }
  function paintHomeWheel() {
    var badge = $('wheel-badge'); if (!badge) return;
    regen();
    if (G.spins > 0) { badge.hidden = false; badge.textContent = ar(G.spins); }
    else badge.hidden = true;
  }
  function paintResultWheel() {
    var b = $('res-wheel'); if (!b) return;
    regen();
    if (G.spins > 0) { b.hidden = false; b.innerHTML = 'عندك ' + ar(G.spins) + ' لفّة · <b>لف العجلة</b>'; }
    else b.hidden = true;
  }
  function openWheel() {
    var w = $('wheel'); if (!w) return;
    buildWheel(); paintWheelUI();
    w.classList.add('on'); w.setAttribute('aria-hidden', 'false');
  }
  function closeWheel() { var w = $('wheel'); if (!w) return; w.classList.remove('on'); w.setAttribute('aria-hidden', 'true'); }
  function openCards() {
    var c = $('cards'); if (!c) return;
    var box = $('cards-body'); box.innerHTML = '';
    SETS.forEach(function (s) {
      var have = s.cards.filter(function (x) { return G.cards[cardKey(s.id, x.id)]; }).length;
      var wrap = el('div', 'setbox');
      var hd = el('div', 'seth');
      hd.innerHTML = '<span>' + s.n + '</span><b>' + ar(have) + '/' + ar(s.cards.length) + '</b>';
      wrap.appendChild(hd);
      var grid = el('div', 'cardgrid');
      s.cards.forEach(function (x) {
        var got = !!G.cards[cardKey(s.id, x.id)];
        var t = el('div', 'card' + (got ? ' got' : ''));
        t.innerHTML = (x.flag ? '<img class="flagimg" src="flags/' + x.flag + '.svg" alt="">'
          : '<svg width="22" height="22" style="color:var(--gold)"><use href="#' + x.ico + '"/></svg>') +
          '<span>' + x.n + '</span>';
        grid.appendChild(t);
      });
      wrap.appendChild(grid);
      if (G.done[s.id]) wrap.appendChild(el('div', 'setdone', 'المجموعة كاملة'));
      box.appendChild(wrap);
    });
    c.classList.add('on'); c.setAttribute('aria-hidden', 'false');
  }
  function closeCards() { var c = $('cards'); if (!c) return; c.classList.remove('on'); c.setAttribute('aria-hidden', 'true'); }

  /* ---------- question picking ---------- */
  function buildPool() {
    var answered = store('seen') || [];
    var byD = { 1: [], 2: [], 3: [] };
    QUESTIONS.forEach(function (q) { (byD[q.d] || byD[1]).push(q); });
    function order(list) {
      return list.slice().sort(function (a, b) {
        var ia = answered.indexOf(a.id), ib = answered.indexOf(b.id);
        if (ia < 0 && ib < 0) return Math.random() - 0.5;
        if (ia < 0) return -1;
        if (ib < 0) return 1;
        return ib - ia;
      });
    }
    var pools = { 1: order(byD[1]), 2: order(byD[2]), 3: order(byD[3]) };
    var idx = { 1: 0, 2: 0, 3: 0 }, used = {}, out = [];
    for (var i = 0; i < QUESTIONS.length; i++) {
      var want = Math.min(3, 1 + Math.floor(i / 2)), q = null;
      for (var t = 0; t < 3 && !q; t++) {
        var d = ((want - 1 + t) % 3) + 1;
        while (idx[d] < pools[d].length && used[pools[d][idx[d]].id]) idx[d]++;
        if (idx[d] < pools[d].length) q = pools[d][idx[d]++];
      }
      if (!q) break;
      used[q.id] = 1;
      out.push(q);
    }
    return out;
  }

  /* ---------- round ---------- */
  var R = null, tick = null;
  function startRound() {
    R = { qs: buildPool(), i: 0, score: 0, ok: 0, lives: LIVES + (G.life || 0), t0: Date.now(), answers: [], locked: false };
    if (G.life) { G.life = 0; saveG(); }
    paintSkip();
    $('cardprev').style.display = 'none'; $('cardprev').innerHTML = '';
    show('v-play'); track('play');
    preloadClip(R.qs[0].id); if (R.qs[1]) preloadClip(R.qs[1].id);
    renderLives(); renderQ();
  }
  function paintSkip() {
    var b = $('btn-skip'); if (!b) return;
    if (R && G.skip > 0) b.hidden = false; else b.hidden = true;
  }
  function skipQuestion() {
    if (!R || R.locked || !G.skip) return;
    G.skip = 0; saveG(); paintSkip();
    answer(-2);
  }
  function renderLives() {
    var d = $('dots'); d.innerHTML = '';
    var n = Math.max(LIVES, R ? R.lives : LIVES);
    for (var i = 0; i < n; i++) d.appendChild(el('span', 'life' + (i < R.lives ? '' : ' lost')));
  }
  function renderQ() {
    var q = R.qs[R.i];
    $('qmeta').textContent = (q.k || 'عام') + ' · سؤال ' + ar(R.i + 1);
    $('qtext').textContent = q.q;
    $('verdict').textContent = '';
    var fx = $('fix'); if (fx) { fx.textContent = ''; fx.classList.remove('on'); }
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
    var speak = AUD.on;
    R.voice = speak;
    R.locked = false;                      // الإجابة مفتوحة من أول لحظة
    var clip = speak ? itemOf(q.id) : null;
    var clipLen = clip && clip.e > clip.s ? Math.ceil(clip.e - clip.s) : 0;
    // المؤقت بيبدأ مع السؤال نفسه؛ ووقت الصوت بيبقى جوه المهلة مش قبلها
    startTimer(speak ? Math.max(QTIME_VOICE, clipLen + QTIME) : QTIME);
    if (speak) {
      $('timer-n').parentNode.classList.add('speaking');
      playClip(q.id, null);
      if (R.qs[R.i + 1]) preloadClip(R.qs[R.i + 1].id);
    }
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
    stopAudio();
    clearInterval(tick);
    var q = R.qs[R.i], skipped = pos === -2, ok = !skipped && pos === R.correctPos;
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
      var letter = ['أ', 'ب', 'ج', 'د'][R.correctPos];
      var right = q.o[q.c];
      $('verdict').textContent = skipped ? 'اتخطى' : (pos < 0 ? 'الوقت خلص' : 'غلط');
      var fixEl = $('fix');
      if (fixEl) { fixEl.textContent = 'الإجابة الصح: ' + letter + ') ' + right; fixEl.classList.add('on'); }
      haptic([12, 40, 12]);
    }
    if (!ok && !skipped) R.lives = Math.max(0, R.lives - 1);
    R.answers.push({ ok: ok, qid: q.id });
    renderLives();
    var moved = false, minPassed = false, audioReady = false, cap = null;
    function advance() {
      if (moved) return;
      moved = true;
      clearTimeout(cap);
      R.i++;
      if (R.lives <= 0) finish('lives');
      else if (R.i >= R.qs.length) finish('bank');
      else renderQ();
    }
    function tryAdvance() { if (minPassed && audioReady) advance(); }
    setTimeout(function () { minPassed = true; tryAdvance(); }, ok ? 700 : 1100);
    if (!AUD.on) { audioReady = true; tryAdvance(); return; }
    cap = setTimeout(advance, 7000);
    if (skipped) { audioReady = true; return; }
    if (ok) {
      playClip('ok', null);
      setTimeout(function () { audioReady = true; tryAdvance(); }, 600);
    }
    else {
      playClip('no', function () {
        playClip(q.id, function () { audioReady = true; tryAdvance(); }, 'ans');
      });
    }
  }

  /* ---------- finish + submit ---------- */
  var BOTS = [
    { n: 'أحمد', cc: 'eg' }, { n: 'فهد', cc: 'sa' }, { n: 'ياسين', cc: 'ma' }, { n: 'محمود', cc: 'eg' },
    { n: 'عبدالله', cc: 'sa' }, { n: 'سلمى', cc: 'tn' }, { n: 'كريم', cc: 'eg' }, { n: 'نورة', cc: 'ae' },
    { n: 'زياد', cc: 'jo' }, { n: 'هبة', cc: 'eg' }, { n: 'ريان', cc: 'sa' }, { n: 'أمينة', cc: 'dz' }
  ];
  function botOpponent() {
    var b = BOTS[rnd(BOTS.length)];
    var sc = Math.max(150, Math.round((R.score || 400) * (0.55 + Math.random() * 0.75)));
    return { n: b.n, cc: b.cc, sc: sc, ok: Math.max(1, Math.round(sc / 140)), bot: true };
  }
  function finish(reason) {
    stopAudio();
    R.end = reason || 'lives';
    var dur = Math.round((Date.now() - R.t0) / 1000);
    var boost = G.x2 ? 2 : 1;
    if (G.x2) { G.x2 = 0; saveG(); }
    var sc = R.score * boost, okc = R.ok, tk = todayKey();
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

    api('/cup/run', { n: S.me.n, cc: S.me.cc, sc: sc, ok: okc, ms: dur * 1000, b: boost === 2 ? 1 : 0, qs: R.qs.slice(0, R.answers.length).map(function (q) { return q.id; }) })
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
    LAST = { sc: sc, ok: okc, dur: dur, opp: opp, n: (R && R.answers) ? R.answers.length : 0, boost: (R && R.boost) || 1 };
    var win = sc > opp.sc, tie = sc === opp.sc, diff = Math.abs(sc - opp.sc);
    var b = $('res-badge');
    b.className = 'res-badge ' + (tie ? 'tie' : win ? 'win' : 'lose');
    b.textContent = tie ? 'تعادل' : win ? 'كسبت' : 'خسرت';
    $('res-sub').textContent = 'ضد ' + opp.n + ' من ' + nameOf(opp.cc) + (opp.bot ? ' · خصم تجريبي' : ' · لاعب حقيقي');
    $('vs-me').innerHTML = flagImg(S.me.cc) + '<div class="nm">' + esc(S.me.n) + '</div><div class="sc">' + ar(sc) + '</div>';
    $('vs-them').innerHTML = flagImg(opp.cc) + '<div class="nm">' + esc(opp.n) + '</div><div class="sc">' + ar(opp.sc) + '</div>';
    $('res-line').textContent = taunt(win, opp, diff);
    var st = $('res-stats'); st.innerHTML = '';
    [[ar(okc) + ' صح', 'من ' + ar(LAST.n) + ' سؤال'], [ar(dur) + ' ثانية', 'وقت الجولة'], ['+' + ar(sc) + (boost > 1 ? ' ×2' : ''), 'لـ' + nameOf(S.me.cc)]].forEach(function (x) {
      var d = el('div', 'st'); d.appendChild(el('div', 'n', x[0])); d.appendChild(el('div', 'l', x[1])); st.appendChild(d);
    });
    $('btn-share').disabled = false;
    paintResultWheel();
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
      g.fillText(ar(LAST.n) + ' سؤال', W / 2, 502);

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
      '<div class="cap">5 محاولات · نتيجتك <b>لبلدك</b></div>' +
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

  /* ---------- wiring ---------- */
  function init() {
    initOnboard();
    $('btn-play').onclick = startRound;
    $('btn-voice').onclick = toggleVoice;
    $('btn-voice2').onclick = toggleVoice;
    $('btn-again').onclick = startRound;
    $('btn-share').onclick = shareCard;
    loadG();
    $('btn-wheel').onclick = openWheel;
    $('wheel-bd').onclick = closeWheel;
    $('wheel-close').onclick = closeWheel;
    $('btn-spin').onclick = spinWheel;
    $('btn-cards').onclick = openCards;
    $('cards-bd').onclick = closeCards;
    $('cards-close').onclick = closeCards;
    $('res-wheel').onclick = openWheel;
    $('btn-skip').onclick = skipQuestion;
    $('btn-set').onclick = openSheet;
    $('sheet-bd').onclick = closeSheet;
    $('sheet-close').onclick = closeSheet;
    $('btn-leader').onclick = function () { closeSheet(); openCup('countries'); };
    $('btn-leader2').onclick = function () { openCup('players'); };
    $('btn-cup').onclick = function () { openCup('players'); };
    $('cup-back').onclick = goHome;
    $('btn-quit').onclick = function () {
      clearInterval(tick); stopAudio();
      if (confirm('تسيب الجولة؟ النتيجة مش هتتحسب.')) goHome(); else if (R && !R.locked) startTimer(R.win);
    };
    Array.prototype.forEach.call($('cup-by').children, function (b) { b.onclick = function () { CUP.by = b.dataset.by; paintCup(); loadCup(); }; });
    Array.prototype.forEach.call($('cup-w').children, function (b) { b.onclick = function () { CUP.w = b.dataset.w; paintCup(); loadCup(); }; });
    if (S.me) {
      goHome(); track('view');
    } else { show('v-onboard'); track('view'); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
