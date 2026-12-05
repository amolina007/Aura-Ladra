// Agenda de Cerca de ti: encuentros, actividades de la comunidad y eventos personales.
(() => {
  'use strict';
  const root = document.querySelector('[data-cal]');
  if (!root) return;
  const $ = (s, r = root) => r.querySelector(s);
  const KEY = 'auraladra.demo.eventos.v1';
  const TIPOS = {
    ayudar: 'Ayudar', puesto: 'Comida y agua', encuentro: 'Encuentro', propio: 'Evento personal',
  };
  const MESES = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric' });
  const DIA_LARGO = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  const HORA = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' });
  const SEMANA = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

  const clave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const valida = (d) => d instanceof Date && !Number.isNaN(d.getTime());
  const aFecha = (v) => {
    if (!v) return null;
    const d = new Date(v);
    return valida(d) ? d : null;
  };
  const el = (tag, cls, texto) => { const n = document.createElement(tag); if (cls) n.className = cls; if (texto != null) n.textContent = texto; return n; };
  const sumarDias = (fecha, dias) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
  const fechaDia = (iso) => aFecha(`${iso}T00:00:00`);
  const inicioMes = (fecha) => new Date(fecha.getFullYear(), fecha.getMonth(), 1);

  let filtro = 'todos';
  let elegido = clave(new Date());
  let inicioTira = sumarDias(fechaDia(elegido), -2);
  let mes = inicioMes(fechaDia(elegido));
  let ubicacion = null;
  let externos = [];
  let turno = 0;
  const fuentes = []; // fuentes externas de eventos (js/encuentros.js): async (desde, hasta) => eventos[]

  // ---------- Eventos personales guardados en el navegador ----------
  const leer = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const escribir = (lista) => { try { localStorage.setItem(KEY, JSON.stringify(lista)); return true; } catch { return false; } };

  // ---------- Fuentes ----------
  const juntar = async () => {
    const ayudar = [];
    try {
      const acciones = await window.auraLadraAcciones?.calendario?.();
      (acciones || []).forEach((a) => {
        const d = aFecha(a.fecha_limite); if (!d) return;
        ayudar.push({ id: `ay-${a.id}`, tipo: 'ayudar', titulo: `Cierra la recaudación: ${a.titulo}`, fecha: d, conHora: true, lugar: a.comuna || '', detalle: '', ir: 'ayudar' });
      });
    } catch { /* sin acciones todavía */ }
    const puesto = (window.auraLadraPuestos?.lista?.() || []).map((p) => {
      const d = aFecha(p.ultima_reposicion); if (!d) return null;
      return { id: `pu-${p.id}`, tipo: 'puesto', titulo: `Reposición en ${p.nombre}`, fecha: d, conHora: false, lugar: p.direccion_publica || '', detalle: p.necesidad || '', lugarId: `puesto-${p.id}` };
    }).filter(Boolean);
    return [...ayudar, ...puesto];
  };

  const todos = () => {
    const propios = leer().map((e) => {
      const d = aFecha(e.fecha); if (!d) return null;
      return { id: e.id, tipo: 'propio', titulo: e.titulo, fecha: d, conHora: !!e.hora, lugar: e.lugar || '', detalle: e.detalle || '', lat: e.lat, lng: e.lng };
    }).filter(Boolean);
    return [...externos, ...propios]
      .filter((e) => Object.hasOwn(TIPOS, e.tipo) && valida(e.fecha) && (filtro === 'todos' || e.tipo === filtro))
      .sort((a, b) => a.fecha - b.fecha);
  };
  const porDia = () => {
    const m = new Map();
    todos().forEach((e) => { const k = clave(e.fecha); if (!m.has(k)) m.set(k, []); m.get(k).push(e); });
    return m;
  };

  // ---------- Dibujo ----------
  const dibujarFechas = (mapaDias, cuadricula) => {
    const lista = $(cuadricula ? '[data-cal-grid]' : '[data-cal-tira]');
    const foco = lista.contains(document.activeElement) ? document.activeElement.dataset.calDia : null;
    lista.replaceChildren();
    const primero = cuadricula ? mes : inicioTira;
    if (cuadricula) {
      SEMANA.forEach((s) => lista.append(el('div', 'cal-sem', s)));
      const desfase = (primero.getDay() + 6) % 7;
      for (let i = 0; i < desfase; i += 1) lista.append(el('div', 'cal-vacio'));
    }
    const dias = cuadricula ? new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate() : 5;
    const hoy = clave(new Date());
    for (let i = 0; i < dias; i += 1) {
      const f = sumarDias(primero, i);
      const k = clave(f);
      const evs = mapaDias.get(k) || [];
      const b = el('button', 'cal-dia-btn');
      b.type = 'button';
      b.dataset.calDia = k;
      if (k === hoy) b.classList.add('es-hoy');
      if (k === elegido) { b.classList.add('es-elegido'); b.setAttribute('aria-pressed', 'true'); } else b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', `${DIA_LARGO.format(f)}${evs.length ? `, ${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}` : ''}`);
      if (!cuadricula) b.append(el('span', 'cal-sem', SEMANA[(f.getDay() + 6) % 7]));
      b.append(el('span', 'cal-n', String(f.getDate())));
      const puntos = el('span', 'cal-puntos');
      [...new Set(evs.map((e) => e.tipo))].slice(0, 4).forEach((t) => puntos.append(el('span', `cal-punto t-${t}`)));
      b.append(puntos);
      lista.append(b);
    }
    if (foco) lista.querySelector(`[data-cal-dia="${foco}"]`)?.focus({ preventScroll: true });
  };

  const accion = (txt, fn, cls = 'cal-link') => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };

  const coordenadas = (e) => {
    const lugar = e.lugarId && window.auraLadraMapa?.lugar?.(e.lugarId);
    const lat = lugar?.latitud ?? e.lat;
    const lng = lugar?.longitud ?? e.lng;
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  };

  const abrirMapa = () => {
    window.auraLadraVistas?.ir('mapa');
    mostrarPanel('mapa');
  };

  const verUbicacion = (e, punto) => {
    abrirMapa();
    $('#mapa-tab-mapa', document)?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
    window.auraLadraMapa?.enfocarCoordenadas(punto, e.titulo, e.lugar);
  };

  const dibujarDia = (mapaDias) => {
    const f = fechaDia(elegido);
    const t = DIA_LARGO.format(f);
    $('[data-cal-dia-titulo]').textContent = t.charAt(0).toUpperCase() + t.slice(1);
    const ul = $('[data-cal-dia-lista]');
    ul.replaceChildren();
    const evs = mapaDias.get(elegido) || [];
    if (!evs.length) { ul.append(el('li', 'cal-sin', 'Sin eventos este día.')); return; }
    evs.forEach((e) => {
      const li = el('li', `cal-ev t-${e.tipo}`);
      const cab = el('div', 'cal-ev-cab');
      const tipo = el('span', `cal-agenda-tipo t-${e.tipo}`, { ayudar: '♥', puesto: '◒', encuentro: '🐾', propio: '◇' }[e.tipo]);
      tipo.setAttribute('aria-hidden', 'true');
      const contenido = el('div', 'cal-agenda-content');
      if (e.conHora) cab.append(el('time', 'cal-ev-hora', HORA.format(e.fecha)), el('span', null, '·'));
      cab.append(el('strong', 'cal-ev-titulo', e.titulo));
      contenido.append(cab);
      li.append(tipo, contenido);
      if (e.lugar) contenido.append(el('span', 'cal-ev-lugar', e.lugar));
      if (e.detalle) contenido.append(el('span', 'cal-ev-detalle', e.detalle));
      const fila = el('div', 'cal-ev-acc');
      if (e.nota) contenido.append(el('span', 'cal-ev-nota', e.nota));
      const punto = coordenadas(e);
      if (punto) fila.append(accion('Ver en mapa', () => verUbicacion(e, punto), 'cal-link cerca-ver-punto'));
      if (Array.isArray(e.acciones)) e.acciones.forEach((a) => fila.append(accion(a.txt, () => a.fn(e), a.cls || 'cal-link')));
      if (e.tipo === 'ayudar') fila.append(accion('Ver causa', () => window.auraLadraVistas?.ir(e.ir)));
      if (e.tipo === 'propio') {
        fila.append(accion('Eliminar', () => { escribir(leer().filter((x) => x.id !== e.id)); dibujar(); }, 'cal-link cal-eliminar'));
      }
      if (fila.childElementCount) contenido.append(fila);
      ul.append(li);
    });
  };

  const dibujar = () => {
    const t = MESES.format(mes);
    $('[data-cal-mes]').textContent = t.charAt(0).toUpperCase() + t.slice(1);
    const mapaDias = porDia();
    dibujarFechas(mapaDias, false);
    if (!$('[data-cal-mes-panel]').hidden) dibujarFechas(mapaDias, true);
    dibujarDia(mapaDias);
  };

  // ---------- Pestañas Mapa | Agenda ----------
  function mostrarPanel(nombre) {
    document.querySelectorAll('[data-mapa-tab]').forEach((b) => {
      const on = b.dataset.mapaTab === nombre;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('[data-mapa-panel]').forEach((p) => { p.hidden = p.dataset.mapaPanel !== nombre; });
    if (nombre === 'agenda') {
      dibujar();
      refrescar();
    } else {
      document.dispatchEvent(new CustomEvent('mapa:visible'));
    }
  }
  const refrescar = async () => {
    const actual = ++turno;
    const desde = new Date(Math.min(mes.getTime(), inicioTira.getTime()));
    const finMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1);
    const hasta = new Date(Math.max(finMes.getTime(), sumarDias(inicioTira, 5).getTime()));
    const resultados = await Promise.allSettled([juntar(), ...fuentes.map(async (fuente) => fuente(desde, hasta))]);
    if (actual !== turno) return;
    externos = resultados.flatMap((r) => r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : []);
    dibujar();
  };

  document.querySelectorAll('[data-mapa-tab]').forEach((b) => {
    b.addEventListener('click', () => mostrarPanel(b.dataset.mapaTab));
    b.addEventListener('keydown', (ev) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
      ev.preventDefault();
      const otro = document.querySelector(`[data-mapa-tab]:not([data-mapa-tab="${b.dataset.mapaTab}"])`);
      otro?.focus(); otro?.click();
    });
  });

  // ---------- Controles ----------
  const elegirDia = (iso) => {
    const f = fechaDia(iso);
    if (!f || clave(f) !== iso) return;
    elegido = iso;
    mes = inicioMes(f);
    if (f < inicioTira || f > sumarDias(inicioTira, 4)) inicioTira = sumarDias(f, -2);
  };
  const navegar = (iso) => {
    elegirDia(iso);
    dibujar();
    refrescar();
  };
  const cambiarMes = (paso) => {
    const destino = new Date(mes.getFullYear(), mes.getMonth() + paso, 1);
    const dias = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
    navegar(clave(sumarDias(destino, Math.min(fechaDia(elegido).getDate(), dias) - 1)));
  };
  $('[data-cal-prev]').addEventListener('click', () => cambiarMes(-1));
  $('[data-cal-sig]').addEventListener('click', () => cambiarMes(1));
  $('[data-cal-tira-prev]').addEventListener('click', () => navegar(clave(sumarDias(fechaDia(elegido), -5))));
  $('[data-cal-tira-sig]').addEventListener('click', () => navegar(clave(sumarDias(fechaDia(elegido), 5))));
  $('[data-cal-hoy]').addEventListener('click', () => navegar(clave(new Date())));
  $('[data-cal-modo]').addEventListener('click', (ev) => {
    const panel = $('[data-cal-mes-panel]');
    panel.hidden = !panel.hidden;
    ev.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
    ev.currentTarget.textContent = panel.hidden ? 'Ver mes' : 'Ocultar mes';
    dibujar();
  });
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cal-dia]');
    if (b) navegar(b.dataset.calDia);
  });
  root.querySelectorAll('[data-cal-filtro]').forEach((c) => c.addEventListener('click', () => {
    filtro = c.dataset.calFiltro;
    root.querySelectorAll('[data-cal-filtro]').forEach((x) => { const on = x === c; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', String(on)); });
    dibujar();
  }));

  // ---------- Evento propio ----------
  const dialogo = document.querySelector('[data-cal-dialog]');
  const form = document.querySelector('[data-cal-form]');
  const msg = document.querySelector('[data-cal-message]');
  const aviso = (t, tipo) => { msg.textContent = t; msg.className = `action-feedback${tipo ? ` is-${tipo}` : ''}`; };
  $('[data-cal-nuevo]').addEventListener('click', () => {
    form.reset(); ubicacion = null; aviso('');
    form.elements.fecha.value = elegido;
    dialogo.showModal?.() ?? dialogo.setAttribute('open', '');
  });
  document.querySelector('[data-cal-close]')?.addEventListener('click', () => dialogo.close());
  document.querySelector('[data-cal-ubicar]')?.addEventListener('click', () => {
    if (!navigator.geolocation) { aviso('Tu navegador no permite obtener la ubicación.', 'error'); return; }
    aviso('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition(
      (p) => { ubicacion = { lat: p.coords.latitude, lng: p.coords.longitude }; aviso('Ubicación agregada al evento.', 'success'); },
      () => aviso('No pudimos obtener tu ubicación. Revisa el permiso del navegador o escribe el lugar.', 'error'),
      { timeout: 10000 },
    );
  });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const titulo = f.titulo.value.trim();
    if (!titulo) { aviso('Escribe un título.', 'error'); return; }
    if (!f.fecha.value) { aviso('Elige una fecha.', 'error'); return; }
    const fecha = f.hora.value ? `${f.fecha.value}T${f.hora.value}` : `${f.fecha.value}T00:00`;
    const nuevo = { id: `ev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, titulo, fecha, hora: !!f.hora.value, lugar: f.lugar.value.trim(), detalle: f.detalle.value.trim() };
    if (ubicacion) { nuevo.lat = ubicacion.lat; nuevo.lng = ubicacion.lng; }
    if (!escribir([...leer(), nuevo])) { aviso('No se pudo guardar en este navegador.', 'error'); return; }
    dialogo.close();
    navegar(f.fecha.value);
  });

  ['acciones:listas', 'puestos:cambio', 'ayuda:cambio', 'lugares:cambio'].forEach((n) => document.addEventListener(n, () => { if (!root.hidden) refrescar(); }));
  document.addEventListener('click', (ev) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    if (ev.target.closest?.('a[href="#mapa"]:not([target="_blank"])')) mostrarPanel('mapa');
  });
  window.auraLadraEventos = { todos, refrescar, verMapa: abrirMapa, fuente: (f) => { fuentes.push(f); }, elegirDia, abrir: () => { window.auraLadraVistas?.ir('mapa'); mostrarPanel('agenda'); } };
})();
