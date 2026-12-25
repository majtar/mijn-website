import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const lees=vm.runInNewContext(readFileSync(new URL('../js/autopilot.js',import.meta.url),'utf8')+';leesFactuur');
const ctx={naam:'Studio Voorbeeld',btwid:'NL000000000B00',iban:'NL91ABNA0417164300',leveranciers:[{naam:'Telecom Bel B.V.',btwnr:'NL111111111B01'}]};
const goed=`Telecom Bel B.V.
Btw-nummer: NL111111111B01
Studio Voorbeeld
Factuurnummer: TB-2026-88
Factuurdatum: 01-12-2026
Vervaldatum: 15-12-2026
Subtotaal 100,00
Btw 21% 21,00
Totaal incl. btw € 121,00`;
const uit=(t,c=ctx)=>JSON.parse(JSON.stringify(lees(t,c)));
test('volledige factuur zonder twijfel',()=>{const r=uit(goed);assert.deepEqual([r.dagboek,r.leverancier,r.nummer,r.datum,r.bedrag,r.btw,r.twijfel],['inkoop','Telecom Bel B.V.','TB-2026-88','2026-12-01',121,21,[]])});
test('kolommen: bedragen los van de labels',()=>{const r=uit('Telecom Bel B.V.\nNL111111111B01\nStudio Voorbeeld\nFactuurnummer: 77A\nDatum: 3 december 2026\nSubtotaal\nBtw 21%\nTotaal\n€ 1.000,00\n€ 210,00\n€ 1.210,00');assert.deepEqual([r.bedrag,r.btw,r.datum,r.twijfel],[1210,21,'2026-12-03',[]])});
test('subtotaal is niet het totaal en verkeerde btw valt op',()=>{const r=uit(goed.replace('21,00\n','12,00\n'));assert.equal(r.bedrag,121);assert.ok(r.twijfel.some(x=>/Btw-bedrag/.test(x)))});
test('twee tarieven',()=>{const r=uit('Winkel X\nFactuurnummer: 12\nDatum: 01-12-2026\nBtw 21% 2,10\nBtw 9% 0,90\nTotaal 23,00');assert.equal(r.meerdere_tarieven,true);assert.equal(r.btw,-1);assert.equal(r.bedrag,23)});
test('ontbrekende gegevens boven 100 euro',()=>{const r=uit(goed.replace('Btw-nummer: NL111111111B01\n','').replace('Studio Voorbeeld\n',''));assert.ok(r.twijfel.some(x=>/Btw-nummer/.test(x)));assert.ok(r.twijfel.some(x=>/bedrijfsnaam/.test(x)))});
test('creditnota is negatief en verlegd vraagt controle',()=>{const r=uit('Creditnota\n'+goed);assert.equal(r.bedrag,-121);assert.ok(r.twijfel.includes('Creditnota'));assert.ok(uit(goed+'\nBtw verlegd').twijfel.some(x=>/verlegd/.test(x)))});
test('eigen factuur is verkoop, leverancier met jouw IBAN voor incasso is inkoop',()=>{
 const v=uit('Studio Voorbeeld\nAan: Klant BV\nFactuurnummer: 2026-009\nDatum: 01-12-2026\n100,00\n21,00\nTotaal 121,00');assert.deepEqual([v.dagboek,v.leverancier],['verkoop','Klant BV']);
 assert.equal(uit(goed+'\nIncasso van NL91 ABNA 0417 1643 00').dagboek,'inkoop')});
test('meerdere datums zonder label, buitenland en Engelse notatie',()=>{
 assert.ok(uit(goed.replace('Factuurdatum: ','').replace('Vervaldatum: ','')).twijfel.includes('Datum niet zeker'));
 const r=uit('Cloud Ltd\nInvoice number: C-19\nInvoice date: 2026-12-02\nVAT ID IE1234567AB\nStudio Voorbeeld\nTotal due € 1,250.00');assert.equal(r.bedrag,1250);assert.ok(r.twijfel.some(x=>/Buitenlandse/.test(x)))});
test('leeg of onzinnig document geeft geen bedrag',()=>{assert.equal(uit('Hallo wereld, dit is een brief').bedrag,null)});
