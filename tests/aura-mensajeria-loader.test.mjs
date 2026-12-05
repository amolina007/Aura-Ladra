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

test('Ladra ajusta el globo cuando aparece, cambia o se oculta la cinta inferior',()=>{
 const estilosCore={};
 const scripts=[];
 const propiedades=new Map();
 let host=null, cargar, alMontar, alCambiarCinta, alRedimensionar, desconectado=false;
 let medidasCinta={top:585,height:81};
 const cinta={getBoundingClientRect:()=>medidasCinta};
 const document={
  currentScript:{dataset:{}},
  body:{},
  documentElement:{clientWidth:1009,clientHeight:680},
  querySelector:selector=>selector==='[data-globo-aura]'?host:selector==='.ladra-tabbar'?cinta:scripts[0]||null,
  createElement:()=>({dataset:{},addEventListener(event, callback){if(event==='load')cargar=callback;}}),
  head:{append:script=>scripts.push(script)},
 };
 class CSSStyleSheet{replaceSync(css){this.css=css;}}
 class MutationObserver{
  constructor(callback){alMontar=callback;}
  observe(element, options){assert.equal(element,document.body);assert.equal(options.childList,true);}
  disconnect(){desconectado=true;}
 }
 class ResizeObserver{
  constructor(callback){alCambiarCinta=callback;}
  observe(element){assert.equal(element,cinta);}
 }
 const window={addEventListener(event,callback){assert.equal(event,'resize');alRedimensionar=callback;}};
 vm.runInNewContext(source,{document,window,location:{hostname:'dev.convergenciaaura.cl',origin:'https://dev.convergenciaaura.cl'},URL,CSSStyleSheet,MutationObserver,ResizeObserver});
 cargar();
 assert.equal(desconectado,false);
 host={
  shadowRoot:{adoptedStyleSheets:[estilosCore]},
  style:{setProperty:(key,value)=>propiedades.set(key,value),removeProperty:key=>propiedades.delete(key)},
 };
 alMontar();
 assert.equal(desconectado,true);
 assert.equal(host.shadowRoot.adoptedStyleSheets[0],estilosCore);
 assert.match(host.shadowRoot.adoptedStyleSheets[1].css,/herramientas-aura.*flex-wrap: wrap/);
 assert.equal(propiedades.get('--ladra-globo-abajo'),'107px');
 medidasCinta={top:0,height:0};
 alCambiarCinta();
 assert.equal(propiedades.has('--ladra-globo-abajo'),false);
 document.documentElement.clientWidth=305;
 document.documentElement.clientHeight=430;
 medidasCinta={top:365,height:65};
 alRedimensionar();
 assert.equal(propiedades.get('--ladra-globo-abajo'),'77px');
 assert.equal(propiedades.get('--ladra-ancho-visible'),'305px');
});
