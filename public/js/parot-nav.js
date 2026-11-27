(function () {
  const pageCache = new Map();
  const CACHE_TTL_MS = 30000;
  const SKIP_PREFIXES = ['/logout', '/demo/', '/room', '/auth/', '/google/', '/files/', '/qr'];

  // Tiny instant top progress bar
  const bar = document.createElement('div');
  bar.id = 'parot-progress-bar';
  bar.style.cssText =
    'position:fixed;top:0;left:0;height:3px;width:0;background:linear-gradient(90deg,#9333ea,#ec4899,#3b82f6);z-index:9999;transition:width 0.18s ease,opacity 0.2s ease;opacity:0;pointer-events:none;';
  document.addEventListener('DOMContentLoaded', () => {
    document.body.appendChild(bar);
  });

  function showBar() {
    bar.style.opacity = '1';
    bar.style.width = '65%';
  }

  function hideBar() {
    bar.style.width = '100%';
    setTimeout(() => {
      bar.style.opacity = '0';
      setTimeout(() => {
        bar.style.width = '0';
      }, 180);
    }, 80);
  }

  function shouldIntercept(urlStr, anchorEl) {
    if (!urlStr) return false;
    if (anchorEl) {
      if (anchorEl.target === '_blank' || anchorEl.hasAttribute('download')) return false;
    }
    let url;
    try {
      url = new URL(urlStr, location.origin);
    } catch (e) {
      return false;
    }
    if (url.origin !== location.origin) return false;
    const p = url.pathname.toLowerCase();
    if (SKIP_PREFIXES.some((prefix) => p.startsWith(prefix))) return false;
    if (/\.(pdf|png|jpg|jpeg|gif|webp|xlsx|docx?|mp3|wav|zip)$/i.test(p)) return false;
    return url;
  }

  async function fetchHtml(fullUrl) {
    const cached = pageCache.get(fullUrl);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.html;
    }
    const res = await fetch(fullUrl, {
      headers: { 'X-Parot-Nav': '1' },
      credentials: 'same-origin',
    });
    if (!res.ok || res.redirected) {
      if (res.redirected) {
        location.href = res.url;
        return null;
      }
      throw new Error('HTTP ' + res.status);
    }
    const html = await res.text();
    pageCache.set(fullUrl, { html, ts: Date.now() });
    return html;
  }

  function prefetch(urlStr) {
    const url = shouldIntercept(urlStr);
    if (!url) return;
    const full = url.href;
    if (pageCache.has(full)) return;
    fetchHtml(full).catch(() => {});
  }

  function updateSidebarActive(pathname) {
    const norm = pathname.toLowerCase();
    document.querySelectorAll('[data-nav-href]').forEach((li) => {
      const target = (li.getAttribute('data-nav-href') || '').toLowerCase();
      const isMatch = target === norm || (target === '/lec' && norm === '/sub');
      const barSpan = li.querySelector('[data-active-bar]');
      const link = li.querySelector('a');
      if (barSpan) barSpan.style.display = isMatch ? 'block' : 'none';
      if (link) {
        if (isMatch) {
          link.classList.add('text-gray-800', 'dark:text-gray-100');
        } else {
          link.classList.remove('text-gray-800', 'dark:text-gray-100');
        }
      }
    });
  }

  function runScripts(container) {
    const scripts = Array.from(container.querySelectorAll('script'));
    scripts.forEach((oldScript) => {
      const s = document.createElement('script');
      Array.from(oldScript.attributes).forEach((attr) => s.setAttribute(attr.name, attr.value));
      if (oldScript.src) {
        s.src = oldScript.src;
      } else {
        s.textContent = oldScript.textContent;
      }
      oldScript.parentNode.replaceChild(s, oldScript);
    });
  }

  async function navigateTo(urlStr, push = true) {
    const url = shouldIntercept(urlStr);
    if (!url) {
      location.href = urlStr;
      return;
    }

    const currentMain = document.querySelector('#parot-main');
    if (!currentMain) {
      location.href = url.href;
      return;
    }

    showBar();
    try {
      const html = await fetchHtml(url.href);
      if (!html) return;

      const doc = new DOMParser().parseFromString(html, 'text/html');
      const nextMain = doc.querySelector('#parot-main');
      if (!nextMain) {
        location.href = url.href;
        return;
      }

      document.title = doc.title || document.title;
      currentMain.className = nextMain.className;
      currentMain.innerHTML = nextMain.innerHTML;
      currentMain.scrollTop = 0;

      if (push) {
        history.pushState({ parotUrl: url.href }, '', url.href);
      }

      updateSidebarActive(url.pathname);
      runScripts(currentMain);

      // Re-scan Alpine components inside updated main if Alpine is present
      if (window.Alpine && typeof window.Alpine.discoverUninitializedComponents === 'function') {
        window.Alpine.discoverUninitializedComponents((el) => {
          window.Alpine.initializeComponent(el);
        });
      }
    } catch (err) {
      location.href = url.href;
    } finally {
      hideBar();
    }
  }

  // Intercept link clicks
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const anchor = e.target.closest('a[href]');
    if (!anchor) return;
    const url = shouldIntercept(anchor.getAttribute('href'), anchor);
    if (!url) return;
    e.preventDefault();
    navigateTo(url.href, true);
  });

  // Prefetch on hover/touch for 0ms clicks
  document.addEventListener(
    'mouseover',
    (e) => {
      const anchor = e.target.closest('a[href]');
      if (anchor) prefetch(anchor.getAttribute('href'));
    },
    { passive: true }
  );

  // Clear cache on form submits so fresh mutations always load
  document.addEventListener('submit', () => {
    pageCache.clear();
    showBar();
  });

  window.addEventListener('popstate', () => {
    if (document.querySelector('#parot-main')) {
      navigateTo(location.href, false);
    }
  });

  // Expose helper for buttons
  window.parotGo = function (url) {
    navigateTo(url, true);
  };

  // Gently pre-warm main sidebar routes after initial load
  window.addEventListener('load', () => {
    setTimeout(() => {
      const links = Array.from(document.querySelectorAll('aside a[href]')).slice(0, 6);
      links.forEach((a, idx) => {
        setTimeout(() => prefetch(a.getAttribute('href')), idx * 150);
      });
    }, 400);
  });
})();
