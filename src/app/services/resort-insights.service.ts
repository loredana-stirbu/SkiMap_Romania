import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RESORT_MEDIA, ResortMedia } from '../data/resort-media';
import { Report, Resort } from '../models';
import { GisService } from './gis.service';
import { ReportService } from './report.service';
import { ResortService } from './resort.service';

/** Grupele de dificultate folosite pe pârtiile din România (verde / albastru / roșu / negru). */
export const PISTE_GROUPS = [
  { key: 'green', label: 'Ușoare (verzi)', color: '#2E7D32', osm: ['novice'] },
  { key: 'blue', label: 'Ușoare (albastre)', color: '#1565C0', osm: ['easy'] },
  { key: 'red', label: 'Medii (roșii)', color: '#C62828', osm: ['intermediate'] },
  { key: 'black', label: 'Dificile (negre)', color: '#212121', osm: ['advanced', 'expert', 'freeride'] },
] as const;

export type PisteGroup = (typeof PISTE_GROUPS)[number]['key'];

interface StaticStats {
  runIds: string[];
  runs: number;
  totalKm: number;
  kmByGroup: Record<PisteGroup, number>;
  lifts: number;
}

export interface ResortInsight {
  resort: Resort;
  media?: ResortMedia;
  stats?: StaticStats;
  openRuns: number;
  openKm: number;
  reports: number;
  /** Aglomerația medie raportată (1–5), ponderată spre rapoartele recente; null fără rapoarte. */
  crowd: number | null;
  /** Coada medie raportată, în minute; null fără rapoarte de coadă. */
  wait: number | null;
  lastReportAt: number | null;
}

/**
 * „Condiții azi”, de la 1 la 5 stele (din jumătate în jumătate), calculat din datele live:
 * pârtii deschise 40%, aglomerație 25%, zăpadă 20%, cozi 15%. Nu sunt recenzii ale utilizatorilor.
 */
export function conditionsStars(i: ResortInsight): number | null {
  if (!i.resort.isOpen) return null;
  const runs = i.stats?.runs ?? 0;
  const open = runs ? i.openRuns / runs : 0.5;
  const snow = Math.min((i.resort.snowDepthCm ?? 40) / 100, 1);
  const crowd = i.crowd == null ? 0.6 : 1 - (i.crowd - 1) / 4;
  const wait = i.wait == null ? 0.6 : Math.max(0, 1 - i.wait / 40);
  const score = 0.4 * open + 0.25 * crowd + 0.2 * snow + 0.15 * wait;
  return Math.max(1, Math.min(5, Math.round(score * 10) / 2));
}

/** Eticheta și culoarea „glow”-ului pentru nivelul de aglomerație. */
export function crowdTone(crowd: number | null): { label: string; color: string; rgb: string } {
  if (crowd == null) return { label: 'Fără rapoarte recente', color: '#9fb3c3', rgb: '159, 179, 195' };
  if (crowd < 2.2) return { label: 'Liniște pe pârtii', color: '#63d2ff', rgb: '99, 210, 255' };
  if (crowd < 3.4) return { label: 'Aglomerație moderată', color: '#ffc14d', rgb: '255, 193, 77' };
  return { label: 'Foarte aglomerat', color: '#ff6b3d', rgb: '255, 107, 61' };
}

/**
 * Datele pentru cardurile stațiunilor: statistici din GeoJSON (pârtii, km pe dificultăți, instalații)
 * combinate cu datele live din Firebase (stare pârtii, zăpadă, rapoarte active).
 */
@Injectable({ providedIn: 'root' })
export class ResortInsightsService {
  private gis = inject(GisService);
  private resortsSvc = inject(ResortService);
  private reportsSvc = inject(ReportService);

  private resorts = toSignal(this.resortsSvc.resorts$, { initialValue: [] as Resort[] });
  private status = toSignal(this.resortsSvc.allSlopeStatus$(), { initialValue: {} });
  private active = toSignal(this.reportsSvc.activeReports$(), { initialValue: [] as Report[] });
  private staticStats = signal<Record<string, StaticStats>>({});
  private loading = new Set<string>();

  readonly insights = computed<ResortInsight[]>(() => {
    const now = Date.now();
    const stats = this.staticStats();
    return this.resorts().map((resort) => {
      const s = stats[resort.id];
      if (!s && resort.osmSkiAreaId) this.loadStats(resort);
      const st = (this.status() as Record<string, Record<string, { open: boolean }>>)[resort.id] ?? {};
      const openIds = s ? s.runIds.filter((id) => st[id]?.open) : Object.keys(st).filter((id) => st[id]?.open);
      const reps = this.active().filter((r) => r.resortId === resort.id);
      // rapoartele mai noi contează mai mult (ponderare liniară pe cele 3 ore)
      let wSum = 0, cSum = 0;
      for (const r of reps) {
        const w = Math.max(0.15, 1 - (now - r.createdAt) / (3 * 3600_000));
        wSum += w; cSum += w * r.crowdLevel;
      }
      const waits = reps.map((r) => r.waitMinutes).filter((x): x is number => typeof x === 'number');
      return {
        resort,
        media: RESORT_MEDIA[resort.id],
        stats: s,
        openRuns: openIds.length,
        openKm: s ? this.kmOf(openIds) : 0,
        reports: reps.length,
        crowd: wSum ? cSum / wSum : null,
        wait: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
        lastReportAt: reps.length ? Math.max(...reps.map((r) => r.createdAt)) : null,
      };
    });
  });

  private runLengths = new Map<string, number>();

  private kmOf(ids: string[]) {
    return ids.reduce((sum, id) => sum + (this.runLengths.get(id) ?? 0), 0) / 1000;
  }

  private async loadStats(resort: Resort) {
    if (this.loading.has(resort.id)) return;
    this.loading.add(resort.id);
    try {
      const [runs, lifts] = await Promise.all([
        this.gis.runsOfArea(resort.osmSkiAreaId!),
        this.gis.liftCount(resort.osmSkiAreaId!),
      ]);
      const kmByGroup = { green: 0, blue: 0, red: 0, black: 0 } as Record<PisteGroup, number>;
      for (const r of runs) {
        this.runLengths.set(r.id, r.lengthM || 0);
        const g = PISTE_GROUPS.find((x) => (x.osm as readonly string[]).includes(r.difficulty));
        if (g) kmByGroup[g.key] += (r.lengthM || 0) / 1000;
      }
      const totalKm = runs.reduce((a, r) => a + (r.lengthM || 0), 0) / 1000;
      this.staticStats.update((m) => ({ ...m, [resort.id]: { runIds: runs.map((r) => r.id), runs: runs.length, totalKm, kmByGroup, lifts } }));
    } catch {
      this.loading.delete(resort.id); // reîncercăm la următoarea actualizare
    }
  }
}
