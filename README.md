# 🚀 Sidelines - Chrome Extension

**Sidelines** is a minimalist Chrome extension (Manifest V3) that adds a collapsible sidebar on the right edge of your browser for quick access to your favorite websites via icons (favicons), along with a toolbar popup accessible from the extension icon.

![License](https://img.shields.io/badge/license-MIT-green)
![Version](https://img.shields.io/badge/version-1.2.0-blue)

## 📸 Preview

| Right-Edge Handle | Expanded Sidebar | Toolbar Popup |
| :---: | :---: | :---: |
| ![Sidelines Handle Button](assets/sidebar-handle.png) | ![Sidelines Expanded Sidebar](assets/sidebar-open.png) | ![Sidelines Toolbar Popup](assets/popup.png) |

## ✨ Features

- 🧩 **Glassmorphism Design**: Translucent dark UI with backdrop blur and an emerald accent.
- 🌍 **Automatic Multi-Language (`chrome.i18n`)**: Automatically adapts to your browser language (`en`, `es`, `pt`, `fr`, `de`, `it`).
- 🤏 **Subtle, Visible Handle**: A discreet side tab with a clear grip indicator on the right edge of any webpage.
- 🪟 **Toolbar Popup**: Open or hide the sidebar, save the current tab, or launch your shortcuts directly from the Chrome toolbar icon (works even on internal `chrome://` pages or the New Tab page).
- ⚡ **Automatic Injection**: On install or reload, the background service worker automatically injects the sidebar into your already-open web tabs.
- 🔄 **Real-Time Sync**: Add, reorder, or remove a shortcut in one tab and see it update instantly across all open tabs and the popup.
- 🖼️ **Native MV3 Favicons**: Fetches Chrome's `_favicon/` API via the background service worker with an inline SVG fallback so icons work reliably under strict CSP policies without relying on external services.
- 🖱️ **Safe Drag & Drop**: Reorder your shortcuts by dragging them without accidental interference from external page text or links.
- 🛡️ **Full Style Isolation**: Encapsulated inside a Shadow DOM (`all: initial` + `adoptedStyleSheets`) with zero global CSS injected onto host pages.

## 🛠️ Installation & Reloading

Since this is an unpacked development extension, you can load it manually:

1. Download or clone this repository.
2. Open Google Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top-right corner).
4. Click **Load unpacked** (or the **↻ Reload** icon if it is already loaded).
5. Select the root folder of the project (where `manifest.json` is located).

> **Note on Chrome internal pages:** For browser security reasons, floating sidebars (content scripts) cannot run on internal Chrome pages such as `chrome://extensions/`, `chrome://newtab` (New Tab), or the Chrome Web Store. On those tabs, click the **Sidelines** icon in the Chrome toolbar to open your saved shortcuts from the popup.

## ⌨️ Keyboard Shortcuts

- `Alt + S`: Quickly opens or closes the sidebar (automatically ignored while typing in text fields).

## 🚀 Tech Stack

- JavaScript (Vanilla, Manifest V3 Service Worker)
- CSS3 (`Shadow DOM`, `CSSStyleSheet` / `adoptedStyleSheets`, CSS Variables, Flexbox, Glassmorphism)
- Chrome APIs (`storage`, `scripting`, `favicon`, `tabs`, `i18n`)
- HTML Drag and Drop API

---
Built for cleaner browsing.
