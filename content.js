/**
 * Sidelines - Content Script
 * Gestiona la UI encapsulada en Shadow DOM y la lógica de marcadores.
 */

(function () {
  if (window.hasSidelinesInjected && document.getElementById('sidelines-root')) {
    return;
  }
  window.hasSidelinesInjected = true;

  const CONFIG = {
    STORAGE_KEY: 'sidelines_links',
    MAX_LINKS: 30,
    DND_MIME: 'application/x-sidelines-index'
  };

  const FALLBACK_ICON =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="9"/>' +
        '<path d="M3.6 9h16.8M3.6 15h16.8"/>' +
        '<path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>' +
      '</svg>'
    );

  function isRuntimeValid() {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
  }

  function t(key, substitutions, fallback = '') {
    try {
      const msg = chrome?.i18n?.getMessage?.(key, substitutions);
      return msg || fallback;
    } catch {
      return fallback;
    }
  }

  function safeHostname(rawUrl) {
    try {
      return new URL(rawUrl).hostname;
    } catch {
      return '';
    }
  }

  function isValidHttpUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return /^https?:$/i.test(parsed.protocol);
    } catch {
      return false;
    }
  }

  function isEditableElement(el) {
    if (!el || typeof el !== 'object') {
      return false;
    }
    if (el.isContentEditable) {
      return true;
    }
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (typeof el.closest === 'function') {
      return Boolean(
        el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
      );
    }
    return false;
  }

  class Sidelines {
    constructor() {
      this.links = [];
      this.isOpen = false;
      this.draggedIndex = null;
      this.toastTimer = null;
      this.faviconCache = new Map();
      this.host = null;
      this.shadow = null;
      this.container = null;
      this.handle = null;
      this.sidebar = null;
      this.tooltip = null;
      this.toast = null;

      this.registerMessageListener();

      this.readyPromise = new Promise((resolve) => {
        const start = () => this.init().finally(resolve);
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', start, { once: true });
        } else {
          start();
        }
      });
    }

    registerMessageListener() {
      if (!isRuntimeValid() || !chrome.runtime.onMessage) {
        return;
      }

      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || !message.type) {
          return false;
        }

        if (message.type === 'SIDELINES_PING') {
          this.readyPromise.then(() => {
            sendResponse({ ok: true, isOpen: this.isOpen });
          });
          return true;
        }

        if (message.type === 'SIDELINES_TOGGLE') {
          this.readyPromise.then(() => {
            this.toggle(!this.isOpen);
            sendResponse({ ok: true, isOpen: this.isOpen });
          });
          return true;
        }

        return false;
      });
    }

    async init() {
      await this.loadLinks();
      await this.createUI();
      this.setupEventListeners();
    }

    async loadLinks() {
      if (!isRuntimeValid() || !chrome.storage?.local) {
        this.links = [];
        return;
      }

      return new Promise((resolve) => {
        try {
          chrome.storage.local.get([CONFIG.STORAGE_KEY], (result) => {
            if (chrome.runtime.lastError) {
              this.links = [];
            } else {
              const stored = result?.[CONFIG.STORAGE_KEY];
              this.links = Array.isArray(stored) ? stored : [];
            }
            resolve();
          });
        } catch {
          this.links = [];
          resolve();
        }
      });
    }

    async saveLinks() {
      if (!isRuntimeValid() || !chrome.storage?.local) {
        return;
      }

      return new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [CONFIG.STORAGE_KEY]: this.links }, () => {
            resolve();
          });
        } catch {
          resolve();
        }
      });
    }

    fetchFaviconFromBackground(rawUrl) {
      if (!isValidHttpUrl(rawUrl) || !isRuntimeValid() || !chrome.runtime.sendMessage) {
        return Promise.resolve(null);
      }

      if (this.faviconCache.has(rawUrl)) {
        return Promise.resolve(this.faviconCache.get(rawUrl));
      }

      return new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage(
            { type: 'SIDELINES_GET_FAVICON', pageUrl: rawUrl, size: 64 },
            (res) => {
              if (
                chrome.runtime.lastError ||
                !res?.ok ||
                typeof res.dataUrl !== 'string' ||
                !res.dataUrl.startsWith('data:')
              ) {
                resolve(null);
                return;
              }
              this.faviconCache.set(rawUrl, res.dataUrl);
              resolve(res.dataUrl);
            }
          );
        } catch {
          resolve(null);
        }
      });
    }

    fetchStylesFromBackground() {
      if (!isRuntimeValid() || !chrome.runtime.sendMessage) {
        return Promise.resolve(null);
      }

      return new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'SIDELINES_GET_STYLES' }, (res) => {
            if (chrome.runtime.lastError || !res?.ok || typeof res.cssText !== 'string') {
              resolve(null);
              return;
            }
            resolve(res.cssText);
          });
        } catch {
          resolve(null);
        }
      });
    }

    async loadStyles(shadow) {
      if (!isRuntimeValid()) {
        return;
      }

      if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in shadow) {
        try {
          const cssText = await this.fetchStylesFromBackground();
          if (cssText) {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(cssText);
            shadow.adoptedStyleSheets = [sheet];
            return;
          }
        } catch {
          // Fallback a <link> dentro del Shadow DOM si replaceSync falla
        }
      }

      const linkEl = document.createElement('link');
      linkEl.rel = 'stylesheet';
      linkEl.href = chrome.runtime.getURL('styles.css');
      shadow.appendChild(linkEl);
    }

    async createUI() {
      const mountTarget = document.documentElement || document.body;
      if (!mountTarget) {
        return;
      }

      const existing = document.getElementById('sidelines-root');
      if (existing) {
        existing.remove();
      }

      const host = document.createElement('div');
      host.id = 'sidelines-root';
      host.style.cssText =
        'all: initial; position: fixed; top: 0; right: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';
      mountTarget.appendChild(host);
      this.host = host;

      this.shadow = host.attachShadow({ mode: 'open' });
      await this.loadStyles(this.shadow);

      this.container = document.createElement('div');
      this.container.id = 'sidelines-container';

      this.handle = document.createElement('button');
      this.handle.type = 'button';
      this.handle.id = 'sidelines-handle';
      this.handle.title = t('handleTitle', undefined, 'Open Sidelines (Alt + S)');
      this.handle.setAttribute(
        'aria-label',
        t('handleAriaLabel', undefined, 'Open Sidelines sidebar')
      );

      this.sidebar = document.createElement('div');
      this.sidebar.id = 'sidelines-sidebar';

      this.container.appendChild(this.handle);
      this.container.appendChild(this.sidebar);
      this.shadow.appendChild(this.container);

      this.tooltip = document.createElement('div');
      this.tooltip.id = 'sidelines-tooltip';
      this.tooltip.setAttribute('role', 'tooltip');
      this.shadow.appendChild(this.tooltip);

      this.toast = document.createElement('div');
      this.toast.id = 'sidelines-toast';
      this.toast.setAttribute('role', 'status');
      this.shadow.appendChild(this.toast);

      this.renderLinks();

      this.handle.addEventListener('click', () => this.toggle(true));
      this.sidebar.addEventListener('scroll', () => this.hideTooltip());

      document.addEventListener('mousedown', (e) => {
        if (!this.isOpen || !this.host) {
          return;
        }
        const inHost =
          typeof e.composedPath === 'function'
            ? e.composedPath().includes(this.host)
            : this.host.contains(e.target);
        if (!inHost) {
          this.toggle(false);
        }
      });
    }

    toggle(open) {
      this.isOpen = Boolean(open);
      if (!this.container) {
        return;
      }
      if (this.isOpen) {
        this.container.classList.add('open');
      } else {
        this.container.classList.remove('open');
        this.hideTooltip();
      }
    }

    showTooltip(text, itemEl) {
      if (!this.tooltip || !itemEl || !text) {
        return;
      }
      const rect = itemEl.getBoundingClientRect();
      this.tooltip.textContent = text;
      this.tooltip.style.top = `${rect.top + rect.height / 2}px`;
      this.tooltip.classList.add('visible');
    }

    hideTooltip() {
      if (this.tooltip) {
        this.tooltip.classList.remove('visible');
      }
    }

    showToast(message, isWarn = false) {
      if (!this.toast) {
        return;
      }
      if (this.toastTimer) {
        clearTimeout(this.toastTimer);
      }
      this.toast.textContent = message;
      this.toast.classList.toggle('warn', Boolean(isWarn));
      this.toast.classList.add('visible');
      this.toastTimer = setTimeout(() => {
        if (this.toast) {
          this.toast.classList.remove('visible');
        }
      }, 2200);
    }

    renderLinks() {
      if (!this.sidebar) {
        return;
      }
      this.sidebar.innerHTML = '';
      this.hideTooltip();

      const addLabel = t('addCurrentPage', undefined, 'Add this page');
      const addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'sideline-item add-button';
      addButton.textContent = '+';
      addButton.setAttribute('aria-label', addLabel);
      addButton.addEventListener('click', () => this.addCurrentPage());
      addButton.addEventListener('mouseenter', () => this.showTooltip(addLabel, addButton));
      addButton.addEventListener('mouseleave', () => this.hideTooltip());
      addButton.addEventListener('focus', () => this.showTooltip(addLabel, addButton));
      addButton.addEventListener('blur', () => this.hideTooltip());
      this.sidebar.appendChild(addButton);

      this.links.forEach((link, index) => {
        if (!link || typeof link.url !== 'string') {
          return;
        }

        const label = link.title || safeHostname(link.url) || link.url;
        const item = document.createElement('div');
        item.className = 'sideline-item';
        item.setAttribute('role', 'button');
        item.setAttribute('tabindex', '0');
        item.setAttribute('aria-label', label);
        item.setAttribute('data-title', label);
        item.setAttribute('draggable', 'true');
        item.setAttribute('data-index', String(index));

        const img = document.createElement('img');
        img.alt = '';
        img.onerror = () => {
          img.onerror = null;
          img.src = FALLBACK_ICON;
        };
        if (this.faviconCache.has(link.url)) {
          img.src = this.faviconCache.get(link.url);
        } else {
          img.src = FALLBACK_ICON;
          if (isValidHttpUrl(link.url)) {
            this.fetchFaviconFromBackground(link.url).then((dataUrl) => {
              if (dataUrl) {
                img.src = dataUrl;
              }
            });
          }
        }

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = '×';
        deleteBtn.setAttribute(
          'aria-label',
          t('deleteItemAria', [label], `Remove ${label}`)
        );
        deleteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.hideTooltip();
          this.removeLink(index);
        });

        item.appendChild(img);
        item.appendChild(deleteBtn);

        item.addEventListener('mouseenter', () => this.showTooltip(label, item));
        item.addEventListener('mouseleave', () => this.hideTooltip());
        item.addEventListener('focus', () => this.showTooltip(label, item));
        item.addEventListener('blur', () => this.hideTooltip());

        item.addEventListener('dragstart', (e) => {
          this.draggedIndex = index;
          this.hideTooltip();
          item.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.setData(CONFIG.DND_MIME, String(index));
            e.dataTransfer.effectAllowed = 'move';
          }
        });

        item.addEventListener('dragend', () => {
          this.draggedIndex = null;
          item.classList.remove('dragging');
          this.sidebar
            .querySelectorAll('.sideline-item')
            .forEach((el) => el.classList.remove('drag-over'));
        });

        item.addEventListener('dragover', (e) => {
          if (this.draggedIndex === null) {
            return;
          }
          e.preventDefault();
          if (e.dataTransfer) {
            e.dataTransfer.dropEffect = 'move';
          }
          if (!item.classList.contains('add-button')) {
            item.classList.add('drag-over');
          }
        });

        item.addEventListener('dragleave', () => {
          item.classList.remove('drag-over');
        });

        item.addEventListener('drop', (e) => {
          item.classList.remove('drag-over');
          if (this.draggedIndex === null) {
            return;
          }
          e.preventDefault();

          const rawIndex = e.dataTransfer ? e.dataTransfer.getData(CONFIG.DND_MIME) : '';
          const fromIndex = rawIndex !== '' ? Number(rawIndex) : this.draggedIndex;
          this.draggedIndex = null;

          if (
            Number.isInteger(fromIndex) &&
            fromIndex >= 0 &&
            fromIndex < this.links.length &&
            fromIndex !== index
          ) {
            this.reorderLinks(fromIndex, index);
          }
        });

        const openLink = () => {
          try {
            const parsed = new URL(link.url);
            if (!/^https?:$/i.test(parsed.protocol)) {
              this.showToast(t('toastUnsupportedUrl', undefined, 'Unsupported URL'), true);
              return;
            }
            window.open(parsed.href, '_blank', 'noopener,noreferrer');
          } catch {
            this.showToast(t('toastInvalidUrl', undefined, 'Invalid URL'), true);
          }
        };

        item.addEventListener('click', openLink);
        item.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLink();
          }
        });

        this.sidebar.appendChild(item);
      });
    }

    async reorderLinks(fromIndex, toIndex) {
      if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= this.links.length ||
        toIndex >= this.links.length ||
        fromIndex === toIndex
      ) {
        return;
      }

      const movedItem = this.links.splice(fromIndex, 1)[0];
      this.links.splice(toIndex, 0, movedItem);
      await this.saveLinks();
      this.renderLinks();
    }

    async addCurrentPage() {
      const url = window.location.href;
      const title = document.title || safeHostname(url) || url;

      if (this.links.some((l) => l && l.url === url)) {
        this.showToast(t('toastDuplicate', undefined, 'This page is already saved'), true);
        return;
      }

      if (this.links.length >= CONFIG.MAX_LINKS) {
        this.showToast(
          t(
            'toastLimitReached',
            [String(CONFIG.MAX_LINKS)],
            `Limit of ${CONFIG.MAX_LINKS} shortcuts reached`
          ),
          true
        );
        return;
      }

      this.links.unshift({ url, title });
      await this.saveLinks();
      this.renderLinks();
      this.showToast(t('toastAdded', undefined, 'Added to Sidelines'));
    }

    async removeLink(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.links.length) {
        return;
      }
      this.links.splice(index, 1);
      await this.saveLinks();
      this.renderLinks();
    }

    setupEventListeners() {
      if (isRuntimeValid() && chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
          if (areaName === 'local' && changes[CONFIG.STORAGE_KEY]) {
            const nextVal = changes[CONFIG.STORAGE_KEY].newValue;
            this.links = Array.isArray(nextVal) ? nextVal : [];
            this.renderLinks();
          }
        });
      }

      window.addEventListener('keydown', (e) => {
        if (
          e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey &&
          typeof e.key === 'string' &&
          e.key.toLowerCase() === 's'
        ) {
          const activeTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
          if (isEditableElement(activeTarget) || isEditableElement(e.target)) {
            return;
          }
          e.preventDefault();
          this.toggle(!this.isOpen);
        }
      });
    }
  }

  new Sidelines();
})();
