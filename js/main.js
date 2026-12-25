/* Ties the two scroll films, their text and the switcher together. Timing lives in config.js. */
(function () {
  'use strict';
  var C = window.HTC, html = document.documentElement, W = window;
  if (!C || !W.Scrub) { html.classList.remove('scrub'); return; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var ramp = function (r, p) { return clamp((p - r[0]) / (r[1] - r[0])); };
  var out = function (x) { return 1 - Math.pow(1 - x, 3); };
  var R = function (v) { return Math.round(v * 1000) / 1000; };
  var tabs = $$('[role=tab]'), names = Object.keys(C.intros), ctl = $('button.ctl');
  var intros = {}, current = null;

  function put(el, key, val) {                     // write a style only when it changed
    var m = el._s || (el._s = {}); if (m[key] === val) return; m[key] = val;
    if (key.charAt(0) === '-') el.style.setProperty(key, val); else el.style[key] = val;
  }

  /* ---------- one intro ---------- */
  function Intro(name) {
    var o = C.intros[name], sec = document.getElementById(name), self = this;
    this.name = name; this.o = o; this.sec = sec; this.stage = $('.stage', sec); this.media = $('.media', sec);
    this.beats = $$('[data-beat]', sec).map(function (el) { return { el: el, t: o.beats[el.dataset.beat] }; });
    this.layers = $$('[data-layer]', sec).map(function (el) { return { el: el, t: o.layers[el.dataset.layer] }; });
    this.wipe = $('.wipe', sec);
    this.film = new W.Scrub({
      section: sec, stage: this.stage, canvas: $('canvas', sec), path: o.path, frames: C.frames, dense: o.dense,
      fit: o.fit, focus: o.focus, settle: o.settle, lift: o.lift,
      autoStart: C.autoStart, autoMs: C.autoMs, follow: C.follow,
      concurrency: C.concurrency, windowEach: C.windowEach, maxDpr: C.maxDpr,
      onProgress: function (p) { self.show(p); },
      onFail: function () { still(); },
      onIdle: function () { preloadOther(name); }
    });
  }
  Intro.prototype.show = function (p) {
    var o = this.o, self = this, i;
    this.p = p;
    this.beats.forEach(function (b) {
      var t = b.t, screed = t.in === 'screed';
      var a = !t.in ? 1 : screed ? (p > o.screed.d[0][0] ? 1 : 0) : ramp(t.in, p), z = t.out ? ramp(t.out, p) : 0;
      var vis = Math.min(out(a), 1 - z);
      put(b.el, 'opacity', String(R(vis)));
      put(b.el, '--y', R(screed ? -18 * z : 26 * (1 - out(a)) - 26 * z * z) + 'px');
      var live = vis > 0.5; if (live !== b.live) { b.live = live; b.el.classList.toggle('live', live); }
    });
    this.layers.forEach(function (l) {               // each word drops, lands and stays
      var x = ramp(l.t, p), y = 1 - x * x;           // falls faster towards the ground
      put(l.el, 'opacity', String(R(clamp(x * 2.2)))); put(l.el, 'transform', 'translate3d(0,' + R(-0.9 * y) + 'em,0)');
    });
    if (this.wipe) this.pull(p);
    for (i = o.tone.length - 1; i > 0 && p < o.tone[i][0]; i--) {}
    if (!html.classList.contains('past') && html.dataset.tone !== o.tone[i][1]) html.dataset.tone = o.tone[i][1];
    if ((p > 0.985) !== play.end && this.name === current) play.mark();
    put(this.media, '--end', String(R(ramp([0.93, 1], p))));
    if (ctl) put(ctl, '--fill', String(R(p)));
  };
  /* The headline on the wet slab is uncovered by the screed: its edge is the
     screed's own line on screen, taken from the 3D scene (config: screed). */
  Intro.prototype.pull = function (p) {
    var tb = this.o.screed[this.film.set], n = tb.length, h = this.wipe, i = 0;
    if (this.film.at != null) p = this.film.at;   // the picture on screen, so bar and text stay locked
    if (p <= tb[0][0]) return put(h, 'clipPath', 'polygon(0 0,0 0,0 0)');
    if (p >= tb[n - 1][0]) return put(h, 'clipPath', 'none');
    while (p > tb[i + 1][0]) i++;
    var a = tb[i], b = tb[i + 1], u = (p - a[0]) / (b[0] - a[0]), v = [1, 2, 3, 4].map(function (k) { return a[k] + (b[k] - a[k]) * u; });
    if (!this.box) this.measure();
    var m = this.film.set === 'm', f = m ? [608, 1080] : [1280, 720], x = this.box;
    var r = W.Scrub.place(f[0], f[1], x.w, x.h, this.o.focus[this.film.set], this.o.fit);
    var x1 = r.x + v[0] * r.w - x.l, y1 = r.y + v[1] * r.h - x.t, x2 = r.x + v[2] * r.w - x.l, y2 = r.y + v[3] * r.h - x.t;
    var dx = x2 - x1, dy = y2 - y1, far = 4, ax = x1 - dx * far, ay = y1 - dy * far, bx = x2 + dx * far, by = y2 + dy * far;
    var ox = m ? 0 : 9999, oy = m ? -9999 : 0;       // the finished side: right of the bar, or beyond it on phones
    put(h, 'clipPath', 'polygon(' + [[ax, ay], [bx, by], [bx + ox, by + oy], [ax + ox, ay + oy]].map(function (q) { return Math.round(q[0]) + 'px ' + Math.round(q[1]) + 'px'; }).join(',') + ')');
  };
  Intro.prototype.measure = function () {
    var l = 0, t = 0, e = this.wipe; while (e && e !== this.stage) { l += e.offsetLeft; t += e.offsetTop; e = e.offsetParent; }
    this.box = { l: l, t: t, w: this.media.offsetWidth, h: this.media.offsetHeight };
  };
  Intro.prototype.restAt = function (el) {           // where a text beat stands fully shown
    for (var i = 0; i < this.beats.length; i++) if (this.beats[i].el === el) {
      var t = this.beats[i].t, a = !t.in ? 0 : t.in === 'screed' ? 0.66 : t.in[1], z = t.out ? t.out[0] : 1;
      return !t.in ? 0 : !t.out ? 1 : (a + z) / 2;
    }
    return 0;
  };

  /* ---------- Play: the page scrolls itself through the intro ---------- */
  var play = {
    raf: 0, on: false,
    stop: function () { if (!play.on) return; play.on = false; W.cancelAnimationFrame(play.raf); play.mark(); },
    start: function () {
      var it = intros[current]; if (!scrubbing() || !it) return;
      it.film.take();
      if (it.film.target() > 0.985) { it.film.floor = 0; W.scrollTo(0, 0); play.t = 0; }
      else play.t = play.when(it.o.play, it.film.target());
      play.on = true; play.last = 0; play.wait = 0; play.y = null; play.mark(); play.raf = W.requestAnimationFrame(play.step);
    },
    when: function (k, p) { for (var i = 1; i < k.length; i++) if (p <= k[i][1]) return k[i - 1][0] + (p - k[i - 1][1]) / (k[i][1] - k[i - 1][1]) * (k[i][0] - k[i - 1][0]); return k[k.length - 1][0]; },
    at: function (k, t) { for (var i = 1; i < k.length; i++) if (t <= k[i][0]) return k[i - 1][1] + (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]) * (k[i][1] - k[i - 1][1]); return 1; },
    step: function (now) {
      if (!play.on) return;
      var it = intros[current], k = it.o.play, dt = play.last ? Math.min(0.05, (now - play.last) / 1000) : 0, p;
      play.last = now;
      if (play.y !== null && Math.abs(W.pageYOffset - play.y) > 60) return play.stop();      // the scroll bar was dragged
      // on a slow line it waits for its pictures, but never for good
      if (!it.film.has(play.at(k, play.t)) && play.wait < 5) play.wait += dt; else { play.t += dt; if (play.wait >= 5) play.wait -= dt * 2; }
      p = play.at(k, play.t); W.scrollTo(0, it.film.scrollFor(p)); play.y = W.pageYOffset;
      if (p >= 1) return play.stop();
      play.raf = W.requestAnimationFrame(play.step);
    },
    mark: function () {
      var it = intros[current], end = it && it.p > 0.985;
      html.classList.toggle('playing', play.on);
      $$('[data-play]').forEach(function (b) {
        var w = $('[data-word]', b), again = end && !play.on;
        w.textContent = play.on ? 'Pause' : again ? 'Replay' : w.dataset.word;
        if (b.hasAttribute('aria-label')) b.setAttribute('aria-label', play.on ? 'Pause the intro' : again ? 'Play the intro again' : 'Play the intro');
      });
      play.end = end;
    }
  };
  $$('[data-play]').forEach(function (b) { b.addEventListener('click', function () { if (play.on) play.stop(); else play.start(); }); });
  // any scroll or tap of the visitor's own hands the page back to them
  function mine(e) { if (play.on && !(e.target && e.target.closest && e.target.closest('[data-play]'))) play.stop(); }
  ['wheel', 'touchmove', 'pointerdown', 'mousedown', 'touchstart'].forEach(function (n) { W.addEventListener(n, mine, { passive: true, capture: true }); });
  W.addEventListener('keydown', function (e) { if (/^(Arrow|Page|Home|End|Escape| )/.test(e.key)) mine(e); }, true);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) mine(e); }, true);
  W.addEventListener('scroll', function () {       // the controls belong to the intro only
    past();
  }, { passive: true });

  /* Past the intro the header becomes a dark bar, and gets its colour back on the way up. */
  function past() {
    var s = current && document.getElementById(current); if (!s) return;
    var on = s.getBoundingClientRect().bottom < 270; if (html.classList.contains('past') === on) return;
    html.classList.toggle('past', on);
    if (on) html.dataset.tone = 'dark'; else if (intros[current] && intros[current].p != null) intros[current].show(intros[current].p); else html.dataset.tone = C.intros[current].tone[0][1];
  }

  /* ---------- switching ---------- */
  function scrubbing() { return html.classList.contains('scrub'); }
  function choose(name, opt) {
    opt = opt || {}; play.stop(); if (names.indexOf(name) < 0) name = names[0];
    if (current && current !== name && intros[current]) intros[current].film.stop();
    var changed = current !== name; current = name; html.dataset.intro = name;
    tabs.forEach(function (t) {
      var on = t.getAttribute('aria-controls') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; if (on && opt.focus) t.focus({ preventScroll: true });
    });
    if (!opt.keep) W.scrollTo(0, 0);
    if (!opt.keep && (changed || opt.hash)) { try { W.history.replaceState(null, '', '#' + name); } catch (e) { /* sandboxed frame */ } }
    if (!scrubbing()) { html.dataset.tone = C.intros[name].tone[0][1]; return; }
    var it = intros[name] || (intros[name] = new Intro(name));
    if (changed) it.film.start();
    it.film.replay();
  }
  function preloadOther(done) {
    var c = W.navigator && W.navigator.connection;
    if (names.length < 2 || !scrubbing() || done !== current || (c && (c.saveData || /2g/.test(c.effectiveType || '')))) return;
    var other = names[1 - names.indexOf(done)];
    var go = function () { if (!scrubbing() || done !== current) return; (intros[other] || (intros[other] = new Intro(other))).film.preload(); };
    if (W.requestIdleCallback) W.requestIdleCallback(go, { timeout: 4000 }); else W.setTimeout(go, 1500);
  }
  /* Frames would not load, or the visitor asked for less motion: stills and text. */
  function still() {
    play.stop();
    Object.keys(intros).forEach(function (k) { intros[k].film.stop(); });
    intros = {}; html.classList.remove('scrub');
    $$('[data-beat],[data-layer],.wipe,.media').forEach(function (el) { el.removeAttribute('style'); el._s = null; });
    var n = current; current = null; choose(n, { keep: true });
  }

  /* ---------- wiring ---------- */
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function (e) { e.preventDefault(); choose(names[i], { hash: true }); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, j = k === 'ArrowRight' || k === 'ArrowDown' ? i + 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : null;
      if (k === ' ') { e.preventDefault(); return choose(names[i]); }
      if (j === null) return;
      e.preventDefault(); choose(names[(j + tabs.length) % tabs.length], { focus: true });
    });
  });
  function calm() { return !scrubbing(); }
  W.__go = function (id) {                          // to a section: glide when it is near, jump when it is far
    var to = document.getElementById(id), h = to && $('h2', to); if (!to) return;
    to.scrollIntoView({ behavior: calm() || Math.abs(to.getBoundingClientRect().top) > 1.5 * W.innerHeight ? 'auto' : 'smooth', block: 'start' });
    if (h) h.focus({ preventScroll: true });
  };
  $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); W.__go(a.getAttribute('href').slice(1)); }); });
  $('[data-top]').addEventListener('click', function (e) { e.preventDefault(); W.scrollTo({ top: 0, behavior: calm() || W.pageYOffset > 1.5 * W.innerHeight ? 'auto' : 'smooth' }); });
  W.addEventListener('hashchange', function () { var n = W.location.hash.slice(1); if (names.indexOf(n) >= 0 && n !== current) choose(n); });
  W.addEventListener('resize', function () { for (var k in intros) { intros[k].box = null; if (k === current && intros[k].p != null) intros[k].show(intros[k].p); } }, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { for (var k in intros) intros[k].box = null; });
  // tabbing to a button whose text is not on screen takes the page to where it is
  document.addEventListener('focusin', function (e) {
    if (!scrubbing() || !current) return;
    var b = e.target.closest && e.target.closest('.beat'), it = intros[current];
    if (b && it && it.sec.contains(b) && !b.classList.contains('live')) { play.stop(); W.scrollTo(0, it.film.scrollFor(it.restAt(b))); }
  });
  var mq = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)');
  if (mq && mq.addEventListener) mq.addEventListener('change', function () {
    if (mq.matches) still(); else { html.classList.add('scrub'); var n = current; current = null; choose(n, { keep: true }); }
  });

  choose(names[0], { keep: true }); past();
  W.__htc = { intros: intros, choose: choose, play: play };
})();
