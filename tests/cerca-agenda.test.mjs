import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const eventos = await readFile(new URL('../js/eventos.js', import.meta.url), 'utf8');
const enlace = new URL('https://ladra.test/ladra/#mapa');

function abrirLadra() {
  const { window } = new JSDOM(html, { url: enlace, runScripts: 'outside-only' });
  const { document } = window;
  const buscar = (selector) => document.querySelector(selector);
  const dia = '2026-12-01';
  const accionesMapa = [];
  window.scrollTo = () => {};
  window.auraLadraVistas = { ir: (vista) => accionesMapa.push(vista) };
  window.auraLadraMapa = {
    lugar: (id) => id === 'parque' ? { latitud: -33.5, longitud: -70.7 } : null,
    enfocarCoordenadas: (punto, nombre) => accionesMapa.push([punto.lat, punto.lng, nombre]),
  };
  window.auraLadraAlertas = [{ id: 'aviso', nombre: 'Nube', perdida_en: `${dia}T12:00:00` }];
  window.localStorage.setItem('auraladra.demo.eventos.v1', JSON.stringify([
    { id: 'guardado', titulo: 'Visita de control', fecha: `${dia}T16:00:00`, hora: true, lugar: 'Consulta' },
    { id: 'ubicado', titulo: 'Paseo familiar', fecha: `${dia}T17:00:00`, hora: true, lat: -33.52, lng: -70.76 },
  ]));
  window.eval(eventos);
  const agenda = window.auraLadraEventos;
  agenda.elegirDia(dia);
  return { window, document, buscar, agenda, dia, accionesMapa };
}

test('Agenda abre en vista por día, conserva los eventos y deja los avisos en Mapa y Most Wanted', async () => {
  const app = abrirLadra();
  try {
    const { buscar, window, agenda, dia } = app;
    const intervalos = [];
    agenda.fuente((desde, hasta) => {
      intervalos.push([desde, hasta]);
      return [
        { id: 'vecinal', tipo: 'encuentro', titulo: 'Jornada comunitaria', fecha: new window.Date(`${dia}T10:00:00`), conHora: true },
        { id: 'legado', tipo: 'perdida', titulo: 'Aviso antiguo', fecha: new window.Date(`${dia}T11:00:00`) },
      ];
    });
    buscar('[data-mapa-tab="agenda"]').click();
    await agenda.refrescar();
    assert.equal(buscar('[data-mapa-panel="mapa"]').hidden, true);
    assert.equal(buscar('[data-cal-mes-panel]').hidden, true);
    assert.equal(buscar('[data-cal-tira]').querySelectorAll('button').length, 5);
    assert.equal(intervalos.at(-1)[0].getMonth(), 10, 'carga los días de noviembre que aparecen en la tira');
    const lista = buscar('[data-cal-dia-lista]').textContent;
    assert.match(lista, /Jornada comunitaria.*Visita de control.*Paseo familiar/);
    assert.doesNotMatch(lista, /Nube|Aviso antiguo/);
    assert.equal(buscar('[data-cal-filtro="perdida"]'), null);
    assert.ok(buscar('[data-place-filter="mascota_perdida"]'));
    assert.ok(buscar('#most-wanted [data-sosafe-avisos]'));
    buscar('[data-cal-modo]').click();
    assert.equal(buscar('[data-cal-mes-panel]').hidden, false);
    assert.ok(buscar('[data-cal-grid] [data-cal-dia="2026-12-31"]'));
    buscar('[data-cal-sig]').click();
    assert.ok(buscar('[data-cal-grid] [data-cal-dia="2027-01-01"][aria-pressed="true"]'));
  } finally { app.window.close(); }
});

test('Ver en mapa usa las coordenadas reales del evento y vuelve a la pestaña Mapa', async () => {
  const app = abrirLadra();
  try {
    const { buscar, window, agenda, dia, accionesMapa } = app;
    agenda.fuente(() => [{ id: 'vecinal', tipo: 'encuentro', titulo: 'Jornada comunitaria', fecha: new window.Date(`${dia}T10:00:00`), lugarId: 'parque' }]);
    buscar('[data-mapa-tab="agenda"]').click();
    await agenda.refrescar();
    const eventosDia = [...buscar('[data-cal-dia-lista]').children];
    assert.equal(eventosDia[1].querySelector('.cerca-ver-punto'), null);
    eventosDia[0].querySelector('.cerca-ver-punto').click();
    assert.deepEqual(accionesMapa.slice(-2), ['mapa', [-33.5, -70.7, 'Jornada comunitaria']]);
    assert.equal(buscar('[data-mapa-tab="mapa"]').getAttribute('aria-selected'), 'true');
    eventosDia[2].querySelector('.cerca-ver-punto').click();
    assert.deepEqual(accionesMapa.at(-1), [-33.52, -70.76, 'Paseo familiar']);
  } finally { app.window.close(); }
});
