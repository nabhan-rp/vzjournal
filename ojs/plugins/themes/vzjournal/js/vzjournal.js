/**
 * VZ Journal Modern Theme Client Enhancements (`ojs.journal.vz.gay`)
 * - Theme persistence synced with `vz_journal_theme` / `vz_library_theme`
 * - 1-click DOI & BibTeX citation copy buttons
 */
(function () {
  var STORAGE_KEY = 'vz_journal_theme';

  function resolveInitialTheme() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('vz_library_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (_e) {
      return 'light';
    }
  }

  function applyTheme(mode) {
    var root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch (_e) {
      // Ignore storage errors in private browsing
    }
  }

  applyTheme(resolveInitialTheme());

  document.addEventListener('DOMContentLoaded', function () {
    var toggleBtn = document.getElementById('vzThemeToggleBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var isDark = document.documentElement.classList.contains('dark');
        applyTheme(isDark ? 'light' : 'dark');
      });
    }

    var copyButtons = document.querySelectorAll('[data-vz-copy]');
    copyButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = btn.getAttribute('data-vz-copy') || '';
        if (!text) return;
        var originalLabel = btn.textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            btn.textContent = 'Copied!';
            setTimeout(function () {
              btn.textContent = originalLabel;
            }, 1600);
          });
        }
      });
    });
  });
})();
