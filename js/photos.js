/* Job photos. Each one starts under wet concrete and is troweled clear once, quickly, the first
   time it comes into view. Nothing here follows the scroll or adds height to the page. */
(function () {
  'use strict';
  var W = window, D = document, wall = D.querySelector('.wall'); if (!wall) return;
  var figs = Array.prototype.slice.call(D.querySelectorAll('.wall figure, .troweled'));
  var calm = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)');
  var PASS = 330, TURN = 60, MOST = 3;        // ms per stroke, ms between strokes, photos at the same time
  var line = [], busy = 0, last = 0, wet = null;

  /* ---------- the trowel ---------- */
  function sprite(h) {                         // the clean swath of one stroke: soft edges, a few missed streaks
    var c = D.createElement('canvas'), g, y, a, n = 0; c.width = 1; c.height = Math.max(8, Math.round(h)); g = c.getContext('2d');
    for (y = 0; y < c.height; y++) {
      var e = Math.min(y, c.height - 1 - y) / (c.height * 0.09); n = n * 0.72 + (Math.random() - 0.5) * 0.9;
      a = Math.max(0, Math.min(1, e + n * 0.5)) * (n > 0.52 ? 0.1 : 0.62);
      g.fillStyle = 'rgba(0,0,0,' + a.toFixed(3) + ')'; g.fillRect(0, y, 1, 1);
    }
    return c;
  }
  function tool(h) {
    var s = D.createElement('div');
    s.innerHTML = '<svg class="trowel" aria-hidden="true" width="64" height="' + h + '" viewBox="0 0 64 ' + h + '"><defs><linearGradient id="tw"><stop offset="0" stop-color="#8f9496"/><stop offset=".35" stop-color="#eef1f2"/><stop offset=".6" stop-color="#b9bec0"/><stop offset="1" stop-color="#7d8284"/></linearGradient></defs>' +
      '<path d="M45 6Q60 ' + h * 0.2 + ' 53 ' + h * 0.42 + 'T54 ' + h * 0.74 + 'T44 ' + (h - 6) + 'Z" fill="#8b8c8b"/><rect x="8" y="2" width="40" height="' + (h - 4) + '" rx="3" fill="url(#tw)"/>' +
      '<rect x="22" y="' + h * 0.26 + '" width="12" height="' + h * 0.48 + '" rx="6" fill="#b3050f"/><rect x="25" y="' + h * 0.28 + '" width="3" height="' + h * 0.44 + '" rx="1.5" fill="#ff5a62" opacity=".7"/></svg>';
    return s.firstChild;
  }
  function clear(fig, now) {
    var w = fig.clientWidth, h = fig.clientHeight, k = Math.min(W.devicePixelRatio || 1, 1.5), c = D.createElement('canvas'), g = c.getContext && c.getContext('2d');
    if (!g || !w || !h || !wet.naturalWidth) { fig.classList.remove('wet'); return done(); }
    c.width = Math.round(w * k); c.height = Math.round(h * k); g.scale(k, k);
    var s = Math.max(w / wet.naturalWidth, h / wet.naturalHeight), tw = wet.naturalWidth * s, th = wet.naturalHeight * s;
    g.drawImage(wet, (w - tw) / 2, (h - th) / 2, tw, th);
    fig.appendChild(c); fig.classList.remove('wet');
    var n = h > w * 0.72 ? 3 : 2, bh = h / n * 1.34, brush = sprite(bh), t = tool(Math.round(bh * 0.98)), from = 0, all = n * PASS + (n - 1) * TURN;
    fig.appendChild(t);
    function at(ms) {                          // where the blade is: strokes left and right by turns, slightly bowed
      var i = Math.min(n - 1, Math.floor(ms / (PASS + TURN))), u = Math.min(1, (ms - i * (PASS + TURN)) / PASS), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      var r = i % 2 === 0, x = -50 + (w + 100) * (r ? e : 1 - e);
      return { i: i, x: x, y: h * (i + 0.5) / n + Math.sin(Math.PI * e) * h * 0.035 * (r ? -1 : 1), r: r };
    }
    g.globalCompositeOperation = 'destination-out';
    W.requestAnimationFrame(function step(t0) {
      if (!step.a) step.a = t0;
      var ms = Math.min(all, t0 - step.a), a = at(from), b = at(ms), i, m, q;
      if (a.i !== b.i) { a = at(b.i * (PASS + TURN)); }
      m = Math.max(1, Math.ceil(Math.abs(b.x - a.x) / 6));
      for (i = 1; i <= m; i++) { q = i / m; g.drawImage(brush, a.x + (b.x - a.x) * q - 9, a.y + (b.y - a.y) * q - bh / 2, 18, bh); }
      t.style.transform = 'translate(' + (b.x - 32) + 'px,' + (b.y - bh / 2) + 'px) rotate(' + (b.r ? 7 : -7) + 'deg) scaleX(' + (b.r ? 1 : -1) + ')';
      from = ms;
      if (ms < all) return W.requestAnimationFrame(step);
      t.remove(); c.className = 'off'; W.setTimeout(function () { c.remove(); c.width = 0; }, 340); done();
    });
  }
  function done() { busy = Math.max(0, busy - 1); W.setTimeout(next, 0); }
  function next() {
    if (!line.length || busy >= MOST) return;
    var now = Date.now(), wait = 120 - (now - last); if (wait > 0) return void W.setTimeout(next, wait);
    var f = line.shift(), im = f.querySelector('img'); busy++; last = now;
    var go = function () { clear(f); };
    if (im.complete) go(); else { var one = function () { im.removeEventListener('load', one); im.removeEventListener('error', one); go(); }; im.addEventListener('load', one); im.addEventListener('error', one); }
    next();
  }
  function dry() { line = []; figs.forEach(function (f) { f.classList.remove('wet'); }); }
  if (W.IntersectionObserver && !(calm && calm.matches)) {
    wet = new W.Image(); wet.src = 'img/wet.webp'; wet.onerror = dry;
    figs.forEach(function (f) { f.classList.add('wet'); });
    var eye = new W.IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { eye.unobserve(e.target); if (e.target.classList.contains('wet')) line.push(e.target); } });
      line.sort(function (a, b) { return figs.indexOf(a) - figs.indexOf(b); }); if (wet.complete) next(); else wet.onload = next;
    }, { threshold: 0.3 });
    figs.forEach(function (f) { eye.observe(f); });
    if (calm && calm.addEventListener) calm.addEventListener('change', function () { if (calm.matches) dry(); });
  }

  /* ---------- tap to enlarge ---------- */
  var box = D.querySelector('.big'), links = Array.prototype.slice.call(wall.querySelectorAll('[data-photo]')), i = 0;
  if (!box || !box.showModal) return;          // the link then simply opens the photo
  function show(n) {
    i = (n + links.length) % links.length; var a = links[i], im = box.querySelector('img');
    im.style.opacity = '0'; im.onload = im.onerror = function () { im.style.opacity = ''; };   // never the last photo over the next caption
    im.src = a.getAttribute('href'); im.width = a.dataset.w; im.height = a.dataset.h; im.alt = a.querySelector('img').alt;
    box.querySelector('figcaption').textContent = a.parentNode.querySelector('figcaption').textContent;
  }
  links.forEach(function (a, n) { a.addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); show(n); box.showModal(); }); });
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && b.dataset.step) show(i + +b.dataset.step); else if (b || e.target.tagName !== 'IMG') box.close();
  });
  box.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
  var x0 = null; box.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', function (e) { if (x0 === null) return; var d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 45) show(i + (d < 0 ? 1 : -1)); x0 = null; }, { passive: true });
  box.addEventListener('close', function () { links[i].focus({ preventScroll: true }); });
  W.__photos = { figs: figs, clear: clear };
})();
