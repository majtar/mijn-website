/* Landingspagina en de deur naar het pakket. Zonder inloggen blijft het pakket verborgen. */
let magNieuw=true;
/* registratie: mag er op dit moment een nieuw account worden gemaakt? */
function toonLanding(registratie){
 magNieuw=!!registratie;const l=$('landing');document.querySelector('main').hidden=true;$('inhoud').innerHTML='';$('slot').hidden=true;$('slot').innerHTML='';l.hidden=false;
 l.classList.toggle('bekend',!magNieuw);l.querySelectorAll('[data-deur=nieuw]').forEach(b=>b.hidden=!magNieuw);l.querySelectorAll('[data-modus]').forEach(d=>d.hidden=(d.dataset.modus==='server')!==SERVER);scrollTo(0,0);
}
function deur(soort){$('landing').hidden=true;$('slot').hidden=false;SERVER?toonAccount(soort,magNieuw):toonSlot(soort);scrollTo(0,0);$('slot').querySelector('input')?.focus()}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-deur],[data-landing]');if(!b)return;
 if(b.dataset.deur){deur(b.dataset.deur);try{history.pushState({deur:1},'')}catch(x){}}else toonLanding(magNieuw);
});
/* Met de terugknop van het inlogscherm naar de landingspagina */
addEventListener('popstate',()=>{if(klaar_deur())toonLanding(magNieuw)});
const klaar_deur=()=>document.querySelector('main').hidden&&!$('slot').hidden&&!!$('login');
