import { Injectable } from '@angular/core';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import type Geometry from '@arcgis/core/geometry/Geometry';
import FeatureEffect from '@arcgis/core/layers/support/FeatureEffect';
import FeatureFilter from '@arcgis/core/layers/support/FeatureFilter';
import Point from '@arcgis/core/geometry/Point';
import * as geometryEngine from '@arcgis/core/geometry/geometryEngine';
import { DIFFICULTY_COLORS, Resort, SlopeStatus } from '../models';
import { environment } from '../../environments/environment';

export const DIFFICULTY_LABELS: Record<string, string> = {
  novice: 'Foarte ușoară',
  easy: 'Ușoară',
  intermediate: 'Medie',
  advanced: 'Dificilă',
  expert: 'Foarte dificilă',
  freeride: 'Freeride',
};

const LIFT_LABELS: Record<string, string> = {
  cable_car: 'Telecabină',
  gondola: 'Telegondolă',
  mixed_lift: 'Instalație mixtă',
  chair_lift: 'Telescaun',
  drag_lift: 'Teleschi',
  't-bar': 'Teleschi (T-bar)',
  'j-bar': 'Teleschi (J-bar)',
  platter: 'Teleschi (taler)',
  rope_tow: 'Teleschi cu coardă',
  magic_carpet: 'Bandă rulantă',
};

export interface RunInfo {
  id: string;
  name: string;
  difficulty: string;
  lengthM: number;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const ago = (t?: number) => {
  if (!t) return '';
  const min = Math.round((Date.now() - t) / 60000);
  return min < 60 ? `acum ${min} min` : min < 1440 ? `acum ${Math.round(min / 60)} h` : new Date(t).toLocaleDateString('ro-RO');
};

/**
 * Layer-ele GIS (GeoJSON din public/data) și interogările spațiale.
 * Datele sunt servite ca fișiere GeoJSON împreună cu aplicația, deci nu depindem de publicarea
 * unui Feature Service în ArcGIS Online (restricționată pentru conturile publice – vezi M1).
 * Starea pârtiilor vine din Firebase (/slopeStatus) și se combină cu layer-ele în popup și în filtre.
 */
@Injectable({ providedIn: 'root' })
export class GisService {
  /** Starea live a pârtiilor (runId → stare) și stațiunea din /resorts pentru fiecare domeniu OSM. */
  private statusByRun = new Map<string, SlopeStatus>();
  private resortBySkiArea = new Map<string, Resort>();

  readonly skiAreasLayer = new GeoJSONLayer({
    url: environment.data.skiAreas,
    title: 'Domenii schiabile',
    outFields: ['*'],
    popupTemplate: { title: '{name}', content: (e: any) => this.skiAreaPopup(e.graphic.attributes), outFields: ['*'] } as any,
    renderer: {
      type: 'simple',
      symbol: { type: 'simple-fill', color: [31, 78, 121, 0.08], outline: { color: [31, 78, 121, 0.7], width: 1.2 } },
    } as any,
    labelingInfo: [
      {
        labelExpressionInfo: { expression: '$feature.name' },
        symbol: { type: 'text', color: '#1F4E79', haloColor: 'white', haloSize: 1.5, font: { size: 11, weight: 'bold' } },
        minScale: 600000,
      },
    ] as any,
  });

  readonly runsLayer = new GeoJSONLayer({
    url: environment.data.runs,
    title: 'Pârtii',
    outFields: ['*'],
    popupTemplate: { title: (e: any) => esc(e.graphic.attributes.name || 'Pârtie fără nume'), content: (e: any) => this.runPopup(e.graphic.attributes), outFields: ['*'] } as any,
    renderer: {
      type: 'unique-value',
      field: 'difficulty',
      defaultSymbol: { type: 'simple-line', color: '#757575', width: 2.5 },
      defaultLabel: 'Necunoscută',
      uniqueValueInfos: Object.entries(DIFFICULTY_COLORS).map(([value, color]) => ({
        value,
        label: DIFFICULTY_LABELS[value],
        symbol: { type: 'simple-line', color, width: 3 },
      })),
    } as any,
  });

  readonly liftsLayer = new GeoJSONLayer({
    url: environment.data.lifts,
    title: 'Instalații pe cablu',
    outFields: ['*'],
    popupTemplate: {
      title: (e: any) => esc(e.graphic.attributes.name || 'Instalație pe cablu'),
      content: (e: any) => {
        const a = e.graphic.attributes;
        return `Tip: ${esc(LIFT_LABELS[a.liftType] ?? a.liftType ?? '–')}` + (a.capacity ? `<br>Capacitate: ${esc(a.capacity)} pers./oră` : '');
      },
      outFields: ['*'],
    } as any,
    renderer: {
      type: 'simple',
      symbol: { type: 'simple-line', color: '#333333', width: 1.5, style: 'short-dot' },
    } as any,
  });

  /** Strat pentru „glow”-ul domeniului evidențiat (hover pe cardul unei stațiuni). */
  readonly glowLayer = new GraphicsLayer({ title: 'Evidențiere', listMode: 'hide' } as any);
  private areaGeometry = new Map<string, Geometry>();

  /** Evidențiază conturul unui domeniu cu un halou de gheață; null = șterge evidențierea. */
  async glowArea(skiAreaId: string | null) {
    this.glowLayer.removeAll();
    if (!skiAreaId) return;
    let geom = this.areaGeometry.get(skiAreaId);
    if (!geom) {
      const res = await this.skiAreasLayer.queryFeatures({ where: `id = ${quote(skiAreaId)}`, returnGeometry: true, outFields: ['id'] });
      geom = res.features[0]?.geometry ?? undefined;
      if (!geom) return;
      this.areaGeometry.set(skiAreaId, geom);
    }
    this.glowLayer.removeAll();
    this.glowLayer.addMany([
      new Graphic({ geometry: geom, symbol: { type: 'simple-fill', color: [99, 210, 255, 0.12], outline: { color: [99, 210, 255, 0.22], width: 14 } } as any }),
      new Graphic({ geometry: geom, symbol: { type: 'simple-fill', color: [0, 0, 0, 0], outline: { color: [99, 210, 255, 0.45], width: 7 } } as any }),
      new Graphic({ geometry: geom, symbol: { type: 'simple-fill', color: [0, 0, 0, 0], outline: { color: [210, 245, 255, 1], width: 2 } } as any }),
    ]);
  }

  /** Extinderea unui domeniu, pentru „zoom pe stațiune”. */
  async areaExtent(skiAreaId: string) {
    const res = await this.skiAreasLayer.queryExtent({ where: `id = ${quote(skiAreaId)}` });
    return res.extent;
  }

  /** Câte domenii, pârtii și instalații avem în datele din România. */
  async totals() {
    const [areas, runs, lifts] = await Promise.all([
      this.skiAreasLayer.queryFeatureCount({ where: '1=1' }),
      this.runsLayer.queryFeatureCount({ where: '1=1' }),
      this.liftsLayer.queryFeatureCount({ where: '1=1' }),
    ]);
    return { areas, runs, lifts };
  }

  /** Numărul de instalații pe cablu dintr-un domeniu. */
  liftCount(skiAreaId: string): Promise<number> {
    return this.liftsLayer.queryFeatureCount({ where: `skiAreaId = ${quote(skiAreaId)}` });
  }

  /** Actualizat de pagina hărții la fiecare schimbare din Firebase (/resorts și /slopeStatus). */
  setLiveData(resorts: Resort[], status: Record<string, Record<string, SlopeStatus>>) {
    this.resortBySkiArea = new Map(resorts.filter((r) => r.osmSkiAreaId).map((r) => [r.osmSkiAreaId!, r]));
    this.statusByRun = new Map();
    for (const runs of Object.values(status)) for (const [runId, s] of Object.entries(runs ?? {})) this.statusByRun.set(runId, s);
    this.applyClosedEffect();
  }

  statusOf(runId: string): SlopeStatus | undefined {
    return this.statusByRun.get(runId);
  }

  /** Id-urile pârtiilor marcate deschise de operatori. */
  openRunIds(): string[] {
    return [...this.statusByRun].filter(([, s]) => s.open).map(([id]) => id);
  }

  /** Pârtiile închise se văd estompate (FeatureEffect), nu dispar de pe hartă. */
  private applyClosedEffect() {
    const closed = [...this.statusByRun].filter(([, s]) => !s.open).map(([id]) => id);
    this.runsLayer.featureEffect = closed.length
      ? new FeatureEffect({
          filter: new FeatureFilter({ where: `id IN (${closed.map(quote).join(',')})` }),
          includedEffect: 'grayscale(100%) opacity(35%)',
        })
      : (null as any);
  }

  /** Clauza where pentru filtrele din panoul hărții (dificultate + „doar deschise”). */
  runsWhere(difficulties: string[], onlyOpen: boolean): string {
    const parts = [`difficulty IN (${difficulties.map(quote).join(',') || "''"})`];
    if (onlyOpen) {
      const open = this.openRunIds();
      parts.push(open.length ? `id IN (${open.map(quote).join(',')})` : '1=0');
    }
    return parts.join(' AND ');
  }

  private runPopup(a: any): string {
    const s = this.statusByRun.get(a.id);
    const rows = [
      `<b>Dificultate:</b> ${esc(DIFFICULTY_LABELS[a.difficulty] ?? a.difficulty ?? 'necunoscută')}`,
      a.lengthM ? `<b>Lungime:</b> ${Math.round(a.lengthM)} m` : '',
    ];
    if (s) {
      rows.push(
        `<b>Stare:</b> ${s.open ? '🟢 deschisă' : '🔴 închisă'}${s.groomed ? ' · bătută' : ''}${s.nightSkiing ? ' · nocturnă' : ''}`,
        s.note ? `<b>Notă operator:</b> ${esc(s.note)}` : '',
        `<span style="color:#777;font-size:12px">Actualizat ${ago(s.updatedAt)}</span>`,
      );
    } else {
      rows.push('<span style="color:#777">Stare necunoscută – stațiunea nu are încă operator în aplicație.</span>');
    }
    return rows.filter(Boolean).join('<br>');
  }

  private skiAreaPopup(a: any): string {
    const r = this.resortBySkiArea.get(a.id);
    if (!r) return 'Domeniu schiabil (date OpenStreetMap). Starea pârtiilor nu este administrată în aplicație.';
    const runs = [...this.statusByRun.values()];
    return [
      `<b>${esc(r.name)}</b> · ${r.isOpen ? '🟢 deschisă' : '🔴 închisă'}`,
      r.snowDepthCm != null ? `<b>Strat de zăpadă:</b> ${r.snowDepthCm} cm` : '',
      r.schedule ? `<b>Program:</b> ${esc(r.schedule)}` : '',
      runs.length ? `<b>Pârtii cu stare:</b> ${this.countOpen(r)} deschise` : '',
      r.updatedAt ? `<span style="color:#777;font-size:12px">Actualizat ${ago(r.updatedAt)}</span>` : '',
    ]
      .filter(Boolean)
      .join('<br>');
  }

  private countOpen(r: Resort): string {
    // pârtiile stațiunii le știm doar după skiAreaId; numărăm din cache-ul de interogări
    const ids = this.runIdsByArea.get(r.osmSkiAreaId!);
    if (!ids) return '…';
    const open = ids.filter((id) => this.statusByRun.get(id)?.open).length;
    return `${open} din ${ids.length}`;
  }

  private runIdsByArea = new Map<string, string[]>();

  /** Pârtiile unui domeniu (id, nume, dificultate, lungime), sortate după nume. */
  async runsOfArea(skiAreaId: string): Promise<RunInfo[]> {
    const res = await this.runsLayer.queryFeatures({
      where: `skiAreaId = ${quote(skiAreaId)}`,
      outFields: ['id', 'name', 'difficulty', 'lengthM'],
      returnGeometry: false,
    });
    const runs = res.features.map((f) => f.attributes as RunInfo);
    this.runIdsByArea.set(skiAreaId, runs.map((r) => r.id));
    return runs.sort((x, y) => (x.name || '~').localeCompare(y.name || '~', 'ro'));
  }

  /** Preîncarcă lista de pârtii pentru stațiunile cu operator (folosită în popup-ul domeniului). */
  async preloadResortRuns(resorts: Resort[]) {
    await Promise.all(resorts.filter((r) => r.osmSkiAreaId && !this.runIdsByArea.has(r.osmSkiAreaId)).map((r) => this.runsOfArea(r.osmSkiAreaId!)));
  }

  /**
   * Întoarce stațiunea în care se află punctul (resortId din /resorts sau id-ul OSM al domeniului),
   * cu o toleranță de 300 m față de conturul domeniului, sau null dacă punctul e în afara oricărui domeniu.
   */
  async validateInSkiArea(lon: number, lat: number): Promise<{ resortId: string; name: string } | null> {
    const point = new Point({ longitude: lon, latitude: lat });
    const res = await this.skiAreasLayer.queryFeatures({
      geometry: point,
      spatialRelationship: 'intersects',
      distance: environment.reports.validationBufferMeters,
      units: 'meters',
      outFields: ['id', 'name', 'resortId'],
      returnGeometry: false,
    });
    if (!res.features.length) return null;
    const a = res.features[0].attributes;
    return { resortId: a.resortId || a.id, name: a.name || 'Domeniu schiabil' };
  }

  /** Pârtia sau instalația cea mai apropiată de punct (max. 500 m) sau null. */
  async nearestTarget(lon: number, lat: number, maxMeters = 500): Promise<{ id: string; name: string; meters: number } | null> {
    const point = new Point({ longitude: lon, latitude: lat });
    let best: { id: string; name: string; meters: number } | null = null;
    for (const layer of [this.runsLayer, this.liftsLayer]) {
      const res = await layer.queryFeatures({
        geometry: point, spatialRelationship: 'intersects', distance: maxMeters, units: 'meters',
        outFields: ['id', 'name'], returnGeometry: true,
      });
      for (const f of res.features) {
        // Datele sunt în WGS84 (grade), iar geometryEngine.distance nu poate da metri direct pe coordonate
        // geografice: luăm punctul cel mai apropiat de pe linie și calculăm distanța geodezică (haversine).
        const near = geometryEngine.nearestCoordinate(f.geometry!, point).coordinate as Point;
        const d = haversineMeters(lat, lon, near.latitude ?? near.y, near.longitude ?? near.x);
        if (!best || d < best.meters) best = { id: f.attributes.id, name: f.attributes.name || '', meters: Math.round(d) };
      }
    }
    return best;
  }

  /** Lungimea (m) a pârtiilor dintr-un domeniu, grupată pe dificultate. Folosită în SkiScore. */
  async runLengthsByDifficulty(skiAreaId: string): Promise<{ id: string; difficulty: string; lengthM: number }[]> {
    return this.runsOfArea(skiAreaId);
  }
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000, rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function quote(v: string) {
  return `'${String(v).replace(/'/g, "''")}'`;
}
