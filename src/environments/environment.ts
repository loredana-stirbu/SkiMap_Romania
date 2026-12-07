// Configurarea aplicației SkiMap România.
// Înlocuiți valorile <...> cu datele din consola Firebase și din contul ArcGIS (vezi README.md).
// Configul Firebase pentru web NU este secret: accesul la date este controlat de database.rules.json.
// Cheia ArcGIS se restricționează pe domeniul aplicației (localhost + domeniul Firebase Hosting).

export const environment = {
  production: false,
  firebase: {
    apiKey: '<FIREBASE_API_KEY>',
    authDomain: '<proiect>.firebaseapp.com',
    databaseURL: 'https://<proiect>-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: '<proiect>',
    storageBucket: '<proiect>.firebasestorage.app',
    messagingSenderId: '<SENDER_ID>',
    appId: '<APP_ID>',
  },
  arcgis: {
    // Cheie API din ArcGIS Location Platform (basemap, geocodare, rutare).
    apiKey: '<ARCGIS_API_KEY>',
  },
  // Datele GIS sunt servite ca GeoJSON din folderul public/data (vezi tools/prepare_data.py).
  data: {
    skiAreas: 'data/ski_areas_ro.geojson',
    runs: 'data/runs_ro.geojson',
    lifts: 'data/lifts_ro.geojson',
  },
  reports: {
    ttlHours: 3,
    rateLimitMinutes: 5,
    validationBufferMeters: 300,
  },
};
