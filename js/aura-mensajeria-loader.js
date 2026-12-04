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
      .ventana .herramientas-aura { min-width: 0; flex-wrap: wrap; }
      .raiz .ventana { max-height: calc(100dvh - var(--globo-abajo, 16px) - 84px); }
    `);
    const aplicar = () => {
      const ventana = document.querySelector('[data-globo-aura]')?.shadowRoot;
      if (!ventana) return false;
      ventana.adoptedStyleSheets = [...ventana.adoptedStyleSheets, ajustes];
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
