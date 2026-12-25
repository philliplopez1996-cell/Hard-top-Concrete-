/* The menu on phones and the estimate form. */
(function () {
  'use strict';
  var D = document, menu = D.querySelector('.menu'), open = D.querySelector('[data-menu]');
  if (menu && menu.showModal) {
    open.addEventListener('click', function () { menu.showModal(); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a, button')) menu.close(); });
  } else if (open) open.style.display = 'none';

  var C = window.HTC || {}, each = function (s, fn) { Array.prototype.forEach.call(D.querySelectorAll(s), fn); };
  each('[data-email]', function (a) { if (C.email) { a.textContent = C.email; a.href = 'mailto:' + C.email + '?subject=Free%20estimate'; } });
  each('[data-phone]', function (p) { if (C.phone) { var a = p.querySelector('a'); a.textContent = C.phone; a.href = 'tel:' + C.phone.replace(/[^\d+]/g, ''); p.hidden = false; } });

  // on a phone the services start folded, all but the first, to keep the page short
  if (window.matchMedia && window.matchMedia('(max-width: 899px)').matches) each('.bay:not(:first-child)', function (b) { b.open = false; });

  // the figures in About count up once, the first time they come into view
  var marks = D.querySelector('.marks'), calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (marks && window.IntersectionObserver && !calm) {
    var nums = [];
    each('.marks dd', function (d) { var m = d.textContent.match(/^(\d+)(.*)$/); if (!m) return; nums.push({ el: d, n: +m[1], u: m[2] }); d.firstChild.nodeValue = '0'; });
    var eye = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; eye.disconnect();
      nums.forEach(function (x, k) {
        var t0 = null, MS = 1500, wait = k * 160;
        window.requestAnimationFrame(function step(now) {
          if (t0 === null) t0 = now + wait;
          var u = Math.max(0, Math.min(1, (now - t0) / MS)), e = 1 - Math.pow(1 - u, 3);
          x.el.firstChild.nodeValue = String(Math.round(x.n * e));
          if (u < 1) window.requestAnimationFrame(step);
        });
      });
    }, { threshold: 0.5 });
    eye.observe(marks);
  }

  var f = D.getElementById('contact-form'), note = f && f.querySelector('.note');
  if (!f) return;
  // after sending, people come back to the thank-you page next to this one, whatever the site's address is
  if (/^http/.test(location.protocol)) f.elements._next.value = new URL('thank-you.html', location.href.split('#')[0]).href;
  f.addEventListener('invalid', function () { f.classList.add('tried'); }, true);
  f.addEventListener('submit', function (e) {
    var name = f.elements.name; if (!name.value.trim()) { e.preventDefault(); name.value = ''; f.classList.add('tried'); name.focus(); note.textContent = 'Please add your name.'; return; }
    if (C.preview) { e.preventDefault(); note.textContent = 'This is a private preview, so nothing was sent.'; return; }
    note.textContent = 'Sending your request.';
  });
})();
