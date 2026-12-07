// Configurarea aplicației SkiMap România.
// Înlocuiți valorile <...> cu datele din consola Firebase și din contul ArcGIS (vezi README.md).
// Configul Firebase pentru web NU este secret: accesul la date este controlat de database.rules.json.
// Cheia ArcGIS se restricționează pe domeniul aplicației (localhost + domeniul Firebase Hosting).

export const environment = {
  production: false,
  firebase: {
    apiKey: 'AIzaSyCa6DlSt57lyq9xCoToKKiMtI2hASNmGT0',
    authDomain: 'skimap-bigfoot.firebaseapp.com',
    databaseURL: 'https://skimap-bigfoot-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'skimap-bigfoot',
    storageBucket: 'skimap-bigfoot.firebasestorage.app',
    messagingSenderId: '726411668454',
    appId: '1:726411668454:web:f696aa0d402d29e9efc427',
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
