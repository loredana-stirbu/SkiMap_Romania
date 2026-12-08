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

## Stadiu (M1 – setup)

- [x] Schelet Angular + ArcGIS + Firebase, rute și guard-uri pe roluri
- [x] Modele de date, servicii, reguli de securitate
- [x] Hartă cu layere GeoJSON, renderer pe dificultate, heatmap pentru rapoarte, filtre
- [x] Formular de raport cu validare spațială; algoritmul SkiScore cu teste
- [x] Scripturi pentru datele OSM și datele demo
- [ ] Proiectul Firebase creat și configurat (T2, T6)
- [ ] Datele OSM reale în `public/data` (T4, T5)
- [ ] Panou operator complet (T13), dashboard cu grafice (T19), traseu pe hartă (T18)

Datele hărții: © OpenStreetMap contributors (ODbL).
