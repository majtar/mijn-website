# Nassau Boekhouding

Dubbele boekhouding voor zzp'ers. Dezelfde app draait op twee manieren:

| | Alleen browser (GitHub Pages) | Met server |
|---|---|---|
| Gegevens | in deze browser, op dit apparaat | in een database, op elk apparaat |
| Inloggen | schermslot, versleutelt niets | echt account met sessie |
| Zonder internet | werkt | werkt niet |
| Nodig | niets | hosting met Node 22.13+ of Docker |

## Server starten

    npm start            # http://localhost:3000, geen npm install nodig
    npm test

Of met Docker:

    docker build -t nassau .
    docker run -p 3000:3000 -v nassau-data:/data nassau

Instellingen (omgevingsvariabelen):

- `PORT`: poort, standaard 3000
- `HOST`: adres om op te luisteren, standaard alle
- `DATABASE`: pad naar het databasebestand, standaard `data/nassau.db`
- `REGISTRATIE=open`: iedereen mag een account maken. Standaard kan alleen het eerste account worden aangemaakt.

## Online zetten

1. Kies hosting met een **blijvende schijf** en laat `DATABASE` daarnaar wijzen. Zonder blijvende schijf ben je bij elke herstart alles kwijt.
2. Zorg voor **https** op de hoofdmap van een (sub)domein. Buiten localhost werkt inloggen alleen via https.
3. Maak direct na het starten je account aan: het eerste account krijgt de administratie.
4. Maak dagelijks een kopie van de database, bijvoorbeeld met `sqlite3 nassau.db ".backup kopie.db"`. De documenten zitten erin.

Overstappen vanuit de browserversie: download daar een back-up (Beheer, Back-up en herstel) en zet hem in het nieuwe account terug. Documenten uit het archief upload je opnieuw.

## Indeling

- `index.html`, `css/`, `js/app.js`: de app
- `js/autopilot.js`: facturen uitlezen, controleren en boeken
- `js/jaarrekening.js`: jaarrekening, controlelijst en btw-aangifte
- `js/landing.js`: landingspagina, daarna registreren of inloggen
- `js/server.js`: koppeling met de server (account, opslag, documenten)
- `config.js`: kiest browser- of servermodus; de server stuurt zijn eigen versie
- `sw.js`, `manifest.webmanifest`, `icons/`: installeren als app en offline gebruik
- `server/`: webserver met SQLite, zonder externe pakketten
- `vendor/`: jsPDF, pdf.js en het lettertype, lokaal meegeleverd

Voeg je een bestand toe dat offline nodig is, zet het dan ook in `SCHIL` in `sw.js`.

## Nog niet gebouwd

- Facturen uitlezen met AI. Tekst-pdf's worden eenvoudig uitgelezen; foto's en scans voer je zelf in. In `js/app.js` staat de aansluiting klaar (`sample`), de aanroep hoort op de server zodat de sleutel geheim blijft.
- Mollie-koppeling, e-mail versturen en automatische bankkoppeling.
- Wachtwoordherstel per e-mail (nu via de herstelcode).

## Website automatisch bijwerken

`.github/workflows/website.yml` draait bij elke push naar een `claude/`-branch. De robot controleert de code, zoekt naar testcijfers en draait de tests. Is alles goed, dan zet hij de versie op `main` en bouwt GitHub Pages de website opnieuw. Gaat er iets mis, dan blijft de website zoals hij is. Staat er `[alleen test]` in het bericht van de laatste commit, dan wordt de versie niet geplaatst.
