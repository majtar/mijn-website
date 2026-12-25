/* Autopilot: factuurtekst uitlezen, controleren, boeken of op Vraagposten zetten.
   leesFactuur gebruikt geen gegevens van buiten, zodat de test hem los kan draaien (server/autopilot.test.mjs). */
const kaal_=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const MAANDEN=['jan','feb','maa','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const TREFWOORDEN=[[/telecom|\bkpn\b|odido|vodafone|ziggo|t-mobile|simyo/i,'4310'],[/\bshell\b|\besso\b|\bbp\b|\btinq\b|\btango\b|totalenergies|tankstation|brandstof|fastned/i,'4200'],[/\bns\b|ns groep|ov-chip|parkeer|parkeren|q-park|parkbee|yellowbrick/i,'4240'],[/hosting|domeinna|transip|website/i,'4410'],[/software|adobe|microsoft|licentie|\bsaas\b/i,'4320'],[/postnl|\bdhl\b|drukwerk|drukkerij/i,'4330'],[/kantoor|papier|toner/i,'4300'],[/verzeker/i,'4520'],[/energie|eneco|vattenfall|essent|greenchoice|waterbedrijf/i,'4110'],[/restaurant|caf[eé]\b|horeca|lunchroom|eetcafe|brasserie|hotel/i,'4440'],[/accountant|administratiekantoor|boekhoud/i,'4510'],[/bouwmarkt|\bgamma\b|praxis|hornbach|gereedschap/i,'4345'],[/verhuur|\bhuur\b/i,'4100'],[/advertentie|reclame|marketing/i,'4400']];
const GEEN_NAAM=/^(sales)?(factuur|invoice|rekening|bon|kassabon|creditnota|kopie|origineel|datum|pagina|page|aan|klant|geachte|beste|welkom|bedankt|tel|telefoon|e-?mail|www|http|btw|kvk|iban|adres|postbus|bezoekadres|factuurnummer|factuurdatum|debiteur)\b/i;

function leesFactuur(t,ctx={}){
 const lijn=t.split('\n').map(x=>x.trim()).filter(Boolean),plat=t.replace(/\s+/g,''),twijfel=[],alles=kaal_(t);
 // Bedragen in centen: 1.234,56; zonder zulke bedragen ook 1,234.56
 const NL='-?\\d{1,3}(?:\\.\\d{3})+,\\d{2}|-?\\d+,\\d{2}',EN='-?\\d{1,3}(?:,\\d{3})+\\.\\d{2}|-?\\d+\\.\\d{2}',nl=new RegExp('(?<![\\d.,])(?:'+NL+')(?![\\d%]|\\s*%)').test(t),AMT=nl?NL:EN;
 const cent_=s=>Math.round(Number(nl?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,''))*100);
 const bedragen=[...new Set([...t.matchAll(new RegExp('(?<![\\d.,])(?:'+AMT+')(?![\\d%]|[.,]\\d|\\s*%)','g'))].map(m=>Math.abs(cent_(m[0]))))].filter(Boolean).sort((a,b)=>b-a);
 const bij=label=>[...new Set([...t.matchAll(new RegExp('(?<![a-z])(?:'+label+')\\s*:?\\s*(?:EUR|€)?\\s*('+AMT+')(?!\\d|\\s*%)','gi'))].map(m=>Math.abs(cent_(m[1]))))];
 const sterk=bij('totaal(?:bedrag)?\\s*(?:inclusief|incl\\.?)\\s*(?:btw)?|(?:totaal\\s+)?te\\s+(?:betalen|voldoen)(?:\\s+bedrag)?|total\\s+due|amount\\s+due'),zwak=bij('totaalbedrag|totaal|total');
 // Rekenkundige controle: totaal = bedrag zonder btw + btw, en alle drie staan op de factuur
 let som=null;for(const T of bedragen){for(const p of[21,9]){const V=bedragen.find(v=>Math.abs(v-T*p/(100+p))<=2&&bedragen.includes(T-v));if(V){som={T,p,V};break}}if(som)break}
 let bedrag=sterk[0]??(som?som.T:zwak.length?Math.max(...zwak):null);
 if(sterk.length>1||som&&bedrag!==som.T&&sterk.length)twijfel.push('Totaalbedrag niet zeker');
 if(som&&bedrag!==som.T)som=null;
 const tarieven=[...new Set([...t.matchAll(/(?:btw|vat)\D{0,6}?(21|9|0)(?:[.,]0+)?\s?%|(?<![\d.,])(21|9|0)(?:[.,]0+)?\s?%\s*(?:btw|vat|over)/gi)].map(x=>+(x[1]??x[2])))];
 const vrij=/vrijgesteld|vrij van btw/i.test(t),verlegd=/verlegd|reverse charge/i.test(t);
 let btw=som?som.p:tarieven.length===1?tarieven[0]:!tarieven.length&&vrij?0:-1;const meer=!som&&tarieven.filter(Boolean).length>1;
 if(verlegd){btw=-1;twijfel.push('Btw verlegd, kies de btw-soort')}
 else if(!som&&btw>0)twijfel.push('Btw-bedrag past niet bij het totaal');
 // Datum
 const D='(\\d{4})-(\\d\\d)-(\\d\\d)|(\\d{1,2})[-\\/.](\\d{1,2})[-\\/.](\\d{4})|(\\d{1,2})\\s+(jan|feb|maa|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)[a-z]*\\.?\\s+(\\d{4})',iso=m=>{const[y,mm,d]=m[1]?[m[1],m[2],m[3]]:m[4]?[m[6],m[5],m[4]]:[m[9],(m[8].toLowerCase()==='mrt'?2:MAANDEN.indexOf(m[8].toLowerCase()))+1,m[7]],s=`${y}-${String(mm).padStart(2,'0')}-${String(d).padStart(2,'0')}`,x=new Date(s+'T00:00:00Z');return isNaN(x)||x.toISOString().slice(0,10)!==s?null:s};
 const data=[...new Set([...t.matchAll(new RegExp('(?<![\\d-])(?:'+D+')(?!\\d)','gi'))].map(iso).filter(Boolean))],dl_=t.match(new RegExp('(?:factuurdatum|invoice date|bondatum|(?<![a-z])datum)\\s*:?\\s*(?:'+D+')(?!\\d)','i'));
 const datum=dl_&&iso(dl_)||data[0]||null;if(!(dl_&&iso(dl_))&&data.length>1)twijfel.push('Datum niet zeker');
 // Nummer
 let nummer=t.match(/(?:factuur\s*-?(?:nummer|nr\.?|no\.?)|invoice\s*(?:number|no\.?|nr\.?|#)|bon\s*-?(?:nummer|nr\.?)|transactienummer)\s*[:#]?\s*(?=\S*\d)([A-Z0-9][A-Z0-9\/._-]*)/i)?.[1]?.replace(/[._\/-]+$/,'')||null;
 if(nummer&&/^(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}|\d{4}-\d\d-\d\d)$/.test(nummer))nummer=null;
 // Partijen
 const eigenId=kaal_(ctx.btwid).toUpperCase(),ids=[...new Set([...t.matchAll(/\bNL[\s.]?\d{3}[\s.]?\d{3}[\s.]?\d{3}[\s.]?B[\s.]?\d{2}\b/gi)].map(m=>kaal_(m[0]).toUpperCase()))].filter(i=>i!==eigenId);
 const buiten=(t.match(/\b(?:DE\s?\d{9}|BE\s?[01]?\d{3}[.\s]?\d{3}[.\s]?\d{3}|FR\s?[A-Z0-9]{2}\s?\d{9}|IE\s?\d{7}[A-Z]{1,2}|LU\s?\d{8}|ES\s?[A-Z]\d{8}|EU\d{9}|GB\s?\d{9})\b/)||[])[0];
 const iban=[...new Set([...plat.matchAll(/NL\d{2}[A-Z]{4}\d{10}/g)].map(m=>m[0]))],eigenIban=kaal_(ctx.iban).toUpperCase(),eigenNaam=kaal_(ctx.naam);
 const eerste=lijn.find(r=>/\p{L}{2}/u.test(r)&&!GEEN_NAAM.test(r)&&r.length<=60)||'';
 const uit=!!eigenNaam&&(kaal_(eerste)===eigenNaam||!!eigenIban&&iban.includes(eigenIban)&&!ids.length&&!buiten&&!!eigenId&&kaal_(t).toUpperCase().includes(eigenId));
 const contant=/contant/i.test(t)&&/bon/i.test(t);let naam=null,bekend=null;
 if(uit)naam=t.match(/(?:^|\n)\s*Aan:?\s*\n?\s*([^\n]+)/i)?.[1]?.trim()||null;
 else{const l=ctx.leveranciers||[];
  bekend=l.find(x=>x.btwnr&&ids.includes(kaal_(x.btwnr).toUpperCase()))||l.find(x=>x.iban&&iban.includes(kaal_(x.iban).toUpperCase()))||l.filter(x=>kaal_(x.naam).length>=5&&alles.includes(kaal_(x.naam))&&kaal_(x.naam)!==eigenNaam).sort((a,b)=>b.naam.length-a.naam.length)[0]||null;
  naam=bekend?bekend.naam:lijn.find(r=>/\b(B\.?V\.?|N\.?V\.?|V\.?O\.?F\.?|GmbH|Ltd|Inc)(?=\W|$)/.test(r)&&r.length<=60&&kaal_(r)!==eigenNaam&&!GEEN_NAAM.test(r))||eerste||null;
  if(naam&&kaal_(naam)===eigenNaam)naam=null}
 const credit=/credit\s?(?:nota|factuur|note)/i.test(t);
 if(credit)twijfel.push('Creditnota');
 if(/\bUSD\b|\$|£|\bGBP\b/.test(t)&&!/€|\bEUR\b|euro/i.test(t))twijfel.push('Andere munt dan euro');
 if(!uit){
  if(buiten&&!ids.length)twijfel.push('Buitenlandse leverancier, controleer de btw-soort');
  // Boven 100 euro zijn voor btw-aftrek de volledige factuurgegevens nodig
  if(bedrag>10000&&btw>0){if(!ids.length&&!buiten)twijfel.push('Btw-nummer van de leverancier ontbreekt');if(eigenNaam&&!alles.includes(eigenNaam))twijfel.push('Factuur staat niet op jouw bedrijfsnaam')}
 }
 return{dagboek:uit?'verkoop':contant?'kas':'inkoop',leverancier:naam,nummer,datum,bedrag:bedrag==null?null:(credit?-1:1)*bedrag/100,btw,meerdere_tarieven:meer,omschrijving:t.match(/omschrijving\s*:\s*([^\n]+)/i)?.[1]?.trim()||null,bs:'nl',levbtw:uit?'':ids[0]||'',twijfel};
}
const boekingVan=x=>regels.find(y=>y.id===x.verwerkt)||regels.find(y=>y.bron===x.id);
const pilot=()=>({aan:true,nieuw:true,...bedrijf.autopilot});
function leesLokaal(t){
 const l=[...regels.filter(x=>x.dagboek==='inkoop'&&x.naam&&!x.controle).sort((a,b)=>b.datum.localeCompare(a.datum)).map(x=>({naam:x.naam,btwnr:x.levbtw})),...regels.filter(x=>x.dagboek==='relatie'&&x.type!=='Klant')];
 return leesFactuur(t,{naam:bedrijf.naam||eigen(),btwid:bedrijf.btwid,iban:bedrijf.iban,leveranciers:l});
}
/* Laatste drie goedgekeurde kostenboekingen van deze leverancier */
function historie(naam,levbtw){return regels.filter(x=>x.dagboek==='inkoop'&&!x.controle&&/^4/.test(x.rek)&&(sleutel(x.naam)===sleutel(naam)||levbtw&&x.levbtw===levbtw)).sort((a,b)=>b.datum.localeCompare(a.datum)).slice(0,3)}
/* Voorstel voor een document. reden = eerst controleren; stop = nog niets boeken */
function concept(x){
 const g=x.gelezen||{},d=['inkoop','verkoop','kas'].includes(g.dagboek)?g.dagboek:'inkoop',bs=VERL.includes(g.bs)?g.bs:'nl',p=g.btw==null?-1:Number(g.btw),c=Math.round(Number(g.bedrag)*100)||0,naam=String(g.leverancier||'').trim(),nr=String(g.nummer||'').trim(),redenen=[],levbtw=String(g.levbtw||'');
 const h=d==='inkoop'?historie(naam,levbtw):[],trefwoord=TREFWOORDEN.find(([re])=>re.test(naam+' '+(g.omschrijving||'')))?.[1],ai=CODES.includes(String(g.rekening))&&/^(4|01[1-4])/.test(g.rekening)?String(g.rekening):null,rek=h[0]?.rek||ai||trefwoord||'';
 const r={dagboek:d,datum:String(g.datum||''),oms:String(g.omschrijving||''),bedrag:c,btw:bs!=='nl'?(p===9?9:21):p,bs,rek:rek||'4500'};if(levbtw)r.levbtw=levbtw;
 if(d==='kas'){r.soort='kosten';r.oms=[naam,r.oms].filter(Boolean).join(' - ')}else{r.naam=naam;r.nr=nr;if(d==='verkoop')r.rek=p===9?'8010':p===0?'8020':'8000'}
 const datumOk=/^\d{4}-\d\d-\d\d$/.test(r.datum)&&!isNaN(Date.parse(r.datum)),dubbel=regels.some(y=>y.dagboek===d&&(d!=='kas'?nr&&sleutel(y.nr)===sleutel(nr)&&(sleutel(y.naam)===sleutel(naam)||Math.abs(y.bedrag)===Math.abs(c)):y.datum===r.datum&&y.bedrag===c));
 const stop=!x.gelezen?'Niet uitgelezen (foto of scan)':!c?'Bedrag niet gevonden':dubbel?'Lijkt al geboekt':datumOk&&dicht(r.datum)?'Boekjaar is afgesloten':!(bedrijf.naam||eigen())?'Vul eerst je bedrijfsgegevens in':d==='kas'&&c<0?'Creditbon, boek zelf':'';
 const als=(v,t)=>{if(v)redenen.push(t)};
 als(!datumOk,'Datum ontbreekt');als(datumOk&&r.datum>vandaag(),'Datum ligt in de toekomst');als(datumOk&&Date.parse(vandaag())-Date.parse(r.datum)>365*864e5,'Factuur is ouder dan een jaar');
 als(!naam,'Naam ontbreekt');als(d!=='kas'&&!nr,'Factuurnummer ontbreekt');als(bs==='nl'&&![21,9,0].includes(p)&&!g.meerdere_tarieven,'Btw onbekend');als(g.meerdere_tarieven,'Meerdere btw-tarieven');als(d!=='inkoop'&&bs!=='nl','Controleer btw-soort');
 (Array.isArray(g.twijfel)?g.twijfel:[]).forEach(t=>redenen.push(String(t)));
 if(d!=='verkoop'){
  als(!rek,'Rekening onbekend');als(d==='inkoop'&&naam&&!h.length&&pilot().nieuw,'Nieuwe leverancier');
  als(h.some(y=>y.rek!==h[0].rek),'Leverancier heeft meerdere rekeningen');als(h[0]&&bs==='nl'&&(h[0].bs||'nl')==='nl'&&h[0].btw!==p,'Ander btw-tarief dan vorige keer');
  als(h.length===3&&c>3*h.reduce((s,y)=>s+y.bedrag,0)/3,'Bedrag veel hoger dan normaal');
  als(/^01/.test(rek),'Investering, controleer de afschrijving');als(['4300','4340','4345','4320'].includes(rek)&&c-btw(r)>=45000,'Mogelijk een investering (450 euro of meer)');
  als(rek==='4440'&&p!==0,'Horeca: btw meestal niet aftrekbaar')}
 return{r,reden:stop||[...new Set(redenen)].join(', '),stop:!!stop};
}
/* Geeft goed, vraag of open terug */
async function verwerkDoc(x){
 if(boekingVan(x))return'goed';
 const{r,reden,stop}=concept(x);if(stop)return'open';
 let n={...r,id:nieuwId('a'),auto:true,bron:x.id};
 if(reden){n={...n,rek:'2000',btw:0,controle:reden};delete n.bs;if(!/^\d{4}-\d\d-\d\d$/.test(n.datum)||isNaN(Date.parse(n.datum)))n.datum=x.datum;
  if(n.dagboek==='kas')n.soort='ov_uit';else{n.naam=n.naam||'Onbekend';n.nr=n.nr||'CONTROLE-'+n.id.slice(-5)}}
 if(!await zet(n))return'open';
 await zet({...x,verwerkt:n.id});return reden?'vraag':'goed';
}
const teControleren=()=>regels.filter(x=>x.dagboek==='inbox').map(x=>({x,b:boekingVan(x)})).filter(({b})=>!b||b.controle).sort((a,b)=>a.x.datum.localeCompare(b.x.datum));
function pilotBlok(){
 const l=teControleren(),open=l.filter(y=>!y.b),p=pilot(),d=document.createElement('div');
 d.innerHTML=`<div class="balk"><label class="vink"><input type="checkbox" id="paan"${p.aan?' checked':''}> Autopilot: direct boeken na uploaden</label><label class="vink"><input type="checkbox" id="pnieuw"${p.nieuw?' checked':''}> Nieuwe leverancier eerst controleren</label></div>`
  +(bedrijf.naam?'':'<p class="min">Vul eerst bij Beheer je Bedrijfsgegevens in. Daarmee herkent de autopilot wat inkoop en wat verkoop is.</p>')
  +`<h3>Controle (${l.length})</h3>`+(l.length?tabel(['Document','Relatie','Bedrag','Reden',''],l.map(({x,b})=>{const c=concept(x),r=b||c.r;return tr(`<div class="breek">${esc(x.naam)}<br><small>${b?'Op vraagposten':'Nog niet geboekt'}</small></div>`,`<div class="breek">${esc(r.naam||r.oms)}</div>`,r.bedrag||'',`<div class="breek">${esc(b?b.controle:c.reden||'Klaar om te boeken')}</div>`,`<button class="hoofd" data-controle="${x.id}">Controleren</button>`)}).join('')):'<p>Alles is verwerkt. Er staat niets open voor controle.</p>')
  +(open.length?`<p><button id="popnieuw">Autopilot uitvoeren op ${open.length} ${open.length===1?'document':'documenten'}</button></p>`:'');
 $('inhoud').querySelector('p')?.after(d);if(!d.isConnected)$('inhoud').prepend(d);
 const zetP=async()=>{if(await bewaarBedrijf({...bedrijf,autopilot:{aan:$('paan').checked,nieuw:$('pnieuw').checked}}))teken()};$('paan').onchange=zetP;$('pnieuw').onchange=zetP;
 d.querySelectorAll('[data-controle]').forEach(b=>b.onclick=()=>controleer(b.dataset.controle));
 if($('popnieuw'))$('popnieuw').onclick=async e=>{e.target.disabled=true;const t={goed:0,vraag:0,open:0};for(const y of open)t[await verwerkDoc(regels.find(z=>z.id===y.x.id))]++;teken();$('melding').textContent=pilotTekst(t)};
}
const pilotTekst=t=>`${t.goed} geboekt, ${t.vraag} op vraagposten, ${t.open} nog niet geboekt.`;
/* Document naast de boeking: verbeteren en goedkeuren. Daarna kent de autopilot deze leverancier. */
async function controleer(id){
 $('controle')?.remove();const x=regels.find(y=>y.id===id);if(!x)return;
 const b=boekingVan(x),{r:c,reden}=concept(x),r={...c,...(b?{naam:b.naam,nr:b.nr,datum:b.datum,bedrag:b.bedrag}:{})};if(!b&&!r.datum)r.datum=vandaag();
 const naam=r.dagboek==='kas'?String(x.gelezen?.leverancier||''):r.naam,opties=(l,v)=>l.map(([k,t])=>`<option value="${k}"${String(v)===String(k)?' selected':''}>${t}</option>`).join(''),v=document.createElement('div');
 v.id='controle';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Document controleren');
 v.innerHTML=`<div><div data-doc><p>Document laden…</p></div><form><h3>Controleren en goedkeuren</h3><p class="min">${esc(b?.controle||reden)}</p>${veld('Dagboek',`<select name="dagboek">${opties([['inkoop','Inkoop'],['verkoop','Verkoop'],['kas','Kas (contant betaald)']],r.dagboek)}</select>`)}${veld('Leverancier of klant',`<input name="naam" value="${esc(naam==='Onbekend'?'':naam)}" required>`)}${veld('Factuurnummer',`<input name="nr" value="${esc(/^CONTROLE-/.test(r.nr||'')?'':r.nr)}">`)}${veld('Datum',`<input name="datum" type="date" required value="${esc(r.datum)}">`)}${veld('Bedrag incl. btw (bij verlegd: zonder btw)',`<input name="bedrag" inputmode="decimal" required value="${r.bedrag?komma(r.bedrag):''}">`)}${veld('Btw',`<select name="btw"><option value="">Kies btw</option>${opties([[21,'21%'],[9,'9%'],[0,'0%']],r.btw)}</select>`)}${veld('Btw-soort',`<select name="bs">${opties(Object.entries(INK).filter(([k])=>k!=='douane'),r.bs)}</select>`)}${veld('Rekening','<select name="rek"></select>')}${veld('Omschrijving',`<input name="oms" value="${esc(x.gelezen?.omschrijving)}">`)}<p class="min" data-fout role="alert"></p><div class="balk"><button class="hoofd">Goedkeuren en boeken</button><button type="button" data-volgende>Overslaan</button><button type="button" data-dicht>Sluiten</button></div></form></div>`;
 document.body.append(v);const f=v.querySelector('form'),el=f.elements,fout=t=>f.querySelector('[data-fout]').textContent=t;
 const rekOpties=()=>{const k=el.dagboek.value,l=k==='verkoop'?OPBR:CODES.filter(c=>/^(4|0[1-4]|3)/.test(c)&&c!=='0150');el.rek.innerHTML='<option value="">Kies rekening</option>'+opties(l.map(c=>[c,c+' '+REK[c]]),l.includes(r.rek)&&!/Rekening onbekend/.test(b?.controle||reden)?r.rek:'');el.bs.closest('label').hidden=k!=='inkoop';el.nr.closest('label').hidden=k==='kas'};rekOpties();el.dagboek.onchange=rekOpties;
 const sluit=()=>{v.remove();document.removeEventListener('keydown',toets)},toets=e=>{if(e.key==='Escape')sluit()};document.addEventListener('keydown',toets);v.querySelector('[data-dicht]').onclick=sluit;
 const volgende=()=>{const l=teControleren().map(y=>y.x.id),i=l.indexOf(id);return l[i+1]||(i<0?l[0]:undefined)};
 v.querySelector('[data-volgende]').onclick=()=>{const n=volgende();sluit();if(n)controleer(n)};
 f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();const w=Object.fromEntries(new FormData(f)),bedrag=cent(w.bedrag),d=w.dagboek,kas=d==='kas',nm=w.naam.trim(),nr=w.nr.trim(),bs=d==='inkoop'?w.bs:'nl';fout('');
  if(!nm)return fout('Vul de naam in.');if(!kas&&!nr)return fout('Vul het factuurnummer in.');if(!bedrag||kas&&bedrag<0)return fout('Vul een geldig bedrag in.');if(w.btw==='')return fout('Kies het btw-tarief.');if(bs!=='nl'&&!+w.btw)return fout('Kies bij verlegde btw 21% of 9%.');if(!w.rek)return fout('Kies een rekening.');
  if(!kas&&regels.some(y=>y.id!==b?.id&&y.dagboek===d&&sleutel(y.nr)===sleutel(nr)&&sleutel(y.naam)===sleutel(nm)))return fout('Deze factuur is al geboekt. Verwijder het dubbele document in het archief.');
  if(b&&b.dagboek!==d&&regels.some(y=>y.factuur===b.id||y.delen?.some(q=>q.factuur===b.id)))return fout('Er is al een betaling gekoppeld. Maak die koppeling eerst los.');
  const n={id:b?b.id:nieuwId('a'),dagboek:d,datum:w.datum,bedrag,btw:+w.btw,rek:w.rek,bron:x.id,oms:kas?[nm,w.oms.trim()].filter(Boolean).join(' - '):w.oms.trim()};
  if(kas)n.soort='kosten';else{n.naam=nm;n.nr=nr;n.bs=bs}if(x.gelezen?.levbtw)n.levbtw=x.gelezen.levbtw;if(b&&b.dagboek===d&&b.boekstuk&&b.datum.slice(0,4)===w.datum.slice(0,4))n.boekstuk=b.boekstuk;
  const knop=f.querySelector('.hoofd');knop.disabled=true;if(!await zet(n)){knop.disabled=false;return fout($('melding').textContent)}
  if(x.verwerkt!==n.id)await zet({...x,verwerkt:n.id});
  if(d==='inkoop'&&/^01[1-4]/.test(n.rek)&&bedrag>0&&!regels.some(y=>y.id==='v'+n.id))await zet({id:'v'+n.id,dagboek:'activa',datum:n.datum,naam:[nm,n.oms].filter(Boolean).join(' - '),bedrag:bedrag-btw(n),rest:0,jaren:5});
  sluit();teken();$('melding').textContent=`${nm} goedgekeurd en geboekt.`;const y=teControleren()[0];if(y)controleer(y.x.id)};
 const vak=v.querySelector('[data-doc]');
 try{const bl=await assets.get(x.blob);if(!bl)throw 0;vak.replaceChildren();
  if(bl.type==='application/pdf'){const pdf=await pdfjsLib.getDocument({data:await bl.arrayBuffer(),isEvalSupported:false}).promise;for(let i=1;i<=Math.min(pdf.numPages,5);i++){const pg=await pdf.getPage(i),vp=pg.getViewport({scale:1.6}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;vak.append(cv)}}
  else{const i=new Image(),u=URL.createObjectURL(bl);i.alt='Document';i.onload=()=>URL.revokeObjectURL(u);i.src=u;vak.append(i)}
 }catch(e){vak.innerHTML='<p>Voorbeeld tonen lukt niet. Open het document vanuit het archief.</p>'}
}
