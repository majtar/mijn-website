// Nassau Boekhouding: webserver zonder externe pakketten (Node 22.13 of nieuwer).
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {gzipSync} from 'node:zlib';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const MAX_JSON=2*1024*1024,MAX_BESTAND=15*1024*1024,SESSIE=30*864e5,KWARTIER=15*6e4;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const scryptAsync=promisify(scrypt);
const sha=s=>createHash('sha256').update(s).digest('hex');
const fout=(status,tekst)=>Object.assign(Error(tekst),{status});

async function versleutel(w,zout=randomBytes(16).toString('hex')){return zout+':'+(await scryptAsync(w,zout,32,{N:32768,r:8,p:1,maxmem:64*1024*1024})).toString('hex')}
async function klopt(w,opgeslagen){return timingSafeEqual(Buffer.from(await versleutel(w,opgeslagen.split(':')[0])),Buffer.from(opgeslagen))}

// Alleen deze bestanden zijn publiek; de rest van de map (database, broncode van de server) niet.
function laadStatisch(){
 const m=new Map(),voeg=(url,data,type)=>m.set(url,{data,gz:/text|json/.test(type)?gzipSync(data):null,type,etag:'"'+sha(data).slice(0,20)+'"'});
 const pad=p=>voeg('/'+p,readFileSync(join(ROOT,p)),MIME[extname(p)]);
 ['index.html','sw.js','manifest.webmanifest'].forEach(pad);
 for(const map of['css','js','icons','vendor','vendor/fonts'])for(const f of readdirSync(join(ROOT,map)))if(MIME[extname(f)])pad(map+'/'+f);
 m.set('/',m.get('/index.html'));voeg('/config.js',Buffer.from('window.NASSAU_SERVER=true;\n'),MIME['.js']);
 return m;
}
function soortBestand(b){
 if(b.subarray(0,5).toString('latin1')==='%PDF-')return'application/pdf';
 if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return'image/png';
 if(b[0]===255&&b[1]===216&&b[2]===255)return'image/jpeg';
 if(b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP')return'image/webp';
 return null;
}
async function lees(req,max){
 if(+req.headers['content-length']>max)throw fout(413,'Het bestand is te groot.');
 const l=[];let n=0;for await(const c of req){n+=c.length;if(n>max)throw fout(413,'Het bestand is te groot.');l.push(c)}
 return Buffer.concat(l);
}
async function leesJson(req){
 const b=await lees(req,MAX_JSON);let d;try{d=JSON.parse(b)}catch{throw fout(400,'Ongeldige gegevens.')}
 if(!d||typeof d!=='object'||Array.isArray(d))throw fout(400,'Ongeldige gegevens.');return d;
}

export function maakServer({db:dbPad=':memory:',registratieOpen=false}={}){
 if(dbPad!==':memory:')mkdirSync(dirname(dbPad),{recursive:true});
 const db=new DatabaseSync(dbPad);
 db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS gebruiker(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,ww TEXT NOT NULL,code TEXT NOT NULL,versie INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessie(token TEXT PRIMARY KEY,gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE,verloopt INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS regel(gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(gebruiker,id));
 CREATE TABLE IF NOT EXISTS bestand(gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE,id TEXT NOT NULL,type TEXT NOT NULL,data BLOB NOT NULL,PRIMARY KEY(gebruiker,id));`);
 const q=(s,...a)=>db.prepare(s).get(...a),doe=(s,...a)=>db.prepare(s).run(...a);
 const statisch=laadStatisch(),pogingen=new Map();
 const nepHash=versleutel(randomBytes(16).toString('hex'));
 const magRegistreren=()=>registratieOpen||!q('SELECT 1 FROM gebruiker LIMIT 1');

 // Telt vooraf, zodat gelijktijdige pogingen de grens niet omzeilen.
 function telPoging(email){
  const nu=Date.now();if(pogingen.size>10000)for(const[k,v]of pogingen)if(v.tot<nu)pogingen.delete(k);
  const p=pogingen.get(email);
  if(!p||p.tot<nu)pogingen.set(email,{n:1,tot:nu+KWARTIER});
  else if(++p.n>10)throw fout(429,'Te veel pogingen. Probeer het over een kwartier opnieuw.');
 }
 const cookie=(req,w,sec)=>`nassau=${w}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sec}`+(/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host||'')?'':'; Secure');
 const token=req=>/(?:^|;\s*)nassau=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
 function sessie(req){const t=token(req);return t?q('SELECT g.id,g.email,g.versie FROM sessie s JOIN gebruiker g ON g.id=s.gebruiker WHERE s.token=? AND s.verloopt>?',sha(t),Date.now()):undefined}
 function nieuweSessie(req,res,id){const t=randomBytes(32).toString('hex');doe('DELETE FROM sessie WHERE verloopt<?',Date.now());doe('INSERT INTO sessie VALUES(?,?,?)',sha(t),id,Date.now()+SESSIE);res.setHeader('Set-Cookie',cookie(req,t,SESSIE/1000))}
 function inlog(d,nieuw){
  const email=String(d.email||'').trim().toLowerCase(),w=d.wachtwoord;
  if(!/^[^\s@]+@[^\s@]+$/.test(email)||email.length>200)throw fout(400,'Vul een geldig e-mailadres in.');
  if(typeof w!=='string'||w.length>200||nieuw&&w.length<10)throw fout(400,'Gebruik een wachtwoord van minimaal 10 tekens.');
  return{email,w};
 }
 const nieuweCode=()=>randomBytes(8).toString('hex').toUpperCase();
 // Voert een wijziging uit als de client de laatste versie kent.
 function wijzig(req,g,actie){
  db.exec('BEGIN IMMEDIATE');
  try{
   const v=q('SELECT versie FROM gebruiker WHERE id=?',g.id).versie;
   if(req.headers['x-versie']!==String(v))throw fout(409,'De administratie is elders gewijzigd.');
   actie();doe('UPDATE gebruiker SET versie=versie+1 WHERE id=?',g.id);db.exec('COMMIT');return{versie:v+1};
  }catch(e){db.exec('ROLLBACK');throw e}
 }

 async function api(req,res,pad){
  const m=req.method,route=m+' '+pad;
  // Een eigen header kan een andere website niet meesturen (CSRF).
  if(m!=='GET'&&req.headers['x-nassau']!=='1')throw fout(403,'Niet toegestaan.');
  if(route==='GET /api/gezond'){q('SELECT 1');return{ok:true}}
  if(route==='GET /api/ik'){const g=sessie(req);return g?{email:g.email}:{registratie:magRegistreren()}}
  if(route==='POST /api/registreren'){
   if(!magRegistreren())throw fout(403,'Registreren is gesloten.');
   const{email,w}=inlog(await leesJson(req),true),code=nieuweCode(),ww=await versleutel(w),ch=await versleutel(code);
   if(!magRegistreren())throw fout(403,'Registreren is gesloten.');
   if(q('SELECT 1 FROM gebruiker WHERE email=?',email))throw fout(409,'Dit account bestaat al.');
   nieuweSessie(req,res,Number(doe('INSERT INTO gebruiker(email,ww,code) VALUES(?,?,?)',email,ww,ch).lastInsertRowid));return{code};
  }
  if(route==='POST /api/inloggen'){
   const{email,w}=inlog(await leesJson(req));telPoging(email);
   const g=q('SELECT id,ww FROM gebruiker WHERE email=?',email),ok=await klopt(w,g?.ww||await nepHash);
   if(!g||!ok)throw fout(401,'E-mail of wachtwoord is onjuist.');
   pogingen.delete(email);nieuweSessie(req,res,g.id);return{ok:true};
  }
  if(route==='POST /api/herstellen'){
   const d=await leesJson(req),{email,w}=inlog(d,true);telPoging(email);
   const g=q('SELECT id,code FROM gebruiker WHERE email=?',email),ok=await klopt(String(d.code||'').trim().toUpperCase().slice(0,100),g?.code||await nepHash);
   if(!g||!ok)throw fout(401,'E-mail of herstelcode is onjuist.');
   const code=nieuweCode(),ww=await versleutel(w),ch=await versleutel(code);
   if(!doe('UPDATE gebruiker SET ww=?,code=? WHERE id=? AND code=?',ww,ch,g.id,g.code).changes)throw fout(401,'E-mail of herstelcode is onjuist.');
   doe('DELETE FROM sessie WHERE gebruiker=?',g.id);pogingen.delete(email);nieuweSessie(req,res,g.id);return{code};
  }
  const g=sessie(req);if(!g)throw fout(401,'Log opnieuw in.');
  if(route==='POST /api/uitloggen'){doe('DELETE FROM sessie WHERE token=?',sha(token(req)));res.setHeader('Set-Cookie',cookie(req,'',0));return{ok:true}}
  if(route==='GET /api/regels')return{versie:g.versie,regels:db.prepare('SELECT data FROM regel WHERE gebruiker=?').all(g.id).map(r=>JSON.parse(r.data))};
  const r=/^\/api\/regels\/([\w-]{1,100})$/.exec(pad)?.[1];
  if(r&&m==='PUT'){const d=await leesJson(req);if(d.id!==r||typeof d.dagboek!=='string')throw fout(400,'Ongeldige regel.');return wijzig(req,g,()=>doe('INSERT INTO regel VALUES(?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data',g.id,r,JSON.stringify(d)))}
  if(r&&m==='DELETE')return wijzig(req,g,()=>doe('DELETE FROM regel WHERE gebruiker=? AND id=?',g.id,r));
  if(route==='POST /api/bestanden'){
   const b=await lees(req,MAX_BESTAND),type=soortBestand(b);if(!type)throw fout(415,'Alleen PDF, PNG, JPEG en WebP.');
   const id=randomBytes(16).toString('hex');doe('INSERT INTO bestand VALUES(?,?,?,?)',g.id,id,type,b);return{id};
  }
  const b=/^\/api\/bestanden\/([a-f0-9]{32})$/.exec(pad)?.[1];
  if(b&&m==='DELETE'){doe('DELETE FROM bestand WHERE gebruiker=? AND id=?',g.id,b);return{ok:true}}
  throw fout(404,'Niet gevonden.');
 }

 const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  const pad=(req.url||'/').split('?')[0];
  try{
   if(pad.startsWith('/api/')){res.setHeader('Cache-Control','no-store');const d=JSON.stringify(await api(req,res,pad));res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(d)}
   if(req.method!=='GET'&&req.method!=='HEAD')throw fout(405,'Niet toegestaan.');
   const blob=/^\/_blob\/([a-f0-9]{32})$/.exec(pad)?.[1];
   if(blob){const g=sessie(req),f=g&&q('SELECT type,data FROM bestand WHERE gebruiker=? AND id=?',g.id,blob);if(!f)throw fout(404,'Bestand niet gevonden.');
    res.setHeader('Content-Type',f.type);res.setHeader('Content-Disposition','inline');res.setHeader('Cache-Control','private, no-store');return res.end(f.data)}
   const s=statisch.get(pad);if(!s)throw fout(404,'Niet gevonden.');
   res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
   res.setHeader('Cache-Control','no-cache');res.setHeader('ETag',s.etag);res.setHeader('Vary','Accept-Encoding');
   if(req.headers['if-none-match']===s.etag){res.statusCode=304;return res.end()}
   res.setHeader('Content-Type',s.type);const gz=s.gz&&/\bgzip\b/.test(req.headers['accept-encoding']||'');if(gz)res.setHeader('Content-Encoding','gzip');res.end(gz?s.gz:s.data);
  }catch(e){
   if(!e.status)console.error(e);
   if(res.headersSent)return res.destroy();
   res.statusCode=e.status||500;res.setHeader('Content-Type','application/json; charset=utf-8');if(!req.complete)res.setHeader('Connection','close');
   res.end(JSON.stringify({fout:e.status?e.message:'Er ging iets mis op de server.'}));
  }
 });
 server.on('close',()=>db.close());
 return server;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const poort=+process.env.PORT||3000,db=process.env.DATABASE||join(ROOT,'data','nassau.db');
 if(!existsSync(db))console.log('Nieuwe database: '+db);
 const server=maakServer({db,registratieOpen:process.env.REGISTRATIE==='open'});
 server.listen(poort,process.env.HOST,()=>console.log(`Nassau Boekhouding draait op http://localhost:${poort}`));
 for(const s of['SIGINT','SIGTERM'])process.on(s,()=>{server.close(()=>process.exit(0));server.closeAllConnections()});
}
