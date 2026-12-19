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
    apiKey: 'AAPTa-_koCguKa6rbv3wn-vKVWw..9XreqKTIOhjDa2UV1BFyya-qpasyf7QaGJt_SfP4KlfAm-gn9NXNGosBo9Od0paFGeuzG7T1nJ1rdQ4g4KvNggWk-8i2_zYolEdK3wy6JB2swHB5YgaOBb7PnALazWB0P9q2VvDMpgbcnS-a0xhM6u1fSEgXPfbt9k6qCN4MuZYXzar7kBuUY9O5wp_2IllXjQUvwgOH2osg9K7oV-IPtL-RbHPB1OtscYG5GnYyiQQp0lb-uE6xzu8hxeve7OvbnwpqVOqib1JWo01VcQ..AT1_p9x1aVoO',
  },
  // Datele GIS sunt servite ca GeoJSON din folderul public/data (vezi tools/prepare_data.py).
  data: {
    skiAreas: 'data/ski_areas_ro.geojson',
    runs: 'data/runs_ro.geojson',
    lifts: 'data/lifts_ro.geojson',
  },
  /** Asistentul de pârtie (Firebase AI Logic, Gemini Developer API – nivelul gratuit). */
  assistant: { model: 'gemini-3.5-flash-lite', fallbackModel: 'gemini-3.8-flash' },
  reports: {
    ttlHours: 3,
    rateLimitMinutes: 5,
    validationBufferMeters: 300,
  },
};
