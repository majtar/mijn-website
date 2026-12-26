/* Koppeling met de Node-server: account, opslag en documenten. Wordt alleen gebruikt als NASSAU_SERVER aan staat.
   Gebruikt de hulpfuncties uit app.js ($, veld, open_, ...), die geladen zijn voordat serverStart wordt aangeroepen. */
let serverVersie=0,wachtrij=Promise.resolve();
function banner(tekst){
 if(document.getElementById('banner'))return;
 const b=document.createElement('div');b.id='banner';b.setAttribute('role','alert');b.innerHTML='<span></span><button class="hoofd" type="button">Herladen</button>';
 b.firstChild.textContent=tekst;b.lastChild.onclick=()=>location.reload();document.body.append(b);
}
async function api(methode,pad,body,kop={}){
 const r=await fetch(pad,{method:methode,headers:{'X-Nassau':'1',...(body&&!(body instanceof Blob)?{'Content-Type':'application/json'}:{}),...kop},body:body instanceof Blob?body:body&&JSON.stringify(body)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(Error(data.fout||'De server gaf een fout. Probeer het later opnieuw.'),{status:r.status});
 return data;
}
/* Wijzigingen gaan één voor één. Het versienummer voorkomt dat twee apparaten elkaars boekingen overschrijven. */
function wijzig(methode,id,body){
 const p=wachtrij.then(async()=>{
  try{serverVersie=(await api(methode,'api/regels/'+encodeURIComponent(id),body,{'X-Versie':String(serverVersie)})).versie}
  catch(e){
   if(e.status===409)banner('De administratie is intussen elders gewijzigd. Herlaad en voer je laatste wijziging opnieuw in.');
   else if(e.status===401)banner('Je sessie is verlopen. Herlaad en log opnieuw in.');
   throw e}
 });
 wachtrij=p.catch(()=>{});return p;
}
const serverCol={doc:id=>({set:r=>wijzig('PUT',id,r),delete:()=>wijzig('DELETE',id)})};
const serverArchief={get:async id=>{const r=await fetch('_blob/'+encodeURIComponent(id));return r.ok?r.blob():null},upload:f=>api('POST','api/bestanden',f),delete:id=>api('DELETE','api/bestanden/'+encodeURIComponent(id))};
async function serverStart(){
 dl=lokaalDl;$('csv').hidden=false;
 try{const ik=await api('GET','api/ik');ik.email?await serverLaden():toonLanding(ik.registratie)}
 catch(e){$('slot').textContent='Geen verbinding met de server. ';const b=document.createElement('button');b.textContent='Opnieuw proberen';b.onclick=()=>location.reload();$('slot').append(b)}
}
async function serverLaden(){
 const d=await api('GET','api/regels');serverVersie=d.versie;col=serverCol;assets=serverArchief;verdeel(d.regels);
 await nummerAlles();klaar=true;$('melding').textContent='Opgeslagen in je account.';open_();
}
async function uitloggen(){try{await wachtrij;await api('POST','api/uitloggen')}catch(e){if(e.status!==401){$('melding').textContent='Uitloggen lukte niet. Probeer het opnieuw.';return}}location.reload()}
function toonAccount(soort,registratie){
 const login=soort==='login',herstel=soort==='herstel',ww=(t,n)=>veld(t,`<input name="${n}" type="password" required minlength="${login?1:10}" maxlength="200" autocomplete="${login?'current':'new'}-password">`);
 $('slot').innerHTML=`<form id="login"><h1>${{login:'Inloggen',nieuw:'Registreren',herstel:'Nieuw wachtwoord'}[soort]}</h1>${veld('E-mail','<input name="email" type="email" required autocomplete="username">')}${herstel?veld('Herstelcode','<input name="code" required autocomplete="off">'):''}${ww(login?'Wachtwoord':'Kies een wachtwoord (min. 10 tekens)','wachtwoord')}${login?'':ww('Herhaal wachtwoord','ww2')}<button class="hoofd">${{login:'Inloggen',nieuw:'Account maken',herstel:'Wachtwoord instellen'}[soort]}</button><p id="fout" class="min" role="alert"></p>${login?'<button type="button" data-naar="herstel">Wachtwoord vergeten</button>':'<button type="button" data-naar="login">Naar inloggen</button>'}${registratie&&soort!=='nieuw'?'<button type="button" data-naar="nieuw">Account maken</button>':''}<button type="button" data-landing>Terug naar de voorpagina</button></form>`;
 $('slot').querySelectorAll('[data-naar]').forEach(b=>b.onclick=()=>toonAccount(b.dataset.naar,registratie));
 $('login').onsubmit=async e=>{e.preventDefault();e.stopPropagation();const f=Object.fromEntries(new FormData(e.target)),knop=e.target.querySelector('.hoofd'),fout=t=>{knop.disabled=false;if($('fout'))$('fout').textContent=t};
  if(!login&&f.wachtwoord!==f.ww2)return fout('De wachtwoorden zijn niet gelijk.');
  delete f.ww2;knop.disabled=true;
  try{const r=await api('POST','api/'+{login:'inloggen',nieuw:'registreren',herstel:'herstellen'}[soort],f);r.code?toonCode(r.code):await serverLaden()}catch(err){fout(err.message)}};
}
function toonCode(code){
 $('slot').innerHTML='<form><h1>Bewaar je herstelcode</h1><p><strong></strong></p><p>Je ziet deze code maar één keer. Je hebt hem nodig als je je wachtwoord vergeet.</p><button type="button" class="hoofd" id="verder">Ik heb de code bewaard</button></form>';
 $('slot').querySelector('strong').textContent=code;$('verder').onclick=()=>serverLaden().catch(()=>location.reload());
}
