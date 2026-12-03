// Site script. The nav and background stay loaded: clicking a page link fetches that page
// and swaps only <main> and the footer. Page setup (video autoplay, tab panels, essay
// sections) runs again on each swapped-in page.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Autoplay muted loops only while on screen (never for reduced-motion users).
  var vio = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    });
  }, { threshold: 0.25 }) : null;

  // While scrolling, mark the page so hover effects (achievement lift) don't fire on every card passed.
  var scrollTimer;
  window.addEventListener('scroll', function () {
    if (!scrollTimer) document.documentElement.classList.add('scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { document.documentElement.classList.remove('scrolling'); scrollTimer = null; }, 150);
  }, { passive: true });

  // Phone nav is a sideways-scrolling strip. Keep its position across full page loads,
  // and make sure the current page's tab is visible.
  var strip = document.querySelector('.nav .wrap');
  function showCurrentTab() {
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    var on = strip.querySelector('a.item.on');
    if (!on) return;
    var sr = strip.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.left < sr.left || r.right > sr.right) strip.scrollLeft += r.left - sr.left - (sr.width - r.width) / 2;
  }
  if (strip) {
    try { var saved = sessionStorage.getItem('navX'); if (saved !== null) strip.scrollLeft = +saved; } catch (e) {}
    showCurrentTab();
    window.addEventListener('pagehide', function () { try { sessionStorage.setItem('navX', strip.scrollLeft); } catch (e) {} });
  }

  // Tabs: buttons that each show one panel, so pages don't become one long scroll.
  // opts.none: start with nothing open. opts.top: element to scroll back to.
  // opts.pager: add a "Next" link at the end of each panel.
  function setupTabs(root, buttons, panels, opts) {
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
      var hint = root.querySelector('.tabhint'); if (hint) hint.style.display = 'none';
      if (how === 'load') return;
      var target = (how && how.nodeType) ? how : null;
      if (history.replaceState) history.replaceState(history.state, '', '#' + (target ? target.id : ids[i]));
      if (target) { target.scrollIntoView({ behavior: smooth, block: 'start' }); return; }
      var anchor = opts.top || panels[i], top = anchor.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.8) anchor.scrollIntoView({ behavior: smooth, block: 'start' });
    }
    buttons.forEach(function (a, i) {
      a.setAttribute('role', 'tab');
      a.addEventListener('click', function (e) { e.preventDefault(); show(i, 'click'); });
    });
    // In-text links (references, figures) open the panel that holds their target.
    root.addEventListener('click', function (e) {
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

  // Everything that depends on the page's content. Runs on load and after each swap.
  function initPage(root) {
    // Paint each video's poster behind it too. Browsers (iPhone Safari especially) drop the
    // poster when playback starts, before the first frame is drawn; this fills that gap.
    root.querySelectorAll('video[poster]').forEach(function (v) {
      var fit = getComputedStyle(v).objectFit;
      v.style.backgroundImage = 'url("' + v.poster + '")';
      v.style.backgroundSize = fit === 'cover' ? 'cover' : fit === 'fill' ? '100% 100%' : 'contain';
      v.style.backgroundPosition = 'center';
      v.style.backgroundRepeat = 'no-repeat';
      // Clips in media boxes also get the poster laid on top, removed only once the
      // first frame is actually on screen. No browser can show black in between.
      if (!v.parentNode.classList.contains('media') || v.hasAttribute('controls')) return;
      var cover = document.createElement('img');
      cover.className = 'vcover'; cover.alt = ''; cover.setAttribute('aria-hidden', 'true');
      cover.src = v.poster;
      v.parentNode.insertBefore(cover, v.nextSibling);
      function reveal() { cover.classList.add('gone'); }
      function onPlaying() {
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function () { reveal(); });
        else setTimeout(reveal, 100);
      }
      // An autoplay clip may already be running before this script gets to it.
      if (!v.paused && v.readyState >= 2) reveal();
      else v.addEventListener('playing', onPlaying, { once: true });
    });

    // Text + video side by side: size the video so its top and bottom line up with the text.
    // The text column's width is searched so the square video fills the rest of the row
    // at exactly the text's height (no dead space between them).
    root.querySelectorAll('.chgrid.match').forEach(function (g) {
      var prose = g.querySelector('.prose'), box = g.querySelector('.videoblock');
      if (!prose || !box || !prose.firstElementChild || !window.ResizeObserver) return;
      var wide = window.matchMedia('(min-width:901px)'), lastW = -1;
      function textH() {
        return prose.lastElementChild.getBoundingClientRect().bottom - prose.firstElementChild.getBoundingClientRect().top;
      }
      function fit(force) {
        var W = g.clientWidth;
        if (W === lastW && force !== true) return;
        lastW = W;
        if (!wide.matches) { g.style.gridTemplateColumns = ''; box.style.width = ''; return; }
        var gap = parseFloat(getComputedStyle(g).columnGap) || 40, lo = W * 0.4, hi = W * 0.75, t;
        for (var i = 0; i < 14; i++) {
          t = (lo + hi) / 2;
          g.style.gridTemplateColumns = t + 'px ' + (W - gap - t) + 'px';
          if (textH() < W - gap - t) lo = t; else hi = t; // video space too big: widen the text
        }
        t = hi;
        g.style.gridTemplateColumns = t + 'px ' + (W - gap - t) + 'px';
        box.style.width = Math.round(Math.min(textH(), W - gap - t)) + 'px';
      }
      new ResizeObserver(fit).observe(g);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(true); });
      fit(true);
    });

    var loops = root.querySelectorAll('video[data-loop]');
    if (vio) loops.forEach(function (v) { vio.observe(v); });
    else if (!reduce) loops.forEach(function (v) { v.play(); });

    // Robotics steps and side-project cards: each button's href names its panel.
    root.querySelectorAll('[data-tabs]').forEach(function (box) {
      var btns = [].slice.call(box.querySelectorAll('a[href^="#"]'));
      var pans = btns.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
      if (pans.some(function (p) { return !p; })) return;
      setupTabs(root, btns, pans, { none: box.getAttribute('data-tabs') === 'none' });
    });

    // Essays: split the article at each h2 the contents list points to.
    var toc = root.querySelector('nav.toc'), art = root.querySelector('article.prose');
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
        setupTabs(root, tlinks, pans2, { top: toc, pager: true });
      }
    }
  }
  var main = document.querySelector('main');
  if (main) initPage(main);

  // ---- Page swaps ----
  if (!window.fetch || !window.DOMParser || !history.pushState || !main || !strip) return;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  var pages = {};
  function get(url) {
    if (!pages[url]) {
      pages[url] = fetch(url, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      });
      pages[url].catch(function () { delete pages[url]; });
    }
    return pages[url];
  }
  function pageLink(a) {
    return a && a.origin === location.origin && !a.target && !a.hasAttribute('download') &&
      /(\.html|\/)$/.test(a.pathname) && a.pathname.indexOf('/_') < 0;
  }
  function noHash(u) { return u.split('#')[0]; }
  function rememberScroll() { history.replaceState({ y: window.scrollY }, ''); }

  var curPath = location.pathname, seq = 0;
  function go(url, push, y) {
    var id = ++seq;
    if (push) rememberScroll();
    get(noHash(url)).then(function (html) {
      if (id !== seq) return;
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var newMain = doc.querySelector('main'), newNav = doc.querySelector('.nav .wrap');
      if (!newMain || !newNav) throw new Error('not a site page');
      function apply() {
        if (push) history.pushState({ y: 0 }, '', url);
        curPath = location.pathname;
        document.title = doc.title;
        document.documentElement.setAttribute('data-section', doc.documentElement.getAttribute('data-section') || '');
        // Same nav element; only its links and highlighted tab change.
        var olds = strip.querySelectorAll('a'), news = newNav.querySelectorAll('a');
        if (olds.length === news.length) {
          for (var i = 0; i < olds.length; i++) {
            olds[i].setAttribute('href', news[i].getAttribute('href'));
            olds[i].className = news[i].className;
          }
        } else strip.innerHTML = newNav.innerHTML;
        document.body.classList.remove('tabbed');
        if (vio) vio.disconnect();
        main.querySelectorAll('video').forEach(function (v) { v.pause(); });
        var m = document.adoptNode(newMain);
        main.parentNode.replaceChild(m, main); main = m;
        var foot = document.querySelector('body > footer'), newFoot = doc.querySelector('body > footer');
        if (foot && newFoot) foot.parentNode.replaceChild(document.adoptNode(newFoot), foot);
        initPage(main);
        var h = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
        // 'instant': the stylesheet sets smooth scrolling, which would animate from the old page's position.
        if (h && typeof y !== 'number') h.scrollIntoView({ behavior: 'instant', block: 'start' });
        else window.scrollTo({ top: y || 0, behavior: 'instant' });
        showCurrentTab();
      }
      if (document.startViewTransition && !reduce) document.startViewTransition(apply);
      else apply();
    }).catch(function () { if (id === seq) location.href = url; });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!pageLink(a)) return;
    if (a.pathname === location.pathname && a.hash) return; // a jump within this page
    e.preventDefault();
    if (noHash(a.href) === noHash(location.href)) { window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' }); return; }
    go(a.href, true);
  });

  window.addEventListener('popstate', function (e) {
    if (location.pathname === curPath) return; // only the #hash changed
    go(location.href, false, e.state && typeof e.state.y === 'number' ? e.state.y : 0);
  });

  // Start loading a page as soon as a finger or pointer lands on its link.
  // This only downloads it; the page opens on a normal tap, so cancelling still works.
  function warm(e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (pageLink(a) && a.pathname !== location.pathname) get(noHash(a.href)).catch(function () {});
  }
  document.addEventListener('touchstart', warm, { passive: true });
  document.addEventListener('mouseover', warm);
})();
