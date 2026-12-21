/* ==========================================================================
   Vizyon Panosu · uygulama mantığı
   - Kayıt yok: sadece takma ad + mesaj (+ isteğe bağlı görsel)
   - API_URL doluysa Google Apps Script'e (Drive + Sheets) yazar/okur
   - API_URL boşsa DEMO modu: localStorage
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.VB_CONFIG || {};
  var DEMO = !CFG.API_URL;
  var DEMO_KEY = 'vb_demo_posts_v3';
  var NICK_KEY = 'vb_nick';
  var PAGE = 24;

  var $ = function (s) { return document.querySelector(s); };
  var el = {
    nav: $('#nav'), burger: $('#burger'), navLinks: $('#navLinks'),
    form: $('#form'), nick: $('#nick'), msg: $('#msg'), count: $('#count'), hp: $('#hp'),
    file: $('#file'), drop: $('#drop'), preview: $('#preview'), previewImg: $('#previewImg'),
    previewX: $('#previewX'), previewMeta: $('#previewMeta'),
    err: $('#formError'), submit: $('#submitBtn'),
    board: $('#board'), empty: $('#empty'), loadErr: $('#loadError'), retry: $('#retryBtn'),
    more: $('#moreBtn'), refresh: $('#refreshBtn'), chips: document.querySelectorAll('.chip'),
    stats: $('#stats'), statPosts: $('#statPosts'), statImgs: $('#statImgs'),
    lb: $('#lightbox'), lbImg: $('#lightboxImg'), lbCap: $('#lightboxCap'), lbX: $('#lightboxX'),
    toast: $('#toast'), demoBanner: $('#demoBanner')
  };

  var state = { posts: [], filter: 'all', shown: PAGE, pendingImg: null, busy: false, loaded: false };

  /* ---------------------------------------------------------------- yardımcılar */
  function toast(text, isErr) {
    el.toast.textContent = text;
    el.toast.classList.toggle('err', !!isErr);
    el.toast.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.toast.classList.remove('show'); }, 3800);
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  var ORNAMENTS = ['🎄', '⭐', '🎁', '❄️', '🔔', '✨', '☃️', '🧦'];
  var EMOJIS = ['🎄', '✨', '🎁', '🚀', '💙', '🌟', '🎯', '📚', '🌍', '🎓', '🤝', '🎉', '☃️'];

  var PALETTE = [
    ['#22d3ee', '#14b8a6'], ['#38bdf8', '#22d3ee'], ['#2dd4bf', '#34d399'],
    ['#67e8f9', '#38bdf8'], ['#5eead4', '#22d3ee'], ['#7dd3fc', '#2dd4bf']
  ];

  function timeAgo(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 45) return 'az önce';
    if (s < 3600) return Math.round(s / 60) + ' dk önce';
    if (s < 86400) return Math.round(s / 3600) + ' sa önce';
    if (s < 86400 * 7) return Math.round(s / 86400) + ' gün önce';
    return new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function imgSrcs(post) {
    if (!post.img) return null;
    if (/^data:/.test(post.img)) return [post.img];
    return [
      'https://lh3.googleusercontent.com/d/' + post.img + '=w1000',
      'https://drive.google.com/thumbnail?id=' + post.img + '&sz=w1000'
    ];
  }

  /* ---------------------------------------------------------------- menü */
  function onScroll() { el.nav.classList.toggle('scrolled', window.scrollY > 24); el.nav.classList.toggle('nav-top', window.scrollY <= 24); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  el.burger.addEventListener('click', function () {
    var open = !el.navLinks.classList.contains('open');
    el.navLinks.classList.toggle('open', open);
    el.burger.setAttribute('aria-expanded', open);
    el.nav.classList.toggle('scrolled', open || window.scrollY > 24);
  });
  el.navLinks.addEventListener('click', function (e) {
    if (e.target.tagName === 'A' || e.target.tagName === 'BUTTON') { el.navLinks.classList.remove('open'); el.burger.setAttribute('aria-expanded', 'false'); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-main]'), function (a) { a.href = CFG.MAIN_SITE || '#'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-join]'), function (a) { a.href = CFG.JOIN_URL || CFG.MAIN_SITE || '#'; });

  // Menüde bulunulan bölümü vurgula
  (function spy() {
    var links = Array.prototype.slice.call(document.querySelectorAll('[data-spy]'));
    function upd() {
      var y = window.scrollY + 140, cur = 'top';
      links.forEach(function (a) { var s = document.getElementById(a.dataset.spy); if (s && s.offsetTop <= y) cur = a.dataset.spy; });
      links.forEach(function (a) { a.classList.toggle('active', a.dataset.spy === cur); });
    }
    window.addEventListener('scroll', upd, { passive: true }); upd();
  })();

  /* açılış ekranı */
  window.addEventListener('load', function () {
    setTimeout(function () { var s = $('#splash'); s.classList.add('hide'); setTimeout(function () { s.remove(); }, 900); }, 1150);
  });

  /* ---------------------------------------------------------------- yıldız efekti (hero) */
  (function stars() {
    var c = $('#stars'), ctx = c.getContext('2d');
    if (!ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var dots = [], w, h, dpr = Math.min(window.devicePixelRatio || 1, 2), raf;
    function resize() {
      var r = c.getBoundingClientRect(); w = r.width; h = r.height;
      c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(90, w * h / 14000));
      dots = [];
      for (var i = 0; i < n; i++) dots.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22, r: Math.random() * 1.4 + .5 });
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        d.x += d.vx; d.y += d.vy;
        if (d.x < 0 || d.x > w) d.vx *= -1;
        if (d.y < 0 || d.y > h) d.vy *= -1;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fillStyle = 'rgba(103,232,249,.7)'; ctx.fill();
        for (var j = i + 1; j < dots.length; j++) {
          var e = dots[j], dx = d.x - e.x, dy = d.y - e.y, dist = dx * dx + dy * dy;
          if (dist < 9000) { ctx.strokeStyle = 'rgba(34,211,238,' + (0.16 * (1 - dist / 9000)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.stroke(); }
        }
      }
      raf = requestAnimationFrame(frame);
    }
    resize(); frame();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { if (document.hidden) cancelAnimationFrame(raf); else frame(); });
  })();

  /* ---------------------------------------------------------------- form */
  el.nick.value = localStorage.getItem(NICK_KEY) || '';

  // "Takma adın panoda görünsün mü?" seçimi
  var VIS_KEY = 'vb_vis';
  var visRadios = document.querySelectorAll('input[name="vis"]');
  var visHint = $('#visHint');
  var VIS_HINT = {
    show: 'Takma adın kartın altında görünür.',
    hide: 'Kartta "Anonim" yazar. Takma adını sadece kulüp yönetimi görebilir, panoda ve sitede yayınlanmaz.'
  };
  function getVis() { var c = document.querySelector('input[name="vis"]:checked'); return c ? c.value : 'show'; }
  function syncVis() { visHint.textContent = VIS_HINT[getVis()]; }
  Array.prototype.forEach.call(visRadios, function (r) {
    if (r.value === localStorage.getItem(VIS_KEY)) r.checked = true;
    r.addEventListener('change', function () { localStorage.setItem(VIS_KEY, getVis()); syncVis(); });
  });
  syncVis();

  el.msg.addEventListener('input', function () {
    var n = el.msg.value.length;
    el.count.textContent = n;
    el.count.parentNode.classList.toggle('warn', n > CFG.MSG_MAX - 30);
    clearInvalid(el.msg);
  });
  el.nick.addEventListener('input', function () { clearInvalid(el.nick); });

  function clearInvalid(input) { input.closest('.field').classList.remove('invalid'); hideError(); }
  function showError(text, input) {
    el.err.textContent = text; el.err.hidden = false;
    el.err.style.animation = 'none'; void el.err.offsetWidth; el.err.style.animation = '';
    if (input) { input.closest('.field').classList.add('invalid'); input.focus(); }
  }
  function hideError() { el.err.hidden = true; }

  var NICK_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._\-]*$/u;

  function validate(nick, msg) {
    if (nick.length < CFG.NICK_MIN || nick.length > CFG.NICK_MAX) return ['Takma ad ' + CFG.NICK_MIN + '–' + CFG.NICK_MAX + ' karakter olmalı.', el.nick];
    if (!NICK_RE.test(nick)) return ['Takma adda sadece harf, rakam, boşluk, nokta, tire ve alt çizgi kullanabilirsin.', el.nick];
    if (msg.length < CFG.MSG_MIN) return ['Mesajın biraz daha uzun olsun (en az ' + CFG.MSG_MIN + ' karakter).', el.msg];
    if (msg.length > CFG.MSG_MAX) return ['Mesajın en fazla ' + CFG.MSG_MAX + ' karakter olabilir.', el.msg];
    if (VBFilter.check(nick).bad) return ['Takma adında uygunsuz bir ifade var. Lütfen değiştir.', el.nick];
    if (VBFilter.check(msg).bad) return ['Mesajında uygunsuz bir ifade tespit edildi. Lütfen kibar bir dil kullan. 💙', el.msg];
    if (VBFilter.hasLink(nick) || VBFilter.hasLink(msg)) return ['Güvenlik için bağlantı, e-posta ve telefon numarası paylaşımına izin verilmiyor.', el.msg];
    return null;
  }

  el.form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.busy) return;
    var nick = el.nick.value.replace(/\s+/g, ' ').trim();
    var msg = el.msg.value.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    var bad = validate(nick, msg);
    if (bad) { showError(bad[0], bad[1]); return; }
    hideError();
    submit(nick, msg);
  });

  function setBusy(b) { state.busy = b; el.submit.disabled = b; el.submit.classList.toggle('loading', b); }

  function submit(nick, msg) {
    setBusy(true);
    var anon = getVis() === 'hide';
    var payload = { nick: nick, anon: anon, msg: msg, hp: el.hp.value, img: state.pendingImg ? { mime: 'image/jpeg', data: state.pendingImg.base64 } : null };
    var req = DEMO ? demoAdd(payload, state.pendingImg && state.pendingImg.dataUrl) : apiAdd(payload);
    req.then(function (post) {
      localStorage.setItem(NICK_KEY, nick);
      if (anon) post.nick = '';
      post._new = true;
      state.posts = [post].concat(state.posts.filter(function (p) { return p.id !== post.id; }));
      el.msg.value = ''; el.count.textContent = '0'; clearImage();
      render();
      addMineId(post.id);
      toast('Dileğin 2027 panosuna asıldı! 🎄✨');
      setTimeout(function () { openMine({ celebrate: true, focusId: post.id }); }, 400);
    }).catch(function (e) {
      showError(e && e.message ? e.message : 'Bir sorun oluştu, lütfen tekrar dene.');
    }).then(function () { setBusy(false); });
  }

  /* ---------------------------------------------------------------- görsel seçme / küçültme */
  el.drop.addEventListener('click', function () { el.file.click(); });
  el.drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.file.click(); } });
  el.file.addEventListener('change', function () { if (el.file.files[0]) handleFile(el.file.files[0]); });
  ['dragenter', 'dragover'].forEach(function (t) { el.drop.addEventListener(t, function (e) { e.preventDefault(); el.drop.classList.add('drag'); }); });
  ['dragleave', 'drop'].forEach(function (t) { el.drop.addEventListener(t, function (e) { e.preventDefault(); el.drop.classList.remove('drag'); }); });
  el.drop.addEventListener('drop', function (e) { var f = e.dataTransfer.files[0]; if (f) handleFile(f); });
  el.previewX.addEventListener('click', clearImage);

  // Panodan yapıştırma (Ctrl+V ile görsel)
  el.msg.addEventListener('paste', function (e) {
    var items = (e.clipboardData || {}).items || [];
    for (var i = 0; i < items.length; i++) if (items[i].type.indexOf('image/') === 0) { handleFile(items[i].getAsFile()); break; }
  });

  function clearImage() {
    state.pendingImg = null; el.file.value = '';
    el.preview.hidden = true; el.drop.hidden = false; el.previewImg.removeAttribute('src');
  }

  function handleFile(file) {
    hideError();
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) { showError('Sadece JPG, PNG, WEBP veya GIF görsel ekleyebilirsin.'); return; }
    if (file.size > CFG.IMG_MAX_INPUT_MB * 1048576) { showError('Görsel en fazla ' + CFG.IMG_MAX_INPUT_MB + ' MB olabilir.'); return; }
    shrinkImage(file).then(function (r) {
      state.pendingImg = r;
      el.previewImg.src = r.dataUrl;
      el.previewMeta.textContent = r.w + '×' + r.h + ' · ' + Math.round(r.bytes / 1024) + ' KB';
      el.preview.hidden = false; el.drop.hidden = true;
    }).catch(function () { showError('Bu görsel okunamadı. Lütfen başka bir dosya dene.'); });
  }

  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); res(im); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }

  function shrinkImage(file) {
    return loadBitmap(file).then(function (bmp) {
      var sw = bmp.width || bmp.naturalWidth, sh = bmp.height || bmp.naturalHeight;
      var max = DEMO ? Math.min(CFG.IMG_MAX_SIDE, 800) : CFG.IMG_MAX_SIDE;
      var k = Math.min(1, max / Math.max(sw, sh));
      var w = Math.round(sw * k), h = Math.round(sh * k);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
      x.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      var q = DEMO ? 0.7 : CFG.IMG_QUALITY;
      var dataUrl = c.toDataURL('image/jpeg', q);
      return { dataUrl: dataUrl, base64: dataUrl.split(',')[1], w: w, h: h, bytes: Math.round(dataUrl.length * 0.75) };
    });
  }

  /* ---------------------------------------------------------------- veri katmanı */
  function apiList() {
    return fetch(CFG.API_URL + (CFG.API_URL.indexOf('?') > -1 ? '&' : '?') + 'action=list&_=' + Date.now())
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Liste alınamadı'); return j.posts || []; });
  }
  function apiAdd(payload) {
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Gönderilemedi'); return j.post; });
  }

  function demoLoad() {
    var raw = localStorage.getItem(DEMO_KEY), list;
    try { list = raw ? JSON.parse(raw) : []; } catch (e) { list = []; }
    return Array.isArray(list) ? list : [];
  }
  function demoAdd(p, dataUrl) {
    return new Promise(function (res, rej) {
      setTimeout(function () {
        if (p.hp) return res({ id: 'x', ts: Date.now(), nick: '', msg: p.msg, img: '' });
        var list = demoLoad();
        var post = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), nick: p.anon ? '' : p.nick, msg: p.msg, img: dataUrl || '' };
        list.unshift(post);
        try { localStorage.setItem(DEMO_KEY, JSON.stringify(list)); }
        catch (e) { return rej(new Error('Demo depolaması doldu. Görselsiz dene ya da tarayıcı verilerini temizle.')); }
        res(post);
      }, 450);
    });
  }

  function load(silent) {
    el.loadErr.hidden = true;
    if (!silent && !state.loaded) skeletons();
    var req = DEMO ? Promise.resolve(demoLoad()) : apiList();
    return req.then(function (posts) {
      var oldIds = state.posts.map(function (p) { return p.id; }).join();
      posts.sort(function (a, b) { return b.ts - a.ts; });
      state.loaded = true;
      if (!silent || oldIds !== posts.map(function (p) { return p.id; }).join()) { state.posts = posts; render(); }
    }).catch(function () {
      if (!state.loaded) { el.board.innerHTML = ''; el.loadErr.hidden = false; }
    });
  }

  /* ---------------------------------------------------------------- çizim */
  function skeletons() {
    el.empty.hidden = true; el.board.innerHTML = '';
    ['', 'tall', 'short', '', 'short', 'tall'].forEach(function (c) { var d = document.createElement('div'); d.className = 'skeleton ' + c; el.board.appendChild(d); });
  }

  function filtered() {
    return state.posts.filter(function (p) {
      return state.filter === 'all' || (state.filter === 'img' ? !!p.img : !p.img);
    });
  }

  function buildNote(p, i) {
    var pal = PALETTE[hash(p.id) % PALETTE.length];
    var n = document.createElement('article');
    var who_ = p.nick || 'Anonim';
    n.className = 'note' + (p._new ? ' is-new' : '') + (p.nick ? '' : ' is-anon');
    n.style.setProperty('--a', pal[0]); n.style.setProperty('--b', pal[1]);
    if (!p._new) n.style.animationDelay = Math.min(i, 12) * 45 + 'ms';

    var srcs = imgSrcs(p);
    if (srcs) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'note-img loading'; btn.setAttribute('aria-label', who_ + ' tarafından eklenen görseli büyüt');
      var im = new Image(), tryN = 0;
      im.alt = who_ + ' tarafından eklenen görsel'; im.loading = 'lazy'; im.decoding = 'async';
      im.onload = function () { btn.classList.remove('loading'); im.classList.add('ready'); };
      im.onerror = function () { tryN++; if (tryN < srcs.length) im.src = srcs[tryN]; else btn.classList.add('broken'); };
      im.src = srcs[0];
      btn.appendChild(im);
      btn.addEventListener('click', function () { openLightbox(im.currentSrc || im.src, p); });
      n.appendChild(btn);
    }

    var body = document.createElement('div'); body.className = 'note-body';
    var t = document.createElement('p'); t.className = 'note-text' + (!p.img && p.msg.length < 90 ? ' big' : '');
    t.textContent = p.msg; body.appendChild(t); n.appendChild(body);

    var foot = document.createElement('div'); foot.className = 'note-foot';
    var av = document.createElement('div'); av.className = 'avatar'; av.textContent = p.nick ? Array.from(p.nick)[0].toLocaleUpperCase('tr') : '🕶️';
    var who = document.createElement('div'); who.className = 'who';
    var b = document.createElement('b'); b.textContent = who_;
    var tm = document.createElement('time'); tm.textContent = timeAgo(p.ts); tm.dateTime = new Date(p.ts).toISOString();
    var orn = document.createElement('span'); orn.className = 'orn'; orn.setAttribute('aria-hidden', 'true');
    orn.textContent = ORNAMENTS[hash(p.id + 'o') % ORNAMENTS.length];
    orn.style.animationDelay = -(hash(p.id) % 36) / 10 + 's';
    who.appendChild(b); who.appendChild(tm); foot.appendChild(av); foot.appendChild(who); foot.appendChild(orn); n.appendChild(foot);
    return n;
  }

  function render() {
    var list = filtered(), part = list.slice(0, state.shown);
    el.board.innerHTML = '';
    var frag = document.createDocumentFragment();
    part.forEach(function (p, i) { frag.appendChild(buildNote(p, i)); });
    el.board.appendChild(frag);
    state.posts.forEach(function (p) { delete p._new; });

    el.empty.hidden = list.length > 0;
    el.more.hidden = list.length <= state.shown;

    var all = state.posts;
    el.statPosts.textContent = all.length;
    el.statImgs.textContent = all.filter(function (p) { return p.img; }).length;
    el.stats.hidden = all.length === 0;
  }

  el.chips.forEach(function (c) {
    c.addEventListener('click', function () {
      el.chips.forEach(function (x) { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
      c.classList.add('active'); c.setAttribute('aria-selected', 'true');
      state.filter = c.dataset.filter; state.shown = PAGE; render();
    });
  });
  el.more.addEventListener('click', function () { state.shown += PAGE; render(); });
  el.refresh.addEventListener('click', function () { el.refresh.disabled = true; load(false).then(function () { el.refresh.disabled = false; toast('Pano yenilendi'); }); });
  el.retry.addEventListener('click', function () { load(false); });

  /* ---------------------------------------------------------------- lightbox */
  function openLightbox(src, p) {
    el.lbImg.src = src; el.lbImg.alt = (p.nick || 'Anonim') + ' görseli';
    el.lbCap.textContent = (p.nick || 'Anonim') + ' — ' + p.msg;
    el.lb.hidden = false; document.body.style.overflow = 'hidden'; el.lbX.focus();
  }
  function closeLightbox() { el.lb.hidden = true; el.lbImg.removeAttribute('src'); document.body.style.overflow = ''; }
  el.lb.addEventListener('click', function (e) { if (e.target !== el.lbImg) closeLightbox(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !el.lb.hidden) closeLightbox(); });

  /* ---------------------------------------------------------------- 🎄 yılbaşı */

  // Emoji seçici
  (function emojiPicker() {
    var row = $('#emojiRow');
    EMOJIS.forEach(function (e) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = e; b.setAttribute('aria-label', e + ' ekle');
      b.addEventListener('click', function () {
        var t = el.msg;
        if (t.value.length + e.length > CFG.MSG_MAX) { toast('Mesaj sınırına ulaştın', true); return; }
        var s = t.selectionStart == null ? t.value.length : t.selectionStart;
        var en = t.selectionEnd == null ? s : t.selectionEnd;
        t.value = t.value.slice(0, s) + e + t.value.slice(en);
        t.focus(); t.setSelectionRange(s + e.length, s + e.length);
        t.dispatchEvent(new Event('input', { bubbles: true }));
      });
      row.appendChild(b);
    });
  })();

  // Yeni yıl geri sayımı
  (function countdown() {
    var target = new Date(2027, 0, 1, 0, 0, 0).getTime();
    var box = $('#countdown'), label = $('#cdLabel');
    var d = $('#cdD'), h = $('#cdH'), m = $('#cdM'), s = $('#cdS');
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function tick() {
      var diff = Math.floor((target - Date.now()) / 1000);
      if (diff <= 0) { box.classList.add('done'); label.textContent = '🎆 Mutlu yıllar! 2027 hepimize güzel gelsin 🎉'; return; }
      d.textContent = Math.floor(diff / 86400);
      h.textContent = pad(Math.floor(diff % 86400 / 3600));
      m.textContent = pad(Math.floor(diff % 3600 / 60));
      s.textContent = pad(diff % 60);
    }
    tick(); setInterval(tick, 1000);
  })();

  // Işık zinciri (menünün altında sarkan ampuller)
  (function garland() {
    var host = $('#garland'), NS = 'http://www.w3.org/2000/svg';
    var colors = ['#67e8f9', '#fcd34d', '#ffffff', '#2dd4bf', '#22d3ee'];
    function mk(tag, attrs) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
    function build() {
      var w = window.innerWidth, seg = Math.max(120, Math.min(190, w / 7)), n = Math.ceil(w / seg), sag = 28;
      var svg = mk('svg', { viewBox: '0 0 ' + w + ' 40', preserveAspectRatio: 'none' });
      var d = '', bulbs = [], c = 0;
      for (var i = 0; i < n; i++) {
        var x = i * seg;
        d += (i ? ' ' : 'M ' + x + ' 0 ') + 'Q ' + (x + seg / 2) + ' ' + sag + ' ' + (x + seg) + ' 0';
        [0.18, 0.5, 0.82].forEach(function (t) {
          var bx = x + seg * t, by = 2 * t * (1 - t) * sag;
          bulbs.push([bx, by, colors[c++ % colors.length]]);
        });
      }
      svg.appendChild(mk('path', { d: d, 'class': 'wire' }));
      bulbs.forEach(function (b, i) {
        var g = mk('g', { 'class': 'bulb', style: 'color:' + b[2] + ';animation-delay:' + (-(i * 0.37) % 2.4).toFixed(2) + 's' });
        g.appendChild(mk('rect', { x: b[0] - 2, y: b[1] - 1, width: 4, height: 5, rx: 1, fill: '#0e4a58' }));
        g.appendChild(mk('ellipse', { cx: b[0], cy: b[1] + 9, rx: 4.2, ry: 5.6, fill: b[2] }));
        svg.appendChild(g);
      });
      host.innerHTML = ''; host.appendChild(svg);
    }
    var t; build();
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(build, 150); });
  })();

  // Kar yağışı
  (function snow() {
    var c = $('#snow'), ctx = c.getContext('2d'), btn = $('#snowToggle');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var on = localStorage.getItem('vb_snow') !== '0' && !reduce;
    var flakes = [], w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), raf = 0, t0 = 0;
    function resize() {
      w = window.innerWidth; h = window.innerHeight;
      c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(110, Math.max(40, w / 14)));
      while (flakes.length < n) flakes.push(make(true));
      flakes.length = n;
    }
    function make(anywhere) {
      var big = Math.random() < 0.1;
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -12, r: big ? 6 + Math.random() * 5 : 1 + Math.random() * 2.4,
               vy: 0.35 + Math.random() * 0.9, sw: 0.4 + Math.random() * 1.2, ph: Math.random() * 6.28, big: big, a: big ? 0.35 : 0.45 + Math.random() * 0.45 };
    }
    function frame(t) {
      var dt = Math.min(2, (t - t0) / 16.7 || 1); t0 = t;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt * (f.big ? 0.8 : 1); f.ph += 0.012 * dt; f.x += Math.sin(f.ph) * f.sw * 0.6 * dt;
        if (f.y > h + 14) { flakes[i] = make(false); continue; }
        if (f.x < -14) f.x = w + 10; else if (f.x > w + 14) f.x = -10;
        ctx.globalAlpha = f.a;
        if (f.big) { ctx.font = f.r * 2 + 'px sans-serif'; ctx.fillStyle = '#cffafe'; ctx.fillText('❄', f.x, f.y); }
        else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fillStyle = '#ffffff'; ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) { t0 = performance.now(); raf = requestAnimationFrame(frame); } }
    function stop() { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, w, h); }
    function apply() { document.body.classList.toggle('no-snow', !on); btn.setAttribute('aria-pressed', String(on)); if (on) start(); else stop(); }
    btn.addEventListener('click', function () { on = !on; localStorage.setItem('vb_snow', on ? '1' : '0'); apply(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (on) start(); });
    window.addEventListener('resize', resize);
    resize(); apply();
  })();

  /* ---------------------------------------------------------------- 🎄 Dileklerim (3D çam ağacı) */
  var MINE_KEY = 'vb_mine';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var M = {
    root: $('#mine'), x: $('#mineX'), form: $('#mineForm'), nick: $('#mineNick'), sub: $('#mineSub'), title: $('#mineTitle'),
    stage: $('#treeStage'), wrap: $('#treeWrap'), col: $('#treeCol'), slot: $('#cardSlot'),
    prev: $('#minePrev'), next: $('#mineNext'), count: $('#mineCount'), nav: $('#mineNav'),
    board: $('#mineBoard'), add: $('#mineAdd')
  };
  var mine = { open: false, list: [], idx: 0, orns: [], timer: 0, lastFocus: null };
  var MAX_ORN = 14;
  var TIERS = [{ b: 340, R: 118, H: 120 }, { b: 270, R: 96, H: 110 }, { b: 205, R: 74, H: 100 }, { b: 145, R: 52, H: 90 }];
  var FACES = 10, COS = Math.cos(Math.PI / FACES);

  function getMineIds() { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || []; } catch (e) { return []; } }
  function addMineId(id) {
    if (!id || id === 'x') return;
    var a = getMineIds();
    if (a.indexOf(id) < 0) { a.push(id); localStorage.setItem(MINE_KEY, JSON.stringify(a.slice(-200))); }
  }

  // Bu cihazdan asılanlar + yazılan takma adla (görünür) asılmış olanlar
  function findMine(q) {
    var ids = getMineIds(), key = (q || '').trim().toLocaleLowerCase('tr');
    return state.posts.filter(function (p) {
      return ids.indexOf(p.id) > -1 || (key && p.nick && p.nick.toLocaleLowerCase('tr') === key);
    }).sort(function (a, b) { return b.ts - a.ts; });
  }

  function openMine(opts) {
    opts = opts || {};
    if (mine.open) closeMine(true);
    mine.open = true; mine.lastFocus = document.activeElement;
    M.root.hidden = false; document.body.style.overflow = 'hidden';
    M.root.scrollTop = 0;
    M.nick.value = opts.nick != null ? opts.nick : (localStorage.getItem(NICK_KEY) || '');
    M.title.textContent = opts.celebrate ? '🎉 Dileğin ağaca asıldı!' : '🎄 Dileklerim';
    (state.loaded ? Promise.resolve() : load(true)).then(function () { refreshMine(opts.focusId); });
    M.x.focus();
  }

  function closeMine(silent) {
    clearTimeout(mine.timer);
    mine.open = false; M.root.hidden = true; M.stage.innerHTML = ''; M.slot.innerHTML = ''; mine.orns = [];
    if (!lbOpen()) document.body.style.overflow = '';
    if (!silent && mine.lastFocus && mine.lastFocus.focus) mine.lastFocus.focus();
  }
  function lbOpen() { return !el.lb.hidden; }

  function refreshMine(focusId) {
    mine.list = findMine(M.nick.value);
    mine.idx = 0;
    if (focusId) { var i = mine.list.map(function (p) { return p.id; }).indexOf(focusId); if (i > -1) mine.idx = i; }
    buildTree();
    var n = mine.list.length, q = M.nick.value.trim();
    M.sub.textContent = n
      ? n + ' dilek bulundu · ağaçtaki süslere dokunarak kartını çağırabilirsin ✨'
      : (q ? '“' + q + '” takma adıyla asılmış dilek bulunamadı.' : 'Bu cihazdan henüz dilek asmadın.');
    clearTimeout(mine.timer);
    mine.timer = setTimeout(function () { showWish(mine.idx); }, reduceMotion ? 0 : 1300);
  }

  function seeded(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function radiusAt(y) {
    var r = 0;
    TIERS.forEach(function (t) { var top = t.b - t.H; if (y > top && y <= t.b) r = Math.max(r, t.R * COS * (y - top) / t.H); });
    return r;
  }
  function div(cls, parent) { var d = document.createElement('div'); d.className = cls; if (parent) parent.appendChild(d); return d; }

  // Her yüzü ayrı bir üçgen olan 3D koni + ağaç süsleri
  function billboard(parent, y, theta, r, cls, size, text, vars) {
    var w = div('bb', parent); w.style.left = '150px'; w.style.top = y + 'px';
    w.style.transform = 'rotateY(' + theta + 'deg) translateZ(' + r + 'px)';
    var m = div('bb-m', w); m.style.transform = 'rotateY(' + (-theta) + 'deg)';
    var i = div('bb-i ' + cls, m);
    if (size) { i.style.width = i.style.height = size + 'px'; i.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px'; }
    if (text) i.textContent = text;
    if (vars) for (var k in vars) i.style.setProperty(k, vars[k]);
    return i;
  }

  function buildTree() {
    M.stage.innerHTML = ''; mine.orns = [];
    var root = div('t3 t3-tilt', M.stage), grow = div('t3-grow', root), spin = div('t3-spin', grow);

    // gövde
    for (var k = 0; k < 4; k++) {
      var tr = div('trunk', spin);
      tr.style.cssText += 'left:137px;top:334px;width:26px;height:58px;transform:rotateY(' + (k * 90) + 'deg) translateZ(13px)';
    }
    // dallar
    TIERS.forEach(function (t, ti) {
      var a = t.R * COS, c = 2 * t.R * Math.sin(Math.PI / FACES) * 1.06, s = Math.sqrt(t.H * t.H + a * a);
      var phi = Math.atan(a / t.H) * 180 / Math.PI;
      for (var f = 0; f < FACES; f++) {
        var face = div('face s' + ((f + ti) % 3), spin);
        face.style.width = c + 'px'; face.style.height = s + 'px';
        face.style.left = (150 - c / 2) + 'px'; face.style.top = (t.b - s) + 'px';
        face.style.transform = 'rotateY(' + (f * 360 / FACES + ti * 18) + 'deg) translateZ(' + a + 'px) rotateX(' + phi + 'deg)';
      }
    });
    // yıldız
    billboard(spin, 40, 0, 0, 'star', 0, '⭐');

    // ışıklar ve toplar
    var rnd = seeded(7), COLORS = ['#22d3ee', '#fcd34d', '#ffffff', '#14b8a6', '#67e8f9'];
    for (var n = 0; n < 40; n++) {
      var y = 82 + rnd() * 252, r = radiusAt(y) + 3;
      var th = rnd() * 360, col = COLORS[n % COLORS.length];
      if (n % 5 < 3) billboard(spin, y, th, r, 'light', 6, '', { '--c': col, '--d': (-rnd() * 2.2).toFixed(2) + 's' });
      else billboard(spin, y, th, r, 'ball', 11 + Math.round(rnd() * 3), '', { '--c': col });
    }

    // dilek süsleri
    var cnt = Math.min(MAX_ORN, mine.list.length);
    for (var i = 0; i < cnt; i++) {
      var p = mine.list[i], pal = PALETTE[hash(p.id) % PALETTE.length];
      var wy = cnt === 1 ? 190 : 112 + (i / (cnt - 1)) * 196;
      var o = billboard(spin, wy, i * 137.5 + 25, radiusAt(wy) + 9, 'wish', 0, ORNAMENTS[hash(p.id + 'o') % ORNAMENTS.length],
        { '--a': pal[0], '--d': (-i * 0.31).toFixed(2) + 's' });
      o.setAttribute('role', 'button'); o.setAttribute('aria-label', (p.nick || 'Anonim') + ' dilek kartını göster');
      o.addEventListener('click', (function (ix) { return function () { showWish(ix); }; })(i));
      mine.orns.push(o);
    }
    fitTree();
  }

  function fitTree() {
    var colW = M.col.clientWidth || 300;
    var narrow = window.innerWidth < 860;
    var availH = window.innerHeight - 250;
    var sc = Math.max(.5, Math.min(narrow ? .68 : 1.12, (colW - 10) / 300, availH / 420));
    M.wrap.style.width = 300 * sc + 'px'; M.wrap.style.height = 400 * sc + 'px';
    M.stage.style.transform = 'scale(' + sc + ')';
  }
  window.addEventListener('resize', function () { if (mine.open) fitTree(); });

  function showWish(i) {
    if (!mine.open) return;
    var n = mine.list.length;
    M.slot.innerHTML = '';
    M.nav.hidden = n < 1; M.prev.disabled = M.next.disabled = n < 2;
    if (!n) {
      var e = div('mine-empty', M.slot);
      e.innerHTML = '<b>🎄</b><p></p>';
      e.querySelector('p').textContent = 'Ağacın şimdilik süssüz. İlk dileğini as, kartın buradan uçarak gelsin!';
      var btn = document.createElement('button'); btn.className = 'btn btn-grad btn-sm'; btn.textContent = '🎁 Dilek ekle';
      btn.addEventListener('click', goForm); e.appendChild(btn);
      return;
    }
    mine.idx = (i + n) % n;
    var p = mine.list[mine.idx];
    var note = buildNote(p, 0); note.style.animation = 'none';
    var wrap = div('wish-wrap', M.slot); wrap.appendChild(note);
    M.count.textContent = (mine.idx + 1) + ' / ' + n;
    mine.orns.forEach(function (o, k) { o.classList.toggle('active', k === mine.idx); });
    fly(wrap, mine.orns[mine.idx] || null);
    if (window.innerWidth < 860) { // dar ekranda kart ağacın altında: ekrana getir
      setTimeout(function () { if (mine.open) M.nav.scrollIntoView({ block: 'end', behavior: reduceMotion ? 'auto' : 'smooth' }); }, reduceMotion ? 0 : 650);
    }
  }

  // Kart, ağaçtaki süsten kalkıp ekrana doğru dönerek büyür
  function fly(wrap, src) {
    if (reduceMotion || !wrap.animate) return;
    var to = wrap.getBoundingClientRect();
    var from = (src || M.stage).getBoundingClientRect();
    var fx = from.left + from.width / 2, fy = src ? from.top + from.height / 2 : from.top + from.height * .35;
    var dx = fx - (to.left + to.width / 2), dy = fy - (to.top + to.height / 2);
    burst(fx, fy);
    if (src) { src.style.visibility = 'hidden'; setTimeout(function () { src.style.visibility = ''; }, 1000); }
    wrap.animate([
      { transform: 'perspective(900px) translate(' + dx + 'px,' + dy + 'px) scale(.06) rotateY(-220deg) rotateZ(-28deg)', opacity: 0, offset: 0 },
      { opacity: 1, offset: .18 },
      { transform: 'perspective(900px) translate(' + dx * .22 + 'px,' + dy * .22 + 'px) scale(.72) rotateY(-36deg) rotateZ(7deg)', opacity: 1, offset: .68 },
      { transform: 'perspective(900px) translate(0px,0px) scale(1) rotateY(0deg) rotateZ(0deg)', opacity: 1, offset: 1 }
    ], { duration: 1250, easing: 'cubic-bezier(.22,1,.36,1)' });
  }

  function burst(x, y) {
    if (reduceMotion || !document.body.animate) return;
    var G = ['✨', '⭐', '❄️', '🎄', '💙', '🎁', '✨'];
    for (var i = 0; i < 18; i++) {
      var s = document.createElement('span'); s.className = 'spark'; s.textContent = G[i % G.length];
      s.style.left = x + 'px'; s.style.top = y + 'px'; document.body.appendChild(s);
      var ang = Math.random() * 6.283, d = 70 + Math.random() * 140;
      var a = s.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.cos(ang) * d + 'px), calc(-50% + ' + Math.sin(ang) * d + 'px)) scale(1.25) rotate(' + Math.round(Math.random() * 360) + 'deg)', opacity: 0 }
      ], { duration: 900 + Math.random() * 600, easing: 'cubic-bezier(.2,.8,.3,1)' });
      a.onfinish = (function (n) { return function () { n.remove(); }; })(s);
    }
  }

  function goBoard() { closeMine(true); document.getElementById('pano').scrollIntoView(); }
  function goForm() { closeMine(true); document.getElementById('paylas').scrollIntoView(); }

  $('#navMine').addEventListener('click', function () { openMine(); });
  $('#mineBtn2').addEventListener('click', function () { openMine(); });
  M.x.addEventListener('click', function () { closeMine(); });
  M.board.addEventListener('click', goBoard);
  M.add.addEventListener('click', goForm);
  M.prev.addEventListener('click', function () { showWish(mine.idx - 1); });
  M.next.addEventListener('click', function () { showWish(mine.idx + 1); });
  M.form.addEventListener('submit', function (e) { e.preventDefault(); M.title.textContent = '🎄 Dileklerim'; refreshMine(); });
  document.addEventListener('keydown', function (e) {
    if (!mine.open || lbOpen()) return;
    if (e.key === 'Escape') closeMine();
    else if (e.target !== M.nick && e.key === 'ArrowRight') showWish(mine.idx + 1);
    else if (e.target !== M.nick && e.key === 'ArrowLeft') showWish(mine.idx - 1);
  });

  /* ---------------------------------------------------------------- başlat */
  el.demoBanner.hidden = !DEMO;
  load(false);
  if (CFG.REFRESH_SEC > 0 && !DEMO) {
    setInterval(function () { if (!document.hidden && !state.busy) load(true); }, CFG.REFRESH_SEC * 1000);
  }
  setInterval(function () { // "x dk önce" yazılarını güncelle
    Array.prototype.forEach.call(document.querySelectorAll('.note time'), function (t) { t.textContent = timeAgo(new Date(t.dateTime).getTime()); });
  }, 60000);
})();
