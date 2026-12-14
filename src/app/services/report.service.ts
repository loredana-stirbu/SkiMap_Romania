import { Injectable, inject } from '@angular/core';
import { Database, get, listVal, objectVal, orderByChild, push, query, ref, remove, serverTimestamp, startAt, update } from '@angular/fire/database';
import { Observable, map, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { Report } from '../models';

export type NewReport = Omit<Report, 'id' | 'createdAt' | 'expiresAt' | 'stillValid' | 'notValid'>;
export type VoteValue = 'valid' | 'expirat';

/** Rapoartele crowdsourced din /reports (+ voturi în /votes și limita de frecvență în /rateLimit). */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private db = inject(Database);

  /** Rapoartele care nu au expirat încă, opțional filtrate pe stațiune. Se actualizează în timp real. */
  activeReports$(resortId?: string): Observable<Report[]> {
    const q = query(ref(this.db, 'reports'), orderByChild('expiresAt'), startAt(Date.now()));
    return listVal<Report>(q, { keyField: 'id' }).pipe(
      map((list) => list.filter((r) => r.expiresAt > Date.now() && (r.notValid ?? 0) < 3)),
      map((list) => (resortId ? list.filter((r) => r.resortId === resortId) : list)),
    );
  }

  /** Voturile utilizatorului curent: { reportId: 'valid' | 'expirat' } (doar pentru rapoartele date). */
  myVotes$(uid: string | undefined, reportIds: string[]): Observable<Record<string, VoteValue>> {
    if (!uid || !reportIds.length) return of({});
    // Fiecare raport are puține voturi, așa că citim nodul /votes o singură dată și filtrăm local.
    return objectVal<Record<string, Record<string, { value: VoteValue }>>>(ref(this.db, 'votes')).pipe(
      map((all) => {
        const out: Record<string, VoteValue> = {};
        for (const id of reportIds) {
          const v = all?.[id]?.[uid]?.value;
          if (v) out[id] = v;
        }
        return out;
      }),
    );
  }

  /** Câte milisecunde mai are de așteptat utilizatorul până la următorul raport (0 = poate raporta). */
  async waitBeforeNextReport(uid: string): Promise<number> {
    const snap = await get(ref(this.db, `rateLimit/${uid}`));
    const last = snap.val() as number | null;
    if (!last) return 0;
    return Math.max(0, last + environment.reports.rateLimitMinutes * 60_000 - Date.now());
  }

  /**
   * Raportul și marca de timp din /rateLimit se scriu în aceeași operație (multi-path update).
   * Regulile acceptă raportul doar dacă marca e scrisă acum, iar marca nu poate fi rescrisă mai des
   * de o dată la 5 minute – deci limita e impusă de server, nu de client.
   */
  async createReport(dto: NewReport): Promise<string> {
    const now = Date.now();
    const report: Report = {
      ...dto,
      createdAt: now,
      expiresAt: now + environment.reports.ttlHours * 3600_000,
      stillValid: 0,
      notValid: 0,
    };
    const id = push(ref(this.db, 'reports')).key!;
    await update(ref(this.db), {
      [`reports/${id}`]: report,
      [`rateLimit/${dto.uid}`]: serverTimestamp(),
    });
    return id;
  }

  /** Votul și contorul raportului se scriu împreună; regulile verifică +1 și un singur vot de persoană. */
  async vote(reportId: string, uid: string, value: VoteValue) {
    const field = value === 'valid' ? 'stillValid' : 'notValid';
    const current = ((await get(ref(this.db, `reports/${reportId}/${field}`))).val() as number | null) ?? 0;
    await update(ref(this.db), {
      [`votes/${reportId}/${uid}`]: { value, at: Date.now() },
      [`reports/${reportId}/${field}`]: current + 1,
    });
  }

  deleteReport(reportId: string) {
    return remove(ref(this.db, `reports/${reportId}`));
  }
}
