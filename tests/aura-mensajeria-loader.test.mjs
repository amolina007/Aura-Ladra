import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../js/aura-mensajeria-loader.js',import.meta.url),'utf8');
function entorno(host){
 const scripts=[],document={currentScript:{dataset:{margenMovil:'76'}},querySelector:()=>scripts[0]||null,createElement:()=>({dataset:{},addEventListener(){}}),head:{append:s=>scripts.push(s)}};
 const context={document,location:{hostname:host,origin:'https://'+host},URL};return {scripts,ejecutar:()=>vm.runInNewContext(source,context)};
}
for(const host of ['dev.convergenciaaura.cl','dev--convergencia-aura.netlify.app','dev.ladra.convergenciaaura.cl','dev--auraladra-convergencia-aura.netlify.app','deploy-preview-12--auraladra-convergencia-aura.netlify.app'])test('Globo de dev en '+host,()=>{
 const e=entorno(host);e.ejecutar();const esperado=host==='dev--convergencia-aura.netlify.app'?'https://'+host:'https://dev.convergenciaaura.cl';assert.equal(e.scripts[0].src,esperado+'/core/js/globo.js');assert.equal(e.scripts[0].dataset.margenMovil,'76');assert.equal(e.scripts[0].dataset.sitio,'ladra');e.ejecutar();assert.equal(e.scripts.length,1);
});
test('Producción conserva su globo; no adopta dev por un nombre parecido',()=>{
 for(const host of ['ladra.convergenciaaura.cl','convergenciaaura.cl','auraladra-convergencia-aura.netlify.app','dev.convergenciaaura.cl.otro.example']){const e=entorno(host);e.ejecutar();assert.equal(e.scripts[0].src,'https://core.convergenciaaura.cl/js/globo.js');}
});

test('El ajuste se añade al globo de Core cuando se monta después de cargar el script',()=>{
 const estilosCore={};
 const scripts=[];
 let host=null, cargar, alMontar, desconectado=false;
 const document={
  currentScript:{dataset:{}},
  body:{},
  querySelector:selector=>selector==='[data-globo-aura]'?host:scripts[0]||null,
  createElement:()=>({dataset:{},addEventListener(event, callback){if(event==='load')cargar=callback;}}),
  head:{append:script=>scripts.push(script)},
 };
 class CSSStyleSheet{replaceSync(css){this.css=css;}}
 class MutationObserver{
  constructor(callback){alMontar=callback;}
  observe(element, options){assert.equal(element,document.body);assert.equal(options.childList,true);}
  disconnect(){desconectado=true;}
 }
 vm.runInNewContext(source,{document,location:{hostname:'dev.convergenciaaura.cl',origin:'https://dev.convergenciaaura.cl'},URL,CSSStyleSheet,MutationObserver});
 cargar();
 assert.equal(desconectado,false);
 host={shadowRoot:{adoptedStyleSheets:[estilosCore]}};
 alMontar();
 assert.equal(desconectado,true);
 assert.equal(host.shadowRoot.adoptedStyleSheets[0],estilosCore);
 assert.match(host.shadowRoot.adoptedStyleSheets[1].css,/herramientas-aura.*flex-wrap: wrap/);
});
