/* Homepage only: hero tilt, the departures board, the founder quote and the
   agent map. Everything here enhances markup that already reads without it. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canObserve = 'IntersectionObserver' in window;

  // ---- Scroll-linked: the product shot levels out, the quote lights up ----
  var shot = document.querySelector('.hero-shot .window');
  var quote = document.querySelector('.founder-quote');
  var words = [];
  if (quote && !reduce) {
    var wrap = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType !== 3) { wrap(child); return; }
        var frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part.trim()) { if (part) frag.appendChild(document.createTextNode(' ')); return; }
          var span = document.createElement('span');
          span.className = 'w'; span.textContent = part;
          words.push(span); frag.appendChild(span);
        });
        node.replaceChild(frag, child);
      });
    };
    wrap(quote);
  }
  var queued = false;
  function onScroll() {
    queued = false;
    if (shot && !reduce) shot.style.setProperty('--tilt', (9 * Math.max(0, 1 - window.scrollY / 460)).toFixed(2) + 'deg');
    if (words.length) {
      var box = quote.getBoundingClientRect(), vh = window.innerHeight;
      var progress = (vh * 0.86 - box.top) / (vh * 0.34 + box.height);
      words.forEach(function (w, i) { w.style.setProperty('--lit', progress > (i + 1) / (words.length + 1) ? 1 : 0.3); });
    }
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  onScroll();

  // ---- Current section in the nav ----
  var links = {};
  document.querySelectorAll('.nav-links a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
  if (canObserve) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { links[e.target.id].classList.toggle('is-current', e.isIntersecting); });
    }, { rootMargin: '-45% 0px -54% 0px' });
    Object.keys(links).forEach(function (id) { var el = document.getElementById(id); if (el) spy.observe(el); });
  }

  // ---- Departures board ----
  // The table in the page is the no-script version. Here each cell becomes a
  // row of split-flap tiles, and the week keeps moving: a post boards, departs,
  // and once three have left the list rolls up by one.
  (function board() {
    var el = document.querySelector('.board');
    if (!el) return;
    var WIDTH = [9, 9, 22, 8], GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var KIND = ['time', 'place', 'post', 'status'];
    var rows = Array.prototype.slice.call(el.querySelectorAll('tbody tr'));
    var posts = rows.map(function (tr) { return Array.prototype.map.call(tr.cells, function (td) { return td.textContent.trim(); }).slice(0, 3); });
    posts = posts.concat(JSON.parse(el.getAttribute('data-more')));
    var first = 0, gone = 2;

    function pad(text, n) { return (text.toUpperCase() + ' '.repeat(n)).slice(0, n); }
    var flaps = rows.map(function (tr) {
      return Array.prototype.map.call(tr.cells, function (td, c) {
        var box = document.createElement('span'); box.className = 'flap flap--' + KIND[c];
        var text = pad(td.textContent.trim(), WIDTH[c]);
        for (var i = 0; i < WIDTH[c]; i++) { var t = document.createElement('i'); t.textContent = text[i]; box.appendChild(t); }
        td.replaceChildren(box);
        return box.children;
      });
    });
    var table = el.querySelector('table');
    table.setAttribute('aria-hidden', 'true');

    function flip(tile, to, wait) {
      if (tile.dataset.to === to || (!tile.dataset.to && tile.textContent === to)) return;
      tile.dataset.to = to;
      if (reduce) { tile.textContent = to; return; }
      var left = 3 + Math.floor(Math.random() * 4);
      setTimeout(function spin() {
        if (tile.dataset.to !== to) return;
        tile.textContent = left ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : to;
        tile.classList.remove('turn'); void tile.offsetWidth; tile.classList.add('turn');
        if (left--) setTimeout(spin, 62);
      }, wait);
    }
    function paint() {
      rows.forEach(function (tr, r) {
        var post = posts[(first + r) % posts.length];
        var state = r < gone ? 'Departed' : r === gone ? 'Boarding' : 'On time';
        tr.dataset.state = state;
        post.concat(state).forEach(function (text, c) {
          var chars = pad(text, WIDTH[c]);
          for (var i = 0; i < WIDTH[c]; i++) flip(flaps[r][c][i], chars[i], r * 70 + i * 16);
        });
      });
    }
    paint();

    var clock = el.querySelector('.board__clock');
    function tick() { clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
    tick(); setInterval(tick, 15000);

    if (reduce || !canObserve) return;
    var timer = 0;
    function step() { if (gone < 3) gone++; else { first++; gone = 2; } paint(); }
    new IntersectionObserver(function (entries) {
      clearInterval(timer);
      if (entries[0].isIntersecting) timer = setInterval(step, 4200);
    }, { threshold: 0.3 }).observe(el);
  })();

  // ---- Agent map: flight paths drawn from each card to the hub ----
  (function map() {
    var svg = document.querySelector('.ss-lines'), hub = document.querySelector('.ss-hub__core');
    if (!svg || !hub) return;
    var NS = 'http://www.w3.org/2000/svg';
    function draw() {
      var base = svg.getBoundingClientRect(), h = hub.getBoundingClientRect();
      if (!base.width) return;
      svg.setAttribute('viewBox', '0 0 ' + base.width + ' ' + base.height);
      svg.replaceChildren();
      var cy = h.top + h.height / 2 - base.top;
      document.querySelectorAll('.ss-col .ss-node').forEach(function (node, i) {
        var left = !!node.closest('.ss-col--left'), n = node.getBoundingClientRect();
        var y = n.top + n.height / 2 - base.top;
        var ax = left ? n.right - base.left : h.right - base.left + 6, ay = left ? y : cy;
        var bx = left ? h.left - base.left - 6 : n.left - base.left, by = left ? cy : y;
        var mid = (ax + bx) / 2;
        var d = 'M' + ax + ',' + ay + ' C' + mid + ',' + ay + ' ' + mid + ',' + by + ' ' + bx + ',' + by;
        var path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); svg.appendChild(path);
        if (reduce) return;
        var dot = document.createElementNS(NS, 'circle'); dot.setAttribute('class', 'ss-pulse'); dot.setAttribute('r', 4);
        var move = document.createElementNS(NS, 'animateMotion');
        move.setAttribute('dur', 2.6 + (i % 4) * 0.45 + 's'); move.setAttribute('begin', -(i * 0.7) + 's');
        move.setAttribute('repeatCount', 'indefinite'); move.setAttribute('path', d);
        dot.appendChild(move); svg.appendChild(dot);
      });
    }
    if ('ResizeObserver' in window) new ResizeObserver(draw).observe(svg.parentNode); else draw();
  })();
})();
