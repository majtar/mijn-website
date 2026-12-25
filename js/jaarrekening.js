/* Jaarrekening en btw-aangifte. Alles wordt steeds opnieuw uit de journaalposten berekend, dus elke boeking telt direct mee.
   jaarCijfers en rondAangifte gebruiken geen gegevens van buiten, zodat de test ze los kan draaien (server/jaarrekening.test.mjs). */
const BTWREK=['1500','1650','1660','1670','1680'],isResultaat=k=>k[0]==='4'||k>='8000',isVermogen=k=>k>='0500'&&k<'0700';
const KOSTGROEP=[['41','Huisvestingskosten'],['42','Vervoerskosten'],['43','Kantoorkosten'],['44','Verkoopkosten'],['45','Algemene kosten'],['46','Personeelskosten'],['49','Afschrijvingen']];
const kostGroep=k=>k<'4100'?'Inkoopwaarde':k>='4810'&&k<'4820'?'Rentelasten':(KOSTGROEP.find(g=>k.startsWith(g[0]))||['','Algemene kosten'])[1];
/* j = journaalposten t/m 31-12, bedrag positief = debet. De beginbalans telt als stand aan het begin van het jaar. */
function jaarCijfers(j,y,REK){
 const a=y+'-01-01',b=y+'-12-31',va=y-1+'-01-01',optel=f=>{const s={};for(const x of j)if(f(x))s[x.rek]=(s[x.rek]||0)+x.c;return s},som=(s,f)=>Object.entries(s).reduce((t,[k,c])=>t+(f(k)?c:0),0);
 const nu=optel(x=>x.datum<=b),oud=optel(x=>x.datum<a||x.dagboek==='begin'&&x.datum<=b),jr=optel(x=>x.datum>=a&&x.datum<=b),vj=optel(x=>x.datum>=va&&x.datum<a);
 const A={'Vaste activa':{},'Voorraden en onderhanden werk':{},'Vorderingen':{},'Liquide middelen':{}},P={'Eigen vermogen':{},'Voorzieningen':{},'Langlopende schulden':{},'Kortlopende schulden':{}};
 [nu,oud].forEach((s,i)=>{
  const zet=(zij,groep,naam,c)=>{if(c){const g=zij[groep];(g[naam]??=[0,0])[i]+=zij===A?c:-c}},opTeken=(naam,c,groep='Vorderingen')=>c>0?zet(A,groep,naam,c):zet(P,'Kortlopende schulden',naam,c);
  for(const k of Object.keys(s).sort()){const c=s[k],n=REK[k]||k;
   if(isResultaat(k)||isVermogen(k)||BTWREK.includes(k))continue;
   if(k<'0500')zet(A,'Vaste activa',n,c);else if(k==='0710')zet(A,'Vorderingen',n,c);else if(k<'0800')zet(P,'Voorzieningen',n,c);else if(k<'1000')zet(P,'Langlopende schulden',n,c);
   else if(k<'1200')opTeken(n,c,'Liquide middelen');else if(k>='3000')zet(A,'Voorraden en onderhanden werk',n,c);else opTeken(n,c)}
  opTeken('Omzetbelasting',som(s,k=>BTWREK.includes(k)));
  zet(P,'Eigen vermogen','Eigen vermogen',som(s,k=>isVermogen(k)||isResultaat(k)))});
 const lijst=o=>Object.entries(o).map(([groep,r])=>{const rijen=Object.entries(r).map(([n,v])=>[n,...v]).filter(r=>r[1]||r[2]);return{groep,rijen,tot:[1,2].map(i=>rijen.reduce((t,r)=>t+r[i],0))}}).filter(g=>g.rijen.length);
 const activa=lijst(A),passiva=lijst(P),totaal=l=>[0,1].map(i=>l.reduce((t,g)=>t+g.tot[i],0));
 const paar=(f,t)=>[t*som(jr,f),t*som(vj,f)],omzet=paar(k=>k>='8000'&&k<'8100',-1),overig=paar(k=>k>='8100'&&k<'9000',-1),baten=paar(k=>k>='9000',-1),kost=n=>paar(k=>k[0]==='4'&&kostGroep(k)===n,1);
 const plus=(...l)=>[0,1].map(i=>l.reduce((t,x)=>t+x[i],0)),min=(p,q)=>[p[0]-q[0],p[1]-q[1]];
 const inkoop=kost('Inkoopwaarde'),rente=kost('Rentelasten'),kosten=[...new Set(KOSTGROEP.map(g=>g[1]))].map(n=>[n,...kost(n)]),kt=plus(...kosten.map(k=>k.slice(1)),[0,0]);
 const bruto=min(plus(omzet,overig),inkoop),bedrijf_=min(bruto,kt),resultaat=min(plus(bedrijf_,baten),rente);
 const mut=(f,t=()=>true)=>-j.reduce((s,x)=>s+(x.datum>=a&&x.datum<=b&&x.dagboek!=='begin'&&f(x.rek)&&t(x.c)?x.c:0),0),prive=k=>k>='0600'&&k<'0700';
 const vermogen={begin:-som(oud,k=>isVermogen(k)||isResultaat(k)),resultaat:resultaat[0],stortingen:mut(prive,c=>c<0),opnamen:mut(prive,c=>c>0),overig:mut(k=>k>='0500'&&k<'0600'),eind:-som(nu,k=>isVermogen(k)||isResultaat(k))};
 const priveRek=[...new Set(j.filter(x=>prive(x.rek)).map(x=>x.rek))].sort().map(k=>[k+' '+(REK[k]||''),mut(q=>q===k,c=>c>0),mut(q=>q===k,c=>c<0)]).filter(q=>q[1]||q[2]);
 const spec=f=>Object.keys({...jr,...vj}).filter(f).sort().map(k=>[k+' '+(REK[k]||''),(k[0]==='4'?1:-1)*(jr[k]||0),(k[0]==='4'?1:-1)*(vj[k]||0)]).filter(r=>r[1]||r[2]);
 return{activa,passiva,totA:totaal(activa),totP:totaal(passiva),wv:{omzet,overig,inkoop,bruto,kosten:kosten.filter(k=>k[1]||k[2]),kt,bedrijf:bedrijf_,baten,rente,resultaat},vermogen,priveRek,specO:spec(k=>k>='8000'),specK:spec(k=>k[0]==='4'),nu,oud,jr};
}
/* Kapitaalsvergelijking: winst afgeleid uit bezittingen en schulden, los van de winst-en-verliesrekening */
function kapitaal(c){
 const ev=i=>c.totA[i]-c.passiva.filter(g=>g.groep!=='Eigen vermogen').reduce((t,g)=>t+g.tot[i],0),eind=ev(0),begin=ev(1),v=c.vermogen,winst=eind-begin-v.opnamen-v.stortingen-v.overig;
 return{eind,begin,winst,verschil:winst-c.wv.resultaat[0]};
}
/* Hele euro's, afgerond in het voordeel van de ondernemer */
function rondAangifte(c){
 const heel=(f,x)=>f(x/100)||0,r=c.rijen.map(([k,n,g,b])=>[k,n,heel(Math.trunc,g),b===null?null:heel(Math.floor,b)]),a5=r.reduce((t,x)=>t+(x[3]||0),0),b5=heel(Math.ceil,c.b5);
 return{rijen:r,a5,b5,totaal:a5-b5};
}

/* ---------- Btw ---------- */
const MND=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
let btwTijdvak='',btwVorig=null,jaarY='',jaarVorig=null;
const nlDatum=d=>d.split('-').reverse().join('-');
function tijdvak(k){
 const y=+k.slice(0,4),q=/Q(\d)$/.exec(k),m=/^\d{4}-(\d\d)$/.exec(k),van=q?q[1]*3-2:m?+m[1]:1,tot=q?q[1]*3:m?+m[1]:12,iso=d=>d.toISOString().slice(0,10);
 return{van:iso(new Date(Date.UTC(y,van-1,1))),tot:iso(new Date(Date.UTC(y,tot,0))),uiterlijk:q||m?iso(new Date(Date.UTC(y,tot+1,0))):`${y+1}-03-31`,naam:q?`${q[1]}e kwartaal ${y}`:m?`${MND[van-1]} ${y}`:`jaar ${y}`};
}
function btwCijfers(van,tot){
 const bij=x=>x.datum>=van&&x.datum<=tot,om=omzetBtw().filter(bij),ko=regels.filter(x=>bij(x)&&(x.dagboek==='inkoop'||x.soort==='kosten')),t=(l,f)=>l.reduce((s,x)=>s+f(x),0),nl=x=>!x.bs||x.bs==='nl',ex=x=>x.bedrag-btw(x),posten=[],post=(k,n,l,g,b)=>l.forEach(x=>posten.push({k,n,x,g:g(x),b:b?b(x):null}));
 const v=(k,n,f,b=true)=>{const l=om.filter(f);post(k,n,l,ex,b&&btw);return[k,n,t(l,ex),b?t(l,btw):null]},i=(k,n,bs)=>{const l=ko.filter(x=>x.bs===bs);post(k,n,l,x=>x.bedrag,vl);return[k,n,t(l,x=>x.bedrag),t(l,vl)]},icp={};
 om.filter(x=>x.bs==='icl').forEach(x=>{const k=x.btwnr||x.oms||'Onbekend';icp[k]=(icp[k]||0)+x.bedrag});
 const uit={rijen:[v('1a','Leveringen/diensten belast met hoog tarief (21%)',x=>nl(x)&&x.btw===21),v('1b','Leveringen/diensten belast met laag tarief (9%)',x=>nl(x)&&x.btw===9),['1c','Overige tarieven, behalve 0%',0,0],['1d','Privégebruik',0,0],v('1e','Belast met 0% of niet bij u belast',x=>nl(x)&&x.btw===0||x.bs==='vnl',false),i('2a','Btw naar u verlegd (binnenland)','nlv'),v('3a','Leveringen naar landen buiten de EU',x=>x.bs==='exp',false),v('3b','Leveringen/diensten naar landen binnen de EU',x=>x.bs==='icl',false),['3c','Installatie/afstandsverkopen binnen de EU',0,null],i('4a','Leveringen/diensten uit landen buiten de EU','bui'),i('4b','Leveringen/diensten uit landen binnen de EU','eu')],
  a5:t(om,btw)+t(ko,vl),b5:t(ko,btw)+t(ko,vl),icp,posten};
 post('5b','Voorbelasting',ko.filter(x=>btw(x)||vl(x)),x=>x.bs==='douane'?0:vl(x)?x.bedrag:ex(x),x=>btw(x)+vl(x));return uit;
}
/* Betaling aan of teruggaaf van de Belastingdienst, via bank of kas */
const btwBetaling=x=>{if(!BTWREK.includes(x.rek)||!['bank','kas'].includes(x.dagboek))return false;const b=regels.find(q=>q.id===x.id);return!['omzet','kosten'].includes(b?.soort)||b.rek===x.rek};
function btwSpecificatie(c){
 const d=[];for(const k of [...new Set(c.posten.map(q=>q.k))].sort()){const l=c.posten.filter(q=>q.k===k).sort((a,b)=>a.x.datum.localeCompare(b.x.datum)),som=f=>l.reduce((t,q)=>t+(q[f]||0),0);
  d.push([k+'  '+l[0].n,[],'groep'],...l.map(({x,g,b})=>[[nlDatum(x.datum),x.nr,x.naam||x.oms].filter(Boolean).join('  '),[g,b??'']]),['Totaal '+k,[som('g'),l[0].b===null?'':som('b')],'som'])}
 return d.length?[{nieuw:1},{kop:'Btw-specificatie per factuur'},{kol:['','Grondslag','Btw'],rijen:d},{tekst:'De specificatie is in centen. In de aangifte is per rubriek afgerond op hele euro\'s.'}]:[];
}
const btwSaldo=k=>{const t=tijdvak(k),c=btwCijfers(t.van,t.tot);return c.a5-c.b5};
/* Een kwartaal is ook klaar als alle drie de maanden of het hele jaar zijn aangegeven */
function ingediend(k){
 const l=bedrijf.aangiftes||[],q=/^(\d{4}) Q(\d)$/.exec(k);if(l.includes(k))return true;if(!q)return false;
 return l.includes(q[1])||[2,1,0].every(i=>l.includes(`${q[1]}-${String(q[2]*3-i).padStart(2,'0')}`));
}
async function aangifteGedaan(k,terug){
 const l=(bedrijf.aangiftes||[]).filter(x=>x!==k),b={...bedrijf.aangiftebedrag};delete b[k];if(!terug){l.push(k);b[k]=btwRond(k)}
 return bewaarBedrijf({...bedrijf,aangiftes:l,aangiftebedrag:b});
}
/* Het bedrag zoals het in de aangifte hoort: hele euro's, in centen */
const btwRond=k=>{const t=tijdvak(k);return rondAangifte(btwCijfers(t.van,t.tot)).totaal*100};
/* Verschil tussen de ingediende aangifte en de boekhouding van nu */
const suppletie=k=>bedrijf.aangiftebedrag?.[k]===undefined?0:btwRond(k)-bedrijf.aangiftebedrag[k];
/* Btw-correcties via memoriaal, zoals privégebruik. Verschuiven tussen btw-rekeningen en 1670 (voorgaande jaren) tellen niet mee. */
const btwMemo=y=>regels.filter(x=>x.dagboek==='memoriaal'&&x.datum.startsWith(y)).reduce((s,x)=>{const d=BTWREK.includes(x.debet),c=BTWREK.includes(x.credit);return d===c||(d?x.debet:x.credit)==='1670'?s:s+(d?-x.bedrag:x.bedrag)},0);
function suppletieJaar(y){
 const l=bedrijf.aangiftes||[],vakken=l.includes(y)?[y]:[1,2,3,4].flatMap(q=>{const m=[2,1,0].map(i=>`${y}-${String(q*3-i).padStart(2,'0')}`);return!l.includes(`${y} Q${q}`)&&m.some(k=>l.includes(k))?m:[`${y} Q${q}`]});
 const rijen=vakken.map(k=>{const nu=btwRond(k),gedaan=l.includes(k),a=gedaan?bedrijf.aangiftebedrag?.[k]:undefined;return{k,naam:tijdvak(k).naam,nu,gedaan,aangegeven:a,verschil:a===undefined?0:nu-a}}).filter(r=>r.gedaan||r.nu);
 const memo=Math.trunc(btwMemo(y)/100)*100||0,totaal=rijen.reduce((s,r)=>s+r.verschil,0)+memo,al=bedrijf.suppleties?.[y]||0;
 return{rijen,memo,totaal,al,rest:totaal-al,open:rijen.filter(r=>!r.gedaan),onbekend:rijen.filter(r=>r.gedaan&&r.aangegeven===undefined)};
}
function suppletieAdvies(y,s){
 const l=[],b=eur(Math.abs(s.rest));
 if(!s.rest)l.push(s.rijen.some(r=>r.gedaan)?'Er is op dit moment geen suppletie nodig.':'Er zijn nog geen aangiften als gedaan gemarkeerd. Er is dus nog niets om mee te vergelijken.');
 else if(Math.abs(s.rest)<=100000)l.push(`Verschil ${b} ${s.rest>0?'te betalen':'terug te vragen'}. Tot en met 1.000 euro is geen suppletie nodig: verwerk het in de eerstvolgende btw-aangifte.`);
 else l.push(`Dien een suppletie in: ${b} ${s.rest>0?'te betalen':'terug te vragen'}. Doe dit binnen 8 weken nadat je het verschil hebt ontdekt.`+(s.rest>0?' Wacht met betalen op de naheffingsaanslag.':''));
 if(s.open.length)l.push(`Voorlopig: nog niet aangegeven is ${s.open.map(r=>r.naam).join(', ')}.${s.memo?' De correcties via memoriaal kunnen nog mee in die aangifte. Vul daarna het werkelijk aangegeven bedrag in.':''}`);
 if(s.onbekend.length)l.push(`Vul het aangegeven bedrag nog in voor ${s.onbekend.map(r=>r.naam).join(', ')}.`);
 return l;
}
const boekJaren=()=>[...new Set([vandaag().slice(0,4),...regels.filter(x=>PREFIX[x.dagboek]).map(x=>x.datum.slice(0,4))])].sort().reverse();
function btwLet(k){
 const t=tijdvak(k),l=[],n=regels.filter(x=>x.controle&&x.datum>=t.van&&x.datum<=t.tot).length,vr=regels.filter(x=>x.rek==='2000'&&!x.controle&&!x.delen&&!x.factuur&&['bank','kas'].includes(x.dagboek)&&x.datum>=t.van&&x.datum<=t.tot).length,s=suppletieJaar(k.slice(0,4)).rest?suppletie(k):0;
 if(vandaag()<=t.tot)l.push('Dit tijdvak loopt nog. De cijfers kunnen nog veranderen.');
 if(n)l.push(`${n} document(en) staan op vraagposten. Die btw is nog niet meegeteld. Controleer ze in het Digitaal archief.`);
 if(vr)l.push(`${vr} bankmutatie(s) of kasboeking(en) staan nog op vraagposten.`);
 if(s)l.push(`Sinds de aangifte is het btw-bedrag ${eur(Math.abs(s))} ${s>0?'hoger':'lager'} geworden. De totale suppletie van het jaar staat bij Jaarrekening. Een correctie tot en met 1.000 euro verwerk je in je volgende aangifte.`);
 return l;
}
function btwScherm(){
 const g=$('periode').value;if(g!==btwVorig){btwVorig=g;if(g)btwTijdvak=g}
 if(!btwTijdvak){const q=kwartaal(vandaag()),open=[...new Set([...omzetBtw(),...regels.filter(x=>x.dagboek==='inkoop'||x.soort==='kosten')].map(x=>kwartaal(x.datum)))].filter(x=>x<q&&!ingediend(x)).sort();btwTijdvak=open[0]||q}
 const jaren=[...new Set([...boekJaren(),btwTijdvak.slice(0,4)])].sort().reverse(),k=btwTijdvak,t=tijdvak(k),c=btwCijfers(t.van,t.tot),klaar_=(bedrijf.aangiftes||[]).includes(k),o=v=>`<option value="${v}"${v===k?' selected':''}>${tijdvak(v).naam}</option>`;
 $('inhoud').innerHTML=`<div class="balk">${veld('Tijdvak',`<select id="btwt">${jaren.map(y=>`<optgroup label="${y}">${[1,2,3,4].map(q=>o(y+' Q'+q)).join('')}${MND.map((_,i)=>o(y+'-'+String(i+1).padStart(2,'0'))).join('')}${o(y)}</optgroup>`).join('')}</select>`)}<button class="hoofd" id="btws">Btw-aangifte op scherm</button><button class="hoofd" id="btwp">Btw-aangifte als PDF</button><button id="btwg">${klaar_?'Aangifte heropenen':'Aangifte gedaan'}</button></div>`
  +`<p>${klaar_||ingediend(k)?'✔ Aangifte is gemarkeerd als gedaan.':`Uiterlijk indienen en betalen: <b>${nlDatum(t.uiterlijk)}</b>.`}</p>`+btwLet(k).map(x=>`<p class="min">${esc(x)}</p>`).join('')
  +tabel(['Rubriek','Grondslag','Btw'],c.rijen.filter(r=>r[2]||r[3]||/^1[ab]/.test(r[0])).map(r=>tr(`<span class="breek">${r[0]} ${r[1]}</span>`,r[2],r[3]??'')).join('')+tr('5a Verschuldigde btw','',c.a5)+tr('5b Voorbelasting','',c.b5),tr('Te betalen (min = terug)','',c.a5-c.b5))
  +(Object.keys(c.icp).length?tabel(['Opgaaf ICP: btw-nummer','Bedrag'],Object.entries(c.icp).map(([n,v])=>tr(esc(n),v)).join('')):'')
  +'<p>Btw-stelsel: '+(bedrijf.stelsel==='kas'?'kasstelsel':'factuurstelsel')+'. Niet verwerkt: privégebruik (1d), KOR, OSS (EU-consumenten boven de drempel), beperkte aftrek en memoriaalboekingen.</p>';
 $('btwt').onchange=e=>{btwTijdvak=e.target.value;const p=$('periode');p.value=btwTijdvak;if(p.selectedIndex<0)p.value='';btwVorig=p.value;teken()};
 $('btws').onclick=()=>btwOpScherm(k);$('btwp').onclick=()=>btwPdf(k);$('btwg').onclick=async()=>{if(await aangifteGedaan(k,klaar_))teken()};
}
/* Dezelfde opbouw voor scherm en PDF */
function btwDoc(k){
 const t=tijdvak(k),c=btwCijfers(t.van,t.tot),r=rondAangifte(c),e=n=>n===null?'':n.toLocaleString('nl-NL'),kop={1:'1. Prestaties binnenland',2:'2. Verleggingsregelingen binnenland',3:'3. Prestaties naar of in het buitenland',4:'4. Prestaties vanuit het buitenland aan u verricht'},rijen=[];
 for(const n in kop){rijen.push([kop[n],[],'groep']);r.rijen.filter(x=>x[0][0]===n).forEach(x=>rijen.push([x[0]+'  '+x[1],[e(x[2]),e(x[3])]]))}
 rijen.push(['5. Voorbelasting en eindtotaal',[],'groep'],['5a  Verschuldigde omzetbelasting',['',e(r.a5)]],['5b  Voorbelasting',['',e(r.b5)]],[r.totaal<0?'Terug te vragen':'Te betalen',['',e(Math.abs(r.totaal))],'totaal']);
 const doc=[{tekst:[`Bedrijf: ${bedrijf.naam||'-'}`,`Btw-identificatienummer: ${bedrijf.btwid||'-'}`,`Tijdvak: ${t.naam} (${nlDatum(t.van)} t/m ${nlDatum(t.tot)})`,`Uiterlijk indienen en betalen: ${nlDatum(t.uiterlijk)}`,`Btw-stelsel: ${bedrijf.stelsel==='kas'?'kasstelsel':'factuurstelsel'}`].join('\n')},{kol:['','Omzet','Omzetbelasting'],rijen}];
 if(Object.keys(c.icp).length)doc.push({kop:'Opgaaf ICP (apart indienen)'},{kol:['Btw-nummer afnemer','Bedrag'],rijen:Object.entries(c.icp).map(([n,v])=>[n,[v]])});
 const let_=btwLet(k);if(let_.length)doc.push({kop:'Let op'},{tekst:let_.join('\n')});
 doc.push({tekst:"Bedragen in hele euro's, in jouw voordeel afgerond. Dit is een hulpoverzicht en geen ingediende aangifte. Neem de bedragen over in Mijn Belastingdienst Zakelijk en controleer ze. Niet verwerkt: privégebruik (1d), KOR, OSS, beperkte aftrek en memoriaalboekingen."},...btwSpecificatie(c));
 return doc;
}
function btwOpScherm(k){
 $('aangifte')?.remove();const v=document.createElement('div');v.id='aangifte';v.className='papierlaag';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Btw-aangifte');
 v.innerHTML=`<div class="papier"><div class="balk"><button class="hoofd" data-pdf_>Als PDF</button><button data-dicht>Sluiten</button></div><h2>Btw-aangifte ${esc(tijdvak(k).naam)}</h2>${docHtml(btwDoc(k))}</div>`;
 const sluit=()=>{v.remove();document.removeEventListener('keydown',toets)},toets=e=>{if(e.key==='Escape')sluit()};document.addEventListener('keydown',toets);
 v.querySelector('[data-dicht]').onclick=sluit;v.querySelector('[data-pdf_]').onclick=()=>{sluit();btwPdf(k)};document.body.append(v);v.querySelector('[data-dicht]').focus();
}
const btwPdf=k=>docPdf(`Btw-aangifte ${tijdvak(k).naam}`,'Opgemaakt op '+nlDatum(vandaag()),btwDoc(k),`btw-aangifte-${k.replace(' ','-')}.pdf`);

/* ---------- Document naar scherm en PDF: blokken {kop} {tekst} {kol,rijen:[naam,[bedragen],soort]} {nieuw} ---------- */
const bedragTekst=c=>typeof c==='number'?((c||0)/100).toLocaleString('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:2}):String(c??'');
const docHtml=doc=>doc.map(b=>b.kop?`<h3>${esc(b.kop)}</h3>`:b.tekst?`<p class="regels">${esc(b.tekst)}</p>`:b.rijen?`<div class="schuif"><table class="cijfers"><thead><tr>${b.kol.map(k=>`<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${b.rijen.map(([n,l,s])=>`<tr class="${s||''}"><td${s==='groep'?` colspan="${b.kol.length}"`:''}>${esc(n)}</td>${s==='groep'?'':l.map(x=>`<td class="n${typeof x==='number'&&x<0?' min':''}">${esc(bedragTekst(x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'').join('');
async function docPdf(titel,sub,doc,bestand){
 const meld=t=>$('melding').textContent=t;if(!window.jspdf)return meld('PDF maken is hier niet beschikbaar.');
 const p=new jspdf.jsPDF(),t=(s,x,y,o)=>p.text(s,x,y,o);let y=38;const nieuw_=()=>{p.addPage();y=22},ruimte=n=>{if(y+n>278)nieuw_()};
 try{p.addImage(await logoPng(),'PNG',20,10,62,16.8)}catch(e){}
 p.setFont('helvetica','bold');p.setFontSize(16);for(const r of p.splitTextToSize(titel,170)){t(r,20,y);y+=7}p.setFont('helvetica','normal');p.setFontSize(10);t(sub,20,y);y+=9;
 for(const b of doc){
  if(b.nieuw){if(y>40)nieuw_();continue}
  if(b.kop){ruimte(24);y+=4;p.setFont('helvetica','bold');p.setFontSize(12);t(b.kop,20,y);p.setFontSize(10);p.setFont('helvetica','normal');y+=7;continue}
  if(b.tekst){for(const r of p.splitTextToSize(b.tekst,170)){ruimte(5);t(r,20,y);y+=5}y+=3;continue}
  const n=b.kol.length-1,br=n>4?23:n>2?26:32,x=i=>190-(n-1-i)*br,vak=170-n*br-2,kop=()=>{p.setFontSize(8.5);p.setTextColor(90);b.kol.forEach((k,i)=>i?t(k,x(i-1),y,{align:'right'}):t(k,20,y));p.setTextColor(0);p.setFontSize(10);p.line(20,y+1.5,190,y+1.5);y+=6.5};
  ruimte(20);kop();
  for(const[naam,l,s]of b.rijen){const r=p.splitTextToSize(String(naam),s==='groep'?170:vak);if(y+r.length*5>278){nieuw_();kop()}
   if(s==='groep')y+=2;p.setFont('helvetica',s?'bold':'normal');if(s==='som'||s==='totaal')p.line(190-n*br+4,y-4,190,y-4);t(r,20,y);if(s!=='groep')l.forEach((c,i)=>t(bedragTekst(c),x(i),y,{align:'right'}));y+=r.length*5+(s==='totaal'?3:.6)}
  p.setFont('helvetica','normal');y+=4}
 const m=p.getNumberOfPages();p.setFontSize(8);p.setTextColor(110);for(let i=1;i<=m;i++){p.setPage(i);t(`${bedrijf.naam||''}  ${titel}`.trim().slice(0,110),20,290);t(`${i} / ${m}`,190,290,{align:'right'})}
 await toonPdf(p,bestand);
}

/* ---------- Jaarrekening ---------- */
const jaarWerk=y=>bedrijf.jaarwerk?.[y]||{};
const bewaarJaar=(y,o)=>bewaarBedrijf({...bedrijf,jaarwerk:{...bedrijf.jaarwerk,[y]:{...jaarWerk(y),...o}}});
/* Openstaande bedragen zoals ze op de datum waren, zonder latere betalingen */
function opDatum(tot,f){const alles=regels;try{regels=alles.filter(x=>!PREFIX[x.dagboek]||x.datum<=tot);return f()}finally{regels=alles}}
const openstaand=(d,tot)=>opDatum(tot,()=>regels.filter(x=>x.dagboek===d).map(x=>({x,open:openBedrag(x)})).filter(o=>o.open).sort((a,b)=>a.x.datum.localeCompare(b.x.datum)));
function activaStaat(y){
 const eind=y+'-12-31',begin=y-1+'-12-31';
 return regels.filter(x=>x.dagboek==='activa'&&x.datum<=eind).sort((a,b)=>a.datum.localeCompare(b.datum)).map(x=>{const n=afschr(x,eind),o=x.datum<=begin?afschr(x,begin):0;return[x.naam,[x.datum<=begin?x.bedrag-o:0,x.datum>begin?x.bedrag:0,-(n-o),x.bedrag-n]]});
}
const HANDWERK=[['voorraad','Voorraad en onderhanden werk opgenomen','Tel de voorraad en het werk dat nog niet is gefactureerd. Boek het verschil via Memoriaal. Niet van toepassing? Vink dan ook af.','memoriaal'],['overloop','Nog te ontvangen en te betalen bedragen geboekt','Denk aan facturen die in januari komen maar over dit jaar gaan, en aan vooruitbetaalde kosten.','memoriaal'],['prive','Privégebruik verwerkt','Auto, telefoon, werkruimte en zelf gebruikte goederen, ook voor de btw.','memoriaal'],['oninbaar','Oude debiteuren beoordeeld','Boek oninbare facturen af en vraag de btw terug als dat mag.','open']];
/* Controlelijst. status: ok, doen of later (kan pas na 31-12) */
function jaarPunten(y,c){
 const l=[],w=jaarWerk(y),eind=y+'-12-31',voorbij=vandaag()>eind,s=k=>c.nu[k]||0,punt=(goed,titel,uitleg,naar,x={})=>l.push({status:goed?'ok':x.later?'later':'doen',titel,uitleg:goed&&!x.houd?'':uitleg,naar,...x}),euro=n=>eur(Math.abs(n));
 punt(c.totA[0]===c.totP[0],'Balans is in evenwicht',`Verschil ${euro(c.totA[0]-c.totP[0])}. Controleer de kolommenbalans.`,'kolommen');
 {const k=kapitaal(c);punt(!k.verschil,'Kapitaalsvergelijking sluit aan op de winst',`Verschil ${euro(k.verschil)}. Controleer de kolommenbalans.`,'kolommen')}
 const inJaar=x=>x.datum<=eind,ctl=regels.filter(x=>x.controle&&inJaar(x)).length,los=regels.filter(x=>x.dagboek==='inbox'&&!boekingVan(x)&&(/^\d{4}-\d\d-\d\d$/.test(x.gelezen?.datum||'')?x.gelezen.datum:x.datum)<=eind).length;
 punt(!ctl&&!los,'Alle documenten verwerkt',`${ctl} op vraagposten, ${los} nog niet geboekt.`,'inbox');
 const vr=regels.filter(x=>x.rek==='2000'&&!x.controle&&!x.delen&&!x.factuur&&inJaar(x)).length;punt(!vr&&(!s('2000')||ctl),'Vraagposten staan op nul',vr?`${vr} boeking(en) nog verwerken.`:`Saldo ${euro(s('2000'))}.`,'bank');
 punt(!s('1200'),'Kruisposten staan op nul',`Saldo ${euro(s('1200'))}. Vaak ontbreekt één kant van een overboeking.`,'kaart');
 punt(s('1000')>=0&&s('1010')>=0,'Kas is niet negatief',`Saldo ${eur(Math.min(s('1000'),s('1010')))}.`,'kas');
 for(const k of CODES.filter(k=>k>='1100'&&k<'1200'&&(k in c.nu||k==='1100'))){const v=w.bank?.[k],goed=v!==undefined&&v===s(k);punt(goed,`${esc(REK[k])} (${k}) klopt met het afschrift van 31-12`,`Volgens de boekhouding ${eur(s(k))}.`+(v!==undefined&&!goed?` Verschil ${euro(v-s(k))}.`:''),'bank',{bank:k,later:!voorbij&&v===undefined,houd:true})}
 for(const[d,k,n]of[['verkoop','1300','Debiteuren'],['inkoop','1600','Crediteuren']]){const o=openstaand(d,eind).reduce((t,q)=>t+q.open,0),v=(k==='1300'?1:-1)*s(k)-o;punt(!v,`${n} sluiten aan op de openstaande facturen`,`Verschil ${euro(v)}. Koppel betalingen aan facturen, of controleer de beginbalans.`,'open')}
 const boek=activaStaat(y).reduce((t,r)=>t+r[1][3],0),gb=Object.entries(c.nu).reduce((t,[k,v])=>t+(k<'0300'?v:0),0);punt(boek===gb,'Vaste activa sluiten aan op het grootboek',`Verschil ${euro(gb-boek)}. Voeg elke investering toe bij Vaste activa.`,'activa');
 const alles=[...omzetBtw(),...regels.filter(x=>x.dagboek==='inkoop'||x.soort==='kosten')],kw=[...new Set(alles.filter(x=>x.datum.startsWith(y)).map(x=>kwartaal(x.datum)))].sort(),open=kw.filter(k=>!ingediend(k)),nu_=open.filter(k=>vandaag()>tijdvak(k).tot);
 punt(!open.length&&kw.length,'Btw-aangiften gedaan',open.length?'Nog te doen: '+open.map(k=>'Q'+k.slice(-1)).join(', ')+'.':'Nog geen btw geboekt.','btw',{later:!nu_.length});
 const sup=suppletieJaar(y);punt(!sup.rest&&!sup.onbekend.length,'Suppletie btw',suppletieAdvies(y,sup).join(' '),'btw',{sup,houd:true});
 if(bedrijf.stelsel!=='kas'){const b=btwCijfers(y+'-01-01',eind),v=-j_som(y,BTWREK)-(b.a5-b.b5);punt(!v,'Btw in het grootboek sluit aan op de facturen',`Verschil ${euro(v)}. Controleer de btw-rekeningen op de grootboekkaart.`,'kaart')}
 for(const[k,t,u,n]of HANDWERK)punt(!!w.klaar?.[k],t,u,n,{hand:k,later:!voorbij&&!w.klaar?.[k],houd:true});
 return l;
}
const j_som=(y,ks)=>journaal(y+'-12-31').reduce((s,x)=>s+(x.dagboek!=='begin'&&x.datum>=y+'-01-01'&&x.datum<=y+'-12-31'&&ks.includes(x.rek)&&x.dagboek!=='memoriaal'&&!btwBetaling(x)?x.c:0),0);
function jaarStand(y){const c=jaarCijfers(journaal(y+'-12-31'),y,REK),p=jaarPunten(y,c);return{c,p,ok:p.filter(x=>x.status==='ok').length}}
/* Btw per kwartaal en de aansluiting met de post omzetbelasting op de balans */
function jaarBtw(y,c){
 const q=[1,2,3,4].map(n=>{const t=tijdvak(`${y} Q${n}`);return btwCijfers(t.van,t.tot)}),rij=(naam,f,s)=>{const l=q.map(f);return[naam,[...l,l.reduce((a,b)=>a+b,0)],s]},rub=(i)=>q[0].rijen.map((r,n)=>rij(r[0]+' '+({'1a':'Omzet 21%','1b':'Omzet 9%','1e':'0% of verlegd','2a':'Naar mij verlegd','3a':'Uitvoer buiten EU','3b':'Verkoop binnen EU','4a':'Inkoop buiten EU','4b':'Inkoop binnen EU'}[r[0]]||r[1]),x=>x.rijen[n][i]||0)).filter(r=>r[1].some(Boolean));
 const kol=['','Q1','Q2','Q3','Q4',y],omzet=rub(2),bt=rub(3),saldo=q.reduce((t,x)=>t+x.a5-x.b5,0);
 const stand=s=>-BTWREK.reduce((t,k)=>t+(s[k]||0),0),begin=stand(c.oud),eind=stand(c.nu),betaald=-journaal(y+'-12-31').reduce((t,x)=>t+(x.datum>=y+'-01-01'&&x.datum<=y+'-12-31'&&btwBetaling(x)?x.c:0),0),rest=eind-begin-saldo-betaald;
 return[{kop:'Btw-specificatie'},{kol,rijen:[['Grondslag',[],'groep'],...omzet,['Btw',[],'groep'],...bt,rij('Verschuldigd (5a)',x=>x.a5,'som'),rij('Voorbelasting (5b)',x=>-x.b5||0),rij('Te betalen',x=>x.a5-x.b5,'totaal')]},
  {kop:'Aansluiting btw met de balans'},{kol:['',y],rijen:[['Btw-schuld begin van het jaar',[begin]],['Btw volgens de aangiften van dit jaar',[saldo]],['Betaald aan (min) of ontvangen van de Belastingdienst',[betaald]],...(rest?[[bedrijf.stelsel==='kas'?'Btw op nog niet ontvangen facturen en overige verschillen':'Overige boekingen (memoriaal)',[rest]]]:[]),['Btw op de balans per 31 december (min = te vorderen)',[eind],'totaal']]},...suppletieDoc(y)];
}
function suppletieDoc(y){
 const s=suppletieJaar(y),rij=[...s.rijen.map(r=>[r.naam,[r.nu,r.gedaan?r.aangegeven??'onbekend':'nog niet',r.aangegeven===undefined?'':r.verschil]]),...(s.memo?[['Btw-correcties via memoriaal, zoals privégebruik',['','',s.memo]]]:[]),...(s.al?[['Totaal verschil',['','',s.totaal],'som'],['Af: al ingediende suppletie',['','',-s.al]]]:[]),[s.rest<0?'Suppletie: terug te vragen':'Suppletie: te betalen',['','',Math.abs(s.rest)],'totaal']];
 return[{kop:`Suppletieaangifte btw ${y}`},{kol:['','Boekhouding','Aangegeven','Verschil'],rijen:rij},{tekst:suppletieAdvies(y,s).join('\n')+'\nHet verschil zit al in de post omzetbelasting op de balans. De bedragen zijn in hele euro\'s, zoals in de aangifte.'}];
}
function jaarDoc(y,c){
 const v=y-1+'',begin=regels.some(x=>x.dagboek==='begin'&&x.datum.startsWith(y)),kol=['',`31-12-${y}`,begin?`01-01-${y}`:`31-12-${v}`],wk=['',y,v],w=c.wv,d=[],eind=y+'-12-31',nul=(r)=>r[0]||r[1];
 const balans=(l,tot,naam)=>({kol,rijen:[...l.flatMap(g=>[[g.groep,[],'groep'],...g.rijen.map(r=>[r[0],r.slice(1)]),...(g.rijen.length>1?[['Totaal '+g.groep.toLowerCase(),g.tot,'som']]:[])]),['Totaal '+naam,tot,'totaal']]});
 d.push({kop:`Balans per 31 december ${y}: activa`},balans(c.activa,c.totA,'activa'),{kop:`Balans per 31 december ${y}: passiva`},balans(c.passiva,c.totP,'passiva'),{nieuw:1});
 d.push({kop:`Winst-en-verliesrekening ${y}`},{kol:wk,rijen:[['Netto-omzet',w.omzet],...(nul(w.overig)?[['Overige opbrengsten',w.overig]]:[]),['Inkoopwaarde van de omzet',w.inkoop.map(x=>-x||0)],['Brutomarge',w.bruto,'som'],...w.kosten.map(k=>[k[0],k.slice(1)]),['Totaal bedrijfskosten',w.kt,'som'],['Bedrijfsresultaat',w.bedrijf,'som'],...(nul(w.baten)?[['Financiële baten',w.baten]]:[]),...(nul(w.rente)?[['Rentelasten',w.rente.map(x=>-x||0)]]:[]),['Resultaat',w.resultaat,'totaal']]});
 const e=c.vermogen;d.push({kop:'Verloop eigen vermogen'},{kol:['',y],rijen:[['Eigen vermogen begin van het jaar',[e.begin]],['Resultaat boekjaar',[e.resultaat]],['Privéstortingen',[e.stortingen]],['Privéopnamen',[e.opnamen]],...(e.overig?[['Overige mutaties',[e.overig]]]:[]),['Eigen vermogen 31 december',[e.eind],'totaal']]});
 const kv=kapitaal(c);d.push({kop:'Kapitaalsvergelijking'},{kol:['',y],rijen:[['Eigen vermogen 31 december (bezittingen min schulden)',[kv.eind]],['Af: eigen vermogen begin van het jaar',[-kv.begin||0]],['Toename van het vermogen',[kv.eind-kv.begin],'som'],...c.priveRek.filter(r=>r[1]).map(r=>['Bij: opname '+r[0],[-r[1]]]),...c.priveRek.filter(r=>r[2]).map(r=>['Af: storting '+r[0],[-r[2]]]),...(e.overig?[['Overige mutaties eigen vermogen',[-e.overig]]]:[]),['Winst volgens de kapitaalsvergelijking',[kv.winst],'som'],['Winst volgens de winst-en-verliesrekening',[w.resultaat[0]]],['Verschil (moet nul zijn)',[kv.verschil],'totaal']]});
 const pct=(a,b)=>b?(100*a/b).toLocaleString('nl-NL',{maximumFractionDigits:1})+'%':'-',vlot=c.activa.filter(g=>g.groep!=='Vaste activa').reduce((t,g)=>t+g.tot[0],0),kort=c.passiva.find(g=>g.groep==='Kortlopende schulden')?.tot[0]||0;
 d.push({kop:'Kerncijfers'},{kol:['',y],rijen:[['Brutomarge in % van de opbrengsten',[pct(w.bruto[0],w.omzet[0]+w.overig[0])]],['Resultaat in % van de opbrengsten',[pct(w.resultaat[0],w.omzet[0]+w.overig[0])]],['Solvabiliteit (eigen vermogen / balanstotaal)',[pct(e.eind,c.totP[0])]],['Werkkapitaal (vlottende activa min kortlopende schulden)',[vlot-kort]]]},{nieuw:1});
 d.push({kop:'Grondslagen'},{tekst:`Deze jaarrekening is opgesteld uit de administratie van ${bedrijf.naam||'de onderneming'}${bedrijf.kvk?` (KvK ${bedrijf.kvk})`:''}. Vaste activa staan tegen aanschafprijs min lineaire afschrijving. Vorderingen, schulden en liquide middelen staan tegen nominale waarde. Omzet en kosten horen bij het jaar waarop ze betrekking hebben. Alle bedragen zijn in euro's. Er is geen accountantscontrole toegepast.`});
 const tk=String(jaarWerk(y).tekst||'').trim();if(tk)d.push({kop:'Toelichting'},{tekst:tk});
 const st=activaStaat(y),som=i=>st.reduce((t,r)=>t+r[1][i],0);if(st.length)d.push({kop:'Verloop vaste activa'},{kol:['','Begin','Investering','Afschrijving','Eind'],rijen:[...st,['Totaal',[0,1,2,3].map(som),'totaal']]});
 for(const[dg,t]of[['verkoop','Debiteuren'],['inkoop','Crediteuren']]){const o=openstaand(dg,eind);if(o.length)d.push({kop:`${t} per 31 december`},{kol:['','Open'],rijen:[...o.map(({x,open})=>[`${nlDatum(x.datum)}  ${x.nr||''}  ${x.naam||''}`,[open]]),['Totaal',[o.reduce((s,q)=>s+q.open,0)],'totaal']]})}
 d.push({nieuw:1},...jaarBtw(y,c));
 const spec=(t,l)=>l.length&&d.push({kop:t},{kol:wk,rijen:[...l.map(r=>[r[0],r.slice(1)]),['Totaal',[1,2].map(i=>l.reduce((s,r)=>s+r[i],0)),'totaal']]});spec('Specificatie opbrengsten',c.specO);spec('Specificatie kosten',c.specK);
 d.push({kop:'Fiscale winst (indicatie)'},{kol:['',y],rijen:fiscaal(y).regels.map((r,i,a)=>[r[0],[r[1]],i===a.length-1?'totaal':''])});
 return d;
}
function jaarrekening(){
 const g=$('periode').value;if(g!==jaarVorig){jaarVorig=g;if(g)jaarY=g.slice(0,4)}
 const jaren=boekJaren(),dit=vandaag().slice(0,4),vor=dit-1+'';if(!jaren.includes(jaarY))jaarY=jaren.includes(vor)&&!dicht(vor)&&vandaag().slice(5,7)<'07'?vor:dit;
 const y=jaarY,af=dicht(y),{c,p,ok}=jaarStand(y),w=jaarWerk(y),doen=p.filter(x=>x.status==='doen').length,later=p.length-ok-doen,laatste=regels.filter(x=>PREFIX[x.dagboek]&&x.datum.startsWith(y)),dis=af?' disabled':'';
 const stand=af?'Definitief: boekjaar is afgesloten':doen?`Concept: nog ${doen} ${doen===1?'punt':'punten'} te doen`:later?`Bij tot vandaag. Na 31-12 nog ${later} ${later===1?'punt':'punten'}`:'Klaar om af te sluiten',titel=`Jaarrekening ${y} ${bedrijf.naam||''}`.trim(),sub=`${af?'Definitief':'Concept'}, opgemaakt op ${nlDatum(vandaag())}, bedragen in euro's`,volg={doen:0,later:1,ok:2};
 $('inhoud').innerHTML=`<div class="balk">${veld('Boekjaar',`<select id="jry">${jaren.map(j=>`<option${j===y?' selected':''}>${j}</option>`).join('')}</select>`)}<button class="hoofd" id="jrp">Jaarrekening als PDF</button><button data-tab="afsluiten">Jaarafsluiting</button></div>
 <div class="stand"><b>${stand}</b><progress max="${p.length}" value="${ok}" aria-label="Voortgang"></progress><small>${ok} van ${p.length} controles in orde. Bijgewerkt met ${laatste.length} boekingen, inclusief afschrijving en transitorische posten t/m 31-12-${y}.</small></div>
 <details class="lijst"${doen?' open':''}><summary>Controlelijst voor 31-12</summary><ul>${p.slice().sort((a,b)=>volg[a.status]-volg[b.status]).map(x=>`<li class="${x.status}"><span class="lab ${x.status==='ok'?'':x.status==='doen'?'rood':'warn'}">${{ok:'In orde',doen:'Te doen',later:'Na 31-12'}[x.status]}</span><div><b>${x.titel}</b>${x.uitleg?`<br><small>${esc(x.uitleg)}</small>`:''}${x.bank?`<label class="afs">Saldo volgens afschrift<input data-bank="${x.bank}" inputmode="decimal" value="${w.bank?.[x.bank]!==undefined?komma(w.bank[x.bank]):''}"${dis}></label>`:''}${x.sup?`<div class="sup">${x.sup.rijen.filter(q=>q.gedaan).map(q=>`<label class="afs">Aangegeven ${esc(q.naam)}<input data-sup="${q.k}" inputmode="text" value="${q.aangegeven===undefined?'':komma(q.aangegeven)}"></label>`).join('')}<label class="afs">Al ingediende suppletie<input data-supal inputmode="text" value="${x.sup.al?komma(x.sup.al):''}"></label></div><small>Terug te vragen bedragen vul je in met een min.</small>`:''}${x.hand?`<label class="vink"><input type="checkbox" data-hand="${x.hand}"${x.status==='ok'?' checked':''}${dis}> Gedaan of niet van toepassing</label>`:''}</div>${x.status==='ok'?'':`<button data-naar="${x.naar}">Openen</button>`}</li>`).join('')}</ul></details>
 <div class="papier"><h2>${esc(titel)}</h2><small>${sub}</small>${docHtml(jaarDoc(y,c))}</div>
 <form data-geen>${veld('Eigen toelichting in de jaarrekening (optioneel)',`<textarea id="jrt" rows="4" style="width:100%"${dis}>${esc(w.tekst)}</textarea>`)}</form>`;
 $('jry').onchange=e=>{jaarY=e.target.value;const s=$('periode');if(s.value){s.value=jaarY;if(s.selectedIndex<0)s.value='';jaarVorig=s.value}teken()};
 $('jrp').onclick=()=>docPdf(titel,sub,jaarDoc(y,jaarStand(y).c),`jaarrekening-${y}${af?'':'-concept'}.pdf`);
 const naMeld=async(o,t)=>{const s=scrollY;if(await bewaarJaar(y,o)){teken();scrollTo(0,s);$('melding').textContent=t}};
 $('jrt').onchange=e=>naMeld({tekst:e.target.value},'Toelichting opgeslagen.');
 $('inhoud').querySelectorAll('[data-hand]').forEach(b=>b.onchange=()=>naMeld({klaar:{...w.klaar,[b.dataset.hand]:b.checked}},'Controlelijst bijgewerkt.'));
 $('inhoud').querySelectorAll('[data-bank]').forEach(b=>b.onchange=()=>{const v=b.value.trim()?cent(b.value):undefined;if(v===null){$('melding').textContent='Vul een geldig bedrag in.';return}const n={...w.bank};if(v===undefined)delete n[b.dataset.bank];else n[b.dataset.bank]=v;naMeld({bank:n},'Banksaldo opgeslagen.')});
 $('inhoud').querySelectorAll('[data-sup],[data-supal]').forEach(b=>b.onchange=async()=>{const v=b.value.trim()?cent(b.value):undefined;if(v===null){$('melding').textContent='Vul een geldig bedrag in.';return}
  const veld_=b.dataset.sup?'aangiftebedrag':'suppleties',n={...bedrijf[veld_]},k=b.dataset.sup||y;if(v===undefined)delete n[k];else n[k]=v;const s=scrollY;if(await bewaarBedrijf({...bedrijf,[veld_]:n})){teken();scrollTo(0,s);$('melding').textContent='Suppletie opnieuw berekend.'}});
 $('inhoud').querySelectorAll('[data-naar]').forEach(b=>b.onclick=()=>{const k=b.dataset.naar;if(k==='btw'){btwTijdvak='';btwVorig=null}tab=k;bewerk=null;formOpen='';bankModus='';if(k==='kaart')kaartRek='1200';teken();scrollTo(0,0)});
}
