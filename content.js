/**
 * Sidelines - Content Script
 * Gestiona la UI y la lógica de marcadores.
 */

(function () {
  console.log('Sidelines: Intentando inyectar...');

  // Evitar inyecciones múltiples
  if (window.hasSidelinesInjected) {
    console.log('Sidelines: Ya inyectado.');
    return;
  }
  window.hasSidelinesInjected = true;

  const CONFIG = {
    STORAGE_KEY: 'sidelines_links',
    MAX_LINKS: 15
  };

  class Sidelines {
    constructor() {
      this.links = [];
      this.isOpen = false;
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => this.init());
      } else {
        this.init();
      }
    }

    async init() {
      console.log('Sidelines: Inicializando...');
      await this.loadLinks();
      this.createUI();
      this.setupEventListeners();
      console.log('Sidelines: UI Creada y lista.');
    }

    async loadLinks() {
      return new Promise((resolve) => {
        chrome.storage.local.get([CONFIG.STORAGE_KEY], (result) => {
          this.links = result[CONFIG.STORAGE_KEY] || [];
          resolve();
        });
      });
    }

    async saveLinks() {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [CONFIG.STORAGE_KEY]: this.links }, () => {
          resolve();
        });
      });
    }

    createUI() {
      // Asegurar que hay body (por si acaso)
      if (!document.body) {
        console.error('Sidelines: No se encontró document.body');
        return;
      }

      // Crear host para Shadow DOM
      const host = document.createElement('div');
      host.id = 'sidelines-root';
      document.body.appendChild(host);

      // Usamos mode: 'open' para que el usuario pueda inspeccionarlo si necesita
      this.shadow = host.attachShadow({ mode: 'open' });

      // Inyectar estilos
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('styles.css');
      this.shadow.appendChild(link);

      // Contenedor principal
      this.container = document.createElement('div');
      this.container.id = 'sidelines-container';

      // El "asomado" (handle)
      const handle = document.createElement('div');
      handle.id = 'sidelines-handle';
      handle.title = 'Abrir Sidelines';

      // La barra lateral
      this.sidebar = document.createElement('div');
      this.sidebar.id = 'sidelines-sidebar';

      this.container.appendChild(handle);
      this.container.appendChild(this.sidebar);
      this.shadow.appendChild(this.container);

      this.renderLinks();

      // Abrir/Cerrar
      handle.addEventListener('click', () => this.toggle(true));

      // Cerrar si se hace clic fuera (en la página principal)
      document.addEventListener('mousedown', (e) => {
        if (this.isOpen && !host.contains(e.target)) {
          this.toggle(false);
        }
      });
    }

    toggle(open) {
      this.isOpen = open;
      if (open) {
        this.container.classList.add('open');
      } else {
        this.container.classList.remove('open');
      }
    }

    renderLinks() {
      this.sidebar.innerHTML = '';

      // Botón Añadir Actual
      const addButton = document.createElement('div');
      addButton.className = 'sideline-item add-button';
      addButton.innerText = '+';
      addButton.title = 'Añadir esta página';
      addButton.addEventListener('click', () => this.addCurrentPage());
      this.sidebar.appendChild(addButton);

      // Renderizar links guardados
      this.links.forEach((link, index) => {
        const item = document.createElement('div');
        item.className = 'sideline-item';
        item.setAttribute('data-title', link.title);
        item.setAttribute('draggable', 'true');
        item.setAttribute('data-index', index);

        const img = document.createElement('img');
        img.src = `https://www.google.com/s2/favicons?domain=${new URL(link.url).hostname}&sz=64`;
        img.onerror = () => { img.src = 'https://www.google.com/s2/favicons?domain=example.com'; };

        const deleteBtn = document.createElement('div');
        deleteBtn.className = 'delete-btn';
        deleteBtn.innerText = '×';
        deleteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.removeLink(index);
        });

        item.appendChild(img);
        item.appendChild(deleteBtn);

        // Eventos de Drag & Drop
        item.addEventListener('dragstart', (e) => {
          item.classList.add('dragging');
          e.dataTransfer.setData('text/plain', index);
          e.dataTransfer.effectAllowed = 'move';
        });

        item.addEventListener('dragend', () => {
          item.classList.remove('dragging');
          this.sidebar.querySelectorAll('.sideline-item').forEach(el => el.classList.remove('drag-over'));
        });

        item.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (!item.classList.contains('add-button')) {
            item.classList.add('drag-over');
          }
        });

        item.addEventListener('dragleave', () => {
          item.classList.remove('drag-over');
        });

        item.addEventListener('drop', (e) => {
          e.preventDefault();
          const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
          const toIndex = index;

          if (fromIndex !== toIndex) {
            this.reorderLinks(fromIndex, toIndex);
          }
        });

        item.addEventListener('click', () => {
          window.open(link.url, '_blank');
        });

        this.sidebar.appendChild(item);
      });
    }

    async reorderLinks(fromIndex, toIndex) {
      const movedItem = this.links.splice(fromIndex, 1)[0];
      this.links.splice(toIndex, 0, movedItem);
      await this.saveLinks();
      this.renderLinks();
    }

    async addCurrentPage() {
      const url = window.location.href;
      const title = document.title;

      // Evitar duplicados
      if (this.links.some(l => l.url === url)) return;

      this.links.unshift({ url, title });
      if (this.links.length > CONFIG.MAX_LINKS) {
        this.links.pop();
      }

      await this.saveLinks();
      this.renderLinks();
    }

    async removeLink(index) {
      this.links.splice(index, 1);
      await this.saveLinks();
      this.renderLinks();
    }

    setupEventListeners() {
      // Sincronización entre todas las pestañas abiertas
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes[CONFIG.STORAGE_KEY]) {
          console.log('Sidelines: Detectado cambio en otra pestaña, sincronizando...');
          this.links = changes[CONFIG.STORAGE_KEY].newValue || [];
          this.renderLinks();
        }
      });

      // Atajo de teclado opcional (Alt + S)
      window.addEventListener('keydown', (e) => {
        if (e.altKey && e.key.toLowerCase() === 's') {
          this.toggle(!this.isOpen);
        }
      });
    }
  }

  // Lanzar
  new Sidelines();
})();
