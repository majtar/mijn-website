import {test} from 'node:test';
import assert from 'node:assert/strict';
import {maakServer} from './server.mjs';

async function start(t,opties){
 const s=maakServer(opties);await new Promise(o=>s.listen(0,'127.0.0.1',o));t.after(()=>{s.close();s.closeAllConnections()});
 const basis='http://127.0.0.1:'+s.address().port;
 return()=>{let cookie='';return async(m,pad,body,kop={})=>{
  const r=await fetch(basis+pad,{method:m,headers:{'X-Nassau':'1',cookie,...kop},body:body===undefined||body instanceof Uint8Array?body:JSON.stringify(body)});
  const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0];
  const ruw=await r.text();let d;try{d=JSON.parse(ruw)}catch{d=ruw}return{status:r.status,d,kop:r.headers}}};
}
const A={email:'a@voorbeeld.nl',wachtwoord:'geheim-wachtwoord'},B={email:'b@voorbeeld.nl',wachtwoord:'ander-wachtwoord'};

test('eerste account mag, daarna is registreren gesloten',async t=>{
 const nieuw=await start(t),v=nieuw();
 assert.equal((await v('GET','/api/ik')).d.registratie,true);
 assert.equal((await v('POST','/api/registreren',{...A,wachtwoord:'kort'})).status,400);
 assert.match((await v('POST','/api/registreren',A)).d.code,/^[0-9A-F]{16}$/);
 assert.equal((await v('GET','/api/ik')).d.email,A.email);
 assert.equal((await nieuw()('POST','/api/registreren',B)).status,403);
});
test('gelijktijdig registreren geeft één account',async t=>{
 const nieuw=await start(t),r=await Promise.all([nieuw()('POST','/api/registreren',A),nieuw()('POST','/api/registreren',B)]);
 assert.deepEqual(r.map(x=>x.status).sort(),[200,403]);
});
test('regels: opslaan, versieconflict, verwijderen en scheiding per gebruiker',async t=>{
 const nieuw=await start(t,{registratieOpen:true}),a=nieuw(),b=nieuw();
 await a('POST','/api/registreren',A);await b('POST','/api/registreren',B);
 const r={id:'r1',dagboek:'verkoop',bedrag:12100};
 assert.deepEqual((await a('PUT','/api/regels/r1',r,{'X-Versie':'0'})).d,{versie:1});
 assert.equal((await a('PUT','/api/regels/r1',r,{'X-Versie':'0'})).status,409);
 assert.equal((await a('PUT','/api/regels/r2',r,{'X-Versie':'1'})).status,400);
 assert.deepEqual((await a('GET','/api/regels')).d,{versie:1,regels:[r]});
 assert.deepEqual((await b('GET','/api/regels')).d.regels,[]);
 await b('DELETE','/api/regels/r1',undefined,{'X-Versie':'0'});
 assert.equal((await a('GET','/api/regels')).d.regels.length,1);
 assert.equal((await a('DELETE','/api/regels/r1',undefined,{'X-Versie':'1'})).status,200);
 assert.deepEqual((await a('GET','/api/regels')).d.regels,[]);
});
test('documenten: alleen toegestane typen en alleen voor de eigenaar',async t=>{
 const nieuw=await start(t,{registratieOpen:true}),a=nieuw(),b=nieuw();
 await a('POST','/api/registreren',A);await b('POST','/api/registreren',B);
 assert.equal((await a('POST','/api/bestanden',Buffer.from('<script>1</script>'))).status,415);
 assert.equal((await a('POST','/api/bestanden',Buffer.alloc(15*1024*1024+1))).status,413);
 const{id}=(await a('POST','/api/bestanden',Buffer.from('%PDF-1.4 test'))).d,r=await a('GET','/_blob/'+id);
 assert.equal(r.d,'%PDF-1.4 test');assert.equal(r.kop.get('content-type'),'application/pdf');
 assert.equal((await b('GET','/_blob/'+id)).status,404);assert.equal((await nieuw()('GET','/_blob/'+id)).status,404);
 await b('DELETE','/api/bestanden/'+id);assert.equal((await a('GET','/_blob/'+id)).status,200);
 await a('DELETE','/api/bestanden/'+id);assert.equal((await a('GET','/_blob/'+id)).status,404);
});
test('herstelcode werkt één keer en sluit oude sessies',async t=>{
 const nieuw=await start(t),a=nieuw(),{code}=(await a('POST','/api/registreren',A)).d,n=nieuw(),w={email:A.email,wachtwoord:'nieuw-wachtwoord',code};
 assert.equal((await n('POST','/api/herstellen',{...w,code:'FOUT'})).status,401);
 assert.equal((await n('POST','/api/herstellen',w)).status,200);
 assert.equal((await n('POST','/api/herstellen',w)).status,401);
 assert.equal((await a('GET','/api/regels')).status,401);
 assert.equal((await nieuw()('POST','/api/inloggen',A)).status,401);
 assert.equal((await nieuw()('POST','/api/inloggen',{email:w.email,wachtwoord:w.wachtwoord})).status,200);
});
test('inloggen wordt begrensd en uitloggen beëindigt de sessie',async t=>{
 const nieuw=await start(t),a=nieuw();await a('POST','/api/registreren',A);
 await a('POST','/api/uitloggen');assert.equal((await a('GET','/api/regels')).status,401);
 for(let i=0;i<10;i++)assert.equal((await a('POST','/api/inloggen',{...A,wachtwoord:'fout'})).status,401);
 assert.equal((await a('POST','/api/inloggen',A)).status,429);
});
test('CSRF-header verplicht en serverbestanden zijn niet publiek',async t=>{
 const nieuw=await start(t),a=nieuw();
 assert.equal((await a('POST','/api/registreren',A,{'X-Nassau':''})).status,403);
 for(const p of['/server/server.mjs','/data/nassau.db','/package.json','/../package.json','/.git/config'])assert.equal((await a('GET',p)).status,404,p);
 assert.match((await a('GET','/config.js')).d,/true/);
 assert.match((await a('GET','/')).kop.get('content-security-policy'),/script-src 'self';/);
});
