import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const code=await readFile(new URL('../js/comunidad-demo.js',import.meta.url),'utf8');
const rows=JSON.parse(await readFile(new URL('../data/comunidad-demo.json',import.meta.url),'utf8'));
function setup(host){const dom=new JSDOM('<div data-animal-group="descubrir"></div>',{url:`https://${host}/ladra/`,runScripts:'outside-only'});dom.window.fetch=async()=>({ok:true,json:async()=>rows});dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};dom.window.eval(code);return dom;}
test('24 perfiles, fotos y ofertas sin crear cuentas o contactos reales',async()=>{const d=setup('dev.convergenciaaura.cl');await d.window.ladraDemo.ready;assert.equal(d.window.document.querySelectorAll('[data-demo-profile]').length,24);assert.equal(d.window.ladraDemo.servicios.length+d.window.ladraDemo.productos.length,24);for(const r of rows){assert.match(r.foto,/^assets\/demo\/perfil-\d{2}\.webp$/);assert.ok(r.precio>0);}d.window.ladraDemo.abrir(rows[0].id);assert.equal(d.window.document.querySelectorAll('.demo-badge').length,1);assert.equal(d.window.document.querySelectorAll('form').length,0);assert.equal(d.window.document.querySelectorAll('a[href^="tel:"]').length,0);d.window.close();});
test('producción no carga ni muestra perfiles ficticios',async()=>{const d=setup('convergenciaaura.cl');await d.window.ladraDemo.ready;assert.equal(d.window.ladraDemo.personas.length,0);assert.equal(d.window.document.querySelectorAll('[data-demo-profile]').length,0);d.window.close();});
