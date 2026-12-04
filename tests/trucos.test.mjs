import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const script = await readFile(new URL('../js/trucos.js', import.meta.url), 'utf8');

test('cada truco tiene una portada local y abre su ficha, incluso después de una búsqueda', async () => {
  const dom = new JSDOM(html, { url: 'https://dev.convergenciaaura.cl/ladra/#repertorio', runScripts: 'outside-only' });
  const { window } = dom;
  try {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    window.eval(script);
    const { document } = window;
    const catalog = document.querySelector('[data-trick-catalog]');
    const guide = document.querySelector('[data-trick-guide-dialog]');
    const cards = [...catalog.querySelectorAll('button')];
    assert.equal(cards.length, 10);
    const covers = new Set();
    for (const card of cards) {
      const cover = card.querySelector('img').getAttribute('src');
      const bytes = await readFile(new URL('../' + cover, import.meta.url));
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
      covers.add(cover);
      card.click();
      assert.equal(guide.open, true);
      assert.equal(document.querySelector('#trick-guide-title').textContent, card.getAttribute('aria-label'));
      assert.equal(guide.querySelector('img').getAttribute('src'), cover);
      assert.equal(guide.querySelectorAll('ol li').length, 3);
      guide.querySelector('[data-trick-guide-close]').click();
      assert.equal(guide.open, false);
    }
    assert.equal(covers.size, cards.length);
    const search = document.querySelector('[data-trick-search]');
    search.value = 'comunicacion';
    search.dispatchEvent(new window.Event('input'));
    const results = [...catalog.querySelectorAll('button')];
    assert.deepEqual(results.map(card => card.getAttribute('aria-label')), ['Dar la pata', 'Mirarme']);
    results[1].click();
    assert.equal(document.querySelector('#trick-guide-title').textContent, 'Mirarme');
  } finally {
    window.close();
  }
});
