/* Light and dark. The page follows the system until the reader picks a side with the switch
   in the navigation. Runs in <head>, before the first paint, so the wrong theme never flashes.
   Emits  document "theme:change" {theme}. */
(function () {
  var root = document.documentElement;
  var system = window.matchMedia('(prefers-color-scheme: light)');
  var KEY = 'theme';
  var read = function () { try { return localStorage.getItem(KEY); } catch (error) { return null; } };
  var write = function (value) {
    try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch (error) { /* private mode */ }
  };
  var natural = function () { return system.matches ? 'light' : 'dark'; };

  var apply = function () {
    var stored = read();
    var theme = stored === 'light' || stored === 'dark' ? stored : natural();
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
    }
    meta.content = theme === 'light' ? '#f3f6fa' : '#0a0d14';
    document.dispatchEvent(new CustomEvent('theme:change', { detail: { theme: theme } }));
  };
  apply();

  system.addEventListener('change', apply);
  window.addEventListener('storage', function (event) { if (event.key === KEY || event.key === null) apply(); });
  window.addEventListener('pageshow', apply);

  // The browser may skip the soft change between pages. That is no error.
  ['pagereveal', 'pageswap'].forEach(function (name) {
    window.addEventListener(name, function (event) {
      var change = event.viewTransition;
      if (change) [change.ready, change.finished, change.updateCallbackDone].forEach(function (step) { if (step) step.catch(function () {}); });
    });
  });

  document.addEventListener('click', function (event) {
    if (!event.target.closest || !event.target.closest('.theme-switch')) return;
    var next = root.dataset.theme === 'light' ? 'dark' : 'light';
    // Choosing what the system already shows hands control back to the system.
    write(next === natural() ? null : next);
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
    // The new light spreads over the page from the little planet that was pressed.
    var box = event.target.closest('.theme-switch').getBoundingClientRect();
    var x = box.left + box.width / 2, y = box.top + box.height / 2;
    var far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.classList.add('dawning');
    var change = document.startViewTransition(apply);
    change.ready.then(function () {
      root.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 700, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () {});
    change.finished.finally(function () { root.classList.remove('dawning'); });
  });
})();
