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

  // Step cards as tabs: show one chapter at a time
  var tabs = document.querySelector('.steps[data-tabs]');
  if (tabs) {
    var steps = [].slice.call(tabs.querySelectorAll('a.step'));
    var panels = steps.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    document.body.classList.add('tabbed');
    var show = function (i, fromClick) {
      steps.forEach(function (a, j) {
        var on = j === i;
        a.classList.toggle('active', on);
        a.setAttribute('aria-selected', on ? 'true' : 'false');
        if (panels[j]) {
          panels[j].classList.toggle('show', on);
          if (!on) panels[j].querySelectorAll('video').forEach(function (v) { v.pause(); });
        }
      });
      if (fromClick && history.replaceState) history.replaceState(null, '', '#' + panels[i].id);
      if (fromClick && panels[i].getBoundingClientRect().top > window.innerHeight * 0.8) {
        panels[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
    };
    steps.forEach(function (a, i) {
      a.setAttribute('role', 'tab');
      a.addEventListener('click', function (e) { e.preventDefault(); show(i, true); });
    });
    var start = 0;
    panels.forEach(function (p, i) { if (p && location.hash === '#' + p.id) start = i; });
    show(start, false);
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
