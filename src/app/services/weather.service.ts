import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';

export interface SnowInfo {
  snowDepthCm: number | null;
  snowfall24hCm: number | null;
}

/** Strat de zăpadă și ninsoare din Open-Meteo (gratuit, fără cheie). */
@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = inject(HttpClient);

  snow(lat: number, lon: number): Observable<SnowInfo> {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&hourly=snow_depth&daily=snowfall_sum&forecast_days=1&timezone=Europe%2FBucharest`;
    return this.http.get<any>(url).pipe(
      map((d) => {
        const depths: number[] = d?.hourly?.snow_depth ?? [];
        const hour = new Date().getHours();
        const depthM = depths[Math.min(hour, depths.length - 1)];
        return {
          snowDepthCm: typeof depthM === 'number' ? Math.round(depthM * 100) : null,
          snowfall24hCm: d?.daily?.snowfall_sum?.[0] ?? null,
        };
      }),
      catchError(() => of({ snowDepthCm: null, snowfall24hCm: null })),
    );
  }
}
