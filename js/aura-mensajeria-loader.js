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
  script.defer = true;
  script.dataset.auraMensajeriaCore = '';
  script.dataset.sitio = 'ladra';
  script.dataset.margenMovil = entrada?.dataset.margenMovil || '76';
  document.head.append(script);
})();
