import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { startDemo } from '../js/prueba-vinculacion.mjs';

test('Caterina invita a Alex y Alex solicita una segunda ficha', async () => {
  const html = await readFile(new URL('../prueba-vinculacion.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html, { url: 'https://dev.convergenciaaura.cl/ladra/prueba-vinculacion.html' });
  const { document, localStorage } = window;
  startDemo(document, localStorage);

  const account = (value) => {
    const selector = document.querySelector('#cuenta');
    selector.value = value;
    selector.dispatchEvent(new window.Event('change'));
  };
  const action = (section, pet, label) => {
    const card = [...document.querySelectorAll(`${section} article`)].find((entry) => entry.querySelector('h3').textContent === pet);
    const button = [...card.querySelectorAll('button')].find((entry) => entry.textContent === label);
    assert.ok(button, `${label} para ${pet}`);
    button.click();
  };
  const shared = (pet) => assert.match(document.querySelector('#propias').textContent, new RegExp(`${pet}Ficha compartida · Caterina`));

  action('#propias', 'Luna', 'Invitar a Alex');
  assert.doesNotMatch(document.querySelector('#bandeja').textContent, /Aceptar/);
  account('alex');
  action('#bandeja', 'Luna', 'Aceptar');
  shared('Luna');

  action('#publicas', 'Mora', 'Solicitar vinculación');
  account('caterina');
  action('#bandeja', 'Mora', 'Aceptar');
  assert.match(document.querySelector('#propias').textContent, /MoraResponsable principal · Caterina/);
  account('alex');
  shared('Luna');
  shared('Mora');
  assert.equal(document.querySelector('#bandeja').textContent, 'Sin vinculaciones pendientes.');
  window.close();
});
