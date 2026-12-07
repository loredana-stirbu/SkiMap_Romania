import { Injectable } from '@angular/core';
import * as route from '@arcgis/core/rest/route';
import RouteParameters from '@arcgis/core/rest/support/RouteParameters';
import FeatureSet from '@arcgis/core/rest/support/FeatureSet';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polyline from '@arcgis/core/geometry/Polyline';
import { fallbackTravelMinutes } from './ski-score';

const ROUTE_URL = 'https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World';

export interface RouteResult {
  minutes: number;
  km: number | null;
  geometry: Polyline | null;
  estimated: boolean; // true = fallback (fără serviciul de rutare)
}

/** Rutare rutieră spre baza stațiunii (ArcGIS Routing Service), cu fallback. */
@Injectable({ providedIn: 'root' })
export class RoutingService {
  private cache = new Map<string, { at: number; res: RouteResult }>();

  async route(from: { lat: number; lon: number }, to: { lat: number; lon: number }): Promise<RouteResult> {
    const key = `${from.lat.toFixed(3)},${from.lon.toFixed(3)}>${to.lat.toFixed(3)},${to.lon.toFixed(3)}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.res; // cache 10 min (economisim credite)

    try {
      const params = new RouteParameters({
        stops: new FeatureSet({
          features: [
            new Graphic({ geometry: new Point({ longitude: from.lon, latitude: from.lat }) }),
            new Graphic({ geometry: new Point({ longitude: to.lon, latitude: to.lat }) }),
          ],
        }),
        returnDirections: false,
        directionsLengthUnits: 'kilometers',
      });
      const data = await route.solve(ROUTE_URL, params, { timeout: 8000 } as any);
      const r = data.routeResults[0].route!;
      const res: RouteResult = {
        minutes: Math.round(r.attributes.Total_TravelTime ?? r.attributes.Total_Minutes),
        km: r.attributes.Total_Kilometers ?? null,
        geometry: r.geometry as Polyline,
        estimated: false,
      };
      this.cache.set(key, { at: Date.now(), res });
      return res;
    } catch (e) {
      console.warn('[RoutingService] rutare indisponibilă, folosesc estimarea', e);
      return { minutes: fallbackTravelMinutes(from.lat, from.lon, to.lat, to.lon), km: null, geometry: null, estimated: true };
    }
  }
}
