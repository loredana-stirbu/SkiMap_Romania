import { Injectable } from '@angular/core';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import Point from '@arcgis/core/geometry/Point';
import * as geometryEngine from '@arcgis/core/geometry/geometryEngine';
import { DIFFICULTY_COLORS } from '../models';
import { environment } from '../../environments/environment';

/**
 * Layer-ele GIS (GeoJSON din public/data) și interogările spațiale.
 * Datele sunt servite ca fișiere GeoJSON împreună cu aplicația, deci nu depindem de publicarea
 * unui Feature Service în ArcGIS Online (restricționată pentru conturile publice – vezi M1).
 */
@Injectable({ providedIn: 'root' })
export class GisService {
  readonly skiAreasLayer = new GeoJSONLayer({
    url: environment.data.skiAreas,
    title: 'Domenii schiabile',
    outFields: ['*'],
    popupTemplate: { title: '{name}', content: 'Domeniu schiabil' },
    renderer: {
      type: 'simple',
      symbol: { type: 'simple-marker', color: '#1F4E79', size: 9, outline: { color: 'white', width: 1 } },
    } as any,
  });

  readonly runsLayer = new GeoJSONLayer({
    url: environment.data.runs,
    title: 'Pârtii',
    outFields: ['*'],
    popupTemplate: {
      title: '{name}',
      content: 'Dificultate: {difficulty}<br>Lungime: {lengthM} m',
    },
    renderer: {
      type: 'unique-value',
      field: 'difficulty',
      defaultSymbol: { type: 'simple-line', color: '#757575', width: 2.5 },
      uniqueValueInfos: Object.entries(DIFFICULTY_COLORS).map(([value, color]) => ({
        value,
        label: { novice: 'Foarte ușoară', easy: 'Ușoară', intermediate: 'Medie', advanced: 'Dificilă', expert: 'Foarte dificilă', freeride: 'Freeride' }[value],
        symbol: { type: 'simple-line', color, width: 3 },
      })),
    } as any,
  });

  readonly liftsLayer = new GeoJSONLayer({
    url: environment.data.lifts,
    title: 'Instalații pe cablu',
    outFields: ['*'],
    popupTemplate: { title: '{name}', content: 'Tip: {liftType}' },
    renderer: {
      type: 'simple',
      symbol: { type: 'simple-line', color: '#333333', width: 1.5, style: 'short-dot' },
    } as any,
  });

  /**
   * Întoarce id-ul domeniului schiabil în care se află punctul (cu un buffer de 300 m) sau null.
   * Funcționează atât cu poligoane (export OSM), cât și cu puncte (datele demo, rază de 2 km).
   */
  async validateInSkiArea(lon: number, lat: number): Promise<string | null> {
    const point = new Point({ longitude: lon, latitude: lat });
    const res = await this.skiAreasLayer.queryFeatures({
      geometry: point,
      spatialRelationship: 'intersects',
      distance: environment.reports.validationBufferMeters,
      units: 'meters',
      outFields: ['id', 'resortId'],
      returnGeometry: false,
    });
    if (res.features.length) {
      const a = res.features[0].attributes;
      return a.resortId ?? a.id;
    }
    // date demo: domeniile sunt puncte → acceptăm o rază mai mare
    const near = await this.skiAreasLayer.queryFeatures({
      geometry: point, spatialRelationship: 'intersects', distance: 2000, units: 'meters', outFields: ['id', 'resortId'],
    });
    return near.features.length ? (near.features[0].attributes.resortId ?? near.features[0].attributes.id) : null;
  }

  /** Pârtia sau instalația cea mai apropiată de punct (id-ul din GeoJSON) sau null. */
  async nearestTarget(lon: number, lat: number, maxMeters = 500): Promise<string | null> {
    const point = new Point({ longitude: lon, latitude: lat });
    let best: { id: string; d: number } | null = null;
    for (const layer of [this.runsLayer, this.liftsLayer]) {
      const res = await layer.queryFeatures({
        geometry: point, spatialRelationship: 'intersects', distance: maxMeters, units: 'meters',
        outFields: ['id'], returnGeometry: true,
      });
      for (const f of res.features) {
        const d = geometryEngine.distance(point, f.geometry!, 'meters') as number;
        if (!best || d < best.d) best = { id: f.attributes.id, d };
      }
    }
    return best?.id ?? null;
  }

  /** Lungimea (m) a pârtiilor dintr-un domeniu, grupată pe dificultate. Folosită în SkiScore. */
  async runLengthsByDifficulty(skiAreaId: string): Promise<{ id: string; difficulty: string; lengthM: number }[]> {
    const res = await this.runsLayer.queryFeatures({
      where: `skiAreaId = '${skiAreaId.replace(/'/g, "''")}'`,
      outFields: ['id', 'difficulty', 'lengthM'],
      returnGeometry: false,
    });
    return res.features.map((f) => f.attributes);
  }
}
