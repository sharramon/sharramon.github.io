// Autoplay muted loops only while on screen (never for reduced-motion users),
// and highlight the nav item for the section you're reading.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var loops = document.querySelectorAll('video[data-loop]');
  if ('IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.25 });
    loops.forEach(function (v) { vio.observe(v); });
  } else if (!reduce) {
    loops.forEach(function (v) { v.play(); });
  }

  // While scrolling, mark the page so hover effects (achievement lift) don't fire on every card passed.
  var scrollTimer;
  window.addEventListener('scroll', function () {
    if (!scrollTimer) document.documentElement.classList.add('scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { document.documentElement.classList.remove('scrolling'); scrollTimer = null; }, 150);
  }, { passive: true });

  // Tabs: buttons that each show one panel, so pages don't become one long scroll.
  // opts.none: start with nothing open. opts.top: element to scroll back to.
  // opts.pager: add a "Next" link at the end of each panel.
  function setupTabs(buttons, panels, opts) {
    opts = opts || {};
    if (!buttons.length) return;
    document.body.classList.add('tabbed');
    var ids = buttons.map(function (a) { return a.getAttribute('href').slice(1); });
    var smooth = reduce ? 'auto' : 'smooth';
    function show(i, how) {
      buttons.forEach(function (a, j) {
        var on = j === i;
        a.classList.toggle('active', on);
        a.setAttribute('aria-selected', on ? 'true' : 'false');
        panels[j].classList.toggle('show', on);
        if (!on) {
          panels[j].querySelectorAll('video').forEach(function (v) { v.pause(); });
          // Reloading an embed stops it (YouTube keeps playing while hidden otherwise).
          panels[j].querySelectorAll('iframe').forEach(function (f) { if (f.dataset.played) { f.src = f.src; delete f.dataset.played; } });
        } else {
          panels[j].querySelectorAll('iframe').forEach(function (f) { f.dataset.played = '1'; });
        }
      });
      var hint = document.querySelector('.tabhint'); if (hint) hint.style.display = 'none';
      if (how === 'load') return;
      var target = (how && how.nodeType) ? how : null;
      if (history.replaceState) history.replaceState(null, '', '#' + (target ? target.id : ids[i]));
      if (target) { target.scrollIntoView({ behavior: smooth, block: 'start' }); return; }
      var anchor = opts.top || panels[i], top = anchor.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.8) anchor.scrollIntoView({ behavior: smooth, block: 'start' });
    }
    buttons.forEach(function (a, i) {
      a.setAttribute('role', 'tab');
      a.addEventListener('click', function (e) { e.preventDefault(); show(i, 'click'); });
    });
    // In-text links (references, figures) open the panel that holds their target.
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || buttons.indexOf(a) >= 0 || a.hasAttribute('data-next')) return;
      var t = document.getElementById(a.getAttribute('href').slice(1));
      if (!t) return;
      for (var k = 0; k < panels.length; k++) {
        if (panels[k].contains(t)) { e.preventDefault(); show(k, t); return; }
      }
    });
    if (opts.pager) {
      panels.forEach(function (p, i) {
        if (i === panels.length - 1) return;
        var nav = document.createElement('div'); nav.className = 'pager';
        var next = document.createElement('a');
        next.href = '#' + ids[i + 1]; next.setAttribute('data-next', '');
        next.textContent = 'Next: ' + buttons[i + 1].textContent + ' →';
        next.addEventListener('click', function (e) { e.preventDefault(); show(i + 1, 'click'); });
        nav.appendChild(next); p.appendChild(nav);
      });
    }
    var hash = location.hash.slice(1), start = opts.none ? -1 : 0, hashEl = hash && document.getElementById(hash);
    if (hashEl) panels.forEach(function (p, i) { if (p.contains(hashEl)) start = i; });
    if (start >= 0) show(start, (hashEl && ids.indexOf(hash) < 0) ? hashEl : 'load');
  }

  // Robotics steps and side-project cards: each button's href names its panel.
  document.querySelectorAll('[data-tabs]').forEach(function (box) {
    var btns = [].slice.call(box.querySelectorAll('a[href^="#"]'));
    var pans = btns.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    if (pans.some(function (p) { return !p; })) return;
    setupTabs(btns, pans, { none: box.getAttribute('data-tabs') === 'none' });
  });

  // Essays: split the article at each h2 the contents list points to.
  var toc = document.querySelector('nav.toc'), art = document.querySelector('article.prose');
  if (toc && art) {
    var tlinks = [].slice.call(toc.querySelectorAll('a[href^="#"]'));
    var heads = tlinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    if (heads.every(function (h) { return h && h.tagName === 'H2' && art.contains(h); })) {
      var sections = [], cur = document.createElement('section');
      cur.className = 'tabpanel'; sections.push(cur);
      [].slice.call(art.childNodes).forEach(function (n) {
        if (heads.indexOf(n) >= 0 && cur.querySelector('h2')) {
          cur = document.createElement('section'); cur.className = 'tabpanel'; sections.push(cur);
        }
        cur.appendChild(n);
      });
      sections.forEach(function (s) { art.appendChild(s); });
      var pans2 = heads.map(function (h) { return h.parentNode; });
      toc.classList.add('tabs');
      setupTabs(tlinks, pans2, { top: toc, pager: true });
    }
  }

  var items = [].slice.call(document.querySelectorAll('.nav a.item[href^="#"]'));
  var targets = items.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  if (!items.length) return;
  var ticking = false;
  function update() {
    ticking = false;
    var line = window.innerHeight * 0.35, current = -1;
    targets.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) current = i; });
    var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom) current = targets.length - 1;
    items.forEach(function (a, i) { a.classList.toggle('on', i === current); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
