# SkiMap România

Aplicație web GIS cu harta pârtiilor din România, starea lor și aglomerația raportată în timp real de schiori.
Proiect ISI 2026–2027 · echipa **BigFoot** (Loredana Stirbu, Maxim Durnea, Andrei Onufrei) · grupa 341C5.

Documentația: spațiul Docmost „BigFoot - SkiMap România”.

## Stack

| Parte | Tehnologie |
|---|---|
| Frontend | Angular 21, Angular Material 21 |
| GIS | ArcGIS Maps SDK for JavaScript 4.34 (`@arcgis/core`), date GeoJSON din OpenStreetMap |
| Backend / bază de date | Firebase: Authentication, Realtime Database (+ Security Rules), Hosting (`@angular/fire` 21) |
| Servicii externe | ArcGIS Location Services (basemap, geocodare, rutare), Open-Meteo (zăpadă) |

## Pornire rapidă

```bash
npm install          # .npmrc conține legacy-peer-deps=true (necesar pentru npm 10)
npm start            # http://localhost:4200
npm test             # teste unitare (SkiScore)
npm run build        # build de producție în dist/skimap-romania/browser
```

Înainte de prima rulare completați `src/environments/environment.ts` (pașii de mai jos).

## Configurare

### 1. Firebase (task T2)

1. https://console.firebase.google.com → **Add project** → nume ex. `skimap-bigfoot` (Google Analytics nu e necesar).
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Realtime Database → Create database** → locație `europe-west1` → *Start in locked mode*.
4. **Project settings → General → Your apps → Web (</>)** → copiați obiectul `firebaseConfig` în `environment.ts` → `firebase`.
5. Regulile de acces (din `database.rules.json`):
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase use --add            # alegeți proiectul
   firebase deploy --only database
   ```
6. Date demo (opțional): `python tools/generate_seed.py`, apoi în consolă **Realtime Database → ⋮ → Import JSON** cu `tools/seed_resorts.json` pe nodul `/resorts`, `tools/seed_reports.json` pe nodul `/reports` și `tools/seed_slope_status.json` pe nodul `/slopeStatus` (fără starea pârtiilor, recomandarea nu găsește nicio pârtie deschisă).
7. Primul administrator: după ce vă faceți cont din aplicație, schimbați manual în consolă `users/<uid>/role` în `admin`.

### 2. ArcGIS (cheie API)

1. Cont **ArcGIS Location Platform** (developers.arcgis.com) → **API keys → New API key**.
2. Privilegii: *Basemaps*, *Geocoding*, *Routing*.
3. Referrers: `http://localhost:4200`, `https://<proiect>.web.app`.
4. Copiați cheia în `environment.ts` → `arcgis.apiKey`.

**De ce GeoJSON și nu Feature Service:** pagina M1 avertizează că un Feature Service publicat dintr-un cont public ArcGIS Online nu poate fi accesat public cu o cheie API. De aceea servim datele (domenii, pârtii, instalații) ca fișiere GeoJSON din `public/data`, încărcate cu `GeoJSONLayer`. Cerința 2 din barem (set de date GIS în format standard, integrat ca layer) e acoperită, iar interogările spațiale (`queryFeatures` cu `distance`) rulează în browser. Cheia API e folosită doar pentru basemap, geocodare și rutare.

### 3. Datele GIS (task T4)

`public/data` conține acum doar **date demo**: cele 5 stațiuni pilot ca puncte, fără pârtii. Pentru datele reale din OpenStreetMap:

```bash
pip install requests shapely
python tools/prepare_data.py
```

Scriptul descarcă prin Overpass API domeniile (`landuse=winter_sports`), pârtiile (`piste:type=downhill`) și instalațiile (`aerialway=*`) din România și leagă fiecare pârtie de domeniul ei (`skiAreaId`). La final puneți `osmSkiAreaId` (id-ul domeniului OSM) în `/resorts/<id>` pentru fiecare stațiune pilot.

## Structura proiectului

```
src/app/
  models/            interfețele TypeScript (User, Resort, SlopeStatus, Report, ResortScore)
  services/          AuthService, ReportService, ResortService, GisService,
                     SkiScoreService (+ ski-score.ts – formula, testată), RoutingService, WeatherService
  guards/            authGuard, roleGuard (schior / operator / admin)
  pages/             harta, recomandari, operator, admin, login
  components/        report-form
public/data/         GeoJSON: ski_areas_ro, runs_ro, lifts_ro
tools/               prepare_data.py (date OSM), generate_seed.py (date demo)
database.rules.json  Firebase Security Rules (roluri, validare, rate-limit 5 min)
firebase.json        Hosting + Realtime Database + emulatoare
```

## Stadiu

**M1 – setup:** schelet Angular + ArcGIS + Firebase, proiectul Firebase configurat, date OSM reale în `public/data`, date demo.

**M2 – implementare:**

- [x] Hartă: domenii (poligoane cu etichete), pârtii colorate după dificultate, instalații; popup cu starea live a pârtiei din Firebase (deschisă / bătută / nocturnă / nota operatorului); pârtiile închise apar estompate (T8)
- [x] Filtre pe dificultate și „doar pârtiile deschise” (T11); heatmap 1 h / 3 h și rapoarte ca puncte la zoom pe stațiune (T15)
- [x] Rapoarte în timp real, vot „încă valabil / nu mai e valabil”, un singur vot de persoană (T9)
- [x] Formular de raport: validare spațială (în domeniu, toleranță 300 m), pârtia cea mai apropiată, limită de un raport la 5 minute impusă de server (T10, T12)
- [x] Panou operator: stațiune deschisă, strat de zăpadă, program; starea fiecărei pârtii; ștergere rapoarte false (T13)
- [x] Admin: roluri și asocierea operatorilor cu stațiunile; rapoarte active pe stațiuni
- [x] Security Rules: validarea datelor pentru stațiuni și pârtii, rate-limit prin `/rateLimit/{uid}` scris în aceeași operație cu raportul, voturi verificate pe server
- [ ] M3: grafice în dashboard (T19), traseul pe hartă (T18), expirarea rapoartelor pe server (T16), deploy (T21)

**După fiecare modificare a `database.rules.json`:** copiați conținutul în Firebase Console → Realtime Database → Rules → Publish.

Datele hărții: © OpenStreetMap contributors (ODbL).

## Credite foto

Fotografiile stațiunilor sunt de pe Wikimedia Commons, cu licențe libere:

- Poiana Brașov – „Poiana brasov.jpg”, Surovyi, CC BY 2.5
- Sinaia – „Ski resort 3 sinaia romania.jpg”, John Salatas, CC BY-SA 4.0
- Predeal – „PARTIE PREDEAL ASD – panoramio.jpg”, Sebastian Dumitrescu, CC BY-SA 3.0
- Azuga – „Azuga panorama.jpg”, young shanahan, CC BY 2.0
- Straja – „Straja, Lupeni, Romania (Unsplash).jpg”, Vlad Fara, CC0
- Semenic – „Semenic Ski Resort in Romania - February 2011.jpg”, Eugen D., CC BY-SA 3.0
- Păltiniș – „Păltiniş iarna26.JPG”, Gelu Stanescu, CC BY-SA 3.0
- Ski Vidra – „Vidra - panoramio (1).jpg”, IonutDragu, CC BY-SA 3.0
- Rânca – „Stațiunea Rânca, 2011.jpg”, Emilian Robert Vicol, CC BY 2.0
- Muntele Mic, Parâng, Șureanu, Borșa – fotografie generică „Looking down Black Bear (3075769292).jpg”, Rudi Riet, CC BY-SA 2.0
- Antet și login – „Ski on Sun Valley – Bucegi Mountain – panoramio.jpg”, florin_glontaru, CC BY 3.0

Fotografiile din popup-urile hărții (Wikimedia Commons):

- Coadă – „WAITING TO BOARD THE GONDOLA FOR THE RIDE UP LIONSHEAD MOUNTAIN - NARA - 554243.jpg”, Ron Hoffman (NARA), Domeniu public
- Aglomerație – „Perfect North Slopes- III (3245557441).jpg”, Serge Melki, CC BY 2.0
- Zăpadă pudră – „Skiing powder snow Chamonix.JPG”, Webwizzard, CC BY-SA 4.0
- Pârtie bătută – „Corduroy piste created by piste basher-snow groomer.jpg”, Iainmski, CC BY-SA 4.0
- Zăpadă (general) – „Looking down Black Bear (3075769292).jpg”, Rudi Riet, CC BY-SA 2.0
- Pericol – „Avalanche danger sign (Unsplash).jpg”, Nicolas Cool, CC0
- Pârtie foarte ușoară – „Ski school children skiing in front of bar Le Village Igloo, La Rosière, 2024.jpg”, DimiTalen, CC0
- Pârtie albastră – „Schwarzenberg-Boedele-Skiing sign blue Route 3-01ASD.jpg”, Asurnipal, CC BY-SA 4.0
- Pârtie roșie – „Piste Rouge sous la Cime de Caron à Val Thorens (février 2024).JPG”, Florian Pépellin, CC BY-SA 4.0
- Pârtie neagră – „Mt Baker Ski Area Chair 5 and Gabl's run.jpg”, SherpardH1239a, CC0
- Freeride – „Telemark skiing - Pyrenees.jpg”, timuzapata, CC BY-SA 2.0 FR
- Telegondolă – „Voss Gondol Aerial gondola passenger lift (taubane) Summit station top terminal at the Hanguren Hangurstoppen mountain 820 m Cableway Cabin Ski resort Snow etc Voss Norway 2019-11-20 DSC00709.jpg”, Wolfmann, CC BY-SA 4.0
- Telescaun – „Ski resort, Soelden (P1032646).jpg”, Matti Blume, CC BY-SA 4.0
- Teleschi – „Schöngrabenlift 26402.JPG”, Michael Wolf, CC BY-SA 3.0

Sursele exacte sunt în `src/app/data/resort-media.ts` și `src/app/data/category-media.ts`.
