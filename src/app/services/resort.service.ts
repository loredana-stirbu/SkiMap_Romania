import { Injectable, inject } from '@angular/core';
import { Database, listVal, objectVal, ref, update } from '@angular/fire/database';
import { Observable, map } from 'rxjs';
import { Resort, SlopeStatus } from '../models';

/** Stațiunile (/resorts) și starea pârtiilor (/slopeStatus), actualizate de operatori. */
@Injectable({ providedIn: 'root' })
export class ResortService {
  private db = inject(Database);

  readonly resorts$: Observable<Resort[]> = listVal<Resort>(ref(this.db, 'resorts'), { keyField: 'id' });

  resort$(id: string): Observable<Resort | null> {
    return objectVal<Resort>(ref(this.db, `resorts/${id}`), { keyField: 'id' });
  }

  /** Starea tuturor pârtiilor dintr-o stațiune: { runId: SlopeStatus }. */
  slopeStatus$(resortId: string): Observable<Record<string, SlopeStatus>> {
    return objectVal<Record<string, SlopeStatus>>(ref(this.db, `slopeStatus/${resortId}`)).pipe(map((v) => v ?? {}));
  }

  /** Starea pârtiilor pentru toate stațiunile: { resortId: { runId: SlopeStatus } }. */
  allSlopeStatus$(): Observable<Record<string, Record<string, SlopeStatus>>> {
    return objectVal<Record<string, Record<string, SlopeStatus>>>(ref(this.db, 'slopeStatus')).pipe(map((v) => v ?? {}));
  }

  updateSlope(resortId: string, runId: string, status: Partial<SlopeStatus>, uid: string) {
    return update(ref(this.db, `slopeStatus/${resortId}/${runId}`), { ...status, updatedBy: uid, updatedAt: Date.now() });
  }

  updateResort(resortId: string, data: Partial<Resort>, uid: string) {
    return update(ref(this.db, `resorts/${resortId}`), { ...data, updatedBy: uid, updatedAt: Date.now() });
  }
}
