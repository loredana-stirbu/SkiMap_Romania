import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LEVEL_DIFFICULTIES, Resort, ResortScore, SkillLevel } from '../models';
import { GisService } from './gis.service';
import { ReportService } from './report.service';
import { ResortService } from './resort.service';
import { RoutingService } from './routing.service';
import { WeatherService } from './weather.service';
import { fallbackTravelMinutes, skiScore } from './ski-score';

/** Recomandarea „Unde schiez azi?” – combină toate sursele de date în SkiScore. */
@Injectable({ providedIn: 'root' })
export class SkiScoreService {
  private resorts = inject(ResortService);
  private reports = inject(ReportService);
  private gis = inject(GisService);
  private weather = inject(WeatherService);
  private routing = inject(RoutingService);

  async rank(level: SkillLevel, origin: { lat: number; lon: number }, top = 3): Promise<ResortScore[]> {
    const suitable = new Set<string>(LEVEL_DIFFICULTIES[level]);

    // 1. Citim în paralel stațiunile, starea pârtiilor și rapoartele active.
    const [resorts, status, active] = await Promise.all([
      firstValueFrom(this.resorts.resorts$),
      firstValueFrom(this.resorts.allSlopeStatus$()),
      firstValueFrom(this.reports.activeReports$()),
    ]);

    // 2. Lungimea pârtiilor deschise potrivite nivelului, pe stațiune.
    const candidates: { resort: Resort; lengthM: number }[] = [];
    for (const resort of resorts.filter((r) => r.isOpen)) {
      const runs = resort.osmSkiAreaId ? await this.gis.runLengthsByDifficulty(resort.osmSkiAreaId) : [];
      const open = status[resort.id] ?? {};
      const lengthM = runs
        .filter((r) => suitable.has(r.difficulty) && open[r.id]?.open)
        .reduce((s, r) => s + (r.lengthM || 0), 0);
      if (lengthM > 0) candidates.push({ resort, lengthM });
    }
    if (!candidates.length) return [];

    // 3. Pre-selecție după distanță (max. 5 stațiuni → limităm cererile de rutare).
    candidates.sort((x, y) =>
      fallbackTravelMinutes(origin.lat, origin.lon, x.resort.baseLat, x.resort.baseLon) -
      fallbackTravelMinutes(origin.lat, origin.lon, y.resort.baseLat, y.resort.baseLon));
    const shortlist = candidates.slice(0, 5);
    const maxLen = Math.max(...shortlist.map((c) => c.lengthM));

    // 4. Zăpadă + rutare + scor.
    const now = Date.now();
    const scored = await Promise.all(
      shortlist.map(async ({ resort, lengthM }) => {
        const [snow, trip] = await Promise.all([
          firstValueFrom(this.weather.snow(resort.baseLat, resort.baseLon)),
          this.routing.route(origin, { lat: resort.baseLat, lon: resort.baseLon }),
        ]);
        const rs = active
          .filter((r) => r.resortId === resort.id)
          .map((r) => ({ crowdLevel: r.crowdLevel, waitMinutes: r.waitMinutes, ageMin: (now - r.createdAt) / 60000 }));
        const { score, components } = skiScore({
          suitableOpenLengthM: lengthM,
          maxSuitableOpenLengthM: maxLen,
          reports: rs,
          snowDepthCm: resort.snowDepthCm ?? snow.snowDepthCm,
          snowfall24hCm: snow.snowfall24hCm,
          travelMinutes: trip.minutes,
        });
        const waits = rs.map((r) => r.waitMinutes).filter((w): w is number => typeof w === 'number');
        const avgWait = waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null;
        const explanation = [
          `${(lengthM / 1000).toFixed(1)} km de pârtii potrivite deschise`,
          avgWait != null ? `coadă medie ${avgWait} min` : 'fără rapoarte de coadă',
          `${resort.snowDepthCm ?? snow.snowDepthCm ?? '?'} cm de zăpadă`,
          `${Math.floor(trip.minutes / 60)} h ${trip.minutes % 60} min de drum${trip.estimated ? ' (estimat)' : ''}`,
        ].join(' · ');
        const details = { suitableKm: lengthM / 1000, avgWait, snowCm: resort.snowDepthCm ?? snow.snowDepthCm ?? null, reports: rs.length };
        return { resort, score, components, details, travelMinutes: trip.minutes, travelEstimated: trip.estimated, explanation } as ResortScore;
      }),
    );
    return scored.sort((a, b) => b.score - a.score).slice(0, top);
  }
}
