# 🚀 Sidelines - Chrome Extension

**Sidelines** es una extensión de Chrome (Manifest V3) minimalista que añade una barra lateral retráctil en el borde derecho para acceder rápidamente a tus sitios favoritos mediante iconos (favicons), además de un popup desde el icono de la barra de herramientas.

![License](https://img.shields.io/badge/license-MIT-green)
![Version](https://img.shields.io/badge/version-1.2.0-blue)

## ✨ Características

- 🧩 **Diseño Glassmorphism**: Interfaz oscura translúcida con desenfoque y acento esmeralda.
- 🌍 **Multi-idioma Automático (`chrome.i18n`)**: Se adapta automáticamente al idioma de tu navegador (`en`, `es`, `pt`, `fr`, `de`, `it`).
- 🤏 **Solapa Discreta y Visible**: Pestaña lateral con indicador visual en el borde derecho de cualquier web.
- 🪟 **Popup en la Barra de Chrome**: Abre o cierra la barra lateral, guarda la pestaña actual o abre tus accesos directamente desde el icono de la extensión (útil incluso en páginas internas `chrome://` o Nueva Pestaña).
- ⚡ **Inyección Automática**: Al instalar o recargar la extensión, el service worker inyecta la barra automáticamente en las pestañas web que ya tengas abiertas.
- 🔄 **Sincronización en Tiempo Real**: Añade, reordena o elimina un marcador en una pestaña y se reflejará instantáneamente en todas las demás y en el popup.
- 🖼️ **Favicons Nativos MV3**: Usa la API `_favicon/` de Chrome con icono SVG de respaldo para resistir políticas CSP estrictas y funcionar sin depender de servicios externos.
- 🖱️ **Drag & Drop Seguro**: Reorganiza tus iconos arrastrándolos sin riesgo de interferencias con texto o enlaces externos.
- 🛡️ **Aislamiento Total**: Encapsulado dentro de un Shadow DOM (`all: initial` + `adoptedStyleSheets`) sin inyección global de CSS sobre las páginas visitadas.

## 🛠️ Instalación y recarga

Como es una extensión en desarrollo, puedes cargarla manualmente:

1. Descarga o clona este repositorio.
2. Abre Google Chrome y ve a `chrome://extensions/`.
3. Activa el **Modo de desarrollador** (esquina superior derecha).
4. Haz clic en **Cargar descomprimida** (o en el icono **↻ Actualizar** si ya estaba cargada).
5. Selecciona la carpeta raíz del proyecto (donde está `manifest.json`).

> **Nota sobre páginas internas de Chrome:** Por seguridad del navegador, las barras flotantes (content scripts) no pueden ejecutarse dentro de páginas internas como `chrome://extensions/`, `chrome://newtab` (Nueva Pestaña) o la Chrome Web Store. En esas pestañas puedes hacer clic en el icono de **Sidelines** en la barra de herramientas de Chrome para abrir tus sitios guardados desde el popup.

## ⌨️ Atajos de Teclado

- `Alt + S`: Abre o cierra la barra lateral rápidamente (se ignora automáticamente mientras escribes en campos de texto).

## 🚀 Tecnologías utilizadas

- JavaScript (Vanilla, Manifest V3 Service Worker)
- CSS3 (`Shadow DOM`, `CSSStyleSheet` / `adoptedStyleSheets`, Variables, Flexbox, Glassmorphism)
- Chrome APIs (`storage`, `scripting`, `favicon`, `tabs`)
- HTML Drag and Drop API

---
Creado para una navegación más limpia.
