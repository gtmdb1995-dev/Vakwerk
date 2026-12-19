# Vakwerk

Een spel voor twee op je telefoon: kies vormkaarten, teken ze op je blad en scoor in vijf gebieden.
Speel live of om de beurt wanneer je tijd hebt. Gemaakt als web-app (zet hem op je beginscherm).

- `index.html`, `style.css`, `js/` : de app (geen build nodig)
- `js/game.js` : regels, kaarten en puntentelling
- `js/net.js` : opslag via Firebase Realtime Database (of lokaal in testmodus)
- `js/firebase-config.js` : Firebase-instellingen van het project
- `database.rules.json` : beveiligingsregels om in de Firebase-console te plakken

Hosting: GitHub Pages vanaf de `main`-branch.
