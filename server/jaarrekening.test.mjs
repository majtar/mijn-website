import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const {jaarCijfers,rondAangifte,kapitaal}=vm.runInNewContext(readFileSync(new URL('../js/jaarrekening.js',import.meta.url),'utf8')+';({jaarCijfers,rondAangifte,kapitaal})');
const plat=x=>JSON.parse(JSON.stringify(x)),J=l=>l.map(([datum,rek,c,dagboek='memoriaal'])=>({datum,rek,c,dagboek}));
const j=J([['2026-01-01','1100',1000,'begin'],['2026-01-01','0500',-1000,'begin'],
 ['2026-03-01','1300',1210],['2026-03-01','8000',-1000],['2026-03-01','1650',-210],
 ['2026-04-01','4000',300],['2026-04-01','1500',63],['2026-04-01','1600',-363],
 ['2026-05-01','0600',5000],['2026-05-01','1100',-5000],['2026-06-01','4810',50],['2026-06-01','1100',-50],
 ['2027-02-01','1100',2000],['2027-02-01','8000',-2000]]);
test('balans klopt, met beginbalans als vergelijking',()=>{const c=plat(jaarCijfers(j,'2026',{}));assert.deepEqual(c.totA,c.totP);assert.deepEqual(c.totA,[1210,1000]);
 assert.equal(c.vermogen.begin,1000);assert.equal(c.vermogen.opnamen,-5000);assert.equal(c.vermogen.begin+c.vermogen.resultaat+c.vermogen.stortingen+c.vermogen.opnamen+c.vermogen.overig,c.vermogen.eind)});
test('negatieve bank en btw-saldo staan bij de schulden',()=>{const k=plat(jaarCijfers(j,'2026',{1100:'Bank'})).passiva.find(g=>g.groep==='Kortlopende schulden').rijen;assert.deepEqual(k.find(r=>r[0]==='Bank'),['Bank',4050,0]);assert.equal(k.find(r=>r[0]==='Omzetbelasting')[1],147)});
test('resultaat met brutomarge en rente',()=>{const w=plat(jaarCijfers(j,'2026',{})).wv;assert.deepEqual([w.bruto[0],w.bedrijf[0],w.resultaat[0]],[700,700,650])});
test('volgend jaar neemt de eindstand over',()=>{const a=plat(jaarCijfers(j,'2026',{})),b=plat(jaarCijfers(j,'2027',{}));assert.equal(b.vermogen.begin,a.vermogen.eind);assert.deepEqual(b.totA,b.totP);assert.equal(b.totA[1],a.totA[0]);assert.deepEqual(b.wv.resultaat,[2000,650])});
test('aangifte in hele euro’s, in het voordeel van de ondernemer',()=>{const r=plat(rondAangifte({rijen:[['1a','',10099,2121],['1b','',0,0],['1e','',5050,null]],b5:1001}));assert.deepEqual(r.rijen.map(x=>x.slice(2)),[[100,21],[0,0],[50,null]]);assert.deepEqual([r.a5,r.b5,r.totaal],[21,11,10])});
test('kapitaalsvergelijking geeft dezelfde winst en ziet een scheve boeking',()=>{for(const y of['2026','2027'])assert.equal(kapitaal(jaarCijfers(j,y,{})).verschil,0);
 const c=jaarCijfers(j,'2026',{});assert.deepEqual(plat(kapitaal(c)),{eind:-3350,begin:1000,winst:650,verschil:0});assert.equal(c.priveRek[0][1],-5000);
 assert.equal(kapitaal(jaarCijfers([...j,...J([['2026-07-01','1100',77]])],'2026',{})).verschil,77)});
