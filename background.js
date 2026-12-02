/**
 * Sidelines - Background Service Worker (Manifest V3)
 * Inyecta el content script en pestañas abiertas, sirve styles.css desde el mismo origen
 * y coordina el toggle desde el popup.
 */

const WEBSTORE_REGEX = /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i;
const MAX_FAVICON_CACHE = 200;
const faviconCache = new Map();
let cachedStylesCss = null;

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function getFaviconDataUrl(pageUrl, size = 64) {
  try {
    const parsed = new URL(pageUrl);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return null;
    }

    const safeSize = Number.isInteger(size) && size > 0 && size <= 128 ? size : 64;
    const cacheKey = `${safeSize}:${parsed.href}`;
    if (faviconCache.has(cacheKey)) {
      return faviconCache.get(cacheKey);
    }

    const faviconUrl = new URL(chrome.runtime.getURL('/_favicon/'));
    faviconUrl.searchParams.set('pageUrl', parsed.href);
    faviconUrl.searchParams.set('size', String(safeSize));

    const response = await fetch(faviconUrl.toString());
    if (!response.ok) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    if (!buffer || buffer.byteLength === 0) {
      return null;
    }

    const mime =
      (response.headers?.get('content-type') || 'image/png').split(';')[0].trim() || 'image/png';
    const dataUrl = `data:${mime};base64,${arrayBufferToBase64(buffer)}`;

    if (faviconCache.size >= MAX_FAVICON_CACHE) {
      faviconCache.delete(faviconCache.keys().next().value);
    }
    faviconCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function t(key, substitutions, fallback = '') {
  try {
    const msg = chrome?.i18n?.getMessage?.(key, substitutions);
    return msg || fallback;
  } catch {
    return fallback;
  }
}

function isInjectableUrl(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    return false;
  }
  return !WEBSTORE_REGEX.test(url);
}

async function getStylesCss() {
  if (cachedStylesCss !== null) {
    return cachedStylesCss;
  }
  const cssUrl = chrome.runtime.getURL('styles.css');
  const response = await fetch(cssUrl);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  cachedStylesCss = await response.text();
  return cachedStylesCss;
}

async function injectContentScript(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
    return true;
  } catch {
    return false;
  }
}

async function ensureAndToggle(tabId) {
  if (!Number.isInteger(tabId)) {
    return { ok: false, error: t('errInvalidTab', undefined, 'Invalid tab.') };
  }

  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'SIDELINES_TOGGLE' });
    return { ok: true, isOpen: Boolean(res?.isOpen) };
  } catch {
    // El content script aún no estaba activo en esta pestaña (p. ej. abierta antes de instalar).
  }

  try {
    const tab = await chrome.tabs.get(tabId);
    if (!isInjectableUrl(tab?.url)) {
      return {
        ok: false,
        error: t('errRestrictedPage', undefined, 'Chrome restricts floating sidebars on this page.')
      };
    }

    const injected = await injectContentScript(tabId);
    if (!injected) {
      return {
        ok: false,
        error: t('errInjectFailed', undefined, 'Could not inject Sidelines into this tab.')
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 80));
    const res = await chrome.tabs.sendMessage(tabId, { type: 'SIDELINES_TOGGLE' });
    return { ok: true, isOpen: Boolean(res?.isOpen) };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || t('errToggleFailed', undefined, 'Could not toggle the sidebar.')
    };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const tabs = await chrome.tabs.query({});
    const targets = tabs.filter((tab) => Number.isInteger(tab.id) && isInjectableUrl(tab.url));
    await Promise.allSettled(targets.map((tab) => injectContentScript(tab.id)));
  } catch {
    // Ignorar errores globales durante la inicialización
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'SIDELINES_GET_STYLES') {
    getStylesCss()
      .then((cssText) => sendResponse({ ok: true, cssText }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to load styles' }));
    return true;
  }

  if (message?.type === 'SIDELINES_GET_FAVICON') {
    getFaviconDataUrl(message.pageUrl, message.size)
      .then((dataUrl) => sendResponse({ ok: Boolean(dataUrl), dataUrl }))
      .catch(() => sendResponse({ ok: false, dataUrl: null }));
    return true;
  }

  if (message?.type === 'SIDELINES_ENSURE_AND_TOGGLE') {
    ensureAndToggle(message.tabId).then(sendResponse);
    return true;
  }

  return false;
});
