/**
 * Sidelines - Popup Script
 * Permite abrir/cerrar la barra, guardar la pestaña actual y acceder a marcadores
 * incluso en páginas internas de Chrome (chrome://, Nueva Pestaña, Web Store).
 */

(function () {
  const STORAGE_KEY = 'sidelines_links';
  const MAX_LINKS = 30;
  const WEBSTORE_REGEX = /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i;

  const FALLBACK_ICON =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="9"/>' +
        '<path d="M3.6 9h16.8M3.6 15h16.8"/>' +
        '<path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>' +
      '</svg>'
    );

  const toggleBtn = document.getElementById('btn-toggle-sidebar');
  const saveBtn = document.getElementById('btn-save-current');
  const statusBanner = document.getElementById('status-banner');
  const linksList = document.getElementById('links-list');
  const emptyState = document.getElementById('empty-state');
  const linksCount = document.getElementById('links-count');

  let currentLinks = [];
  let activeTab = null;

  function t(key, substitutions, fallback = '') {
    try {
      const msg = chrome?.i18n?.getMessage?.(key, substitutions);
      return msg || fallback;
    } catch {
      return fallback;
    }
  }

  function applyI18n() {
    const uiLang = chrome?.i18n?.getUILanguage?.();
    if (uiLang) {
      document.documentElement.lang = uiLang;
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const translated = t(key);
      if (translated) {
        el.textContent = translated;
      }
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      const translated = t(key);
      if (translated) {
        el.title = translated;
      }
    });

    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria-label');
      const translated = t(key);
      if (translated) {
        el.setAttribute('aria-label', translated);
      }
    });
  }

  function isInjectableUrl(url) {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      return false;
    }
    return !WEBSTORE_REGEX.test(url);
  }

  function safeHostname(rawUrl) {
    try {
      return new URL(rawUrl).hostname;
    } catch {
      return '';
    }
  }

  function getFaviconUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (!/^https?:$/i.test(parsed.protocol)) {
        return FALLBACK_ICON;
      }
      const faviconUrl = new URL(chrome.runtime.getURL('/_favicon/'));
      faviconUrl.searchParams.set('pageUrl', parsed.href);
      faviconUrl.searchParams.set('size', '32');
      return faviconUrl.toString();
    } catch {
      return FALLBACK_ICON;
    }
  }

  function showStatus(message, type = 'ok') {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner ${type}`;
  }

  function loadLinks() {
    return new Promise((resolve) => {
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        const stored = result?.[STORAGE_KEY];
        currentLinks = Array.isArray(stored) ? stored : [];
        resolve(currentLinks);
      });
    });
  }

  function saveLinks(links) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: links }, resolve);
    });
  }

  function renderLinks() {
    linksList.innerHTML = '';
    const validLinks = currentLinks.filter((l) => l && typeof l.url === 'string');
    linksCount.textContent =
      validLinks.length === 1
        ? t('countOne', undefined, '1 shortcut')
        : t('countMany', [String(validLinks.length)], `${validLinks.length} shortcuts`);

    if (validLinks.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');

    currentLinks.forEach((link, index) => {
      if (!link || typeof link.url !== 'string') {
        return;
      }

      const host = safeHostname(link.url);
      const title = link.title || host || link.url;

      const li = document.createElement('li');
      li.className = 'link-row';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'link-open';
      openBtn.title = link.url;
      openBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: link.url });
      });

      const img = document.createElement('img');
      img.className = 'link-favicon';
      img.alt = '';
      img.src = getFaviconUrl(link.url);
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ICON;
      };

      const meta = document.createElement('span');
      meta.className = 'link-meta';

      const titleEl = document.createElement('span');
      titleEl.className = 'link-title';
      titleEl.textContent = title;

      const hostEl = document.createElement('span');
      hostEl.className = 'link-host';
      hostEl.textContent = host || link.url;

      meta.appendChild(titleEl);
      meta.appendChild(hostEl);
      openBtn.appendChild(img);
      openBtn.appendChild(meta);

      const deleteLabel = t('deleteItemAria', [title], `Remove ${title}`);
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'link-delete';
      delBtn.textContent = '×';
      delBtn.title = deleteLabel;
      delBtn.setAttribute('aria-label', deleteLabel);
      delBtn.addEventListener('click', async () => {
        currentLinks.splice(index, 1);
        await saveLinks(currentLinks);
        renderLinks();
      });

      li.appendChild(openBtn);
      li.appendChild(delBtn);
      linksList.appendChild(li);
    });
  }

  async function init() {
    applyI18n();

    const [tabs] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      loadLinks()
    ]);

    activeTab = tabs?.[0] || null;
    renderLinks();

    if (!activeTab || !isInjectableUrl(activeTab.url)) {
      toggleBtn.disabled = true;
      saveBtn.disabled = true;
      showStatus(
        t(
          'noticeRestricted',
          undefined,
          'Chrome does not allow floating sidebars on this internal page, but you can open your shortcuts from here.'
        ),
        'warn'
      );
    }

    toggleBtn.addEventListener('click', () => {
      if (!activeTab?.id) {
        return;
      }
      chrome.runtime.sendMessage(
        { type: 'SIDELINES_ENSURE_AND_TOGGLE', tabId: activeTab.id },
        (res) => {
          if (chrome.runtime.lastError || !res?.ok) {
            showStatus(
              res?.error ||
                t('statusToggleError', undefined, 'Could not activate the sidebar on this tab.'),
              'warn'
            );
            return;
          }
          window.close();
        }
      );
    });

    saveBtn.addEventListener('click', async () => {
      if (!activeTab || !isInjectableUrl(activeTab.url)) {
        return;
      }

      if (currentLinks.some((l) => l && l.url === activeTab.url)) {
        showStatus(t('statusDuplicate', undefined, 'This page is already saved.'), 'warn');
        return;
      }

      if (currentLinks.length >= MAX_LINKS) {
        showStatus(
          t(
            'statusLimitReached',
            [String(MAX_LINKS)],
            `Limit of ${MAX_LINKS} shortcuts reached.`
          ),
          'warn'
        );
        return;
      }

      const title = activeTab.title || safeHostname(activeTab.url) || activeTab.url;
      currentLinks.unshift({ url: activeTab.url, title });
      await saveLinks(currentLinks);
      renderLinks();
      showStatus(t('statusSaved', undefined, 'Page saved to Sidelines.'), 'ok');
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        const nextVal = changes[STORAGE_KEY].newValue;
        currentLinks = Array.isArray(nextVal) ? nextVal : [];
        renderLinks();
      }
    });
  }

  init();
})();
