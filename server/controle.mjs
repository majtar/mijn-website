/* Controle voor het plaatsen: geen testcijfers in de app en alle bestanden aanwezig. */
import {readFileSync,existsSync,readdirSync} from 'node:fs';
const wortel=new URL('../',import.meta.url),lees=p=>readFileSync(new URL(p,wortel),'utf8'),fouten=[];
for(const p of ['index.html','config.js','sw.js',...readdirSync(new URL('js/',wortel)).map(f=>'js/'+f)])
 if(/Studio Voorbeeld|DEMO_|demoRegels|demoStart|Bakkerij De Korenaar/.test(lees(p)))fouten.push(`${p}: bevat testcijfers`);
if(/demo\.js/.test(lees('index.html')))fouten.push('index.html: laadt de testversie');
const scripts=[...lees('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]),schil=lees('sw.js');
for(const p of scripts){if(!existsSync(new URL(p,wortel)))fouten.push(`${p}: bestand ontbreekt`);if(!schil.includes(`'${p}'`))fouten.push(`${p}: ontbreekt in sw.js`)}
if(fouten.length){console.error(fouten.join('\n'));process.exit(1)}
console.log('Controle in orde: geen testcijfers, alle bestanden aanwezig.');
