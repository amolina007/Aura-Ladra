// El globo comparte la misma versión de Core que el entorno de Ladra.
(() => {
  'use strict';
  if (document.querySelector('script[data-aura-mensajeria-core], script[src*="/js/globo.js"]')) return;
  const entrada = document.currentScript;
  const host = location.hostname;
  const portalDev = host === 'dev.convergenciaaura.cl' || host === 'dev--convergencia-aura.netlify.app';
  const dev = portalDev || ['dev.ladra.convergenciaaura.cl', 'localhost', '127.0.0.1'].includes(host)
    || /^(?:dev|deploy-preview-\d+)--auraladra-convergencia-aura\.netlify\.app$/.test(host);
  const script = document.createElement('script');
  script.src = dev
    ? new URL('/core/js/globo.js', portalDev ? location.origin : 'https://dev.convergenciaaura.cl').href
    : 'https://core.convergenciaaura.cl/js/globo.js';
  // Core monta la ventana dentro de su propio Shadow DOM después de cargar la sesión.
  function ajustarVentana() {
    if (typeof CSSStyleSheet !== 'function' || !CSSStyleSheet.prototype.replaceSync) return;
    const ajustes = new CSSStyleSheet();
    ajustes.replaceSync(`
      .raiz {
        --margen-mensajes: var(--ladra-globo-abajo, var(--globo-abajo, 16px));
        bottom: var(--margen-mensajes);
      }
      .ventana .herramientas-aura { min-width: 0; flex-wrap: wrap; }
      .raiz .ventana {
        max-width: calc(var(--ladra-ancho-visible, 100vw) - 32px);
        max-height: calc(100dvh - var(--margen-mensajes) - 84px);
      }
    `);
    const aplicar = () => {
      const globo = document.querySelector('[data-globo-aura]');
      if (!globo?.shadowRoot) return false;
      const sombra = globo.shadowRoot;
      sombra.adoptedStyleSheets = [...sombra.adoptedStyleSheets, ajustes];

      const cinta = document.querySelector('.ladra-tabbar');
      const ajustarMargen = () => {
        const { clientWidth, clientHeight } = document.documentElement;
        globo.style.setProperty('--ladra-ancho-visible', `${clientWidth}px`);
        const borde = cinta?.getBoundingClientRect();
        if (borde?.height) {
          globo.style.setProperty('--ladra-globo-abajo', `${Math.ceil(clientHeight - borde.top) + 12}px`);
        } else {
          globo.style.removeProperty('--ladra-globo-abajo');
        }
      };
      ajustarMargen();
      window.addEventListener('resize', ajustarMargen);
      if (cinta && typeof ResizeObserver === 'function') new ResizeObserver(ajustarMargen).observe(cinta);
      return true;
    };
    if (aplicar()) return;
    const observar = new MutationObserver(() => {
      if (aplicar()) observar.disconnect();
    });
    observar.observe(document.body, { childList: true });
  }

  script.defer = true;
  script.dataset.auraMensajeriaCore = '';
  script.dataset.sitio = 'ladra';
  script.dataset.margenMovil = entrada?.dataset.margenMovil || '76';
  script.addEventListener('load', ajustarVentana, { once: true });
  document.head.append(script);
})();
