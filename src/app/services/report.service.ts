import { Injectable, inject } from '@angular/core';
import { Database, listVal, orderByChild, push, query, ref, remove, set, startAt, update, increment } from '@angular/fire/database';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Report } from '../models';

export type NewReport = Omit<Report, 'id' | 'createdAt' | 'expiresAt' | 'stillValid' | 'notValid'>;

/** Rapoartele crowdsourced din /reports (+ voturi în /votes). */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private db = inject(Database);

  /** Rapoartele care nu au expirat încă, opțional filtrate pe stațiune. Se actualizează în timp real. */
  activeReports$(resortId?: string): Observable<Report[]> {
    const q = query(ref(this.db, 'reports'), orderByChild('expiresAt'), startAt(Date.now()));
    return listVal<Report>(q, { keyField: 'id' }).pipe(
      map((list) => list.filter((r) => r.expiresAt > Date.now() && r.notValid < 3)),
      map((list) => (resortId ? list.filter((r) => r.resortId === resortId) : list)),
    );
  }

  async createReport(dto: NewReport): Promise<string> {
    const now = Date.now();
    const report: Report = {
      ...dto,
      createdAt: now,
      expiresAt: now + environment.reports.ttlHours * 3600_000,
      stillValid: 0,
      notValid: 0,
    };
    const newRef = push(ref(this.db, 'reports'));
    await set(newRef, report);
    // folosit de regula de rate-limit din database.rules.json
    await update(ref(this.db, `users/${dto.uid}`), { lastReportAt: now });
    return newRef.key!;
  }

  async vote(reportId: string, uid: string, valid: boolean) {
    await set(ref(this.db, `votes/${reportId}/${uid}`), { value: valid ? 'valid' : 'expirat', at: Date.now() });
    await update(ref(this.db, `reports/${reportId}`), valid ? { stillValid: increment(1) } : { notValid: increment(1) });
  }

  deleteReport(reportId: string) {
    return remove(ref(this.db, `reports/${reportId}`));
  }
}
