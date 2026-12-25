/* Scrub: an image sequence drawn on a canvas, driven by scroll.
   - keeps every frame as compressed bytes, decodes only a small window around the current one
   - the pictures come in a dozen files (js/packs.js), coarse ones first and the nearest file next;
     each picture is cut out as its bytes arrive, and the closest one there is always drawn
   - between two pictures it blends them, so slow scrolling glides instead of stepping; at rest
     it eases onto the nearest whole picture, so what stands still is sharp
   - runs requestAnimationFrame only while something is moving                                  */
(function (root) {
  'use strict';
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* Where a frame lands on the canvas. cover crops; extend keeps all of it and
     continues the backdrop by stretching the outermost pixels.
     k (0..1) eases a cover picture out until all of it shows, moving it to focus `to`. */
  function place(iw, ih, cw, ch, focus, fit, k, to) {
    var lo = Math.min(cw / iw, ch / ih), hi = Math.max(cw / iw, ch / ih);
    var s = fit === 'extend' ? lo : hi + (lo - hi) * (k || 0);
    var fx = focus[0], fy = focus[1], w = iw * s, h = ih * s;
    // once a gap opens it opens on one side only, the clean one
    if (k && to) { fx = w < cw ? to[0] : fx + (to[0] - fx) * k; fy = h < ch ? to[1] : fy + (to[1] - fy) * k; }
    var x = (cw - w) * fx, y = (ch - h) * fy;
    return { x: x, y: y, w: w, h: h };
  }

  function Scrub(o) {
    this.section = o.section; this.stage = o.stage; this.canvas = o.canvas;
    this.base = o.frames; this.extra = o.dense || {}; this.path = o.path; this.fit = o.fit || 'cover'; this.focus = o.focus; this.settle = o.settle || null; this.lift = o.lift || null;
    this.conc = o.concurrency || 6; this.win = o.windowEach || 10; this.maxDpr = o.maxDpr || 2;
    this.tau = o.follow || 0.12; this.autoTo = o.autoStart || 0; this.autoMs = o.autoMs || 2400;
    this.onProgress = o.onProgress || function () {}; this.onReady = o.onReady || function () {};
    this.onFail = o.onFail || function () {}; this.onIdle = o.onIdle || function () {};
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.active = false; this.p = 0; this.floor = 0; this.autoFrom = null; this.raf = 0; this.last = 0; this.off = 0; this.pos = 0; this.dir = 1;
    this._tick = this._tick.bind(this); this._scroll = this._scroll.bind(this); this._size = this._size.bind(this);
    this._reset(this.pickSet());
  }
  var P = Scrub.prototype;

  /* The first `dense` steps have an extra picture half way, where the camera moves most.
     at(p) = place in the row of pictures at progress p; back(i) = the other way round. */
  P.at_ = function (p) { var x = clamp(p, 0, 1) * (this.base - 1), d = this.dense; return x <= d ? x + Math.min(x, d) : x + d; };
  P.back = function (i) { var d = this.dense; return (i <= 2 * d ? (d ? i / 2 : i) : i - d) / (this.base - 1); };

  P.pickSet = function () { return root.innerWidth < root.innerHeight ? 'm' : 'd'; };

  P._reset = function (set) {
    if (this.bitmaps) this._evict(-1e9);
    if (this.aborter) this.aborter.abort();
    this.aborter = root.AbortController ? new root.AbortController() : null;
    this.gen = (this.gen || 0) + 1;
    this.set = set; this.dense = this.extra[set] || 0; this.n = this.base + this.dense; this.blobs = {}; this.bitmaps = {}; this.decoding = {}; this.failed = {};
    var c = root.navigator && root.navigator.connection, all = (root.HTC_PACKS || {})[this.path.split('/').pop() + set] || [], top = 0, self = this;
    this.todo = all.map(function (p, k) { top = Math.max(top, p[0]); return { url: self.path + set + '-' + k + '.webp', tier: p[0], has: p[1], tries: 0 }; });
    if (c && (c.saveData || /2g|3g/.test(c.effectiveType || ''))) this.todo = this.todo.filter(function (p) { return p.tier < top; });   // slow line: every other picture will do
    this.head = []; for (var h = 1; h <= Math.ceil(this.at_(this.autoTo)); h++) this.head.push(h);
    this.loading = 0; this.loaded = 0; this.drawn = -1; this.key = ''; this.want = 0;
    this.ready = false; this.idle = false; this.waiting = 0; this.queue = []; this._hide();
  };
  P._hide = function () { this.shown = false; this.canvas.classList.remove('on'); };

  /* ---------- life ---------- */
  P.start = function () {
    if (this.active) return;
    this.active = true; this.floor = 0; this.autoFrom = null; this.p = 0; this.drawn = -1; this.off = 0; this.hold = false; this._hide();
    root.addEventListener('scroll', this._scroll, { passive: true });
    root.addEventListener('resize', this._size, { passive: true });
    this._size(); this.pump();
    this.p = this.target(); this.onProgress(this.p); this._want(this.p);
    if (this.ready) this._auto();
  };
  P.stop = function () {
    this.active = false; if (this.raf) root.cancelAnimationFrame(this.raf); this.raf = 0;
    root.removeEventListener('scroll', this._scroll); root.removeEventListener('resize', this._size);
    this._evict(-1e9); this.hold = true;
  };
  /* the quiet preload of the intro that is not on screen */
  P.preload = function () { this.hold = false; this.pump(); };

  /* ---------- progress ---------- */
  P.scrollProgress = function () {
    var run = this.section.offsetHeight - this.stage.offsetHeight;
    return run > 0 ? clamp(-this.section.getBoundingClientRect().top / run, 0, 1) : 0;
  };
  P.target = function () { return this.floor + (1 - this.floor) * this.scrollProgress(); };
  P.scrollFor = function (p) {     // page position where the picture stands at p
    var run = this.section.offsetHeight - this.stage.offsetHeight;
    var top = this.section.getBoundingClientRect().top + root.pageYOffset;
    return top + run * clamp((p - this.floor) / (1 - this.floor), 0, 1);
  };
  P._auto = function () {
    if (!this.autoTo || this.autoDone || this.autoFrom !== null || !this.ready || this.scrollProgress() > 0.002) return;
    for (var i = 0; i < this.head.length; i++) if (!this.blobs[this.head[i]] && !this.failed[this.head[i]]) return;
    this.autoFrom = -1; this.kick();
  };
  P.replay = function () { this.autoDone = false; this.floor = 0; this.autoFrom = null; if (this.ready) this._auto(); };
  P._scroll = function () {
    if (this.autoFrom !== null && this.scrollProgress() > 0.002) { this.autoFrom = null; this.autoDone = true; }
    this.kick();
  };
  /* the visitor (or the Play button) takes over from the opening drift */
  P.take = function () { this.autoFrom = null; this.autoDone = true; };
  /* are the pictures around p here yet? */
  P.has = function (p) {
    var a = Math.round(this.at_(p)), i;
    for (i = a; i <= Math.min(this.n - 1, a + 6); i++) if (!this.blobs[i] && !this.failed[i]) return false;
    return this.ready;
  };
  P.kick = function () { if (!this.raf && this.active) { this.last = 0; this.raf = root.requestAnimationFrame(this._tick); } };
  P._tick = function (now) {
    this.raf = 0; if (!this.active) return;
    var dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now;
    if (this.autoFrom !== null) {
      if (this.autoFrom < 0) this.autoFrom = now;
      var u = clamp((now - this.autoFrom) / this.autoMs, 0, 1);
      this.floor = this.autoTo * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
      if (u >= 1) { this.autoFrom = null; this.autoDone = true; }
    }
    var t = this.target(), d = t - this.p;
    this.p = Math.abs(d) < 0.0004 ? t : this.p + d * (1 - Math.exp(-dt / this.tau));
    // off = how far the picture shown is from the exact spot: 0 on the move, at rest just
    // enough to stand on a whole picture
    var x = this.at_(this.p), moving = this.p !== t || this.autoFrom !== null, to = moving ? 0 : Math.round(x) - x;
    this.off += (to - this.off) * (1 - Math.exp(-dt / 0.08)); if (Math.abs(to - this.off) < 0.01) this.off = to;
    this._want(this.p); this.onProgress(this.p);
    if (moving || this.off !== to) this.raf = root.requestAnimationFrame(this._tick);
  };

  /* ---------- drawing ---------- */
  P._size = function () {
    var set = this.pickSet();
    if (set !== this.set) { this._reset(set); this.pump(); }
    var r = this.canvas.getBoundingClientRect(), img = this.set === 'm' ? [608, 1080] : [1280, 720];
    // no more pixels than the pictures can fill (times 1.5), so big screens stay cheap
    var dpr = Math.min(root.devicePixelRatio || 1, this.maxDpr), cap = Math.max(img[0] / (r.width || 1), img[1] / (r.height || 1)) * 1.5;
    dpr = Math.max(1, Math.min(dpr, cap));
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w && h && (w !== this.canvas.width || h !== this.canvas.height)) {
      this.canvas.width = w; this.canvas.height = h; this.drawn = -1; this._draw();
    }
    this.kick();
  };
  P.nearest = function (i, from) {
    var best = -1, bd = 1e9;
    for (var k in from) { var d = Math.abs(k - i); if (d < bd) { bd = d; best = +k; } }
    return best;
  };
  P._want = function (p) {
    this.pos = clamp(this.at_(p) + this.off, 0, this.n - 1);
    var i = Math.round(this.pos);
    if (i !== this.want) this.dir = i > this.want ? 1 : -1;
    if (i !== this.want || this.drawn < 0) { this.want = i; this._window(); this._trim(); this.pump(); }
    this._draw();
  };
  P._draw = function () {
    if (!this.canvas.width) return;
    var a = Math.floor(this.pos), f = Math.round((this.pos - a) * 16) / 16; if (f === 1) { a++; f = 0; }
    var A = this.bitmaps[a], B = f ? this.bitmaps[a + 1] : null, i = a;
    if (!A || (f && !B)) { i = this.nearest(this.want, this.bitmaps); f = 0; A = this.bitmaps[i]; }   // not both here yet
    if (!A) return;
    var key = i + '/' + f; if (key === this.key && this.drawn >= 0) return;
    this._paint(A, i + f);
    if (f) { this.ctx.globalAlpha = f; this._paint(B, i + f); this.ctx.globalAlpha = 1; }
    this.key = key; this.drawn = Math.round(i + f); this.at = this.back(i + f);
    if (!this.shown) { this.shown = true; this.canvas.classList.add('on'); }
  };
  P._paint = function (b, i) {
    var c = this.ctx, cw = this.canvas.width, ch = this.canvas.height;
    var iw = b.naturalWidth || b.width, ih = b.naturalHeight || b.height; if (!iw) return;
    var st = this.settle && this.settle[this.set], k = 0;
    if (st) { k = clamp((this.back(i) - st.from) / (st.to - st.from), 0, 1); k = k * k * (3 - 2 * k); }
    var r = place(iw, ih, cw, ch, this.focus[this.set], this.fit, k, st && st.focus);
    if (this.lift && this.lift[this.set]) r.y -= this.lift[this.set] * (this.canvas.clientHeight < 620 ? 0.4 : 1) * ch / (this.canvas.clientHeight || ch);   // clear of the switcher
    c.imageSmoothingQuality = 'high';
    if (k > 0) {                                    // plain slab past the edges: the picture mirrored
      if (r.x > 0.5) this._sides(b, r, iw, ih);
      if (r.y + r.h < ch - 0.5) this._below(b, r, iw, ih, ch);
    }
    if (this.fit === 'extend') {
      var x1 = r.x + r.w, y1 = r.y + r.h;
      if (r.x > 0.5) this._edge(b, 0, 0, 6, ih, 0, r.y, r.x + 1, r.h);
      if (x1 < cw - 0.5) this._edge(b, iw - 6, 0, 6, ih, x1 - 1, r.y, cw - x1 + 1, r.h);
      if (r.y > 0.5) this._edge(b, 0, 0, iw, 6, r.x, 0, r.w, r.y + 1);
      if (y1 < ch - 0.5) this._edge(b, 0, ih - 6, iw, 6, r.x, y1 - 1, r.w, ch - y1 + 1);
    }
    c.drawImage(b, r.x, r.y, r.w, r.h);
  };

  /* A few edge pixels carried on outwards. They go through a tiny canvas first, which
     averages the grain away, so the backdrop continues without streaks. */
  P._edge = function (b, sx, sy, sw, sh, x, y, w, h) {
    var e = this._tiny || (this._tiny = root.document.createElement('canvas')), g = e.getContext('2d');
    e.width = sw > sh ? 20 : 1; e.height = sw > sh ? 1 : 20;
    g.imageSmoothingQuality = 'high'; g.drawImage(b, sx, sy, sw, sh, 0, 0, e.width, e.height);
    this.ctx.drawImage(e, 0, 0, e.width, e.height, x, y, w, h);
  };
  /* Left and right the name stands close to the edge, so only the clean outer strip is
     carried on, flipped back and forth. */
  P._sides = function (b, r, iw, ih) {
    var c = this.ctx, sw = Math.round(iw * 0.036), w = r.w * sw / iw, n = Math.ceil(r.x / w), k, x;
    for (k = 1; k <= n; k++) {
      x = r.x - k * w; c.save();
      if (k % 2) { c.translate(2 * x + w, 0); c.scale(-1, 1); } c.drawImage(b, 0, 0, sw, ih, x - 0.5, r.y, w + 1, r.h); c.restore();
      x = r.x + r.w + (k - 1) * w; c.save();
      if (k % 2) { c.translate(2 * x + w, 0); c.scale(-1, 1); } c.drawImage(b, iw - sw, 0, sw, ih, x - 0.5, r.y, w + 1, r.h); c.restore();
    }
  };
  /* The same below it: the clean strip under the logo, never the logo itself. */
  P._below = function (b, r, iw, ih, ch) {
    var c = this.ctx, sh = Math.round(ih * 0.12), h = r.h * sh / ih, k, y = r.y + r.h;
    for (k = 1; y < ch; k++, y += h) {
      c.save(); if (k % 2) { c.translate(0, 2 * y + h); c.scale(1, -1); }
      c.drawImage(b, 0, ih - sh, iw, sh, r.x, y - 0.5, r.w, h + 1); c.restore();
    }
  };

  /* ---------- decoded window ---------- */
  P._evict = function (center) {
    for (var k in this.bitmaps) if (Math.abs(k - center) > this.win) {
      if (this.bitmaps[k].close) this.bitmaps[k].close();
      else if (this.bitmaps[k]._u) { root.URL.revokeObjectURL(this.bitmaps[k]._u); this.bitmaps[k].src = ''; }
      delete this.bitmaps[k];
    }
  };
  // close frames we left behind, but only once a nearer one is there to show
  P._trim = function () {
    if (this.active && Math.abs(this.nearest(this.want, this.bitmaps) - this.want) <= this.win) this._evict(this.want);
  };
  P._window = function () {
    if (!this.active) return;
    var w = this.want, q = [], any = false, i;
    for (i = Math.max(0, w - this.win); i <= Math.min(this.n - 1, w + this.win); i++) if (this.blobs[i]) { any = true; q.push(i); }
    if (!any && (i = this.nearest(w, this.blobs)) >= 0) q.push(i);
    var dir = this.dir, far = function (i) { var d = (i - w) * dir; return d < 0 ? -d * 2.5 : d; };   // the way we are going first
    this.queue = q.sort(function (a, b) { return far(a) - far(b); }); this._feed();
  };
  P._feed = function () { while (this.queue.length && Object.keys(this.decoding).length < 3) this._decode(this.queue.shift()); };
  P._decode = function (i) {
    if (this.bitmaps[i] || this.decoding[i]) return;
    var self = this, gen = this.gen, src = this.blobs[i]; this.decoding[i] = 1;
    var done = function (b) {
      if (gen !== self.gen || !self.active) { if (b && b.close) b.close(); if (gen === self.gen) delete self.decoding[i]; return; }
      delete self.decoding[i]; if (!b) return self._feed();
      self.bitmaps[i] = b;
      self._draw();
      self._trim(); self._feed();
      if (!self.ready) { self.ready = true; self.onReady(); self._auto(); }
    };
    if (root.createImageBitmap) root.createImageBitmap(src).then(done, function () { self._image(root.URL.createObjectURL(src), done, true); });
    else this._image(root.URL.createObjectURL(src), done, true);
  };
  P._image = function (url, done, own) {
    var im = new root.Image(); if (own) im._u = url;
    im.onload = function () { done(im); }; im.onerror = function () { done(null); }; im.src = url;
  };

  /* ---------- loading ---------- */
  P._next = function () {                          // lowest tier first, then the file nearest to what is on screen
    var best = -1, bs = 1e9, w = this.want;
    this.todo.forEach(function (p, k) {
      var d = Math.min.apply(null, p.has.map(function (x) { return Math.abs(x[0] - w); })), s = p.tier * 1e4 + d; if (s < bs) { bs = s; best = k; }
    });
    return best < 0 ? null : this.todo.splice(best, 1)[0];
  };
  P.pump = function () {
    if (this.hold) return;
    while (this.loading < this.conc) { var p = this._next(); if (!p) break; this._load(p); }
    if (!this.loading && !this.idle && !this.waiting) { this.idle = true; this.onIdle(this.loaded); }
  };
  P._got = function (i, blob) {
    if (this.blobs[i]) return;
    this.loaded++; this.blobs[i] = blob; delete this.failed[i];
    if (this.active && (Math.abs(i - this.want) <= this.win || this.drawn < 0)) this._window();
    if (this.active) this._auto();
  };
  P._load = function (p) {
    var self = this, gen = this.gen, k = 0, buf = [], have = 0; this.loading++;
    function cut(chunk) {                           // hand on every picture whose bytes are all here
      if (gen !== self.gen) return;
      buf.push(chunk); have += chunk.length;
      while (k < p.has.length && have >= p.has[k][1]) {
        var need = p.has[k][1], parts = [];
        while (need) {
          var b = buf[0], n = Math.min(need, b.length); parts.push(b.subarray(0, n)); need -= n; have -= n;
          if (n === b.length) buf.shift(); else buf[0] = b.subarray(n);
        }
        self._got(p.has[k][0], new root.Blob(parts, { type: 'image/webp' })); k++;
      }
    }
    function end() {
      if (gen !== self.gen) return;
      self.loading--;
      if (k < p.has.length) {
        p.has.slice(k).forEach(function (x) { if (!self.blobs[x[0]]) self.failed[x[0]] = 1; });
        if (++p.tries < 6) { self.waiting = (self.waiting || 0) + 1; root.setTimeout(function () { if (gen !== self.gen) return; self.waiting--; self.todo.push(p); self.pump(); }, 700 * p.tries); }
        // nothing at all after a few tries: give the page back its still pictures
        if (!self.loaded && p.tries >= 3 && !self.dead) { self.dead = true; self.todo = []; return self.onFail(); }
      }
      if (!self.dead) self.pump();
    }
    if (!root.fetch) { p.tries = 9; self.loading--; self.dead = true; self.todo = []; return root.setTimeout(function () { self.onFail(); }, 0); }
    root.fetch(p.url, this.aborter ? { signal: this.aborter.signal } : {}).then(function (r) {
      if (!r.ok) return;
      var rd = r.body && r.body.getReader && r.body.getReader();
      if (!rd) return r.arrayBuffer().then(function (a) { cut(new Uint8Array(a)); });
      return rd.read().then(function on(x) { if (x.done || gen !== self.gen) return; cut(x.value); return rd.read().then(on); });
    }).then(end, end);
  };

  root.Scrub = Scrub; Scrub.place = place;
})(typeof window !== 'undefined' ? window : globalThis);
