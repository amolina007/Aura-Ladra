let aviso;
let activo;
let solicitud = 0;
let espera;

function ocultar() {
  clearTimeout(espera);
  solicitud++;
  if (activo) {
    const otras = (activo.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== aviso.id);
    if (otras.length) activo.setAttribute('aria-describedby', otras.join(' '));
    else activo.removeAttribute('aria-describedby');
  }
  activo = null;
  if (aviso) aviso.hidden = true;
}

function esperarSalida() {
  clearTimeout(espera);
  espera = setTimeout(ocultar, 150);
}

function colocar() {
  const boton = activo.getBoundingClientRect();
  const caja = aviso.getBoundingClientRect();
  aviso.style.left = Math.max(8, Math.min(boton.left, innerWidth - caja.width - 8)) + 'px';
  aviso.style.top = (boton.bottom + caja.height + 10 < innerHeight
    ? boton.bottom + 5 : Math.max(8, boton.top - caja.height - 5)) + 'px';
}

function prepararAviso() {
  if (aviso) return;
  aviso = document.createElement('div');
  aviso.id = 'aura-participantes-aviso';
  aviso.hidden = true;
  aviso.setAttribute('role', 'tooltip');
  Object.assign(aviso.style, {
    position: 'fixed', zIndex: '1000', boxSizing: 'border-box',
    maxWidth: 'min(18rem, calc(100vw - 16px))', minWidth: '11rem',
    maxHeight: 'min(17rem, 60vh)', overflow: 'auto',
    padding: '.6rem .8rem', borderRadius: '.6rem', background: '#252331', color: '#fff',
    outline: '1px solid #ffffff28', boxShadow: '0 7px 24px #0004',
    font: '.85rem/1.45 system-ui, sans-serif', overflowWrap: 'anywhere',
  });
  aviso.addEventListener('pointerenter', () => clearTimeout(espera));
  aviso.addEventListener('pointerleave', esperarSalida);
  document.addEventListener('keydown', evento => { if (evento.key === 'Escape') ocultar(); });
  window.addEventListener('resize', ocultar);
  window.addEventListener('hashchange', ocultar);
  window.addEventListener('scroll', evento => {
    if (!activo || evento.target === aviso) return;
    if (!activo.isConnected) return ocultar();
    const { top, bottom } = activo.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) return ocultar();
    colocar();
  }, true);
}

export function conectarParticipantes(boton, titulo, consultar) {
  let conectado = false;
  const abrir = async () => {
    clearTimeout(espera);
    if (activo === boton) return;
    ocultar();
    prepararAviso();
    const version = solicitud;
    activo = boton;
    const anfitrion = boton.closest('dialog[open]') || document.body;
    if (aviso.parentNode !== anfitrion) anfitrion.append(aviso);
    aviso.hidden = false;
    aviso.replaceChildren();
    const cabecera = document.createElement('strong');
    cabecera.textContent = titulo;
    const estado = document.createElement('div');
    estado.setAttribute('aria-live', 'polite');
    estado.textContent = 'Cargando cuentas…';
    aviso.append(cabecera, estado);
    boton.setAttribute('aria-describedby', [boton.getAttribute('aria-describedby'), aviso.id].filter(Boolean).join(' '));
    colocar();
    try {
      const { cuentas, total, mensaje } = await consultar();
      if (version !== solicitud) return;
      if (!boton.isConnected) return ocultar();
      if (mensaje) {
        estado.textContent = mensaje;
        return colocar();
      }
      const aliases = [...new Set(cuentas.map(cuenta => cuenta.alias).filter(Boolean))];
      estado.replaceChildren();
      if (aliases.length) {
        const lista = document.createElement('ul');
        Object.assign(lista.style, { margin: '.25rem 0 0', paddingInlineStart: '1.15rem' });
        for (const alias of aliases) {
          const item = document.createElement('li');
          item.textContent = '@' + alias;
          lista.append(item);
        }
        estado.append(lista);
      }
      if (!aliases.length || total > aliases.length) {
        const nota = document.createElement('div');
        nota.textContent = total > aliases.length ? 'Hay cuentas que no puedes ver.' : 'Aún no hay interacciones.';
        estado.append(nota);
      }
    } catch {
      if (version !== solicitud) return;
      if (!boton.isConnected) return ocultar();
      estado.textContent = 'No pudimos cargar las cuentas.';
    }
    colocar();
  };
  // El mismo botón puede conservarse mientras se actualiza su contador.
  if (boton.dataset.auraParticipantes) return;
  boton.dataset.auraParticipantes = '1';
  const eventos = {
    pointerenter: evento => { if (evento.pointerType !== 'touch') { conectado = true; void abrir(); } },
    pointerleave: () => { conectado = false; if (activo === boton) esperarSalida(); },
    focus: () => { if (boton.matches(':focus-visible')) void abrir(); },
    blur: () => { if (!conectado && activo === boton) ocultar(); },
    click: () => { if (activo === boton) ocultar(); },
  };
  for (const [evento, atender] of Object.entries(eventos)) boton.addEventListener(evento, atender);
  return () => {
    for (const [evento, atender] of Object.entries(eventos)) boton.removeEventListener(evento, atender);
    delete boton.dataset.auraParticipantes;
    if (activo === boton) ocultar();
  };
}

export function conectarParticipantesAura(boton, titulo, cliente, sitio, referencia, tipo, obtenerUsuarioId) {
  return conectarParticipantes(boton, titulo, async () => {
    const uid = obtenerUsuarioId();
    if (!uid) return { mensaje: 'Inicia sesión para ver las cuentas.' };
    const { data, error } = await cliente.schema('core').rpc('feed_participantes_dev', {
      p_sitio: sitio, p_referencia: referencia, p_interaccion: tipo,
    });
    if (uid !== obtenerUsuarioId()) return { mensaje: 'La sesión cambió. Vuelve a pasar el mouse.' };
    if (error?.code === '22023') return { mensaje: 'La lista de cuentas no está disponible para esta publicación.' };
    if (error) throw error;
    return data;
  });
}

export function participantesEnDev(host = location.hostname) {
  return /^dev(?:\.[a-z0-9-]+)?\.convergenciaaura\.cl$/.test(host)
    || /^dev--[a-z0-9-]+\.netlify\.app$/.test(host)
    || host === 'localhost' || host === '127.0.0.1';
}
